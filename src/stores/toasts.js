import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useToasts = defineStore('toasts', () => {
  const items = ref([])
  let n = 0
  function push(tone, title, text = '', { undo = null, ms = tone === 'error' ? 9000 : undo ? 7000 : 4000 } = {}) {
    const id = ++n
    items.value = [...items.value.slice(-1), { id, tone, title, text, undo }]
    setTimeout(() => dismiss(id), ms)
  }
  const dismiss = (id) => { items.value = items.value.filter((t) => t.id !== id) }
  return {
    items, dismiss,
    success: (t, x, o) => push('success', t, x, o), info: (t, x, o) => push('info', t, x, o), error: (t, x, o) => push('error', t, x, o)
  }
})
