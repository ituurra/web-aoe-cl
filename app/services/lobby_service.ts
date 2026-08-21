/*
|--------------------------------------------------------------------------
| La sala: colores de jugador y ajustes de la partida
|--------------------------------------------------------------------------
|
| Los colores siguen la numeracion de AoE2 (1 azul, 2 rojo, ...). El equipo 1
| se queda con los IMPARES y el equipo 2 con los PARES, asi que dentro del
| juego se distingue de un vistazo quien es aliado sin mirar el marcador.
|
| Los ajustes de sala son unicos para toda la liga y se editan en /admin; ver
| app/models/settings.ts.
*/

import { Settings, ROOM_SETTINGS_ID, DEFAULT_ROOM_CONFIG } from '#models/settings'
import type { RoomConfig } from '#models/settings'

export interface PlayerColor {
  number: number
  name: string
  hex: string
}

/** Los ocho colores de AoE2, en orden. */
export const AOE_COLORS: PlayerColor[] = [
  { number: 1, name: 'Azul', hex: '#4a6fe3' },
  { number: 2, name: 'Rojo', hex: '#c8453c' },
  { number: 3, name: 'Verde', hex: '#4a9c4a' },
  { number: 4, name: 'Amarillo', hex: '#dfc02a' },
  { number: 5, name: 'Cian', hex: '#3fb0b8' },
  { number: 6, name: 'Morado', hex: '#9159c1' },
  { number: 7, name: 'Gris', hex: '#9aa0a6' },
  { number: 8, name: 'Naranja', hex: '#e08a2e' },
]

/**
 * Color que le toca al jugador numero "index" (base 0) del equipo indicado.
 * Equipo 1: 1, 3, 5, 7. Equipo 2: 2, 4, 6, 8.
 */
export function colorForSlot(team: 1 | 2, index: number): number {
  return index * 2 + team
}

/** Los colores de un equipo completo, en orden. */
export function colorsForTeam(team: 1 | 2, size: number): number[] {
  return Array.from({ length: size }, (_, index) => colorForSlot(team, index))
}

/** Nombre y color en pantalla del numero de color de AoE2. */
export function colorInfo(colorNumber: number | null | undefined): PlayerColor | null {
  return AOE_COLORS.find((color) => color.number === colorNumber) ?? null
}

class LobbyService {
  /**
   * Ajustes de sala vigentes. Si todavia no se guardo ninguno, devuelve los
   * valores por defecto sin escribir nada en la base.
   */
  async getRoomConfig(): Promise<RoomConfig> {
    const doc = await Settings.findById(ROOM_SETTINGS_ID).lean()
    return { ...DEFAULT_ROOM_CONFIG, ...(doc?.room ?? {}) }
  }

  /** Guarda los ajustes de sala. Lo que no venga en el parche no se toca. */
  async updateRoomConfig(patch: Partial<RoomConfig>): Promise<RoomConfig> {
    const room = { ...(await this.getRoomConfig()), ...patch }

    await Settings.updateOne({ _id: ROOM_SETTINGS_ID }, { $set: { room } }, { upsert: true })

    return room
  }
}

export default new LobbyService()
