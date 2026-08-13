import type { HttpContext } from '@adonisjs/core/http'
import statsService from '#services/stats_service'

export default class StatsController {
  async index({ inertia }: HttpContext) {
    const players = await statsService.forAllPlayers()

    return inertia.render('Stats', {
      players,
      totals: {
        players: players.length,
        // Cada partida la cuentan todos sus jugadores, por eso no se puede
        // sumar "games" directo: se cuentan las partidas reales aparte.
        matches: await statsService.countRankedMatches(),
      },
    })
  }
}
