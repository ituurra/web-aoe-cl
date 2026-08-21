<script setup lang="ts">
import { Head, Link, usePage } from '@inertiajs/vue3'
import { computed } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'
import ChileFlag from '~/components/ChileFlag.vue'
import RoomConfigCard from '~/components/RoomConfigCard.vue'
import type { RoomConfig } from '~/components/RoomConfigCard.vue'

interface PodiumEntry {
  position: number
  userId: string
  displayName: string
  avatar: string | null
  elo: number
}

const props = defineProps<{
  discordEnabled: boolean
  guildRestricted: boolean
  roomConfig: RoomConfig
  stats: { players: number; matches: number; inQueue: number }
  podium: PodiumEntry[]
  testPlayers: Array<{ userId: string; displayName: string; isAdmin: boolean }>
}>()

// Viene de sharedData en config/inertia.ts: si hay sesion, hay jugador.
const page = usePage()
const player = computed(() => page.props.player as { displayName: string; userId: string } | null)

const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' }

const STEPS = [
  {
    title: 'Entra a la cola',
    body: 'Un solo botón. La partida no arranca sola: se lanza cuando el grupo decide, con 4, 6 u 8.',
  },
  {
    title: 'Equipos y civs automáticos',
    body: 'Los equipos se arman por ELO y las civilizaciones se reparten según el mapa para emparejar el cruce.',
  },
  {
    title: 'Reporta el resultado',
    body: 'Cualquiera de los que jugó reporta quién ganó. El ganador suma 15 puntos y el perdedor resta 15.',
  },
]

const summary = computed(() => [
  { label: 'Jugadores', value: props.stats.players },
  { label: 'Partidas jugadas', value: props.stats.matches },
  { label: 'En cola ahora', value: props.stats.inQueue },
])
</script>

<template>
  <Head title="Inicio" />

  <AppLayout>
    <!-- Portada -->
    <section class="aoe-panel overflow-hidden">
      <div class="chile-stripe" />

      <div class="grid gap-8 px-6 py-8 sm:px-10 sm:py-10 lg:grid-cols-5 lg:items-center">
        <div class="lg:col-span-3">
          <div class="flex items-center gap-3">
            <ChileFlag class="h-7 rounded-xs border border-stone-700 shadow-sm" />
            <span class="aoe-label">Comunidad chilena de Age of Empires II</span>
          </div>

          <h1 class="mt-4 font-heading text-4xl font-bold text-bronze-400 sm:text-5xl">
            AoE2 Ranked <span class="text-parchment-100">Chile</span>
          </h1>

          <p class="mt-4 max-w-xl text-parchment-200">
            Liga por equipos con ELO propio: cola de matchmaking, equipos balanceados,
            rotación de mapas y reparto de civilizaciones. Todo lo que hacía el bot de
            Discord, con historial y clasificación.
          </p>

          <div class="mt-7 flex flex-wrap items-center gap-3">
            <template v-if="player">
              <Link href="/queue" class="aoe-button text-base">Ir a la cola</Link>
              <Link href="/rankings" class="aoe-button-outline">Ver clasificación</Link>
            </template>

            <template v-else-if="discordEnabled">
              <a
                href="/auth/discord/redirect"
                class="aoe-button gap-2.5 text-base"
                style="
                  background: linear-gradient(to bottom, #5865f2, #4752c4);
                  color: #fff;
                  border-color: #3c45a5;
                "
              >
                <svg class="h-5 w-5" viewBox="0 0 127 96" fill="currentColor" aria-hidden="true">
                  <path
                    d="M107.7 8.07A105.15 105.15 0 0 0 81.47 0a72.06 72.06 0 0 0-3.36 6.83 97.68 97.68 0 0 0-29.11 0A72.37 72.37 0 0 0 45.64 0a105.89 105.89 0 0 0-26.25 8.09C2.79 32.65-1.71 56.6.54 80.21a105.73 105.73 0 0 0 32.17 16.15 77.7 77.7 0 0 0 6.89-11.11 68.42 68.42 0 0 1-10.85-5.18c.91-.66 1.8-1.34 2.66-2a75.57 75.57 0 0 0 64.32 0c.87.71 1.76 1.39 2.66 2a68.68 68.68 0 0 1-10.87 5.19 77 77 0 0 0 6.89 11.1 105.25 105.25 0 0 0 32.19-16.14c2.64-27.38-4.51-51.11-18.9-72.15ZM42.45 65.69C36.18 65.69 31 60 31 53s5-12.74 11.43-12.74S54 46 53.89 53s-5.05 12.69-11.44 12.69Zm42.24 0C78.41 65.69 73.25 60 73.25 53s5-12.74 11.44-12.74S96.23 46 96.12 53s-5.04 12.69-11.43 12.69Z"
                  />
                </svg>
                Entrar con Discord
              </a>
              <Link href="/rankings" class="aoe-button-outline">Ver clasificación</Link>
            </template>

            <p
              v-else
              class="rounded-sm border border-stone-700 px-4 py-3 text-sm text-parchment-300"
            >
              El login de Discord está desactivado: faltan
              <code class="text-bronze-400">DISCORD_CLIENT_ID</code> y
              <code class="text-bronze-400">DISCORD_CLIENT_SECRET</code>
              en el archivo <code class="text-bronze-400">.env</code>.
            </p>
          </div>

          <p v-if="!player && guildRestricted" class="mt-4 text-xs text-parchment-300">
            Solo para miembros del servidor de Discord de la comunidad.
          </p>
        </div>

        <!-- Cifras de la liga -->
        <dl class="grid grid-cols-3 gap-3 lg:col-span-2">
          <div v-for="item in summary" :key="item.label" class="aoe-card px-3 py-4 text-center">
            <dd class="font-heading text-3xl text-bronze-400">{{ item.value }}</dd>
            <dt class="aoe-label mt-1">{{ item.label }}</dt>
          </div>
        </dl>
      </div>
    </section>

    <!-- Saludo a quien ya entro -->
    <section v-if="player" class="aoe-panel mt-5 px-6 py-5">
      <h2 class="font-heading text-xl text-bronze-400">
        Bienvenido de vuelta, {{ player.displayName }}
      </h2>
      <p class="mt-2 text-parchment-200">
        Acá se juega en serio y putear al que salio ultimo en la partida. tratar de malazo a
        los perkines del otro equipo estaria ideal
      </p>
      <p class="mt-1 text-sm text-parchment-300">Ven a reirte de los malos qlo.</p>
    </section>

    <div class="mt-5 grid gap-5 lg:grid-cols-3">
      <!-- Como funciona -->
      <section class="aoe-panel px-6 py-5 lg:col-span-2">
        <h2 class="aoe-section-title">Cómo funciona</h2>

        <ol class="mt-4 grid gap-4 sm:grid-cols-3">
          <li v-for="(step, index) in STEPS" :key="step.title" class="aoe-card p-4">
            <span class="font-heading text-2xl text-bronze-500">{{ index + 1 }}</span>
            <h3 class="mt-1 font-heading text-parchment-100">{{ step.title }}</h3>
            <p class="mt-1.5 text-sm text-parchment-300">{{ step.body }}</p>
          </li>
        </ol>

        <div v-if="podium.length" class="mt-6">
          <h2 class="aoe-section-title">Top de la liga</h2>

          <ul class="mt-3 space-y-2">
            <li
              v-for="entry in podium"
              :key="entry.userId"
              class="aoe-card flex items-center gap-3 px-3 py-2"
            >
              <span class="w-6 text-center text-lg">{{ MEDALS[entry.position] }}</span>
              <img
                v-if="entry.avatar"
                :src="entry.avatar"
                alt=""
                class="h-8 w-8 rounded-sm border border-stone-700"
              />
              <Link
                :href="`/players/${entry.userId}`"
                class="min-w-0 flex-1 truncate text-parchment-100 hover:text-bronze-400"
              >
                {{ entry.displayName }}
              </Link>
              <span class="font-heading text-bronze-400">{{ entry.elo }}</span>
            </li>
          </ul>

          <Link
            href="/rankings"
            class="mt-3 inline-block text-sm text-parchment-300 underline hover:text-bronze-400"
          >
            Ver la clasificación completa
          </Link>
        </div>
      </section>

      <!-- Con que ajustes se juega -->
      <RoomConfigCard :config="roomConfig" />
    </div>

    <!-- Usuarios de prueba (solo con ALLOW_DEV_LOGIN) -->
    <section v-if="testPlayers.length && !player" class="aoe-panel mt-5 px-6 py-5">
      <h2 class="aoe-section-title">Usuarios de prueba</h2>
      <p class="mt-2 text-sm text-parchment-300">
        Entran sin pasar por Discord. Abre varias ventanas privadas para llenar una cola.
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
    </section>
  </AppLayout>
</template>
