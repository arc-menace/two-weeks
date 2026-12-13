// The interview's working copy and the changes made to it, both untrusted.
// The tagged block filter, on update blocks, must hide the tagged JSON blocks from the chat however the
// stream is chunked (a leak is invisible until a user sees raw JSON) and hand
// each body over whole. applyUpdateBlock and applyUserEdit must take only what
// the form can safely hold, skip a bad change with a reason the model can act
// on, and never let one bad change undo the others.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
    applyUpdateBlock as applyBlock,
    applyUserEdit as applyEdit,
    editedView as viewOfEdits,
    modelViewOf,
    updateClose,
    updateOpen,
    type UpdateRules,
} from '../../../src/main/ai/interviewUpdate'
import { JOB_UPDATE_RULES as RULES } from '../../../src/main/ai/jobInterview'
import { OUTSIDE_WORK_UPDATE_RULES } from '../../../src/main/ai/outsideWorkInterview'
import { AWARD_UPDATE_RULES, EDUCATION_UPDATE_RULES } from '../../../src/main/ai/itemInterviews'
import { TaggedBlockFilter } from '../../../src/main/ai/taggedBlocks'
import {
    resultOfWorkingCopy,
    type InterviewExperienceFields,
    type InterviewWorkingCopy,
    type InterviewWorkingEntry,
} from '../../../src/shared/ai'

/** These tests drive the job's rules, so their copies have a job's fields. */
type JobCopy = InterviewWorkingCopy<InterviewExperienceFields>

const UPDATE_OPEN = updateOpen(RULES)
const UPDATE_CLOSE = updateClose(RULES)
const applyUpdateBlock = (copy: JobCopy, body: string) => applyBlock(RULES, copy, body)
const applyUserEdit = (copy: JobCopy, edit: unknown) => applyEdit(RULES, copy, edit)
const editedView = (copy: JobCopy, keys: string[]) => viewOfEdits(RULES, copy, keys)

/** The interview's filter, as it makes one per reply. */
const updateFilter = () => new TaggedBlockFilter(UPDATE_OPEN, UPDATE_CLOSE)

const MAX_TEXT = 20_000
const MAX_ENTRIES = 50

const BODY = JSON.stringify([
    { op: 'set', fields: { title: 'Engineer', description: 'a </work_experience_updat b' } },
])
const BEFORE = 'Next: x < y, <b>bold</b>, <work_experience> is not it.\n'
const AFTER = '\nAnything else?'
const MESSAGE = `${BEFORE}${UPDATE_OPEN}\n${BODY}\n${UPDATE_CLOSE}${AFTER}`

function run(chunks: string[]) {
    const filter = updateFilter()
    const pushed = chunks.map((c) => filter.push(c))
    return { pushed, visible: pushed.join('') + filter.flush() }
}

function split(text: string, ...cuts: number[]) {
    const points = [0, ...cuts, text.length]
    return points.slice(0, -1).map((from, i) => text.slice(from, points[i + 1]))
}

const block = (json: unknown) =>
    `${UPDATE_OPEN}\n${typeof json === 'string' ? json : JSON.stringify(json)}\n${UPDATE_CLOSE}`

const savedEntry = (ref: string, id: string, title = ref): InterviewWorkingEntry => ({
    ref,
    id,
    type: 'project',
    title,
    startMonth: null,
    endMonth: null,
    description: null,
    keyMetrics: [],
    tags: [],
})

function copyOf(entries: InterviewWorkingEntry[] = []): JobCopy {
    return {
        subject: {
            title: 'Engineer',
            companyName: 'Acme',
            startMonth: '2021-03',
            endMonth: null,
            current: true,
            description: null,
            tags: ['Go'],
        },
        entries,
    }
}

const SAVED = () =>
    copyOf([savedEntry('entry-1', 'id-1', 'Billing'), savedEntry('entry-2', 'id-2')])

/** Applies `changes` as one block's body. */
const apply = (copy: JobCopy, changes: unknown) =>
    applyUpdateBlock(copy, typeof changes === 'string' ? changes : JSON.stringify(changes))

function applied(copy: JobCopy, changes: unknown) {
    const out = apply(copy, changes)
    expect(out.errors).toEqual([])
    return out.copy
}

function errorOf(copy: JobCopy, change: unknown) {
    const out = apply(copy, [change])
    expect(out.copy).toEqual(copy)
    expect(out.errors).toHaveLength(1)
    return out.errors[0]!
}

const setExperience = (fields: object) => applied(copyOf(), [{ op: 'set', fields }]).subject

const added = (fields: object) =>
    applied(copyOf(), [{ op: 'add', ref: 'new-1', fields: { title: 'E', ...fields } }]).entries[0]!

describe('the update block filter', () => {
    it('is in a block once its open tag is complete, until its close tag', () => {
        const filter = updateFilter()
        filter.push(`text ${UPDATE_OPEN.slice(0, 5)}`)
        expect(filter.inBlock).toBe(false)
        filter.push(`${UPDATE_OPEN.slice(5)}[]`)
        expect(filter.inBlock).toBe(true)
        filter.push(`${UPDATE_CLOSE}after`)
        expect(filter.inBlock).toBe(false)
    })

    it('hides the block and keeps everything around it', () => {
        expect(run([MESSAGE]).visible).toBe(BEFORE + AFTER)
    })

    it('hides the block when the message is split at any one index', () => {
        const failures: number[] = []
        for (let i = 0; i <= MESSAGE.length; i++) {
            if (run(split(MESSAGE, i)).visible !== BEFORE + AFTER) failures.push(i)
        }
        expect(failures).toEqual([])
    })

    it('hides the block when the message is split at any two indices', () => {
        const failures: string[] = []
        for (let i = 0; i <= MESSAGE.length; i++) {
            for (let j = i; j <= MESSAGE.length; j++) {
                if (run(split(MESSAGE, i, j)).visible !== BEFORE + AFTER) failures.push(`${i},${j}`)
            }
        }
        expect(failures).toEqual([])
    })

    it('hides the block when it arrives one character at a time', () => {
        expect(run([...MESSAGE]).visible).toBe(BEFORE + AFTER)
    })

    it('never emits part of a tag while streaming', () => {
        for (const piece of run([...MESSAGE]).pushed) {
            expect(piece).not.toContain('work_experience_updatt')
        }
    })

    it('collects the block body whole however the message was chunked', () => {
        const failures: number[] = []
        for (let i = 0; i <= MESSAGE.length; i++) {
            const filter = updateFilter()
            const bodies = split(MESSAGE, i).flatMap((c) => (filter.push(c), filter.takeBlocks()))
            if (bodies.length !== 1 || bodies[0]!.trim() !== BODY) failures.push(i)
        }
        expect(failures).toEqual([])
    })

    it('hands each body over once, as soon as its block closes', () => {
        const filter = updateFilter()
        filter.push(`a${block('[1]')}b${UPDATE_OPEN}[2`)
        expect(filter.takeBlocks().map((b) => b.trim())).toEqual(['[1]'])
        expect(filter.takeBlocks()).toEqual([])
        expect(filter.inBlock).toBe(true)
        filter.push(`]${UPDATE_CLOSE}`)
        expect(filter.takeBlocks()).toEqual(['[2]'])
        expect(filter.inBlock).toBe(false)
    })

    it('says it is inside a block until flush, and hands over no unclosed body', () => {
        const filter = updateFilter()
        filter.push(`${UPDATE_OPEN}[{"op":`)
        expect(filter.inBlock).toBe(true)
        filter.flush()
        expect(filter.inBlock).toBe(false)
        expect(filter.takeBlocks()).toEqual([])
    })

    it('passes text with no tag through unchanged and at once', () => {
        const filter = updateFilter()
        expect(filter.push('Hello ')).toBe('Hello ')
        expect(filter.push('there, 2 < 3.')).toBe('there, 2 < 3.')
        expect(filter.flush()).toBe('')
    })

    it('holds back only the tail that could start the tag', () => {
        const filter = updateFilter()
        expect(filter.push('ok <work_exp')).toBe('ok ')
        expect(filter.push('ect')).toBe('<work_expect')
        expect(filter.flush()).toBe('')
    })

    it.each(['<', '<w', '<work_experience_updat', '<work_experience_update'])(
        'emits a trailing %j on flush when the stream ends without completing the tag',
        (tail) => {
            const filter = updateFilter()
            expect(filter.push(`text ${tail}`)).toBe('text ')
            expect(filter.flush()).toBe(tail)
        },
    )

    it('emits a lone "<" once the next character shows it is not a tag', () => {
        const filter = updateFilter()
        expect(filter.push('a <')).toBe('a ')
        expect(filter.push('b>')).toBe('<b>')
    })

    it('treats the closing tag outside a block as ordinary text', () => {
        expect(run([`x ${UPDATE_CLOSE} y`]).visible).toBe(`x ${UPDATE_CLOSE} y`)
    })

    it('keeps a "<" that directly precedes the opening tag', () => {
        expect(run([`a <${UPDATE_OPEN}b${UPDATE_CLOSE}c`]).visible).toBe('a <c')
    })

    it('hides every block when there are two, and keeps the text between', () => {
        const text = `a${block('{"x":1}')}b${block('{"y":2}')}c`
        expect(run([text]).visible).toBe('abc')
        expect(run(split(text, 20, 45, 70)).visible).toBe('abc')
    })

    it('drops an unclosed block at the end of the stream', () => {
        const filter = updateFilter()
        expect(filter.push(`before ${UPDATE_OPEN}[{"op":`)).toBe('before ')
        expect(filter.flush()).toBe('')
    })

    it('forgets state on flush, so the next turn starts visible', () => {
        const filter = updateFilter()
        filter.push(`${UPDATE_OPEN}{`)
        filter.flush()
        expect(filter.push('next turn')).toBe('next turn')
    })

    it('drops a partial closing tag held inside a block on flush', () => {
        const filter = updateFilter()
        filter.push(`${UPDATE_OPEN}{}</work_exp`)
        expect(filter.flush()).toBe('')
    })
})

describe('applyUpdateBlock', () => {
    it('sets only the job fields it lists', () => {
        expect(setExperience({ title: 'Staff Engineer', tags: ['Go', 'Rust'] })).toEqual({
            ...copyOf().subject,
            title: 'Staff Engineer',
            tags: ['Go', 'Rust'],
        })
    })

    it('applies changes in order and reports each key touched once', () => {
        const out = apply(SAVED(), [
            { op: 'update', ref: 'entry-2', fields: { title: 'A' } },
            { op: 'set', fields: { title: 'B' } },
            { op: 'update', ref: 'entry-2', fields: { title: 'C' } },
        ])
        expect(out.changed).toEqual(['entry-2', 'subject'])
        expect(out.copy.entries[1]!.title).toBe('C')
    })

    it('adds an entry under the ref the model chose, with defaults for what it left out', () => {
        expect(added({})).toEqual({
            ref: 'new-1',
            type: 'accomplishment',
            title: 'E',
            startMonth: null,
            endMonth: null,
            description: null,
            keyMetrics: [],
            tags: [],
        })
    })

    it('lowercases the type and keeps one nobody anticipated', () => {
        expect(added({ type: 'Talk' }).type).toBe('talk')
    })

    it('updates only the entry fields it lists and marks a saved entry updated', () => {
        const entry = applied(SAVED(), [
            { op: 'update', ref: 'entry-1', fields: { tags: ['Kafka'] } },
        ]).entries[0]!
        expect(entry).toEqual({
            ...savedEntry('entry-1', 'id-1', 'Billing'),
            tags: ['Kafka'],
            updated: true,
        })
    })

    it('does not mark an entry added in the interview as updated', () => {
        const copy = applied(copyOf(), [
            { op: 'add', ref: 'new-1', fields: { title: 'E' } },
            { op: 'update', ref: 'new-1', fields: { title: 'F' } },
        ])
        expect(copy.entries[0]!.updated).toBeUndefined()
    })

    it('suggests removing a saved entry, with its reason, and keeps it in place', () => {
        const copy = applied(SAVED(), [{ op: 'remove', ref: 'entry-1', reason: ' Merged ' }])
        expect(copy.entries.map((e) => e.ref)).toEqual(['entry-1', 'entry-2'])
        expect(copy.entries[0]!.removal).toEqual({ reason: 'Merged' })
    })

    it('takes a removal without a reason', () => {
        const copy = applied(SAVED(), [{ op: 'remove', ref: 'entry-1' }])
        expect(copy.entries[0]!.removal).toEqual({ reason: null })
    })

    it('drops an entry added in the interview outright when it is removed', () => {
        const copy = applied(copyOf(), [
            { op: 'add', ref: 'new-1', fields: { title: 'E' } },
            { op: 'remove', ref: 'new-1' },
        ])
        expect(copy.entries).toEqual([])
    })

    it('clears a suggested removal when the entry is updated afterwards', () => {
        const copy = applied(SAVED(), [
            { op: 'remove', ref: 'entry-1' },
            { op: 'update', ref: 'entry-1', fields: { title: 'Kept' } },
        ])
        expect(copy.entries[0]!.removal).toBeUndefined()
    })

    it('accepts a single change that is not in an array', () => {
        expect(applied(copyOf(), { op: 'set', fields: { title: 'X' } }).subject.title).toBe('X')
    })

    it('accepts the JSON inside a code fence', () => {
        const body = '```json\n[{"op":"set","fields":{"title":"X"}}]\n```'
        expect(applied(copyOf(), body).subject.title).toBe('X')
    })

    it('does not change the copy it was given', () => {
        const copy = SAVED()
        apply(copy, [{ op: 'update', ref: 'entry-1', fields: { title: 'Changed' } }])
        expect(copy).toEqual(SAVED())
    })

    it('skips a bad change and still applies the rest, saying which one failed', () => {
        const out = apply(copyOf(), [
            { op: 'set', fields: { title: 'A' } },
            { op: 'update', ref: 'missing', fields: { title: 'B' } },
            { op: 'set', fields: { companyName: 'Initech' } },
        ])
        expect(out.copy.subject).toMatchObject({ title: 'A', companyName: 'Initech' })
        expect(out.errors).toEqual(['Change 2 (update): There is no entry "missing".'])
    })

    it('skips the whole of a change with one bad field', () => {
        expect(errorOf(copyOf(), { op: 'set', fields: { title: 'A', startMonth: 'March' } })).toBe(
            'Change 1 (set): "startMonth" must be a "yyyy-mm" month or null.',
        )
    })

    it('applies nothing and says so when the block is not JSON', () => {
        const out = apply(copyOf(), '[{"op":')
        expect(out.copy).toEqual(copyOf())
        expect(out.changed).toEqual([])
        expect(out.errors[0]).toMatch(/^The block is not valid JSON/)
    })

    describe('refuses, with a reason', () => {
        it.each([
            [{ op: 'set', fields: { title: '  ' } }, '"title" can\'t be empty.'],
            [{ op: 'set', fields: { pay: 1 } }, 'Unknown field "pay".'],
            [{ op: 'set', fields: { current: 'yes' } }, '"current" must be true or false.'],
            [{ op: 'set', fields: { tags: 'Go' } }, '"tags" must be a list of text.'],
            [{ op: 'set', fields: { description: 4 } }, '"description" must be text or null.'],
            [{ op: 'set', fields: [] }, '"fields" must be a JSON object.'],
            [{ op: 'set' }, '"fields" must be a JSON object.'],
            [{ op: 'add', ref: 'new-1', fields: {} }, '"title" is required.'],
            [
                { op: 'add', ref: 'entry-1', fields: { title: 'E' } },
                'The ref "entry-1" is already taken.',
            ],
            [
                { op: 'add', ref: 'subject', fields: { title: 'E' } },
                'The ref "subject" is already taken.',
            ],
            [
                { op: 'add', ref: 'has space', fields: { title: 'E' } },
                '"ref" must be a short name of letters, digits and dashes.',
            ],
            [
                { op: 'update', ref: 'entry-1', fields: { keyMetrics: [{ value: 1 }] } },
                '"keyMetrics" must be a list of { value, label }.',
            ],
            [{ op: 'update', ref: 'entry-1', fields: { type: '' } }, '"type" can\'t be empty.'],
            [{ op: 'rename', ref: 'entry-1' }, 'Unknown op "rename".'],
        ])('%j', (change, reason) => {
            expect(errorOf(SAVED(), change)).toMatch(
                new RegExp(`: ${reason.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`),
            )
        })

        it('a change that is not an object', () => {
            expect(errorOf(copyOf(), 'set')).toBe('Change 1: A change must be a JSON object.')
        })

        it('an entry past the maximum', () => {
            const full = copyOf(
                Array.from({ length: MAX_ENTRIES }, (_, i) =>
                    savedEntry(`entry-${i + 1}`, `id-${i}`),
                ),
            )
            expect(errorOf(full, { op: 'add', ref: 'new-1', fields: { title: 'E' } })).toBe(
                `Change 1 (add): The draft can have at most ${MAX_ENTRIES} entries.`,
            )
        })
    })

    describe('months and the current flag', () => {
        it('refuses an end month before the start, on the job and on entries', () => {
            expect(
                errorOf(copyOf(), { op: 'set', fields: { current: false, endMonth: '2020-01' } }),
            ).toBe('Change 1 (set): "endMonth" is before "startMonth".')
            expect(
                errorOf(copyOf(), {
                    op: 'add',
                    ref: 'n',
                    fields: { title: 'E', startMonth: '2022-05', endMonth: '2022-04' },
                }),
            ).toBe('Change 1 (add): "endMonth" is before "startMonth".')
        })

        it('keeps an end month equal to the start', () => {
            expect(added({ startMonth: '2022-05', endMonth: '2022-05' }).endMonth).toBe('2022-05')
        })

        it('clears the end month of a current job', () => {
            expect(setExperience({ current: true, endMonth: '2024-01' }).endMonth).toBeNull()
        })

        it('takes null to clear a month', () => {
            expect(setExperience({ startMonth: null }).startMonth).toBeNull()
        })
    })

    describe('text, tags and metrics', () => {
        it('trims text and turns blank text into null', () => {
            expect(setExperience({ title: '  T  ', companyName: '   ' })).toMatchObject({
                title: 'T',
                companyName: null,
            })
        })

        it('truncates text over the limit rather than refusing it', () => {
            expect(
                setExperience({ description: 'x'.repeat(MAX_TEXT + 1) }).description,
            ).toHaveLength(MAX_TEXT)
        })

        it('trims, drops blanks and de-duplicates tags case-insensitively', () => {
            expect(setExperience({ tags: [' Go ', 'go', '', 'Rust'] }).tags).toEqual(['Go', 'Rust'])
        })

        it('trims metrics and drops rows blank on both sides', () => {
            expect(
                added({
                    keyMetrics: [
                        { value: ' 40% ', label: ' faster ' },
                        { value: ' ', label: '' },
                    ],
                }).keyMetrics,
            ).toEqual([{ value: '40%', label: 'faster' }])
        })
    })
})

describe('applyUserEdit', () => {
    const FIELDS = {
        title: 'Staff Engineer',
        companyName: null,
        startMonth: '2021-03',
        endMonth: null,
        current: true,
        description: 'Owned billing.',
        tags: [],
    }
    const ENTRY_FIELDS = {
        type: 'project',
        title: 'Billing v2',
        startMonth: null,
        endMonth: null,
        description: null,
        keyMetrics: [],
        tags: ['Go'],
    }

    function ok(copy: JobCopy, edit: unknown) {
        const out = applyUserEdit(copy, edit)
        if ('error' in out) throw new Error(out.error)
        return out
    }

    it('replaces the job fields and reports the job as edited', () => {
        const out = ok(copyOf(), { op: 'set', fields: FIELDS })
        expect(out.copy.subject).toEqual(FIELDS)
        expect(out.key).toBe('subject')
    })

    it('replaces an entry and reports its ref', () => {
        const out = ok(SAVED(), { op: 'update', ref: 'entry-1', fields: ENTRY_FIELDS })
        expect(out.copy.entries[0]).toEqual({
            ref: 'entry-1',
            id: 'id-1',
            ...ENTRY_FIELDS,
            updated: true,
        })
        expect(out.key).toBe('entry-1')
    })

    it('removes a saved entry as a suggestion, and keep takes it back', () => {
        const removed = ok(SAVED(), { op: 'remove', ref: 'entry-1' }).copy
        expect(removed.entries[0]!.removal).toEqual({ reason: null })
        expect(ok(removed, { op: 'keep', ref: 'entry-1' }).copy).toEqual(SAVED())
    })

    it('refuses a job or entry edit with a field missing', () => {
        const { tags: _tags, ...partial } = FIELDS
        expect(applyUserEdit(copyOf(), { op: 'set', fields: partial })).toEqual({
            error: '"tags" is missing.',
        })
    })

    it('refuses adding, which only the model does', () => {
        expect(applyUserEdit(copyOf(), { op: 'add', ref: 'x', fields: ENTRY_FIELDS })).toEqual({
            error: 'Unknown op "add".',
        })
    })

    it('refuses what is not an edit at all', () => {
        expect(applyUserEdit(copyOf(), null)).toEqual({ error: 'An edit must be a JSON object.' })
    })

    it('refuses an unknown ref and leaves the copy alone', () => {
        const copy = SAVED()
        expect(applyUserEdit(copy, { op: 'keep', ref: 'entry-9' })).toEqual({
            error: 'There is no entry "entry-9".',
        })
        expect(copy).toEqual(SAVED())
    })
})

describe('what the model and the form are given', () => {
    it('shows the model refs, never ids, and marks suggested removals', () => {
        const copy = applied(SAVED(), [{ op: 'remove', ref: 'entry-2', reason: 'Duplicate' }])
        const view = modelViewOf(copy)
        expect(JSON.stringify(view)).not.toContain('id-1')
        expect(view.entries.map((e) => e.ref)).toEqual(['entry-1', 'entry-2'])
        expect(view.entries[1]).toMatchObject({ suggestedRemoval: 'Duplicate' })
        expect(view.entries[0]).not.toHaveProperty('suggestedRemoval')
        expect(view).toMatchObject({ title: 'Engineer', companyName: 'Acme' })
    })

    it('shows the model just what the user edited, and an entry that is gone as removed', () => {
        const view = editedView(SAVED(), ['subject', 'entry-2', 'new-9'])
        expect(view).toMatchObject({ experience: { title: 'Engineer' } })
        expect(view.entries).toEqual([
            expect.objectContaining({ ref: 'entry-2' }),
            { ref: 'new-9', removed: true },
        ])
        expect(editedView(SAVED(), ['entry-1'])).not.toHaveProperty('experience')
    })

    it('gives the form every kept entry, with saved ids, and the removals apart', () => {
        const copy = applied(SAVED(), [
            { op: 'add', ref: 'new-1', fields: { title: 'New' } },
            { op: 'remove', ref: 'entry-2', reason: 'Duplicate' },
        ])
        const result = resultOfWorkingCopy(copy)
        expect(result.entries.map((e) => [e.id, e.title])).toEqual([
            ['id-1', 'Billing'],
            [undefined, 'New'],
        ])
        expect(result.entries[0]).not.toHaveProperty('ref')
        expect(result.removedEntries).toEqual([{ id: 'id-2', reason: 'Duplicate' }])
        expect(result.experience).toEqual(copy.subject)
    })
})

// Every kind's rules, as the rules each must follow rather than kind by kind.
describe("each kind's update rules", () => {
    const KINDS = [
        ['work-experience-interview', RULES as UpdateRules<unknown>],
        ['outside-work-interview', OUTSIDE_WORK_UPDATE_RULES as UpdateRules<unknown>],
        ['education-interview', EDUCATION_UPDATE_RULES as UpdateRules<unknown>],
        ['award-interview', AWARD_UPDATE_RULES as UpdateRules<unknown>],
    ] as const
    const empty: InterviewWorkingCopy<unknown> = { subject: {}, entries: [] }
    const errors = (rules: UpdateRules<unknown>, change: unknown) =>
        applyBlock(rules, empty, JSON.stringify([change])).errors

    it.each(KINDS)('%s: its update-format.md shows its own tag', async (folder, rules) => {
        const format = await readFile(
            fileURLToPath(new URL(`../../../prompts/${folder}/update-format.md`, import.meta.url)),
            'utf8',
        )
        expect(format).toContain(`${updateOpen(rules)}\n[`)
        expect(format).toContain(`]\n${updateClose(rules)}`)
    })

    it.each(KINDS)('%s: has a tag no other kind has', (_, rules) => {
        expect(KINDS.filter(([, r]) => r.tag === rules.tag)).toHaveLength(1)
    })

    it.each(KINDS)('%s: refuses a field it does not have', (_, rules) => {
        expect(errors(rules, { op: 'set', fields: { bogus: 1 } })).toHaveLength(1)
    })

    it.each(KINDS)('%s: takes entries exactly when it allows some', (_, rules) => {
        const added = errors(rules, { op: 'add', ref: 'new-1', fields: { title: 'x' } })
        expect(added.length === 0).toBe(rules.maxEntries > 0)
    })
})
