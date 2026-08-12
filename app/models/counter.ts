import mongoose from 'mongoose'

export const GAME_NUMBER_COUNTER = 'game_number'

export interface CounterDocument {
  _id: string
  seq: number
}

const counterSchema = new mongoose.Schema<CounterDocument>({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
})

export const Counter = mongoose.model<CounterDocument>('Counter', counterSchema, 'counters')
