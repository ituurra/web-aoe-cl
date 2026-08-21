import { existsSync } from 'node:fs'
import type { HttpContext } from '@adonisjs/core/http'
import app from '@adonisjs/core/services/app'
import mapRotationService from '#services/map_rotation_service'
import mapService, {
  DEFAULT_CIV_SCORE,
  MAP_TYPES,
  MAX_CHANCE,
  MAX_CIV_SCORE,
  MIN_CIV_SCORE,
  isValidCivScore,
  isValidName,
  looseName,
} from '#services/map_service'
import type { MapType } from '#services/map_service'

/** Nombre del archivo de imagen que le corresponde a un mapa. */
function imageFileOf(name: string): string {
  return `${looseName(name)}.png`
}

/** Si la imagen del mapa esta puesta en public/maps. */
function hasImage(name: string): boolean {
  return existsSync(app.makePath('public/maps', imageFileOf(name)))
}

function parseType(value: unknown): MapType | null {
  if (typeof value !== 'string' || !value) return null
  return (MAP_TYPES as readonly string[]).includes(value) ? (value as MapType) : null
}

export default class AdminMapsController {
  async index({ inertia }: HttpContext) {
    const [maps, civs] = await Promise.all([mapService.list(), mapService.knownCivs()])

    return inertia.render('Admin/Maps', {
      maps: maps.map((m) => ({
        name: m.name,
        slug: looseName(m.name),
        chance: m.chance ?? 0,
        type: m.type ?? null,
        chosenTimes: m.chosen_times ?? 0,
        civCount: Object.keys(m.civ_rating ?? {}).length,
        hasImage: hasImage(m.name),
      })),
      civs,
      mapTypes: MAP_TYPES,
      defaultCivScore: DEFAULT_CIV_SCORE,
      forced: mapRotationService.getForcedMap(),
      lastSelected: mapRotationService.getLastSelectedMap(),
    })
  }

  /** Alta de un mapa nuevo. */
  async store({ request, response, session }: HttpContext) {
    const name = String(request.input('name') ?? '').trim()
    const chance = Number(request.input('chance'))
    const type = parseType(request.input('type'))
    const copyCivsFrom = request.input('copyCivsFrom') || null

    if (!isValidName(name)) {
      session.flash('error', 'El nombre del mapa debe tener entre 2 y 40 letras, sin puntos.')
      return response.redirect().back()
    }

    if (!Number.isFinite(chance) || chance < 0 || chance > MAX_CHANCE) {
      session.flash('error', `La probabilidad debe estar entre 0 y ${MAX_CHANCE}.`)
      return response.redirect().back()
    }

    if (await mapService.findByLooseName(name)) {
      session.flash('error', `Ya existe un mapa llamado "${name}".`)
      return response.redirect().back()
    }

    if (copyCivsFrom && !(await mapService.findByName(copyCivsFrom))) {
      session.flash('error', 'El mapa del que querías copiar las civs no existe.')
      return response.redirect().back()
    }

    await mapService.create({ name, type, chance, copyCivsFrom })

    session.flash(
      'success',
      `Mapa "${name}" creado. Deja su imagen en public/maps/${imageFileOf(name)}.`
    )
    return response.redirect().back()
  }

  /**
   * Borra un mapa del catalogo. El historial no se toca: las partidas guardan
   * el nombre del mapa como texto.
   */
  async destroy({ request, response, session }: HttpContext) {
    const name = String(request.input('name') ?? '')

    const map = await mapService.findByName(name)
    if (!map) return response.notFound('Mapa no encontrado.')

    // Si estaba forzado, se libera: si no, la proxima partida buscaria un mapa
    // que ya no existe y caeria en el sorteo normal sin avisar.
    if (mapRotationService.getForcedMap() === map.name) {
      mapRotationService.setForcedMap(null)
    }

    await mapService.remove(map.name)

    session.flash('success', `Mapa "${map.name}" eliminado del catálogo.`)
    return response.redirect().back()
  }

  async updateChance({ request, response, session }: HttpContext) {
    const name = String(request.input('name') ?? '')
    const chance = Number(request.input('chance'))

    if (!Number.isFinite(chance) || chance < 0 || chance > MAX_CHANCE) {
      session.flash('error', `La probabilidad debe estar entre 0 y ${MAX_CHANCE}.`)
      return response.redirect().back()
    }

    const map = await mapService.findByName(name)
    if (!map) return response.notFound('Mapa no encontrado.')

    await mapService.setChance(map.name, chance)
    return response.redirect().back()
  }

  async forceMap({ request, response, session }: HttpContext) {
    const name = request.input('name')

    if (!name) {
      mapRotationService.setForcedMap(null)
      return response.redirect().back()
    }

    const map = await mapService.findByLooseName(String(name))
    if (!map) {
      session.flash('error', `No existe el mapa "${name}".`)
      return response.redirect().back()
    }

    mapRotationService.setForcedMap(map.name)
    return response.redirect().back()
  }

  async resetChosenTimes({ response }: HttpContext) {
    await mapService.resetChosenTimes()
    return response.redirect().back()
  }

  /** Editor de las civilizaciones de un mapa. */
  async showCivs({ params, inertia, response }: HttpContext) {
    const map = await mapService.findByLooseName(params.map)
    if (!map) return response.notFound('Mapa no encontrado.')

    const civRating = map.civ_rating ?? {}

    return inertia.render('Admin/MapCivs', {
      map: {
        name: map.name,
        slug: looseName(map.name),
        type: map.type ?? null,
        chance: map.chance ?? 0,
        chosenTimes: map.chosen_times ?? 0,
        imageFile: imageFileOf(map.name),
        hasImage: hasImage(map.name),
      },
      civs: Object.entries(civRating)
        .map(([name, score]) => ({ name, score: Number(score) }))
        .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)),
      limits: { min: MIN_CIV_SCORE, max: MAX_CIV_SCORE, defaultScore: DEFAULT_CIV_SCORE },
    })
  }

  /**
   * Guarda de una vez la tabla completa de civilizaciones del mapa. Se manda
   * entera (y no cambio por cambio) para que agregar, renombrar, editar y
   * quitar sea una sola escritura y no queden estados a medias.
   */
  async updateCivs({ params, request, response, session }: HttpContext) {
    const map = await mapService.findByLooseName(params.map)
    if (!map) return response.notFound('Mapa no encontrado.')

    const submitted = request.input('civs')
    if (!Array.isArray(submitted)) {
      session.flash('error', 'No llegó ninguna civilización.')
      return response.redirect().back()
    }

    const civRating: Record<string, number> = {}

    for (const entry of submitted) {
      const name = String(entry?.name ?? '').trim()

      if (!isValidName(name, 30)) {
        session.flash('error', `Nombre de civilización inválido: "${name}".`)
        return response.redirect().back()
      }

      if (!isValidCivScore(entry?.score)) {
        session.flash(
          'error',
          `El puntaje de ${name} debe ser un número entero entre ${MIN_CIV_SCORE} y ${MAX_CIV_SCORE}.`
        )
        return response.redirect().back()
      }

      if (name in civRating) {
        session.flash('error', `La civilización "${name}" está repetida.`)
        return response.redirect().back()
      }

      civRating[name] = Number(entry.score)
    }

    await mapService.setCivRating(map.name, civRating)

    session.flash(
      'success',
      `Guardadas ${Object.keys(civRating).length} civilizaciones de ${map.name}.`
    )
    return response.redirect().back()
  }

  /** Agrega una civilizacion a todos los mapas que no la tengan. */
  async addCivEverywhere({ request, response, session }: HttpContext) {
    const name = String(request.input('name') ?? '').trim()
    const score = request.input('score', DEFAULT_CIV_SCORE)

    if (!isValidName(name, 30)) {
      session.flash('error', 'El nombre de la civilización debe tener entre 2 y 30 letras.')
      return response.redirect().back()
    }

    if (!isValidCivScore(score)) {
      session.flash(
        'error',
        `El puntaje debe ser entero entre ${MIN_CIV_SCORE} y ${MAX_CIV_SCORE}.`
      )
      return response.redirect().back()
    }

    const changed = await mapService.addCivEverywhere(name, Number(score))

    session.flash(
      'success',
      changed
        ? `${name} agregada a ${changed} mapa(s) con puntaje ${score}.`
        : `${name} ya estaba en todos los mapas.`
    )
    return response.redirect().back()
  }

  /** Quita una civilizacion de todos los mapas. */
  async removeCivEverywhere({ request, response, session }: HttpContext) {
    const name = String(request.input('name') ?? '').trim()

    if (!isValidName(name, 30)) {
      session.flash('error', 'Nombre de civilización inválido.')
      return response.redirect().back()
    }

    const changed = await mapService.removeCivEverywhere(name)

    session.flash('success', `${name} quitada de ${changed} mapa(s).`)
    return response.redirect().back()
  }
}
