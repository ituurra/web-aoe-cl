import type { ApplicationService } from '@adonisjs/core/types'
import mongoose from 'mongoose'
import env from '#start/env'

export default class MongodbProvider {
  constructor(protected app: ApplicationService) {}

  async ready() {
    mongoose.set('strictQuery', true)
    await mongoose.connect(env.get('MONGO_URI'))
  }

  async shutdown() {
    await mongoose.disconnect()
  }
}
