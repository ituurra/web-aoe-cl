<script setup lang="ts">
import { Head, Link, router } from '@inertiajs/vue3'
import AdminLayout from '~/layouts/AdminLayout.vue'

interface AdminMatch {
  gameNumber: number
  format: string
  map: string
  status: 'ongoing' | 'completed' | 'reverted'
  winner: number | null
  team1: string[]
  team2: string[]
}

defineProps<{ matches: AdminMatch[] }>()

function fixResult(gameNumber: number, winner: number) {
  router.post(`/admin/matches/${gameNumber}/fix`, { winner }, { preserveScroll: true })
}

function reopen(gameNumber: number) {
  router.post(`/admin/matches/${gameNumber}/reopen`, {}, { preserveScroll: true })
}
</script>

<template>
  <Head title="Admin · Partidas" />

  <AdminLayout>
    <div class="aoe-panel px-6 py-5">
      <h1 class="font-heading text-2xl text-bronze-400">Partidas</h1>
      <p class="mt-1 text-sm text-parchment-300">
        Corregir un resultado revierte los cambios de ELO guardados y aplica el nuevo.
      </p>

      <table class="mt-5 w-full text-sm">
        <thead>
          <tr class="text-left text-parchment-300">
            <th class="w-20 py-2 font-medium">#</th>
            <th class="py-2 font-medium">Equipos</th>
            <th class="w-24 py-2 font-medium">Formato</th>
            <th class="w-32 py-2 font-medium">Mapa</th>
            <th class="w-28 py-2 font-medium">Estado</th>
            <th class="w-56 py-2 font-medium">Corregir</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="match in matches" :key="match.gameNumber" class="border-t border-stone-700">
            <td class="py-2">
              <Link
                :href="`/matches/${match.gameNumber}`"
                class="text-parchment-300 hover:text-bronze-400"
              >
                #{{ match.gameNumber }}
              </Link>
            </td>

            <td class="py-2">
              <div class="flex flex-col gap-0.5 text-xs">
                <span :class="match.winner === 1 ? 'text-bronze-400' : 'text-team-blue'">
                  {{ match.team1.join(', ') }}
                </span>
                <span :class="match.winner === 2 ? 'text-bronze-400' : 'text-team-red'">
                  {{ match.team2.join(', ') }}
                </span>
              </div>
            </td>

            <td class="py-2 text-parchment-300">{{ match.format }}</td>
            <td class="py-2 text-parchment-100">{{ match.map }}</td>

            <td class="py-2 text-parchment-300">
              <template v-if="match.status === 'ongoing'">En curso</template>
              <template v-else-if="match.winner === 0">Cancelada</template>
              <template v-else>Ganó equipo {{ match.winner }}</template>
            </td>

            <td class="py-2">
              <div v-if="match.status === 'completed'" class="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  class="text-team-blue hover:underline"
                  @click="fixResult(match.gameNumber, 1)"
                >
                  Ganó 1
                </button>
                <button
                  type="button"
                  class="text-team-red hover:underline"
                  @click="fixResult(match.gameNumber, 2)"
                >
                  Ganó 2
                </button>
                <button
                  type="button"
                  class="text-parchment-300 hover:underline"
                  @click="fixResult(match.gameNumber, 0)"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  class="text-bronze-400 hover:underline"
                  @click="reopen(match.gameNumber)"
                >
                  Reabrir
                </button>
              </div>
              <span v-else class="text-xs text-parchment-300">—</span>
            </td>
          </tr>

          <tr v-if="!matches.length">
            <td colspan="6" class="py-8 text-center text-parchment-300">
              Todavía no hay partidas.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminLayout>
</template>
