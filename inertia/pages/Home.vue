<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3'
import AppLayout from '~/layouts/AppLayout.vue'

defineProps<{
  steamEnabled: boolean
  testPlayers: Array<{ userId: string; displayName: string; isAdmin: boolean }>
}>()
</script>

<template>
  <Head title="Inicio" />

  <AppLayout>
    <div class="mx-auto max-w-2xl">
      <div class="aoe-panel px-8 py-10 text-center">
        <h1 class="font-heading text-4xl font-bold text-bronze-400">AoE2 Ranked</h1>
        <p class="mt-3 text-parchment-200">
          Matchmaking con ELO propio para 1v1 y partidas por equipos.
        </p>

        <div class="mt-8">
          <a v-if="steamEnabled" href="/auth/steam/redirect" class="aoe-button text-base">
            Entrar con Steam
          </a>
          <p v-else class="rounded-sm border border-stone-700 px-4 py-3 text-sm text-parchment-300">
            El login de Steam está desactivado: falta <code class="text-bronze-400">STEAM_API_KEY</code>
            en el archivo <code class="text-bronze-400">.env</code>.
          </p>
        </div>
      </div>

      <div v-if="testPlayers.length" class="aoe-panel mt-6 px-6 py-5">
        <h2 class="font-heading text-lg text-bronze-400">Usuarios de prueba</h2>
        <p class="mt-1 text-sm text-parchment-300">
          Entran sin pasar por Steam. Abre varias ventanas para llenar una cola de equipos.
        </p>

        <div class="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <a
            v-for="test in testPlayers"
            :key="test.userId"
            :href="`/auth/dev-login/${test.userId}`"
            class="aoe-button-outline flex-col !px-2 !py-3 text-sm"
          >
            <span>{{ test.displayName }}</span>
            <span v-if="test.isAdmin" class="text-xs font-normal text-parchment-300">admin</span>
          </a>
        </div>
      </div>

      <div class="mt-6 text-center">
        <Link href="/rankings" class="text-sm text-parchment-300 underline hover:text-bronze-400">
          Ver clasificación
        </Link>
      </div>
    </div>
  </AppLayout>
</template>
