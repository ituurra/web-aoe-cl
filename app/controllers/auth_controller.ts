import type { HttpContext } from '@adonisjs/core/http'
import env from '#start/env'
import steamService from '#services/steam_service'
import playerService from '#services/player_service'

export default class AuthController {
  async steamRedirect({ response }: HttpContext) {
    const url = await steamService.getRedirectUrl()
    return response.redirect(url)
  }

  async steamCallback({ request, response, session }: HttpContext) {
    const profile = await steamService.authenticate(request.request)
    await playerService.upsertFromSteam(profile)

    session.put('userId', profile.steamId)
    return response.redirect('/queue')
  }

  /**
   * Login de prueba que salta Steam. Solo disponible con ALLOW_DEV_LOGIN=true.
   */
  async devLogin({ params, response, session }: HttpContext) {
    if (!env.get('ALLOW_DEV_LOGIN')) {
      return response.forbidden('El login de prueba esta deshabilitado.')
    }

    const player = await playerService.findById(params.userId)
    if (!player || !player.isTestUser) {
      return response.notFound('Usuario de prueba no encontrado.')
    }

    session.put('userId', player.userId)
    return response.redirect('/queue')
  }

  async logout({ response, session }: HttpContext) {
    session.forget('userId')
    return response.redirect('/')
  }
}
