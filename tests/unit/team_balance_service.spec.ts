import { test } from '@japa/runner'
import { VALID_COUNTS, makeTeams } from '#services/team_balance_service'
import { seededRandom } from '#tests/helpers/random'

const player = (id: string, elo: number) => ({ id, elo })

function sumOf(ids: string[], elos: Record<string, number>) {
  return ids.reduce((total, id) => total + elos[id], 0)
}

test.group('team_balance_service', () => {
  test('rechaza cantidades con las que no se puede jugar', ({ assert }) => {
    for (const count of [0, 1, 2, 3, 5, 7, 9]) {
      const players = Array.from({ length: count }, (_, i) => player(`p${i}`, 1600))
      assert.throws(() => makeTeams(players), 'Cantidad invalida de jugadores')
    }
  })

  test('acepta 4, 6 y 8 jugadores', ({ assert }) => {
    assert.deepEqual(VALID_COUNTS, [4, 6, 8])

    for (const count of VALID_COUNTS) {
      const players = Array.from({ length: count }, (_, i) => player(`p${i}`, 1600))
      const [team1, team2] = makeTeams(players, seededRandom(1))

      assert.lengthOf(team1, count / 2)
      assert.lengthOf(team2, count / 2)
    }
  })

  test('reparte a todos los jugadores una sola vez', ({ assert }) => {
    const players = [
      player('a', 1800),
      player('b', 1700),
      player('c', 1500),
      player('d', 1400),
      player('e', 1900),
      player('f', 1200),
    ]

    const [team1, team2] = makeTeams(players, seededRandom(7))
    const repartidos = [...team1, ...team2].sort()

    assert.deepEqual(repartidos, players.map((p) => p.id).sort())
  })

  test('encuentra el reparto que deja los dos equipos igualados', ({ assert }) => {
    const elos: Record<string, number> = { a: 2000, b: 1000, c: 1500, d: 1500 }
    const players = Object.entries(elos).map(([id, elo]) => player(id, elo))

    const [team1, team2] = makeTeams(players, seededRandom(3))

    // 2000 + 1000 = 1500 + 1500: existe un reparto perfecto y debe encontrarlo.
    assert.equal(sumOf(team1, elos), sumOf(team2, elos))
  })

  test('no deja a los dos mas fuertes en el mismo equipo', ({ assert }) => {
    // Por suma sola, "a+d contra b+c" y "a+b contra c+d" empatan en 3000 vs
    // 3000... pero juntar a los dos cracks es peor partida. El termino de
    // techo del costo lo evita.
    const elos: Record<string, number> = { a: 2000, b: 1900, c: 1100, d: 1000 }
    const players = Object.entries(elos).map(([id, elo]) => player(id, elo))

    const [team1] = makeTeams(players, seededRandom(11))

    assert.isFalse(team1.includes('a') && team1.includes('b'))
  })

  test('con jugadores identicos cualquier reparto es valido', ({ assert }) => {
    const elos: Record<string, number> = { a: 1600, b: 1600, c: 1600, d: 1600 }
    const players = Object.entries(elos).map(([id, elo]) => player(id, elo))

    const [team1, team2] = makeTeams(players, seededRandom(5))

    assert.equal(sumOf(team1, elos), sumOf(team2, elos))
  })
})
