/*
|--------------------------------------------------------------------------
| Informe de la jornada
|--------------------------------------------------------------------------
|
| El resumen de una noche de juego: quien subio y quien bajo, la sorpresa del
| dia, el mejor eAPM y las partidas que se jugaron.
|
| Se calcula al vuelo cada vez que se pide, sin guardar nada: son unas pocas
| partidas por jornada y asi el informe nunca queda desfasado si un admin
| corrige un resultado despues.
*/

import { Match } from '#models/match'
import type { MatchData } from '#services/match_service'
import { Player } from '#models/player'

/** La liga es chilena: las jornadas se agrupan en su horario, no en UTC. */
export const LEAGUE_TIME_ZONE = 'America/Santiago'

/**
 * Hora a la que se corta una jornada.
 *
 * Se juega de noche y se cruza la medianoche a menudo, asi que agrupar por dia
 * natural partiria una misma sesion en dos informes. Con el corte a las seis de
 * la manana, todo lo jugado desde las 06:00 de un dia hasta las 05:59 del
 * siguiente cuenta como la jornada del primero.
 */
export const GAME_DAY_CUTOFF_HOUR = 6

export interface PlayerMovement {
  userId: string
  name: string
  games: number
  wins: number
  losses: number
  /** Cuanto se movio su ELO en la jornada. */
  change: number
  /** Con cuanto termino. */
  elo: number | null
}

export interface SessionMatch {
  gameNumber: number
  map: string
  format: string
  winner: number
  playedAt: string
  /** Minutos, de la repeticion si la hay. */
  duration: number | null
  hasReplay: boolean
  /** Diferencia de ELO entre el equipo que gano y el que perdio, antes de jugar. */
  eloGap: number | null
  /** El equipo con menos ELO gano. */
  upset: boolean
}

export interface SessionReport {
  /** Dia de la jornada, YYYY-MM-DD en horario de la liga. */
  day: string
  matches: SessionMatch[]
  /** Jugadores que participaron, de mayor a menor cambio de ELO. */
  movements: PlayerMovement[]
  /** La victoria mas improbable segun el ELO con el que llegaban. */
  surprise: { match: SessionMatch; eloGap: number } | null
  /** El eAPM mas alto de la jornada, de las partidas con repeticion. */
  bestApm: { name: string; eapm: number; gameNumber: number } | null
  /** El mapa que mas salio. */
  topMap: { name: string; times: number } | null
  totals: { matches: number; players: number; minutes: number | null }
}

/**
 * A que jornada pertenece un instante, en horario de la liga.
 *
 * Devuelve YYYY-MM-DD. Lo jugado antes del corte cuenta para el dia anterior.
 */
export function gameDay(
  date: Date,
  timeZone: string = LEAGUE_TIME_ZONE,
  cutoffHour: number = GAME_DAY_CUTOFF_HOUR
): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  const get = (type: string) => parts.find((p) => p.type === type)!.value
  const local = `${get('year')}-${get('month')}-${get('day')}`

  if (Number(get('hour')) >= cutoffHour) return local

  // Antes del corte: sigue siendo la noche del día anterior. Se resta un día
  // sobre la fecha local ya calculada, no sobre el instante original, para que
  // los cambios de hora no muevan la jornada.
  const [year, month, day] = local.split('-').map(Number)
  const previous = new Date(Date.UTC(year, month - 1, day))
  previous.setUTCDate(previous.getUTCDate() - 1)

  return previous.toISOString().slice(0, 10)
}

/** Fecha de la jornada en bonito: "sábado 23 de agosto". */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number)

  return new Intl.DateTimeFormat('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, date)))
}

/** ELO con el que llegaba un equipo, segun lo guardado en la partida. */
function teamElo(match: MatchData, team: 1 | 2): number | null {
  const players = team === 1 ? match.team1 : match.team2
  const changes = match.elo_changes

  if (!changes) return null

  const known = players.map((p) => changes[p.id]?.old).filter((e): e is number => e !== undefined)
  if (!known.length) return null

  return known.reduce((total, elo) => total + elo, 0)
}

/**
 * Arma el informe a partir de las partidas de una jornada.
 *
 * Es una funcion aparte de la consulta para poder probarla con partidas
 * inventadas, sin base de datos.
 */
export function buildReport(
  day: string,
  matches: MatchData[],
  names: Map<string, string>
): SessionReport {
  const movements = new Map<string, PlayerMovement>()
  const mapCounts = new Map<string, number>()
  const summaries: SessionMatch[] = []

  let bestApm: SessionReport['bestApm'] = null
  let minutes = 0
  let hasDuration = false

  for (const match of matches) {
    const winner = match.winner === 1 || match.winner === 2 ? match.winner : null
    if (winner === null) continue

    const winnerElo = teamElo(match, winner)
    const loserElo = teamElo(match, winner === 1 ? 2 : 1)
    const eloGap = winnerElo !== null && loserElo !== null ? winnerElo - loserElo : null

    const replayDuration = match.replay?.durationSeconds ?? null
    if (replayDuration !== null) {
      minutes += Math.round(replayDuration / 60)
      hasDuration = true
    }

    const summary: SessionMatch = {
      gameNumber: match.game_number,
      map: match.map,
      format: `${match.team1.length}v${match.team2.length}`,
      winner,
      playedAt: new Date(match.finishedAt ?? match.createdAt).toISOString(),
      duration: replayDuration === null ? null : Math.round(replayDuration / 60),
      hasReplay: Boolean(match.replay),
      eloGap,
      // Gana el que llegaba con menos ELO: eso es una sorpresa.
      upset: eloGap !== null && eloGap < 0,
    }
    summaries.push(summary)

    mapCounts.set(match.map, (mapCounts.get(match.map) ?? 0) + 1)

    for (const team of [1, 2] as const) {
      for (const player of team === 1 ? match.team1 : match.team2) {
        const entry = movements.get(player.id) ?? {
          userId: player.id,
          name: names.get(player.id) ?? player.name,
          games: 0,
          wins: 0,
          losses: 0,
          change: 0,
          elo: null,
        }

        entry.games++
        if (team === winner) entry.wins++
        else entry.losses++

        const change = match.elo_changes?.[player.id]
        if (change) {
          entry.change += change.change
          // Las partidas llegan ordenadas, así que la última manda.
          entry.elo = change.new
        }

        movements.set(player.id, entry)
      }
    }

    // El mejor eAPM se cruza por color, como en el resto de la web: el nombre
    // dentro del juego no tiene por qué ser el de la liga.
    for (const replayPlayer of match.replay?.players ?? []) {
      if (replayPlayer.eapm === null || replayPlayer.eapm === undefined) continue
      if (bestApm && replayPlayer.eapm <= bestApm.eapm) continue

      const inLeague = [...match.team1, ...match.team2].find((p) => p.color === replayPlayer.color)

      bestApm = {
        name: inLeague ? (names.get(inLeague.id) ?? inLeague.name) : replayPlayer.name,
        eapm: replayPlayer.eapm,
        gameNumber: match.game_number,
      }
    }
  }

  const upsets = summaries
    .filter((m) => m.upset && m.eloGap !== null)
    .sort((a, b) => (a.eloGap ?? 0) - (b.eloGap ?? 0))

  const topMap = [...mapCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, times]) => ({ name, times }))[0]

  return {
    day,
    matches: summaries,
    movements: [...movements.values()].sort(
      (a, b) => b.change - a.change || b.games - a.games || a.name.localeCompare(b.name)
    ),
    surprise: upsets.length ? { match: upsets[0], eloGap: Math.abs(upsets[0].eloGap!) } : null,
    bestApm,
    topMap: topMap ?? null,
    totals: {
      matches: summaries.length,
      players: movements.size,
      minutes: hasDuration ? minutes : null,
    },
  }
}

class SessionReportService {
  /** Jornadas que tienen partidas, de la más reciente a la más antigua. */
  async days(limit = 30): Promise<string[]> {
    const matches = await Match.find({ status: 'completed', winner: { $in: [1, 2] } })
      .sort({ game_number: -1 })
      .select({ createdAt: 1, finishedAt: 1 })
      .lean()

    const days: string[] = []
    for (const match of matches) {
      const day = gameDay(new Date(match.finishedAt ?? match.createdAt))
      if (!days.includes(day)) days.push(day)
      if (days.length >= limit) break
    }

    return days
  }

  /**
   * Informe de una jornada. Sin fecha, la última que se jugó.
   *
   * Devuelve null si no hay ninguna partida (liga recién estrenada, o una fecha
   * en la que no se jugó).
   */
  async forDay(day?: string): Promise<SessionReport | null> {
    const latest = day ? [day] : await this.days(1)
    const target = latest[0]
    if (!target) return null

    // Se filtra en memoria y no en la consulta porque la jornada depende de la
    // hora local de Chile y del corte de las seis: expresar eso en Mongo obliga
    // a duplicar la regla en otro idioma.
    const all = await Match.find({ status: 'completed', winner: { $in: [1, 2] } })
      .sort({ game_number: 1 })
      .lean<MatchData[]>()

    const matches = all.filter(
      (match) => gameDay(new Date(match.finishedAt ?? match.createdAt)) === target
    )

    const ids = [...new Set(matches.flatMap((m) => [...m.team1, ...m.team2].map((p) => p.id)))]
    const players = await Player.find({ userId: { $in: ids } })
      .select({ userId: 1, displayName: 1 })
      .lean()

    const names = new Map(players.map((p) => [p.userId, p.displayName]))

    return buildReport(target, matches, names)
  }
}

export default new SessionReportService()
