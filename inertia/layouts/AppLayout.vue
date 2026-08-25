<script setup lang="ts">
import { Link, router, usePage } from '@inertiajs/vue3'
import { computed } from 'vue'
import ChileFlag from '~/components/ChileFlag.vue'
import { soundEnabled, toggleSound } from '~/lib/sound'

const page = usePage()
const player = computed(() => page.props.player as any)
const currentUrl = computed(() => page.url)
const flashError = computed(() => (page.props.flash as any)?.error ?? null)
const flashSuccess = computed(() => (page.props.flash as any)?.success ?? null)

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
            href="/jornada"
            class="rounded-sm px-3 py-1.5 transition hover:bg-stone-700"
            :class="isActive('/jornada') ? 'text-bronze-400' : 'text-parchment-200'"
          >
            Jornada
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

        <!-- El sonido de derrota se puede apagar; queda recordado en este
             navegador. Al encenderlo suena una vez, de muestra. -->
        <button
          type="button"
          class="rounded-sm p-1.5 text-parchment-300 transition hover:bg-stone-700 hover:text-bronze-400"
          :title="soundEnabled ? 'Sonido activado' : 'Sonido apagado'"
          :aria-label="soundEnabled ? 'Apagar sonido' : 'Activar sonido'"
          @click="toggleSound(Boolean(page.props.hasDefeatSound))"
        >
          <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M11 5 6 9H2v6h4l5 4V5z" />
            <template v-if="soundEnabled">
              <path d="M15.5 8.5a5 5 0 0 1 0 7" />
              <path d="M18.5 5.5a9 9 0 0 1 0 13" />
            </template>
            <template v-else>
              <path d="m22 9-6 6" />
              <path d="m16 9 6 6" />
            </template>
          </svg>
        </button>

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

      <div
        v-if="flashSuccess"
        class="mb-6 rounded-sm border border-forest-500 bg-forest-500/10 px-4 py-3 text-sm text-parchment-100"
      >
        {{ flashSuccess }}
      </div>

      <slot />
    </main>
  </div>
</template>
