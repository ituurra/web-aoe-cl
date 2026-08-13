<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3'
import { computed } from 'vue'
import ChileFlag from '~/components/ChileFlag.vue'

const page = usePage()
const player = computed(() => page.props.player as any)
const currentUrl = computed(() => page.url)
const flashError = computed(() => (page.props.flash as any)?.error ?? null)

function isActive(path: string) {
  return currentUrl.value.startsWith(path)
}

function logout() {
  router.post('/auth/logout')
}
</script>

<template>
  <div class="min-h-screen bg-stone-900">
    <div class="chile-stripe" />

    <header class="border-b-2 border-bronze-600 bg-stone-800">
      <div class="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3">
        <Link href="/" class="flex items-center gap-2.5">
          <ChileFlag class="h-5 rounded-xs border border-stone-700 shadow-sm" />
          <span class="font-heading text-xl font-bold text-bronze-400">
            AoE2 Ranked <span class="text-parchment-200">Chile</span>
          </span>
        </Link>

        <nav class="flex flex-1 items-center gap-1 text-sm">
          <Link
            v-if="player"
            href="/queue"
            class="rounded-sm px-3 py-1.5 transition hover:bg-stone-700"
            :class="isActive('/queue') ? 'text-bronze-400' : 'text-parchment-200'"
          >
            Cola
          </Link>
          <Link
            href="/rankings"
            class="rounded-sm px-3 py-1.5 transition hover:bg-stone-700"
            :class="isActive('/rankings') ? 'text-bronze-400' : 'text-parchment-200'"
          >
            Clasificación
          </Link>
          <Link
            href="/stats"
            class="rounded-sm px-3 py-1.5 transition hover:bg-stone-700"
            :class="isActive('/stats') ? 'text-bronze-400' : 'text-parchment-200'"
          >
            Estadísticas
          </Link>
          <Link
            v-if="player?.isAdmin"
            href="/admin/maps"
            class="rounded-sm px-3 py-1.5 transition hover:bg-stone-700"
            :class="isActive('/admin') ? 'text-bronze-400' : 'text-parchment-200'"
          >
            Administración
          </Link>
        </nav>

        <div v-if="player" class="flex items-center gap-3">
          <Link :href="`/players/${player.userId}`" class="flex items-center gap-2 text-sm">
            <img
              v-if="player.avatar"
              :src="player.avatar"
              alt=""
              class="h-8 w-8 rounded-sm border border-bronze-600"
            />
            <span class="text-parchment-100">{{ player.displayName }}</span>
          </Link>
          <button type="button" class="text-xs text-parchment-300 hover:text-bronze-400" @click="logout">
            Salir
          </button>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-8">
      <div
        v-if="flashError"
        class="mb-6 rounded-sm border border-danger-500 bg-danger-500/10 px-4 py-3 text-sm text-parchment-100"
      >
        {{ flashError }}
      </div>

      <slot />
    </main>
  </div>
</template>
