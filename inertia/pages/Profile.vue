<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3'
import { computed } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'

interface HistoryEntry {
  gameNumber: number
  map: string
  civ: string | null
  won: boolean
  eloChange: number | null
  playedAt: string | null
}

const props = defineProps<{
  profile: {
    userId: string
    displayName: string
    avatar: string | null
    elo: number
  }
  history: HistoryEntry[]
  stats: { games: number; wins: number; losses: number }
}>()

const winRate = computed(() =>
  props.stats.games ? `${Math.round((props.stats.wins / props.stats.games) * 100)}%` : '—'
)

/** Racha actual: el historial viene de la partida mas nueva a la mas vieja. */
const streak = computed(() => {
  if (!props.history.length) return null

  const won = props.history[0].won
  let count = 0
  for (const entry of props.history) {
    if (entry.won !== won) break
    count++
  }

  return { won, count }
})

const summary = computed(() => [
  { label: 'ELO', value: String(props.profile.elo), accent: true },
  { label: 'Partidas', value: String(props.stats.games) },
  { label: 'Victorias', value: String(props.stats.wins) },
  { label: 'Derrotas', value: String(props.stats.losses) },
  { label: '% Victorias', value: winRate.value },
])

function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  })
}
</script>

<template>
  <Head :title="profile.displayName" />

  <AppLayout>
    <div class="aoe-panel overflow-hidden">
      <div class="chile-stripe" />

      <header class="flex flex-wrap items-center gap-4 px-6 py-5">
        <img
          v-if="profile.avatar"
          :src="profile.avatar"
          alt=""
          class="h-16 w-16 rounded-sm border-2 border-bronze-500"
        />
        <span v-else class="h-16 w-16 rounded-sm border-2 border-stone-700 bg-stone-900" />

        <div class="min-w-0 flex-1">
          <h1 class="truncate font-heading text-3xl text-bronze-400">{{ profile.displayName }}</h1>
          <p v-if="streak" class="mt-1 text-sm" :class="streak.won ? 'text-forest-500' : 'text-danger-500'">
            {{ streak.count }} {{ streak.won ? 'victoria' : 'derrota' }}{{ streak.count > 1 ? 's' : '' }}
            seguida{{ streak.count > 1 ? 's' : '' }}
          </p>
        </div>
      </header>

      <dl class="grid grid-cols-2 gap-px border-t border-stone-700 bg-stone-700 sm:grid-cols-5">
        <div v-for="item in summary" :key="item.label" class="bg-stone-800 px-4 py-3 text-center">
          <dd class="font-heading text-2xl" :class="item.accent ? 'text-bronze-400' : 'text-parchment-100'">
            {{ item.value }}
          </dd>
          <dt class="aoe-label mt-0.5">{{ item.label }}</dt>
        </div>
      </dl>
    </div>

    <section class="aoe-panel mt-5 px-6 py-5">
      <h2 class="aoe-section-title">Historial de partidas</h2>

      <div class="mt-3 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-parchment-300">
              <th class="w-20 py-2 font-medium">#</th>
              <th class="py-2 font-medium">Mapa</th>
              <th class="w-32 py-2 font-medium">Civilización</th>
              <th class="w-24 py-2 font-medium">Resultado</th>
              <th class="w-20 py-2 text-right font-medium">ELO</th>
              <th class="w-24 py-2 text-right font-medium">Fecha</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in history" :key="entry.gameNumber" class="border-t border-stone-700">
              <td class="py-2">
                <Link
                  :href="`/matches/${entry.gameNumber}`"
                  class="text-parchment-300 hover:text-bronze-400"
                >
                  #{{ entry.gameNumber }}
                </Link>
              </td>
              <td class="py-2 text-parchment-100">{{ entry.map }}</td>
              <td class="py-2 text-parchment-300">{{ entry.civ ?? '—' }}</td>
              <td class="py-2" :class="entry.won ? 'text-forest-500' : 'text-danger-500'">
                {{ entry.won ? 'Victoria' : 'Derrota' }}
              </td>
              <td
                class="py-2 text-right"
                :class="(entry.eloChange ?? 0) >= 0 ? 'text-forest-500' : 'text-danger-500'"
              >
                <template v-if="entry.eloChange !== null">
                  {{ entry.eloChange >= 0 ? '+' : '' }}{{ entry.eloChange }}
                </template>
                <template v-else>—</template>
              </td>
              <td class="py-2 text-right text-xs text-parchment-300">
                {{ formatDate(entry.playedAt) }}
              </td>
            </tr>

            <tr v-if="!history.length">
              <td colspan="6" class="py-8 text-center text-parchment-300">
                Todavía no jugó ninguna partida.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </AppLayout>
</template>
