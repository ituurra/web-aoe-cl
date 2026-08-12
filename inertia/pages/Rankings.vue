<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3'
import { ref } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'

interface RankedPlayer {
  position: number
  userId: string
  displayName: string
  avatar: string | null
  elo: number
}

defineProps<{ solo: RankedPlayer[]; team: RankedPlayer[] }>()

const tab = ref<'solo' | 'team'>('solo')

const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' }
</script>

<template>
  <Head title="Clasificación" />

  <AppLayout>
    <div class="aoe-panel px-6 py-5">
      <h1 class="font-heading text-3xl text-bronze-400">Clasificación</h1>

      <div class="mt-4 flex gap-2 border-b border-stone-700">
        <button
          v-for="option in [
            { key: 'solo' as const, label: '1v1' },
            { key: 'team' as const, label: 'Equipos' },
          ]"
          :key="option.key"
          type="button"
          class="-mb-px border-b-2 px-4 py-2 font-heading transition"
          :class="
            tab === option.key
              ? 'border-bronze-500 text-bronze-400'
              : 'border-transparent text-parchment-300 hover:text-parchment-100'
          "
          @click="tab = option.key"
        >
          {{ option.label }}
        </button>
      </div>

      <table class="mt-4 w-full text-sm">
        <thead>
          <tr class="text-left text-parchment-300">
            <th class="w-16 py-2 font-medium">#</th>
            <th class="py-2 font-medium">Jugador</th>
            <th class="w-24 py-2 text-right font-medium">ELO</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="entry in tab === 'solo' ? solo : team"
            :key="entry.userId"
            class="border-t border-stone-700"
          >
            <td class="py-2 text-parchment-300">
              {{ MEDALS[entry.position] ?? entry.position }}
            </td>
            <td class="py-2">
              <Link
                :href="`/players/${entry.userId}`"
                class="flex items-center gap-2 text-parchment-100 hover:text-bronze-400"
              >
                <img
                  v-if="entry.avatar"
                  :src="entry.avatar"
                  alt=""
                  class="h-6 w-6 rounded-sm border border-stone-700"
                />
                {{ entry.displayName }}
              </Link>
            </td>
            <td class="py-2 text-right font-heading text-bronze-400">{{ entry.elo }}</td>
          </tr>

          <tr v-if="!(tab === 'solo' ? solo : team).length">
            <td colspan="3" class="py-8 text-center text-parchment-300">
              Todavía no hay jugadores registrados.
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AppLayout>
</template>
