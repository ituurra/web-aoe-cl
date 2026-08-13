import env from '#start/env'

/**
 * Consultas a la API de Discord que Ally no cubre.
 *
 * Ally resuelve el OAuth y devuelve el perfil, pero la lista de servidores del
 * usuario hay que pedirla aparte con el mismo access token.
 */

const GUILDS_URL = 'https://discord.com/api/v10/users/@me/guilds'
const TIMEOUT_MS = 8000

class DiscordService {
  /** Si la web esta restringida a los miembros de un servidor concreto. */
  get restrictedToGuild(): boolean {
    return Boolean(env.get('DISCORD_GUILD_ID'))
  }

  /**
   * Comprueba que el usuario pertenezca al servidor configurado.
   *
   * Si no hay DISCORD_GUILD_ID, la web esta abierta y siempre devuelve true.
   * Ante un fallo de red se devuelve false: es preferible dejar a alguien
   * fuera y que reintente, a colar a quien no es de la comunidad.
   */
  async isGuildMember(accessToken: string): Promise<boolean> {
    const guildId = env.get('DISCORD_GUILD_ID')
    if (!guildId) return true

    try {
      const response = await fetch(GUILDS_URL, {
        headers: { authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })

      if (!response.ok) return false

      const guilds = (await response.json()) as Array<{ id: string }>
      return guilds.some((g) => g.id === guildId)
    } catch {
      return false
    }
  }
}

export default new DiscordService()
