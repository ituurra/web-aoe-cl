import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

export default class AdminMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (!ctx.player?.isAdmin) {
      return ctx.response.forbidden('Solo administradores.')
    }
    return next()
  }
}
