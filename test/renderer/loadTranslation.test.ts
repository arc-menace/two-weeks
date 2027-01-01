// The renderer loads only the picked language's catalog at startup; whatever goes wrong there, the app must
// still start, in English.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_LOCALE, initLocale, SUPPORTED_LOCALES, t } from '../../src/i18n'
import { CATALOG_LOADERS, loadTranslation } from '../../src/i18n/loadTranslation'
import { messages } from '../../src/i18n/messages'

const translated = SUPPORTED_LOCALES.filter((locale) => locale !== DEFAULT_LOCALE)
const registered = messages as Record<string, unknown>

beforeEach(() => {
    for (const locale of translated) delete registered[locale]
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    initLocale('en-US')
})

describe('a supported language', () => {
    it('has a loader for every language but English, and no others', () => {
        expect(Object.keys(CATALOG_LOADERS).sort()).toEqual([...translated].sort())
    })

    it.each(translated)('%s loads and registers its own catalog only', async (locale) => {
        expect(await loadTranslation(locale)).toBe(true)
        expect(Object.keys(registered).sort()).toEqual([DEFAULT_LOCALE, locale].sort())
        expect(console.warn).not.toHaveBeenCalled()
    })

    it.each(translated)('%s shows its own text once loaded', async (locale) => {
        const english = t('common.cancel')
        await loadTranslation(locale)
        initLocale('en-US', locale)
        expect(t('common.cancel')).not.toBe(english)
    })

    it('needs nothing loaded for English', async () => {
        const load = vi.fn()
        expect(await loadTranslation(DEFAULT_LOCALE, { en: load })).toBe(true)
        expect(load).not.toHaveBeenCalled()
        expect(Object.keys(registered)).toEqual([DEFAULT_LOCALE])
    })
})

describe('falling back to English', () => {
    it.each(['xx', '', 'DE', 'en-GB', 'constructor', '__proto__'])(
        'reports %j as not loaded and registers nothing',
        async (locale) => {
            expect(await loadTranslation(locale)).toBe(false)
            expect(Object.keys(registered)).toEqual([DEFAULT_LOCALE])
        },
    )

    it('reports a catalog that fails to load, without throwing', async () => {
        const load = () => Promise.reject(new Error('chunk missing'))
        expect(await loadTranslation('de', { de: load })).toBe(false)
        expect(registered.de).toBeUndefined()
        expect(console.warn).toHaveBeenCalledOnce()
    })

    it('reports a loader that throws before it returns a promise', async () => {
        const load = () => {
            throw new Error('no import')
        }
        expect(await loadTranslation('de', { de: load })).toBe(false)
        expect(registered.de).toBeUndefined()
    })

    it('gives up on a catalog that takes too long, and drops it when it arrives late', async () => {
        vi.useFakeTimers()
        let arrive!: (module: { default: object }) => void
        const load = () => new Promise<{ default: object }>((resolve) => (arrive = resolve))
        const result = loadTranslation('de', { de: load }, 1000)

        await vi.advanceTimersByTimeAsync(999)
        expect(registered.de).toBeUndefined()
        await vi.advanceTimersByTimeAsync(1)
        expect(await result).toBe(false)

        arrive({ default: { common: { cancel: 'Abbrechen' } } })
        await vi.advanceTimersByTimeAsync(0)
        expect(registered.de).toBeUndefined()
    })

    it('leaves no timer running after a catalog that loads in time', async () => {
        vi.useFakeTimers()
        const load = () => Promise.resolve({ default: {} })
        expect(await loadTranslation('de', { de: load }, 1000)).toBe(true)
        expect(vi.getTimerCount()).toBe(0)
    })
})
