import type { HttpContext } from '@adonisjs/core/http'
import { DEFAULT_ELO } from '#models/player'
import playerService from '#services/player_service'

export default class RankingController {
  async index({ inertia }: HttpContext) {
    const team = await playerService.getRanking('team')

    const format = (
      players: Awaited<ReturnType<typeof playerService.getRanking>>,
      field: 'elo_team'
    ) =>
      players.map((p, index) => ({
        position: index + 1,
        userId: p.userId,
        displayName: p.displayName,
        avatar: p.avatar ?? null,
        elo: p[field] ?? DEFAULT_ELO,
      }))

    return inertia.render('Rankings', {
      team: format(team, 'elo_team'),
    })
  }
}
