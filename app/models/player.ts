import mongoose from 'mongoose'

export const DEFAULT_ELO = 1600

/**
 * El campo en Mongo se sigue llamando "elo_team" porque es el que traia la base
 * del bot de Discord y el historial heredado depende de el. Ya no hay un
 * segundo modo, asi que hacia afuera (DTO, paginas, panel) es simplemente
 * "elo": la liga tiene un solo rating.
 */
export const ELO_FIELD = 'elo_team'

export interface PlayerDocument extends mongoose.Document {
  userId: string
  displayName: string
  avatar: string | null
  profileUrl: string | null
  elo_team: number
  /**
   * Id de perfil de Age of Empires II DE, el numero que sale en la URL de su
   * perfil oficial. Con el se busca la partida en la API del juego para bajar
   * la repeticion sin que nadie la suba a mano.
   */
  aoeProfileId: number | null
  isAdmin: boolean
  isTestUser: boolean
  createdAt: Date
}

const playerSchema = new mongoose.Schema<PlayerDocument>({
  userId: { type: String, required: true, unique: true, index: true },
  displayName: { type: String, required: true },
  avatar: { type: String, default: null },
  profileUrl: { type: String, default: null },
  elo_team: { type: Number, default: DEFAULT_ELO },
  aoeProfileId: { type: Number, default: null },
  isAdmin: { type: Boolean, default: false },
  isTestUser: { type: Boolean, default: false },
  createdAt: { type: Date, default: () => new Date() },
})

export const Player =
  (mongoose.models.Player as mongoose.Model<PlayerDocument>) ??
  mongoose.model<PlayerDocument>('Player', playerSchema, 'players')
