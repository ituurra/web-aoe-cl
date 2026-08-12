/*
|--------------------------------------------------------------------------
| Balanceo de equipos (portado de utils/teams.py)
|--------------------------------------------------------------------------
|
| Prueba muchas particiones al azar y elige la de MENOR costo:
|
|   costo = W_SUMA * (dif. de ELO sumado) + W_TECHO * (dif. de mejor jugador)
|
| W_TECHO evita que los dos jugadores mas fuertes caigan en el mismo equipo.
*/

import type { GameMode } from '#models/player'

const W_SUMA = 1.0
const W_TECHO = 0.5
const BALANCE_ITERATIONS = 5000

export const VALID_COUNTS: Record<GameMode, number[]> = {
  solo: [2],
  team: [4, 6, 8],
}

export interface QueuedPlayer {
  id: string
  elo: number
}

function teamCost(team1: QueuedPlayer[], team2: QueuedPlayer[]): number {
  const elo1 = team1.reduce((a, p) => a + p.elo, 0)
  const elo2 = team2.reduce((a, p) => a + p.elo, 0)
  const difSuma = Math.abs(elo1 - elo2)

  const techo1 = Math.max(...team1.map((p) => p.elo))
  const techo2 = Math.max(...team2.map((p) => p.elo))
  const difTecho = Math.abs(techo1 - techo2)

  return W_SUMA * difSuma + W_TECHO * difTecho
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function makeTeams(mode: GameMode, players: QueuedPlayer[]): [string[], string[]] {
  if (!VALID_COUNTS[mode].includes(players.length)) {
    throw new Error('Cantidad invalida de jugadores')
  }

  if (mode === 'solo') {
    return [[players[0].id], [players[1].id]]
  }

  let bestCost = Number.POSITIVE_INFINITY
  let bestSplit: [QueuedPlayer[], QueuedPlayer[]] = [[], []]
  const teamSize = players.length / 2

  for (let i = 0; i < BALANCE_ITERATIONS; i++) {
    const shuffled = shuffle(players)
    const team1 = shuffled.slice(0, teamSize)
    const team2 = shuffled.slice(teamSize)

    const cost = teamCost(team1, team2)
    if (cost < bestCost) {
      bestCost = cost
      bestSplit = [team1, team2]
    }
  }

  return [bestSplit[0].map((p) => p.id), bestSplit[1].map((p) => p.id)]
}
