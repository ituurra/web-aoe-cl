import mongoose from 'mongoose'

export const DEFAULT_ELO = 1600

export type GameMode = 'solo' | 'team'

/** Traduce el modo logico al campo real en Mongo (igual que el bot de Discord). */
export const ELO_FIELD: Record<GameMode, 'elo_solo' | 'elo_team'> = {
  solo: 'elo_solo',
  team: 'elo_team',
}

export interface PlayerDocument extends mongoose.Document {
  userId: string
  displayName: string
  avatar: string | null
  profileUrl: string | null
  elo_solo: number
  elo_team: number
  isAdmin: boolean
  isTestUser: boolean
  createdAt: Date
}

const playerSchema = new mongoose.Schema<PlayerDocument>({
  userId: { type: String, required: true, unique: true, index: true },
  displayName: { type: String, required: true },
  avatar: { type: String, default: null },
  profileUrl: { type: String, default: null },
  elo_solo: { type: Number, default: DEFAULT_ELO },
  elo_team: { type: Number, default: DEFAULT_ELO },
  isAdmin: { type: Boolean, default: false },
  isTestUser: { type: Boolean, default: false },
  createdAt: { type: Date, default: () => new Date() },
})

export const Player = mongoose.model<PlayerDocument>('Player', playerSchema, 'players')
