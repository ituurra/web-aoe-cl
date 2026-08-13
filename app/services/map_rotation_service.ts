/*
|--------------------------------------------------------------------------
| Rotacion de mapas (portado de assign_map en utils/teams.py)
|--------------------------------------------------------------------------
|
| Eleccion ponderada por "chance", penalizando los mapas ya jugados y evitando
| repetir el ultimo. Un mapa forzado por admin se consume una sola vez.
*/

import { GameMap } from '#models/map'
import type { GameMode } from '#models/player'

class MapRotationService {
  /** Mapa forzado por admin, por modo. Se consume en la siguiente partida. */
  private forcedMap: Record<GameMode, string | null> = { solo: null, team: null }
  private lastSelectedMap: string | null = null

  getForcedMap(mode: GameMode) {
    return this.forcedMap[mode]
  }

  setForcedMap(mode: GameMode, name: string | null) {
    this.forcedMap[mode] = name
  }

  getLastSelectedMap() {
    return this.lastSelectedMap
  }

  async listMaps() {
    return GameMap.find({}).sort({ name: 1 }).lean()
  }

  /** Busca un mapa ignorando mayusculas y espacios. */
  async findByLooseName(name: string) {
    const target = name.trim().toLowerCase().replace(/\s+/g, '')
    const maps = await GameMap.find({}).lean()
    return maps.find((m) => m.name.toLowerCase().replace(/\s+/g, '') === target) ?? null
  }

  async resetChosenTimes() {
    await GameMap.updateMany({}, { $set: { chosen_times: 0 } })
  }

  private chance(base: number, chosenTimes: number): number {
    let chance = base / 2 ** Math.min(chosenTimes, 2)
    if (chosenTimes === 0) chance *= 1.2
    return chance
  }

  private selectMap(
    allMaps: Array<{ name: string; chance?: number | null; chosen_times?: number | null }>,
    avoidRepeat: boolean
  ) {
    let candidates = avoidRepeat && this.lastSelectedMap
      ? allMaps.filter((m) => m.name !== this.lastSelectedMap)
      : allMaps
    if (!candidates.length) candidates = allMaps

    const weights = candidates.map((m) => this.chance(m.chance ?? 1, m.chosen_times ?? 0))
    const total = weights.reduce((a, b) => a + b, 0)

    let roll = Math.random() * total
    let selected = candidates[candidates.length - 1]
    for (let i = 0; i < candidates.length; i++) {
      roll -= weights[i]
      if (roll <= 0) {
        selected = candidates[i]
        break
      }
    }

    return selected
  }

  /** Elige el mapa de la proxima partida y registra que fue usado. */
  async assignMap(mode: GameMode): Promise<string> {
    const allMaps = await GameMap.find({}).lean()
    if (!allMaps.length) throw new Error('No se encontraron mapas en la base de datos.')

    const forcedName = this.forcedMap[mode]
    if (forcedName) {
      this.forcedMap[mode] = null
      const forced = allMaps.find((m) => m.name === forcedName)
      if (forced) {
        await GameMap.updateOne({ name: forced.name }, { $inc: { chosen_times: 1 } })
        this.lastSelectedMap = forced.name
        return forced.name
      }
    }

    const selected = this.selectMap(allMaps, true)

    await GameMap.updateOne({ name: selected.name }, { $inc: { chosen_times: 1 } })
    this.lastSelectedMap = selected.name
    return selected.name
  }

  /** Elige un mapa para una partida de prueba, sin tocar contadores ni estado. */
  async assignTransientMap(): Promise<string> {
    const allMaps = await GameMap.find({}).lean()
    if (!allMaps.length) throw new Error('No se encontraron mapas en la base de datos.')

    return this.selectMap(allMaps, true).name
  }
}

export default new MapRotationService()
