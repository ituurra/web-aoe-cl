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

    // La cola y la rotacion de mapas viven en memoria mientras la app corre,
    // pero se guardan en Mongo: aqui se recuperan tras un reinicio, para no
    // perder a la gente que ya estaba esperando ni el mapa forzado.
    const { default: queueService } = await import('#services/queue_service')
    const { default: mapRotationService } = await import('#services/map_rotation_service')

    await Promise.all([queueService.hydrate(), mapRotationService.hydrate()])
  }

  async shutdown() {
    await mongoose.disconnect()
  }
}
