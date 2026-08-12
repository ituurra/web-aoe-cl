import SteamAuth from 'node-steam-openid'
import type { IncomingMessage } from 'node:http'
import env from '#start/env'

export interface SteamProfile {
  steamId: string
  displayName: string
  avatar: string | null
  profileUrl: string | null
}

class SteamService {
  private client: SteamAuth | null = null

  get isConfigured() {
    return Boolean(env.get('STEAM_API_KEY'))
  }

  private getClient(): SteamAuth {
    const apiKey = env.get('STEAM_API_KEY')
    if (!apiKey) {
      throw new Error('Falta STEAM_API_KEY en el .env para usar el login de Steam.')
    }

    if (!this.client) {
      const appUrl = env.get('APP_URL')
      this.client = new SteamAuth({
        realm: appUrl,
        returnUrl: `${appUrl}/auth/steam/callback`,
        apiKey,
      })
    }

    return this.client
  }

  async getRedirectUrl(): Promise<string> {
    return this.getClient().getRedirectUrl()
  }

  async authenticate(req: IncomingMessage): Promise<SteamProfile> {
    const user = await this.getClient().authenticate(req)
    return {
      steamId: user.steamid,
      displayName: user.username,
      avatar: user.avatar?.medium ?? null,
      profileUrl: user.profile?.url ?? null,
    }
  }
}

export default new SteamService()
