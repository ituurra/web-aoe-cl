/*
|--------------------------------------------------------------------------
| ELO real de Age of Empires II DE
|--------------------------------------------------------------------------
|
| Consulta la API oficial de World's Edge (la misma que usan las tablas de
| clasificacion de ageofempires.com) para obtener el rating de un jugador a
| partir de su steamId.
|
| Se usa una sola vez, cuando el jugador se registra: su ELO de la liga arranca
| con el que tiene en el ladder oficial. Despues evoluciona con las partidas de
| esta web y ya no se vuelve a consultar.
*/

const API_URL = 'https://aoe-api.worldsedgelink.com/community/leaderboard/getPersonalStat'

/** Identificadores de tabla de la API oficial. */
const LEADERBOARD_1V1_RM = 3

/** Si la API tarda mas que esto, se sigue adelante sin ELO. */
const TIMEOUT_MS = 5000

interface LeaderboardStat {
  leaderboard_id: number
  rating: number
}

interface PersonalStatResponse {
  result?: { code: number; message: string }
  leaderboardStats?: LeaderboardStat[]
}

class AoeRatingService {
  /**
   * ELO de 1v1 Random Map ("versus" ranked) del jugador.
   * Devuelve null si no tiene partidas ranked, si el perfil no existe o si la
   * API falla: el login nunca debe romperse por esto.
   */
  async get1v1Rating(steamId: string): Promise<number | null> {
    try {
      const profileNames = encodeURIComponent(JSON.stringify([`/steam/${steamId}`]))
      const response = await fetch(`${API_URL}?title=age2&profile_names=${profileNames}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })

      if (!response.ok) return null

      const data = (await response.json()) as PersonalStatResponse

      // code 3 = UNREGISTERED_PROFILE_NAME (nunca jugo AoE2 DE con esa cuenta)
      if (data.result?.code !== 0) return null

      const stat = data.leaderboardStats?.find((s) => s.leaderboard_id === LEADERBOARD_1V1_RM)
      return stat?.rating ?? null
    } catch {
      return null
    }
  }
}

export default new AoeRatingService()
