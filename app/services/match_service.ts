import { Counter, GAME_NUMBER_COUNTER } from '#models/counter'
import { Match } from '#models/match'
import type { EloChange, MatchPlayer } from '#models/match'
import type { GameMode } from '#models/player'

class MatchService {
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
    return Match.findOne({ game_number: gameNumber }).lean()
  }

  async listRecent(limit = 50) {
    return Match.find({}).sort({ game_number: -1 }).limit(limit).lean()
  }

  async listOngoing() {
    return Match.find({ status: 'ongoing' }).sort({ game_number: -1 }).lean()
  }

  async findOngoingForPlayer(userId: string) {
    return Match.findOne({
      status: 'ongoing',
      $or: [{ 'team1.id': userId }, { 'team2.id': userId }],
    }).lean()
  }

  async listCompletedForPlayer(userId: string) {
    return Match.find({
      status: 'completed',
      winner: { $ne: 0 },
      $or: [{ 'team1.id': userId }, { 'team2.id': userId }],
    })
      .sort({ game_number: -1 })
      .lean()
  }

  async setWinner(
    gameNumber: number,
    winner: number,
    eloChanges: Record<string, EloChange>,
    reportedBy: string
  ) {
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
    await Match.updateOne(
      { game_number: gameNumber },
      {
        $set: { status: 'ongoing', winner: null, elo_changes: null, finishedAt: null },
      }
    )
  }
}

export default new MatchService()
