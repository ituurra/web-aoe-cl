import { BaseCommand } from '@adonisjs/core/ace'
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
 * No pisa chosen_times para no reiniciar la rotacion en curso.
 */
export default class SeedMaps extends BaseCommand {
  static commandName = 'seed:maps'
  static description = 'Carga los mapas de AoE2 desde database/data/maps.json'
  static options: CommandOptions = { startApp: true }

  async run() {
    const { GameMap } = await import('#models/map')

    const path = this.app.makePath('database/data/maps.json')
    const maps: MapSeed[] = JSON.parse(await readFile(path, 'utf8'))

    for (const map of maps) {
      await GameMap.updateOne(
        { name: map.name },
        {
          $set: {
            chance: map.chance,
            type: map.type ?? null,
            civ_rating: map.civ_rating ?? {},
          },
          $setOnInsert: { chosen_times: 0 },
        },
        { upsert: true }
      )
    }

    this.logger.success(`${maps.length} mapas cargados`)
  }
}
