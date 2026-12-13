import { describe, expect, it } from 'vitest'
import { compile } from '@intlify/core-base'
import { messages } from '../../src/i18n/messages'
import { formatList, formatNumber, hasMessage, initLocale, t, tm, uiLocale } from '../../src/i18n'
import { decodeWireMessage, encodeWireMessage } from '../../src/i18n/wire'

type Tree = { [key: string]: string | Tree }

function* leaves(tree: Tree, prefix = ''): Generator<[string, string]> {
    for (const [key, value] of Object.entries(tree)) {
        if (typeof value === 'string') yield [prefix + key, value]
        else yield* leaves(value, `${prefix}${key}.`)
    }
}

describe('the catalog', () => {
    // A stray `@`, `{` or `|` in English text is message syntax, and only fails when that message renders
    it('compiles every message', () => {
        const broken: string[] = []
        for (const [key, source] of leaves(messages.en)) {
            compile(source, {
                key,
                locale: 'en',
                onError: (err) => broken.push(`${key}: ${err.message}`),
            })
        }
        expect(broken).toEqual([])
    })
})

describe('t', () => {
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
    it('falls back to English, formatting in the system locale only when it speaks English', () => {
        initLocale('en-IN')
        expect(uiLocale()).toBe('en')
        expect(formatNumber(1234567)).toBe('12,34,567')
        initLocale('de-DE')
        expect(uiLocale()).toBe('en')
        expect(formatNumber(1234567)).toBe('1,234,567')
        initLocale('C')
        expect(uiLocale()).toBe('en')
        initLocale('en-US')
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
