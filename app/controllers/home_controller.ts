import type { HttpContext } from '@adonisjs/core/http'
import env from '#start/env'
import { Player } from '#models/player'
import discordService from '#services/discord_service'
import lobbyService from '#services/lobby_service'
import playerService from '#services/player_service'
import queueService from '#services/queue_service'
import statsService from '#services/stats_service'

/** Cuantos jugadores del ranking se muestran en la portada. */
const PODIUM_SIZE = 3

export default class HomeController {
  async show({ inertia }: HttpContext) {
    const allowDevLogin = env.get('ALLOW_DEV_LOGIN')

    const [testPlayers, ranking, matches] = await Promise.all([
      allowDevLogin ? Player.find({ isTestUser: true }).sort({ userId: 1 }).lean() : [],
      playerService.getRanking(),
      statsService.countRankedMatches(),
    ])

    return inertia.render('Home', {
      discordEnabled: Boolean(env.get('DISCORD_CLIENT_ID') && env.get('DISCORD_CLIENT_SECRET')),
      guildRestricted: discordService.restrictedToGuild,
      roomConfig: await lobbyService.getRoomConfig(),
      stats: {
        players: ranking.length,
        matches,
        inQueue: queueService.getState().team.length,
      },
      podium: ranking.slice(0, PODIUM_SIZE).map((p, index) => ({
        position: index + 1,
        userId: p.userId,
        displayName: p.displayName,
        avatar: p.avatar ?? null,
        elo: playerService.eloOf(p),
      })),
      testPlayers: testPlayers.map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        isAdmin: p.isAdmin ?? false,
      })),
    })
  }
}
