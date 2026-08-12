import { BaseCommand } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Crea 8 jugadores de prueba para poder probar la cola de equipos sin Steam.
 * test-1 queda como administrador.
 */
export default class SeedTestPlayers extends BaseCommand {
  static commandName = 'seed:test-players'
  static description = 'Crea los 8 jugadores de prueba (test-1 es admin)'
  static options: CommandOptions = { startApp: true }

  async run() {
    const { Player, DEFAULT_ELO } = await import('#models/player')

    for (let i = 1; i <= 8; i++) {
      const userId = `test-${i}`
      await Player.updateOne(
        { userId },
        {
          $set: {
            displayName: `Jugador ${i}`,
            isTestUser: true,
            isAdmin: i === 1,
          },
          $setOnInsert: {
            avatar: null,
            profileUrl: null,
            elo_solo: DEFAULT_ELO,
            elo_team: DEFAULT_ELO,
            createdAt: new Date(),
          },
        },
        { upsert: true }
      )
    }

    this.logger.success('8 jugadores de prueba listos (test-1 .. test-8, test-1 es admin)')
  }
}
