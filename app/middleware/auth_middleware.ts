import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Exige sesion valida. El jugador ya viene cargado por LoadPlayerMiddleware.
 */
export default class AuthMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (!ctx.player) {
      return ctx.response.redirect('/')
    }
    return next()
  }
}
