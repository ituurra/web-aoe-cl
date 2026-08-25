import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Busca en las APIs del juego las repeticiones que faltan.
 *
 * Hace falta porque el juego no publica la repeticion al instante: cuando se
 * reporta el resultado, la web lo intenta una vez y casi siempre recibe un 404.
 * Este comando repasa las partidas terminadas que siguen sin repeticion y lo
 * vuelve a intentar, asi que conviene dejarlo en un cron cada pocas horas:
 *
 *     node ace fetch:replays
 *
 * Las repeticiones caducan a los dos meses largos, por eso no mira mas atras.
 */
export default class FetchReplays extends BaseCommand {
  static commandName = 'fetch:replays'
  static description = 'Descarga de las APIs de AoE2 las repeticiones que falten'
  static options: CommandOptions = { startApp: true }

  @flags.number({ description: 'Cuantos dias hacia atras mirar', default: 30 })
  declare days: number

  @flags.boolean({ description: 'Solo dice que haria, sin escribir nada' })
  declare dryRun: boolean

  async run() {
    const { Match } = await import('#models/match')
    const { default: replayService } = await import('#services/replay_service')

    const since = new Date(Date.now() - this.days * 86_400_000)

    const pending = await Match.find({
      status: 'completed',
      winner: { $in: [1, 2] },
      replay: null,
      createdAt: { $gte: since },
    })
      .sort({ game_number: -1 })
      .lean()

    if (!pending.length) {
      this.logger.info('No hay partidas terminadas sin repetición en ese periodo.')
      return
    }

    this.logger.info(`${pending.length} partidas sin repetición en los últimos ${this.days} días.`)

    let found = 0
    for (const match of pending) {
      if (this.dryRun) {
        this.logger.info(`(simulación) buscaría la partida ${match.game_number}`)
        continue
      }

      try {
        const result = await replayService.fetchFromApi(match.game_number)

        if (result.ok) {
          found++
          this.logger.success(`Partida ${match.game_number}: repetición descargada y analizada.`)
        } else {
          this.logger.info(`Partida ${match.game_number}: ${result.reason}`)
        }
      } catch (error) {
        // Una partida que falla no puede cortar el repaso de las demas.
        this.logger.warning(`Partida ${match.game_number}: ${(error as Error).message}`)
      }
    }

    if (!this.dryRun) {
      this.logger.info(`Listo: ${found} de ${pending.length} conseguidas.`)
    }
  }
}
