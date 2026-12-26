import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  base: './',
  plugins: [vue()],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    // The preload polyfill uses fetch(), which our CSP (connect-src 'none') forbids.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 4000
  },
  test: { environment: 'node', include: ['tests/**/*.test.js'], testTimeout: 60000 }
})
