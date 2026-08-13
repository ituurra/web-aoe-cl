<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'

interface ModeStats {
  games: number
  wins: number
  losses: number
  winRate: number
  streak: number
}

interface PlayerStats extends ModeStats {
  userId: string
  displayName: string
  avatar: string | null
  eloSolo: number
  eloTeam: number
  solo: ModeStats
  team: ModeStats
  lastPlayedAt: string | null
}

const props = defineProps<{
  players: PlayerStats[]
  totals: { players: number; matches: number }
}>()

type Scope = 'all' | 'solo' | 'team'
type SortKey = 'games' | 'wins' | 'losses' | 'winRate' | 'elo' | 'streak'

const scope = ref<Scope>('all')
const sortKey = ref<SortKey>('games')
const sortDesc = ref(true)
const search = ref('')
/** Oculta a quien no ha jugado, para que la tabla no se llene de ceros. */
const onlyPlayed = ref(false)

const SCOPES = [
  { key: 'all' as const, label: 'Todo' },
  { key: 'solo' as const, label: '1v1' },
  { key: 'team' as const, label: 'Equipos' },
]

/** Las cifras del modo elegido; en "Todo" van las acumuladas. */
function statsOf(p: PlayerStats): ModeStats {
  return scope.value === 'all' ? p : p[scope.value]
}

function eloOf(p: PlayerStats): number {
  return scope.value === 'team' ? p.eloTeam : p.eloSolo
}

function valueOf(p: PlayerStats, key: SortKey): number {
  if (key === 'elo') return eloOf(p)
  return statsOf(p)[key]
}

const rows = computed(() => {
  const term = search.value.trim().toLowerCase()

  return [...props.players]
    .filter((p) => (term ? p.displayName.toLowerCase().includes(term) : true))
    .filter((p) => (onlyPlayed.value ? statsOf(p).games > 0 : true))
    .sort((a, b) => {
      const diff = valueOf(b, sortKey.value) - valueOf(a, sortKey.value)
      const ordered = sortDesc.value ? diff : -diff
      return ordered || a.displayName.localeCompare(b.displayName)
    })
})

function sortBy(key: SortKey) {
  if (sortKey.value === key) {
    sortDesc.value = !sortDesc.value
  } else {
    sortKey.value = key
    sortDesc.value = true
  }
}

function arrow(key: SortKey) {
  if (sortKey.value !== key) return ''
  return sortDesc.value ? ' ↓' : ' ↑'
}

function streakLabel(streak: number) {
  if (streak === 0) return '—'
  return streak > 0 ? `${streak}V` : `${Math.abs(streak)}D`
}

function streakClass(streak: number) {
  if (streak === 0) return 'text-parchment-300'
  return streak > 0 ? 'text-forest-500' : 'text-danger-500'
}

/** Barra de victorias/derrotas. */
function barWidth(p: PlayerStats) {
  const s = statsOf(p)
  return s.games === 0 ? 0 : (s.wins / s.games) * 100
}

const COLUMNS: Array<{ key: SortKey; label: string; title?: string }> = [
  { key: 'games', label: 'PJ', title: 'Partidas jugadas' },
  { key: 'wins', label: 'V', title: 'Victorias' },
  { key: 'losses', label: 'D', title: 'Derrotas' },
  { key: 'winRate', label: '% Vict.', title: 'Porcentaje de victorias' },
  { key: 'streak', label: 'Racha', title: 'Racha actual' },
  { key: 'elo', label: 'ELO' },
]

function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}
</script>

<template>
  <Head title="Estadísticas" />

  <AppLayout>
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="font-heading text-3xl font-bold text-bronze-400">Estadísticas</h1>
        <p class="mt-1 text-sm text-parchment-300">
          {{ totals.players }} jugadores · {{ totals.matches }} partidas con resultado
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <input
          v-model="search"
          type="search"
          placeholder="Buscar jugador..."
          class="aoe-input w-44 text-sm"
        />

        <label class="flex items-center gap-2 text-sm text-parchment-200">
          <input v-model="onlyPlayed" type="checkbox" class="accent-bronze-500" />
          Solo con partidas
        </label>

        <div class="flex overflow-hidden rounded-sm border-2 border-bronze-600">
          <button
            v-for="s in SCOPES"
            :key="s.key"
            type="button"
            class="px-3 py-1.5 text-sm font-semibold transition"
            :class="
              scope === s.key
                ? 'bg-bronze-500 text-stone-900'
                : 'bg-stone-800 text-parchment-200 hover:bg-stone-700'
            "
            @click="scope = s.key"
          >
            {{ s.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="aoe-panel overflow-hidden">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-stone-700 bg-stone-900/50 text-left">
              <th class="px-4 py-3 font-heading text-parchment-300">#</th>
              <th class="px-4 py-3 font-heading text-parchment-300">Jugador</th>
              <th
                v-for="col in COLUMNS"
                :key="col.key"
                :title="col.title"
                class="cursor-pointer px-4 py-3 text-right font-heading whitespace-nowrap transition select-none hover:text-bronze-400"
                :class="sortKey === col.key ? 'text-bronze-400' : 'text-parchment-300'"
                @click="sortBy(col.key)"
              >
                {{ col.label }}{{ arrow(col.key) }}
              </th>
              <th class="px-4 py-3 text-right font-heading text-parchment-300 whitespace-nowrap">
                Última
              </th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="(p, index) in rows"
              :key="p.userId"
              class="border-b border-stone-700/50 transition last:border-0 hover:bg-stone-700/30"
            >
              <td class="px-4 py-3 text-parchment-300">{{ index + 1 }}</td>

              <td class="px-4 py-3">
                <Link :href="`/players/${p.userId}`" class="flex items-center gap-2 hover:text-bronze-400">
                  <img
                    v-if="p.avatar"
                    :src="p.avatar"
                    alt=""
                    class="h-7 w-7 rounded-sm border border-stone-700"
                  />
                  <span class="text-parchment-100">{{ p.displayName }}</span>
                </Link>
              </td>

              <td class="px-4 py-3 text-right text-parchment-100">{{ statsOf(p).games }}</td>
              <td class="px-4 py-3 text-right text-forest-500">{{ statsOf(p).wins }}</td>
              <td class="px-4 py-3 text-right text-danger-500">{{ statsOf(p).losses }}</td>

              <td class="px-4 py-3 text-right">
                <div class="flex items-center justify-end gap-2">
                  <div class="h-1.5 w-16 overflow-hidden rounded-full bg-danger-500/40">
                    <div class="h-full bg-forest-500" :style="{ width: `${barWidth(p)}%` }" />
                  </div>
                  <span class="w-12 text-parchment-100">
                    {{ statsOf(p).games ? statsOf(p).winRate.toFixed(1) + '%' : '—' }}
                  </span>
                </div>
              </td>

              <td class="px-4 py-3 text-right font-semibold" :class="streakClass(statsOf(p).streak)">
                {{ streakLabel(statsOf(p).streak) }}
              </td>

              <td class="px-4 py-3 text-right font-semibold text-bronze-400">
                {{ eloOf(p) }}
              </td>

              <td class="px-4 py-3 text-right text-xs text-parchment-300 whitespace-nowrap">
                {{ formatDate(p.lastPlayedAt) }}
              </td>
            </tr>

            <tr v-if="!rows.length">
              <td colspan="9" class="px-4 py-10 text-center text-parchment-300">
                No hay jugadores que coincidan.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <p class="mt-3 text-xs text-parchment-300">
      Las partidas canceladas no cuentan. La racha muestra victorias (V) o derrotas (D) seguidas.
      Pulsa una columna para ordenar.
    </p>
  </AppLayout>
</template>
