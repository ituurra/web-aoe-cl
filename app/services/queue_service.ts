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

    const match = await this.tryStartMatch(mode)
    this.broadcastState()
    return match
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
   * Dispara la partida si la cola alcanzo un tamano valido.
   * Devuelve el numero de partida creado, o null si aun no toca.
   */
  private async tryStartMatch(mode: GameMode): Promise<number | null> {
    const players = [...this.queues[mode]]
    if (!VALID_COUNTS[mode].includes(players.length)) return null

    // Se vacia la cola antes de trabajar para que dos requests simultaneos
    // no puedan disparar la misma partida dos veces.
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
