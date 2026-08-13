import type { HttpContext } from '@adonisjs/core/http'
import env from '#start/env'
import steamService from '#services/steam_service'
import playerService from '#services/player_service'
import discordService from '#services/discord_service'

export default class AuthController {
  async discordRedirect({ ally }: HttpContext) {
    // "guilds" hace falta para comprobar que la cuenta pertenezca al servidor
    // de la comunidad antes de dejarla entrar.
    //
    // clearScopes() primero: sin eso, scopes() AGREGA un segundo parametro
    // "scope" a la URL en vez de reemplazar los del driver, y Discord se queda
    // con uno solo. Si se queda con el del driver, no llega "guilds" y la
    // comprobacion de pertenencia dejaria fuera a todo el mundo.
    return ally.use('discord').redirect((request) => {
      request.clearScopes().scopes(['identify', 'guilds'])
    })
  }

  async discordCallback({ ally, response, session, logger }: HttpContext) {
    const discord = ally.use('discord')

    if (discord.accessDenied()) {
      session.flash('error', 'Cancelaste el acceso con Discord.')
      return response.redirect('/')
    }

    if (discord.stateMisMatch()) {
      session.flash('error', 'La sesion de Discord expiro. Intentalo de nuevo.')
      return response.redirect('/')
    }

    if (discord.hasError()) {
      session.flash('error', discord.getError() ?? 'Discord devolvio un error.')
      return response.redirect('/')
    }

    const user = await discord.user()

    if (!(await discordService.isGuildMember(user.token.token))) {
      logger.info(`acceso denegado a ${user.id} (${user.nickName}): no es del servidor`)
      session.flash(
        'error',
        'Esta liga es solo para miembros del servidor de Discord de la comunidad. Entra al servidor y vuelve a intentarlo.'
      )
      return response.redirect('/')
    }

    // El userId de la web ES el id de Discord: por eso el historial heredado
    // del bot enlaza solo, sin necesidad de traducir ids.
    await playerService.upsertFromDiscord({
      discordId: user.id,
      displayName: user.nickName || user.name || user.id,
      avatar: user.avatarUrl,
    })

    session.put('userId', user.id)
    return response.redirect('/queue')
  }

  /**
   * Login de prueba que salta Discord. Solo con ALLOW_DEV_LOGIN=true.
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

  /*
  |--------------------------------------------------------------------------
  | Steam (desactivado)
  |--------------------------------------------------------------------------
  |
  | Se conserva por si algun dia se quiere volver a Steam. No hay rutas
  | apuntando aqui: ver start/routes.ts.
  */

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
}
