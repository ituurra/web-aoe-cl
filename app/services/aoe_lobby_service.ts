/*
|--------------------------------------------------------------------------
| Salas abiertas de AoE2
|--------------------------------------------------------------------------
|
| Lista las partidas que hay creadas ahora mismo en el juego, para no tener que
| buscar la sala de la liga a mano dentro de AoE2. Los datos salen de la misma
| API publica de Relic que usa el navegador de salas del juego.
|
| El enlace para entrar es un protocolo que atiende el propio juego instalado:
| al pulsarlo, Windows abre AoE2 y lo mete en la sala. La web no "entra" a
| ningun sitio, solo arma el enlace.
*/

import { setTimeout as delay } from 'node:timers/promises'

const LOBBIES_API =
  'https://aoe-api.worldsedgelink.com/community/advertisement/findAdvertisements?title=age2'

/** Id de AoE2 DE en Steam, para el enlace alternativo. */
const STEAM_APP_ID = 813780

const TIMEOUT_MS = 15_000

/**
 * Cuanto se reutiliza la ultima respuesta.
 *
 * La lista la piden todos los que tengan la partida abierta y a la vez, asi que
 * sin esto ocho pestañas golpearian la API ajena ocho veces cada pocos
 * segundos. Diez segundos es suficiente: una sala no aparece y desaparece mas
 * rapido que eso.
 */
const CACHE_MS = 10_000

/** Nombre legible de cada servidor. Los que no esten salen tal cual. */
const REGION_NAMES: Record<string, string> = {
  chilecentral: 'Chile',
  brazilsouth: 'Brasil',
  eastus: 'EE.UU. Este',
  westus: 'EE.UU. Oeste',
  southcentralus: 'EE.UU. Centro',
  westeurope: 'Europa Oeste',
  northeurope: 'Europa Norte',
  ukwest: 'Reino Unido',
  centralindia: 'India',
  koreacentral: 'Corea',
  japaneast: 'Japón',
  australiasoutheast: 'Australia',
  southeastasia: 'Sudeste Asiático',
  southafricanorth: 'Sudáfrica',
}

export interface Lobby {
  id: number
  /** Nombre que le puso quien la creo. */
  name: string
  /** Region del servidor, en crudo (para filtrar). */
  region: string
  /** La misma region, en castellano. */
  regionName: string
  players: number
  maxPlayers: number
  passwordProtected: boolean
  /** Abre el juego y entra a la sala. */
  joinLink: string
  /** Alternativa por Steam, por si el protocolo del juego no esta registrado. */
  steamJoinLink: string | null
}

export function regionName(region: string): string {
  return REGION_NAMES[region] ?? region
}

/**
 * Lee la respuesta de la API conservando el id de sala de Steam.
 *
 * Ese id ronda los 1,1 · 10^17 y no cabe en un numero de JavaScript, que llega
 * hasta 9 · 10^15: con JSON.parse a secas el ultimo par de digitos cambia y el
 * enlace de Steam lleva a ninguna parte. El reviver se queda con el texto
 * original del numero, tal como venia.
 */
export function parseLobbies(body: string): { matches?: unknown[] } {
  const keepSource = (key: string, value: unknown, context?: { source?: string }) =>
    key === 'steamlobbyid' && context?.source ? context.source : value

  // El tercer argumento del reviver existe desde Node 22, pero los tipos de
  // TypeScript todavia declaran solo dos: de ahi el cast.
  return JSON.parse(body, keepSource as (key: string, value: unknown) => unknown)
}

/**
 * Convierte una sala de la API al formato que usa la pagina.
 *
 * Devuelve null si viene sin id utilizable: el id va dentro de un enlace, asi
 * que tiene que ser un numero y no lo que sea que mande la API.
 */
export function toLobby(raw: any): Lobby | null {
  const id = Number(raw?.id)
  if (!Number.isInteger(id) || id <= 0) return null

  const steamLobbyId = String(raw?.steamlobbyid ?? '')
  const steamOk = /^\d+$/.test(steamLobbyId) && steamLobbyId !== '0'
  const region = String(raw?.relayserver_region ?? '')

  return {
    id,
    name: String(raw?.description ?? 'Sala sin nombre'),
    region,
    regionName: regionName(region),
    players: Array.isArray(raw?.matchmembers) ? raw.matchmembers.length : 0,
    maxPlayers: Number(raw?.maxplayers) || 0,
    passwordProtected: Boolean(raw?.passwordprotected),
    joinLink: `aoe2de://0/${id}`,
    steamJoinLink: steamOk ? `steam://joinlobby/${STEAM_APP_ID}/${steamLobbyId}` : null,
  }
}

class AoeLobbyService {
  private cache: { at: number; lobbies: Lobby[] } | null = null
  /** Peticion en vuelo, para que diez visitas seguidas no lancen diez llamadas. */
  private inFlight: Promise<Lobby[]> | null = null

  /** Salas abiertas ahora mismo, ordenadas por las mas llenas primero. */
  async list(): Promise<Lobby[]> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) {
      return this.cache.lobbies
    }

    if (this.inFlight) return this.inFlight

    this.inFlight = this.fetchLobbies()
      .then((lobbies) => {
        this.cache = { at: Date.now(), lobbies }
        return lobbies
      })
      .finally(() => {
        this.inFlight = null
      })

    return this.inFlight
  }

  private async fetchLobbies(): Promise<Lobby[]> {
    const response = await fetch(LOBBIES_API, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'application/json' },
    })

    if (!response.ok) {
      throw new Error(`La API de salas respondió ${response.status}.`)
    }

    const data = parseLobbies(await response.text())

    return (data.matches ?? [])
      .map((raw) => toLobby(raw))
      .filter((lobby: Lobby | null): lobby is Lobby => lobby !== null)
      .sort((a: Lobby, b: Lobby) => b.players - a.players)
  }

  /** Sirve la ultima lista conocida si la API falla, para no dejar la página vacía. */
  async listSafe(): Promise<{ lobbies: Lobby[]; stale: boolean; error: string | null }> {
    try {
      return { lobbies: await this.list(), stale: false, error: null }
    } catch (error) {
      await delay(0)

      return {
        lobbies: this.cache?.lobbies ?? [],
        stale: Boolean(this.cache),
        error: (error as Error).message,
      }
    }
  }
}

export default new AoeLobbyService()
