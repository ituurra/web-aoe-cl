import { test } from '@japa/runner'
import { addToStreak } from '#services/stats_service'

test.group('stats_service | racha', () => {
  test('encadena victorias', ({ assert }) => {
    assert.equal(addToStreak(0, true), 1)
    assert.equal(addToStreak(1, true), 2)
    assert.equal(addToStreak(5, true), 6)
  })

  test('encadena derrotas en negativo', ({ assert }) => {
    assert.equal(addToStreak(0, false), -1)
    assert.equal(addToStreak(-1, false), -2)
  })

  test('una derrota corta la racha de victorias', ({ assert }) => {
    assert.equal(addToStreak(4, false), -1)
  })

  test('una victoria corta la racha de derrotas', ({ assert }) => {
    assert.equal(addToStreak(-3, true), 1)
  })
})
