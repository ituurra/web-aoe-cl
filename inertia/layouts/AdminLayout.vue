<script setup lang="ts">
import { Link, usePage } from '@inertiajs/vue3'
import { computed } from 'vue'
import AppLayout from '~/layouts/AppLayout.vue'

const page = usePage()
const currentUrl = computed(() => page.url)

const TABS = [
  { href: '/admin/maps', label: 'Mapas' },
  { href: '/admin/players', label: 'Jugadores' },
  { href: '/admin/matches', label: 'Partidas' },
  { href: '/admin/settings', label: 'Sala' },
]
</script>

<template>
  <AppLayout>
    <nav class="mb-6 flex gap-2 border-b border-stone-700">
      <Link
        v-for="tab in TABS"
        :key="tab.href"
        :href="tab.href"
        class="-mb-px border-b-2 px-4 py-2 font-heading transition"
        :class="
          currentUrl.startsWith(tab.href)
            ? 'border-bronze-500 text-bronze-400'
            : 'border-transparent text-parchment-300 hover:text-parchment-100'
        "
      >
        {{ tab.label }}
      </Link>
    </nav>

    <slot />
  </AppLayout>
</template>
