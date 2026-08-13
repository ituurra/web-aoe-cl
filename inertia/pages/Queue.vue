<script setup lang="ts">
import { Head, Link, router, usePage } from '@inertiajs/vue3'
import { Transmit } from '@adonisjs/transmit-client'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'

interface QueuedPlayer {
  userId: string
  displayName: string
  avatar: string | null
  elo: number
}

interface QueueState {
  solo: QueuedPlayer[]
  team: QueuedPlayer[]
  canStart: { solo: boolean; team: boolean }
}

const props = defineProps<{
  queue: QueueState
  ongoingMatch: { gameNumber: number; map: string } | null
}>()

const page = usePage()
const me = computed(() => page.props.player as any)

const queue = ref(props.queue)
watch(
  () => props.queue,
  (value) => (queue.value = value)
)

let transmit: Transmit | null = null
let unsubscribe: (() => void) | null = null

const MODES = [
  {
    key: 'solo' as const,
    title: '1v1',
    hint: 'Se lanza con 2 jugadores',
    slots: 2,
    startLabel: 'GO 1v1',
  },
  {
    key: 'team' as const,
    title: 'Equipos',
    hint: 'Se lanza con 4 (2v2), 6 (3v3) u 8 (4v4)',
    slots: 8,
    startLabel: '14!',
  },
]

function isQueuedIn(mode: 'solo' | 'team') {
  return queue.value[mode].some((p) => p.userId === me.value?.userId)
}

const isQueuedAnywhere = computed(() => isQueuedIn('solo') || isQueuedIn('team'))

function join(mode: 'solo' | 'team') {
  router.post(`/queue/${mode}/join`, {}, { preserveScroll: true })
}

function leave(mode: 'solo' | 'team') {
  router.post(`/queue/${mode}/leave`, {}, { preserveScroll: true })
}

function start(mode: 'solo' | 'team') {
  router.post(`/queue/${mode}/start`, {}, { preserveScroll: true })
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
      class="aoe-panel mb-6 flex items-center justify-between px-5 py-4"
    >
      <div>
        <p class="font-heading text-bronze-400">Tienes una partida en curso</p>
        <p class="text-sm text-parchment-300">
          Partida #{{ ongoingMatch.gameNumber }} — {{ ongoingMatch.map }}
        </p>
      </div>
      <Link :href="`/matches/${ongoingMatch.gameNumber}`" class="aoe-button">Ir a la partida</Link>
    </div>

    <div class="grid gap-6 md:grid-cols-2">
      <section v-for="mode in MODES" :key="mode.key" class="aoe-panel flex flex-col px-5 py-5">
        <header class="flex items-baseline justify-between border-b border-stone-700 pb-3">
          <h2 class="font-heading text-2xl text-bronze-400">{{ mode.title }}</h2>
          <span class="text-sm text-parchment-300">
            {{ queue[mode.key].length }} / {{ mode.slots }}
          </span>
        </header>

        <p class="mt-2 text-xs text-parchment-300">{{ mode.hint }}</p>

        <ul class="mt-4 flex-1 space-y-2">
          <li
            v-for="entry in queue[mode.key]"
            :key="entry.userId"
            class="flex items-center gap-3 rounded-sm border border-stone-700 bg-stone-900 px-3 py-2"
            :class="entry.userId === me?.userId ? 'border-bronze-500' : ''"
          >
            <img
              v-if="entry.avatar"
              :src="entry.avatar"
              alt=""
              class="h-7 w-7 rounded-sm border border-stone-700"
            />
            <span class="flex-1 text-sm text-parchment-100">{{ entry.displayName }}</span>
            <span class="font-heading text-sm text-bronze-400">{{ entry.elo }}</span>
          </li>

          <li v-if="!queue[mode.key].length" class="py-6 text-center text-sm text-parchment-300">
            Nadie en la cola todavía.
          </li>
        </ul>

        <div class="mt-4 space-y-2">
          <button
            v-if="isQueuedIn(mode.key)"
            type="button"
            class="aoe-button w-full text-lg"
            :disabled="!queue.canStart[mode.key]"
            @click="start(mode.key)"
          >
            {{ mode.startLabel }}
          </button>

          <p
            v-if="isQueuedIn(mode.key) && !queue.canStart[mode.key]"
            class="text-center text-xs text-parchment-300"
          >
            Faltan jugadores para poder lanzar.
          </p>

          <button
            v-if="isQueuedIn(mode.key)"
            type="button"
            class="aoe-button-outline w-full"
            @click="leave(mode.key)"
          >
            Salir de la cola
          </button>
          <button
            v-else
            type="button"
            class="aoe-button w-full"
            :disabled="isQueuedAnywhere"
            @click="join(mode.key)"
          >
            Entrar a la cola
          </button>
        </div>
      </section>
    </div>
  </AppLayout>
</template>
