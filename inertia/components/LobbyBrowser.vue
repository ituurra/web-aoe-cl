<script setup lang="ts">
/**
 * Salas abiertas de AoE2, para entrar a la de la liga sin buscarla a mano.
 *
 * El botón «Entrar» es un enlace `aoe2de://`, que atiende el propio juego
 * instalado: al pulsarlo Windows abre AoE2 y lo mete en la sala. Si ese
 * protocolo no está registrado (pasa según cómo se instaló el juego), queda el
 * enlace por Steam.
 *
 * El servidor elegido se recuerda en este navegador: quien juega siempre en
 * Chile no tiene que elegirlo cada vez.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'

interface Lobby {
  id: number
  name: string
  region: string
  regionName: string
  players: number
  maxPlayers: number
  passwordProtected: boolean
  joinLink: string
  steamJoinLink: string | null
}

const props = withDefaults(
  defineProps<{
    /** Servidor que se preselecciona la primera vez. */
    defaultRegion?: string
  }>(),
  { defaultRegion: 'chilecentral' }
)

const STORAGE_KEY = 'aoe-lobby-region'

/** Cada cuánto se vuelve a pedir la lista mientras la página está abierta. */
const REFRESH_MS = 15_000

const lobbies = ref<Lobby[]>([])
const loading = ref(false)
const error = ref<string | null>(null)
const search = ref('')
const region = ref(props.defaultRegion)

let timer: ReturnType<typeof setInterval> | null = null

async function load() {
  loading.value = true
  try {
    const response = await fetch('/lobbies', { headers: { accept: 'application/json' } })
    if (!response.ok) throw new Error(`La lista de salas respondió ${response.status}`)

    const data = await response.json()
    lobbies.value = data.lobbies ?? []
    error.value = data.error
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

/** Servidores que tienen salas ahora, con cuántas, para el desplegable. */
const regions = computed(() => {
  const counts = new Map<string, { region: string; name: string; count: number }>()

  for (const lobby of lobbies.value) {
    const entry = counts.get(lobby.region) ?? {
      region: lobby.region,
      name: lobby.regionName,
      count: 0,
    }
    entry.count++
    counts.set(lobby.region, entry)
  }

  return [...counts.values()].sort((a, b) => b.count - a.count)
})

const visible = computed(() => {
  const term = search.value.trim().toLowerCase()

  return lobbies.value
    .filter((lobby) => (region.value === 'todos' ? true : lobby.region === region.value))
    .filter((lobby) => (term ? lobby.name.toLowerCase().includes(term) : true))
})

/**
 * Nombre del servidor guardado cuando no hay ninguna sala suya en la lista:
 * ahí no está el nombre traducido, así que se muestra el valor crudo.
 */
function regionLabel(value: string) {
  return lobbies.value.find((lobby) => lobby.region === value)?.regionName ?? value
}

function chooseRegion(value: string) {
  region.value = value
  try {
    localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // Navegar en privado no debe romper el filtro.
  }
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) region.value = saved
  } catch {
    // Ídem: si no se puede leer, se queda el valor por defecto.
  }

  void load()
  timer = setInterval(() => void load(), REFRESH_MS)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <section class="aoe-panel px-5 py-4">
    <h3 class="aoe-section-title">Salas abiertas en AoE2</h3>
    <p class="mt-1 text-xs text-parchment-300">
      Para entrar a la sala de la partida sin buscarla dentro del juego.
    </p>

    <!-- Apilado y no en una fila: este panel vive en la columna estrecha, donde
         un buscador al lado del desplegable no deja leer ninguno de los dos. -->
    <div class="mt-3 space-y-2">
      <div class="flex items-center gap-2">
        <select
          :value="region"
          class="aoe-input min-w-0 flex-1 py-1 text-sm"
          aria-label="Servidor"
          @change="chooseRegion(($event.target as HTMLSelectElement).value)"
        >
          <option value="todos">Todos los servidores</option>
          <option v-for="r in regions" :key="r.region" :value="r.region">
            {{ r.name }} ({{ r.count }})
          </option>
          <!-- El servidor guardado puede no tener salas ahora mismo. -->
          <option
            v-if="region !== 'todos' && !regions.some((r) => r.region === region)"
            :value="region"
          >
            {{ regionLabel(region) }} (0)
          </option>
        </select>

        <button
          type="button"
          class="shrink-0 text-xs text-parchment-300 hover:text-bronze-400"
          :disabled="loading"
          @click="load"
        >
          {{ loading ? '…' : 'Actualizar' }}
        </button>
      </div>

      <input
        v-model="search"
        type="search"
        placeholder="Buscar por nombre…"
        class="aoe-input w-full py-1 text-sm"
      />
    </div>

    <p v-if="error" class="mt-3 text-xs text-danger-500">
      No se pudo actualizar la lista: {{ error }}
    </p>

    <ul v-if="visible.length" class="mt-3 divide-y divide-stone-700/60">
      <li v-for="lobby in visible" :key="lobby.id" class="flex items-center gap-3 py-2">
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm text-parchment-100">
            {{ lobby.name }}
            <span v-if="lobby.passwordProtected" title="Tiene contraseña">🔒</span>
          </p>
          <p class="text-xs text-parchment-300">
            {{ lobby.regionName }} · {{ lobby.players }}/{{ lobby.maxPlayers }}
          </p>
        </div>

        <a :href="lobby.joinLink" class="aoe-button-outline shrink-0 px-3 py-1 text-xs">Entrar</a>
        <a
          v-if="lobby.steamJoinLink"
          :href="lobby.steamJoinLink"
          class="shrink-0 text-xs text-parchment-300 hover:text-bronze-400"
          title="Entrar a través de Steam, si el enlace de al lado no abre el juego"
        >
          Steam
        </a>
      </li>
    </ul>

    <p v-else class="mt-3 text-sm text-parchment-300">
      <template v-if="loading">Buscando salas…</template>
      <template v-else-if="lobbies.length">
        No hay salas abiertas con ese filtro. Prueba con «Todos los servidores».
      </template>
      <template v-else>No hay ninguna sala abierta en este momento.</template>
    </p>
  </section>
</template>
