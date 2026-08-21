/*
|--------------------------------------------------------------------------
| Catalogo de mapas y sus civilizaciones
|--------------------------------------------------------------------------
|
| Alta, baja y edicion de los mapas y del puntaje de cada civilizacion en cada
| uno. El sorteo del mapa de cada partida vive aparte, en
| map_rotation_service.ts: esto es solo el catalogo que ese sorteo consulta.
*/

import { GameMap } from '#models/map'

/** Tipos de mapa que usa la liga (los mismos que traia la base del bot). */
export const MAP_TYPES = ['open', 'closed', 'hybrid', 'semi-open', 'water'] as const

export type MapType = (typeof MAP_TYPES)[number]

/** Puntaje que se asume para una civ que el mapa no califica. */
export const DEFAULT_CIV_SCORE = 90

export const MIN_CIV_SCORE = 0
export const MAX_CIV_SCORE = 100
export const MAX_CHANCE = 1000

/**
 * Forma canonica de un nombre: sin mayusculas ni espacios.
 *
 * Sirve para dos cosas: comparar nombres sin que "Team Islands" y
 * "team islands" sean mapas distintos, y armar el nombre del archivo de imagen
 * (public/maps/teamislands.png) y la URL del panel.
 */
export function looseName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, '')
}

/**
 * Nombres validos de mapa y de civilizacion: letras, numeros, espacios,
 * guiones y apostrofes.
 *
 * El punto queda fuera a proposito: los puntajes se guardan como claves dentro
 * de civ_rating y en Mongo el punto separa niveles de un documento, asi que una
 * civ llamada "A.B" escribiria en el sitio equivocado.
 */
const NAME_PATTERN = /^[\p{L}\p{N} '-]+$/u

export function isValidName(name: unknown, maxLength = 40): name is string {
  if (typeof name !== 'string') return false

  const trimmed = name.trim()
  return trimmed.length >= 2 && trimmed.length <= maxLength && NAME_PATTERN.test(trimmed)
}

/**
 * Un puntaje de civilizacion valido: entero entre 0 y 100.
 *
 * Se acepta el numero en texto porque puede venir de un formulario, pero no
 * null ni cadena vacia: Number() los convierte en 0 y guardaria un puntaje que
 * nadie escribio.
 */
export function isValidCivScore(value: unknown): boolean {
  if (typeof value !== 'number' && typeof value !== 'string') return false
  if (typeof value === 'string' && value.trim() === '') return false

  const score = Number(value)
  return Number.isInteger(score) && score >= MIN_CIV_SCORE && score <= MAX_CIV_SCORE
}

export interface KnownCiv {
  name: string
  /** En cuantos mapas esta calificada. */
  maps: number
  /** Promedio de su puntaje en esos mapas, con un decimal. */
  average: number
}

class MapService {
  async list() {
    return GameMap.find({}).sort({ name: 1 }).lean()
  }

  async findByName(name: string) {
    return GameMap.findOne({ name }).lean()
  }

  /** Busca un mapa ignorando mayusculas y espacios. */
  async findByLooseName(name: string) {
    const target = looseName(name)
    const maps = await GameMap.find({}).lean()

    return maps.find((m) => looseName(m.name) === target) ?? null
  }

  /**
   * Crea un mapa. Si se indica copyCivsFrom, arranca con los puntajes de ese
   * mapa: es lo comodo cuando se agrega una variante y no se quieren escribir
   * las 45 civilizaciones a mano.
   */
  async create(data: {
    name: string
    type: MapType | null
    chance: number
    copyCivsFrom?: string | null
  }) {
    const name = data.name.trim()

    const source = data.copyCivsFrom ? await this.findByName(data.copyCivsFrom) : null
    const civRating = source?.civ_rating ?? {}

    await GameMap.create({
      name,
      type: data.type,
      chance: data.chance,
      chosen_times: 0,
      civ_rating: civRating,
    })

    return this.findByName(name)
  }

  /**
   * Borra un mapa del catalogo. Las partidas ya jugadas guardan el nombre del
   * mapa como texto, asi que su historial no se ve afectado.
   */
  async remove(name: string) {
    await GameMap.deleteOne({ name })
  }

  async setChance(name: string, chance: number) {
    await GameMap.updateOne({ name }, { $set: { chance } })
  }

  async setType(name: string, type: MapType | null) {
    await GameMap.updateOne({ name }, { $set: { type } })
  }

  async resetChosenTimes() {
    await GameMap.updateMany({}, { $set: { chosen_times: 0 } })
  }

  /** Reemplaza de una vez todos los puntajes de civilizacion de un mapa. */
  async setCivRating(name: string, civRating: Record<string, number>) {
    await GameMap.updateOne({ name }, { $set: { civ_rating: civRating } })
  }

  /**
   * Todas las civilizaciones que aparecen en algun mapa, con en cuantos esta y
   * su puntaje promedio. Es la lista que se ve en el panel.
   */
  async knownCivs(): Promise<KnownCiv[]> {
    const maps = await GameMap.find({}).lean()

    const totals = new Map<string, { sum: number; maps: number }>()
    for (const map of maps) {
      for (const [civ, score] of Object.entries(map.civ_rating ?? {})) {
        const entry = totals.get(civ) ?? { sum: 0, maps: 0 }
        entry.sum += Number(score) || 0
        entry.maps++
        totals.set(civ, entry)
      }
    }

    return [...totals.entries()]
      .map(([name, { sum, maps: count }]) => ({
        name,
        maps: count,
        average: Math.round((sum / count) * 10) / 10,
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  /**
   * Agrega una civilizacion a todos los mapas que no la tengan (una civ nueva
   * de una expansion, por ejemplo). A los mapas que ya la califican no se les
   * toca el puntaje.
   */
  async addCivEverywhere(civ: string, score: number): Promise<number> {
    const field = `civ_rating.${civ}`

    const result = await GameMap.updateMany(
      { [field]: { $exists: false } },
      { $set: { [field]: score } }
    )

    return result.modifiedCount
  }

  /** Quita una civilizacion de todos los mapas. */
  async removeCivEverywhere(civ: string): Promise<number> {
    const field = `civ_rating.${civ}`

    const result = await GameMap.updateMany(
      { [field]: { $exists: true } },
      { $unset: { [field]: '' } }
    )

    return result.modifiedCount
  }
}

export default new MapService()
