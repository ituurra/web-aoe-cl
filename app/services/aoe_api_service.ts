/*
|--------------------------------------------------------------------------
| APIs publicas de Age of Empires II
|--------------------------------------------------------------------------
|
| Sirven para conseguir la repeticion de una partida sin que nadie la suba:
|
|   1. Relic (worldsedgelink) da el historial reciente de un jugador por su id
|      de perfil, incluidas las partidas de sala personalizada, que son las que
|      juega la liga. De ahi sale el "gameId".
|   2. La API de Age of Empires entrega el archivo de repeticion de ese gameId,
|      en un zip, sin pedir autenticacion.
|
| Las dos son publicas y no oficiales en el sentido de que nadie promete que
| sigan igual manana: si cambian, la subida manual del administrador sigue
| estando y esto solo deja de encontrar partidas.
|
| Dos limites medidos contra la API, que condicionan como se usa esto:
|
|   - La repeticion tarda en estar disponible. Recien terminada la partida el
|     servidor responde 404; un rato despues, 200. Por eso no basta con
|     intentarlo al reportar el resultado: hay que reintentar mas tarde
|     (`node ace fetch:replays`).
|   - Caducan. Las partidas de hace un par de meses siguen disponibles y las de
|     hace medio ano ya no, asi que no sirve para rescatar el historial viejo.
*/

import { setTimeout as delay } from 'node:timers/promises'

const RELIC_API = 'https://aoe-api.worldsedgelink.com/community/leaderboard/getRecentMatchHistory'
const REPLAY_API = 'https://api.ageofempires.com/api/GameStats/AgeII/GetMatchReplay/'

/** Corte de cada llamada, para no dejar colgado al que espera. */
const TIMEOUT_MS = 20_000

/**
 * Cuanto puede separarse la hora de la partida del juego de la hora en que la
 * liga la lanzo. La liga crea la partida al pulsar "14!" y despues hay que
 * armar la sala, asi que se da margen de sobra por delante; hacia atras solo el
 * suficiente para absorber un reloj desajustado.
 */
const MATCH_WINDOW_BEFORE_MS = 10 * 60_000
const MATCH_WINDOW_AFTER_MS = 3 * 60 * 60_000

export interface AoeMatch {
  gameId: number
  /** Nombre de la sala, o AUTOMATCH si fue partida clasificada del juego. */
  description: string
  startedAt: Date
  /** Ids de perfil de los que jugaron. */
  profileIds: number[]
}

export class AoeApiError extends Error {}

async function getJson(url: string): Promise<any> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { accept: 'application/json' },
  })

  if (!response.ok) {
    throw new AoeApiError(`La API del juego respondió ${response.status}.`)
  }

  return response.json()
}

/**
 * Cuantos de los jugadores buscados aparecen en una partida.
 *
 * No se exige que esten todos: basta con que la mayoria calce. Si alguien de la
 * liga no tiene guardado su id de perfil, su partida seguiria siendo la misma.
 */
export function overlap(matchProfiles: number[], wanted: number[]): number {
  const inMatch = new Set(matchProfiles)
  return wanted.filter((id) => inMatch.has(id)).length
}

/**
 * Elige la partida del juego que corresponde a una de la liga.
 *
 * Gana la que tenga mas jugadores en comun. A igualdad manda el orden natural
 * de los hechos: primero la liga lanza y despues se juega, asi que se prefiere
 * la primera que empezo DESPUES del lanzamiento, y solo si no hay ninguna se
 * mira hacia atras.
 *
 * No basta con "la mas cercana en el tiempo": cuando el mismo grupo encadena
 * varias partidas seguidas, la anterior queda a pocos minutos del lanzamiento
 * de la siguiente y se colaba la repeticion equivocada.
 *
 * Devuelve null si ninguna llega al minimo de jugadores en comun, porque colgar
 * una repeticion ajena a una partida es peor que no colgar ninguna.
 */
export function pickMatch(
  matches: AoeMatch[],
  wanted: number[],
  leagueStartedAt: Date,
  minimumOverlap: number
): AoeMatch | null {
  const from = leagueStartedAt.getTime() - MATCH_WINDOW_BEFORE_MS
  const to = leagueStartedAt.getTime() + MATCH_WINDOW_AFTER_MS

  const candidates = matches
    .filter((match) => {
      const at = match.startedAt.getTime()
      return at >= from && at <= to
    })
    .map((match) => ({ match, score: overlap(match.profileIds, wanted) }))
    .filter(({ score }) => score >= minimumOverlap)

  if (!candidates.length) return null

  /** Minutos desde el lanzamiento: negativo si el juego dice que fue antes. */
  const offset = (match: AoeMatch) => match.startedAt.getTime() - leagueStartedAt.getTime()

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score

    const first = offset(a.match)
    const second = offset(b.match)

    // Las posteriores al lanzamiento van antes que las anteriores.
    if (first >= 0 && second < 0) return -1
    if (first < 0 && second >= 0) return 1

    // Entre posteriores gana la más temprana; entre anteriores, la más tardía.
    return first >= 0 ? first - second : second - first
  })

  return candidates[0].match
}

class AoeApiService {
  /** Historial reciente de esos perfiles, partidas de sala incluidas. */
  async recentMatches(profileIds: number[]): Promise<AoeMatch[]> {
    if (!profileIds.length) return []

    const url = `${RELIC_API}?title=age2&profile_ids=${encodeURIComponent(JSON.stringify(profileIds))}`
    const data = await getJson(url)

    return (data.matchHistoryStats ?? []).map((match: any): AoeMatch => ({
      gameId: match.id,
      description: match.description ?? '',
      startedAt: new Date(match.startgametime * 1000),
      profileIds: (match.matchhistorymember ?? []).map((m: any) => m.profile_id),
    }))
  }

  /**
   * Baja el archivo de repeticion de una partida.
   *
   * Devuelve null cuando el juego todavia no la tiene lista o ya la borro (las
   * dos cosas responden 404), que es una situacion normal y no un error.
   */
  async downloadReplay(gameId: number, profileId: number): Promise<Buffer | null> {
    const url = `${REPLAY_API}?gameId=${gameId}&profileId=${profileId}&matchId=${gameId}`

    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    if (response.status === 404) return null

    if (!response.ok) {
      throw new AoeApiError(`La descarga de la repetición respondió ${response.status}.`)
    }

    return Buffer.from(await response.arrayBuffer())
  }

  /**
   * Prueba con varios perfiles hasta que uno consiga el archivo.
   *
   * La descarga va firmada por el perfil que la pide, y no todos los
   * participantes la tienen disponible siempre.
   */
  async downloadReplayFor(gameId: number, profileIds: number[]): Promise<Buffer | null> {
    for (const profileId of profileIds) {
      const file = await this.downloadReplay(gameId, profileId)
      if (file) return file

      // Un respiro entre intentos: son APIs ajenas y gratis.
      await delay(200)
    }

    return null
  }
}

export default new AoeApiService()
