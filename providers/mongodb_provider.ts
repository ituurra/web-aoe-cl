import type { ApplicationService } from '@adonisjs/core/types'
import mongoose from 'mongoose'
import env from '#start/env'

export default class MongodbProvider {
  constructor(protected app: ApplicationService) {}

  async ready() {
    // Los tests unitarios prueban funciones puras (ELO, equipos, civs) y no
    // deben exigir un Mongo levantado para correr. Un test que necesite base
    // se conecta el mismo.
    if (this.app.inTest) return

    mongoose.set('strictQuery', true)
    await mongoose.connect(env.get('MONGO_URI'))
  }

  async shutdown() {
    await mongoose.disconnect()
  }
}
