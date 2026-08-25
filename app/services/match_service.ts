import { Counter, GAME_NUMBER_COUNTER } from '#models/counter'
import { Match } from '#models/match'
import type { EloChange, MatchPlayer, ReplayStats } from '#models/match'
import type { RoomConfig } from '#models/settings'

interface NewMatch {
  map: string
  team1: MatchPlayer[]
  team2: MatchPlayer[]
  roomConfig: RoomConfig
}

export interface MatchData {
  game_number: number
  map: string
  team1: MatchPlayer[]
  team2: MatchPlayer[]
  status: 'ongoing' | 'completed' | 'reverted'
  winner: number | null
  elo_changes: Record<string, EloChange> | null
  room_config: RoomConfig | null
  reportedBy: string | null
  /** Datos de la repeticion de AoE2. Todavia nada los escribe (ver ReplayStats). */
  replay?: ReplayStats | null
  createdAt: Date
  finishedAt: Date | null
  /** Solo las partidas de prueba: viven en memoria y no tocan el ELO real. */
  transient?: boolean
}

/** Una partida es de prueba si no llego nunca a la base de datos. */
export function isTransient(match: { transient?: boolean }): boolean {
  return match.transient === true
}

class MatchService {
  private transientMatches = new Map<number, MatchData>()
  private transientGameNumber = -1

  /**
   * Reserva el siguiente numero de partida de forma atomica. Dos llamadas
   * simultaneas nunca devuelven el mismo numero.
   */
  async nextGameNumber(): Promise<number> {
    const existing = await Counter.findById(GAME_NUMBER_COUNTER).lean()
    if (!existing) {
      const last = await Match.findOne({}).sort({ game_number: -1 }).lean()
      await Counter.updateOne(
        { _id: GAME_NUMBER_COUNTER },
        { $setOnInsert: { seq: last?.game_number ?? 0 } },
        { upsert: true }
      )
    }

    const doc = await Counter.findOneAndUpdate(
      { _id: GAME_NUMBER_COUNTER },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' }
    ).lean()

    return doc!.seq
  }

  /** Crea una partida temporal que vive solo en memoria. */
  async createTransient(data: NewMatch): Promise<MatchData> {
    const gameNumber = this.transientGameNumber--

    const match: MatchData = {
      game_number: gameNumber,
      map: data.map,
      team1: data.team1,
      team2: data.team2,
      status: 'ongoing',
      winner: null,
      elo_changes: null,
      room_config: data.roomConfig,
      reportedBy: null,
      createdAt: new Date(),
      finishedAt: null,
      transient: true,
    }

    this.transientMatches.set(gameNumber, match)
    return match
  }

  async create(data: NewMatch) {
    const gameNumber = await this.nextGameNumber()

    return Match.create({
      game_number: gameNumber,
      map: data.map,
      team1: data.team1,
      team2: data.team2,
      room_config: data.roomConfig,
      status: 'ongoing',
      createdAt: new Date(),
    })
  }

  async findByNumber(gameNumber: number): Promise<MatchData | null> {
    const transient = this.transientMatches.get(gameNumber)
    if (transient) return transient

    return Match.findOne({ game_number: gameNumber }).lean<MatchData | null>()
  }

  async listRecent(limit = 50) {
    return Match.find({}).sort({ game_number: -1 }).limit(limit).lean<MatchData[]>()
  }

  async findOngoingForPlayer(userId: string): Promise<MatchData | null> {
    const transient = [...this.transientMatches.values()].find(
      (m) => m.status === 'ongoing' && [...m.team1, ...m.team2].some((p) => p.id === userId)
    )
    if (transient) return transient

    return Match.findOne({
      status: 'ongoing',
      $or: [{ 'team1.id': userId }, { 'team2.id': userId }],
    }).lean<MatchData | null>()
  }

  async listCompletedForPlayer(userId: string): Promise<MatchData[]> {
    const completed = await Match.find({
      status: 'completed',
      winner: { $ne: 0 },
      $or: [{ 'team1.id': userId }, { 'team2.id': userId }],
    })
      .sort({ game_number: -1 })
      .lean<MatchData[]>()

    const transientCompleted = [...this.transientMatches.values()].filter(
      (m) =>
        m.status === 'completed' &&
        m.winner !== 0 &&
        [...m.team1, ...m.team2].some((p) => p.id === userId)
    )

    return [...transientCompleted, ...completed].sort((a, b) => b.game_number - a.game_number)
  }

  /**
   * Marca la partida como reportada, pero SOLO si seguia en curso.
   *
   * Es la puerta de entrada al reporte: devuelve la partida cuando quien llama
   * se quedo con ella, y null si otro jugador se adelanto. Sin esto, dos
   * reportes simultaneos de la misma partida pasaban los dos la comprobacion
   * de "sigue en curso" y el ELO se aplicaba dos veces.
   *
   * En Mongo la exclusion la da el findOneAndUpdate condicionado por status;
   * en memoria basta con revisar y escribir, porque Node no interrumpe una
   * funcion sincronica a la mitad.
   */
  async claimReport(
    gameNumber: number,
    winner: number,
    reportedBy: string
  ): Promise<MatchData | null> {
    const transient = this.transientMatches.get(gameNumber)
    if (transient) {
      if (transient.status !== 'ongoing') return null

      transient.status = 'completed'
      transient.winner = winner
      transient.reportedBy = reportedBy
      transient.finishedAt = new Date()
      return transient
    }

    return Match.findOneAndUpdate(
      { game_number: gameNumber, status: 'ongoing' },
      {
        $set: { status: 'completed', winner, reportedBy, finishedAt: new Date() },
      },
      { returnDocument: 'after' }
    ).lean<MatchData | null>()
  }

  /** Guarda los cambios de ELO ya aplicados a los jugadores. */
  async saveEloChanges(gameNumber: number, eloChanges: Record<string, EloChange>) {
    const transient = this.transientMatches.get(gameNumber)
    if (transient) {
      transient.elo_changes = eloChanges
      return
    }

    await Match.updateOne({ game_number: gameNumber }, { $set: { elo_changes: eloChanges } })
  }

  /** Reescribe el resultado de una partida ya cerrada (correccion de admin). */
  async overrideResult(
    gameNumber: number,
    winner: number,
    eloChanges: Record<string, EloChange>,
    reportedBy: string
  ) {
    const transient = this.transientMatches.get(gameNumber)
    if (transient) {
      transient.status = 'completed'
      transient.winner = winner
      transient.elo_changes = eloChanges
      transient.reportedBy = reportedBy
      transient.finishedAt = new Date()
      return
    }

    await Match.updateOne(
      { game_number: gameNumber },
      {
        $set: {
          winner,
          status: 'completed',
          elo_changes: eloChanges,
          reportedBy,
          finishedAt: new Date(),
        },
      }
    )
  }

  /** Devuelve la partida al estado "ongoing" para poder re-reportarla. */
  async reopen(gameNumber: number) {
    const transient = this.transientMatches.get(gameNumber)
    if (transient) {
      transient.status = 'ongoing'
      transient.winner = null
      transient.elo_changes = null
      transient.reportedBy = null
      transient.finishedAt = null
      return
    }

    await Match.updateOne(
      { game_number: gameNumber },
      {
        $set: { status: 'ongoing', winner: null, elo_changes: null, finishedAt: null },
      }
    )
  }
}

export default new MatchService()
