import { BaseCommand, args, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'

/**
 * Reescribe el id de un jugador dentro del historial de partidas.
 *
 * Con el login de Discord no deberia hacer falta (el userId de la web ES el id
 * de Discord del bot), pero queda para el caso raro de alguien que cambie de
 * cuenta y quiera arrastrar su historial.
 *
 *   node ace map:player <idViejo> <idNuevo> --dry-run
 *   node ace map:player <idViejo> <idNuevo>
 */
export default class MapPlayer extends BaseCommand {
  static commandName = 'map:player'
  static description = 'Reescribe el id de un jugador dentro del historial de partidas'
  static options: CommandOptions = { startApp: true }

  @args.string({ description: 'Id que aparece hoy en las partidas' })
  declare oldId: string

  @args.string({ description: 'Id del jugador en la web (su id de Discord)' })
  declare newId: string

  @flags.boolean({ description: 'Muestra que cambiaria sin escribir nada' })
  declare dryRun: boolean

  async run() {
    const { Match } = await import('#models/match')
    const { default: playerService } = await import('#services/player_service')

    const player = await playerService.findById(this.newId)
    if (!player) {
      this.logger.error(`No hay ningun jugador con id "${this.newId}" en la web.`)
      this.logger.info('Tiene que haber entrado con Discord al menos una vez.')
      return
    }

    const yaUsado = await Match.countDocuments({
      $or: [{ 'team1.id': this.newId }, { 'team2.id': this.newId }],
    })

    const matches = await Match.find({
      $or: [{ 'team1.id': this.oldId }, { 'team2.id': this.oldId }],
    })
      .sort({ game_number: 1 })
      .lean()

    if (!matches.length) {
      this.logger.warning(`Ninguna partida usa el id de Discord "${this.oldId}".`)
      return
    }

    const nombres = new Set<string>()
    for (const m of matches) {
      for (const p of [...m.team1, ...m.team2]) {
        if (p.id === this.oldId) nombres.add(p.name)
      }
    }

    this.logger.info(`Jugador en la web : ${player.displayName} (${this.newId})`)
    this.logger.info(`Nombre en el bot  : ${[...nombres].join(', ')}`)
    this.logger.info(`Partidas a migrar : ${matches.length}`)
    if (yaUsado) {
      this.logger.info(`Partidas que ya usaban el id nuevo: ${yaUsado} (no se tocan)`)
    }

    if (this.dryRun) {
      this.logger.info('')
      this.logger.info('Modo prueba: no se escribio nada. Partidas afectadas:')
      for (const m of matches) {
        this.logger.info(`  #${m.game_number}  ${m.map}  (${m.status})`)
      }
      return
    }

    let equipos = 0
    let cambiosElo = 0

    for (const m of matches) {
      const reemplazar = (lista: typeof m.team1) =>
        lista.map((p) => (p.id === this.oldId ? { ...p, id: this.newId } : p))

      const update: Record<string, unknown> = {
        team1: reemplazar(m.team1),
        team2: reemplazar(m.team2),
      }

      // elo_changes esta indexado por id de jugador: hay que renombrar la clave
      // o el perfil no sabria cuanto ELO gano o perdio en esa partida.
      if (m.elo_changes && this.oldId in m.elo_changes) {
        const copia = { ...m.elo_changes }
        copia[this.newId] = copia[this.oldId]
        delete copia[this.oldId]
        update.elo_changes = copia
        cambiosElo++
      }

      await Match.updateOne({ game_number: m.game_number }, { $set: update })
      equipos++
    }

    this.logger.success(`Listo: ${equipos} partidas migradas, ${cambiosElo} con cambios de ELO.`)
  }
}
