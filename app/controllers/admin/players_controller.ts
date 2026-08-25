import type { HttpContext } from '@adonisjs/core/http'
import { Player } from '#models/player'
import playerService from '#services/player_service'
import queueService from '#services/queue_service'
import matchService from '#services/match_service'

export default class AdminPlayersController {
  async index({ inertia }: HttpContext) {
    const players = await Player.find({}).sort({ displayName: 1 }).lean()

    return inertia.render('Admin/Players', {
      players: players.map((p) => playerService.toDTO(p)),
      queue: queueService.getState(),
    })
  }

  async setElo({ request, response, session }: HttpContext) {
    const userId = request.input('userId')
    const elo = Number(request.input('elo'))

    if (!Number.isFinite(elo) || elo < 0 || elo > 5000) {
      session.flash('error', 'El ELO debe ser un numero entre 0 y 5000.')
      return response.redirect().back()
    }

    const target = await playerService.findById(userId)
    if (!target) return response.notFound('Jugador no encontrado.')

    await playerService.setElo(userId, Math.round(elo))
    return response.redirect().back()
  }

  /**
   * Guarda el id de perfil de AoE2 de un jugador.
   *
   * Es lo que permite que la web encuentre sola sus partidas en la API del
   * juego y baje la repeticion sin que nadie la suba. Se saca de la URL del
   * perfil oficial del jugador.
   */
  async setAoeProfile({ request, response, session }: HttpContext) {
    const userId = request.input('userId')
    const raw = String(request.input('aoeProfileId') ?? '').trim()

    const target = await playerService.findById(userId)
    if (!target) return response.notFound('Jugador no encontrado.')

    // Vaciar el campo es una operacion valida: deja de buscarle partidas.
    if (raw === '') {
      await Player.updateOne({ userId }, { $set: { aoeProfileId: null } })
      return response.redirect().back()
    }

    const profileId = Number(raw)
    if (!Number.isInteger(profileId) || profileId <= 0) {
      session.flash('error', 'El id de perfil de AoE2 es un número, el que sale en su perfil.')
      return response.redirect().back()
    }

    await Player.updateOne({ userId }, { $set: { aoeProfileId: profileId } })
    return response.redirect().back()
  }

  async toggleAdmin({ request, response, session, player }: HttpContext) {
    const userId = request.input('userId')

    if (userId === player!.userId) {
      session.flash('error', 'No puedes quitarte a ti mismo el rol de administrador.')
      return response.redirect().back()
    }

    const target = await playerService.findById(userId)
    if (!target) return response.notFound('Jugador no encontrado.')

    if (playerService.isConfiguredAdmin(userId)) {
      session.flash(
        'error',
        `${target.displayName} es administrador permanente (definido en ADMIN_DISCORD_IDS). Para quitarle el rol, sacalo de esa variable en el .env.`
      )
      return response.redirect().back()
    }

    await Player.updateOne({ userId }, { $set: { isAdmin: !target.isAdmin } })
    return response.redirect().back()
  }

  async kickFromQueue({ request, response, session }: HttpContext) {
    const userId = request.input('userId')

    if (!queueService.kick(userId)) {
      session.flash('error', 'Ese jugador no estaba en la cola.')
    }

    return response.redirect().back()
  }

  async deletePlayer({ request, response, session, player }: HttpContext) {
    const userId = request.input('userId')

    if (userId === player!.userId) {
      session.flash('error', 'No puedes borrarte a ti mismo.')
      return response.redirect().back()
    }

    const target = await playerService.findById(userId)
    if (!target) return response.notFound('Jugador no encontrado.')

    if (playerService.isConfiguredAdmin(userId)) {
      session.flash(
        'error',
        `${target.displayName} es administrador permanente (definido en ADMIN_DISCORD_IDS). No se puede borrar desde el panel.`
      )
      return response.redirect().back()
    }

    const ongoing = await matchService.findOngoingForPlayer(userId)
    if (ongoing) {
      session.flash('error', 'No se puede borrar un jugador que está en una partida en curso.')
      return response.redirect().back()
    }

    queueService.kick(userId)
    await Player.deleteOne({ userId })

    session.flash('success', 'Jugador borrado correctamente.')
    return response.redirect().back()
  }
}
