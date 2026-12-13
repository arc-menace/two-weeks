// useEffectiveDark decides whether the whole app renders dark: an explicit
// user choice wins, otherwise the OS setting, and the OS setting is tracked
// live. theme.ts reads matchMedia once at import, so each test stubs it first
// and imports the module fresh.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DeviceSettings } from '../../../src/models'
import { buildDeviceSettings } from '../helpers/models'

type Listener = (event: { matches: boolean }) => void

let listeners: Listener[]
let addEventListener: ReturnType<typeof vi.fn>
let matchMedia: ReturnType<typeof vi.fn>

function stubSystemTheme(prefersDark: boolean) {
    listeners = []
    addEventListener = vi.fn((_type: string, listener: Listener) => listeners.push(listener))
    matchMedia = vi.fn(() => ({ matches: prefersDark, addEventListener }))
    vi.stubGlobal('matchMedia', matchMedia)
}

const systemChangesTo = (prefersDark: boolean) => {
    for (const listener of listeners) listener({ matches: prefersDark })
}

async function setup(prefersDark: boolean, theme?: DeviceSettings['theme'] | 'no user') {
    stubSystemTheme(prefersDark)
    vi.resetModules()
    const { createPinia, setActivePinia } = await import('pinia')
    setActivePinia(createPinia())
    const { useDeviceSettingsStore } = await import('../../../src/store/deviceSettings')
    const { useEffectiveDark } = await import('../../../src/composables/theme')
    const deviceStore = useDeviceSettingsStore()
    if (theme !== 'no user') deviceStore.settings = buildDeviceSettings({ theme: theme ?? null })
    return { store: deviceStore, dark: useEffectiveDark() }
}

beforeEach(() => {
    vi.resetModules()
})

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('useEffectiveDark', () => {
    it.each<[string, boolean, DeviceSettings['theme'], boolean]>([
        ['follows a dark system when the user has no preference', true, null, true],
        ['follows a light system when the user has no preference', false, null, false],
        ['is dark when the user chose dark, on a light system', false, 'dark', true],
        ['is dark when the user chose dark, on a dark system', true, 'dark', true],
        ['is light when the user chose light, on a dark system', true, 'light', false],
        ['is light when the user chose light, on a light system', false, 'light', false],
    ])('%s', async (_, prefersDark, theme, expected) => {
        const { dark } = await setup(prefersDark, theme)
        expect(dark.value).toBe(expected)
    })

    it.each([
        [true, true],
        [false, false],
    ])(
        'follows the system (dark: %s) before the user has loaded',
        async (prefersDark, expected) => {
            const { dark } = await setup(prefersDark, 'no user')
            expect(dark.value).toBe(expected)
        },
    )

    // sc-505: main stamped the first frame by the same rule; the page mustn't flip it before it knows better.
    it('shows the theme main opened the window in until the settings load', async () => {
        vi.stubGlobal('startupTheme', 'dark')
        const { dark, store } = await setup(false, 'no user')
        expect(dark.value).toBe(true)
        store.settings = buildDeviceSettings({ theme: 'light' })
        expect(dark.value).toBe(false)
    })

    it('tracks the system theme changing while the user has no preference', async () => {
        const { dark } = await setup(false, null)
        expect(dark.value).toBe(false)
        systemChangesTo(true)
        expect(dark.value).toBe(true)
        systemChangesTo(false)
        expect(dark.value).toBe(false)
    })

    it('ignores the system changing once the user has chosen', async () => {
        const { dark } = await setup(false, 'light')
        systemChangesTo(true)
        expect(dark.value).toBe(false)
    })

    it('reacts to the user changing their choice', async () => {
        const { dark, store } = await setup(false, null)
        store.settings = buildDeviceSettings({ theme: 'dark' })
        expect(dark.value).toBe(true)
        store.settings = buildDeviceSettings({ theme: 'light' })
        expect(dark.value).toBe(false)
        store.settings = buildDeviceSettings({ theme: null })
        expect(dark.value).toBe(false)
    })

    it('falls back to the system when a saved choice is cleared', async () => {
        const { dark, store } = await setup(true, 'light')
        expect(dark.value).toBe(false)
        store.settings = buildDeviceSettings({ theme: null })
        expect(dark.value).toBe(true)
    })

    it('listens to the system once, however many callers there are', async () => {
        await setup(false, null)
        const { useEffectiveDark } = await import('../../../src/composables/theme')
        useEffectiveDark()
        useEffectiveDark()
        expect(addEventListener).toHaveBeenCalledTimes(1)
        expect(addEventListener).toHaveBeenCalledWith('change', expect.any(Function))
    })

    it('asks the system about dark mode specifically', async () => {
        await setup(false, null)
        expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)')
    })

    it('gives every caller the same answer', async () => {
        const { dark } = await setup(false, null)
        const { useEffectiveDark } = await import('../../../src/composables/theme')
        const other = useEffectiveDark()
        systemChangesTo(true)
        expect(other.value).toBe(true)
        expect(dark.value).toBe(true)
    })
})
