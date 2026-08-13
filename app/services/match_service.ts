import { Counter, GAME_NUMBER_COUNTER } from '#models/counter'
import { Match } from '#models/match'
import type { EloChange, MatchPlayer } from '#models/match'
import type { GameMode } from '#models/player'

interface TransientMatch {
  game_number: number
  mode: GameMode
  map: string
  team1: MatchPlayer[]
  team2: MatchPlayer[]
  status: 'ongoing' | 'completed' | 'reverted'
  winner: number | null
  elo_changes: Record<string, EloChange> | null
  reportedBy: string | null
  createdAt: Date
  finishedAt: Date | null
  transient: true
}

class MatchService {
  private transientMatches = new Map<number, TransientMatch>()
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
      { upsert: true, new: true }
    ).lean()

    return doc!.seq
  }

  /** Crea una partida temporal que vive solo en memoria. */
  async createTransient(data: {
    mode: GameMode
    map: string
    team1: MatchPlayer[]
    team2: MatchPlayer[]
  }) {
    const gameNumber = this.transientGameNumber--
    const match: TransientMatch = {
      game_number: gameNumber,
      mode: data.mode,
      map: data.map,
      team1: data.team1,
      team2: data.team2,
      status: 'ongoing',
      winner: null,
      elo_changes: null,
      reportedBy: null,
      createdAt: new Date(),
      finishedAt: null,
      transient: true,
    }

    this.transientMatches.set(gameNumber, match)
    return match
  }

  async create(data: {
    mode: GameMode
    map: string
    team1: MatchPlayer[]
    team2: MatchPlayer[]
  }) {
    const gameNumber = await this.nextGameNumber()
    return Match.create({
      game_number: gameNumber,
      mode: data.mode,
      map: data.map,
      team1: data.team1,
      team2: data.team2,
      status: 'ongoing',
      createdAt: new Date(),
    })
  }

  async findByNumber(gameNumber: number) {
    const transient = this.transientMatches.get(gameNumber)
    if (transient) return transient
    return Match.findOne({ game_number: gameNumber }).lean()
  }

  async listRecent(limit = 50) {
    return Match.find({}).sort({ game_number: -1 }).limit(limit).lean()
  }

  async listOngoing() {
    const ongoing = await Match.find({ status: 'ongoing' }).sort({ game_number: -1 }).lean()
    const transientOngoing = [...this.transientMatches.values()].filter((m) => m.status === 'ongoing')
    return [...transientOngoing, ...ongoing].sort((a, b) => b.game_number - a.game_number)
  }

  async findOngoingForPlayer(userId: string) {
    const transient = [...this.transientMatches.values()].find(
      (m) =>
        m.status === 'ongoing' &&
        [...m.team1, ...m.team2].some((p) => p.id === userId)
    )
    if (transient) return transient

    return Match.findOne({
      status: 'ongoing',
      $or: [{ 'team1.id': userId }, { 'team2.id': userId }],
    }).lean()
  }

  async listCompletedForPlayer(userId: string) {
    const completed = await Match.find({
      status: 'completed',
      winner: { $ne: 0 },
      $or: [{ 'team1.id': userId }, { 'team2.id': userId }],
    })
      .sort({ game_number: -1 })
      .lean()

    const transientCompleted = [...this.transientMatches.values()].filter(
      (m) =>
        m.status === 'completed' &&
        m.winner !== 0 &&
        [...m.team1, ...m.team2].some((p) => p.id === userId)
    )

    return [...transientCompleted, ...completed].sort((a, b) => b.game_number - a.game_number)
  }

  async setWinner(
    gameNumber: number,
    winner: number,
    eloChanges: Record<string, EloChange>,
    reportedBy: string
  ) {
    const transient = this.transientMatches.get(gameNumber)
    if (transient) {
      transient.winner = winner
      transient.status = 'completed'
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
