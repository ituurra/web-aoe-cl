import { test } from '@japa/runner'
import { AOE_COLORS, colorForSlot, colorInfo, colorsForTeam } from '#services/lobby_service'

test.group('lobby_service | colores', () => {
  test('el equipo 1 usa los impares y el 2 los pares', ({ assert }) => {
    assert.deepEqual(colorsForTeam(1, 4), [1, 3, 5, 7])
    assert.deepEqual(colorsForTeam(2, 4), [2, 4, 6, 8])
  })

  test('en 2v2 y 3v3 tambien empieza por el primer color de cada equipo', ({ assert }) => {
    assert.deepEqual(colorsForTeam(1, 2), [1, 3])
    assert.deepEqual(colorsForTeam(2, 2), [2, 4])
    assert.deepEqual(colorsForTeam(1, 3), [1, 3, 5])
    assert.deepEqual(colorsForTeam(2, 3), [2, 4, 6])
  })

  test('ningun color se repite entre los dos equipos', ({ assert }) => {
    const todos = [...colorsForTeam(1, 4), ...colorsForTeam(2, 4)]

    assert.lengthOf(new Set(todos), 8)
    assert.deepEqual(
      [...todos].sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 7, 8]
    )
  })

  test('el primer jugador de cada equipo se lleva el color del equipo', ({ assert }) => {
    assert.equal(colorForSlot(1, 0), 1)
    assert.equal(colorForSlot(2, 0), 2)
  })

  test('cada color tiene nombre y valor de pantalla', ({ assert }) => {
    assert.lengthOf(AOE_COLORS, 8)

    for (const color of AOE_COLORS) {
      assert.match(color.hex, /^#[0-9a-f]{6}$/i)
      assert.isNotEmpty(color.name)
    }
  })

  test('colorInfo traduce el numero de color', ({ assert }) => {
    assert.equal(colorInfo(1)?.name, 'Azul')
    assert.equal(colorInfo(2)?.name, 'Rojo')

    // Las partidas heredadas del bot no traen color.
    assert.isNull(colorInfo(null))
    assert.isNull(colorInfo(99))
  })
})
