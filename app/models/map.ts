import mongoose from 'mongoose'

export interface MapDocument extends mongoose.Document {
  name: string
  chance: number
  type: string | null
  chosen_times: number
  civ_rating: Record<string, number>
}

const mapSchema = new mongoose.Schema<MapDocument>({
  name: { type: String, required: true, unique: true },
  chance: { type: Number, default: 1 },
  type: { type: String, default: null },
  chosen_times: { type: Number, default: 0 },
  civ_rating: { type: mongoose.Schema.Types.Mixed, default: {} },
})

export const GameMap =
  (mongoose.models.Map as mongoose.Model<MapDocument>) ??
  mongoose.model<MapDocument>('Map', mapSchema, 'maps')
