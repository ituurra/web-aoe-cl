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
  team: QueuedPlayer[]
  canStart: boolean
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

function isQueued() {
  return queue.value.team.some((p) => p.userId === me.value?.userId)
}

const isQueuedAny = computed(() => isQueued())

function join() {
  router.post('/queue/team/join', {}, { preserveScroll: true })
}

function leave() {
  router.post('/queue/team/leave', {}, { preserveScroll: true })
}

function start() {
  router.post('/queue/team/start', {}, { preserveScroll: true })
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

    <section class="aoe-panel flex flex-col px-5 py-5">
      <header class="flex items-baseline justify-between border-b border-stone-700 pb-3">
        <h2 class="font-heading text-2xl text-bronze-400">Equipos</h2>
        <span class="text-sm text-parchment-300">
          {{ queue.team.length }} / 8
        </span>
      </header>

      <p class="mt-2 text-xs text-parchment-300">
        Se lanza con 4 (2v2), 6 (3v3) u 8 (4v4).
      </p>

      <ul class="mt-4 flex-1 space-y-2">
        <li
          v-for="entry in queue.team"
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

        <li v-if="!queue.team.length" class="py-6 text-center text-sm text-parchment-300">
          Nadie en la cola todavía.
        </li>
      </ul>

      <div class="mt-4 space-y-2">
        <button
          v-if="isQueued()"
          type="button"
          class="aoe-button w-full text-lg"
          :disabled="!queue.canStart"
          @click="start"
        >
          14!
        </button>

        <p v-if="isQueued() && !queue.canStart" class="text-center text-xs text-parchment-300">
          Faltan jugadores para poder lanzar.
        </p>

        <button
          v-if="isQueued()"
          type="button"
          class="aoe-button-outline w-full"
          @click="leave"
        >
          Salir de la cola
        </button>
        <button
          v-else
          type="button"
          class="aoe-button w-full"
          :disabled="isQueuedAny"
          @click="join"
        >
          Entrar a la cola
        </button>
      </div>
    </section>
  </AppLayout>
</template>
