import { test } from '@japa/runner'
import { calculateChance, pickWeighted } from '#services/map_rotation_service'

test.group('map_rotation_service | probabilidad', () => {
  test('un mapa que nunca ha salido tiene un 20% extra', ({ assert }) => {
    assert.equal(calculateChance(10, 0), 12)
  })

  test('cada vez que sale, su probabilidad baja a la mitad', ({ assert }) => {
    assert.equal(calculateChance(10, 1), 5)
    assert.equal(calculateChance(10, 2), 2.5)
  })

  test('la penalizacion se detiene a las dos veces', ({ assert }) => {
    assert.equal(calculateChance(10, 3), 2.5)
    assert.equal(calculateChance(10, 50), 2.5)
  })
})

test.group('map_rotation_service | sorteo', () => {
  const maps = [
    { name: 'Arabia', chance: 30, chosen_times: 1 },
    { name: 'Arena', chance: 10, chosen_times: 1 },
    { name: 'Nomad', chance: 10, chosen_times: 1 },
  ]

  test('el sorteo respeta los pesos', ({ assert }) => {
    // Pesos: 15, 5, 5 (total 25). Los cortes caen en 0.6 y 0.8.
    assert.equal(pickWeighted(maps, () => 0).name, 'Arabia')
    assert.equal(pickWeighted(maps, () => 0.5).name, 'Arabia')
    assert.equal(pickWeighted(maps, () => 0.7).name, 'Arena')
    assert.equal(pickWeighted(maps, () => 0.9).name, 'Nomad')
  })

  test('un mapa sin datos pesa lo minimo y no rompe el sorteo', ({ assert }) => {
    const selected = pickWeighted([{ name: 'Sin datos' }], () => 0.99)
    assert.equal(selected.name, 'Sin datos')
  })

  test('con el azar en el limite superior siempre devuelve un mapa', ({ assert }) => {
    assert.isDefined(pickWeighted(maps, () => 0.999999).name)
  })
})
