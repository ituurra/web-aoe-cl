<script setup lang="ts">
/**
 * Informe de una noche de juego: quién subió, quién bajó, la sorpresa y el
 * mejor eAPM.
 *
 * Se calcula al vuelo desde el historial, así que si un administrador corrige
 * un resultado el informe se corrige solo.
 */
import { Head, Link, router } from '@inertiajs/vue3'
import { computed } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'

interface PlayerMovement {
  userId: string
  name: string
  games: number
  wins: number
  losses: number
  change: number
  elo: number | null
}

interface SessionMatch {
  gameNumber: number
  map: string
  format: string
  winner: number
  playedAt: string
  duration: number | null
  hasReplay: boolean
  eloGap: number | null
  upset: boolean
}

const props = defineProps<{
  report: {
    day: string
    matches: SessionMatch[]
    movements: PlayerMovement[]
    surprise: { match: SessionMatch; eloGap: number } | null
    bestApm: { name: string; eapm: number; gameNumber: number } | null
    topMap: { name: string; times: number } | null
    totals: { matches: number; players: number; minutes: number | null }
  } | null
  days: { day: string; label: string }[]
}>()

const dayLabel = computed(
  () => props.days.find((d) => d.day === props.report?.day)?.label ?? props.report?.day ?? ''
)

/** Los que más subieron y los que más bajaron, para los dos titulares. */
const climbers = computed(() => (props.report?.movements ?? []).filter((m) => m.change > 0))
const fallers = computed(() =>
  (props.report?.movements ?? []).filter((m) => m.change < 0).slice().reverse()
)

function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })
}

function signed(value: number) {
  return `${value > 0 ? '+' : ''}${value}`
}

function goToDay(day: string) {
  router.get(`/jornada/${day}`)
}
</script>

<template>
  <Head title="Jornada" />

  <AppLayout>
    <header class="aoe-panel overflow-hidden">
      <div class="chile-stripe" />

      <div class="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <p class="aoe-label">Informe de la jornada</p>
          <h1 class="font-heading text-3xl text-bronze-400">
            <span class="text-parchment-100">{{ dayLabel || 'Sin partidas' }}</span>
          </h1>
          <p v-if="report" class="mt-1 text-sm text-parchment-300">
            {{ report.totals.matches }}
            {{ report.totals.matches === 1 ? 'partida' : 'partidas' }} ·
            {{ report.totals.players }} jugadores
            <template v-if="report.totals.minutes">
              · {{ report.totals.minutes }} minutos de juego
            </template>
          </p>
        </div>

        <select
          v-if="days.length"
          :value="report?.day"
          class="aoe-input py-1 text-sm"
          aria-label="Elegir jornada"
          @change="goToDay(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="d in days" :key="d.day" :value="d.day">{{ d.label }}</option>
        </select>
      </div>
    </header>

    <p v-if="!report" class="aoe-panel mt-5 px-6 py-5 text-parchment-300">
      Todavía no hay ninguna partida terminada. En cuanto se juegue una noche, aquí aparece su
      resumen.
    </p>

    <template v-else>
      <!-- Titulares -->
      <section class="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div class="aoe-panel px-4 py-3">
          <p class="aoe-label">Quien más subió</p>
          <template v-if="climbers.length">
            <p class="font-heading text-xl text-parchment-100">{{ climbers[0].name }}</p>
            <p class="mt-1 text-sm text-forest-500">
              {{ signed(climbers[0].change) }}
              <span class="text-xs text-parchment-300">
                · {{ climbers[0].wins }}-{{ climbers[0].losses }}
              </span>
            </p>
          </template>
          <p v-else class="mt-1 text-sm text-parchment-300">Nadie terminó en positivo.</p>
        </div>

        <div class="aoe-panel px-4 py-3">
          <p class="aoe-label">Quien más bajó</p>
          <template v-if="fallers.length">
            <p class="font-heading text-xl text-parchment-100">{{ fallers[0].name }}</p>
            <p class="mt-1 text-sm text-danger-500">
              {{ signed(fallers[0].change) }}
              <span class="text-xs text-parchment-300">
                · {{ fallers[0].wins }}-{{ fallers[0].losses }}
              </span>
            </p>
          </template>
          <p v-else class="mt-1 text-sm text-parchment-300">Nadie terminó en negativo.</p>
        </div>

        <div class="aoe-panel px-4 py-3">
          <p class="aoe-label">La sorpresa</p>
          <template v-if="report.surprise">
            <p class="font-heading text-xl text-parchment-100">
              Partida #{{ report.surprise.match.gameNumber }}
            </p>
            <p class="mt-1 text-sm text-parchment-300">
              Ganó el equipo {{ report.surprise.match.winner }} con
              <strong class="text-bronze-400">{{ report.surprise.eloGap }}</strong>
              puntos menos
            </p>
          </template>
          <p v-else class="mt-1 text-sm text-parchment-300">
            Ganó el favorito en todas.
          </p>
        </div>

        <div class="aoe-panel px-4 py-3">
          <p class="aoe-label">Mejor eAPM</p>
          <template v-if="report.bestApm">
            <p class="font-heading text-xl text-parchment-100">{{ report.bestApm.name }}</p>
            <p class="mt-1 text-sm text-parchment-300">
              <strong class="text-bronze-400">{{ report.bestApm.eapm }}</strong> en la partida
              #{{ report.bestApm.gameNumber }}
            </p>
          </template>
          <p v-else class="mt-1 text-sm text-parchment-300">
            Ninguna partida de la jornada tiene repetición analizada.
          </p>
        </div>
      </section>

      <div class="mt-5 grid gap-5 lg:grid-cols-2">
        <!-- Movimientos de ELO -->
        <section class="aoe-panel overflow-hidden">
          <header class="border-b border-stone-700 bg-stone-900/40 px-5 py-3">
            <h2 class="font-heading text-lg text-parchment-100">Cómo terminó cada uno</h2>
          </header>

          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-stone-700 text-left">
                <th class="px-4 py-2 aoe-label">Jugador</th>
                <th class="px-3 py-2 aoe-label">PJ</th>
                <th class="px-3 py-2 aoe-label">V-D</th>
                <th class="px-3 py-2 aoe-label">ELO</th>
                <th class="px-4 py-2 aoe-label">Jornada</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-700/60">
              <tr v-for="m in report.movements" :key="m.userId">
                <td class="px-4 py-2">
                  <Link :href="`/players/${m.userId}`" class="text-parchment-100 hover:text-bronze-400">
                    {{ m.name }}
                  </Link>
                </td>
                <td class="px-3 py-2 text-parchment-300">{{ m.games }}</td>
                <td class="px-3 py-2 text-parchment-200">{{ m.wins }}-{{ m.losses }}</td>
                <td class="px-3 py-2 font-heading text-bronze-400">{{ m.elo ?? '—' }}</td>
                <td
                  class="px-4 py-2 font-heading"
                  :class="
                    m.change > 0
                      ? 'text-forest-500'
                      : m.change < 0
                        ? 'text-danger-500'
                        : 'text-parchment-300'
                  "
                >
                  {{ signed(m.change) }}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- Partidas de la noche -->
        <section class="aoe-panel overflow-hidden">
          <header
            class="flex items-center justify-between border-b border-stone-700 bg-stone-900/40 px-5 py-3"
          >
            <h2 class="font-heading text-lg text-parchment-100">Partidas</h2>
            <p v-if="report.topMap" class="text-xs text-parchment-300">
              Mapa más jugado: {{ report.topMap.name }} ({{ report.topMap.times }})
            </p>
          </header>

          <ul class="divide-y divide-stone-700/60">
            <li v-for="m in report.matches" :key="m.gameNumber" class="flex items-center gap-3 px-4 py-2.5">
              <Link
                :href="`/matches/${m.gameNumber}/stats`"
                class="font-heading text-bronze-400 hover:underline"
              >
                #{{ m.gameNumber }}
              </Link>

              <div class="min-w-0 flex-1">
                <p class="truncate text-sm text-parchment-100">
                  {{ m.map }}
                  <span class="text-xs text-parchment-300">{{ m.format }}</span>
                </p>
                <p class="text-xs text-parchment-300">
                  {{ timeLabel(m.playedAt) }}
                  <template v-if="m.duration"> · {{ m.duration }} min</template>
                  <span v-if="!m.hasReplay" title="Sin repetición analizada"> · sin repetición</span>
                </p>
              </div>

              <span
                v-if="m.upset"
                class="shrink-0 rounded-sm border border-danger-500 px-2 py-0.5 text-xs text-danger-500"
                title="Ganó el equipo que llegaba con menos ELO"
              >
                sorpresa
              </span>
              <span class="shrink-0 text-xs text-parchment-300">
                ganó equipo {{ m.winner }}
              </span>
            </li>
          </ul>
        </section>
      </div>

      <p class="mt-5 text-xs text-parchment-300">
        Una jornada agrupa todo lo jugado desde las 6 de la mañana de un día hasta las 6 del
        siguiente, en horario de Chile: así una noche que cruza la medianoche no se parte en dos
        informes.
      </p>
    </template>
  </AppLayout>
</template>
