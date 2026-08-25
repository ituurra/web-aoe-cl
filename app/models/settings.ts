import mongoose from 'mongoose'

/**
 * Ajustes de la sala de AoE2 con la que se juega la liga.
 *
 * Son unicos para toda la liga (un solo documento, ROOM_SETTINGS_ID) y se
 * editan desde /admin/ajustes. Cada partida guarda una copia de estos valores
 * al crearse, para que el historial siga mostrando la configuracion con la que
 * realmente se jugo aunque despues se cambien.
 */

export const ROOM_SETTINGS_ID = 'room'

export interface RoomConfig {
  /** Tipo de partida: mapa aleatorio, muerte subita, regicidio... */
  gameType: string
  mapSize: string
  difficulty: string
  gameSpeed: string
  population: number
  startingAge: string
  startingResources: string
  victory: string
  revealMap: string
  /** Equipos bloqueados: nadie puede cambiarse de equipo dentro de la sala. */
  lockTeams: boolean
  allTechs: boolean
  /**
   * true  = el juego reparte las posiciones del mapa al azar.
   * false = cada jugador elige su posicion en la sala.
   */
  randomPositions: boolean
}

/** Valores por defecto de la liga, los que se usan si nadie toca nada. */
export const DEFAULT_ROOM_CONFIG: RoomConfig = {
  gameType: 'Mapa aleatorio',
  mapSize: 'Normal',
  difficulty: 'Muy difícil',
  gameSpeed: 'Rápida',
  population: 200,
  startingAge: 'Oscura',
  startingResources: 'Estándar',
  victory: 'Conquista',
  revealMap: 'Normal',
  lockTeams: true,
  allTechs: false,
  randomPositions: true,
}

/** Opciones que ofrece el panel de admin para cada ajuste de texto. */
export const ROOM_CONFIG_OPTIONS = {
  gameType: ['Mapa aleatorio', 'Imperio perdido', 'Muerte súbita', 'Regicidio', 'Rey de la colina'],
  mapSize: ['Diminuto', 'Pequeño', 'Mediano', 'Normal', 'Grande', 'Gigante'],
  difficulty: ['Fácil', 'Moderada', 'Difícil', 'Muy difícil', 'Extrema'],
  gameSpeed: ['Lenta', 'Normal', 'Rápida'],
  startingAge: ['Oscura', 'Feudal', 'Castillos', 'Imperial', 'Post-imperial'],
  startingResources: ['Estándar', 'Baja', 'Media', 'Alta'],
  victory: ['Conquista', 'Reliquias', 'Maravilla', 'Puntuación', 'Tiempo límite'],
  revealMap: ['Normal', 'Explorado', 'Todo visible'],
} as const

export interface SettingsDocument {
  _id: string
  room: RoomConfig
}

const settingsSchema = new mongoose.Schema<SettingsDocument>({
  _id: { type: String, required: true },
  room: { type: mongoose.Schema.Types.Mixed, default: () => ({ ...DEFAULT_ROOM_CONFIG }) },
})

export const Settings =
  (mongoose.models.Settings as mongoose.Model<SettingsDocument>) ??
  mongoose.model<SettingsDocument>('Settings', settingsSchema, 'settings')
