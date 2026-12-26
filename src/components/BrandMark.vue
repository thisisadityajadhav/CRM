<script setup>
defineProps({ size: { type: Number, default: 28 }, logo: { type: String, default: '' } })
</script>
<template>
  <img v-if="logo" :src="logo" alt="" :style="{ height: size + 'px', maxWidth: size * 4 + 'px', objectFit: 'contain', borderRadius: '6px' }" />
  <svg v-else :width="size" :height="size" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#4f46e5" /><path d="M10 22.5V9.5l12 13v-13" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" /></svg>
</template>
