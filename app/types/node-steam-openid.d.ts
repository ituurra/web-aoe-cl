declare module 'node-steam-openid' {
  import type { IncomingMessage } from 'node:http'

  interface SteamUser {
    steamid: string
    username: string
    name: string | null
    profile: { url: string }
    avatar: { small: string; medium: string; large: string }
  }

  export default class SteamAuth {
    constructor(options: { realm: string; returnUrl: string; apiKey: string })
    getRedirectUrl(): Promise<string>
    authenticate(req: IncomingMessage): Promise<SteamUser>
  }
}
