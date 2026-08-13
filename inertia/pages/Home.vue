<script setup lang="ts">
import { Head, Link, usePage } from '@inertiajs/vue3'
import { computed } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'
import ChileFlag from '~/components/ChileFlag.vue'

defineProps<{
  discordEnabled: boolean
  guildRestricted: boolean
  testPlayers: Array<{ userId: string; displayName: string; isAdmin: boolean }>
}>()

// Viene de sharedData en config/inertia.ts: si hay sesion, hay jugador.
const page = usePage()
const player = computed(() => page.props.player as { displayName: string; userId: string } | null)
</script>

<template>
  <Head title="Inicio" />

  <AppLayout>
    <div class="mx-auto max-w-2xl">
      <div class="aoe-panel overflow-hidden text-center">
        <div class="chile-stripe" />

        <div class="px-8 py-10">
          <ChileFlag class="mx-auto h-14 rounded-sm border border-stone-700 shadow-lg shadow-black/40" />

          <h1 class="mt-5 font-heading text-4xl font-bold text-bronze-400">
            AoE2 Ranked <span class="text-parchment-100">Chile</span>
          </h1>

          <p class="mt-3 text-parchment-200">
            Matchmaking con ELO propio para partidas por equipos.
          </p>
          <p class="mt-1 text-sm text-parchment-300">
            Comunidad chilena de Age of Empires II
          </p>

          <!-- Ya tiene sesion: nada de volver a pedirle login. -->
          <div v-if="player" class="mt-8">
            <p class="font-heading text-2xl text-bronze-400">
              Bienvenido de vuelta, {{ player.displayName }}
            </p>

            <div class="mx-auto mt-5 max-w-lg space-y-3 text-parchment-200">
              <p>
                Acá se juega en serio y putear al que salio ultimo en la partida. tratar de malazo a los perkines del otro equipo estaria ideal
              </p>
              <p class="text-sm text-parchment-300">
                Ven a reirte de los malos qlo.
              </p>
            </div>

            <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link href="/queue" class="aoe-button text-base">Ir a la cola de equipos</Link>
              <Link href="/stats" class="aoe-button-outline">Ver estadísticas de equipos</Link>
            </div>
          </div>

          <div v-else class="mt-8">
            <template v-if="discordEnabled">
              <a
                href="/auth/discord/redirect"
                class="aoe-button gap-2.5 text-base"
                style="background: linear-gradient(to bottom, #5865f2, #4752c4); color: #fff; border-color: #3c45a5"
              >
                <svg class="h-5 w-5" viewBox="0 0 127 96" fill="currentColor" aria-hidden="true">
                  <path d="M107.7 8.07A105.15 105.15 0 0 0 81.47 0a72.06 72.06 0 0 0-3.36 6.83 97.68 97.68 0 0 0-29.11 0A72.37 72.37 0 0 0 45.64 0a105.89 105.89 0 0 0-26.25 8.09C2.79 32.65-1.71 56.6.54 80.21a105.73 105.73 0 0 0 32.17 16.15 77.7 77.7 0 0 0 6.89-11.11 68.42 68.42 0 0 1-10.85-5.18c.91-.66 1.8-1.34 2.66-2a75.57 75.57 0 0 0 64.32 0c.87.71 1.76 1.39 2.66 2a68.68 68.68 0 0 1-10.87 5.19 77 77 0 0 0 6.89 11.1 105.25 105.25 0 0 0 32.19-16.14c2.64-27.38-4.51-51.11-18.9-72.15ZM42.45 65.69C36.18 65.69 31 60 31 53s5-12.74 11.43-12.74S54 46 53.89 53s-5.05 12.69-11.44 12.69Zm42.24 0C78.41 65.69 73.25 60 73.25 53s5-12.74 11.44-12.74S96.23 46 96.12 53s-5.04 12.69-11.43 12.69Z" />
                </svg>
                Entrar con Discord
              </a>

              <p v-if="guildRestricted" class="mt-4 text-xs text-parchment-300">
                Solo para miembros del servidor de Discord de la comunidad.
              </p>
            </template>

            <p v-else class="rounded-sm border border-stone-700 px-4 py-3 text-sm text-parchment-300">
              El login de Discord está desactivado: faltan
              <code class="text-bronze-400">DISCORD_CLIENT_ID</code> y
              <code class="text-bronze-400">DISCORD_CLIENT_SECRET</code>
              en el archivo <code class="text-bronze-400">.env</code>.
            </p>
          </div>
        </div>
      </div>

      <div v-if="testPlayers.length && !player" class="aoe-panel mt-6 px-6 py-5">
        <h2 class="font-heading text-lg text-bronze-400">Usuarios de prueba</h2>
        <p class="mt-1 text-sm text-parchment-300">
          Entran sin pasar por Discord. Abre varias ventanas para llenar una cola de equipos.
        </p>

        <div class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <a
            v-for="test in testPlayers"
            :key="test.userId"
            :href="`/auth/dev-login/${test.userId}`"
            class="aoe-button-outline flex-col !px-2 !py-3 text-sm"
          >
            <span>{{ test.displayName }}</span>
            <span v-if="test.isAdmin" class="text-xs font-normal text-parchment-300">admin</span>
          </a>
        </div>
      </div>

      <div v-if="!player" class="mt-6 text-center">
        <Link href="/rankings" class="text-sm text-parchment-300 underline hover:text-bronze-400">
          Ver clasificación
        </Link>
      </div>
    </div>
  </AppLayout>
</template>
