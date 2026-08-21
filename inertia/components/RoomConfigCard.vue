<script setup lang="ts">
/**
 * Ficha con los ajustes de la sala de AoE2, tal como hay que crearla.
 *
 * Los valores salen de /admin/ajustes y cada partida guarda una copia, asi que
 * el historial muestra la configuracion con la que realmente se jugo.
 */
import { computed } from 'vue'

export interface RoomConfig {
  gameType: string
  mapSize: string
  difficulty: string
  gameSpeed: string
  population: number
  startingAge: string
  startingResources: string
  victory: string
  revealMap: string
  lockTeams: boolean
  allTechs: boolean
  randomPositions: boolean
}

const props = defineProps<{
  config: RoomConfig
  /** "4v4", "3v3"... Si no viene, no se muestra la fila de jugadores. */
  format?: string | null
  map?: string | null
}>()

const yesNo = (value: boolean) => (value ? 'Sí' : 'No')

const entries = computed(() => {
  const c = props.config

  return [
    props.format ? { label: 'Jugadores', value: props.format } : null,
    props.map ? { label: 'Mapa', value: props.map } : null,
    { label: 'Tipo de partida', value: c.gameType },
    { label: 'Tamaño del mapa', value: c.mapSize },
    { label: 'Dificultad', value: c.difficulty },
    { label: 'Velocidad', value: c.gameSpeed },
    { label: 'Población', value: String(c.population) },
    { label: 'Edad inicial', value: c.startingAge },
    { label: 'Recursos', value: c.startingResources },
    { label: 'Victoria', value: c.victory },
    { label: 'Revelar mapa', value: c.revealMap },
    { label: 'Equipos bloqueados', value: yesNo(c.lockTeams) },
    { label: 'Todas las tecnologías', value: yesNo(c.allTechs) },
  ].filter((entry): entry is { label: string; value: string } => entry !== null)
})
</script>

<template>
  <div class="aoe-card p-4">
    <h3 class="aoe-section-title">Configuración de la sala</h3>

    <dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
      <div v-for="entry in entries" :key="entry.label" class="min-w-0">
        <dt class="aoe-label">{{ entry.label }}</dt>
        <!-- break-words y no truncate: "Mapa aleatorio" no cabe en la columna
             y cortado ("Mapa aleat...") no se entiende. -->
        <dd class="aoe-value text-sm break-words">{{ entry.value }}</dd>
      </div>
    </dl>

    <!-- Las posiciones van aparte porque es lo que la gente pregunta al entrar
         a la sala, y es el unico ajuste que cambia lo que hace cada jugador. -->
    <div
      class="mt-4 flex items-center gap-3 rounded-sm border px-3 py-2.5"
      :class="
        config.randomPositions
          ? 'border-bronze-600/60 bg-bronze-500/5'
          : 'border-stone-700 bg-stone-900/60'
      "
    >
      <span class="text-lg leading-none">{{ config.randomPositions ? '🎲' : '📍' }}</span>
      <div class="min-w-0">
        <p class="aoe-label">Posiciones en el mapa</p>
        <p class="font-heading text-sm text-parchment-100">
          {{ config.randomPositions ? 'Aleatorias' : 'Cada uno elige la suya' }}
        </p>
      </div>
    </div>
  </div>
</template>
