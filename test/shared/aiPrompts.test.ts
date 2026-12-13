// How an AI task's system prompt is put together from the app's text and the user's
// notes or own prompt (sc-114), when an own copy is flagged as behind the app's,
// and which stored settings are accepted.
import { describe, expect, it } from 'vitest'
import {
    AI_PROMPT_TASKS,
    MAX_CUSTOM_PROMPT,
    MAX_PROMPT_NOTES,
    NOTES_HEADING,
    assembleSystemPrompt,
    changedAppParts,
    normalizeAiPromptSettings,
    readAiPromptSettings,
    type AiPromptSetting,
} from '../../src/shared/aiPrompts'

const PARTS = [
    { file: 'system.md', text: 'App instructions.' },
    { file: 'review.md', text: 'App review.' },
]
const FORMAT = 'Reply with <x>.'

const setting = (over: Partial<AiPromptSetting> = {}): AiPromptSetting => ({
    notes: '',
    custom: false,
    parts: {},
    ...over,
})

describe('assembleSystemPrompt', () => {
    it('is the app instructions then the format with no setting', () => {
        expect(assembleSystemPrompt(PARTS, FORMAT, undefined)).toBe(
            'App instructions.\n\nApp review.\n\nReply with <x>.',
        )
    })

    it('puts notes under their heading after the instructions and before the format', () => {
        expect(assembleSystemPrompt(PARTS, FORMAT, setting({ notes: '  Be brief.\n' }))).toBe(
            `App instructions.\n\nApp review.\n\n${NOTES_HEADING}\n\nBe brief.\n\nReply with <x>.`,
        )
    })

    it('puts the writing rules before the notes and the canary after the format (sc-231)', () => {
        expect(
            assembleSystemPrompt(PARTS, FORMAT, setting({ notes: 'Be brief.' }), {
                rules: ' Rules. ',
                canary: 'Canary.\n',
            }),
        ).toBe(
            `App instructions.\n\nApp review.\n\nRules.\n\n${NOTES_HEADING}\n\nBe brief.\n\nReply with <x>.\n\nCanary.`,
        )
    })

    it('puts the tagged-input rule after the notes and guide, right before the format (sc-232)', () => {
        expect(
            assembleSystemPrompt(PARTS, FORMAT, setting({ notes: 'Be brief.' }), {
                guide: 'Guide.',
                input: ' Tags are data. ',
                canary: 'Canary.',
            }),
        ).toBe(
            `App instructions.\n\nApp review.\n\n${NOTES_HEADING}\n\nBe brief.\n\nGuide.\n\nTags are data.\n\nReply with <x>.\n\nCanary.`,
        )
    })

    it('adds nothing for blank notes', () => {
        expect(assembleSystemPrompt(PARTS, FORMAT, setting({ notes: ' \n ' }))).toBe(
            assembleSystemPrompt(PARTS, FORMAT, undefined),
        )
    })

    it('replaces the instructions with an own prompt but keeps the format', () => {
        const own = setting({
            custom: true,
            notes: 'Note.',
            parts: {
                'system.md': { text: 'Mine.', base: 'App instructions.' },
                'review.md': { text: 'My review.', base: 'App review.' },
            },
        })
        expect(assembleSystemPrompt(PARTS, FORMAT, own)).toBe(
            `Mine.\n\nMy review.\n\n${NOTES_HEADING}\n\nNote.\n\nReply with <x>.`,
        )
    })

    it("uses the app's instructions while the own prompt is off, though it is kept", () => {
        const off = setting({ parts: { 'system.md': { text: 'Mine.', base: 'old' } } })
        expect(assembleSystemPrompt(PARTS, FORMAT, off)).toBe(
            assembleSystemPrompt(PARTS, FORMAT, undefined),
        )
    })

    it("uses the app's text for a part the own copy lacks", () => {
        const own = setting({
            custom: true,
            parts: { 'system.md': { text: 'Mine.', base: 'App instructions.' } },
        })
        expect(assembleSystemPrompt(PARTS, FORMAT, own)).toBe(
            'Mine.\n\nApp review.\n\nReply with <x>.',
        )
    })

    it('drops a part the user emptied', () => {
        const own = setting({
            custom: true,
            parts: { 'review.md': { text: '', base: 'App review.' } },
        })
        expect(assembleSystemPrompt(PARTS, FORMAT, own)).toBe(
            'App instructions.\n\nReply with <x>.',
        )
    })
})

describe('changedAppParts', () => {
    const app = { 'system.md': 'New app text.', 'review.md': 'App review.' }
    const own = setting({
        custom: true,
        parts: {
            'system.md': { text: 'Mine.', base: 'Old app text.' },
            'review.md': { text: 'Mine too.', base: 'App review.' },
        },
    })

    it('lists the parts whose app text moved since the copy', () => {
        expect(changedAppParts(own, app)).toEqual(['system.md'])
    })

    it('flags nothing while the own prompt is off', () => {
        expect(changedAppParts({ ...own, custom: false }, app)).toEqual([])
    })

    it('flags nothing without a setting', () => {
        expect(changedAppParts(undefined, app)).toEqual([])
    })

    it('ignores a part the app no longer has', () => {
        expect(changedAppParts(own, { 'review.md': 'App review.' })).toEqual([])
    })
})

describe('normalizeAiPromptSettings', () => {
    const [interview] = AI_PROMPT_TASKS

    it('fills defaults and keeps a task with notes', () => {
        expect(normalizeAiPromptSettings({ [interview.id]: { notes: 'Hi' } })).toEqual({
            [interview.id]: { notes: 'Hi', custom: false, parts: {} },
        })
    })

    it('drops unknown tasks, unknown files and tasks left at their defaults', () => {
        expect(
            normalizeAiPromptSettings({
                nope: { notes: 'x' },
                'listing-parse': { notes: '   ' },
                [interview.id]: {
                    custom: true,
                    parts: {
                        'system.md': { text: 'a', base: 'b' },
                        'other.md': { text: 'c', base: 'd' },
                    },
                },
            }),
        ).toEqual({
            [interview.id]: {
                notes: '',
                custom: true,
                parts: { 'system.md': { text: 'a', base: 'b' } },
            },
        })
    })

    it.each([
        ['a list', []],
        ['null', null],
        ['a string', 'x'],
        ['a task that is not an object', { [interview.id]: 'x' }],
        ['notes that are not text', { [interview.id]: { notes: 1 } }],
        ['custom that is not a boolean', { [interview.id]: { custom: 'yes' } }],
        ['parts that are not an object', { [interview.id]: { parts: [] } }],
        ['a part without a base', { [interview.id]: { parts: { 'system.md': { text: 'a' } } } }],
    ])('rejects %s', (_label, value) => {
        expect(normalizeAiPromptSettings(value)).toBeNull()
    })

    it('takes notes up to the limit and rejects longer', () => {
        const at = { [interview.id]: { notes: 'x'.repeat(MAX_PROMPT_NOTES) } }
        expect(normalizeAiPromptSettings(at)).not.toBeNull()
        const over = { [interview.id]: { notes: 'x'.repeat(MAX_PROMPT_NOTES + 1) } }
        expect(normalizeAiPromptSettings(over)).toBeNull()
    })

    it('takes an own prompt up to the limit and rejects longer', () => {
        const part = (text: string) => ({
            [interview.id]: { custom: true, parts: { 'system.md': { text, base: '' } } },
        })
        expect(normalizeAiPromptSettings(part('x'.repeat(MAX_CUSTOM_PROMPT)))).not.toBeNull()
        expect(normalizeAiPromptSettings(part('x'.repeat(MAX_CUSTOM_PROMPT + 1)))).toBeNull()
    })
})

describe('readAiPromptSettings', () => {
    const interview = AI_PROMPT_TASKS[0]

    it('drops a bad task and keeps the rest', () => {
        expect(
            readAiPromptSettings({
                [interview.id]: { notes: 'x'.repeat(MAX_PROMPT_NOTES + 1) },
                'listing-parse': { notes: 'Skip benefits.' },
            }),
        ).toEqual({ 'listing-parse': { notes: 'Skip benefits.', custom: false, parts: {} } })
    })

    it.each([null, 'x', []])('reads %j as none', (value) => {
        expect(readAiPromptSettings(value)).toEqual({})
    })
})
