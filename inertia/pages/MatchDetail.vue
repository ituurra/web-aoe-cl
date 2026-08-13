<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'

interface MatchPlayer {
  userId: string
  name: string
  elo: number | null
  eloChange: number | null
}

const props = defineProps<{
  match: {
    gameNumber: number
    mode: 'solo' | 'team'
    map: string
    status: 'ongoing' | 'completed' | 'reverted'
    winner: number | null
    team1: MatchPlayer[]
    team2: MatchPlayer[]
  }
  canReport: boolean
}>()

const modeLabel =
  props.match.mode === 'solo' ? '1v1' : `${props.match.team1.length}v${props.match.team2.length}`

// Las imagenes viven en public/maps con el nombre del mapa en minusculas y sin
// espacios: "African Clearing" -> africanclearing.png (convencion del bot).
const mapImage = computed(() => `/maps/${props.match.map.toLowerCase().replace(/ /g, '')}.png`)

// Si un mapa nuevo no trae imagen, se oculta el recuadro en vez de dejar el
// icono de imagen rota.
const imageFailed = ref(false)

function teamRating(team: MatchPlayer[]) {
  return team.reduce((total, p) => total + (p.elo ?? 0), 0)
}

function report(winner: number) {
  router.post(`/matches/${props.match.gameNumber}/report`, { winner }, { preserveScroll: true })
}
</script>

<template>
  <Head :title="`Partida #${match.gameNumber}`" />

  <AppLayout>
    <div class="aoe-panel px-6 py-5">
      <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-stone-700 pb-4">
        <div>
          <h1 class="font-heading text-3xl text-bronze-400">Partida #{{ match.gameNumber }}</h1>
          <p class="mt-1 text-parchment-200">{{ modeLabel }} — {{ match.map }}</p>
        </div>

        <span
          class="rounded-sm border px-3 py-1 text-sm"
          :class="
            match.status === 'ongoing'
              ? 'border-bronze-500 text-bronze-400'
              : 'border-stone-700 text-parchment-300'
          "
        >
          {{ match.status === 'ongoing' ? 'En curso' : 'Terminada' }}
        </span>
      </div>

      <figure v-if="!imageFailed" class="mt-6 overflow-hidden rounded-sm border-2 border-bronze-600">
        <!-- Sin loading="lazy" a proposito: con object-contain la imagen parte
             con alto 0, el navegador la cree fuera de pantalla y no la pide
             nunca. Ademas es el contenido principal de la pagina. -->
        <img
          :src="mapImage"
          :alt="`Mapa ${match.map}`"
          class="h-80 w-full bg-stone-900 object-contain"
          @error="imageFailed = true"
        />
        <figcaption
          class="border-t border-bronze-600/50 bg-stone-900/60 px-3 py-2 text-center font-heading text-sm text-bronze-400"
        >
          {{ match.map }}
        </figcaption>
      </figure>

      <div class="mt-6 grid gap-4 md:grid-cols-2">
        <section
          v-for="(team, index) in [match.team1, match.team2]"
          :key="index"
          class="rounded-sm border-2 p-4"
          :class="[
            index === 0 ? 'border-team-blue bg-team-blue-dark/20' : 'border-team-red bg-team-red-dark/20',
            match.winner === index + 1 ? 'ring-2 ring-bronze-500' : '',
          ]"
        >
          <header class="flex items-baseline justify-between">
            <h2 class="font-heading text-xl" :class="index === 0 ? 'text-team-blue' : 'text-team-red'">
              Equipo {{ index + 1 }}
              <span v-if="match.winner === index + 1" class="ml-1 text-sm text-bronze-400">
                ganador
              </span>
            </h2>
            <span class="text-sm text-parchment-300">{{ teamRating(team) }}</span>
          </header>

          <ul class="mt-3 space-y-2">
            <li
              v-for="p in team"
              :key="p.userId"
              class="flex items-center justify-between rounded-sm bg-stone-900/60 px-3 py-2 text-sm"
            >
              <span class="text-parchment-100">{{ p.name }}</span>
              <span class="flex items-center gap-2">
                <span class="font-heading text-bronze-400">{{ p.elo }}</span>
                <span
                  v-if="p.eloChange !== null"
                  :class="p.eloChange >= 0 ? 'text-forest-500' : 'text-danger-500'"
                >
                  {{ p.eloChange >= 0 ? '+' : '' }}{{ p.eloChange }}
                </span>
              </span>
            </li>
          </ul>
        </section>
      </div>

      <div v-if="canReport" class="mt-6 border-t border-stone-700 pt-5">
        <h3 class="font-heading text-lg text-bronze-400">Reportar resultado</h3>
        <p class="mt-1 text-sm text-parchment-300">
          Cualquier jugador de la partida puede reportar. El ELO se ajusta al confirmar.
        </p>

        <div class="mt-4 flex flex-wrap gap-3">
          <button type="button" class="aoe-button" @click="report(1)">Ganó equipo 1</button>
          <button type="button" class="aoe-button" @click="report(2)">Ganó equipo 2</button>
          <button type="button" class="aoe-button-outline" @click="report(0)">
            Cancelar partida
          </button>
        </div>
      </div>
    </div>
  </AppLayout>
</template>
