import { Match } from '#models/match'
import { Player, DEFAULT_ELO } from '#models/player'
import type { GameMode } from '#models/player'

export interface ModeStats {
  games: number
  wins: number
  losses: number
  /** Porcentaje 0-100, redondeado a un decimal. 0 si no jugo nada. */
  winRate: number
  /** Positiva = victorias seguidas; negativa = derrotas seguidas. */
  streak: number
}

export interface PlayerStats extends ModeStats {
  userId: string
  displayName: string
  avatar: string | null
  eloSolo: number
  eloTeam: number
  solo: ModeStats
  team: ModeStats
  lastPlayedAt: string | null
}

function emptyMode(): ModeStats {
  return { games: 0, wins: 0, losses: 0, winRate: 0, streak: 0 }
}

/** Suma un resultado a la racha: encadena si repite, reinicia si cambia. */
function addToStreak(current: number, won: boolean): number {
  return won ? Math.max(current, 0) + 1 : Math.min(current, 0) - 1
}

function closeMode(m: ModeStats): ModeStats {
  m.losses = m.games - m.wins
  m.winRate = m.games === 0 ? 0 : Math.round((m.wins / m.games) * 1000) / 10
  return m
}

class StatsService {
  /**
   * Estadisticas de todos los jugadores registrados.
   *
   * Se recorren las partidas terminadas una sola vez y se van acumulando por
   * jugador, en vez de lanzar una consulta por cada uno. Los jugadores sin
   * partidas aparecen igual, con todo en cero.
   */
  async forAllPlayers(): Promise<PlayerStats[]> {
    const [players, matches] = await Promise.all([
      Player.find({ isTestUser: { $ne: true } }).lean(),
      // Solo partidas con resultado: las canceladas (winner 0) no cuentan.
      Match.find({ status: 'completed', winner: { $in: [1, 2] } })
        .sort({ game_number: 1 })
        .lean(),
    ])

    const stats = new Map<string, PlayerStats>()
    for (const p of players) {
      stats.set(p.userId, {
        userId: p.userId,
        displayName: p.displayName,
        avatar: p.avatar ?? null,
        eloSolo: p.elo_solo ?? DEFAULT_ELO,
        eloTeam: p.elo_team ?? DEFAULT_ELO,
        ...emptyMode(),
        solo: emptyMode(),
        team: emptyMode(),
        lastPlayedAt: null,
      })
    }

    for (const match of matches) {
      const participants = [
        ...match.team1.map((p) => ({ id: p.id, team: 1 })),
        ...match.team2.map((p) => ({ id: p.id, team: 2 })),
      ]

      for (const { id, team } of participants) {
        // Las partidas heredadas del bot referencian jugadores que no estan
        // en esta base; se ignoran hasta que exista el mapeo de cuentas.
        const s = stats.get(id)
        if (!s) continue

        const won = match.winner === team
        const mode = match.mode as GameMode

        s.games++
        s[mode].games++
        if (won) {
          s.wins++
          s[mode].wins++
        }

        // Las partidas vienen ordenadas por numero, asi que la racha se
        // recalcula sobre la marcha y termina siendo la del ultimo resultado.
        // Se lleva una racha global y otra por modo, para que la tabla siga
        // siendo coherente cuando se filtra por 1v1 o equipos.
        s.streak = addToStreak(s.streak, won)
        s[mode].streak = addToStreak(s[mode].streak, won)

        const playedAt = match.finishedAt ?? match.createdAt
        if (playedAt) s.lastPlayedAt = new Date(playedAt).toISOString()
      }
    }

    const all = [...stats.values()]
    for (const s of all) {
      closeMode(s)
      closeMode(s.solo)
      closeMode(s.team)
    }

    // Por defecto: mas partidas primero; entre iguales, mejor porcentaje.
    return all.sort((a, b) => b.games - a.games || b.winRate - a.winRate)
  }

  /** Partidas terminadas con resultado (las canceladas no cuentan). */
  async countRankedMatches(): Promise<number> {
    return Match.countDocuments({ status: 'completed', winner: { $in: [1, 2] } })
  }
}

export default new StatsService()
