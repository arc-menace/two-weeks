import { afterEach, describe, expect, it } from 'vitest'
import { compile } from '@intlify/core-base'
import { messages } from '../../src/i18n/messages'
import {
    decimalMark,
    formatList,
    formatNumber,
    hasMessage,
    initLocale,
    setLanguage,
    SUPPORTED_LOCALES,
    t,
    tm,
    uiLocale,
} from '../../src/i18n'
import '../../src/i18n/translations'
import { LANGUAGES } from '../../src/shared/language'
import { decodeWireMessage, encodeWireMessage } from '../../src/i18n/wire'

type Tree = { [key: string]: string | Tree }

function* leaves(tree: Tree, prefix = ''): Generator<[string, string]> {
    for (const [key, value] of Object.entries(tree)) {
        if (typeof value === 'string') yield [prefix + key, value]
        else yield* leaves(value, `${prefix}${key}.`)
    }
}

afterEach(() => initLocale('en-US'))

describe('the catalog', () => {
    // A stray `@`, `{` or `|` in English text is message syntax, and only fails when that message renders
    it.each(SUPPORTED_LOCALES)('compiles every message in %s', (locale) => {
        const broken: string[] = []
        for (const [key, source] of leaves(messages[locale] as Tree)) {
            compile(source, {
                key,
                locale,
                onError: (err) => broken.push(`${key}: ${err.message}`),
            })
        }
        expect(broken).toEqual([])
    })
})

describe.each(SUPPORTED_LOCALES.filter((l) => l !== 'en'))('the %s translation', (locale) => {
    const english = new Map(leaves(messages.en))
    const translated = [...leaves(messages[locale] as Tree)]
    const placeholders = (text: string) =>
        [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort()

    // A missing message is fine and shows in English; a leftover one is dead text
    it('has only keys English has', () => {
        expect(translated.map(([key]) => key).filter((key) => !english.has(key))).toEqual([])
    })

    it('keeps each message’s placeholders', () => {
        for (const [key, text] of translated)
            expect(placeholders(text), key).toEqual(placeholders(english.get(key) ?? ''))
    })

    // Choices are picked by position, so one more or fewer shows the wrong one
    it('keeps each message’s number of plural choices', () => {
        for (const [key, text] of translated)
            expect(text.split('|').length, key).toBe(english.get(key)?.split('|').length)
    })
})

describe('t', () => {
    it('answers in the picked language', () => {
        setLanguage('de')
        expect(t('common.save')).toBe('Speichern')
        setLanguage(null)
        expect(t('common.save')).toBe('Save')
    })

    it('counts zero as singular in French, unless the message words zero itself', () => {
        const count = (n: number) => t('shared.companyList.applicationCount', { count: n }, n)
        const characters = (n: number) => t('dev.aiTraceView.folded', { count: n }, n)
        setLanguage('fr')
        expect(count(0)).toBe('Aucune candidature')
        expect(count(1)).toBe('1 candidature')
        expect(count(2)).toBe('2 candidatures')
        // The singular choice also words none, so it can't speak of "its application"
        expect(t('settings.jobSearchSettings.deletePrompt', { name: 'A', count: 0 }, 0)).toBe(
            'Supprimer «\u00a0A\u00a0» (0 candidature)\u202f?',
        )
        expect(characters(0)).toBe(characters(1).replace('1', '0'))
        setLanguage('de')
        expect(characters(0)).toBe(characters(2).replace('2', '0'))
    })

    it('fills placeholders', () => {
        expect(t('errors.common.channelFailed', { channel: 'job:get' })).toBe('job:get failed')
    })

    it('knows its keys', () => {
        expect(hasMessage('common.save')).toBe(true)
        expect(hasMessage('common')).toBe(false)
        expect(hasMessage('Save')).toBe(false)
    })

    it('renders a Message', () => {
        expect(tm({ key: 'common.save' })).toBe('Save')
    })
})

describe('initLocale', () => {
    it('shows English until a language is picked, formatting in the system locale only when it speaks English', () => {
        initLocale('en-IN')
        expect(uiLocale()).toBe('en')
        expect(formatNumber(1234567)).toBe('12,34,567')
        initLocale('de-DE')
        expect(uiLocale()).toBe('en')
        expect(formatNumber(1234567)).toBe('1,234,567')
        initLocale('C')
        expect(uiLocale()).toBe('en')
    })

    it('formats a picked language as the system does when the system speaks it', () => {
        initLocale('es-ES', 'es-MX')
        expect(uiLocale()).toBe('es-MX')
        expect(decimalMark()).toBe(',')
        initLocale('en-US', 'es-MX')
        expect(decimalMark()).toBe('.')
        initLocale('en-US', 'de')
        expect(formatNumber(1234.5)).toBe('1.234,5')
    })

    it('offers every language that has a catalog', () => {
        expect(LANGUAGES.map((l) => l.value).sort()).toEqual([...SUPPORTED_LOCALES].sort())
    })

    it('joins lists in the format locale', () => {
        expect(formatList(['a', 'b', 'c'])).toBe('a, b, and c')
    })
})

describe('the wire format', () => {
    it('round-trips a message', () => {
        const message = { key: 'errors.common.channelFailed' as const, params: { channel: 'x' } }
        expect(decodeWireMessage(encodeWireMessage(message))).toEqual(message)
    })

    it('leaves other text alone', () => {
        expect(decodeWireMessage('Not found')).toBeNull()
        expect(decodeWireMessage('i18n:{broken')).toBeNull()
        expect(decodeWireMessage('i18n:{"key":"no.such.key"}')).toBeNull()
    })
})
