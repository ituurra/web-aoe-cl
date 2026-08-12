import type { HttpContext } from '@adonisjs/core/http'
import matchService from '#services/match_service'
import playerService from '#services/player_service'

export default class ProfileController {
  async show({ params, inertia, response }: HttpContext) {
    const target = await playerService.findById(params.userId)
    if (!target) return response.notFound('Jugador no encontrado.')

    const matches = await matchService.listCompletedForPlayer(target.userId)

    const history = matches.map((match) => {
      const inTeam1 = match.team1.some((p) => p.id === target.userId)
      const won = match.winner === (inTeam1 ? 1 : 2)
      return {
        gameNumber: match.game_number,
        mode: match.mode,
        map: match.map,
        won,
        eloChange: match.elo_changes?.[target.userId]?.change ?? null,
        playedAt: match.finishedAt ?? match.createdAt,
      }
    })

    const stats = (mode: 'solo' | 'team') => {
      const games = history.filter((h) => h.mode === mode)
      const wins = games.filter((h) => h.won).length
      return { games: games.length, wins, losses: games.length - wins }
    }

    return inertia.render('Profile', {
      profile: playerService.toDTO(target),
      history,
      stats: { solo: stats('solo'), team: stats('team') },
    })
  }
}
