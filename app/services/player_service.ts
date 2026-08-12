import { Player, DEFAULT_ELO, ELO_FIELD } from '#models/player'
import type { GameMode } from '#models/player'
import type { EloChange } from '#models/match'
import {
  calcularCambios,
  kFactor,
  normalizarSumaCero,
  sumaCeroEnabled,
  teamAverage,
} from '#services/elo_service'

export interface PlayerDTO {
  userId: string
  displayName: string
  avatar: string | null
  profileUrl: string | null
  eloSolo: number
  eloTeam: number
  isAdmin: boolean
  isTestUser: boolean
}

class PlayerService {
  toDTO(player: {
    userId: string
    displayName: string
    avatar?: string | null
    profileUrl?: string | null
    elo_solo?: number
    elo_team?: number
    isAdmin?: boolean
    isTestUser?: boolean
  }): PlayerDTO {
    return {
      userId: player.userId,
      displayName: player.displayName,
      avatar: player.avatar ?? null,
      profileUrl: player.profileUrl ?? null,
      eloSolo: player.elo_solo ?? DEFAULT_ELO,
      eloTeam: player.elo_team ?? DEFAULT_ELO,
      isAdmin: player.isAdmin ?? false,
      isTestUser: player.isTestUser ?? false,
    }
  }

  async findById(userId: string) {
    return Player.findOne({ userId }).lean()
  }

  async findManyByIds(userIds: string[]) {
    return Player.find({ userId: { $in: userIds } }).lean()
  }

  /** Crea el jugador si no existe; si existe, refresca los datos de Steam. */
  async upsertFromSteam(profile: {
    steamId: string
    displayName: string
    avatar: string | null
    profileUrl: string | null
  }) {
    await Player.updateOne(
      { userId: profile.steamId },
      {
        $set: {
          displayName: profile.displayName,
          avatar: profile.avatar,
          profileUrl: profile.profileUrl,
        },
        $setOnInsert: {
          elo_solo: DEFAULT_ELO,
          elo_team: DEFAULT_ELO,
          isAdmin: false,
          isTestUser: false,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    )
    return this.findById(profile.steamId)
  }

  eloOf(player: { elo_solo?: number; elo_team?: number }, mode: GameMode): number {
    return player[ELO_FIELD[mode]] ?? DEFAULT_ELO
  }

  async getElos(userIds: string[], mode: GameMode): Promise<Record<string, number>> {
    const players = await this.findManyByIds(userIds)
    const elos: Record<string, number> = {}
    for (const p of players) elos[p.userId] = this.eloOf(p, mode)
    return elos
  }

  async getRanking(mode: GameMode) {
    const field = ELO_FIELD[mode]
    return Player.find({}).sort({ [field]: -1 }).lean()
  }

  async setElo(userId: string, mode: GameMode, elo: number) {
    await Player.updateOne({ userId }, { $set: { [ELO_FIELD[mode]]: elo } })
  }

  /**
   * Ajusta el ELO de una partida terminada.
   * winner: 1 gana team1, 2 gana team2, 0 cancelada (sin cambios).
   */
  async updateRatings(
    winner: number,
    team1: string[],
    team2: string[],
    mode: GameMode
  ): Promise<Record<string, EloChange>> {
    const changes: Record<string, EloChange> = {}

    const players1 = await this.findManyByIds(team1)
    const players2 = await this.findManyByIds(team2)

    const elo1: Record<string, number> = {}
    const elo2: Record<string, number> = {}
    for (const p of players1) elo1[p.userId] = this.eloOf(p, mode)
    for (const p of players2) elo2[p.userId] = this.eloOf(p, mode)

    if (winner === 0) {
      for (const [pid, old] of Object.entries({ ...elo1, ...elo2 })) {
        changes[pid] = { old, new: old, change: 0 }
      }
      return changes
    }

    const avg1 = teamAverage(Object.values(elo1))
    const avg2 = teamAverage(Object.values(elo2))
    const k = kFactor(teamAverage([...Object.values(elo1), ...Object.values(elo2)]))

    const team1Gano = winner === 1

    let deltas1 = calcularCambios(elo1, avg1, avg2, team1Gano, k)
    let deltas2 = calcularCambios(elo2, avg2, avg1, !team1Gano, k)

    if (sumaCeroEnabled) {
      if (team1Gano) {
        ;[deltas1, deltas2] = normalizarSumaCero(deltas1, deltas2)
      } else {
        ;[deltas2, deltas1] = normalizarSumaCero(deltas2, deltas1)
      }
    }

    for (const [teamElos, deltas] of [
      [elo1, deltas1],
      [elo2, deltas2],
    ] as const) {
      for (const [pid, old] of Object.entries(teamElos)) {
        const delta = deltas[pid]
        const updated = old + delta
        await this.setElo(pid, mode, updated)
        changes[pid] = { old, new: updated, change: delta }
      }
    }

    return changes
  }

  /** Deshace los cambios de ELO de una partida usando el registro guardado. */
  async revertRatings(eloChanges: Record<string, EloChange>, mode: GameMode) {
    for (const [pid, change] of Object.entries(eloChanges)) {
      const player = await this.findById(pid)
      if (!player) continue
      const actual = this.eloOf(player, mode)
      await this.setElo(pid, mode, actual - (change.change ?? 0))
    }
  }
}

export default new PlayerService()
