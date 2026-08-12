<script setup lang="ts">
import { Head, Link, router, usePage } from '@inertiajs/vue3'
import { computed, reactive } from 'vue'
import AdminLayout from '~/layouts/AdminLayout.vue'

interface AdminPlayer {
  userId: string
  displayName: string
  avatar: string | null
  eloSolo: number
  eloTeam: number
  isAdmin: boolean
  isTestUser: boolean
}

const props = defineProps<{
  players: AdminPlayer[]
  queue: {
    solo: Array<{ userId: string }>
    team: Array<{ userId: string }>
  }
}>()

const page = usePage()
const me = computed(() => page.props.player as any)

const edits = reactive<Record<string, { solo: number; team: number }>>(
  Object.fromEntries(props.players.map((p) => [p.userId, { solo: p.eloSolo, team: p.eloTeam }]))
)

const queuedIds = computed(
  () => new Set([...props.queue.solo, ...props.queue.team].map((p) => p.userId))
)

function setElo(userId: string, mode: 'solo' | 'team') {
  router.post('/admin/players/elo', { userId, mode, elo: edits[userId][mode] }, { preserveScroll: true })
}

function toggleAdmin(userId: string) {
  router.post('/admin/players/toggle-admin', { userId }, { preserveScroll: true })
}

function kick(userId: string) {
  router.post('/admin/players/kick', { userId }, { preserveScroll: true })
}
</script>

<template>
  <Head title="Admin · Jugadores" />

  <AdminLayout>
    <div class="aoe-panel px-6 py-5">
      <h1 class="font-heading text-2xl text-bronze-400">Jugadores</h1>
      <p class="mt-1 text-sm text-parchment-300">
        Ajusta el ELO de cada modo por separado. Un 1v1 nunca cambia el ELO de equipos.
      </p>

      <table class="mt-5 w-full text-sm">
        <thead>
          <tr class="text-left text-parchment-300">
            <th class="py-2 font-medium">Jugador</th>
            <th class="w-40 py-2 font-medium">ELO 1v1</th>
            <th class="w-40 py-2 font-medium">ELO Equipos</th>
            <th class="w-48 py-2 font-medium">Acciones</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in players" :key="p.userId" class="border-t border-stone-700">
            <td class="py-2">
              <Link
                :href="`/players/${p.userId}`"
                class="flex items-center gap-2 text-parchment-100 hover:text-bronze-400"
              >
                <img
                  v-if="p.avatar"
                  :src="p.avatar"
                  alt=""
                  class="h-6 w-6 rounded-sm border border-stone-700"
                />
                {{ p.displayName }}
              </Link>
              <div class="mt-0.5 flex gap-2 text-xs text-parchment-300">
                <span v-if="p.isAdmin" class="text-bronze-400">admin</span>
                <span v-if="p.isTestUser">prueba</span>
                <span v-if="queuedIds.has(p.userId)" class="text-forest-500">en cola</span>
              </div>
            </td>

            <td v-for="mode in ['solo', 'team'] as const" :key="mode" class="py-2">
              <div class="flex items-center gap-1">
                <input
                  v-model.number="edits[p.userId][mode]"
                  type="number"
                  class="aoe-input w-20 py-1"
                />
                <button
                  type="button"
                  class="text-xs text-bronze-400 hover:underline"
                  @click="setElo(p.userId, mode)"
                >
                  Guardar
                </button>
              </div>
            </td>

            <td class="py-2">
              <div class="flex flex-wrap gap-3 text-xs">
                <button
                  v-if="queuedIds.has(p.userId)"
                  type="button"
                  class="text-danger-500 hover:underline"
                  @click="kick(p.userId)"
                >
                  Sacar de cola
                </button>
                <button
                  v-if="p.userId !== me?.userId"
                  type="button"
                  class="text-parchment-300 hover:text-bronze-400 hover:underline"
                  @click="toggleAdmin(p.userId)"
                >
                  {{ p.isAdmin ? 'Quitar admin' : 'Hacer admin' }}
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminLayout>
</template>
