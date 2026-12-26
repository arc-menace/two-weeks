// preload.ts against a fake electron. It runs on load, so each test imports it
// fresh. Guards what the sandboxed renderer can reach: window.api has exactly
// the contract's methods, an event listener never sees the IpcRendererEvent
// (it carries `sender`), and the theme stamp only takes dark or light.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiChannels, eventChannels } from '../../../src/shared/ipcContract'
import { LANGUAGE_CHANNEL } from '../../../src/shared/language'
import type { SpellcheckBridge } from '../../../src/shared/spellcheck'

type Listener = (event: unknown, payload: unknown) => void

const electron = vi.hoisted(() => ({
    exposeInMainWorld: vi.fn(),
    invoke: vi.fn<(channel: string, ...args: unknown[]) => Promise<unknown>>(),
    sendSync: vi.fn<(channel: string) => unknown>(),
    on: vi.fn<(channel: string, handler: Listener) => void>(),
    removeListener: vi.fn(),
    isWordMisspelled: vi.fn<(word: string) => boolean>(),
    getWordSuggestions: vi.fn<(word: string) => string[]>(),
}))

vi.mock('electron', () => ({
    contextBridge: { exposeInMainWorld: electron.exposeInMainWorld },
    ipcRenderer: {
        invoke: electron.invoke,
        sendSync: electron.sendSync,
        on: electron.on,
        removeListener: electron.removeListener,
    },
    webFrame: {
        isWordMisspelled: electron.isWordMisspelled,
        getWordSuggestions: electron.getWordSuggestions,
    },
}))

type FakeDocument = {
    documentElement: { dataset: Record<string, string> } | null
    addEventListener: ReturnType<typeof vi.fn>
}

const originalArgv = process.argv
let document: FakeDocument

/** Loads preload with the given extra argv and returns the exposed api. */
async function load(...argv: string[]) {
    process.argv = [...originalArgv, ...argv]
    vi.resetModules()
    await import('../../../src/preload')
    return electron.exposeInMainWorld.mock.calls[0]?.[1] as Record<
        string,
        (...args: unknown[]) => unknown
    >
}

beforeEach(() => {
    for (const fn of Object.values(electron)) fn.mockReset()
    document = { documentElement: { dataset: {} }, addEventListener: vi.fn() }
    vi.stubGlobal('document', document)
})

afterEach(() => {
    process.argv = originalArgv
    vi.unstubAllGlobals()
})

describe('window.api', () => {
    it('is exposed once, as "ipcBridge" for src/api.ts to wrap, beside only "spellcheck" and "startupLanguage"', async () => {
        await load()
        expect(electron.exposeInMainWorld.mock.calls.map(([name]) => name as string)).toEqual([
            'ipcBridge',
            'spellcheck',
            'startupLanguage',
        ])
    })

    it('has exactly the api and event methods of the contract', async () => {
        const api = await load()
        expect(Object.keys(api).sort()).toEqual(
            [...Object.keys(apiChannels), ...Object.keys(eventChannels)].sort(),
        )
    })

    it('exposes only functions', async () => {
        const api = await load()
        for (const value of Object.values(api)) expect(typeof value).toBe('function')
    })

    describe.each(Object.entries(apiChannels))('%s', (method, channel) => {
        it(`invokes ${channel} with its arguments`, async () => {
            const api = await load()
            electron.invoke.mockResolvedValue('result')

            await expect(api[method]?.('a', { b: 1 })).resolves.toBe('result')

            expect(electron.invoke).toHaveBeenCalledWith(channel, 'a', { b: 1 })
        })
    })

    it('rejects with what ipcRenderer.invoke rejects with', async () => {
        const api = await load()
        electron.invoke.mockRejectedValue(new Error('company:get failed'))
        await expect(api.getCompany?.('id')).rejects.toThrow('company:get failed')
    })
})

describe('event subscriptions', () => {
    describe.each(Object.entries(eventChannels))('%s', (method, channel) => {
        it(`listens on ${channel}`, async () => {
            const api = await load()
            api[method]?.(vi.fn())
            expect(electron.on).toHaveBeenCalledOnce()
            expect(electron.on.mock.calls[0]?.[0]).toBe(channel)
        })

        it('hands the listener the payload and never the event', async () => {
            const api = await load()
            const listener = vi.fn()
            api[method]?.(listener)

            const registered = electron.on.mock.calls[0]?.[1] as Listener
            registered({ sender: 'the renderer must not see this' }, { sessionId: 's' })

            expect(listener).toHaveBeenCalledOnce()
            expect(listener).toHaveBeenCalledWith({ sessionId: 's' })
        })

        it('returns a function that removes that exact handler', async () => {
            const api = await load()
            const unsubscribe = api[method]?.(vi.fn()) as () => void
            const registered = electron.on.mock.calls[0]?.[1]

            expect(electron.removeListener).not.toHaveBeenCalled()
            unsubscribe()

            expect(electron.removeListener).toHaveBeenCalledWith(channel, registered)
        })

        it('keeps two subscriptions independent', async () => {
            const api = await load()
            const first = api[method]?.(vi.fn()) as () => void
            api[method]?.(vi.fn())
            const [firstHandler, secondHandler] = electron.on.mock.calls.map((c) => c[1])

            first()

            expect(secondHandler).not.toBe(firstHandler)
            expect(electron.removeListener).toHaveBeenCalledOnce()
            expect(electron.removeListener).toHaveBeenCalledWith(channel, firstHandler)
        })
    })
})

describe('startup language', () => {
    it('is the one main answers with', async () => {
        electron.sendSync.mockReturnValue('de')
        await load()
        expect(electron.sendSync).toHaveBeenCalledExactlyOnceWith(LANGUAGE_CHANNEL)
        expect(electron.exposeInMainWorld).toHaveBeenCalledWith('startupLanguage', 'de')
    })
})

describe('theme stamp', () => {
    it.each(['dark', 'light'])(
        'sets the %s theme at once and again on DOMContentLoaded',
        async (theme) => {
            await load(`--two-weeks-theme=${theme}`)
            expect(document.documentElement?.dataset.theme).toBe(theme)

            expect(document.addEventListener).toHaveBeenCalledOnce()
            const [type, apply] = document.addEventListener.mock.calls[0] as [string, () => void]
            expect(type).toBe('DOMContentLoaded')

            document.documentElement = { dataset: {} }
            apply()
            expect(document.documentElement.dataset.theme).toBe(theme)
        },
    )

    it('skips the stamp on DOMContentLoaded if there is still no root element', async () => {
        document.documentElement = null
        await load('--two-weeks-theme=dark')
        const apply = document.addEventListener.mock.calls[0]?.[1] as () => void

        expect(() => apply()).not.toThrow()
    })

    it('ignores a theme that is neither dark nor light', async () => {
        await load('--two-weeks-theme=<script>')
        expect(document.documentElement?.dataset.theme).toBeUndefined()
        expect(document.addEventListener).not.toHaveBeenCalled()
    })

    it('ignores an empty theme value', async () => {
        await load('--two-weeks-theme=')
        expect(document.documentElement?.dataset.theme).toBeUndefined()
        expect(document.addEventListener).not.toHaveBeenCalled()
    })

    it('leaves the page alone when no theme argument is passed', async () => {
        await load()
        expect(document.documentElement?.dataset.theme).toBeUndefined()
        expect(document.addEventListener).not.toHaveBeenCalled()
    })

    // sc-505: main's theme is the renderer's too, until the renderer's settings load.
    it('hands the page the theme as "startupTheme"', async () => {
        await load('--two-weeks-theme=dark')
        expect(electron.exposeInMainWorld).toHaveBeenCalledWith('startupTheme', 'dark')
    })

    it('hands the page no theme when the argument is not one', async () => {
        await load('--two-weeks-theme=<script>')
        const names = electron.exposeInMainWorld.mock.calls.map(([name]) => name as string)
        expect(names).not.toContain('startupTheme')
    })

    // The page reaches the same theme by the same rule, so there is nothing to protect.
    it('stamps over a theme already on the page', async () => {
        document.documentElement = { dataset: { theme: 'light' } }
        await load('--two-weeks-theme=dark')
        expect(document.documentElement.dataset.theme).toBe('dark')
    })
})

describe('window.spellcheck', () => {
    async function loadSpellcheck() {
        await load()
        return electron.exposeInMainWorld.mock.calls[1]?.[1] as SpellcheckBridge
    }

    it('returns only the words the spellchecker rejects', async () => {
        electron.isWordMisspelled.mockImplementation((word) => word === 'teh')
        const spellcheck = await loadSpellcheck()
        expect(spellcheck.misspelled(['the', 'teh', 'resume'])).toEqual(['teh'])
    })

    it('passes suggestions through', async () => {
        electron.getWordSuggestions.mockReturnValue(['the', 'tech'])
        const spellcheck = await loadSpellcheck()
        expect(spellcheck.suggestions('teh')).toEqual(['the', 'tech'])
        expect(electron.getWordSuggestions).toHaveBeenCalledWith('teh')
    })
})
