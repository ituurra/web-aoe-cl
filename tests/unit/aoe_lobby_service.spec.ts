import { test } from '@japa/runner'
import { parseLobbies, regionName, toLobby } from '#services/aoe_lobby_service'

/** Sala tal como la manda la API del juego. */
function cruda(overrides: Record<string, unknown> = {}) {
  return {
    id: 501832400,
    // Como texto a propósito: el número no cabe en un number de JavaScript.
    steamlobbyid: '109775243240032357',
    description: 'tgchile',
    relayserver_region: 'chilecentral',
    maxplayers: 8,
    passwordprotected: 0,
    matchmembers: [{ profile_id: 1 }, { profile_id: 2 }],
    ...overrides,
  }
}

test.group('aoe_lobby_service | nombre del servidor', () => {
  test('traduce los conocidos', ({ assert }) => {
    assert.equal(regionName('chilecentral'), 'Chile')
    assert.equal(regionName('westeurope'), 'Europa Oeste')
  })

  test('un servidor nuevo se muestra tal cual', ({ assert }) => {
    assert.equal(regionName('marscentral'), 'marscentral')
  })
})

test.group('aoe_lobby_service | leer la respuesta de la API', () => {
  test('el id de sala de Steam no pierde dígitos', ({ assert }) => {
    // 1,1 · 10^17 no cabe en un number: con JSON.parse a secas el final del
    // número cambia y el enlace de Steam deja de servir.
    const body = '{"matches":[{"id":1,"steamlobbyid":109775243240032357}]}'

    const parsed = parseLobbies(body) as { matches: { steamlobbyid: string }[] }

    assert.equal(parsed.matches[0].steamlobbyid, '109775243240032357')
  })

  test('el resto de la respuesta se lee igual', ({ assert }) => {
    const parsed = parseLobbies('{"matches":[{"id":7,"description":"tgchile"}]}') as {
      matches: { id: number; description: string }[]
    }

    assert.equal(parsed.matches[0].id, 7)
    assert.equal(parsed.matches[0].description, 'tgchile')
  })
})

test.group('aoe_lobby_service | convertir una sala', () => {
  test('arma los dos enlaces para entrar', ({ assert }) => {
    const lobby = toLobby(cruda())!

    assert.equal(lobby.joinLink, 'aoe2de://0/501832400')
    assert.equal(lobby.steamJoinLink, 'steam://joinlobby/813780/109775243240032357')
  })

  test('cuenta los jugadores que ya están dentro', ({ assert }) => {
    const lobby = toLobby(cruda())!

    assert.equal(lobby.players, 2)
    assert.equal(lobby.maxPlayers, 8)
  })

  test('marca las que piden contraseña', ({ assert }) => {
    assert.isTrue(toLobby(cruda({ passwordprotected: 1 }))!.passwordProtected)
    assert.isFalse(toLobby(cruda())!.passwordProtected)
  })

  test('sin id utilizable no se devuelve la sala', ({ assert }) => {
    // El id termina dentro de un enlace: si no es un número, se descarta.
    assert.isNull(toLobby(cruda({ id: 'javascript:alert(1)' })))
    assert.isNull(toLobby(cruda({ id: 0 })))
    assert.isNull(toLobby(cruda({ id: -5 })))
    assert.isNull(toLobby(null))
  })

  test('sin id de Steam válido solo queda el enlace del juego', ({ assert }) => {
    assert.isNull(toLobby(cruda({ steamlobbyid: 0 }))!.steamJoinLink)
    assert.isNull(toLobby(cruda({ steamlobbyid: 'no-es-un-numero' }))!.steamJoinLink)
  })

  test('una sala sin nombre no queda en blanco', ({ assert }) => {
    assert.equal(toLobby(cruda({ description: undefined }))!.name, 'Sala sin nombre')
  })

  test('faltando datos no revienta', ({ assert }) => {
    const lobby = toLobby({ id: 7 })!

    assert.equal(lobby.players, 0)
    assert.equal(lobby.maxPlayers, 0)
    assert.equal(lobby.region, '')
  })
})
