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
}

export interface QueueState {
  solo: Array<{ userId: string; displayName: string; avatar: string | null; elo: number }>
  team: Array<{ userId: string; displayName: string; avatar: string | null; elo: number }>
  /** Si cada cola tiene ahora mismo un tamano con el que se puede lanzar. */
  canStart: Record<GameMode, boolean>
}

const MODES: GameMode[] = ['solo', 'team']

class QueueService {
  private queues: Record<GameMode, QueueEntry[]> = { solo: [], team: [] }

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
      solo: this.queues.solo.map((e) => this.serialize(e)),
      team: this.queues.team.map((e) => this.serialize(e)),
      canStart: { solo: this.canStart('solo'), team: this.canStart('team') },
    }
  }

  /** Tamano maximo de la cola de un modo. */
  cap(mode: GameMode): number {
    const counts = VALID_COUNTS[mode]
    return counts[counts.length - 1]
  }

  isInQueue(mode: GameMode, userId: string): boolean {
    return this.queues[mode].some((p) => p.id === userId)
  }

  private broadcastState() {
    transmit.broadcast('queue', { state: this.getState() } as any)
  }

  async join(mode: GameMode, userId: string) {
    const player = await playerService.findById(userId)
    if (!player) throw new Error('Debes registrarte antes de entrar a la cola.')

    for (const m of MODES) {
      if (this.isInQueue(m, userId)) throw new Error('Ya estas en una cola.')
    }

    if (this.queues[mode].length >= this.cap(mode)) {
      throw new Error(`La cola de este modo ya esta llena (${this.cap(mode)}).`)
    }

    this.queues[mode].push({
      id: userId,
      elo: playerService.eloOf(player, mode),
      displayName: player.displayName,
      avatar: player.avatar ?? null,
    })

    // La partida NO arranca sola: alguien de la cola tiene que pulsar "Lanzar".
    // Asi el grupo puede esperar a juntar 6 u 8 para un 3v3 o 4v4.
    this.broadcastState()
  }

  /** Si la cola de ese modo tiene un tamano con el que se puede jugar. */
  canStart(mode: GameMode): boolean {
    return VALID_COUNTS[mode].includes(this.queues[mode].length)
  }

  leave(mode: GameMode, userId: string) {
    const index = this.queues[mode].findIndex((p) => p.id === userId)
    if (index === -1) return false

    this.queues[mode].splice(index, 1)
    this.broadcastState()
    return true
  }

  /** Saca a un jugador de cualquier cola (uso de admin). */
  kick(userId: string): GameMode | null {
    for (const mode of MODES) {
      if (this.leave(mode, userId)) return mode
    }
    return null
  }

  reset(mode: GameMode) {
    this.queues[mode] = []
  }

  /**
   * Lanza la partida. Solo puede hacerlo alguien que este en esa cola, igual
   * que el boton "14!" del bot de Discord. Devuelve el numero de partida.
   */
  async start(mode: GameMode, userId: string): Promise<number> {
    if (!this.isInQueue(mode, userId)) {
      throw new Error('Solo los jugadores de la cola pueden lanzar la partida.')
    }

    const players = [...this.queues[mode]]
    if (!VALID_COUNTS[mode].includes(players.length)) {
      const validos = VALID_COUNTS[mode].join(', ')
      throw new Error(
        `Hacen falta ${validos} jugadores para lanzar. Ahora hay ${players.length}.`
      )
    }

    // Se vacia la cola antes de trabajar para que dos jugadores que pulsan
    // "Lanzar" a la vez no puedan crear la misma partida dos veces.
    this.reset(mode)

    try {
      const [team1Ids, team2Ids] = makeTeams(mode, players)
      const mapName = await mapRotationService.assignMap(mode)

      const nameOf = (id: string) => players.find((p) => p.id === id)?.displayName ?? id

      const match = await matchService.create({
        mode,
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
      this.queues[mode] = players
      throw error
    }
  }
}

export default new QueueService()
