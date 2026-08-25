<script setup lang="ts">
/**
 * Una métrica de un jugador a lo largo de la partida: APM, objetos vivos o
 * recursos sin gastar.
 *
 * Va un gráfico por jugador y no todos superpuestos: con seis u ocho líneas
 * encima no se distingue ninguna, y los colores de AoE2 (verde, cian, gris)
 * tampoco se diferencian bien entre sí. Cada panel lleva el nombre al lado, así
 * que la identidad no depende del color.
 *
 * Todos los paneles comparten la escala vertical (`max`), que es lo que permite
 * compararlos de un vistazo.
 */
import { computed } from 'vue'

const props = defineProps<{
  name: string
  /** Un valor por punto de la serie. */
  series: number[]
  /** Segundos que cubre cada punto, cuando el muestreo es regular. */
  bucketSeconds: number
  /**
   * Segundo de partida de cada punto. Cuando la serie no se graba a ritmo
   * constante —las del juego no lo hacen— manda esto sobre bucketSeconds.
   */
  times?: number[] | null
  /** Qué se está midiendo, para la lectura al pasar el puntero. */
  unit: string
  /** Techo del eje vertical, común a todos los paneles. */
  max: number
  /** Color de la línea: el del equipo del jugador. */
  color: string
  /** Color de AoE2 del jugador, para el punto de al lado del nombre. */
  playerColor: string | null
  /** Promedio, que se dibuja como referencia. null para no dibujarlo. */
  average: number | null
  /** Texto que acompaña al promedio cuando no hay puntero encima. */
  averageLabel?: string
  /** Segundo de partida en que subió de edad; se marcan en el eje. */
  ages: { label: string; at: number | null }[]
  /** Ventana sobre la que está el puntero, compartida entre paneles. */
  hover: number | null
}>()

const emit = defineEmits<{ (event: 'hover', index: number | null): void }>()

// Lienzo en coordenadas propias: el SVG se escala al ancho disponible.
const WIDTH = 640
const HEIGHT = 150
const PAD = { top: 12, right: 10, bottom: 22, left: 34 }

const plotWidth = WIDTH - PAD.left - PAD.right
const plotHeight = HEIGHT - PAD.top - PAD.bottom

/** Instante que representa un punto, en segundos de partida. */
function timeAt(index: number) {
  // Con ventanas, el valor cubre todo el minuto: se dibuja en su centro.
  return props.times?.[index] ?? (index + 0.5) * props.bucketSeconds
}

/** Último instante del gráfico, que fija la escala horizontal. */
const totalSeconds = computed(() => {
  const last = props.series.length - 1
  return last < 0 ? 0 : Math.max(timeAt(last), 1)
})

function x(index: number) {
  return PAD.left + plotWidth * (timeAt(index) / totalSeconds.value)
}

function y(value: number) {
  const ratio = props.max === 0 ? 0 : value / props.max
  return PAD.top + plotHeight * (1 - ratio)
}

const linePath = computed(() =>
  props.series.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index)},${y(value)}`).join(' ')
)

/** Marcas del eje vertical: 0, la mitad y el techo. */
const yTicks = computed(() => [0, Math.round(props.max / 2), props.max])

/** Marcas de tiempo cada 5 o 10 minutos, según lo larga que fue la partida. */
const xTicks = computed(() => {
  const minutes = totalSeconds.value / 60
  const every = minutes > 45 ? 10 : 5

  const ticks: { minute: number; at: number }[] = []
  for (let minute = every; minute < minutes; minute += every) {
    ticks.push({ minute, at: PAD.left + plotWidth * ((minute * 60) / totalSeconds.value) })
  }
  return ticks
})

/** Subidas de edad dentro del rango del gráfico. */
const ageMarks = computed(() => {
  const total = totalSeconds.value
  if (total === 0) return []

  return props.ages
    .filter((age): age is { label: string; at: number } => age.at !== null && age.at <= total)
    .map((age) => ({ label: age.label, at: PAD.left + plotWidth * (age.at / total) }))
})

const hoveredValue = computed(() =>
  props.hover !== null && props.hover < props.series.length ? props.series[props.hover] : null
)

/** Minuto al que corresponde el punto bajo el puntero. */
const hoveredMinute = computed(() =>
  props.hover === null ? null : Math.round(timeAt(props.hover) / 60)
)

function onMove(event: MouseEvent) {
  if (!props.series.length) return

  const rect = (event.currentTarget as SVGElement).getBoundingClientRect()
  // De píxeles de pantalla a coordenadas del lienzo, y de ahí a segundos.
  const local = ((event.clientX - rect.left) / rect.width) * WIDTH
  const seconds = ((local - PAD.left) / plotWidth) * totalSeconds.value

  if (seconds < 0 || seconds > totalSeconds.value) return emit('hover', null)

  // El punto más cercano en el tiempo: los puntos no están repartidos igual.
  let closest = 0
  for (let index = 1; index < props.series.length; index++) {
    if (Math.abs(timeAt(index) - seconds) < Math.abs(timeAt(closest) - seconds)) closest = index
  }

  emit('hover', closest)
}
</script>

<template>
  <figure class="aoe-card px-3 py-2">
    <figcaption class="flex items-baseline justify-between gap-2">
      <span class="flex min-w-0 items-center gap-2">
        <span
          class="h-2.5 w-2.5 shrink-0 rounded-full border border-black/40"
          :style="{ backgroundColor: playerColor ?? '#57534e' }"
          aria-hidden="true"
        />
        <span class="truncate text-sm text-parchment-100">{{ name }}</span>
      </span>

      <!-- Lectura del punto bajo el puntero; si no hay, el promedio. -->
      <span class="shrink-0 text-xs whitespace-nowrap text-parchment-300">
        <template v-if="hoveredValue !== null">
          min {{ hoveredMinute }} ·
          <strong class="text-parchment-100">{{ hoveredValue }}</strong> {{ unit }}
        </template>
        <template v-else-if="average !== null">
          {{ average }} {{ averageLabel ?? `${unit} de media` }}
        </template>
      </span>
    </figcaption>

    <svg
      :viewBox="`0 0 ${WIDTH} ${HEIGHT}`"
      class="mt-1 w-full"
      role="img"
      :aria-label="`${unit} de ${name} a lo largo de la partida`"
      @mousemove="onMove"
      @mouseleave="emit('hover', null)"
    >
      <!-- Rejilla y eje: recesivos, nunca compiten con el dato. -->
      <g>
        <template v-for="tick in yTicks" :key="`y-${tick}`">
          <line
            :x1="PAD.left"
            :x2="WIDTH - PAD.right"
            :y1="y(tick)"
            :y2="y(tick)"
            stroke="#4a3826"
            stroke-width="1"
          />
          <text :x="PAD.left - 6" :y="y(tick) + 4" text-anchor="end" font-size="11" fill="#d8c8a3">
            {{ tick }}
          </text>
        </template>
      </g>

      <g>
        <text
          v-for="tick in xTicks"
          :key="`x-${tick.minute}`"
          :x="tick.at"
          :y="HEIGHT - 6"
          text-anchor="middle"
          font-size="11"
          fill="#d8c8a3"
        >
          {{ tick.minute }}′
        </text>
      </g>

      <!-- Subidas de edad: dan la lectura de "qué estaba haciendo aquí". -->
      <g v-for="mark in ageMarks" :key="`age-${mark.label}`">
        <line
          :x1="mark.at"
          :x2="mark.at"
          :y1="PAD.top"
          :y2="PAD.top + plotHeight"
          stroke="#a3801d"
          stroke-width="1"
          stroke-dasharray="3 3"
          opacity="0.7"
        />
        <text :x="mark.at + 3" :y="PAD.top + 9" font-size="10" fill="#d9b25f">
          {{ mark.label }}
        </text>
      </g>

      <!-- Promedio del jugador, como referencia de su propia curva. -->
      <line
        v-if="average !== null"
        :x1="PAD.left"
        :x2="WIDTH - PAD.right"
        :y1="y(average)"
        :y2="y(average)"
        stroke="#d8c8a3"
        stroke-width="1"
        stroke-dasharray="2 4"
        opacity="0.45"
      />

      <path
        :d="linePath"
        fill="none"
        :stroke="color"
        stroke-width="2"
        stroke-linejoin="round"
        stroke-linecap="round"
      />

      <!-- Cruceta: se mueve a la vez en todos los paneles. -->
      <g v-if="hover !== null && hoveredValue !== null">
        <line
          :x1="x(hover)"
          :x2="x(hover)"
          :y1="PAD.top"
          :y2="PAD.top + plotHeight"
          stroke="#f4ecd8"
          stroke-width="1"
          opacity="0.5"
        />
        <circle
          :cx="x(hover)"
          :cy="y(hoveredValue)"
          r="4"
          :fill="color"
          stroke="#2b2118"
          stroke-width="2"
        />
      </g>
    </svg>
  </figure>
</template>
