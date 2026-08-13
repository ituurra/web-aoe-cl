import type { HttpContext } from '@adonisjs/core/http'
import matchService from '#services/match_service'
import playerService from '#services/player_service'

export default class MatchController {
  async show({ params, inertia, response, player }: HttpContext) {
    const match = await matchService.findByNumber(Number(params.gameNumber))
    if (!match) return response.notFound('Partida no encontrada.')

    const participantIds = [...match.team1, ...match.team2].map((p) => p.id)
    const elos = await playerService.getElos(participantIds, match.mode)

    const withElo = (team: typeof match.team1) =>
      team.map((p) => ({
        userId: p.id,
        name: p.name,
        elo: elos[p.id] ?? null,
        eloChange: match.elo_changes?.[p.id]?.change ?? null,
      }))

    return inertia.render('MatchDetail', {
      match: {
        gameNumber: match.game_number,
        mode: match.mode,
        map: match.map,
        status: match.status,
        winner: match.winner,
        team1: withElo(match.team1),
        team2: withElo(match.team2),
        createdAt: match.createdAt,
      },
      canReport: match.status === 'ongoing' && participantIds.includes(player!.userId),
    })
  }

  /**
   * Reporta el resultado. winner: 1 gana team1, 2 gana team2, 0 cancelada.
   * Cualquier participante puede reportar (igual que el bot de Discord).
   */
  async report({ params, request, response, session, player }: HttpContext) {
    const gameNumber = Number(params.gameNumber)
    const winner = Number(request.input('winner'))

    if (![0, 1, 2].includes(winner)) {
      session.flash('error', 'Resultado invalido.')
      return response.redirect().back()
    }

    const match = await matchService.findByNumber(gameNumber)
    if (!match) return response.notFound('Partida no encontrada.')

    if (match.status !== 'ongoing') {
      session.flash('error', 'Esta partida ya fue reportada.')
      return response.redirect().back()
    }

    const participantIds = [...match.team1, ...match.team2].map((p) => p.id)
    if (!participantIds.includes(player!.userId)) {
      session.flash('error', 'Solo los jugadores de la partida pueden reportar el resultado.')
      return response.redirect().back()
    }

    const isTransient = (match as { transient?: boolean }).transient === true
    const eloChanges = isTransient
      ? {}
      : await playerService.updateRatings(
          winner,
          match.team1.map((p) => p.id),
          match.team2.map((p) => p.id),
          match.mode
        )

    await matchService.setWinner(gameNumber, winner, eloChanges, player!.userId)

    return response.redirect().back()
  }
}
