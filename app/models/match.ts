import mongoose from 'mongoose'
import type { RoomConfig } from '#models/settings'

export interface MatchPlayer {
  id: string
  name: string
  /**
   * Color de AoE2 (1-8). El equipo 1 usa los impares y el 2 los pares, asi que
   * de un vistazo en la partida se sabe quien es aliado.
   * Las partidas heredadas del bot no lo traen: por eso es opcional.
   */
  color?: number | null
  /** Civilizacion asignada y su puntaje en ese mapa (ver civ_assignment_service). */
  civ?: string | null
  civScore?: number | null
  /** Alternativa de fuerza parecida, por si la principal no gusta. */
  civAlt?: string | null
  civAltScore?: number | null
}

export interface EloChange {
  old: number
  new: number
  change: number
}

export type MatchStatus = 'ongoing' | 'completed' | 'reverted'

/**
 * Datos sacados del archivo de repeticion de AoE2 (.aoe2record), que sube un
 * administrador desde la pagina de la partida.
 *
 * Los genera `scripts/parse_replay.py` (libreria mgz) y los guarda
 * `replay_service.ts`. Mientras la partida no tenga repeticion esto es null y
 * la duracion que se muestra es el tiempo transcurrido hasta el reporte.
 */
export interface ReplayPlayerStats {
  /** Numero de jugador dentro de la repeticion (1-8). */
  number: number
  /** Nombre en el juego, que no tiene por que ser el de Discord. */
  name: string
  /** Id de perfil de la plataforma, si la repeticion lo trae. */
  profileId: number | null
  civilization: string | null
  /**
   * Color de AoE2 (1-8). Es la llave para cruzar estos datos con los jugadores
   * de la liga: la partida ya reparte un color a cada uno.
   */
  color: number | null
  colorName: string | null
  /** Equipo dentro de la repeticion (1 o 2), que no tiene por que ser el de la liga. */
  team: number | null
  winner: boolean
  /** Acciones efectivas por minuto que calcula mgz. */
  eapm: number | null
  /**
   * El mismo APM repartido en el tiempo: un valor por ventana (ver
   * apmBucketSeconds). Promediado sobre toda la partida da de vuelta eapm.
   */
  apmSeries: number[]
  /**
   * Recursos sin gastar y objetos vivos (unidades mas edificios), al ritmo de
   * la repeticion (ver timeseriesSeconds). Los objetos son la medida
   * mas directa de como fue creciendo cada jugador.
   */
  resourcesSeries: number[]
  objectsSeries: number[]
  /** Rating del propio AoE2 cuando se jugo. No es el ELO de la liga. */
  gameElo: number | null
  /** Segundo de partida en que subio a cada edad; null si no llego. */
  feudalAt: number | null
  castleAt: number | null
  imperialAt: number | null
  /**
   * Cuando pulso subir de edad. Siempre antes de llegar: la diferencia con el
   * campo de arriba es lo que tardo la transicion.
   */
  feudalClickedAt: number | null
  castleClickedAt: number | null
  imperialClickedAt: number | null
  /** Unidades encoladas y edificios empezados, por nombre. */
  units: Record<string, number>
  buildings: Record<string, number>
  /** Tecnologias investigadas, con el segundo en que se pidieron. */
  techs: { name: string; at: number | null }[]
}

export interface ReplayStats {
  /** Que genero estos datos, para saber con que se leyo si algo sale raro. */
  source: string
  parsedAt: Date
  /** Nombre del archivo que subio el administrador. */
  fileName: string
  /** Quien lo subio (userId). */
  uploadedBy: string
  /** Duracion real de la partida, en segundos. */
  durationSeconds: number | null
  /** Cuantos segundos cubre cada punto de apmSeries. */
  apmBucketSeconds: number
  /**
   * Segundo de partida de cada punto de resourcesSeries y objectsSeries. El
   * juego no las graba a ritmo constante, asi que se guardan uno a uno.
   */
  timeseriesSeconds: number[]
  /** Quien se rindio y en que segundo. El numero es el de la repeticion. */
  resigns: { player: number; at: number | null }[]
  /** Chat de la partida, sin mensajes repetidos. */
  chat: { at: number | null; player: number | null; name: string | null; message: string }[]
  /** false si la repeticion se corto antes del final. */
  completed: boolean
  /** Mapa y version segun el juego, no segun la liga. */
  map: string | null
  gameVersion: string | null
  dataset: string | null
  playedAt: string | null
  players: ReplayPlayerStats[]
}

export interface MatchDocument extends mongoose.Document {
  game_number: number
  map: string
  team1: MatchPlayer[]
  team2: MatchPlayer[]
  status: MatchStatus
  /** 1 = gana team1, 2 = gana team2, 0 = cancelada (sin cambios de ELO) */
  winner: number | null
  elo_changes: Record<string, EloChange> | null
  /** Copia de los ajustes de sala vigentes cuando se creo la partida. */
  room_config: RoomConfig | null
  reportedBy: string | null
  /** Datos de la repeticion, si algun dia se sube. Ver ReplayStats. */
  replay: ReplayStats | null
  createdAt: Date
  finishedAt: Date | null
}

const matchPlayerSchema = new mongoose.Schema<MatchPlayer>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    color: { type: Number, default: null },
    civ: { type: String, default: null },
    civScore: { type: Number, default: null },
    civAlt: { type: String, default: null },
    civAltScore: { type: Number, default: null },
  },
  { _id: false }
)

const matchSchema = new mongoose.Schema<MatchDocument>({
  game_number: { type: Number, required: true, unique: true, index: true },
  map: { type: String, required: true },
  team1: { type: [matchPlayerSchema], default: [] },
  team2: { type: [matchPlayerSchema], default: [] },
  status: { type: String, default: 'ongoing', enum: ['ongoing', 'completed', 'reverted'] },
  winner: { type: Number, default: null },
  elo_changes: { type: mongoose.Schema.Types.Mixed, default: null },
  room_config: { type: mongoose.Schema.Types.Mixed, default: null },
  reportedBy: { type: String, default: null },
  replay: { type: mongoose.Schema.Types.Mixed, default: null },
  createdAt: { type: Date, default: () => new Date() },
  finishedAt: { type: Date, default: null },
})

/*
 * Se reutiliza el modelo si ya estaba registrado.
 *
 * En desarrollo el hot reload vuelve a importar este archivo cada vez que se
 * toca, y mongoose no deja registrar dos veces el mismo nombre: sin esto, la
 * primera peticion despues de editar un modelo revienta con "Cannot overwrite
 * `Match` model once compiled" y hay que reiniciar el servidor a mano.
 */
export const Match =
  (mongoose.models.Match as mongoose.Model<MatchDocument>) ??
  mongoose.model<MatchDocument>('Match', matchSchema, 'matches')
