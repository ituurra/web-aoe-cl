import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import playerService from '#services/player_service'

/**
 * Carga el jugador de la sesion en ctx.player sin bloquear a los invitados.
 * Corre en todas las rutas para que el layout sepa si hay sesion activa.
 */
export default class LoadPlayerMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const userId = ctx.session.get('userId')

    if (userId) {
      const player = await playerService.findById(userId)
      if (player) {
        ctx.player = playerService.toDTO(player)
      } else {
        ctx.session.forget('userId')
      }
    }

    return next()
  }
}
