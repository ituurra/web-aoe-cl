<script setup lang="ts">
import { Head, Link, router } from '@inertiajs/vue3'
import { computed, ref, watch } from 'vue'
import AdminLayout from '~/layouts/AdminLayout.vue'

interface CivRow {
  /** Clave estable para el v-for: el nombre se puede editar. */
  key: number
  name: string
  score: number
}

const props = defineProps<{
  map: {
    name: string
    slug: string
    type: string | null
    chance: number
    chosenTimes: number
    imageFile: string
    hasImage: boolean
  }
  civs: Array<{ name: string; score: number }>
  limits: { min: number; max: number; defaultScore: number }
}>()

let nextKey = 0
const makeRow = (civ: { name: string; score: number }): CivRow => ({ key: nextKey++, ...civ })

const rows = ref<CivRow[]>([])
const search = ref('')
const saving = ref(false)

const snapshot = (civs: Array<{ name: string; score: number }>) =>
  JSON.stringify(civs.map((c) => [c.name, c.score]))

/** Lo que hay guardado en la base, para saber si quedan cambios sin mandar. */
const saved = ref('')

// Se resincroniza cuando el servidor devuelve la lista (al entrar y al
// guardar): si no, despues de guardar seguiria diciendo que hay cambios.
watch(
  () => props.civs,
  (civs) => {
    rows.value = civs.map(makeRow)
    saved.value = snapshot(civs)
  },
  { immediate: true }
)

const isDirty = computed(() => snapshot(rows.value) !== saved.value)

const visibleRows = computed(() => {
  const term = search.value.trim().toLowerCase()
  return term ? rows.value.filter((r) => r.name.toLowerCase().includes(term)) : rows.value
})

const average = computed(() => {
  if (!rows.value.length) return 0
  const total = rows.value.reduce((sum, r) => sum + (Number(r.score) || 0), 0)
  return Math.round((total / rows.value.length) * 10) / 10
})

/** Nombres repetidos: el servidor los rechaza, mejor avisar antes de mandar. */
const duplicates = computed(() => {
  const seen = new Set<string>()
  const repeated = new Set<string>()

  for (const row of rows.value) {
    const name = row.name.trim().toLowerCase()
    if (!name) continue
    if (seen.has(name)) repeated.add(name)
    seen.add(name)
  }

  return repeated
})

const hasEmptyName = computed(() => rows.value.some((r) => !r.name.trim()))
const canSave = computed(() => isDirty.value && !duplicates.value.size && !hasEmptyName.value)

function isDuplicate(row: CivRow) {
  return duplicates.value.has(row.name.trim().toLowerCase())
}

function addCiv() {
  rows.value.unshift(makeRow({ name: '', score: props.limits.defaultScore }))
  search.value = ''
}

function removeCiv(key: number) {
  rows.value = rows.value.filter((r) => r.key !== key)
}

/** Reordena de verdad la lista, para que editar un puntaje no mueva la fila. */
function sortBy(field: 'score' | 'name') {
  rows.value = [...rows.value].sort((a, b) =>
    field === 'score' ? b.score - a.score || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)
  )
}

function save() {
  saving.value = true
  router.post(
    `/admin/maps/${props.map.slug}/civs`,
    { civs: rows.value.map(({ name, score }) => ({ name: name.trim(), score })) },
    { preserveScroll: true, onFinish: () => (saving.value = false) }
  )
}

function discard() {
  rows.value = props.civs.map(makeRow)
  saved.value = snapshot(props.civs)
}
</script>

<template>
  <Head :title="`Admin · Civs de ${map.name}`" />

  <AdminLayout>
    <div class="aoe-panel px-6 py-5">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-stone-700 pb-4">
        <div>
          <Link href="/admin/maps" class="text-sm text-parchment-300 hover:text-bronze-400">
            ← Volver a mapas
          </Link>
          <h1 class="mt-1 font-heading text-2xl text-bronze-400">
            Civilizaciones en {{ map.name }}
          </h1>
          <p class="mt-1 max-w-2xl text-sm text-parchment-300">
            El puntaje es lo fuerte que es cada civilización <strong>en este mapa</strong>. Al
            lanzar una partida, al equipo con menos ELO le tocan las mejor calificadas para
            emparejar el cruce.
          </p>
        </div>

        <dl class="grid grid-cols-3 gap-4 text-center">
          <div>
            <dd class="font-heading text-2xl text-bronze-400">{{ rows.length }}</dd>
            <dt class="aoe-label">Civs</dt>
          </div>
          <div>
            <dd class="font-heading text-2xl text-parchment-100">{{ average }}</dd>
            <dt class="aoe-label">Promedio</dt>
          </div>
          <div>
            <dd class="font-heading text-2xl text-parchment-100">{{ map.chosenTimes }}</dd>
            <dt class="aoe-label">Veces jugado</dt>
          </div>
        </dl>
      </div>

      <p v-if="!map.hasImage" class="mt-4 text-xs text-bronze-400">
        Este mapa no tiene imagen: déjala en
        <code>public/maps/{{ map.imageFile }}</code> y aparecerá en el detalle de las partidas.
      </p>

      <!-- Barra de acciones -->
      <div class="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" class="aoe-button" @click="addCiv">Agregar civilización</button>

        <input
          v-model="search"
          type="search"
          placeholder="Buscar..."
          class="aoe-input w-44 text-sm"
        />

        <div class="flex items-center gap-2 text-xs text-parchment-300">
          <span>Ordenar:</span>
          <button type="button" class="hover:text-bronze-400 hover:underline" @click="sortBy('score')">
            puntaje
          </button>
          <button type="button" class="hover:text-bronze-400 hover:underline" @click="sortBy('name')">
            nombre
          </button>
        </div>

        <div class="ml-auto flex items-center gap-3">
          <span v-if="isDirty" class="text-xs text-bronze-400">Hay cambios sin guardar</span>
          <button
            type="button"
            class="aoe-button-outline"
            :disabled="!isDirty"
            @click="discard"
          >
            Descartar
          </button>
          <button type="button" class="aoe-button" :disabled="!canSave || saving" @click="save">
            Guardar cambios
          </button>
        </div>
      </div>

      <p v-if="duplicates.size" class="mt-3 text-sm text-danger-500">
        Hay civilizaciones repetidas. Corrige los nombres marcados antes de guardar.
      </p>
      <p v-else-if="hasEmptyName" class="mt-3 text-sm text-danger-500">
        Hay una civilización sin nombre.
      </p>

      <!-- Tabla editable -->
      <div class="mt-4 overflow-x-auto">
        <!-- max-w: con la tabla al ancho completo el puntaje quedaba a media
             pantalla del nombre y costaba seguir la fila. -->
        <table class="w-full max-w-3xl text-sm">
          <thead>
            <tr class="text-left text-parchment-300">
              <th class="py-2 font-medium">Civilización</th>
              <th class="w-52 py-2 font-medium">Puntaje</th>
              <th class="w-24 py-2 text-right font-medium"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visibleRows" :key="row.key" class="border-t border-stone-700">
              <td class="py-1.5">
                <input
                  v-model="row.name"
                  type="text"
                  placeholder="Nombre de la civilización"
                  class="aoe-input w-full max-w-xs py-1"
                  :class="isDuplicate(row) ? 'border-danger-500' : ''"
                />
              </td>
              <td class="py-1.5">
                <div class="flex items-center gap-2">
                  <input
                    v-model.number="row.score"
                    type="number"
                    :min="limits.min"
                    :max="limits.max"
                    class="aoe-input w-20 py-1"
                  />
                  <!-- Barra: de un vistazo se ve el reparto de fuerza del mapa. -->
                  <div class="h-1.5 w-20 overflow-hidden rounded-full bg-stone-900">
                    <div
                      class="h-full bg-bronze-500"
                      :style="{ width: `${Math.min(100, Math.max(0, row.score))}%` }"
                    />
                  </div>
                </div>
              </td>
              <td class="py-1.5 text-right">
                <button
                  type="button"
                  class="text-xs text-danger-500 hover:underline"
                  @click="removeCiv(row.key)"
                >
                  Quitar
                </button>
              </td>
            </tr>

            <tr v-if="!visibleRows.length">
              <td colspan="3" class="py-8 text-center text-parchment-300">
                {{
                  rows.length
                    ? 'Ninguna civilización coincide con la búsqueda.'
                    : 'Este mapa no tiene civilizaciones calificadas: se les asume 90 a todas.'
                }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </AdminLayout>
</template>
