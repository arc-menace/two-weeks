// The guards for effort and model values that arrive over IPC or from stored
// settings. Anything that passes is handed to the provider as a flag or env var.
import { describe, expect, it } from 'vitest'
import {
    AI_EFFORTS,
    DEFAULT_AI_EFFORT,
    MAX_INTERVIEW_MESSAGE_LENGTH,
    isAiEffort,
    modelOrDefault,
} from '../../src/shared/ai'

describe('modelOrDefault', () => {
    const MODELS = [
        { id: 'big', label: 'Big', supportsEffort: true },
        { id: 'small', label: 'Small', supportsEffort: false },
    ]

    it('keeps a model the provider offers', () => {
        expect(modelOrDefault(MODELS, 'small', 'big')).toBe('small')
    })

    it.each([
        ['a model the provider dropped', 'retired'],
        ['a different case', 'BIG'],
        ['null', null],
        ['undefined', undefined],
        ['a number', 5],
    ])('falls back for %s', (_label, value) => {
        expect(modelOrDefault(MODELS, value, 'big')).toBe('big')
    })

    it('takes the model a saved id has since been folded into', () => {
        const folded = {
            id: 'g',
            label: 'G',
            supportsEffort: true,
            variantIds: ['g-low', 'g-xhigh'],
        }
        expect(modelOrDefault([...MODELS, folded], 'g-xhigh', 'big')).toBe('g')
    })

    it('takes the first offered model when the fallback is not offered either', () => {
        expect(modelOrDefault(MODELS, null, 'gone')).toBe('big')
    })
})

describe('isAiEffort', () => {
    it.each(AI_EFFORTS)('accepts %s', (effort) => {
        expect(isAiEffort(effort)).toBe(true)
    })

    it.each([
        ['an unknown level', 'extreme'],
        ['an empty string', ''],
        ['a different case', 'LOW'],
        ['a padded level', ' low'],
        ['null', null],
        ['undefined', undefined],
        ['a number', 0],
        ['an array holding a real level', ['low']],
    ])('rejects %s', (_label, value) => {
        expect(isAiEffort(value)).toBe(false)
    })

    it('has a default that is itself a known level', () => {
        expect(isAiEffort(DEFAULT_AI_EFFORT)).toBe(true)
    })
})

describe('MAX_INTERVIEW_MESSAGE_LENGTH', () => {
    it('is a positive whole number of characters', () => {
        expect(Number.isInteger(MAX_INTERVIEW_MESSAGE_LENGTH)).toBe(true)
        expect(MAX_INTERVIEW_MESSAGE_LENGTH).toBeGreaterThan(0)
    })
})
