import type { HttpContext } from '@adonisjs/core/http'
import env from '#start/env'
import { Player } from '#models/player'
import steamService from '#services/steam_service'

export default class HomeController {
  async show({ inertia }: HttpContext) {
    const allowDevLogin = env.get('ALLOW_DEV_LOGIN')

    const testPlayers = allowDevLogin
      ? await Player.find({ isTestUser: true }).sort({ userId: 1 }).lean()
      : []

    return inertia.render('Home', {
      steamEnabled: steamService.isConfigured,
      testPlayers: testPlayers.map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        isAdmin: p.isAdmin ?? false,
      })),
    })
  }
}
