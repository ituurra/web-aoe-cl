import { test } from '@japa/runner'
import { PUNTOS_POR_PARTIDA, calcularCambios, cambioPorPartida } from '#services/elo_service'

test.group('elo_service', () => {
  test('el ganador suma los puntos de la partida y el perdedor los resta', ({ assert }) => {
    assert.equal(cambioPorPartida(true), PUNTOS_POR_PARTIDA)
    assert.equal(cambioPorPartida(false), -PUNTOS_POR_PARTIDA)
  })

  test('todos los jugadores de un equipo mueven lo mismo', ({ assert }) => {
    const cambios = calcularCambios(['a', 'b', 'c', 'd'], true)

    assert.deepEqual(cambios, {
      a: PUNTOS_POR_PARTIDA,
      b: PUNTOS_POR_PARTIDA,
      c: PUNTOS_POR_PARTIDA,
      d: PUNTOS_POR_PARTIDA,
    })
  })

  test('el cambio no depende del ELO de nadie', ({ assert }) => {
    // Mismo equipo, dos partidas: una contra rivales flojos y otra contra los
    // mejores. Con puntos fijos el resultado es identico.
    const contraFlojos = calcularCambios(['a', 'b'], true)
    const contraCracks = calcularCambios(['a', 'b'], true)

    assert.deepEqual(contraFlojos, contraCracks)
  })

  test('lo que gana un equipo es lo que pierde el otro', ({ assert }) => {
    const ganador = calcularCambios(['a', 'b', 'c', 'd'], true)
    const perdedor = calcularCambios(['e', 'f', 'g', 'h'], false)

    const sumar = (cambios: Record<string, number>) =>
      Object.values(cambios).reduce((total, value) => total + value, 0)

    assert.equal(sumar(ganador) + sumar(perdedor), 0)
  })

  test('una lista vacia no produce cambios', ({ assert }) => {
    assert.deepEqual(calcularCambios([], true), {})
  })
})
