import { readFile } from 'node:fs/promises'
import { test } from '@japa/runner'
import { assignCivs, averageScore, pickAlternative } from '#services/civ_assignment_service'
import { seededRandom } from '#tests/helpers/random'

/** Mapa de mentira con puntajes conocidos, para poder razonar sobre el reparto. */
const CIV_DATA: Record<string, number> = {
  Britons: 99,
  Mayans: 98,
  Franks: 97,
  Persians: 96,
  Khmer: 95,
  Chinese: 94,
  Mongols: 93,
  Italians: 92,
  Berbers: 91,
  Vikings: 90,
  Aztecs: 89,
  Turks: 88,
  Bulgarians: 87,
  Teutons: 86,
  Cumans: 85,
  Celts: 84,
  Goths: 83,
  Koreans: 82,
  Malay: 81,
  Portuguese: 80,
}

const TEAM1 = ['a', 'b', 'c', 'd']
const TEAM2 = ['e', 'f', 'g', 'h']

const sameElo = (elo: number) =>
  Object.fromEntries([...TEAM1, ...TEAM2].map((id) => [id, elo])) as Record<string, number>

test.group('civ_assignment_service | promedios', () => {
  test('el promedio de una lista vacia es cero', ({ assert }) => {
    assert.equal(averageScore(CIV_DATA, []), 0)
  })

  test('una civ que el mapa no califica vale 90', ({ assert }) => {
    assert.equal(averageScore(CIV_DATA, ['Inventados']), 90)
  })

  test('promedia los puntajes del mapa', ({ assert }) => {
    assert.equal(averageScore(CIV_DATA, ['Britons', 'Portuguese']), 89.5)
  })
})

test.group('civ_assignment_service | alternativa', () => {
  test('elige la civ libre mas parecida a la principal', ({ assert }) => {
    const alt = pickAlternative(CIV_DATA, 'Franks', new Set(['Franks']), Object.keys(CIV_DATA))

    // Franks 97: las mas cercanas son Mayans 98 y Persians 96, ambas a 1.
    assert.isNotNull(alt)
    assert.include(['Mayans', 'Persians'], alt as string)
  })

  test('no repite una civ ya repartida', ({ assert }) => {
    const used = new Set(['Franks', 'Mayans', 'Persians'])
    const alt = pickAlternative(CIV_DATA, 'Franks', used, Object.keys(CIV_DATA))

    assert.isNotNull(alt)
    assert.notInclude([...used], alt as string)
  })

  test('devuelve null si no queda ninguna de fuerza parecida', ({ assert }) => {
    // Solo quedan libres las dos peores: estan a mas de 2 puntos de Britons.
    const used = new Set(Object.keys(CIV_DATA).filter((c) => !['Malay', 'Portuguese'].includes(c)))
    const alt = pickAlternative(CIV_DATA, 'Britons', used, Object.keys(CIV_DATA))

    assert.isNull(alt)
  })
})

test.group('civ_assignment_service | reparto', () => {
  test('todos los jugadores reciben civ principal y alternativa', ({ assert }) => {
    const [civs1, civs2] = assignCivs(TEAM1, TEAM2, CIV_DATA, sameElo(1600), seededRandom(1))

    for (const id of TEAM1) assert.isDefined(civs1[id], `falta la civ de ${id}`)
    for (const id of TEAM2) assert.isDefined(civs2[id], `falta la civ de ${id}`)

    for (const civ of [...Object.values(civs1), ...Object.values(civs2)]) {
      assert.isString(civ.main)
      assert.isString(civ.alt)
      assert.equal(civ.mainScore, CIV_DATA[civ.main])
    }
  })

  test('ninguna civilizacion principal se repite', ({ assert }) => {
    const [civs1, civs2] = assignCivs(TEAM1, TEAM2, CIV_DATA, sameElo(1600), seededRandom(2))

    const mains = [...Object.values(civs1), ...Object.values(civs2)].map((c) => c.main)
    assert.lengthOf(new Set(mains), mains.length)
  })

  test('la alternativa no pisa la civ de otro jugador', ({ assert }) => {
    const [civs1, civs2] = assignCivs(TEAM1, TEAM2, CIV_DATA, sameElo(1600), seededRandom(3))

    const todas = [...Object.values(civs1), ...Object.values(civs2)]
    const mains = new Set(todas.map((c) => c.main))

    for (const civ of todas) {
      // La alternativa repite la principal solo cuando no quedaba ninguna
      // parecida libre; nunca es la civ principal de otro.
      if (civ.alt !== civ.main) assert.isFalse(mains.has(civ.alt))
    }
  })

  test('con equipos parejos ambos reciben civs equivalentes', ({ assert }) => {
    const [civs1, civs2] = assignCivs(TEAM1, TEAM2, CIV_DATA, sameElo(1600), seededRandom(4))

    const avg1 = averageScore(
      CIV_DATA,
      Object.values(civs1).map((c) => c.main)
    )
    const avg2 = averageScore(
      CIV_DATA,
      Object.values(civs2).map((c) => c.main)
    )

    assert.isBelow(Math.abs(avg1 - avg2), 2)
  })

  test('al equipo con menos ELO le tocan las mejores civs', ({ assert }) => {
    const elos = {
      a: 2000,
      b: 2000,
      c: 2000,
      d: 2000, // 8000
      e: 1300,
      f: 1300,
      g: 1300,
      h: 1300, // 5200
    }

    const [fuertes, debiles] = assignCivs(TEAM1, TEAM2, CIV_DATA, elos, seededRandom(5))

    const avgFuertes = averageScore(
      CIV_DATA,
      Object.values(fuertes).map((c) => c.main)
    )
    const avgDebiles = averageScore(
      CIV_DATA,
      Object.values(debiles).map((c) => c.main)
    )

    assert.isAbove(avgDebiles, avgFuertes)
  })

  test('funciona con los datos reales de los mapas', async ({ assert }) => {
    const raw = await readFile(new URL('../../database/data/maps.json', import.meta.url), 'utf8')
    const maps = JSON.parse(raw) as Array<{ name: string; civ_rating: Record<string, number> }>

    assert.isNotEmpty(maps)

    for (const map of maps) {
      assert.isNotEmpty(map.civ_rating, `el mapa ${map.name} no tiene civ_rating`)

      const [civs1, civs2] = assignCivs(
        TEAM1,
        TEAM2,
        map.civ_rating,
        sameElo(1600),
        seededRandom(9)
      )
      const mains = [...Object.values(civs1), ...Object.values(civs2)].map((c) => c.main)

      assert.lengthOf(mains, 8)
      assert.lengthOf(new Set(mains), 8)
    }
  })
})
