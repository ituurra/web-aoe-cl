/*
|--------------------------------------------------------------------------
| Estadisticas de una partida
|--------------------------------------------------------------------------
|
| El post-partida: que trajo cada jugador a esta partida y como quedo despues.
| Todo sale de lo que la liga ya guarda —equipos, mapa, civs, ELO y resultado—,
| porque no hay datos de dentro del juego. Cuando exista subida de repeticiones
| (Match.replay), la duracion real y los tiempos de edad se suman aqui.
|
| La comparacion siempre es contra el historial ANTERIOR a esta partida: en el
| detalle de la partida #40 interesa con que numeros llegaba cada uno, no los de
| hoy. Por eso todas las consultas filtran por game_number menor.
*/

import { Match } from '#models/match'
import type { ReplayPlayerStats } from '#models/match'
import { colorInfo } from '#services/lobby_service'
import matchService, { isTransient } from '#services/match_service'
import type { MatchData } from '#services/match_service'
import playerService from '#services/player_service'
import { addToStreak } from '#services/stats_service'

/** Cuantos resultados recientes se muestran como racha visual. */
const RECENT_RESULTS = 5

/**
 * Diferencia de ELO total por debajo de la cual el cruce se considera parejo y
 * no se habla de favorito. Son 50 puntos: poco mas de tres partidas de un
 * jugador, asi que por debajo de eso el balanceo hizo bien su trabajo.
 */
export const EVEN_ELO_GAP = 50

export interface Tally {
  games: number
  wins: number
  losses: number
  /** Porcentaje 0-100 con un decimal. 0 si no hay partidas. */
  winRate: number
}

/** Lo que aporta la repeticion sobre un jugador, si esta subida. */
export interface PlayerReplayStats {
  /** Civilizacion que realmente jugo, que puede no ser la asignada. */
  civilization: string | null
  eapm: number | null
  /** APM ventana a ventana, para el grafico. Ver ReplayStats.apmBucketSeconds. */
  apmSeries: number[]
  /** Recursos sin gastar y objetos vivos, al ritmo de la repeticion. */
  resourcesSeries: number[]
  objectsSeries: number[]
  units: Record<string, number>
  buildings: Record<string, number>
  techs: { name: string; at: number | null }[]
  /** Cuando pulso subir de edad (la llegada va en feudalAt y compania). */
  feudalClickedAt: number | null
  castleClickedAt: number | null
  imperialClickedAt: number | null
  /** Segundo en que se rindio, si lo hizo. */
  resignedAt: number | null
  feudalAt: number | null
  castleAt: number | null
  imperialAt: number | null
  winner: boolean
}

export interface PlayerMatchStats {
  userId: string
  name: string
  team: 1 | 2
  /** null en una partida en curso o cancelada. */
  won: boolean | null
  colorNumber: number | null
  colorName: string | null
  colorHex: string | null
  civ: string | null
  civScore: number | null
  eloBefore: number | null
  eloAfter: number | null
  eloChange: number | null
  /** Como llegaba a esta partida. Todo cuenta solo partidas anteriores. */
  before: {
    overall: Tally
    /** En este mismo mapa. */
    onMap: Tally
    /** Con esta misma civilizacion. */
    withCiv: Tally
    /** Contra los rivales de hoy (cualquiera de ellos). */
    vsOpponents: Tally
    /** Con los companeros de hoy (cualquiera de ellos). */
    withAllies: Tally
    /** Positiva = victorias seguidas; negativa = derrotas seguidas. */
    streak: number
    /** Ultimos resultados, del mas viejo al mas reciente. */
    recent: boolean[]
  }
  /** null si la partida no tiene repeticion o no se pudo cruzar por color. */
  replay: PlayerReplayStats | null
}

export interface TeamMatchStats {
  team: 1 | 2
  won: boolean | null
  players: PlayerMatchStats[]
  /** Suma del ELO con el que llegaron. null si no se conoce el de nadie. */
  eloTotal: number | null
  eloAvg: number | null
  /** Promedio del puntaje de las civs en este mapa: que tan buena mano recibio. */
  civAvg: number | null
}

export type BalanceOutcome = 'expected' | 'upset' | 'even'

export interface HeadToHeadCell {
  /** Perspectiva del jugador del equipo 1 (la fila). */
  games: number
  wins: number
  winRate: number
}

export interface MatchStats {
  match: {
    gameNumber: number
    map: string
    format: string
    status: MatchData['status']
    winner: number | null
    createdAt: Date
    finishedAt: Date | null
    isTest: boolean
    /** Minutos de partida. Ver durationSource antes de presentarlos. */
    duration: number | null
    /**
     * 'replay' = duracion real del archivo de repeticion.
     * 'report' = tiempo entre el lanzamiento y el reporte del resultado, que es
     * una cota superior: nadie reporta en el segundo exacto en que termina.
     */
    durationSource: 'replay' | 'report' | null
  }
  teams: [TeamMatchStats, TeamMatchStats]
  balance: {
    eloDiff: number | null
    /** Equipo con mas ELO sumado, o null si el cruce quedo parejo. */
    favorite: 1 | 2 | null
    outcome: BalanceOutcome | null
    /** Diferencia de puntaje medio de civs (equipo 1 menos equipo 2). */
    civDiff: number | null
  }
  mapContext: {
    name: string
    /** Veces que se jugo este mapa en la liga antes de esta partida. */
    timesPlayed: number
  }
  /** Matriz de enfrentamientos: filas = equipo 1, columnas = equipo 2. */
  headToHead: HeadToHeadCell[][]
  /** Veces que estos dos bandos exactos ya se habian enfrentado. */
  sameTeams: { games: number; team1Wins: number; team2Wins: number }
  /** Partidas anteriores que alimentaron estos numeros. */
  sampleSize: number
  /** Datos de la repeticion subida, si la hay. */
  replay: {
    fileName: string
    parsedAt: Date
    source: string
    /** false si la repeticion se corto antes del final. */
    completed: boolean
    map: string | null
    gameVersion: string | null
    /** Segundos que cubre cada punto de las series de APM. */
    apmBucketSeconds: number
    /** Segundos entre puntos de las series de recursos y objetos. */
    timeseriesSeconds: number[]
    /** Chat de la partida. */
    chat: NonNullable<MatchData['replay']>['chat']
    /**
     * Equipo que gano segun la repeticion, cruzando por color. null si no se
     * pudo deducir. Sirve para cazar un resultado mal reportado.
     */
    winner: 1 | 2 | null
    /** Nombres de la repeticion que no calzaron con ningun jugador de la liga. */
    unmatched: string[]
  } | null
}

/** Porcentaje 0-100 con un decimal. Sin partidas es 0, no "sin dato". */
export function winRate(wins: number, games: number): number {
  return games === 0 ? 0 : Math.round((wins / games) * 1000) / 10
}

export function tally(games: number, wins: number): Tally {
  return { games, wins, losses: games - wins, winRate: winRate(wins, games) }
}

/** Minutos enteros entre dos momentos. null si falta alguno. */
export function minutesBetween(from: Date | null, to: Date | null): number | null {
  if (!from || !to) return null

  const minutes = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000)
  return minutes >= 0 ? minutes : null
}

/**
 * Que tan esperable fue el resultado segun el ELO con el que llegaron.
 *
 * Con los equipos parejos no hay favorito ni sorpresa: 'even'. Devuelve null si
 * la partida no tiene ganador (en curso o cancelada) o si no se conoce el ELO.
 */
export function balanceOutcome(
  eloTeam1: number | null,
  eloTeam2: number | null,
  winner: number | null
): BalanceOutcome | null {
  if (eloTeam1 === null || eloTeam2 === null) return null
  if (winner !== 1 && winner !== 2) return null

  const diff = eloTeam1 - eloTeam2
  if (Math.abs(diff) < EVEN_ELO_GAP) return 'even'

  const favorite = diff > 0 ? 1 : 2
  return winner === favorite ? 'expected' : 'upset'
}

/**
 * Equipo que gano segun la repeticion.
 *
 * Se mira jugador por jugador —la repeticion marca ganador a cada uno— y solo
 * se da una respuesta si un equipo entero gano y el otro entero perdio. Ante
 * cualquier mezcla (o si nadie calzo por color) devuelve null: es preferible no
 * decir nada a contradecir el reporte con datos a medias.
 */
export function replayWinner(
  team1: { replay: { winner: boolean } | null }[],
  team2: { replay: { winner: boolean } | null }[]
): 1 | 2 | null {
  const known = (team: { replay: { winner: boolean } | null }[]) =>
    team.filter((p) => p.replay !== null).map((p) => p.replay!.winner)

  const first = known(team1)
  const second = known(team2)
  if (!first.length || !second.length) return null

  if (first.every(Boolean) && !second.some(Boolean)) return 1
  if (second.every(Boolean) && !first.some(Boolean)) return 2

  return null
}

/** Acumulador por jugador mientras se recorre el historial. */
interface Accumulator {
  games: number
  wins: number
  streak: number
  results: boolean[]
  onMap: { games: number; wins: number }
  withCiv: { games: number; wins: number }
  vsOpponents: { games: number; wins: number }
  withAllies: { games: number; wins: number }
  /** Por rival concreto, para la matriz de enfrentamientos. */
  vs: Map<string, { games: number; wins: number }>
}

function emptyAccumulator(): Accumulator {
  return {
    games: 0,
    wins: 0,
    streak: 0,
    results: [],
    onMap: { games: 0, wins: 0 },
    withCiv: { games: 0, wins: 0 },
    vsOpponents: { games: 0, wins: 0 },
    withAllies: { games: 0, wins: 0 },
    vs: new Map(),
  }
}

function bump(counter: { games: number; wins: number }, won: boolean) {
  counter.games++
  if (won) counter.wins++
}

/** Firma de un equipo: sus ids ordenados, para comparar bandos completos. */
function teamKey(players: { id: string }[]): string {
  return players
    .map((p) => p.id)
    .sort()
    .join('|')
}

class MatchStatsService {
  /** null si la partida no existe. */
  async forMatch(gameNumber: number): Promise<MatchStats | null> {
    const match = await matchService.findByNumber(gameNumber)
    if (!match) return null

    const roster = [
      ...match.team1.map((p) => ({ ...p, team: 1 as const })),
      ...match.team2.map((p) => ({ ...p, team: 2 as const })),
    ]
    const ids = roster.map((p) => p.id)

    // Las partidas de prueba no existen en la base y sus jugadores tampoco
    // tienen historial que valga: se muestran solo con los datos de la partida.
    const [previous, timesPlayed, currentElos] = isTransient(match)
      ? [[] as MatchData[], 0, await playerService.getElos(ids)]
      : await Promise.all([
          Match.find({
            status: 'completed',
            winner: { $in: [1, 2] },
            game_number: { $lt: match.game_number },
            $or: [{ 'team1.id': { $in: ids } }, { 'team2.id': { $in: ids } }],
          })
            .sort({ game_number: 1 })
            .lean<MatchData[]>(),
          Match.countDocuments({
            map: match.map,
            status: 'completed',
            winner: { $in: [1, 2] },
            game_number: { $lt: match.game_number },
          }),
          playerService.getElos(ids),
        ])

    const accumulators = new Map<string, Accumulator>()
    for (const id of ids) accumulators.set(id, emptyAccumulator())

    const alliesOf = new Map<string, Set<string>>()
    const rivalsOf = new Map<string, Set<string>>()
    for (const p of roster) {
      alliesOf.set(
        p.id,
        new Set(roster.filter((o) => o.team === p.team && o.id !== p.id).map((o) => o.id))
      )
      rivalsOf.set(p.id, new Set(roster.filter((o) => o.team !== p.team).map((o) => o.id)))
    }

    const key1 = teamKey(match.team1)
    const key2 = teamKey(match.team2)
    const sameTeams = { games: 0, team1Wins: 0, team2Wins: 0 }

    for (const prev of previous) {
      const teamOf = new Map<string, 1 | 2>()
      for (const p of prev.team1) teamOf.set(p.id, 1)
      for (const p of prev.team2) teamOf.set(p.id, 2)

      for (const player of roster) {
        const team = teamOf.get(player.id)
        if (!team) continue

        const acc = accumulators.get(player.id)!
        const won = prev.winner === team

        acc.games++
        if (won) acc.wins++
        // Las partidas vienen ordenadas por numero, asi que al terminar el
        // recorrido la racha es la del ultimo resultado antes de esta partida.
        acc.streak = addToStreak(acc.streak, won)
        acc.results.push(won)

        if (prev.map === match.map) bump(acc.onMap, won)

        const civThere = (team === 1 ? prev.team1 : prev.team2).find((p) => p.id === player.id)?.civ
        if (player.civ && civThere === player.civ) bump(acc.withCiv, won)

        // Una misma partida cuenta una sola vez aunque coincidan varios
        // companeros (o varios rivales) de los de hoy.
        const allies = alliesOf.get(player.id)!
        const rivals = rivalsOf.get(player.id)!

        if ([...allies].some((id) => teamOf.get(id) === team)) bump(acc.withAllies, won)

        const facedRivals = [...rivals].filter((id) => {
          const other = teamOf.get(id)
          return other !== undefined && other !== team
        })
        if (facedRivals.length) bump(acc.vsOpponents, won)

        for (const rivalId of facedRivals) {
          let cell = acc.vs.get(rivalId)
          if (!cell) {
            cell = { games: 0, wins: 0 }
            acc.vs.set(rivalId, cell)
          }
          bump(cell, won)
        }
      }

      // Los mismos ocho, repartidos igual: cuenta como revancha. Si los bandos
      // vienen cruzados, la victoria se atribuye al bando de hoy que corresponde.
      const prevKey1 = teamKey(prev.team1)
      const prevKey2 = teamKey(prev.team2)

      if (prevKey1 === key1 && prevKey2 === key2) {
        sameTeams.games++
        if (prev.winner === 1) sameTeams.team1Wins++
        else sameTeams.team2Wins++
      } else if (prevKey1 === key2 && prevKey2 === key1) {
        sameTeams.games++
        if (prev.winner === 1) sameTeams.team2Wins++
        else sameTeams.team1Wins++
      }
    }

    // La repeticion se cruza con la liga por COLOR: el nombre dentro del juego
    // no tiene por que ser el de Discord, pero el color lo reparte la liga al
    // lanzar la partida y es el que cada uno usa en la sala.
    const replayByColor = new Map<number, ReplayPlayerStats>()
    for (const p of match.replay?.players ?? []) {
      if (p.color !== null) replayByColor.set(p.color, p)
    }

    const usedColors = new Set(
      roster.map((p) => p.color).filter((c): c is number => c !== null && c !== undefined)
    )

    const statsFor = (player: (typeof roster)[number]): PlayerMatchStats => {
      const acc = accumulators.get(player.id)!
      const change = match.elo_changes?.[player.id] ?? null
      const color = colorInfo(player.color)
      const fromReplay = player.color ? (replayByColor.get(player.color) ?? null) : null

      return {
        userId: player.id,
        name: player.name,
        team: player.team,
        won: match.winner === 1 || match.winner === 2 ? match.winner === player.team : null,
        colorNumber: player.color ?? null,
        colorName: color?.name ?? null,
        colorHex: color?.hex ?? null,
        civ: player.civ ?? null,
        civScore: player.civScore ?? null,
        // Sin cambios guardados (partida en curso, de prueba o heredada) el ELO
        // de referencia es el que tiene hoy: es lo unico que se sabe.
        eloBefore: change?.old ?? currentElos[player.id] ?? null,
        eloAfter: change?.new ?? null,
        eloChange: change?.change ?? null,
        before: {
          overall: tally(acc.games, acc.wins),
          onMap: tally(acc.onMap.games, acc.onMap.wins),
          withCiv: tally(acc.withCiv.games, acc.withCiv.wins),
          vsOpponents: tally(acc.vsOpponents.games, acc.vsOpponents.wins),
          withAllies: tally(acc.withAllies.games, acc.withAllies.wins),
          streak: acc.streak,
          recent: acc.results.slice(-RECENT_RESULTS),
        },
        replay: fromReplay
          ? {
              civilization: fromReplay.civilization,
              eapm: fromReplay.eapm,
              // Las repeticiones subidas antes de cada campo no lo traen: la
              // pagina tiene que aguantar una mezcla de versiones.
              apmSeries: fromReplay.apmSeries ?? [],
              resourcesSeries: fromReplay.resourcesSeries ?? [],
              objectsSeries: fromReplay.objectsSeries ?? [],
              units: fromReplay.units ?? {},
              buildings: fromReplay.buildings ?? {},
              techs: fromReplay.techs ?? [],
              feudalAt: fromReplay.feudalAt,
              castleAt: fromReplay.castleAt,
              imperialAt: fromReplay.imperialAt,
              feudalClickedAt: fromReplay.feudalClickedAt ?? null,
              castleClickedAt: fromReplay.castleClickedAt ?? null,
              imperialClickedAt: fromReplay.imperialClickedAt ?? null,
              resignedAt:
                match.replay?.resigns?.find((r) => r.player === fromReplay.number)?.at ?? null,
              winner: fromReplay.winner,
            }
          : null,
      }
    }

    const teamStats = (team: 1 | 2): TeamMatchStats => {
      const players = roster.filter((p) => p.team === team).map(statsFor)

      const elos = players.map((p) => p.eloBefore).filter((e): e is number => e !== null)
      const civScores = players.map((p) => p.civScore).filter((c): c is number => c !== null)

      const eloTotal = elos.length ? elos.reduce((sum, e) => sum + e, 0) : null

      return {
        team,
        won: match.winner === 1 || match.winner === 2 ? match.winner === team : null,
        players,
        eloTotal,
        eloAvg: eloTotal === null ? null : Math.round(eloTotal / elos.length),
        civAvg: civScores.length
          ? Math.round((civScores.reduce((sum, c) => sum + c, 0) / civScores.length) * 10) / 10
          : null,
      }
    }

    const team1 = teamStats(1)
    const team2 = teamStats(2)

    const eloDiff =
      team1.eloTotal !== null && team2.eloTotal !== null ? team1.eloTotal - team2.eloTotal : null

    const headToHead = team1.players.map((p) =>
      team2.players.map((rival) => {
        const cell = accumulators.get(p.userId)!.vs.get(rival.userId) ?? { games: 0, wins: 0 }
        return { games: cell.games, wins: cell.wins, winRate: winRate(cell.wins, cell.games) }
      })
    )

    const replayDuration = match.replay?.durationSeconds ?? null
    const duration =
      replayDuration !== null
        ? Math.round(replayDuration / 60)
        : minutesBetween(match.createdAt, match.finishedAt)

    return {
      match: {
        gameNumber: match.game_number,
        map: match.map,
        format: `${match.team1.length}v${match.team2.length}`,
        status: match.status,
        winner: match.winner,
        createdAt: match.createdAt,
        finishedAt: match.finishedAt,
        isTest: isTransient(match),
        duration,
        durationSource: duration === null ? null : replayDuration !== null ? 'replay' : 'report',
      },
      teams: [team1, team2],
      balance: {
        eloDiff,
        favorite: eloDiff === null || Math.abs(eloDiff) < EVEN_ELO_GAP ? null : eloDiff > 0 ? 1 : 2,
        outcome: balanceOutcome(team1.eloTotal, team2.eloTotal, match.winner),
        civDiff:
          team1.civAvg !== null && team2.civAvg !== null
            ? Math.round((team1.civAvg - team2.civAvg) * 10) / 10
            : null,
      },
      mapContext: { name: match.map, timesPlayed },
      headToHead,
      sameTeams,
      sampleSize: previous.length,
      replay: match.replay
        ? {
            fileName: match.replay.fileName,
            parsedAt: match.replay.parsedAt,
            source: match.replay.source,
            completed: match.replay.completed,
            map: match.replay.map,
            gameVersion: match.replay.gameVersion,
            // Las repeticiones subidas antes del grafico no traen ventana.
            apmBucketSeconds: match.replay.apmBucketSeconds ?? 60,
            timeseriesSeconds: match.replay.timeseriesSeconds ?? [],
            chat: match.replay.chat ?? [],
            winner: replayWinner(team1.players, team2.players),
            unmatched: (match.replay.players ?? [])
              .filter((p) => p.color === null || !usedColors.has(p.color))
              .map((p) => p.name),
          }
        : null,
    }
  }
}

export default new MatchStatsService()
