import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import * as icons from '@element-plus/icons-vue'
import 'element-plus/dist/index.css'
import 'element-plus/theme-chalk/dark/css-vars.css'
import '@fontsource-variable/inter'
import '@fontsource-variable/plus-jakarta-sans'
import './styles/tokens.css'
import './styles/element.css'
import './styles/base.css'
import App from './App.vue'
import router from './router.js'
import { ReadOnlyError } from './stores/session.js'
import { useToasts } from './stores/toasts.js'

const app = createApp(App)
app.use(createPinia()).use(router).use(ElementPlus)
for (const [name, icon] of Object.entries(icons)) app.component(`I${name}`, icon)

// The stores refuse changes in Read only. If anything ever gets that far, say so plainly.
function report(e) {
  const toasts = useToasts()
  if (e instanceof ReadOnlyError) toasts.info('You are in Read only', e.message)
  else { console.error(e); toasts.error('Something went wrong', String(e?.message ?? e)) }
}
app.config.errorHandler = report
addEventListener('unhandledrejection', (e) => { e.preventDefault(); report(e.reason) })
app.mount('#app')
