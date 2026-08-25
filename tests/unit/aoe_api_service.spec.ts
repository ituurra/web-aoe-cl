import { test } from '@japa/runner'
import { overlap, pickMatch } from '#services/aoe_api_service'
import type { AoeMatch } from '#services/aoe_api_service'

const LANZADA = new Date('2026-08-21T04:00:00Z')

function partida(overrides: Partial<AoeMatch> = {}): AoeMatch {
  return {
    gameId: 1,
    description: 'tgchile',
    startedAt: new Date('2026-08-21T04:20:00Z'),
    profileIds: [1, 2, 3, 4, 5, 6],
    ...overrides,
  }
}

test.group('aoe_api_service | jugadores en comun', () => {
  test('cuenta solo los que están en las dos listas', ({ assert }) => {
    assert.equal(overlap([1, 2, 3], [2, 3, 9]), 2)
    assert.equal(overlap([1, 2, 3], [7, 8]), 0)
    assert.equal(overlap([], [1]), 0)
  })
})

test.group('aoe_api_service | elegir la partida del juego', () => {
  test('encuentra la que jugaron los mismos justo después de lanzarla', ({ assert }) => {
    const elegida = pickMatch([partida()], [1, 2, 3, 4, 5, 6], LANZADA, 4)

    assert.equal(elegida?.gameId, 1)
  })

  test('descarta la que empezó demasiado tarde', ({ assert }) => {
    // Cinco horas después ya no es la misma tanda de partidas.
    const tarde = partida({ startedAt: new Date('2026-08-21T09:00:00Z') })

    assert.isNull(pickMatch([tarde], [1, 2, 3, 4, 5, 6], LANZADA, 4))
  })

  test('descarta la que empezó antes de que la liga la lanzara', ({ assert }) => {
    const antes = partida({ startedAt: new Date('2026-08-21T02:00:00Z') })

    assert.isNull(pickMatch([antes], [1, 2, 3, 4, 5, 6], LANZADA, 4))
  })

  test('con partidas encadenadas elige la de después, aunque la anterior quede más cerca', ({
    assert,
  }) => {
    // El mismo grupo juega una detrás de otra: la anterior acaba a pocos
    // minutos del lanzamiento de la siguiente y no debe ganar por cercanía.
    const anterior = partida({ gameId: 30, startedAt: new Date('2026-08-21T03:55:00Z') })
    const laBuena = partida({ gameId: 31, startedAt: new Date('2026-08-21T04:20:00Z') })

    const elegida = pickMatch([anterior, laBuena], [1, 2, 3, 4, 5, 6], LANZADA, 4)

    assert.equal(elegida?.gameId, 31)
  })

  test('entre dos posteriores gana la primera', ({ assert }) => {
    const siguiente = partida({ gameId: 40, startedAt: new Date('2026-08-21T05:30:00Z') })
    const laBuena = partida({ gameId: 41, startedAt: new Date('2026-08-21T04:15:00Z') })

    const elegida = pickMatch([siguiente, laBuena], [1, 2, 3, 4, 5, 6], LANZADA, 4)

    assert.equal(elegida?.gameId, 41)
  })

  test('no devuelve nada si coinciden pocos jugadores', ({ assert }) => {
    // Dos amigos de la liga jugando otra partida entre ellos.
    const otra = partida({ profileIds: [1, 2, 90, 91] })

    assert.isNull(pickMatch([otra], [1, 2, 3, 4, 5, 6], LANZADA, 4))
  })

  test('entre varias candidatas gana la que tiene más jugadores en común', ({ assert }) => {
    const parcial = partida({ gameId: 10, profileIds: [1, 2, 3, 4, 80, 81] })
    const completa = partida({
      gameId: 11,
      profileIds: [1, 2, 3, 4, 5, 6],
      startedAt: new Date('2026-08-21T04:50:00Z'),
    })

    const elegida = pickMatch([parcial, completa], [1, 2, 3, 4, 5, 6], LANZADA, 4)

    assert.equal(elegida?.gameId, 11)
  })

  test('solo mira hacia atrás si no hay ninguna posterior', ({ assert }) => {
    // Un reloj desajustado puede dejar la partida unos minutos "antes".
    const antesPorPoco = partida({ gameId: 22, startedAt: new Date('2026-08-21T03:56:00Z') })

    const elegida = pickMatch([antesPorPoco], [1, 2, 3, 4, 5, 6], LANZADA, 4)

    assert.equal(elegida?.gameId, 22)
  })

  test('sin partidas no hay nada que elegir', ({ assert }) => {
    assert.isNull(pickMatch([], [1, 2, 3], LANZADA, 3))
  })
})
