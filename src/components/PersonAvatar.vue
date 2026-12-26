<script setup>
import { computed } from 'vue'
import { useData } from '../stores/data.js'
const props = defineProps({ id: { type: String, default: '' }, size: { type: Number, default: 24 }, name: Boolean, link: Boolean })
const data = useData()
const p = computed(() => data.ctx.people.get(props.id))
const initials = computed(() => (p.value?.name ?? '').trim().split(/\s+/).map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase())
</script>
<template>
  <span class="a">
    <span v-if="p" class="face" :class="{ off: !p.active }" :style="{ width: size + 'px', height: size + 'px', background: p.color, fontSize: size * 0.4 + 'px' }" :title="name ? undefined : p.name" :aria-label="name ? undefined : p.name" role="img">{{ initials }}</span>
    <span v-else class="face none" :style="{ width: size + 'px', height: size + 'px' }" title="Unassigned" aria-label="Unassigned" role="img"><el-icon :size="size * 0.55"><IUser /></el-icon></span>
    <span v-if="name" class="clip" :class="{ faint: !p }">{{ p?.name ?? 'Unassigned' }}</span>
  </span>
</template>
<style scoped>
.a { display: inline-flex; align-items: center; gap: 8px; min-width: 0; max-width: 100%; }
.face { display: inline-grid; place-items: center; border-radius: 50%; color: #fff; font-weight: 650; flex: none; letter-spacing: 0.01em; }
.face.off { opacity: 0.45; }
.none { background: transparent; border: 1px dashed var(--line-strong); color: var(--ink-3); }
</style>
