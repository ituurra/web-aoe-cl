import { defineConfig } from 'vite'
import { getDirname } from '@adonisjs/core/helpers'
import adonisjs from '@adonisjs/vite/client'
import inertia from '@adonisjs/inertia/client'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

const renderHost = process.env.RENDER_EXTERNAL_HOSTNAME

export default defineConfig({
  plugins: [
    tailwindcss(),
    inertia({ ssr: { enabled: false } }),
    vue(),
    adonisjs({ entrypoints: ['inertia/app/app.ts'], reload: ['resources/views/**/*.edge'] }),
  ],

  /**
   * Define aliases for importing modules from
   * your frontend code
   */
  resolve: {
    alias: {
      '~/': `${getDirname(import.meta.url)}/inertia/`,
    },
  },

  server: {
    host: '0.0.0.0',
    allowedHosts: renderHost ? [renderHost] : ['localhost'],

    watch: {
      // Carpetas que no son de la app: si se vigilan, cualquier escritura de
      // una herramienta recarga la pagina entera en medio de una prueba.
      ignored: ['**/.claude/**', '**/.git/**', '**/tmp/**'],
    },
  },

  preview: {
    host: '0.0.0.0',
    allowedHosts: renderHost ? [renderHost] : ['localhost'],
  },
})
