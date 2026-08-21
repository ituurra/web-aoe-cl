import type { HttpContext } from '@adonisjs/core/http'
import lobbyService from '#services/lobby_service'
import queueService from '#services/queue_service'
import matchService from '#services/match_service'

export default class QueueController {
  async show({ inertia, player }: HttpContext) {
    const ongoing = await matchService.findOngoingForPlayer(player!.userId)

    return inertia.render('Queue', {
      queue: queueService.getState(),
      // Se muestra antes de lanzar para que todos sepan con que ajustes se
      // va a crear la sala.
      roomConfig: await lobbyService.getRoomConfig(),
      ongoingMatch: ongoing ? { gameNumber: ongoing.game_number, map: ongoing.map } : null,
    })
  }

  async join({ response, session, player }: HttpContext) {
    try {
      await queueService.join(player!.userId)
    } catch (error) {
      session.flash('error', (error as Error).message)
    }

    return response.redirect().back()
  }

  /** Lanza la partida. Solo puede hacerlo alguien que este en la cola. */
  async start({ response, session, player }: HttpContext) {
    try {
      const gameNumber = await queueService.start(player!.userId)
      return response.redirect(`/matches/${gameNumber}`)
    } catch (error) {
      session.flash('error', (error as Error).message)
      return response.redirect().back()
    }
  }

  async leave({ response, player }: HttpContext) {
    queueService.leave(player!.userId)
    return response.redirect().back()
  }

  /** Estado actual de la cola en JSON, usado por el cliente al reconectar. */
  async state({ response }: HttpContext) {
    return response.json(queueService.getState())
  }
}
