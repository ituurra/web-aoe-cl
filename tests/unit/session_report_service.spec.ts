import { test } from '@japa/runner'
import { buildReport, formatDay, gameDay } from '#services/session_report_service'
import type { MatchData } from '#services/match_service'

/** Partida terminada, con lo mínimo que mira el informe. */
function partida(overrides: Partial<MatchData> = {}): MatchData {
  return {
    game_number: 1,
    map: 'Arabia',
    team1: [{ id: 'a', name: 'Ana', color: 1 }],
    team2: [{ id: 'b', name: 'Bruno', color: 2 }],
    status: 'completed',
    winner: 1,
    elo_changes: {
      a: { old: 1600, new: 1615, change: 15 },
      b: { old: 1700, new: 1685, change: -15 },
    },
    room_config: null,
    reportedBy: 'a',
    createdAt: new Date('2026-08-23T23:00:00Z'),
    finishedAt: new Date('2026-08-23T23:40:00Z'),
    ...overrides,
  } as MatchData
}

const NOMBRES = new Map([
  ['a', 'Ana'],
  ['b', 'Bruno'],
])

test.group('session_report_service | a qué jornada pertenece cada partida', () => {
  test('una partida de la tarde cuenta para ese mismo día', ({ assert }) => {
    // 21:00 en Chile (UTC-4 en agosto).
    assert.equal(gameDay(new Date('2026-08-23T01:00:00Z')), '2026-08-22')
  })

  test('pasada la medianoche sigue siendo la noche anterior', ({ assert }) => {
    // 01:30 del día 24 en Chile: es la jornada del 23.
    assert.equal(gameDay(new Date('2026-08-24T05:30:00Z')), '2026-08-23')
  })

  test('a partir del corte empieza la jornada siguiente', ({ assert }) => {
    // 06:00 en Chile ya es día nuevo; 05:59 todavía no.
    assert.equal(gameDay(new Date('2026-08-24T10:00:00Z')), '2026-08-24')
    assert.equal(gameDay(new Date('2026-08-24T09:59:00Z')), '2026-08-23')
  })

  test('el primer día del mes no se va al día cero', ({ assert }) => {
    // 02:00 del 1 de septiembre en Chile: jornada del 31 de agosto.
    assert.equal(gameDay(new Date('2026-09-01T06:00:00Z')), '2026-08-31')
  })

  test('la fecha se escribe en castellano', ({ assert }) => {
    assert.include(formatDay('2026-08-23'), 'agosto')
  })
})

test.group('session_report_service | informe de la jornada', () => {
  test('sin partidas el informe queda vacío pero válido', ({ assert }) => {
    const report = buildReport('2026-08-23', [], NOMBRES)

    assert.equal(report.totals.matches, 0)
    assert.isNull(report.surprise)
    assert.isNull(report.bestApm)
    assert.isEmpty(report.movements)
  })

  test('suma el ELO de quien jugó varias partidas', ({ assert }) => {
    const report = buildReport(
      '2026-08-23',
      [
        partida(),
        partida({
          game_number: 2,
          winner: 2,
          elo_changes: {
            a: { old: 1615, new: 1600, change: -15 },
            b: { old: 1685, new: 1700, change: 15 },
          },
        }),
      ],
      NOMBRES
    )

    const ana = report.movements.find((m) => m.userId === 'a')!

    assert.equal(ana.games, 2)
    assert.equal(ana.wins, 1)
    assert.equal(ana.losses, 1)
    assert.equal(ana.change, 0)
    // El ELO final es el de la última partida, no el de la primera.
    assert.equal(ana.elo, 1600)
  })

  test('las partidas canceladas no entran', ({ assert }) => {
    const report = buildReport('2026-08-23', [partida({ winner: 0 })], NOMBRES)

    assert.equal(report.totals.matches, 0)
  })

  test('marca como sorpresa que gane el que tenía menos ELO', ({ assert }) => {
    // Ana llegaba con 1600 y Bruno con 1700, y gana Ana.
    const report = buildReport('2026-08-23', [partida()], NOMBRES)

    assert.isTrue(report.matches[0].upset)
    assert.equal(report.surprise?.eloGap, 100)
  })

  test('si gana el favorito no hay sorpresa', ({ assert }) => {
    const report = buildReport(
      '2026-08-23',
      [
        partida({
          winner: 2,
          elo_changes: {
            a: { old: 1600, new: 1585, change: -15 },
            b: { old: 1700, new: 1715, change: 15 },
          },
        }),
      ],
      NOMBRES
    )

    assert.isFalse(report.matches[0].upset)
    assert.isNull(report.surprise)
  })

  test('la sorpresa es la victoria más improbable de la noche', ({ assert }) => {
    const pequeña = partida({
      game_number: 1,
      elo_changes: {
        a: { old: 1690, new: 1705, change: 15 },
        b: { old: 1700, new: 1685, change: -15 },
      },
    })
    const grande = partida({
      game_number: 2,
      elo_changes: {
        a: { old: 1400, new: 1415, change: 15 },
        b: { old: 1800, new: 1785, change: -15 },
      },
    })

    const report = buildReport('2026-08-23', [pequeña, grande], NOMBRES)

    assert.equal(report.surprise?.match.gameNumber, 2)
    assert.equal(report.surprise?.eloGap, 400)
  })

  test('el mejor eAPM sale de las repeticiones y usa el nombre de la liga', ({ assert }) => {
    const conReplay = partida({
      replay: {
        players: [
          { color: 1, name: 'AnaEnElJuego', eapm: 55 },
          { color: 2, name: 'BrunoEnElJuego', eapm: 80 },
        ],
      },
    } as unknown as Partial<MatchData>)

    const report = buildReport('2026-08-23', [conReplay], NOMBRES)

    assert.equal(report.bestApm?.eapm, 80)
    assert.equal(report.bestApm?.name, 'Bruno')
  })

  test('cuenta el mapa que más salió', ({ assert }) => {
    const report = buildReport(
      '2026-08-23',
      [
        partida({ map: 'Oasis' }),
        partida({ game_number: 2, map: 'Oasis' }),
        partida({ game_number: 3, map: 'Arena' }),
      ],
      NOMBRES
    )

    assert.deepEqual(report.topMap, { name: 'Oasis', times: 2 })
  })
})
