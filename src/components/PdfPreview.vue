<script setup>
/** Draws the actual PDF, page by page, so the preview cannot differ from the download. */
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs?worker'
const props = defineProps({ bytes: { type: Uint8Array, default: null }, title: { type: String, default: 'Report' } })
const emit = defineEmits(['pages'])
const box = ref(), pages = ref([]), width = ref(0), failed = ref('')
const doc = shallowRef(null)
let worker = null, port = null, observer = null, sizer = null, turn = 0, timer = 0
const drawn = new Map() // page number -> render task

async function open(bytes) {
  const mine = ++turn
  if (!bytes) return
  port ??= new PdfWorker()
  worker ??= new pdfjs.PDFWorker({ port })
  try {
    // pdf.js takes ownership of the buffer, so it gets a copy.
    const next = await pdfjs.getDocument({ data: bytes.slice(), worker, isEvalSupported: false, useWasm: false, verbosity: 0 }).promise
    if (mine !== turn) return next.loadingTask.destroy()
    const list = []
    for (let n = 1; n <= next.numPages; n++) {
      const page = await next.getPage(n), [, , w, h] = page.view
      const links = []
      for (const a of await page.getAnnotations()) {
        if (a.subtype !== 'Link' || !(a.url || a.dest)) continue
        const [x1, y1, x2, y2] = a.rect
        links.push({ url: a.url, dest: a.dest, style: { left: `${(x1 / w) * 100}%`, top: `${((h - y2) / h) * 100}%`, width: `${((x2 - x1) / w) * 100}%`, height: `${((y2 - y1) / h) * 100}%` } })
      }
      list.push({ n, ratio: h / w, w, links })
    }
    if (mine !== turn) return next.loadingTask.destroy()
    const old = doc.value
    stopAll()
    doc.value = next; pages.value = list; failed.value = ''
    emit('pages', list.length)
    await nextTick()
    observe()
    old?.loadingTask.destroy()
  } catch (e) { if (mine === turn) failed.value = e.message }
}
function stopAll() { for (const t of drawn.values()) t.cancel(); drawn.clear() }
function observe() {
  observer?.disconnect()
  observer = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) draw(+e.target.dataset.n, e.target) }, { root: box.value, rootMargin: '700px 0px' })
  box.value?.querySelectorAll('[data-n]').forEach((el) => observer.observe(el))
}
async function draw(n, el) {
  if (drawn.has(n) || !doc.value) return
  drawn.set(n, { cancel() {} })
  const current = doc.value, page = await current.getPage(n)
  if (current !== doc.value) return
  const scale = (el.clientWidth / page.view[2]) * Math.min(3, Math.max(2, devicePixelRatio || 1)), viewport = page.getViewport({ scale })
  // Drawn on a fresh canvas and swapped in, so the page never flashes white.
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height)
  const task = page.render({ canvas, viewport })
  drawn.set(n, task)
  try { await task.promise } catch { return }
  if (current === doc.value) el.querySelector('.sheet')?.replaceChildren(canvas)
}
async function go(link) {
  const dest = typeof link.dest === 'string' ? await doc.value.getDestination(link.dest) : link.dest
  if (!dest) return
  const n = (await doc.value.getPageIndex(dest[0])) + 1
  box.value.querySelector(`[data-n="${n}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
watch(() => props.bytes, open)
onMounted(() => {
  sizer = new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width)
    if (Math.abs(w - width.value) < 2) return
    width.value = w
    clearTimeout(timer)
    timer = setTimeout(() => { stopAll(); if (doc.value) observe() }, 150)
  })
  sizer.observe(box.value)
  open(props.bytes)
})
onBeforeUnmount(() => { turn++; clearTimeout(timer); observer?.disconnect(); sizer?.disconnect(); stopAll(); doc.value?.loadingTask.destroy(); worker?.destroy(); port?.terminate() })
</script>
<template>
  <div ref="box" class="pv scroll" tabindex="0" role="region" :aria-label="`Preview of ${title}`">
    <p v-if="failed" role="alert" class="muted" style="text-align: center">The preview could not be drawn. {{ failed }}</p>
    <div v-if="!pages.length && !failed" class="skeleton" style="aspect-ratio: 1 / 1.414; max-width: 760px; margin: 0 auto" />
    <figure v-for="p in pages" :key="p.n" :data-n="p.n" :style="{ aspectRatio: `1 / ${p.ratio}`, maxWidth: p.w > 700 ? '1040px' : '760px' }">
      <div class="sheet" role="img" :aria-label="`Page ${p.n} of ${pages.length}`" />
      <template v-for="(l, i) in p.links" :key="i"><a v-if="l.url" :href="l.url" target="_blank" rel="noopener noreferrer" :style="l.style" :aria-label="`Open ${l.url}`" :title="l.url" /><button v-else :style="l.style" aria-label="Go to this section" @click="go(l)" /></template>
    </figure>
  </div>
</template>
<style scoped>
.pv { height: 100%; padding: 24px; display: flex; flex-direction: column; gap: 20px; }
figure { position: relative; margin: 0 auto; width: 100%; flex: none; background: #fff; border-radius: 4px; box-shadow: var(--shadow-2); overflow: hidden; }
.sheet { position: absolute; inset: 0; } .sheet :deep(canvas) { width: 100%; height: 100%; display: block; }
figure a, figure button { position: absolute; border-radius: 3px; } figure a:hover, figure button:hover { background: rgb(79 70 229 / 0.1); }
.skeleton { width: 100%; flex: none; }
@media (max-width: 700px) { .pv { padding: 12px; gap: 12px; } }
</style>
