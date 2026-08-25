<script setup lang="ts">
import { Head, Link, router } from '@inertiajs/vue3'
import { computed, ref } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'
import SeriesChart from '~/components/SeriesChart.vue'

interface Tally {
  games: number
  wins: number
  losses: number
  winRate: number
}

interface PlayerReplayStats {
  civilization: string | null
  eapm: number | null
  apmSeries: number[]
  resourcesSeries: number[]
  objectsSeries: number[]
  units: Record<string, number>
  buildings: Record<string, number>
  techs: { name: string; at: number | null }[]
  feudalAt: number | null
  castleAt: number | null
  imperialAt: number | null
  feudalClickedAt: number | null
  castleClickedAt: number | null
  imperialClickedAt: number | null
  resignedAt: number | null
  winner: boolean
}

interface PlayerMatchStats {
  userId: string
  name: string
  team: 1 | 2
  won: boolean | null
  colorNumber: number | null
  colorName: string | null
  colorHex: string | null
  civ: string | null
  civScore: number | null
  eloBefore: number | null
  eloAfter: number | null
  eloChange: number | null
  before: {
    overall: Tally
    onMap: Tally
    withCiv: Tally
    vsOpponents: Tally
    withAllies: Tally
    streak: number
    recent: boolean[]
  }
  replay: PlayerReplayStats | null
}

interface TeamMatchStats {
  team: 1 | 2
  won: boolean | null
  players: PlayerMatchStats[]
  eloTotal: number | null
  eloAvg: number | null
  civAvg: number | null
}

const props = defineProps<{
  stats: {
    match: {
      gameNumber: number
      map: string
      format: string
      status: 'ongoing' | 'completed' | 'reverted'
      winner: number | null
      createdAt: string
      finishedAt: string | null
      isTest: boolean
      duration: number | null
      durationSource: 'replay' | 'report' | null
    }
    teams: [TeamMatchStats, TeamMatchStats]
    balance: {
      eloDiff: number | null
      favorite: 1 | 2 | null
      outcome: 'expected' | 'upset' | 'even' | null
      civDiff: number | null
    }
    mapContext: { name: string; timesPlayed: number }
    headToHead: Array<Array<{ games: number; wins: number; winRate: number }>>
    sameTeams: { games: number; team1Wins: number; team2Wins: number }
    sampleSize: number
    replay: {
      fileName: string
      parsedAt: string
      source: string
      completed: boolean
      map: string | null
      gameVersion: string | null
      apmBucketSeconds: number
      timeseriesSeconds: number[]
      chat: { at: number | null; player: number | null; name: string | null; message: string }[]
      winner: 1 | 2 | null
      unmatched: string[]
    } | null
  }
  /** Solo los administradores suben la repetición. */
  canUploadReplay: boolean
}>()

/** Los mismos dos colores de la partida: equipo 1 azul, equipo 2 rojo. */
const TEAM_HEX: Record<1 | 2, string> = { 1: '#3b6ea5', 2: '#a53b3b' }

const match = computed(() => props.stats.match)
const [team1, team2] = props.stats.teams

const cancelled = computed(() => match.value.winner === 0)

const dateLabel = computed(() =>
  new Date(match.value.createdAt).toLocaleString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
)

function pct(value: number) {
  return `${Math.round(value)}%`
}

/** "12-4" o un guion cuando no hay historial: un 0% inventado confunde. */
function record(t: Tally) {
  return t.games === 0 ? '—' : `${t.wins}-${t.losses}`
}

function streakLabel(streak: number) {
  if (streak === 0) return '—'
  return streak > 0 ? `${streak}V` : `${Math.abs(streak)}D`
}

function eloArrow(p: PlayerMatchStats) {
  if (p.eloBefore === null) return '—'
  if (p.eloAfter === null) return String(p.eloBefore)
  return `${p.eloBefore} → ${p.eloAfter}`
}

/** Reparto del ELO total entre los dos equipos, en porcentaje de la barra. */
const eloShare = computed(() => {
  if (team1.eloTotal === null || team2.eloTotal === null) return null

  const total = team1.eloTotal + team2.eloTotal
  if (total <= 0) return null

  return (team1.eloTotal / total) * 100
})

const outcomeLabel = computed(() => {
  if (cancelled.value) return 'Cancelada'
  if (match.value.status === 'ongoing') return 'En curso'

  switch (props.stats.balance.outcome) {
    case 'upset':
      return 'Sorpresa'
    case 'expected':
      return 'Ganó el favorito'
    case 'even':
      return 'Cruce parejo'
    default:
      return '—'
  }
})

const outcomeNote = computed(() => {
  const { eloDiff, favorite } = props.stats.balance
  if (eloDiff === null) return 'Sin ELO de referencia'
  if (favorite === null) return `Solo ${Math.abs(eloDiff)} puntos de diferencia`

  return `El equipo ${favorite} llegaba con ${Math.abs(eloDiff)} puntos más`
})

const durationLabel = computed(() =>
  match.value.duration === null ? '—' : `${match.value.duration} min`
)

const durationNote = computed(() => {
  if (match.value.durationSource === 'replay') return 'Duración real de la repetición'
  if (match.value.durationSource === 'report') return 'Desde el lanzamiento hasta el reporte'
  return 'Sin dato: la partida no se ha reportado'
})

const civNote = computed(() => {
  const diff = props.stats.balance.civDiff
  if (diff === null) return 'Esta partida no repartió civilizaciones'
  if (diff === 0) return 'Civilizaciones equivalentes'

  const favoured = diff > 0 ? 1 : 2
  return `Mejores civs para el equipo ${favoured}`
})

/** Segundos de partida -> "12:34". Guion si esa edad nunca llegó. */
function clock(seconds: number | null) {
  if (seconds === null) return '—'

  const minutes = Math.floor(seconds / 60)
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`
}

/**
 * Lo que tardó la transición de edad: desde que la pidió hasta que llegó.
 * Vacío si falta alguno de los dos datos.
 */
function transition(clickedAt: number | null | undefined, arrivedAt: number | null | undefined) {
  if (clickedAt === null || clickedAt === undefined) return ''
  if (arrivedAt === null || arrivedAt === undefined) return ''

  return `+${clock(arrivedAt - clickedAt)}`
}

/** Las entradas de un conteo, de más a menos. */
function topEntries(counts: Record<string, number>, limit: number) {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
}

const replay = computed(() => props.stats.replay)

/** Alguien de la partida tiene datos de la repetición cruzados por color. */
const hasReplayPlayers = computed(() =>
  [...team1.players, ...team2.players].some((p) => p.replay !== null)
)

/**
 * La repetición dice un ganador y el reporte dice otro. Es justo lo que
 * conviene mirar: el resultado se reporta a mano y puede estar mal.
 */
const winnerMismatch = computed(() => {
  const fromReplay = replay.value?.winner
  if (!fromReplay) return false

  const reported = match.value.winner
  return reported === 1 || reported === 2 ? fromReplay !== reported : false
})

/**
 * Las tres métricas que la repetición permite seguir en el tiempo.
 *
 * `apm` mide actividad, `objects` cuánto llegó a tener vivo cada uno (la curva
 * de crecimiento) y `resources` lo que tenía sin gastar, que delata al que
 * acumula en el banco en vez de invertir.
 */
type Metric = 'apm' | 'objects' | 'resources'

const METRICS: { key: Metric; label: string; unit: string; help: string }[] = [
  {
    key: 'apm',
    label: 'APM',
    unit: 'APM',
    help: 'Acciones por minuto: mide actividad, no eficacia — más de la mitad de las acciones de una partida son órdenes de movimiento. El promedio de cada curva coincide con el eAPM de la tabla.',
  },
  {
    key: 'objects',
    label: 'Crecimiento',
    unit: 'objetos',
    help: 'Todo lo que el jugador tenía vivo en cada momento: aldeanos, ejército y edificios juntos. Es la curva que mejor enseña quién se quedó atrás y cuándo.',
  },
  {
    key: 'resources',
    label: 'Recursos sin gastar',
    unit: 'recursos',
    help: 'Lo que tenía guardado en el banco. Cuanto más alto, más recursos parados: un pico sostenido suele ser señal de no estar invirtiendo.',
  },
]

const metric = ref<Metric>('apm')
const currentMetric = computed(() => METRICS.find((m) => m.key === metric.value)!)

function seriesOf(player: PlayerMatchStats, which: Metric = metric.value): number[] {
  if (!player.replay) return []

  if (which === 'apm') return player.replay.apmSeries ?? []
  if (which === 'objects') return player.replay.objectsSeries ?? []
  return player.replay.resourcesSeries ?? []
}

/** Jugadores con datos para la métrica elegida, en el orden de los equipos. */
const chartPlayers = computed(() =>
  [...team1.players, ...team2.players].filter((p) => seriesOf(p).length > 0)
)

/** Alguna métrica tiene datos: si no, no se muestra la sección. */
const hasCharts = computed(() =>
  METRICS.some((m) =>
    [...team1.players, ...team2.players].some((p) => seriesOf(p, m.key).length > 0)
  )
)

/**
 * Techo común del eje vertical de todos los gráficos: sin él, cada panel se
 * escalaría a su propio máximo y compararlos engañaría.
 */
const chartMax = computed(() => {
  const peak = Math.max(...chartPlayers.value.flatMap((p) => seriesOf(p)), 0)
  const step = peak > 500 ? 500 : peak > 100 ? 50 : 20

  return Math.max(step, Math.ceil(peak / step) * step)
})

/** Ventana del APM, que sí es regular: un valor por minuto. */
const chartStep = computed(() => replay.value?.apmBucketSeconds ?? 60)

/**
 * Instantes de cada punto. El APM va por minuto exacto; las series del juego se
 * graban a ritmo irregular, así que llevan sus propios tiempos.
 */
const chartTimes = computed(() =>
  metric.value === 'apm' ? null : (replay.value?.timeseriesSeconds ?? null)
)

/** El promedio solo tiene sentido para el APM; en un stock engaña. */
function averageOf(player: PlayerMatchStats) {
  return metric.value === 'apm' ? (player.replay?.eapm ?? null) : null
}

/** Punto bajo el puntero, compartido por todos los paneles. */
const chartHover = ref<number | null>(null)

/**
 * Cambia la métrica. Se olvida el punto marcado porque cada serie tiene su
 * propio ritmo: el mismo índice no cae en el mismo minuto.
 */
function selectMetric(key: Metric) {
  metric.value = key
  chartHover.value = null
}

/** Jugadores que se pudieron cruzar con la repetición. */
const replayPlayers = computed(() =>
  [...team1.players, ...team2.players].filter((p) => p.replay !== null)
)

/** Alguien llegó a pedir algo: las repeticiones viejas no traen esto. */
const hasBuildOrder = computed(() =>
  replayPlayers.value.some(
    (p) =>
      Object.keys(p.replay!.units ?? {}).length ||
      Object.keys(p.replay!.buildings ?? {}).length ||
      (p.replay!.techs ?? []).length
  )
)

function agesOf(player: PlayerMatchStats) {
  return [
    { label: 'F', at: player.replay?.feudalAt ?? null },
    { label: 'C', at: player.replay?.castleAt ?? null },
    { label: 'I', at: player.replay?.imperialAt ?? null },
  ]
}

const replayFile = ref<File | null>(null)
const uploading = ref(false)
const fetching = ref(false)

/**
 * Pide a la web que busque la repetición en las APIs del juego.
 *
 * Necesita que los jugadores tengan guardado su id de perfil de AoE2 en
 * /admin/players, y que el juego ya haya publicado el archivo: recién terminada
 * la partida todavía no está.
 */
function fetchReplay() {
  fetching.value = true
  router.post(
    `/matches/${match.value.gameNumber}/replay/fetch`,
    {},
    { preserveScroll: true, onFinish: () => (fetching.value = false) }
  )
}

function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement
  replayFile.value = input.files?.[0] ?? null
}

function uploadReplay() {
  if (!replayFile.value) return

  uploading.value = true
  router.post(
    `/matches/${match.value.gameNumber}/replay`,
    { replay: replayFile.value },
    {
      forceFormData: true,
      preserveScroll: true,
      onFinish: () => {
        uploading.value = false
        replayFile.value = null
      },
    }
  )
}

function removeReplay() {
  router.post(
    `/matches/${match.value.gameNumber}/replay/delete`,
    {},
    { preserveScroll: true }
  )
}

/**
 * Celda de la matriz de enfrentamientos: verde si el jugador de la fila gana la
 * mayoria de los cruces, rojo si los pierde. El gris del medio es el 50%.
 */
function cellStyle(cell: { games: number; winRate: number }) {
  if (cell.games === 0) return { backgroundColor: 'transparent' }

  const intensity = Math.min(Math.abs(cell.winRate - 50) / 50, 1)
  const hex = cell.winRate >= 50 ? '76, 122, 63' : '178, 59, 59'

  return { backgroundColor: `rgba(${hex}, ${0.15 + intensity * 0.55})` }
}
</script>

<template>
  <Head :title="`Estadísticas · Partida #${match.gameNumber}`" />

  <AppLayout>
    <!-- Cabecera -->
    <header class="aoe-panel overflow-hidden">
      <div class="chile-stripe" />

      <div class="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <p class="aoe-label">Estadísticas de la partida</p>
          <h1 class="font-heading text-3xl text-bronze-400">
            #{{ match.gameNumber }}
            <span class="text-parchment-100">{{ match.format }}</span>
          </h1>
          <p class="mt-1 text-sm text-parchment-300">{{ match.map }} · {{ dateLabel }}</p>
        </div>

        <Link :href="`/matches/${match.gameNumber}`" class="aoe-button-outline">
          Volver a la partida
        </Link>
      </div>
    </header>

    <p
      v-if="match.isTest"
      class="mt-4 rounded-sm border border-stone-700 bg-stone-800/60 px-4 py-3 text-sm text-parchment-300"
    >
      Partida de prueba: no toca el ELO ni queda en el historial, así que aquí no hay
      comparación contra partidas anteriores.
    </p>

    <!-- Titulares -->
    <section class="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div class="aoe-panel px-4 py-3">
        <p class="aoe-label">Duración</p>
        <p class="font-heading text-2xl text-bronze-400">{{ durationLabel }}</p>
        <p class="mt-1 text-xs text-parchment-300">{{ durationNote }}</p>
      </div>

      <div class="aoe-panel px-4 py-3">
        <p class="aoe-label">Resultado</p>
        <p
          class="font-heading text-2xl"
          :class="stats.balance.outcome === 'upset' ? 'text-danger-500' : 'text-bronze-400'"
        >
          {{ outcomeLabel }}
        </p>
        <p class="mt-1 text-xs text-parchment-300">{{ outcomeNote }}</p>
      </div>

      <div class="aoe-panel px-4 py-3">
        <p class="aoe-label">Civilizaciones</p>
        <p class="font-heading text-2xl text-bronze-400">
          <template v-if="stats.balance.civDiff !== null">
            {{ team1.civAvg }} <span class="text-base text-parchment-300">vs</span>
            {{ team2.civAvg }}
          </template>
          <template v-else>—</template>
        </p>
        <p class="mt-1 text-xs text-parchment-300">{{ civNote }}</p>
      </div>

      <div class="aoe-panel px-4 py-3">
        <p class="aoe-label">{{ match.map }}</p>
        <p class="font-heading text-2xl text-bronze-400">{{ stats.mapContext.timesPlayed }}</p>
        <p class="mt-1 text-xs text-parchment-300">
          {{
            stats.mapContext.timesPlayed === 0
              ? 'Primera vez que sale en la liga'
              : 'Veces jugado antes de esta partida'
          }}
        </p>
      </div>
    </section>

    <!-- Comparativa de equipos -->
    <section v-if="eloShare !== null" class="aoe-panel mt-5 px-6 py-5">
      <h2 class="aoe-section-title">ELO con el que llegaron</h2>

      <div class="mt-4 flex items-end justify-between text-sm">
        <div>
          <p class="font-heading text-parchment-100">
            Equipo 1
            <span v-if="team1.won" class="text-bronze-400">· ganador</span>
          </p>
          <p class="text-parchment-300">
            {{ team1.eloTotal }} <span class="text-xs">({{ team1.eloAvg }} de promedio)</span>
          </p>
        </div>

        <div class="text-right">
          <p class="font-heading text-parchment-100">
            <span v-if="team2.won" class="text-bronze-400">ganador · </span>
            Equipo 2
          </p>
          <p class="text-parchment-300">
            {{ team2.eloTotal }} <span class="text-xs">({{ team2.eloAvg }} de promedio)</span>
          </p>
        </div>
      </div>

      <!-- Dos tramos con 2px de separación, para que se lean como dos barras. -->
      <div class="mt-3 flex h-4 gap-0.5 overflow-hidden rounded-sm">
        <div
          class="h-full rounded-l-sm"
          :style="{ width: `${eloShare}%`, backgroundColor: TEAM_HEX[1] }"
          :title="`Equipo 1: ${team1.eloTotal} de ELO`"
        />
        <div
          class="h-full flex-1 rounded-r-sm"
          :style="{ backgroundColor: TEAM_HEX[2] }"
          :title="`Equipo 2: ${team2.eloTotal} de ELO`"
        />
      </div>

      <p class="mt-2 text-xs text-parchment-300">
        <template v-if="stats.balance.eloDiff === 0">
          Los dos equipos sumaban exactamente lo mismo.
        </template>
        <template v-else>
          {{ Math.abs(stats.balance.eloDiff ?? 0) }} puntos de diferencia a favor del equipo
          {{ (stats.balance.eloDiff ?? 0) > 0 ? 1 : 2 }}. El balanceo reparte los equipos y
          después compensa con las civilizaciones.
        </template>
      </p>
    </section>

    <!-- Jugadores, equipo por equipo -->
    <section
      v-for="team in stats.teams"
      :key="`team-${team.team}`"
      class="aoe-panel mt-5 overflow-hidden"
      :class="team.won ? 'border-bronze-400' : ''"
    >
      <header
        class="flex items-center justify-between border-b border-stone-700 bg-stone-900/40 px-5 py-3"
      >
        <div class="flex items-center gap-3">
          <span
            class="h-3 w-3 rounded-full"
            :style="{ backgroundColor: TEAM_HEX[team.team] }"
            aria-hidden="true"
          />
          <h2 class="font-heading text-xl text-parchment-100">Equipo {{ team.team }}</h2>
          <span
            v-if="team.won"
            class="rounded-sm bg-bronze-500 px-2 py-0.5 font-heading text-xs text-stone-900"
          >
            GANADOR
          </span>
        </div>

        <p class="text-xs text-parchment-300">
          Todo lo de abajo es el historial <strong>antes</strong> de esta partida
        </p>
      </header>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[52rem] text-sm">
          <thead>
            <tr class="border-b border-stone-700 text-left">
              <th class="px-4 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase">
                Jugador
              </th>
              <th class="px-3 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase">
                Civilización
              </th>
              <th class="px-3 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase">
                ELO
              </th>
              <th class="w-44 px-3 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase">
                Histórico
              </th>
              <th
                class="px-3 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase"
                :title="`Récord en ${match.map}`"
              >
                {{ match.map }}
              </th>
              <th
                class="px-3 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase"
                title="Récord con la civilización que le tocó hoy"
              >
                Con la civ
              </th>
              <th
                class="px-3 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase"
                title="Récord contra los rivales de esta partida"
              >
                Vs. rivales
              </th>
              <th class="px-3 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase">
                Racha
              </th>
              <th class="px-4 py-2 font-heading text-xs font-normal tracking-wide text-parchment-300 uppercase">
                Últimas
              </th>
            </tr>
          </thead>

          <tbody class="divide-y divide-stone-700/60">
            <tr v-for="p in team.players" :key="p.userId">
              <td class="px-4 py-3">
                <div class="flex items-center gap-2.5">
                  <span
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-black/40 font-heading text-xs text-white"
                    :style="{ backgroundColor: p.colorHex ?? '#57534e' }"
                    :title="p.colorName ?? 'Sin color'"
                  >
                    {{ p.colorNumber ?? '?' }}
                  </span>
                  <Link
                    :href="`/players/${p.userId}`"
                    class="truncate text-parchment-100 hover:text-bronze-400"
                  >
                    {{ p.name }}
                  </Link>
                </div>
              </td>

              <td class="px-3 py-3 text-parchment-200">
                <template v-if="p.civ">
                  {{ p.civ }}
                  <span class="text-xs text-parchment-300">{{ p.civScore }}</span>
                </template>
                <template v-else>—</template>
              </td>

              <td class="px-3 py-3">
                <span class="font-heading text-bronze-400">{{ eloArrow(p) }}</span>
                <span
                  v-if="p.eloChange !== null && p.eloChange !== 0"
                  class="ml-1 text-xs"
                  :class="p.eloChange > 0 ? 'text-forest-500' : 'text-danger-500'"
                >
                  {{ p.eloChange > 0 ? '+' : '' }}{{ p.eloChange }}
                </span>
              </td>

              <!-- Barra de victorias con el número al lado: el color solo
                   acompaña, el dato se lee en texto. -->
              <td class="px-3 py-3">
                <div class="flex items-center gap-2">
                  <div class="h-1.5 w-20 shrink-0 rounded-sm bg-stone-900">
                    <div
                      class="h-full rounded-sm bg-bronze-500"
                      :style="{ width: `${p.before.overall.winRate}%` }"
                    />
                  </div>
                  <span class="whitespace-nowrap text-parchment-200">
                    {{ record(p.before.overall) }}
                    <span v-if="p.before.overall.games" class="text-xs text-parchment-300">
                      {{ pct(p.before.overall.winRate) }}
                    </span>
                  </span>
                </div>
              </td>

              <td class="px-3 py-3 text-parchment-200">
                {{ record(p.before.onMap) }}
                <span v-if="p.before.onMap.games" class="text-xs text-parchment-300">
                  {{ pct(p.before.onMap.winRate) }}
                </span>
              </td>

              <td class="px-3 py-3 text-parchment-200">
                {{ p.civ ? record(p.before.withCiv) : '—' }}
                <span v-if="p.civ && p.before.withCiv.games" class="text-xs text-parchment-300">
                  {{ pct(p.before.withCiv.winRate) }}
                </span>
              </td>

              <td class="px-3 py-3 text-parchment-200">
                {{ record(p.before.vsOpponents) }}
                <span v-if="p.before.vsOpponents.games" class="text-xs text-parchment-300">
                  {{ pct(p.before.vsOpponents.winRate) }}
                </span>
              </td>

              <td
                class="px-3 py-3"
                :class="
                  p.before.streak > 0
                    ? 'text-forest-500'
                    : p.before.streak < 0
                      ? 'text-danger-500'
                      : 'text-parchment-300'
                "
              >
                {{ streakLabel(p.before.streak) }}
              </td>

              <td class="px-4 py-3">
                <div v-if="p.before.recent.length" class="flex gap-1">
                  <span
                    v-for="(won, index) in p.before.recent"
                    :key="index"
                    class="flex h-5 w-5 items-center justify-center rounded-xs text-[10px] font-semibold text-parchment-100"
                    :class="won ? 'bg-forest-500' : 'bg-danger-500'"
                    :title="won ? 'Victoria' : 'Derrota'"
                  >
                    {{ won ? 'V' : 'D' }}
                  </span>
                </div>
                <span v-else class="text-parchment-300">—</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Matriz de enfrentamientos -->
    <section v-if="stats.sampleSize > 0" class="aoe-panel mt-5 px-6 py-5">
      <h2 class="aoe-section-title">Cara a cara</h2>
      <p class="mt-2 text-sm text-parchment-300">
        Partidas anteriores de cada jugador del equipo 1 (filas) contra cada uno del equipo 2
        (columnas), vistas desde la fila: <strong>victorias-derrotas</strong>.
      </p>

      <div class="mt-4 overflow-x-auto">
        <table class="min-w-full text-sm">
          <thead>
            <tr>
              <th class="px-3 py-2 text-left aoe-label">Equipo 1 \ Equipo 2</th>
              <th
                v-for="rival in team2.players"
                :key="`h2h-col-${rival.userId}`"
                class="px-3 py-2 text-center font-heading text-xs font-normal text-parchment-200"
              >
                {{ rival.name }}
              </th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="(row, rowIndex) in stats.headToHead" :key="`h2h-row-${rowIndex}`">
              <th
                class="px-3 py-2 text-left font-heading text-xs font-normal text-parchment-200"
                scope="row"
              >
                {{ team1.players[rowIndex].name }}
              </th>
              <td
                v-for="(cell, colIndex) in row"
                :key="`h2h-${rowIndex}-${colIndex}`"
                class="border border-stone-700/60 px-3 py-2 text-center text-parchment-100"
                :style="cellStyle(cell)"
                :title="
                  cell.games
                    ? `${team1.players[rowIndex].name} ${cell.wins}-${cell.games - cell.wins} contra ${team2.players[colIndex].name} (${pct(cell.winRate)})`
                    : 'Nunca se habían enfrentado'
                "
              >
                <template v-if="cell.games">
                  {{ cell.wins }}-{{ cell.games - cell.wins }}
                </template>
                <template v-else>
                  <span class="text-parchment-300/50">—</span>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- Revancha -->
    <section v-if="stats.sameTeams.games > 0" class="aoe-panel mt-5 px-6 py-5">
      <h2 class="aoe-section-title">Estos mismos equipos</h2>
      <p class="mt-3 text-parchment-200">
        Ya se habían enfrentado
        <strong class="text-bronze-400">{{ stats.sameTeams.games }}</strong>
        {{ stats.sameTeams.games === 1 ? 'vez' : 'veces' }} con el mismo reparto:
        equipo 1 <strong>{{ stats.sameTeams.team1Wins }}</strong> ·
        <strong>{{ stats.sameTeams.team2Wins }}</strong> equipo 2.
      </p>
    </section>

    <!-- Datos de la repetición -->
    <section v-if="replay" class="aoe-panel mt-5 px-6 py-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="aoe-section-title">Desde la repetición</h2>
          <p class="mt-2 text-sm text-parchment-300">
            {{ replay.fileName }}
            <span v-if="replay.gameVersion"> · {{ replay.gameVersion }}</span>
            <span v-if="!replay.completed" class="text-danger-500">
              · la grabación se cortó antes del final</span
            >
          </p>
        </div>

        <button
          v-if="canUploadReplay"
          type="button"
          class="text-xs text-parchment-300 hover:text-danger-500"
          @click="removeReplay"
        >
          Quitar repetición
        </button>
      </div>

      <p
        v-if="winnerMismatch"
        class="mt-4 rounded-sm border border-danger-500 bg-danger-500/10 px-4 py-3 text-sm text-parchment-100"
      >
        Ojo: la repetición dice que ganó el <strong>equipo {{ replay.winner }}</strong> y lo
        reportado fue el equipo {{ match.winner }}. Si el reporte está mal, se corrige desde
        el panel de administración.
      </p>

      <p
        v-if="replay.unmatched.length"
        class="mt-4 text-xs text-parchment-300"
      >
        No se pudo emparejar por color a: {{ replay.unmatched.join(', ') }}. Sus datos no
        aparecen abajo.
      </p>

      <div v-if="hasReplayPlayers" class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[38rem] text-sm">
          <thead>
            <tr class="border-b border-stone-700 text-left">
              <th class="px-3 py-2 aoe-label">Jugador</th>
              <th class="px-3 py-2 aoe-label">Civ jugada</th>
              <th class="px-3 py-2 aoe-label" title="Acciones efectivas por minuto">eAPM</th>
              <th
                class="px-3 py-2 aoe-label"
                title="Cuándo llegó a la edad; entre paréntesis, cuánto tardó desde que la pidió"
              >
                Feudal
              </th>
              <th class="px-3 py-2 aoe-label">Castillos</th>
              <th class="px-3 py-2 aoe-label">Imperial</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-stone-700/60">
            <tr v-for="p in [...team1.players, ...team2.players]" :key="`rep-${p.userId}`">
              <td class="px-3 py-2">
                <div class="flex items-center gap-2">
                  <span
                    class="h-2.5 w-2.5 rounded-full border border-black/40"
                    :style="{ backgroundColor: p.colorHex ?? '#57534e' }"
                  />
                  <span class="text-parchment-100">{{ p.name }}</span>
                </div>
              </td>
              <td class="px-3 py-2 text-parchment-200">
                {{ p.replay?.civilization ?? '—' }}
                <!-- Si jugó otra civ que la asignada, se nota aquí. -->
                <span
                  v-if="p.replay?.civilization && p.civ && p.replay.civilization !== p.civ"
                  class="text-xs text-parchment-300"
                >
                  (le tocó {{ p.civ }})
                </span>
              </td>
              <td class="px-3 py-2 text-parchment-200">{{ p.replay?.eapm ?? '—' }}</td>
              <td class="px-3 py-2 text-parchment-200">
                {{ clock(p.replay?.feudalAt ?? null) }}
                <span
                  v-if="transition(p.replay?.feudalClickedAt, p.replay?.feudalAt)"
                  class="text-xs text-parchment-300"
                >
                  ({{ transition(p.replay?.feudalClickedAt, p.replay?.feudalAt) }})
                </span>
              </td>
              <td class="px-3 py-2 text-parchment-200">
                {{ clock(p.replay?.castleAt ?? null) }}
                <span
                  v-if="transition(p.replay?.castleClickedAt, p.replay?.castleAt)"
                  class="text-xs text-parchment-300"
                >
                  ({{ transition(p.replay?.castleClickedAt, p.replay?.castleAt) }})
                </span>
              </td>
              <td class="px-3 py-2 text-parchment-200">
                {{ clock(p.replay?.imperialAt ?? null) }}
                <span
                  v-if="transition(p.replay?.imperialClickedAt, p.replay?.imperialAt)"
                  class="text-xs text-parchment-300"
                >
                  ({{ transition(p.replay?.imperialClickedAt, p.replay?.imperialAt) }})
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Cómo evolucionó cada jugador -->
      <div v-if="hasCharts" class="mt-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h3 class="aoe-section-title flex-1">Durante la partida</h3>

          <!-- Un panel por jugador y un botón por métrica: 18 gráficos a la vez
               no los mira nadie. -->
          <div class="flex shrink-0 gap-1">
            <button
              v-for="m in METRICS"
              :key="m.key"
              type="button"
              class="rounded-sm border px-3 py-1 font-heading text-xs transition"
              :class="
                metric === m.key
                  ? 'border-bronze-500 bg-bronze-500/15 text-bronze-400'
                  : 'border-stone-700 text-parchment-300 hover:border-bronze-600'
              "
              @click="selectMetric(m.key)"
            >
              {{ m.label }}
            </button>
          </div>
        </div>

        <p class="mt-2 text-sm text-parchment-300">
          {{ currentMetric.help }}
        </p>
        <p class="mt-1 text-sm text-parchment-300">
          Todos los gráficos comparten la misma escala, así que se comparan directamente. Las
          líneas verticales marcan cuándo subió a <strong>F</strong>eudal,
          <strong>C</strong>astillos e <strong>I</strong>mperial. Pasa el puntero por encima para
          leer el mismo minuto en todos a la vez.
        </p>

        <div class="mt-4 grid gap-3 lg:grid-cols-2">
          <SeriesChart
            v-for="p in chartPlayers"
            :key="`chart-${metric}-${p.userId}`"
            :name="p.name"
            :series="seriesOf(p)"
            :bucket-seconds="chartStep"
            :times="chartTimes"
            :unit="currentMetric.unit"
            :max="chartMax"
            :color="TEAM_HEX[p.team]"
            :player-color="p.colorHex"
            :average="averageOf(p)"
            average-label="APM de media"
            :ages="agesOf(p)"
            :hover="chartHover"
            @hover="chartHover = $event"
          />
        </div>
      </div>

      <!-- Qué hizo cada uno -->
      <div v-if="hasBuildOrder" class="mt-6">
        <h3 class="aoe-section-title">Qué hizo cada uno</h3>
        <p class="mt-2 text-sm text-parchment-300">
          Unidades y edificios que llegó a pedir, y las tecnologías con el minuto en que las
          investigó. Son <strong>órdenes</strong>, no unidades terminadas: una cola se puede
          cancelar y la partida acaba con gente dentro.
        </p>

        <div class="mt-4 grid gap-3 lg:grid-cols-2">
          <div v-for="p in replayPlayers" :key="`bo-${p.userId}`" class="aoe-card px-4 py-3">
            <div class="flex items-center gap-2">
              <span
                class="h-2.5 w-2.5 rounded-full border border-black/40"
                :style="{ backgroundColor: p.colorHex ?? '#57534e' }"
              />
              <span class="text-parchment-100">{{ p.name }}</span>
              <span class="text-xs text-parchment-300">{{ p.replay!.civilization }}</span>
              <span v-if="p.replay!.resignedAt !== null" class="ml-auto text-xs text-danger-500">
                se rindió en {{ clock(p.replay!.resignedAt) }}
              </span>
            </div>

            <dl class="mt-3 space-y-2 text-sm">
              <div class="flex gap-3">
                <dt class="aoe-label w-20 shrink-0 pt-0.5">Unidades</dt>
                <dd class="text-parchment-200">
                  <span v-for="([unit, count], i) in topEntries(p.replay!.units, 6)" :key="unit">
                    {{ i ? ' · ' : '' }}{{ unit }}
                    <strong class="text-parchment-100">{{ count }}</strong>
                  </span>
                  <span v-if="!Object.keys(p.replay!.units).length">—</span>
                </dd>
              </div>

              <div class="flex gap-3">
                <dt class="aoe-label w-20 shrink-0 pt-0.5">Edificios</dt>
                <dd class="text-parchment-200">
                  <span
                    v-for="([building, count], i) in topEntries(p.replay!.buildings, 6)"
                    :key="building"
                  >
                    {{ i ? ' · ' : '' }}{{ building }}
                    <strong class="text-parchment-100">{{ count }}</strong>
                  </span>
                  <span v-if="!Object.keys(p.replay!.buildings).length">—</span>
                </dd>
              </div>

              <div class="flex gap-3">
                <dt class="aoe-label w-20 shrink-0 pt-0.5">Tecnologías</dt>
                <dd class="text-parchment-200">
                  <span v-for="(tech, i) in p.replay!.techs" :key="`${tech.name}-${tech.at}`">
                    {{ i ? ' · ' : '' }}{{ tech.name }}
                    <span class="text-xs text-parchment-300">{{ clock(tech.at) }}</span>
                  </span>
                  <span v-if="!p.replay!.techs.length">—</span>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>

      <!-- Chat -->
      <details v-if="replay.chat.length" class="mt-6">
        <summary class="cursor-pointer font-heading text-sm tracking-wide text-bronze-400 uppercase">
          Chat de la partida ({{ replay.chat.length }})
        </summary>

        <ul class="mt-3 space-y-1 text-sm">
          <li v-for="(line, i) in replay.chat" :key="i" class="flex gap-2">
            <span class="w-12 shrink-0 text-xs text-parchment-300">{{ clock(line.at) }}</span>
            <span class="shrink-0 text-parchment-300">{{ line.name ?? '—' }}:</span>
            <span class="text-parchment-200">{{ line.message }}</span>
          </li>
        </ul>
      </details>
    </section>

    <!-- Subida de la repetición: solo administradores -->
    <section v-else-if="canUploadReplay" class="aoe-panel mt-5 px-6 py-5">
      <h2 class="aoe-section-title">Subir la repetición</h2>
      <p class="mt-2 text-sm text-parchment-300">
        El archivo <code>.aoe2record</code> de la carpeta de partidas guardadas de AoE2 DE.
        Al subirlo se analiza y esta página pasa a mostrar la duración real, la civilización
        que jugó cada uno, su eAPM y en qué minuto subió de edad. Los jugadores se emparejan
        por el color que les tocó en la sala.
      </p>

      <div class="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" class="aoe-button" :disabled="fetching" @click="fetchReplay">
          {{ fetching ? 'Buscando…' : 'Buscar en el juego' }}
        </button>

        <span class="text-xs text-parchment-300">o súbela a mano:</span>

        <input
          type="file"
          accept=".aoe2record,.mgz,.mgx,.mgx2,.zip"
          class="aoe-input text-sm file:mr-3 file:rounded-sm file:border-0 file:bg-bronze-500 file:px-3 file:py-1 file:font-heading file:text-stone-900"
          @change="onFilePicked"
        />
        <button
          type="button"
          class="aoe-button-outline"
          :disabled="!replayFile || uploading"
          @click="uploadReplay"
        >
          {{ uploading ? 'Analizando…' : 'Subir y analizar' }}
        </button>
      </div>

      <p class="mt-3 text-xs text-parchment-300">
        «Buscar en el juego» la baja sola de las APIs de AoE2, sin archivos: para eso los
        jugadores tienen que tener guardado su id de perfil en
        <Link href="/admin/players" class="text-bronze-400 hover:underline">jugadores</Link>, y
        el juego tarda un rato en publicarla después de una partida. Solo los administradores
        pueden hacerlo, para que no se pisen ocho copias de la misma partida.
      </p>
    </section>

    <p class="mt-5 text-xs text-parchment-300">
      Estos números salen del historial de la liga
      <template v-if="stats.sampleSize">
        ({{ stats.sampleSize }} partidas anteriores de estos jugadores)</template
      >.
      <template v-if="!replay">
        Los datos de dentro del juego —civilización jugada, eAPM, tiempos de subida de edad—
        salen de la repetición de AoE2 cuando un administrador la sube.
      </template>
    </p>
  </AppLayout>
</template>
