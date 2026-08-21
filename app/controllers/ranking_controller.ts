import type { HttpContext } from '@adonisjs/core/http'
import playerService from '#services/player_service'

export default class RankingController {
  async index({ inertia }: HttpContext) {
    const players = await playerService.getRanking()

    return inertia.render('Rankings', {
      players: players.map((p, index) => ({
        position: index + 1,
        userId: p.userId,
        displayName: p.displayName,
        avatar: p.avatar ?? null,
        elo: playerService.eloOf(p),
      })),
    })
  }
}
