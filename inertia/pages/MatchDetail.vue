<script setup lang="ts">
import { Head, Link, router, usePage } from '@inertiajs/vue3'
import { Transmit } from '@adonisjs/transmit-client'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'
import RoomConfigCard from '~/components/RoomConfigCard.vue'
import LobbyBrowser from '~/components/LobbyBrowser.vue'
import type { RoomConfig } from '~/components/RoomConfigCard.vue'
import { playDefeat } from '~/lib/sound'

interface MatchPlayer {
  userId: string
  name: string
  elo: number | null
  eloChange: number | null
  colorNumber: number | null
  colorName: string | null
  colorHex: string | null
  civ: string | null
  civScore: number | null
  civAlt: string | null
  civAltScore: number | null
}

const props = defineProps<{
  match: {
    gameNumber: number
    map: string
    status: 'ongoing' | 'completed' | 'reverted'
    winner: number | null
    team1: MatchPlayer[]
    team2: MatchPlayer[]
    createdAt: string
    isTest: boolean
    roomConfig: RoomConfig
  }
  canReport: boolean
  /** La partida ya terminó: hay post-partida que mirar. */
  hasStats: boolean
}>()

const format = computed(() => `${props.match.team1.length}v${props.match.team2.length}`)

// Las imagenes viven en public/maps con el nombre del mapa en minusculas y sin
// espacios: "African Clearing" -> africanclearing.png (convencion del bot).
const mapImage = computed(() => `/maps/${props.match.map.toLowerCase().replace(/ /g, '')}.png`)

// Si un mapa nuevo no trae imagen, se oculta el recuadro en vez de dejar el
// icono de imagen rota.
const imageFailed = ref(false)

const teams = computed(() => [
  { number: 1, players: props.match.team1 },
  { number: 2, players: props.match.team2 },
])

function teamRating(players: MatchPlayer[]) {
  const known = players.filter((p) => p.elo !== null)
  if (!known.length) return null
  return known.reduce((total, p) => total + (p.elo ?? 0), 0)
}

/** Alguna civ asignada: las partidas viejas del bot no traen. */
const hasCivs = computed(() =>
  [...props.match.team1, ...props.match.team2].some((p) => p.civ !== null)
)

const statusLabel = computed(() => {
  if (props.match.status === 'ongoing') return 'En curso'
  if (props.match.winner === 0) return 'Cancelada'
  return 'Terminada'
})

const createdAtLabel = computed(() =>
  new Date(props.match.createdAt).toLocaleString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
)

const page = usePage()
const me = computed(() => page.props.player as { userId: string } | null)

/** En que equipo juega quien esta mirando, o null si no es de la partida. */
const myTeam = computed<number | null>(() => {
  const userId = me.value?.userId
  if (!userId) return null

  if (props.match.team1.some((p) => p.userId === userId)) return 1
  if (props.match.team2.some((p) => p.userId === userId)) return 2
  return null
})

let transmit: Transmit | null = null
let unsubscribe: (() => void) | null = null

/**
 * Partidas cuyo resultado ya se atendio en esta pestaña.
 *
 * Vive fuera del componente a proposito: si por lo que sea llegaran a existir
 * dos instancias de la pagina a la vez (pasa con el hot reload en desarrollo),
 * cada una tendria su propia bandera y el sonido se escucharia doble.
 */
const handledMatches = new Set<number>()

function onReported(winner: number) {
  if (handledMatches.has(props.match.gameNumber)) return
  handledMatches.add(props.match.gameNumber)

  // Una partida cancelada (winner 0) no la pierde nadie: nada de sonido.
  if ((winner === 1 || winner === 2) && myTeam.value !== null && myTeam.value !== winner) {
    void playDefeat(Boolean(page.props.hasDefeatSound))
  }

  router.reload({ preserveScroll: true })
}

onMounted(async () => {
  transmit = new Transmit({ baseUrl: window.location.origin })

  const subscription = transmit.subscription(`match/${props.match.gameNumber}`)
  await subscription.create()

  unsubscribe = subscription.onMessage<{ winner: number }>((message) => {
    onReported(message.winner)
  })
})

onBeforeUnmount(() => {
  unsubscribe?.()
  transmit?.close()
})

const reporting = ref(false)

function report(winner: number) {
  reporting.value = true
  router.post(
    `/matches/${props.match.gameNumber}/report`,
    { winner },
    { preserveScroll: true, onFinish: () => (reporting.value = false) }
  )
}
</script>

<template>
  <Head :title="`Partida #${match.gameNumber}`" />

  <AppLayout>
    <!-- Cabecera -->
    <header class="aoe-panel overflow-hidden">
      <div class="chile-stripe" />

      <div class="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <p class="aoe-label">Partida de la liga</p>
          <h1 class="font-heading text-3xl text-bronze-400">
            #{{ match.gameNumber }}
            <span class="text-parchment-100">{{ format }}</span>
          </h1>
          <p class="mt-1 text-sm text-parchment-300">{{ match.map }} · {{ createdAtLabel }}</p>
        </div>

        <div class="flex items-center gap-2">
          <span
            v-if="match.isTest"
            class="rounded-sm border border-stone-700 px-2.5 py-1 text-xs text-parchment-300"
            title="Partida entre usuarios de prueba: no toca el ELO ni queda en el historial."
          >
            Partida de prueba
          </span>
          <span
            class="rounded-sm border px-3 py-1 font-heading text-sm"
            :class="
              match.status === 'ongoing'
                ? 'border-bronze-500 bg-bronze-500/10 text-bronze-400'
                : 'border-stone-700 text-parchment-300'
            "
          >
            {{ statusLabel }}
          </span>
        </div>
      </div>
    </header>

    <div class="mt-5 grid gap-5 lg:grid-cols-3">
      <!-- Equipos -->
      <div class="space-y-4 lg:col-span-2">
        <section
          v-for="team in teams"
          :key="team.number"
          class="aoe-panel overflow-hidden"
          :class="match.winner === team.number ? 'border-bronze-400' : ''"
        >
          <header
            class="flex items-center justify-between border-b border-stone-700 bg-stone-900/40 px-5 py-3"
          >
            <div class="flex items-center gap-3">
              <h2 class="font-heading text-xl text-parchment-100">Equipo {{ team.number }}</h2>

              <!-- Los colores del equipo, de un vistazo. -->
              <div class="flex gap-1">
                <span
                  v-for="p in team.players"
                  :key="`dot-${p.userId}`"
                  class="h-2.5 w-2.5 rounded-full border border-black/40"
                  :style="{ backgroundColor: p.colorHex ?? '#57534e' }"
                  :title="p.colorName ?? ''"
                />
              </div>

              <span
                v-if="match.winner === team.number"
                class="rounded-sm bg-bronze-500 px-2 py-0.5 font-heading text-xs text-stone-900"
              >
                GANADOR
              </span>
            </div>

            <div v-if="teamRating(team.players) !== null" class="text-right">
              <p class="aoe-label">ELO total</p>
              <p class="font-heading text-bronze-400">{{ teamRating(team.players) }}</p>
            </div>
          </header>

          <ul class="divide-y divide-stone-700/60">
            <li
              v-for="p in team.players"
              :key="p.userId"
              class="flex items-center gap-3 px-4 py-3"
            >
              <!-- Color de AoE2: el numero es el que se ve en la sala. -->
              <span
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-black/40 font-heading text-sm text-white shadow-inner"
                :style="{ backgroundColor: p.colorHex ?? '#57534e' }"
                :title="p.colorName ? `Color ${p.colorNumber}: ${p.colorName}` : 'Sin color'"
              >
                {{ p.colorNumber ?? '?' }}
              </span>

              <div class="min-w-0 flex-1">
                <Link
                  :href="`/players/${p.userId}`"
                  class="block truncate text-parchment-100 hover:text-bronze-400"
                >
                  {{ p.name }}
                </Link>
                <p v-if="p.colorName" class="text-xs text-parchment-300">{{ p.colorName }}</p>
              </div>

              <div v-if="p.civ" class="hidden w-36 shrink-0 sm:block">
                <p class="truncate font-heading text-sm text-parchment-100">
                  {{ p.civ }}
                  <span class="text-xs font-normal text-parchment-300">{{ p.civScore }}</span>
                </p>
                <p v-if="p.civAlt && p.civAlt !== p.civ" class="truncate text-xs text-parchment-300">
                  o {{ p.civAlt }}
                  <span class="opacity-70">{{ p.civAltScore }}</span>
                </p>
              </div>

              <div class="w-20 shrink-0 text-right">
                <p class="font-heading text-bronze-400">{{ p.elo ?? '—' }}</p>
                <p
                  v-if="p.eloChange !== null"
                  class="text-xs"
                  :class="p.eloChange >= 0 ? 'text-forest-500' : 'text-danger-500'"
                >
                  {{ p.eloChange >= 0 ? '+' : '' }}{{ p.eloChange }}
                </p>
              </div>
            </li>
          </ul>

          <!-- En movil la civ no cabe en la fila: va como pie del equipo. -->
          <div v-if="hasCivs" class="border-t border-stone-700/60 px-4 py-2 sm:hidden">
            <p class="aoe-label">Civilizaciones</p>
            <p class="mt-1 text-xs text-parchment-200">
              <span v-for="(p, index) in team.players" :key="`civ-${p.userId}`">
                {{ index ? ' · ' : '' }}{{ p.name }}: {{ p.civ ?? '—' }}
              </span>
            </p>
          </div>
        </section>

        <p v-if="hasCivs" class="text-xs text-parchment-300">
          Las civilizaciones se reparten según el mapa: al equipo con menos ELO le tocan las
          mejor calificadas para emparejar la partida. La segunda es una alternativa de fuerza
          equivalente, por si la principal no acomoda.
        </p>
      </div>

      <!-- Mapa y ajustes de la sala -->
      <div class="space-y-4">
        <figure v-if="!imageFailed" class="aoe-panel overflow-hidden">
          <!-- Sin loading="lazy" a proposito: con object-contain la imagen parte
               con alto 0, el navegador la cree fuera de pantalla y no la pide
               nunca. Ademas es el contenido principal de la pagina. -->
          <img
            :src="mapImage"
            :alt="`Mapa ${match.map}`"
            class="h-52 w-full bg-stone-900 object-cover"
            @error="imageFailed = true"
          />
          <figcaption class="border-t border-bronze-600/40 bg-stone-900/60 px-3 py-2 text-center">
            <p class="aoe-label">Mapa</p>
            <p class="font-heading text-bronze-400">{{ match.map }}</p>
          </figcaption>
        </figure>

        <RoomConfigCard :config="match.roomConfig" :format="format" />

        <LobbyBrowser v-if="match.status === 'ongoing'" />
      </div>
    </div>

    <!-- Reporte -->
    <section v-if="canReport" class="aoe-panel mt-5 px-6 py-5">
      <h3 class="aoe-section-title">Reportar resultado</h3>
      <p class="mt-2 text-sm text-parchment-300">
        Cualquier jugador de la partida puede reportar. Al confirmar, el equipo ganador suma
        15 puntos por jugador y el perdedor resta 15.
      </p>

      <div class="mt-4 flex flex-wrap gap-3">
        <button type="button" class="aoe-button" :disabled="reporting" @click="report(1)">
          Ganó equipo 1
        </button>
        <button type="button" class="aoe-button" :disabled="reporting" @click="report(2)">
          Ganó equipo 2
        </button>
        <button
          type="button"
          class="aoe-button-outline"
          :disabled="reporting"
          @click="report(0)"
        >
          Cancelar partida
        </button>
      </div>
    </section>

    <!-- Post-partida. Aparece en cuanto hay resultado: es lo que queda para
         mirar cuando el panel de reporte ya desaparecio. -->
    <section
      v-if="hasStats"
      class="aoe-panel mt-5 flex flex-wrap items-center justify-between gap-4 px-6 py-5"
    >
      <div>
        <h3 class="aoe-section-title">Estadísticas de la partida</h3>
        <p class="mt-2 text-sm text-parchment-300">
          Cómo llegaba cada uno, el cara a cara entre los dos equipos y qué tan parejo
          resultó el cruce.
        </p>
      </div>

      <Link :href="`/matches/${match.gameNumber}/stats`" class="aoe-button">
        Ver estadísticas
      </Link>
    </section>
  </AppLayout>
</template>
