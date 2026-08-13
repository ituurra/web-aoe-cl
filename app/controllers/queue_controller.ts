import type { HttpContext } from '@adonisjs/core/http'
import queueService from '#services/queue_service'
import matchService from '#services/match_service'

export default class QueueController {
  async show({ inertia, player }: HttpContext) {
    const ongoing = await matchService.findOngoingForPlayer(player!.userId)

    return inertia.render('Queue', {
      queue: queueService.getState(),
      ongoingMatch: ongoing ? { gameNumber: ongoing.game_number, map: ongoing.map } : null,
    })
  }

  async join({ params, response, session, player }: HttpContext) {
    try {
      if (params.mode && params.mode !== 'team') {
        throw new Error('Modo invalido')
      }
      await queueService.join(player!.userId)
    } catch (error) {
      session.flash('error', error.message)
    }

    return response.redirect().back()
  }

  /** Lanza la partida. Solo puede hacerlo alguien que este en esa cola. */
  async start({ params, response, session, player }: HttpContext) {
    try {
      if (params.mode && params.mode !== 'team') {
        throw new Error('Modo invalido')
      }
      const gameNumber = await queueService.start(player!.userId)
      return response.redirect(`/matches/${gameNumber}`)
    } catch (error) {
      session.flash('error', error.message)
      return response.redirect().back()
    }
  }

  async leave({ params, response, session, player }: HttpContext) {
    try {
      if (params.mode && params.mode !== 'team') {
        throw new Error('Modo invalido')
      }
      queueService.leave(player!.userId)
    } catch (error) {
      session.flash('error', error.message)
    }

    return response.redirect().back()
  }

  /** Estado actual de la cola en JSON, usado por el cliente al reconectar. */
  async state({ response }: HttpContext) {
    return response.json(queueService.getState())
  }
}
