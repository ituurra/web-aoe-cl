/*
|--------------------------------------------------------------------------
| Cola de matchmaking en memoria (equivalente a matchmakingState.py)
|--------------------------------------------------------------------------
|
| La partida NO arranca sola. Cuando la cola llega a un tamano jugable se
| habilita el boton "14!", y lo puede pulsar cualquiera de los que estan en
| ella. Si arrancara sola al llegar a 4, un 3v3 o un 4v4 serian imposibles.
|
| Al lanzar se arman los equipos, se sortea el mapa, se reparten colores y
| civilizaciones, y se guarda una copia de los ajustes de sala del momento.
*/

import transmit from '@adonisjs/transmit/services/main'
import { VALID_COUNTS, makeTeams } from '#services/team_balance_service'
import type { QueuedPlayer } from '#services/team_balance_service'
import type { MatchPlayer } from '#models/match'
import { assignCivs } from '#services/civ_assignment_service'
import type { CivAssignment } from '#services/civ_assignment_service'
import { QUEUE_STATE, readState, writeState } from '#models/app_state'
import lobbyService, { colorForSlot } from '#services/lobby_service'
import mapRotationService from '#services/map_rotation_service'
import matchService from '#services/match_service'
import playerService from '#services/player_service'

export interface QueueEntry extends QueuedPlayer {
  displayName: string
  avatar: string | null
  isTestUser: boolean
  /** Fecha en que entro a la cola, para no dejar jugadores ausentes esperando para siempre. */
  joinedAt: string
}

export interface QueueState {
  team: Array<{ userId: string; displayName: string; avatar: string | null; elo: number }>
  /** Si la cola tiene ahora mismo un tamano con el que se puede lanzar. */
  canStart: boolean
}

class QueueService {
  private queue: QueueEntry[] = []
  private expiryTimer: NodeJS.Timeout | null = null

  /** Una hora es el maximo que un jugador puede permanecer en espera. */
  private static readonly MAX_WAIT_MS = 60 * 60 * 1000

  /**
   * La cola vive en memoria y se copia a Mongo en cada cambio.
   *
   * En memoria porque se lee en cada peticion y en cada aviso por SSE; copiada
   * a Mongo porque si no, un reinicio a mitad de armado la borraba y habia que
   * volver a juntar a los ocho. Al arrancar se recupera de ahi (ver hydrate).
   */
  async hydrate(): Promise<void> {
    const saved = await readState<QueueEntry[]>(QUEUE_STATE)
    if (Array.isArray(saved)) {
      // Las entradas guardadas antes de introducir este campo no tienen una
      // hora fiable. Se les empieza a contar desde el reinicio, en vez de
      // expulsarlas de inmediato.
      const now = new Date().toISOString()
      let needsPersist = false

      this.queue = saved.map((entry) => {
        if (Number.isFinite(Date.parse(entry.joinedAt))) return entry

        needsPersist = true
        return { ...entry, joinedAt: now }
      })

      if (needsPersist) await this.persist()
    }

    await this.removeExpiredPlayers()
    this.scheduleExpiry()
  }

  private async persist(): Promise<void> {
    await writeState(QUEUE_STATE, this.queue)
  }

  /** Serializa una entrada en cola sin exponer detalles internos. */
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

  /** Tamano maximo de la cola. */
  cap(): number {
    return VALID_COUNTS[VALID_COUNTS.length - 1]
  }

  isInQueue(userId: string): boolean {
    return this.queue.some((p) => p.id === userId)
  }

  private broadcastState() {
    transmit.broadcast('queue', { state: this.getState() } as any)
  }

  /** Programa la siguiente expiracion exacta, sin hacer polling constante. */
  private scheduleExpiry() {
    if (this.expiryTimer) clearTimeout(this.expiryTimer)

    const nextExpiry = this.queue.reduce<number | null>((earliest, entry) => {
      const joinedAt = Date.parse(entry.joinedAt)
      const expiry = Number.isFinite(joinedAt) ? joinedAt + QueueService.MAX_WAIT_MS : Date.now()

      return earliest === null || expiry < earliest ? expiry : earliest
    }, null)

    if (nextExpiry === null) {
      this.expiryTimer = null
      return
    }

    // El minimo evita un bucle inmediato por redondeos de reloj.
    this.expiryTimer = setTimeout(
      () => {
        void this.removeExpiredPlayers()
      },
      Math.max(1, nextExpiry - Date.now())
    )
    this.expiryTimer.unref()
  }

  /** Elimina y avisa a todos cuando uno o mas jugadores superan la hora. */
  private async removeExpiredPlayers(): Promise<void> {
    const limit = Date.now() - QueueService.MAX_WAIT_MS
    const active = this.queue.filter((entry) => Date.parse(entry.joinedAt) > limit)

    if (active.length !== this.queue.length) {
      this.queue = active
      await this.persist()
      this.broadcastState()
    }

    this.scheduleExpiry()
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
      elo: playerService.eloOf(player),
      displayName: player.displayName,
      avatar: player.avatar ?? null,
      isTestUser: player.isTestUser ?? false,
      joinedAt: new Date().toISOString(),
    })

    await this.persist()
    this.broadcastState()
    this.scheduleExpiry()
  }

  /** Si la cola tiene un tamano con el que se puede jugar. */
  canStart(): boolean {
    return VALID_COUNTS.includes(this.queue.length)
  }

  leave(userId: string) {
    const index = this.queue.findIndex((p) => p.id === userId)
    if (index === -1) return false

    this.queue.splice(index, 1)
    void this.persist()
    this.broadcastState()
    this.scheduleExpiry()
    return true
  }

  /** Saca a un jugador de la cola (uso de admin). */
  kick(userId: string): boolean {
    return this.leave(userId)
  }

  reset() {
    this.queue = []
    void this.persist()
    this.scheduleExpiry()
  }

  /**
   * Arma la ficha de cada jugador de un equipo: color de AoE2 y civilizacion.
   * El equipo 1 se lleva los colores impares y el 2 los pares.
   */
  private roster(
    ids: string[],
    team: 1 | 2,
    civs: Record<string, CivAssignment>,
    nameOf: (id: string) => string
  ): MatchPlayer[] {
    return ids.map((id, index) => {
      const civ = civs[id] ?? null

      return {
        id,
        name: nameOf(id),
        color: colorForSlot(team, index),
        civ: civ?.main ?? null,
        civScore: civ?.mainScore ?? null,
        civAlt: civ?.alt ?? null,
        civAltScore: civ?.altScore ?? null,
      }
    })
  }

  /**
   * Lanza la partida. Solo puede hacerlo alguien que este en la cola, igual
   * que el boton "14!" del bot de Discord. Devuelve el numero de partida.
   */
  async start(userId: string): Promise<number> {
    if (!this.isInQueue(userId)) {
      throw new Error('Solo los jugadores de la cola pueden lanzar la partida.')
    }

    const players = [...this.queue]
    if (!VALID_COUNTS.includes(players.length)) {
      const validos = VALID_COUNTS.join(', ')
      throw new Error(`Hacen falta ${validos} jugadores para lanzar. Ahora hay ${players.length}.`)
    }

    // Se vacia la cola antes de trabajar para que dos jugadores que pulsan
    // "Lanzar" a la vez no puedan crear la misma partida dos veces.
    this.reset()

    try {
      const [team1Ids, team2Ids] = makeTeams(players)

      // Una partida entre puros usuarios de prueba no toca la base: ni ELO,
      // ni contador de mapas, ni historial.
      const isTestMatch = players.every((p) => p.isTestUser)
      const map = isTestMatch
        ? await mapRotationService.assignTransientMap()
        : await mapRotationService.assignMap()

      const elos = Object.fromEntries(players.map((p) => [p.id, p.elo]))
      const [civs1, civs2] = assignCivs(team1Ids, team2Ids, map.civRating, elos)

      const nameOf = (id: string) => players.find((p) => p.id === id)?.displayName ?? id

      const data = {
        map: map.name,
        team1: this.roster(team1Ids, 1, civs1, nameOf),
        team2: this.roster(team2Ids, 2, civs2, nameOf),
        roomConfig: await lobbyService.getRoomConfig(),
      }

      const match = isTestMatch
        ? await matchService.createTransient(data)
        : await matchService.create(data)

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
      void this.persist()
      this.scheduleExpiry()
      throw error
    }
  }
}

export default new QueueService()
