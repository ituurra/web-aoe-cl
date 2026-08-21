import type { HttpContext } from '@adonisjs/core/http'
import matchService, { isTransient } from '#services/match_service'
import playerService from '#services/player_service'

export default class AdminMatchesController {
  async index({ inertia }: HttpContext) {
    const matches = await matchService.listRecent(100)

    return inertia.render('Admin/Matches', {
      matches: matches.map((m) => ({
        gameNumber: m.game_number,
        map: m.map,
        format: `${m.team1.length}v${m.team2.length}`,
        status: m.status,
        winner: m.winner,
        team1: m.team1.map((p) => p.name),
        team2: m.team2.map((p) => p.name),
        createdAt: m.createdAt,
      })),
    })
  }

  /**
   * Corrige un resultado mal reportado: revierte los cambios de ELO guardados
   * y vuelve a aplicar el resultado correcto.
   */
  async fixResult({ params, request, response, session, player }: HttpContext) {
    const gameNumber = Number(params.gameNumber)
    const winner = Number(request.input('winner'))

    if (![0, 1, 2].includes(winner)) {
      session.flash('error', 'Resultado invalido.')
      return response.redirect().back()
    }

    const match = await matchService.findByNumber(gameNumber)
    if (!match) return response.notFound('Partida no encontrada.')

    // Las partidas de prueba nunca movieron el ELO real: corregirlas no debe
    // moverlo tampoco, solo cambia el resultado que se muestra.
    const touchesElo = !isTransient(match)

    if (touchesElo && match.elo_changes) {
      await playerService.revertRatings(match.elo_changes)
    }

    const eloChanges = touchesElo
      ? await playerService.updateRatings(
          winner,
          match.team1.map((p) => p.id),
          match.team2.map((p) => p.id)
        )
      : {}

    await matchService.overrideResult(gameNumber, winner, eloChanges, player!.userId)

    return response.redirect().back()
  }

  /** Deshace el resultado y deja la partida abierta para re-reportar. */
  async reopen({ params, response }: HttpContext) {
    const gameNumber = Number(params.gameNumber)
    const match = await matchService.findByNumber(gameNumber)
    if (!match) return response.notFound('Partida no encontrada.')

    if (!isTransient(match) && match.elo_changes) {
      await playerService.revertRatings(match.elo_changes)
    }

    await matchService.reopen(gameNumber)
    return response.redirect().back()
  }
}
