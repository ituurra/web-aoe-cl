import mongoose from 'mongoose'
import type { GameMode } from '#models/player'

export interface MatchPlayer {
  id: string
  name: string
}

export interface EloChange {
  old: number
  new: number
  change: number
}

export type MatchStatus = 'ongoing' | 'completed' | 'reverted'

export interface MatchDocument extends mongoose.Document {
  game_number: number
  mode: GameMode
  map: string
  team1: MatchPlayer[]
  team2: MatchPlayer[]
  status: MatchStatus
  /** 1 = gana team1, 2 = gana team2, 0 = cancelada (sin cambios de ELO) */
  winner: number | null
  elo_changes: Record<string, EloChange> | null
  reportedBy: string | null
  createdAt: Date
  finishedAt: Date | null
}

const matchPlayerSchema = new mongoose.Schema<MatchPlayer>(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
  },
  { _id: false }
)

const matchSchema = new mongoose.Schema<MatchDocument>({
  game_number: { type: Number, required: true, unique: true, index: true },
  mode: { type: String, required: true, enum: ['solo', 'team'] },
  map: { type: String, required: true },
  team1: { type: [matchPlayerSchema], default: [] },
  team2: { type: [matchPlayerSchema], default: [] },
  status: { type: String, default: 'ongoing', enum: ['ongoing', 'completed', 'reverted'] },
  winner: { type: Number, default: null },
  elo_changes: { type: mongoose.Schema.Types.Mixed, default: null },
  reportedBy: { type: String, default: null },
  createdAt: { type: Date, default: () => new Date() },
  finishedAt: { type: Date, default: null },
})

export const Match = mongoose.model<MatchDocument>('Match', matchSchema, 'matches')
