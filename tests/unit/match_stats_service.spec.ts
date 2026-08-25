import { test } from '@japa/runner'
import {
  EVEN_ELO_GAP,
  balanceOutcome,
  minutesBetween,
  replayWinner,
  tally,
  winRate,
} from '#services/match_stats_service'

/** Jugador con solo lo que mira replayWinner. */
function fromReplay(winner: boolean | null) {
  return { replay: winner === null ? null : { winner } }
}

test.group('match_stats_service | porcentaje', () => {
  test('sin partidas es cero', ({ assert }) => {
    assert.equal(winRate(0, 0), 0)
  })

  test('redondea a un decimal', ({ assert }) => {
    assert.equal(winRate(1, 3), 33.3)
    assert.equal(winRate(2, 3), 66.7)
    assert.equal(winRate(3, 4), 75)
  })

  test('el resumen completa derrotas y porcentaje', ({ assert }) => {
    assert.deepEqual(tally(10, 6), { games: 10, wins: 6, losses: 4, winRate: 60 })
    assert.deepEqual(tally(0, 0), { games: 0, wins: 0, losses: 0, winRate: 0 })
  })
})

test.group('match_stats_service | duracion', () => {
  test('cuenta los minutos entre inicio y reporte', ({ assert }) => {
    const start = new Date('2026-08-23T20:00:00Z')
    const end = new Date('2026-08-23T20:43:00Z')

    assert.equal(minutesBetween(start, end), 43)
  })

  test('sin fin no hay duracion', ({ assert }) => {
    assert.isNull(minutesBetween(new Date(), null))
    assert.isNull(minutesBetween(null, new Date()))
  })

  test('un fin anterior al inicio no da minutos negativos', ({ assert }) => {
    const start = new Date('2026-08-23T20:00:00Z')
    const end = new Date('2026-08-23T19:00:00Z')

    assert.isNull(minutesBetween(start, end))
  })
})

test.group('match_stats_service | que tan esperable fue el resultado', () => {
  test('gana el que llegaba con mas ELO', ({ assert }) => {
    assert.equal(balanceOutcome(6500, 6000, 1), 'expected')
    assert.equal(balanceOutcome(6000, 6500, 2), 'expected')
  })

  test('gana el que llegaba con menos ELO', ({ assert }) => {
    assert.equal(balanceOutcome(6000, 6500, 1), 'upset')
    assert.equal(balanceOutcome(6500, 6000, 2), 'upset')
  })

  test('una diferencia chica no tiene favorito', ({ assert }) => {
    assert.equal(balanceOutcome(6000, 6000 + EVEN_ELO_GAP - 1, 1), 'even')
    assert.equal(balanceOutcome(6000, 6000 - EVEN_ELO_GAP + 1, 2), 'even')
  })

  test('en el limite exacto ya hay favorito', ({ assert }) => {
    assert.equal(balanceOutcome(6000 + EVEN_ELO_GAP, 6000, 1), 'expected')
  })

  test('sin ganador o sin ELO no se opina', ({ assert }) => {
    assert.isNull(balanceOutcome(6500, 6000, 0))
    assert.isNull(balanceOutcome(6500, 6000, null))
    assert.isNull(balanceOutcome(null, 6000, 1))
  })
})

test.group('match_stats_service | ganador segun la repeticion', () => {
  test('un equipo entero gana y el otro entero pierde', ({ assert }) => {
    const winners = [fromReplay(true), fromReplay(true)]
    const losers = [fromReplay(false), fromReplay(false)]

    assert.equal(replayWinner(winners, losers), 1)
    assert.equal(replayWinner(losers, winners), 2)
  })

  test('basta con los jugadores que se pudieron cruzar por color', ({ assert }) => {
    const partial = [fromReplay(true), fromReplay(null)]
    const other = [fromReplay(null), fromReplay(false)]

    assert.equal(replayWinner(partial, other), 1)
  })

  test('si nadie calzo por color no se opina', ({ assert }) => {
    assert.isNull(replayWinner([fromReplay(null)], [fromReplay(null)]))
    assert.isNull(replayWinner([fromReplay(true)], [fromReplay(null)]))
  })

  test('un resultado mezclado no decide nada', ({ assert }) => {
    const mixed = [fromReplay(true), fromReplay(false)]
    const losers = [fromReplay(false), fromReplay(false)]

    assert.isNull(replayWinner(mixed, losers))
  })

  test('si ambos equipos figuran como ganadores tampoco', ({ assert }) => {
    const winners = [fromReplay(true)]

    assert.isNull(replayWinner(winners, [fromReplay(true)]))
  })
})
