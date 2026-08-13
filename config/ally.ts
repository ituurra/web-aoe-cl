import env from '#start/env'
import { defineConfig, services } from '@adonisjs/ally'
import type { InferSocialProviders } from '@adonisjs/ally/types'

const allyConfig = defineConfig({
  // Los valores por defecto vacios permiten que la app arranque sin
  // credenciales: la portada detecta que faltan y oculta el boton.
  discord: services.discord({
    clientId: env.get('DISCORD_CLIENT_ID', ''),
    clientSecret: env.get('DISCORD_CLIENT_SECRET', ''),
    callbackUrl: `${env.get('APP_URL')}/auth/discord/callback`,
  }),
})

export default allyConfig

declare module '@adonisjs/ally/types' {
  interface SocialProviders extends InferSocialProviders<typeof allyConfig> {}
}
