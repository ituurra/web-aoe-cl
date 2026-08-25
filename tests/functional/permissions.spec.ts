/*
 * Quien puede hacer que.
 *
 * Estas comprobaciones no caben en un test unitario: lo que se prueba es la
 * cadena entera —sesion, middleware y ruta—, que es justo donde un descuido
 * deja una accion de administrador al alcance de cualquiera.
 *
 * Necesitan MongoDB levantado. Si no lo hay, los tests se saltan en vez de
 * fallar, para que `npm test` siga sirviendo sin base.
 */

import { test } from '@japa/runner'
import mongoose from 'mongoose'
import env from '#start/env'

/** Se intenta conectar una vez; si no hay Mongo, los tests se saltan. */
async function connect(): Promise<boolean> {
  if (mongoose.connection.readyState === 1) return true

  try {
    await mongoose.connect(env.get('MONGO_URI'), { serverSelectionTimeoutMS: 1500 })
    return true
  } catch {
    return false
  }
}

const mongoUp = await connect()

test.group('permisos | subir la repeticion de una partida', (group) => {
  group.tap((t) => t.skip(!mongoUp, 'Necesita MongoDB levantado'))

  group.each.setup(async () => {
    const { Player } = await import('#models/player')
    const { Match } = await import('#models/match')

    await Player.deleteMany({ userId: { $in: ['perm-admin', 'perm-normal'] } })
    await Match.deleteMany({ game_number: -9001 })

    await Player.create([
      { userId: 'perm-admin', displayName: 'Admin', isAdmin: true, isTestUser: true },
      { userId: 'perm-normal', displayName: 'Normal', isAdmin: false, isTestUser: true },
    ])

    await Match.create({
      game_number: -9001,
      map: 'Arabia',
      team1: [{ id: 'perm-normal', name: 'Normal', color: 1 }],
      team2: [{ id: 'perm-admin', name: 'Admin', color: 2 }],
      status: 'completed',
      winner: 1,
    })

    return async () => {
      await Player.deleteMany({ userId: { $in: ['perm-admin', 'perm-normal'] } })
      await Match.deleteMany({ game_number: -9001 })
    }
  })

  test('un jugador de la partida no puede subirla', async ({ client, assert }) => {
    const response = await client
      .post('/matches/-9001/replay')
      .withSession({ userId: 'perm-normal' })
      .withCsrfToken()

    assert.equal(response.status(), 403)
  })

  test('sin haber entrado tampoco', async ({ client, assert }) => {
    // Sin seguir la redirección: si se sigue, se acaba en la portada con un
    // 200 que parece un permiso concedido y no lo es.
    const response = await client.post('/matches/-9001/replay').withCsrfToken().redirects(0)

    assert.oneOf(response.status(), [302, 401, 403])
  })

  test('un administrador pasa el guardia y llega a la validación del archivo', async ({
    client,
    assert,
  }) => {
    const response = await client
      .post('/matches/-9001/replay')
      .withSession({ userId: 'perm-admin' })
      .withCsrfToken()

    // No manda archivo, así que no puede acabar en 403: el guardia lo dejó
    // pasar y la ruta se queja de que no llegó nada.
    assert.notEqual(response.status(), 403)
  })

  test('quitar la repetición también es cosa de administradores', async ({ client, assert }) => {
    const response = await client
      .post('/matches/-9001/replay/delete')
      .withSession({ userId: 'perm-normal' })
      .withCsrfToken()

    assert.equal(response.status(), 403)
  })

  test('buscarla en las APIs del juego, igual', async ({ client, assert }) => {
    const response = await client
      .post('/matches/-9001/replay/fetch')
      .withSession({ userId: 'perm-normal' })
      .withCsrfToken()

    assert.equal(response.status(), 403)
  })

  test('el panel de administración no se abre para un jugador normal', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/admin/players').withSession({ userId: 'perm-normal' })

    assert.equal(response.status(), 403)
  })
})
