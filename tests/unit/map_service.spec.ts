import { test } from '@japa/runner'
import { isValidCivScore, isValidName, looseName } from '#services/map_service'

test.group('map_service | nombre canonico', () => {
  test('quita mayusculas y espacios', ({ assert }) => {
    assert.equal(looseName('African Clearing'), 'africanclearing')
    assert.equal(looseName('  Team   Islands  '), 'teamislands')
    assert.equal(looseName('Arabia'), 'arabia')
  })

  test('dos formas de escribir el mismo mapa dan el mismo nombre', ({ assert }) => {
    assert.equal(looseName('BLACK forest'), looseName('Black Forest'))
  })
})

test.group('map_service | nombres validos', () => {
  test('acepta nombres normales de mapa y de civilizacion', ({ assert }) => {
    for (const name of ['Arabia', 'Team Islands', 'Two Rivers', 'Dry Socotra', 'Britons']) {
      assert.isTrue(isValidName(name), `${name} deberia ser valido`)
    }
  })

  test('acepta acentos, guiones y apostrofes', ({ assert }) => {
    assert.isTrue(isValidName('Águila'))
    assert.isTrue(isValidName('semi-open'))
    assert.isTrue(isValidName("Nomad's"))
  })

  test('rechaza el punto, porque en Mongo separa niveles', ({ assert }) => {
    // civ_rating.<nombre> es la ruta que se escribe: un punto dentro del
    // nombre guardaria el puntaje en otro sitio.
    assert.isFalse(isValidName('Ara.bia'))
  })

  test('rechaza operadores de Mongo y caracteres raros', ({ assert }) => {
    assert.isFalse(isValidName('$where'))
    assert.isFalse(isValidName('mapa{}'))
    assert.isFalse(isValidName('<script>'))
  })

  test('rechaza vacios, muy cortos y muy largos', ({ assert }) => {
    assert.isFalse(isValidName(''))
    assert.isFalse(isValidName('   '))
    assert.isFalse(isValidName('A'))
    assert.isFalse(isValidName('a'.repeat(41)))
    assert.isTrue(isValidName('a'.repeat(40)))
  })

  test('respeta el largo maximo que se le pida', ({ assert }) => {
    assert.isTrue(isValidName('a'.repeat(30), 30))
    assert.isFalse(isValidName('a'.repeat(31), 30))
  })

  test('rechaza lo que no sea texto', ({ assert }) => {
    assert.isFalse(isValidName(null))
    assert.isFalse(isValidName(42))
    assert.isFalse(isValidName(undefined))
  })
})

test.group('map_service | puntaje de civilizacion', () => {
  test('acepta enteros dentro del rango', ({ assert }) => {
    assert.isTrue(isValidCivScore(0))
    assert.isTrue(isValidCivScore(90))
    assert.isTrue(isValidCivScore(100))
  })

  test('acepta el numero escrito como texto', ({ assert }) => {
    assert.isTrue(isValidCivScore('85'))
  })

  test('rechaza fuera de rango y decimales', ({ assert }) => {
    assert.isFalse(isValidCivScore(-1))
    assert.isFalse(isValidCivScore(101))
    assert.isFalse(isValidCivScore(90.5))
  })

  test('rechaza vacios que Number() convertiria en cero', ({ assert }) => {
    assert.isFalse(isValidCivScore(null))
    assert.isFalse(isValidCivScore(''))
    assert.isFalse(isValidCivScore('   '))
    assert.isFalse(isValidCivScore(undefined))
    assert.isFalse(isValidCivScore(true))
  })
})
