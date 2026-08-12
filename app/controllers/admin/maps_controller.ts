import type { HttpContext } from '@adonisjs/core/http'
import { GameMap } from '#models/map'
import type { GameMode } from '#models/player'
import mapRotationService from '#services/map_rotation_service'

export default class AdminMapsController {
  async index({ inertia }: HttpContext) {
    const maps = await mapRotationService.listMaps()

    return inertia.render('Admin/Maps', {
      maps: maps.map((m) => ({
        name: m.name,
        chance: m.chance ?? 0,
        type: m.type ?? null,
        chosenTimes: m.chosen_times ?? 0,
        civCount: Object.keys(m.civ_rating ?? {}).length,
      })),
      forced: {
        solo: mapRotationService.getForcedMap('solo'),
        team: mapRotationService.getForcedMap('team'),
      },
      lastSelected: mapRotationService.getLastSelectedMap(),
    })
  }

  async updateChance({ request, response, session }: HttpContext) {
    const name = request.input('name')
    const chance = Number(request.input('chance'))

    if (!Number.isFinite(chance) || chance < 0) {
      session.flash('error', 'La probabilidad debe ser un numero mayor o igual a 0.')
      return response.redirect().back()
    }

    await GameMap.updateOne({ name }, { $set: { chance } })
    return response.redirect().back()
  }

  async forceMap({ request, response, session }: HttpContext) {
    const mode = request.input('mode') as GameMode
    const name = request.input('name')

    if (!name) {
      mapRotationService.setForcedMap(mode, null)
      return response.redirect().back()
    }

    const map = await mapRotationService.findByLooseName(name)
    if (!map) {
      session.flash('error', `No existe el mapa "${name}".`)
      return response.redirect().back()
    }

    mapRotationService.setForcedMap(mode, map.name)
    return response.redirect().back()
  }

  async resetChosenTimes({ response }: HttpContext) {
    await mapRotationService.resetChosenTimes()
    return response.redirect().back()
  }
}
