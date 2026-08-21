/*
|--------------------------------------------------------------------------
| Reparto de civilizaciones (portado de assign_civs del bot de Discord)
|--------------------------------------------------------------------------
|
| Cada mapa trae en "civ_rating" un puntaje por civilizacion: lo fuerte que es
| esa civ EN ESE MAPA (Britons 99 en Arabia, Goths 84). El reparto usa esos
| puntajes como segunda herramienta de balance, despues de armar los equipos:
|
|   1. El equipo mas fuerte (mas ELO sumado) recibe civs al azar.
|   2. Al equipo mas debil se le busca la combinacion de civs cuyo promedio
|      quede lo mas cerca posible de:  promedio_del_fuerte + difELO / 75
|
| O sea: mientras mas desparejo quede el cruce por ELO, mejores civs le tocan
| al equipo debil para compensar. Con equipos parejos ambos reciben civs
| equivalentes.
|
| Ademas cada jugador recibe una civ ALTERNATIVA de fuerza parecida (hasta 2
| puntos de diferencia), por si la principal no le acomoda. Ninguna civ se
| repite entre los ocho jugadores.
*/

import { DEFAULT_ELO } from '#models/player'

export interface CivAssignment {
  main: string
  mainScore: number
  alt: string
  altScore: number
}

/** Puntaje que se le da a una civ que el mapa no tiene calificada. */
const DEFAULT_CIV_SCORE = 90

/** Intentos para encontrar la combinacion de civs del equipo debil. */
const COMBINATION_ITERATIONS = 3000

/** Si el promedio queda a menos de esto del objetivo, se corta la busqueda. */
const CLOSE_ENOUGH = 0.05

/** Diferencia maxima de puntaje entre la civ principal y su alternativa. */
const ALT_MAX_DIFF = 2

/**
 * Cuantos puntos de ELO de diferencia "vale" un punto de rating de civ.
 * 75 viene del bot: 300 de diferencia entre equipos => +4 de promedio de civ.
 */
const ELO_POR_PUNTO_DE_CIV = 75

type CivData = Record<string, number>
type Random = () => number

function scoreOf(civData: CivData, civ: string): number {
  return civData[civ] ?? DEFAULT_CIV_SCORE
}

/** Promedio de puntaje de un grupo de civs. */
export function averageScore(civData: CivData, civs: string[]): number {
  if (!civs.length) return 0
  return civs.reduce((total, civ) => total + scoreOf(civData, civ), 0) / civs.length
}

/** Equivalente de random.sample: n elementos distintos, en orden aleatorio. */
function sample<T>(pool: T[], n: number, random: Random): T[] {
  const copy = [...pool]
  const taken = Math.min(n, copy.length)

  for (let i = 0; i < taken; i++) {
    const j = i + Math.floor(random() * (copy.length - i))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }

  return copy.slice(0, taken)
}

/**
 * Combinacion de "count" civs cuyo promedio quede lo mas cerca posible de
 * targetAvg, sin usar ninguna de las ya repartidas.
 */
function pickBestCombination(
  civData: CivData,
  pool: string[],
  targetAvg: number,
  count: number,
  exclude: Set<string>,
  random: Random
): string[] {
  const available = pool.filter((civ) => !exclude.has(civ))
  if (available.length < count) return []

  let best: string[] = []
  let bestDiff = Number.POSITIVE_INFINITY

  for (let i = 0; i < COMBINATION_ITERATIONS; i++) {
    const candidate = sample(available, count, random)
    const diff = Math.abs(averageScore(civData, candidate) - targetAvg)

    if (diff < bestDiff) {
      bestDiff = diff
      best = candidate
      if (diff < CLOSE_ENOUGH) break
    }
  }

  return best
}

/**
 * Civ sin usar cuyo puntaje sea lo mas parecido posible al de "main".
 * Devuelve null si la mas parecida se aleja mas de ALT_MAX_DIFF.
 */
export function pickAlternative(
  civData: CivData,
  main: string,
  used: Set<string>,
  pool: string[]
): string | null {
  const mainScore = scoreOf(civData, main)

  const candidates = pool
    .filter((civ) => !used.has(civ) && civ !== main)
    .map((civ) => ({ civ, diff: Math.abs(scoreOf(civData, civ) - mainScore) }))
    .sort((a, b) => a.diff - b.diff)

  const closest = candidates[0]
  return closest && closest.diff <= ALT_MAX_DIFF ? closest.civ : null
}

/**
 * Reparte civilizaciones entre los dos equipos ya armados.
 *
 * Devuelve dos diccionarios (uno por equipo, en el mismo orden en que se
 * pasaron) de id de jugador a su civ principal y su alternativa.
 *
 * El parametro "random" existe para que los tests puedan fijar el azar; en
 * produccion siempre es Math.random.
 */
export function assignCivs(
  team1: string[],
  team2: string[],
  civData: CivData,
  elos: Record<string, number>,
  random: Random = Math.random
): [Record<string, CivAssignment>, Record<string, CivAssignment>] {
  const totalElo = (team: string[]) =>
    team.reduce((total, id) => total + (elos[id] ?? DEFAULT_ELO), 0)

  const team1Total = totalElo(team1)
  const team2Total = totalElo(team2)

  const team1IsStronger = team1Total > team2Total
  const stronger = team1IsStronger ? team1 : team2
  const weaker = team1IsStronger ? team2 : team1

  const civPool = Object.keys(civData)
  const used = new Set<string>()

  // Al equipo fuerte le tocan civs al azar; el debil se acomoda a ellas.
  const strongerCivs = sample(civPool, stronger.length, random)
  strongerCivs.forEach((civ) => used.add(civ))

  const eloDiff = Math.abs(team1Total - team2Total)
  const targetAvg = averageScore(civData, strongerCivs) + eloDiff / ELO_POR_PUNTO_DE_CIV

  const weakerCivs = pickBestCombination(civData, civPool, targetAvg, weaker.length, used, random)
  weakerCivs.forEach((civ) => used.add(civ))

  const assign = (team: string[], civs: string[]): Record<string, CivAssignment> => {
    const assignment: Record<string, CivAssignment> = {}
    if (!civs.length) return assignment

    team.forEach((playerId, index) => {
      const main = civs[index % civs.length]
      const alt = pickAlternative(civData, main, used, civPool)

      assignment[playerId] = {
        main,
        mainScore: scoreOf(civData, main),
        alt: alt ?? main,
        altScore: alt ? scoreOf(civData, alt) : scoreOf(civData, main),
      }

      used.add(main)
      if (alt) used.add(alt)
    })

    return assignment
  }

  const strongerAssignment = assign(stronger, strongerCivs)
  const weakerAssignment = assign(weaker, weakerCivs)

  return team1IsStronger
    ? [strongerAssignment, weakerAssignment]
    : [weakerAssignment, strongerAssignment]
}
