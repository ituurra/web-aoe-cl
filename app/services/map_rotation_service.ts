/*
|--------------------------------------------------------------------------
| Rotacion de mapas (portado de assign_map en utils/teams.py)
|--------------------------------------------------------------------------
|
| Eleccion ponderada por "chance", penalizando los mapas ya jugados y evitando
| repetir el ultimo. Un mapa forzado por admin se consume una sola vez.
*/

import { GameMap } from '#models/map'
import { MAP_ROTATION_STATE, readState, writeState } from '#models/app_state'

export interface SelectedMap {
  name: string
  /** Puntaje de cada civilizacion en ese mapa; lo usa el reparto de civs. */
  civRating: Record<string, number>
}

interface WeightedMap {
  name: string
  chance?: number | null
  chosen_times?: number | null
}

/**
 * Probabilidad final de un mapa: la base cae a la mitad por cada vez que ya
 * salio (hasta dos veces) y sube un 20% si nunca ha salido.
 */
export function calculateChance(base: number, chosenTimes: number): number {
  let chance = base / 2 ** Math.min(chosenTimes, 2)
  if (chosenTimes === 0) chance *= 1.2
  return chance
}

/** Sorteo ponderado. "random" se inyecta para poder fijarlo en los tests. */
export function pickWeighted<T extends WeightedMap>(
  candidates: T[],
  random: () => number = Math.random
): T {
  const weights = candidates.map((m) => calculateChance(m.chance ?? 1, m.chosen_times ?? 0))
  const total = weights.reduce((a, b) => a + b, 0)

  let roll = random() * total
  for (const [index, candidate] of candidates.entries()) {
    roll -= weights[index]
    if (roll <= 0) return candidate
  }

  return candidates[candidates.length - 1]
}

class MapRotationService {
  /** Mapa forzado por admin. Se consume en la siguiente partida. */
  private forcedMap: string | null = null
  private lastSelectedMap: string | null = null

  /**
   * Recupera de Mongo lo que se guardo antes del ultimo reinicio.
   *
   * Sin esto, reiniciar borraba el mapa que un admin habia forzado y hacia que
   * el siguiente sorteo pudiera repetir el mapa recien jugado.
   */
  async hydrate(): Promise<void> {
    const saved = await readState<{ forcedMap: string | null; lastSelectedMap: string | null }>(
      MAP_ROTATION_STATE
    )
    if (!saved) return

    this.forcedMap = saved.forcedMap ?? null
    this.lastSelectedMap = saved.lastSelectedMap ?? null
  }

  private persist(): void {
    void writeState(MAP_ROTATION_STATE, {
      forcedMap: this.forcedMap,
      lastSelectedMap: this.lastSelectedMap,
    })
  }

  getForcedMap() {
    return this.forcedMap
  }

  setForcedMap(name: string | null) {
    this.forcedMap = name
    this.persist()
  }

  getLastSelectedMap() {
    return this.lastSelectedMap
  }

  private selectMap<T extends WeightedMap>(allMaps: T[], avoidRepeat: boolean): T {
    let candidates =
      avoidRepeat && this.lastSelectedMap
        ? allMaps.filter((m) => m.name !== this.lastSelectedMap)
        : allMaps
    if (!candidates.length) candidates = allMaps

    return pickWeighted(candidates)
  }

  /** Elige el mapa de la proxima partida y registra que fue usado. */
  async assignMap(): Promise<SelectedMap> {
    const allMaps = await GameMap.find({}).lean()
    if (!allMaps.length) throw new Error('No se encontraron mapas en la base de datos.')

    const forcedName = this.forcedMap
    if (forcedName) {
      this.forcedMap = null
      const forced = allMaps.find((m) => m.name === forcedName)
      if (forced) {
        await GameMap.updateOne({ name: forced.name }, { $inc: { chosen_times: 1 } })
        this.lastSelectedMap = forced.name
        this.persist()
        return { name: forced.name, civRating: forced.civ_rating ?? {} }
      }
    }

    const selected = this.selectMap(allMaps, true)

    await GameMap.updateOne({ name: selected.name }, { $inc: { chosen_times: 1 } })
    this.lastSelectedMap = selected.name
    this.persist()

    return { name: selected.name, civRating: selected.civ_rating ?? {} }
  }

  /** Elige un mapa para una partida de prueba, sin tocar contadores ni estado. */
  async assignTransientMap(): Promise<SelectedMap> {
    const allMaps = await GameMap.find({}).lean()
    if (!allMaps.length) throw new Error('No se encontraron mapas en la base de datos.')

    const selected = this.selectMap(allMaps, true)
    return { name: selected.name, civRating: selected.civ_rating ?? {} }
  }
}

export default new MapRotationService()
