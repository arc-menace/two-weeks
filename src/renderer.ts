// First, so window.api is in place before any module that reads it.
import './api'
import './index.css'
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { router } from './router'
import App from './App.vue'
import LogWindow from './components/dev/LogWindow.vue'
import { trackScrollbarStyle } from './scrollbars'
import { initLocale, uiLocale } from './i18n'
import './i18n/translations'
import { createAppI18n } from './i18n/vue'
import { reportRendererErrors } from './composables/crashReports'

trackScrollbarStyle()
// Before anything formats text: nothing watches the locale, so it is set once
initLocale(navigator.language, window.startupLanguage)
document.documentElement.lang = uiLocale()

const pinia = createPinia()
// main.ts's log window loads this same page with #logs, so it gets the preload and styles for free.
const app = createApp(location.hash === '#logs' ? LogWindow : App)

app.use(pinia)
app.use(createAppI18n())
app.use(router)
reportRendererErrors(app)

// Mounted right away rather than waiting on the store: App.vue shows the
// splash screen (logo reveal, then a loading bar if needed) while it loads
// data in the background, instead of the empty #app div this used to leave
// on screen until that finished.
app.mount('#app')
