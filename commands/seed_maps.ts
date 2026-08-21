import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { readFile } from 'node:fs/promises'

interface MapSeed {
  name: string
  chance: number
  type: string | null
  civ_rating: Record<string, number>
}

/**
 * Carga los mapas desde database/data/maps.json (export de la base del bot).
 *
 * Los mapas que ya existen NO se tocan: sus probabilidades y sus puntajes de
 * civilizacion se editan desde /admin/maps y este comando no debe pisar ese
 * trabajo. Para volver a los valores del archivo, --force.
 *
 * chosen_times nunca se toca, para no reiniciar la rotacion en curso.
 */
export default class SeedMaps extends BaseCommand {
  static commandName = 'seed:maps'
  static description = 'Carga los mapas de AoE2 desde database/data/maps.json'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({
    description: 'Pisa los mapas existentes con los valores del archivo',
  })
  declare force: boolean

  async run() {
    const { GameMap } = await import('#models/map')

    const path = this.app.makePath('database/data/maps.json')
    const maps: MapSeed[] = JSON.parse(await readFile(path, 'utf8'))

    let nuevos = 0
    let intactos = 0

    for (const map of maps) {
      const values = {
        chance: map.chance,
        type: map.type ?? null,
        civ_rating: map.civ_rating ?? {},
      }

      if (this.force) {
        await GameMap.updateOne(
          { name: map.name },
          { $set: values, $setOnInsert: { chosen_times: 0 } },
          { upsert: true }
        )
        continue
      }

      const existing = await GameMap.exists({ name: map.name })
      if (existing) {
        intactos++
        continue
      }

      await GameMap.create({ name: map.name, ...values, chosen_times: 0 })
      nuevos++
    }

    if (this.force) {
      this.logger.success(`${maps.length} mapas cargados (se pisaron los existentes)`)
      return
    }

    this.logger.success(`${nuevos} mapas nuevos cargados, ${intactos} ya existian y no se tocaron`)
    if (intactos) {
      this.logger.info('Usa --force si quieres volver a los valores del archivo.')
    }
  }
}
