// Mounts one component without App.vue, which needs Electron's window.api.
// Serve with the renderer-web launch config, then open
// /dev/harness/?fixture=<file in fixtures/>&theme=dark&lang=de (theme and lang are optional).
import '../../src/index.css'
import { createApp, h, type Component } from 'vue'
import { createPinia, setActivePinia } from 'pinia'

import { trackScrollbarStyle } from '../../src/scrollbars'
import { initLocale, isLocale } from '../../src/i18n'
import '../../src/i18n/translations'
import { createAppI18n } from '../../src/i18n/vue'
import { useUserStore } from '../../src/store/user'
import { buildUser } from '../../test/renderer/helpers/models'

const fixtures = import.meta.glob<Component>('./fixtures/*.ts', { import: 'default' })
const names = Object.keys(fixtures).map((path) => path.slice('./fixtures/'.length, -'.ts'.length))

const params = new URLSearchParams(location.search)
const dark = params.get('theme') === 'dark'
const name = params.get('fixture')

// index.css keys its dark tokens off this, as App.vue sets it in the app.
if (dark) document.documentElement.dataset.theme = 'dark'
trackScrollbarStyle()
const lang = params.get('lang')
initLocale(navigator.language, isLocale(lang) ? lang : null)

const load = name ? fixtures[`./fixtures/${name}.ts`] : undefined
const Fixture: Component = load
    ? await load()
    : { render: () => h('p', `Pick a fixture: ?fixture=${names.join(' | ')}`) }

const pinia = createPinia()
setActivePinia(pinia)
// Loaded, as App.vue's initStore() leaves it; a fixture may set its own.
useUserStore().user = buildUser()

createApp({ render: () => h('div', { style: 'padding: 1.5rem' }, h(Fixture)) })
    .use(pinia)
    .use(createAppI18n())
    .mount('#app')
