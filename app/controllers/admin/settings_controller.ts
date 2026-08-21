import type { HttpContext } from '@adonisjs/core/http'
import { DEFAULT_ROOM_CONFIG, ROOM_CONFIG_OPTIONS } from '#models/settings'
import type { RoomConfig } from '#models/settings'
import lobbyService, { AOE_COLORS } from '#services/lobby_service'

/** Ajustes de texto y la lista de valores que acepta cada uno. */
const TEXT_FIELDS = Object.keys(ROOM_CONFIG_OPTIONS) as Array<keyof typeof ROOM_CONFIG_OPTIONS>

const MIN_POPULATION = 25
const MAX_POPULATION = 1000

/**
 * Una casilla puede llegar como booleano (Inertia manda JSON) o como texto si
 * algun dia el formulario se enviara a la antigua. "false" en texto es
 * verdadero para Boolean(), asi que se compara explicitamente.
 */
function asBoolean(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1' || value === 'on'
}

export default class AdminSettingsController {
  async index({ inertia }: HttpContext) {
    return inertia.render('Admin/Settings', {
      room: await lobbyService.getRoomConfig(),
      options: ROOM_CONFIG_OPTIONS,
      defaults: DEFAULT_ROOM_CONFIG,
      colors: AOE_COLORS,
    })
  }

  /**
   * Guarda los ajustes. Cada campo se valida contra su lista de opciones: asi
   * un valor inventado no queda guardado y mostrandose en todas las partidas.
   */
  async update({ request, response, session }: HttpContext) {
    const patch: Partial<RoomConfig> = {}

    for (const field of TEXT_FIELDS) {
      const value = request.input(field)
      if (value === undefined || value === null) continue

      const allowed = ROOM_CONFIG_OPTIONS[field] as readonly string[]
      if (!allowed.includes(value)) {
        session.flash('error', `Valor invalido para ${field}: "${value}".`)
        return response.redirect().back()
      }

      patch[field] = value
    }

    const population = Number(request.input('population'))
    if (
      !Number.isFinite(population) ||
      population < MIN_POPULATION ||
      population > MAX_POPULATION
    ) {
      session.flash('error', `La poblacion debe estar entre ${MIN_POPULATION} y ${MAX_POPULATION}.`)
      return response.redirect().back()
    }
    patch.population = Math.round(population)

    patch.lockTeams = asBoolean(request.input('lockTeams'))
    patch.allTechs = asBoolean(request.input('allTechs'))
    patch.randomPositions = asBoolean(request.input('randomPositions'))

    await lobbyService.updateRoomConfig(patch)

    session.flash('success', 'Ajustes de sala guardados.')
    return response.redirect().back()
  }

  /** Vuelve a los valores por defecto de la liga. */
  async reset({ response, session }: HttpContext) {
    await lobbyService.updateRoomConfig({ ...DEFAULT_ROOM_CONFIG })

    session.flash('success', 'Ajustes restaurados a los valores por defecto.')
    return response.redirect().back()
  }
}
