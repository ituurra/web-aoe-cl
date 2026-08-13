import type { HttpContext } from '@adonisjs/core/http'
import env from '#start/env'
import { Player } from '#models/player'
import discordService from '#services/discord_service'

export default class HomeController {
  async show({ inertia }: HttpContext) {
    const allowDevLogin = env.get('ALLOW_DEV_LOGIN')

    const testPlayers = allowDevLogin
      ? await Player.find({ isTestUser: true }).sort({ userId: 1 }).lean()
      : []

    return inertia.render('Home', {
      discordEnabled: Boolean(env.get('DISCORD_CLIENT_ID') && env.get('DISCORD_CLIENT_SECRET')),
      guildRestricted: discordService.restrictedToGuild,
      testPlayers: testPlayers.map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        isAdmin: p.isAdmin ?? false,
      })),
    })
  }
}
