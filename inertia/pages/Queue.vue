<script setup lang="ts">
import { Head, Link, router, usePage } from '@inertiajs/vue3'
import { Transmit } from '@adonisjs/transmit-client'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'
import RoomConfigCard from '~/components/RoomConfigCard.vue'
import type { RoomConfig } from '~/components/RoomConfigCard.vue'

interface QueuedPlayer {
  userId: string
  displayName: string
  avatar: string | null
  elo: number
}

interface QueueState {
  team: QueuedPlayer[]
  canStart: boolean
}

const props = defineProps<{
  queue: QueueState
  roomConfig: RoomConfig
  ongoingMatch: { gameNumber: number; map: string } | null
}>()

const page = usePage()
const me = computed(() => page.props.player as any)

const queue = ref(props.queue)
watch(
  () => props.queue,
  (value) => (queue.value = value)
)

const CAP = 8

const isQueued = computed(() => queue.value.team.some((p) => p.userId === me.value?.userId))

/** 4 = 2v2, 6 = 3v3, 8 = 4v4. */
const format = computed(() =>
  queue.value.canStart ? `${queue.value.team.length / 2}v${queue.value.team.length / 2}` : null
)

const averageElo = computed(() => {
  const team = queue.value.team
  if (!team.length) return null
  return Math.round(team.reduce((total, p) => total + p.elo, 0) / team.length)
})

/** Huecos que faltan para dibujar la cola completa aunque este a medias. */
const emptySlots = computed(() => Math.max(0, CAP - queue.value.team.length))

let transmit: Transmit | null = null
let unsubscribe: (() => void) | null = null

function join() {
  router.post('/queue/join', {}, { preserveScroll: true })
}

function leave() {
  router.post('/queue/leave', {}, { preserveScroll: true })
}

function kick(userId: string) {
  router.post('/admin/players/kick', { userId }, { preserveScroll: true })
}

function start() {
  router.post('/queue/start', {}, { preserveScroll: true })
}

onMounted(async () => {
  transmit = new Transmit({ baseUrl: window.location.origin })
  const subscription = transmit.subscription('queue')
  await subscription.create()

  unsubscribe = subscription.onMessage<{
    state?: QueueState
    matchStarted?: { gameNumber: number; playerIds: string[] }
  }>((message) => {
    if (message.state) {
      queue.value = message.state
    }

    if (message.matchStarted?.playerIds.includes(me.value?.userId)) {
      router.visit(`/matches/${message.matchStarted.gameNumber}`)
    }
  })
})

onBeforeUnmount(() => {
  unsubscribe?.()
  transmit?.close()
})
</script>

<template>
  <Head title="Cola" />

  <AppLayout>
    <div
      v-if="ongoingMatch"
      class="aoe-panel mb-5 flex flex-wrap items-center justify-between gap-3 px-5 py-4"
    >
      <div>
        <p class="font-heading text-bronze-400">Tienes una partida en curso</p>
        <p class="text-sm text-parchment-300">
          Partida #{{ ongoingMatch.gameNumber }} — {{ ongoingMatch.map }}
        </p>
      </div>
      <Link :href="`/matches/${ongoingMatch.gameNumber}`" class="aoe-button">Ir a la partida</Link>
    </div>

    <div class="grid gap-5 lg:grid-cols-3">
      <!-- Cola -->
      <section class="aoe-panel flex flex-col overflow-hidden lg:col-span-2">
        <header
          class="flex flex-wrap items-center justify-between gap-3 border-b border-stone-700 bg-stone-900/40 px-5 py-4"
        >
          <div>
            <h1 class="font-heading text-2xl text-bronze-400">Cola de equipos</h1>
            <p class="mt-0.5 text-sm text-parchment-300">
              Se lanza con 4 (2v2), 6 (3v3) u 8 (4v4).
            </p>
          </div>

          <div class="flex items-center gap-5 text-right">
            <div v-if="averageElo !== null">
              <p class="aoe-label">ELO promedio</p>
              <p class="font-heading text-parchment-100">{{ averageElo }}</p>
            </div>
            <div>
              <p class="aoe-label">En cola</p>
              <p class="font-heading text-xl text-bronze-400">
                {{ queue.team.length }}<span class="text-parchment-300">/{{ CAP }}</span>
              </p>
            </div>
          </div>
        </header>

        <ul class="flex-1 divide-y divide-stone-700/60">
          <li
            v-for="(entry, index) in queue.team"
            :key="entry.userId"
            class="flex items-center gap-3 px-4 py-2.5"
            :class="entry.userId === me?.userId ? 'bg-bronze-500/5' : ''"
          >
            <span class="w-5 text-center font-heading text-sm text-parchment-300">
              {{ index + 1 }}
            </span>
            <img
              v-if="entry.avatar"
              :src="entry.avatar"
              alt=""
              class="h-8 w-8 rounded-sm border border-stone-700"
            />
            <span v-else class="h-8 w-8 rounded-sm border border-stone-700 bg-stone-900" />

            <span class="min-w-0 flex-1 truncate text-parchment-100">
              {{ entry.displayName }}
              <span v-if="entry.userId === me?.userId" class="text-xs text-bronze-400">(tú)</span>
            </span>

            <span class="font-heading text-sm text-bronze-400">{{ entry.elo }}</span>

            <button
              v-if="me?.isAdmin && entry.userId !== me?.userId"
              type="button"
              class="aoe-button-outline px-2 py-1 text-xs"
              :aria-label="`Sacar a ${entry.displayName} de la cola`"
              @click="kick(entry.userId)"
            >
              &times;
            </button>
          </li>

          <!-- Huecos libres: se ve cuanta gente falta sin tener que contar. -->
          <li
            v-for="slot in emptySlots"
            :key="`empty-${slot}`"
            class="flex items-center gap-3 px-4 py-2.5 opacity-40"
          >
            <span class="w-5 text-center font-heading text-sm text-parchment-300">
              {{ queue.team.length + slot }}
            </span>
            <span class="h-8 w-8 rounded-sm border border-dashed border-stone-700" />
            <span class="flex-1 text-sm text-parchment-300">Libre</span>
          </li>
        </ul>

        <footer class="space-y-2 border-t border-stone-700 px-4 py-4">
          <button
            v-if="isQueued"
            type="button"
            class="aoe-button w-full text-lg"
            :disabled="!queue.canStart"
            @click="start"
          >
            14!
            <span v-if="format" class="font-normal">— lanzar {{ format }}</span>
          </button>

          <p v-if="isQueued && !queue.canStart" class="text-center text-xs text-parchment-300">
            Faltan jugadores para poder lanzar.
          </p>

          <button v-if="isQueued" type="button" class="aoe-button-outline w-full" @click="leave">
            Salir de la cola
          </button>
          <button v-else type="button" class="aoe-button w-full" @click="join">
            Entrar a la cola
          </button>
        </footer>
      </section>

      <!-- Ajustes con los que se creara la sala -->
      <div class="space-y-3">
        <RoomConfigCard :config="roomConfig" :format="format" />

        <p class="text-xs text-parchment-300">
          Los equipos, los colores y las civilizaciones se reparten al lanzar la partida.
        </p>
      </div>
    </div>
  </AppLayout>
</template>
