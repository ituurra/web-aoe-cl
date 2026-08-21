import { existsSync } from 'node:fs'
import { defineConfig } from '@adonisjs/inertia'
import type { InferSharedProps } from '@adonisjs/inertia/types'
import app from '@adonisjs/core/services/app'

/** Sonido de derrota propio, opcional (ver public/sounds/README.md). */
const DEFEAT_SOUND = app.makePath('public/sounds/defeat.mp3')

const inertiaConfig = defineConfig({
  /**
   * Path to the Edge view that will be used as the root view for Inertia responses
   */
  rootView: 'inertia_layout',

  /**
   * Data that should be shared with all rendered pages
   */
  sharedData: {
    player: (ctx) => ctx.player ?? null,
    flash: (ctx) => ctx.session?.flashMessages.all() ?? {},

    // Se comprueba en el servidor para que el cliente no pida un archivo que
    // no existe: seria un 404 en la consola cada vez que alguien pierde.
    hasDefeatSound: () => existsSync(DEFEAT_SOUND),
  },

  /**
   * Options for the server-side rendering
   */
  ssr: {
    enabled: false,
  },
})

export default inertiaConfig

declare module '@adonisjs/inertia/types' {
  export interface SharedProps extends InferSharedProps<typeof inertiaConfig> {}
}
