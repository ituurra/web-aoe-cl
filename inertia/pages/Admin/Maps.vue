<script setup lang="ts">
import { Head, router } from '@inertiajs/vue3'
import { reactive } from 'vue'
import AdminLayout from '~/layouts/AdminLayout.vue'

interface AdminMap {
  name: string
  chance: number
  type: string | null
  chosenTimes: number
  civCount: number
}

const props = defineProps<{
  maps: AdminMap[]
  forced: { solo: string | null; team: string | null }
  lastSelected: string | null
}>()

const chances = reactive<Record<string, number>>(
  Object.fromEntries(props.maps.map((m) => [m.name, m.chance]))
)

function saveChance(name: string) {
  router.post('/admin/maps/chance', { name, chance: chances[name] }, { preserveScroll: true })
}

function forceMap(mode: 'solo' | 'team', name: string | null) {
  router.post('/admin/maps/force', { mode, name }, { preserveScroll: true })
}

function resetChosen() {
  router.post('/admin/maps/reset-chosen', {}, { preserveScroll: true })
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
            La probabilidad se pondera y baja a la mitad cada vez que el mapa sale (hasta 2 veces).
            Último mapa jugado: <span class="text-bronze-400">{{ lastSelected ?? '—' }}</span>
          </p>
        </div>
        <button type="button" class="aoe-button-outline" @click="resetChosen">
          Reiniciar contadores
        </button>
      </div>

      <div class="mt-5 grid gap-4 sm:grid-cols-2">
        <div
          v-for="mode in [
            { key: 'solo' as const, label: '1v1' },
            { key: 'team' as const, label: 'Equipos' },
          ]"
          :key="mode.key"
          class="rounded-sm border border-stone-700 px-4 py-3"
        >
          <p class="font-heading text-parchment-100">Mapa forzado — {{ mode.label }}</p>
          <p class="mt-1 text-sm text-parchment-300">
            Se aplica una sola vez y luego vuelve la rotación normal.
          </p>

          <div class="mt-3 flex gap-2">
            <select
              class="aoe-input flex-1"
              :value="forced[mode.key] ?? ''"
              @change="forceMap(mode.key, ($event.target as HTMLSelectElement).value || null)"
            >
              <option value="">Sin forzar</option>
              <option v-for="map in maps" :key="map.name" :value="map.name">{{ map.name }}</option>
            </select>
          </div>
        </div>
      </div>

      <table class="mt-6 w-full text-sm">
        <thead>
          <tr class="text-left text-parchment-300">
            <th class="py-2 font-medium">Mapa</th>
            <th class="w-28 py-2 font-medium">Tipo</th>
            <th class="w-32 py-2 font-medium">Probabilidad</th>
            <th class="w-24 py-2 font-medium">Veces</th>
            <th class="w-20 py-2 font-medium">Civs</th>
            <th class="w-24 py-2"></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="map in maps" :key="map.name" class="border-t border-stone-700">
            <td class="py-2 text-parchment-100">{{ map.name }}</td>
            <td class="py-2 text-parchment-300">{{ map.type ?? '—' }}</td>
            <td class="py-2">
              <input
                v-model.number="chances[map.name]"
                type="number"
                min="0"
                class="aoe-input w-24 py-1"
              />
            </td>
            <td class="py-2 text-parchment-300">{{ map.chosenTimes }}</td>
            <td class="py-2 text-parchment-300">{{ map.civCount }}</td>
            <td class="py-2 text-right">
              <button
                type="button"
                class="text-sm text-bronze-400 hover:underline"
                :disabled="chances[map.name] === map.chance"
                :class="chances[map.name] === map.chance ? 'opacity-40' : ''"
                @click="saveChance(map.name)"
              >
                Guardar
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </AdminLayout>
</template>
