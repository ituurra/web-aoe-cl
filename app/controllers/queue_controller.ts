import type { HttpContext } from '@adonisjs/core/http'
import type { GameMode } from '#models/player'
import queueService from '#services/queue_service'
import matchService from '#services/match_service'

const MODES: GameMode[] = ['solo', 'team']

function parseMode(value: string): GameMode {
  if (!MODES.includes(value as GameMode)) throw new Error('Modo invalido')
  return value as GameMode
}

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
      const mode = parseMode(params.mode)
      await queueService.join(mode, player!.userId)
    } catch (error) {
      session.flash('error', error.message)
    }

    return response.redirect().back()
  }

  /** Lanza la partida. Solo puede hacerlo alguien que este en esa cola. */
  async start({ params, response, session, player }: HttpContext) {
    try {
      const mode = parseMode(params.mode)
      const gameNumber = await queueService.start(mode, player!.userId)
      return response.redirect(`/matches/${gameNumber}`)
    } catch (error) {
      session.flash('error', error.message)
      return response.redirect().back()
    }
  }

  async leave({ params, response, session, player }: HttpContext) {
    try {
      const mode = parseMode(params.mode)
      queueService.leave(mode, player!.userId)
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
