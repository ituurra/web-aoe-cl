import env from '#start/env'
import { Player, DEFAULT_ELO, ELO_FIELD } from '#models/player'
import type { EloChange } from '#models/match'
import { calcularCambios } from '#services/elo_service'

export interface PlayerDTO {
  userId: string
  displayName: string
  avatar: string | null
  profileUrl: string | null
  elo: number
  /** Id de perfil de AoE2, para buscar sus partidas en la API del juego. */
  aoeProfileId: number | null
  isAdmin: boolean
  isTestUser: boolean
}

class PlayerService {
  toDTO(player: {
    userId: string
    displayName: string
    avatar?: string | null
    profileUrl?: string | null
    elo_team?: number
    aoeProfileId?: number | null
    isAdmin?: boolean
    isTestUser?: boolean
  }): PlayerDTO {
    return {
      userId: player.userId,
      displayName: player.displayName,
      avatar: player.avatar ?? null,
      profileUrl: player.profileUrl ?? null,
      elo: player.elo_team ?? DEFAULT_ELO,
      aoeProfileId: player.aoeProfileId ?? null,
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

  /**
   * Ids definidos en ADMIN_DISCORD_IDS. Son admin siempre, y el rol se
   * reaplica en cada login por si alguien se lo quito desde el panel.
   * Se usa el id de Discord (inmutable) y no el nick, que cualquiera puede
   * cambiar en segundos para hacerse pasar por otro.
   */
  isConfiguredAdmin(userId: string): boolean {
    const configured = env
      .get('ADMIN_DISCORD_IDS', '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean)

    return configured.includes(userId)
  }

  /**
   * Crea el jugador si no existe; si existe, solo refresca nombre y avatar.
   *
   * El userId es el id de Discord, el mismo que usaba el bot. Gracias a eso
   * el historial de partidas heredado enlaza sin traducir nada.
   */
  async upsertFromDiscord(profile: {
    discordId: string
    displayName: string
    avatar: string | null
  }) {
    const set: Record<string, unknown> = {
      displayName: profile.displayName,
      avatar: profile.avatar,
    }

    const setOnInsert: Record<string, unknown> = {
      [ELO_FIELD]: DEFAULT_ELO,
      isTestUser: false,
      createdAt: new Date(),
    }

    // El mismo campo no puede ir en $set y $setOnInsert a la vez.
    if (this.isConfiguredAdmin(profile.discordId)) {
      set.isAdmin = true
    } else {
      setOnInsert.isAdmin = false
    }

    await Player.updateOne(
      { userId: profile.discordId },
      { $set: set, $setOnInsert: setOnInsert },
      { upsert: true }
    )

    return this.findById(profile.discordId)
  }

  eloOf(player: { elo_team?: number }): number {
    return player.elo_team ?? DEFAULT_ELO
  }

  async getElos(userIds: string[]): Promise<Record<string, number>> {
    const players = await this.findManyByIds(userIds)

    const elos: Record<string, number> = {}
    for (const p of players) elos[p.userId] = this.eloOf(p)

    return elos
  }

  async getRanking() {
    return Player.find({ isTestUser: { $ne: true } })
      .sort({ [ELO_FIELD]: -1 })
      .lean()
  }

  async setElo(userId: string, elo: number) {
    await Player.updateOne({ userId }, { $set: { [ELO_FIELD]: elo } })
  }

  /**
   * Ajusta el ELO de una partida terminada.
   * winner: 1 gana team1, 2 gana team2, 0 cancelada (sin cambios).
   *
   * Los jugadores que ya no existen en la base (borrados desde el panel) se
   * ignoran: no aparecen en el registro de cambios.
   */
  async updateRatings(
    winner: number,
    team1: string[],
    team2: string[]
  ): Promise<Record<string, EloChange>> {
    const changes: Record<string, EloChange> = {}

    const elos = await this.getElos([...team1, ...team2])
    const present = (team: string[]) => team.filter((id) => id in elos)

    if (winner === 0) {
      for (const [pid, old] of Object.entries(elos)) {
        changes[pid] = { old, new: old, change: 0 }
      }
      return changes
    }

    const cambios = {
      ...calcularCambios(present(team1), winner === 1),
      ...calcularCambios(present(team2), winner === 2),
    }

    for (const [pid, delta] of Object.entries(cambios)) {
      const old = elos[pid]
      const updated = old + delta

      await this.setElo(pid, updated)
      changes[pid] = { old, new: updated, change: delta }
    }

    return changes
  }

  /** Deshace los cambios de ELO de una partida usando el registro guardado. */
  async revertRatings(eloChanges: Record<string, EloChange>) {
    for (const [pid, change] of Object.entries(eloChanges)) {
      const player = await this.findById(pid)
      if (!player) continue

      await this.setElo(pid, this.eloOf(player) - (change.change ?? 0))
    }
  }
}

export default new PlayerService()
