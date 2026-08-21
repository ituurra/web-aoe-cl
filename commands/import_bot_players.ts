import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Trae los jugadores del bot de Discord a la web, con su ELO.
 *
 * El bot ya guardaba el id de Discord de cada jugador y su elo_team.
 * Como la web ahora identifica a la gente por ese mismo id, los datos se
 * copian tal cual y la liga arranca con el historial y el rating que ya tenian.
 *
 *   node ace import:bot-players --dry-run
 *   node ace import:bot-players
 *
 * Los jugadores que ya existen en la web NO se tocan: su ELO es el de esta
 * liga y manda sobre el del bot.
 */
export default class ImportBotPlayers extends BaseCommand {
  static commandName = 'import:bot-players'
  static description = 'Importa los jugadores del bot de Discord con su ELO'
  static options: CommandOptions = { startApp: true }

  @flags.string({ description: 'Nombre de la base del bot', default: 'aoe_bot' })
  declare from: string

  @flags.boolean({ description: 'Muestra que se importaria sin escribir nada' })
  declare dryRun: boolean

  async run() {
    const { default: mongoose } = await import('mongoose')
    const { Player, DEFAULT_ELO } = await import('#models/player')

    const conexion = mongoose.connection
    if (!conexion.db) {
      this.logger.error('No hay conexion a MongoDB.')
      return
    }

    const origen = conexion.db.client.db(this.from)
    const botPlayers = await origen.collection('players').find({}).toArray()

    if (!botPlayers.length) {
      this.logger.warning(`La base "${this.from}" no tiene jugadores.`)
      return
    }

    this.logger.info(`Jugadores en "${this.from}": ${botPlayers.length}`)

    let nuevos = 0
    let existentes = 0

    for (const bot of botPlayers) {
      const userId = String(bot.userId)
      const yaEsta = await Player.findOne({ userId }).lean()

      // La liga tiene un solo rating y se juega por equipos: se hereda el
      // elo_team del bot. Su elo_solo (1v1) ya no tiene donde aplicarse.
      const elo = bot.elo_team ?? DEFAULT_ELO
      const nombre = bot.displayName ?? bot.playerName ?? userId

      if (yaEsta) {
        existentes++
        this.logger.info(`  = ${nombre} ya existe en la web (${yaEsta.elo_team}), no se toca`)
        continue
      }

      nuevos++
      this.logger.info(`  + ${nombre.padEnd(14)} ${elo}`)

      if (this.dryRun) continue

      await Player.create({
        userId,
        displayName: nombre,
        avatar: null,
        elo_team: elo,
        isAdmin: false,
        isTestUser: false,
        createdAt: new Date(),
      })
    }

    if (this.dryRun) {
      this.logger.info('')
      this.logger.info(`Modo prueba: no se escribio nada. Se crearian ${nuevos} jugadores.`)
      return
    }

    this.logger.success(`Listo: ${nuevos} jugadores importados, ${existentes} ya existian.`)
    this.logger.info('El avatar y el nombre se actualizan cuando cada uno entre con Discord.')
  }
}
