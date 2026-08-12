<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3'
import AppLayout from '~/layouts/AppLayout.vue'

interface HistoryEntry {
  gameNumber: number
  mode: 'solo' | 'team'
  map: string
  won: boolean
  eloChange: number | null
}

interface ModeStats {
  games: number
  wins: number
  losses: number
}

defineProps<{
  profile: {
    userId: string
    displayName: string
    avatar: string | null
    profileUrl: string | null
    eloSolo: number
    eloTeam: number
  }
  history: HistoryEntry[]
  stats: { solo: ModeStats; team: ModeStats }
}>()

function winRate(stats: ModeStats) {
  if (!stats.games) return '—'
  return `${Math.round((stats.wins / stats.games) * 100)}%`
}
</script>

<template>
  <Head :title="profile.displayName" />

  <AppLayout>
    <div class="aoe-panel px-6 py-5">
      <header class="flex items-center gap-4 border-b border-stone-700 pb-5">
        <img
          v-if="profile.avatar"
          :src="profile.avatar"
          alt=""
          class="h-16 w-16 rounded-sm border-2 border-bronze-500"
        />
        <div>
          <h1 class="font-heading text-3xl text-bronze-400">{{ profile.displayName }}</h1>
          <a
            v-if="profile.profileUrl"
            :href="profile.profileUrl"
            target="_blank"
            rel="noopener"
            class="text-sm text-parchment-300 underline hover:text-bronze-400"
          >
            Perfil de Steam
          </a>
        </div>
      </header>

      <div class="mt-5 grid gap-4 sm:grid-cols-2">
        <div
          v-for="mode in [
            { key: 'solo' as const, label: '1v1', elo: profile.eloSolo },
            { key: 'team' as const, label: 'Equipos', elo: profile.eloTeam },
          ]"
          :key="mode.key"
          class="rounded-sm border border-stone-700 px-4 py-3"
        >
          <p class="font-heading text-lg text-parchment-100">{{ mode.label }}</p>
          <p class="mt-1 font-heading text-3xl text-bronze-400">{{ mode.elo }}</p>
          <p class="mt-2 text-sm text-parchment-300">
            {{ stats[mode.key].games }} partidas · {{ stats[mode.key].wins }}V
            {{ stats[mode.key].losses }}D · {{ winRate(stats[mode.key]) }}
          </p>
        </div>
      </div>

      <h2 class="mt-8 font-heading text-xl text-bronze-400">Historial</h2>

      <table class="mt-3 w-full text-sm">
        <thead>
          <tr class="text-left text-parchment-300">
            <th class="w-20 py-2 font-medium">#</th>
            <th class="py-2 font-medium">Mapa</th>
            <th class="w-24 py-2 font-medium">Modo</th>
            <th class="w-24 py-2 font-medium">Resultado</th>
            <th class="w-20 py-2 text-right font-medium">ELO</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in history" :key="entry.gameNumber" class="border-t border-stone-700">
            <td class="py-2">
              <Link :href="`/matches/${entry.gameNumber}`" class="text-parchment-300 hover:text-bronze-400">
                #{{ entry.gameNumber }}
              </Link>
            </td>
            <td class="py-2 text-parchment-100">{{ entry.map }}</td>
            <td class="py-2 text-parchment-300">{{ entry.mode === 'solo' ? '1v1' : 'Equipos' }}</td>
            <td class="py-2" :class="entry.won ? 'text-forest-500' : 'text-danger-500'">
              {{ entry.won ? 'Victoria' : 'Derrota' }}
            </td>
            <td class="py-2 text-right" :class="(entry.eloChange ?? 0) >= 0 ? 'text-forest-500' : 'text-danger-500'">
              <template v-if="entry.eloChange !== null">
                {{ entry.eloChange >= 0 ? '+' : '' }}{{ entry.eloChange }}
              </template>
              <template v-else>—</template>
            </td>
          </tr>

          <tr v-if="!history.length">
            <td colspan="5" class="py-8 text-center text-parchment-300">
              Todavía no jugó ninguna partida.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AppLayout>
</template>
