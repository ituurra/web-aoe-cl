import { BaseCommand, args } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

export default class MakeAdmin extends BaseCommand {
  static commandName = 'make:admin'
  static description = 'Marca a un jugador como administrador por su id de Discord'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Id de Discord del jugador (userId en la base)' })
  declare userId: string

  async run() {
    const { Player } = await import('#models/player')

    const result = await Player.updateOne({ userId: this.userId }, { $set: { isAdmin: true } })
    if (result.matchedCount === 0) {
      this.logger.error(`No existe un jugador con userId "${this.userId}"`)
      return
    }

    this.logger.success(`${this.userId} ahora es administrador`)
  }
}
