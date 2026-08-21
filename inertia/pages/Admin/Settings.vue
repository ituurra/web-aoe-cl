<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3'
import { reactive } from 'vue'
import AdminLayout from '~/layouts/AdminLayout.vue'
import type { RoomConfig } from '~/components/RoomConfigCard.vue'

interface PlayerColor {
  number: number
  name: string
  hex: string
}

const props = defineProps<{
  room: RoomConfig
  options: Record<string, readonly string[]>
  defaults: RoomConfig
  colors: PlayerColor[]
}>()

const form = reactive<RoomConfig>({ ...props.room })

/** Ajustes de texto (los que tienen lista de opciones) y los de si/no. */
type TextField =
  | 'gameType'
  | 'mapSize'
  | 'difficulty'
  | 'gameSpeed'
  | 'startingAge'
  | 'startingResources'
  | 'victory'
  | 'revealMap'

type ToggleField = 'lockTeams' | 'allTechs'

/** Los desplegables, en el orden en que aparecen en la sala del juego. */
const SELECTS: Array<{ field: TextField; label: string }> = [
  { field: 'gameType', label: 'Tipo de partida' },
  { field: 'mapSize', label: 'Tamaño del mapa' },
  { field: 'difficulty', label: 'Dificultad' },
  { field: 'gameSpeed', label: 'Velocidad' },
  { field: 'startingAge', label: 'Edad inicial' },
  { field: 'startingResources', label: 'Recursos iniciales' },
  { field: 'victory', label: 'Condición de victoria' },
  { field: 'revealMap', label: 'Revelar mapa' },
]

const TOGGLES: Array<{ field: ToggleField; label: string; hint: string }> = [
  {
    field: 'lockTeams',
    label: 'Equipos bloqueados',
    hint: 'Nadie puede cambiarse de equipo dentro de la sala.',
  },
  {
    field: 'allTechs',
    label: 'Todas las tecnologías',
    hint: 'Cada civilización puede investigar todo el árbol.',
  },
]

// v-model no sirve con una clave calculada (form[field]): se asigna a mano.
function setText(field: TextField, event: Event) {
  form[field] = (event.target as HTMLSelectElement).value
}

function setToggle(field: ToggleField, event: Event) {
  form[field] = (event.target as HTMLInputElement).checked
}

function save() {
  router.post('/admin/settings', { ...form }, { preserveScroll: true })
}

function restoreDefaults() {
  router.post('/admin/settings/reset', {}, { preserveScroll: true })
}

/** Los cuatro colores que le tocan a cada equipo, para la vista previa. */
function teamColors(team: 1 | 2) {
  return props.colors.filter((c) => (team === 1 ? c.number % 2 === 1 : c.number % 2 === 0))
}
</script>

<template>
  <Head title="Admin · Sala" />

  <AdminLayout>
    <div class="aoe-panel px-6 py-5">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-stone-700 pb-4">
        <div>
          <h1 class="font-heading text-2xl text-bronze-400">Ajustes de la sala</h1>
          <p class="mt-1 max-w-2xl text-sm text-parchment-300">
            Con estos valores se crea la partida en AoE2. Se muestran en la cola y en el detalle
            de cada partida; las partidas ya jugadas conservan los ajustes que tenían.
          </p>
        </div>

        <button type="button" class="aoe-button-outline" @click="restoreDefaults">
          Restaurar por defecto
        </button>
      </div>

      <form class="mt-5 space-y-6" @submit.prevent="save">
        <!-- Posiciones: es el ajuste que mas se pregunta, va primero. -->
        <fieldset>
          <legend class="aoe-section-title w-full">Posiciones en el mapa</legend>

          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <label
              v-for="option in [true, false]"
              :key="String(option)"
              class="aoe-card flex cursor-pointer items-start gap-3 p-4 transition"
              :class="form.randomPositions === option ? 'border-bronze-500 bg-bronze-500/5' : ''"
            >
              <input
                v-model="form.randomPositions"
                type="radio"
                :value="option"
                class="mt-1 accent-bronze-500"
              />
              <span>
                <span class="block font-heading text-parchment-100">
                  {{ option ? 'Aleatorias' : 'Cada uno elige la suya' }}
                </span>
                <span class="mt-0.5 block text-xs text-parchment-300">
                  {{
                    option
                      ? 'El juego reparte las posiciones al azar entre los jugadores.'
                      : 'Cada jugador escoge su posición dentro de la sala antes de empezar.'
                  }}
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        <!-- Ajustes de la partida -->
        <fieldset>
          <legend class="aoe-section-title w-full">Partida</legend>

          <div class="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label v-for="select in SELECTS" :key="select.field" class="block">
              <span class="aoe-label">{{ select.label }}</span>
              <select
                :value="form[select.field]"
                class="aoe-input mt-1 w-full"
                @change="setText(select.field, $event)"
              >
                <option v-for="value in options[select.field]" :key="value" :value="value">
                  {{ value }}
                </option>
              </select>
            </label>

            <label class="block">
              <span class="aoe-label">Población</span>
              <input
                v-model.number="form.population"
                type="number"
                min="25"
                max="1000"
                step="25"
                class="aoe-input mt-1 w-full"
              />
            </label>
          </div>
        </fieldset>

        <fieldset>
          <legend class="aoe-section-title w-full">Reglas</legend>

          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <label
              v-for="toggle in TOGGLES"
              :key="toggle.field"
              class="aoe-card flex cursor-pointer items-start gap-3 p-3"
            >
              <input
                :checked="form[toggle.field]"
                type="checkbox"
                class="mt-1 accent-bronze-500"
                @change="setToggle(toggle.field, $event)"
              />
              <span>
                <span class="block font-heading text-sm text-parchment-100">
                  {{ toggle.label }}
                </span>
                <span class="mt-0.5 block text-xs text-parchment-300">{{ toggle.hint }}</span>
              </span>
            </label>
          </div>
        </fieldset>

        <div class="flex items-center gap-3 border-t border-stone-700 pt-4">
          <button type="submit" class="aoe-button">Guardar ajustes</button>
          <button type="button" class="aoe-button-outline" @click="Object.assign(form, room)">
            Deshacer cambios
          </button>
        </div>
      </form>
    </div>

    <!-- Colores: no se configuran, se explican -->
    <div class="aoe-panel mt-5 px-6 py-5">
      <h2 class="aoe-section-title">Colores de los jugadores</h2>
      <p class="mt-2 text-sm text-parchment-300">
        Se asignan solos al lanzar la partida y no se pueden cambiar: el equipo 1 se queda con
        los colores impares y el equipo 2 con los pares.
      </p>

      <div class="mt-4 grid gap-4 sm:grid-cols-2">
        <div v-for="team in [1, 2] as const" :key="team" class="aoe-card p-4">
          <p class="aoe-label">Equipo {{ team }} · {{ team === 1 ? 'impares' : 'pares' }}</p>

          <ul class="mt-2 flex flex-wrap gap-2">
            <li
              v-for="color in teamColors(team)"
              :key="color.number"
              class="flex items-center gap-2 rounded-sm border border-stone-700 bg-stone-900/60 px-2 py-1"
            >
              <span
                class="flex h-6 w-6 items-center justify-center rounded-xs border border-black/40 font-heading text-xs text-white"
                :style="{ backgroundColor: color.hex }"
              >
                {{ color.number }}
              </span>
              <span class="text-xs text-parchment-200">{{ color.name }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </AdminLayout>
</template>
