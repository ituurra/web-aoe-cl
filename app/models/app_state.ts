import mongoose from 'mongoose'

/*
 * Estado de la aplicacion que debe sobrevivir a un reinicio.
 *
 * Es una tabla de clave y valor a proposito: son dos o tres cosas sueltas (la
 * cola, la rotacion de mapas) que no justifican una coleccion cada una y que no
 * se consultan nunca por su contenido, solo por su clave.
 *
 * Sigue habiendo una sola instancia de la app: esto evita perder la cola al
 * reiniciar, pero no reparte el estado entre varios procesos. Para eso harian
 * falta Redis y un transporte compartido para Transmit.
 */

/** Cola de matchmaking: los jugadores esperando, en orden de llegada. */
export const QUEUE_STATE = 'queue'

/** Rotacion de mapas: el mapa forzado y el ultimo que salio. */
export const MAP_ROTATION_STATE = 'map_rotation'

/** Sin extender Document: la clave es un texto nuestro, no un ObjectId. */
export interface AppStateDocument {
  _id: string
  value: unknown
  updatedAt: Date
}

const appStateSchema = new mongoose.Schema<AppStateDocument>({
  _id: { type: String, required: true },
  value: { type: mongoose.Schema.Types.Mixed, default: null },
  updatedAt: { type: Date, default: () => new Date() },
})

export const AppState =
  (mongoose.models.AppState as mongoose.Model<AppStateDocument>) ??
  mongoose.model<AppStateDocument>('AppState', appStateSchema, 'app_state')

/**
 * Lee un estado guardado. Devuelve null si no hay nada o si la base no esta
 * disponible: perder la cola es malo, pero tumbar la app por eso es peor.
 */
export async function readState<T>(key: string): Promise<T | null> {
  try {
    const doc = await AppState.findById(key).lean()
    return (doc?.value as T) ?? null
  } catch {
    return null
  }
}

/** Guarda un estado. Los fallos se tragan por el mismo motivo. */
export async function writeState(key: string, value: unknown): Promise<void> {
  try {
    await AppState.updateOne(
      { _id: key },
      { $set: { value, updatedAt: new Date() } },
      { upsert: true }
    )
  } catch {
    // Ignorado a proposito: la app sigue funcionando con el estado en memoria.
  }
}
