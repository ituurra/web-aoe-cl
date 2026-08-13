import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Reemplaza el id de Discord de un jugador por su steamId dentro del historial
 * de partidas heredado del bot.
 *
 * Las partidas del bot guardan el id de Discord de cada jugador. En la web los
 * jugadores se identifican por steamId, asi que hasta que no se traduzcan esos
 * ids, el historial no aparece en el perfil ni en las estadisticas de nadie.
 *
 *   node ace map:player <discordId> <steamId> --dry-run
 *   node ace map:player <discordId> <steamId>
 */
export default class MapPlayer extends BaseCommand {
  static commandName = 'map:player'
  static description = 'Traduce el id de Discord de un jugador a su steamId en el historial'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Id de Discord que aparece en las partidas del bot' })
  declare discordId: string

  @args.string({ description: 'steamId del jugador en la web' })
  declare steamId: string

  @flags.boolean({ description: 'Muestra que cambiaria sin escribir nada' })
  declare dryRun: boolean

  async run() {
    const { Match } = await import('#models/match')
    const { default: playerService } = await import('#services/player_service')

    const player = await playerService.findById(this.steamId)
    if (!player) {
      this.logger.error(`No hay ningun jugador con steamId "${this.steamId}" en la web.`)
      this.logger.info('Tiene que haber entrado con Steam al menos una vez.')
      return
    }

    const yaUsado = await Match.countDocuments({
      $or: [{ 'team1.id': this.steamId }, { 'team2.id': this.steamId }],
    })

    const matches = await Match.find({
      $or: [{ 'team1.id': this.discordId }, { 'team2.id': this.discordId }],
    })
      .sort({ game_number: 1 })
      .lean()

    if (!matches.length) {
      this.logger.warning(`Ninguna partida usa el id de Discord "${this.discordId}".`)
      return
    }

    const nombres = new Set<string>()
    for (const m of matches) {
      for (const p of [...m.team1, ...m.team2]) {
        if (p.id === this.discordId) nombres.add(p.name)
      }
    }

    this.logger.info(`Jugador en la web : ${player.displayName} (${this.steamId})`)
    this.logger.info(`Nombre en el bot  : ${[...nombres].join(', ')}`)
    this.logger.info(`Partidas a migrar : ${matches.length}`)
    if (yaUsado) {
      this.logger.info(`Partidas que ya usaban su steamId: ${yaUsado} (no se tocan)`)
    }

    if (this.dryRun) {
      this.logger.info('')
      this.logger.info('Modo prueba: no se escribio nada. Partidas afectadas:')
      for (const m of matches) {
        this.logger.info(`  #${m.game_number}  ${m.mode}  ${m.map}  (${m.status})`)
      }
      return
    }

    let equipos = 0
    let cambiosElo = 0

    for (const m of matches) {
      const reemplazar = (lista: typeof m.team1) =>
        lista.map((p) => (p.id === this.discordId ? { ...p, id: this.steamId } : p))

      const update: Record<string, unknown> = {
        team1: reemplazar(m.team1),
        team2: reemplazar(m.team2),
      }

      // elo_changes esta indexado por id de jugador: hay que renombrar la clave
      // o el perfil no sabria cuanto ELO gano o perdio en esa partida.
      if (m.elo_changes && this.discordId in m.elo_changes) {
        const copia = { ...m.elo_changes }
        copia[this.steamId] = copia[this.discordId]
        delete copia[this.discordId]
        update.elo_changes = copia
        cambiosElo++
      }

      await Match.updateOne({ game_number: m.game_number }, { $set: update })
      equipos++
    }

    this.logger.success(`Listo: ${equipos} partidas migradas, ${cambiosElo} con cambios de ELO.`)
  }
}
