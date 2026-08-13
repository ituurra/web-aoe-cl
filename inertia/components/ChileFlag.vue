<script setup lang="ts">
/**
 * Bandera de Chile en SVG, con las proporciones oficiales 2:3.
 * El canton azul es un cuadrado del alto de la franja blanca y la estrella
 * de cinco puntas va centrada en el.
 */
withDefaults(defineProps<{ class?: string }>(), { class: 'h-5' })
</script>

<template>
  <svg
    :class="$props.class"
    viewBox="0 0 300 200"
    xmlns="http://www.w3.org/2000/svg"
    role="img"
    aria-label="Bandera de Chile"
  >
    <rect width="300" height="100" fill="#ffffff" />
    <rect y="100" width="300" height="100" fill="#d52b1e" />
    <rect width="100" height="100" fill="#0039a6" />
    <polygon
      fill="#ffffff"
      points="50.00,20.00 56.74,40.73 78.53,40.73 60.90,53.54 67.63,74.27 50.00,61.46 32.37,74.27 39.10,53.54 21.47,40.73 43.26,40.73"
    />
  </svg>
</template>
