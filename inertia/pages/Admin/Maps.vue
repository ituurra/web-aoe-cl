<script setup lang="ts">
import { Head, Link, router } from '@inertiajs/vue3'
import { computed, reactive, ref, watch } from 'vue'
import AdminLayout from '~/layouts/AdminLayout.vue'

interface AdminMap {
  name: string
  slug: string
  chance: number
  type: string | null
  chosenTimes: number
  civCount: number
  hasImage: boolean
}

interface KnownCiv {
  name: string
  maps: number
  average: number
}

const props = defineProps<{
  maps: AdminMap[]
  civs: KnownCiv[]
  mapTypes: readonly string[]
  defaultCivScore: number
  forced: string | null
  lastSelected: string | null
}>()

/**
 * Probabilidades en edicion. Se vuelven a tomar de las props cada vez que la
 * lista cambia: si no, un mapa recien creado no tendria su casilla.
 */
const chances = ref<Record<string, number>>({})

watch(
  () => props.maps,
  (maps) => (chances.value = Object.fromEntries(maps.map((m) => [m.name, m.chance]))),
  { immediate: true }
)

/** Formulario de alta, oculto hasta que se pide: la tabla es lo principal. */
const showNewMap = ref(false)
const newMap = reactive({
  name: '',
  type: '' as string,
  chance: 0,
  copyCivsFrom: props.maps[0]?.name ?? '',
})

const newCiv = reactive({ name: '', score: props.defaultCivScore })

const civSearch = ref('')

const filteredCivs = computed(() => {
  const term = civSearch.value.trim().toLowerCase()
  return term ? props.civs.filter((c) => c.name.toLowerCase().includes(term)) : props.civs
})

/** Cuantos mapas hay en total, para marcar las civs que faltan en alguno. */
const totalMaps = computed(() => props.maps.length)

function saveChance(name: string) {
  router.post(
    '/admin/maps/chance',
    { name, chance: chances.value[name] },
    { preserveScroll: true }
  )
}

function forceMap(name: string | null) {
  router.post('/admin/maps/force', { name }, { preserveScroll: true })
}

function resetChosen() {
  router.post('/admin/maps/reset-chosen', {}, { preserveScroll: true })
}

function createMap() {
  router.post(
    '/admin/maps',
    { ...newMap, type: newMap.type || null, copyCivsFrom: newMap.copyCivsFrom || null },
    {
      preserveScroll: true,
      onSuccess: () => {
        newMap.name = ''
        newMap.chance = 0
        showNewMap.value = false
      },
    }
  )
}

function deleteMap(map: AdminMap) {
  if (!confirm(`¿Eliminar "${map.name}" del catálogo? Las partidas ya jugadas no se tocan.`)) return
  router.post('/admin/maps/delete', { name: map.name }, { preserveScroll: true })
}

function addCivEverywhere() {
  router.post(
    '/admin/civs/add-to-all',
    { ...newCiv },
    {
      preserveScroll: true,
      onSuccess: () => {
        newCiv.name = ''
        newCiv.score = props.defaultCivScore
      },
    }
  )
}

function removeCivEverywhere(name: string) {
  if (!confirm(`¿Quitar "${name}" de todos los mapas?`)) return
  router.post('/admin/civs/remove-from-all', { name }, { preserveScroll: true })
}
</script>

<template>
  <Head title="Admin · Mapas" />

  <AdminLayout>
    <div class="aoe-panel px-6 py-5">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-stone-700 pb-4">
        <div>
          <h1 class="font-heading text-2xl text-bronze-400">Mapas</h1>
          <p class="mt-1 text-sm text-parchment-300">
            La probabilidad se pondera y baja a la mitad cada vez que el mapa sale (hasta 2
            veces). Último mapa jugado:
            <span class="text-bronze-400">{{ lastSelected ?? '—' }}</span>
          </p>
        </div>

        <div class="flex flex-wrap gap-2">
          <button type="button" class="aoe-button" @click="showNewMap = !showNewMap">
            {{ showNewMap ? 'Cancelar' : 'Agregar mapa' }}
          </button>
          <button type="button" class="aoe-button-outline" @click="resetChosen">
            Reiniciar contadores
          </button>
        </div>
      </div>

      <!-- Alta de mapa -->
      <form v-if="showNewMap" class="aoe-card mt-5 p-4" @submit.prevent="createMap">
        <h2 class="aoe-section-title">Mapa nuevo</h2>

        <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label class="block">
            <span class="aoe-label">Nombre</span>
            <input
              v-model="newMap.name"
              type="text"
              required
              placeholder="Ej: Four Lakes"
              class="aoe-input mt-1 w-full"
            />
          </label>

          <label class="block">
            <span class="aoe-label">Tipo</span>
            <select v-model="newMap.type" class="aoe-input mt-1 w-full">
              <option value="">Sin tipo</option>
              <option v-for="type in mapTypes" :key="type" :value="type">{{ type }}</option>
            </select>
          </label>

          <label class="block">
            <span class="aoe-label">Probabilidad</span>
            <input
              v-model.number="newMap.chance"
              type="number"
              min="0"
              max="1000"
              class="aoe-input mt-1 w-full"
            />
          </label>

          <label class="block">
            <span class="aoe-label">Copiar civs de</span>
            <select v-model="newMap.copyCivsFrom" class="aoe-input mt-1 w-full">
              <option value="">Empezar sin civs</option>
              <option v-for="map in maps" :key="map.name" :value="map.name">{{ map.name }}</option>
            </select>
          </label>
        </div>

        <div class="mt-3 flex items-center gap-3">
          <button type="submit" class="aoe-button">Crear mapa</button>
          <p class="text-xs text-parchment-300">
            Copiar las civs de otro mapa evita escribir las 45 a mano; después se ajustan.
            La imagen va en <code class="text-bronze-400">public/maps/</code>, en minúsculas y
            sin espacios.
          </p>
        </div>
      </form>

      <!-- Mapa forzado -->
      <div class="aoe-card mt-5 p-4">
        <p class="font-heading text-parchment-100">Mapa forzado</p>
        <p class="mt-1 text-sm text-parchment-300">
          Se aplica una sola vez y luego vuelve la rotación normal.
        </p>

        <select
          class="aoe-input mt-3 w-full"
          :value="forced ?? ''"
          @change="forceMap(($event.target as HTMLSelectElement).value || null)"
        >
          <option value="">Sin forzar</option>
          <option v-for="map in maps" :key="map.name" :value="map.name">{{ map.name }}</option>
        </select>
      </div>

      <div class="mt-6 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-parchment-300">
              <th class="py-2 font-medium">Mapa</th>
              <th class="w-28 py-2 font-medium">Tipo</th>
              <th class="w-36 py-2 font-medium">Probabilidad</th>
              <th class="w-20 py-2 font-medium">Veces</th>
              <th class="w-28 py-2 font-medium">Civs</th>
              <th class="w-32 py-2 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="map in maps" :key="map.name" class="border-t border-stone-700">
              <td class="py-2">
                <span class="text-parchment-100">{{ map.name }}</span>
                <span
                  v-if="!map.hasImage"
                  class="ml-2 text-xs text-parchment-300"
                  :title="`Falta public/maps/${map.slug}.png`"
                >
                  sin imagen
                </span>
              </td>
              <td class="py-2 text-parchment-300">{{ map.type ?? '—' }}</td>
              <td class="py-2">
                <div class="flex items-center gap-2">
                  <input
                    v-model.number="chances[map.name]"
                    type="number"
                    min="0"
                    max="1000"
                    class="aoe-input w-20 py-1"
                  />
                  <button
                    type="button"
                    class="text-xs text-bronze-400 hover:underline"
                    :disabled="chances[map.name] === map.chance"
                    :class="chances[map.name] === map.chance ? 'opacity-40' : ''"
                    @click="saveChance(map.name)"
                  >
                    Guardar
                  </button>
                </div>
              </td>
              <td class="py-2 text-parchment-300">{{ map.chosenTimes }}</td>
              <td class="py-2">
                <Link
                  :href="`/admin/maps/${map.slug}/civs`"
                  class="text-bronze-400 hover:underline"
                  :class="map.civCount ? '' : 'text-danger-500'"
                >
                  {{ map.civCount }} civs
                </Link>
              </td>
              <td class="py-2 text-right">
                <button
                  type="button"
                  class="text-xs text-danger-500 hover:underline"
                  @click="deleteMap(map)"
                >
                  Eliminar
                </button>
              </td>
            </tr>

            <tr v-if="!maps.length">
              <td colspan="6" class="py-8 text-center text-parchment-300">
                No hay mapas cargados. Usa <code>node ace seed:maps</code> o crea uno arriba.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Civilizaciones, a nivel de toda la liga -->
    <div class="aoe-panel mt-5 px-6 py-5">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-stone-700 pb-4">
        <div>
          <h2 class="font-heading text-2xl text-bronze-400">Civilizaciones</h2>
          <p class="mt-1 max-w-2xl text-sm text-parchment-300">
            El puntaje de cada civilización se define <strong>por mapa</strong> y se edita desde
            la columna «civs» de la tabla de arriba. Acá se agregan o quitan de todos los mapas
            de una vez, para cuando sale una civilización nueva.
          </p>
        </div>

        <input
          v-model="civSearch"
          type="search"
          placeholder="Buscar civilización..."
          class="aoe-input w-52 text-sm"
        />
      </div>

      <form class="aoe-card mt-4 flex flex-wrap items-end gap-3 p-4" @submit.prevent="addCivEverywhere">
        <label class="block">
          <span class="aoe-label">Nueva civilización</span>
          <input
            v-model="newCiv.name"
            type="text"
            required
            placeholder="Ej: Jurchens"
            class="aoe-input mt-1 w-52"
          />
        </label>

        <label class="block">
          <span class="aoe-label">Puntaje inicial</span>
          <input
            v-model.number="newCiv.score"
            type="number"
            min="0"
            max="100"
            class="aoe-input mt-1 w-24"
          />
        </label>

        <button type="submit" class="aoe-button">Agregar a todos los mapas</button>

        <p class="text-xs text-parchment-300">
          Se agrega solo a los mapas que no la tengan; a los que ya la califican no se les toca
          el puntaje.
        </p>
      </form>

      <div class="mt-4 overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="text-left text-parchment-300">
              <th class="py-2 font-medium">Civilización</th>
              <th class="w-32 py-2 font-medium">En mapas</th>
              <th class="w-32 py-2 font-medium">Promedio</th>
              <th class="w-32 py-2 text-right font-medium">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="civ in filteredCivs" :key="civ.name" class="border-t border-stone-700">
              <td class="py-2 text-parchment-100">{{ civ.name }}</td>
              <td class="py-2" :class="civ.maps < totalMaps ? 'text-bronze-400' : 'text-parchment-300'">
                {{ civ.maps }} / {{ totalMaps }}
              </td>
              <td class="py-2 text-parchment-300">{{ civ.average }}</td>
              <td class="py-2 text-right">
                <button
                  type="button"
                  class="text-xs text-danger-500 hover:underline"
                  @click="removeCivEverywhere(civ.name)"
                >
                  Quitar de todos
                </button>
              </td>
            </tr>

            <tr v-if="!filteredCivs.length">
              <td colspan="4" class="py-8 text-center text-parchment-300">
                No hay civilizaciones que coincidan.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </AdminLayout>
</template>
