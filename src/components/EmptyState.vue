<script setup>
defineProps({ icon: { type: String, default: 'Files' }, title: { type: String, required: true }, text: { type: String, default: '' }, small: Boolean })
</script>
<template>
  <div class="empty" :class="{ small }">
    <span class="ico"><el-icon :size="small ? 18 : 24"><component :is="'I' + icon" /></el-icon></span>
    <h3>{{ title }}</h3>
    <p v-if="text" class="muted">{{ text }}</p>
    <div class="row wrap" style="justify-content: center; margin-top: 6px"><slot /></div>
  </div>
</template>
<style scoped>
.empty { display: grid; justify-items: center; text-align: center; gap: 6px; padding: 56px 24px; }
.empty.small { padding: 28px 16px; }
.ico { width: 52px; height: 52px; border-radius: 14px; background: var(--accent-soft); color: var(--accent-ink); display: grid; place-items: center; margin-bottom: 8px; }
.small .ico { width: 38px; height: 38px; border-radius: 11px; }
p { max-width: 420px; }
</style>
