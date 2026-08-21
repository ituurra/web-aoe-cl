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
  createdAt: { type: Date, default: () => new Date() },
  finishedAt: { type: Date, default: null },
})

export const Match = mongoose.model<MatchDocument>('Match', matchSchema, 'matches')
