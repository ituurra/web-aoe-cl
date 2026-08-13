/*
|--------------------------------------------------------------------------
| Cola de matchmaking en memoria (equivalente a matchmakingState.py)
|--------------------------------------------------------------------------
|
| Una cola por modo. Al llegar al tamano valido se dispara la partida:
| se balancean equipos, se elige mapa y se crea el match.
*/

import transmit from '@adonisjs/transmit/services/main'
import type { GameMode } from '#models/player'
import { VALID_COUNTS, makeTeams } from '#services/team_balance_service'
import type { QueuedPlayer } from '#services/team_balance_service'
import mapRotationService from '#services/map_rotation_service'
import matchService from '#services/match_service'
import playerService from '#services/player_service'

export interface QueueEntry extends QueuedPlayer {
  displayName: string
  avatar: string | null
  isTestUser: boolean
}

export interface QueueState {
  team: Array<{ userId: string; displayName: string; avatar: string | null; elo: number }>
  /** Si la cola tiene ahora mismo un tamano con el que se puede lanzar. */
  canStart: boolean
}

class QueueService {
  private queue: QueueEntry[] = []

  /**
   * Serializa una entrada en cola sin exponer detalles internos.
   */
  private serialize(entry: QueueEntry) {
    return {
      userId: entry.id,
      displayName: entry.displayName,
      avatar: entry.avatar,
      elo: entry.elo,
    }
  }

  getState(): QueueState {
    return {
      team: this.queue.map((e) => this.serialize(e)),
      canStart: this.canStart(),
    }
  }

  /** Tamano maximo de la cola de un modo. */
  cap(): number {
    return VALID_COUNTS[VALID_COUNTS.length - 1]
  }

  isInQueue(userId: string): boolean {
    return this.queue.some((p) => p.id === userId)
  }

  private broadcastState() {
    transmit.broadcast('queue', { state: this.getState() } as any)
  }

  async join(userId: string) {
    const player = await playerService.findById(userId)
    if (!player) throw new Error('Debes registrarte antes de entrar a la cola.')

    if (this.isInQueue(userId)) throw new Error('Ya estas en la cola.')

    if (this.queue.length >= this.cap()) {
      throw new Error(`La cola ya esta llena (${this.cap()}).`)
    }

    this.queue.push({
      id: userId,
      elo: playerService.eloOf(player, 'team'),
      displayName: player.displayName,
      avatar: player.avatar ?? null,
      isTestUser: player.isTestUser ?? false,
    })

    // La partida NO arranca sola: alguien de la cola tiene que pulsar "Lanzar".
    // Asi el grupo puede esperar a juntar 6 u 8 para un 3v3 o 4v4.
    this.broadcastState()
  }

  /** Si la cola de ese modo tiene un tamano con el que se puede jugar. */
  canStart(): boolean {
    return VALID_COUNTS.includes(this.queue.length)
  }

  leave(userId: string) {
    const index = this.queue.findIndex((p) => p.id === userId)
    if (index === -1) return false

    this.queue.splice(index, 1)
    this.broadcastState()
    return true
  }

  /** Saca a un jugador de cualquier cola (uso de admin). */
  kick(userId: string): GameMode | null {
    return this.leave(userId) ? 'team' : null
  }

  reset() {
    this.queue = []
  }

  /**
   * Lanza la partida. Solo puede hacerlo alguien que este en esa cola, igual
   * que el boton "14!" del bot de Discord. Devuelve el numero de partida.
   */
  async start(userId: string): Promise<number> {
    if (!this.isInQueue(userId)) {
      throw new Error('Solo los jugadores de la cola pueden lanzar la partida.')
    }

    const players = [...this.queue]
    if (!VALID_COUNTS.includes(players.length)) {
      const validos = VALID_COUNTS.join(', ')
      throw new Error(
        `Hacen falta ${validos} jugadores para lanzar. Ahora hay ${players.length}.`
      )
    }

    // Se vacia la cola antes de trabajar para que dos jugadores que pulsan
    // "Lanzar" a la vez no puedan crear la misma partida dos veces.
    this.reset()

    try {
      const [team1Ids, team2Ids] = makeTeams(players)
      const isTestMatch = players.every((p) => p.isTestUser)
      const mapName = isTestMatch
        ? await mapRotationService.assignTransientMap()
        : await mapRotationService.assignMap('team')

      const nameOf = (id: string) => players.find((p) => p.id === id)?.displayName ?? id

      const match = isTestMatch
        ? await matchService.createTransient({
            mode: 'team',
            map: mapName,
            team1: team1Ids.map((id) => ({ id, name: nameOf(id) })),
            team2: team2Ids.map((id) => ({ id, name: nameOf(id) })),
          })
        : await matchService.create({
            mode: 'team',
            map: mapName,
            team1: team1Ids.map((id) => ({ id, name: nameOf(id) })),
            team2: team2Ids.map((id) => ({ id, name: nameOf(id) })),
          })

      transmit.broadcast('queue', {
        matchStarted: {
          gameNumber: match.game_number,
          playerIds: [...team1Ids, ...team2Ids],
        },
      } as any)

      return match.game_number
    } catch (error) {
      // Si algo falla, los jugadores vuelven a la cola en vez de perderse.
      this.queue = players
      throw error
    }
  }
}

export default new QueueService()
