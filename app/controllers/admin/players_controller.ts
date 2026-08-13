import type { HttpContext } from '@adonisjs/core/http'
import { Player } from '#models/player'
import type { GameMode } from '#models/player'
import playerService from '#services/player_service'
import queueService from '#services/queue_service'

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
    const mode = request.input('mode') as GameMode
    const elo = Number(request.input('elo'))

    if (!['solo', 'team'].includes(mode) || !Number.isFinite(elo)) {
      session.flash('error', 'Modo o ELO invalido.')
      return response.redirect().back()
    }

    await playerService.setElo(userId, mode, Math.round(elo))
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
    const mode = queueService.kick(userId)

    if (!mode) session.flash('error', 'Ese jugador no estaba en ninguna cola.')

    return response.redirect().back()
  }
}
