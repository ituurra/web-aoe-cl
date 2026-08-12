import type { PlayerDTO } from '#services/player_service'

declare module '@adonisjs/core/http' {
  interface HttpContext {
    player?: PlayerDTO | null
  }
}
