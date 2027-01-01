// The renderer half of "Check claims" (sc-295): flagged claims with their answers,
// the journal changes proposed from them, and Save, which writes only what the
// user kept and undoes as one step. Stale answers from a stopped or cleared check
// never land.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    createClaimCheck,
    placeClaims,
    proposedChanges,
    type CheckedClaims,
    type ClaimCheck,
    type ClaimCheckJournal,
} from '../../../src/composables/claimCheck'
import { resetUndo, setUndoScope, undo } from '../../../src/composables/undo'
import type { JournalEntry } from '../../../src/models'
import type { InterviewEntryFields } from '../../../src/shared/ai'
import type { ClaimJournalChange, FlaggedClaim } from '../../../src/shared/claimCheck'
import { fakeApi, type FakeApi } from '../helpers/api'

const DOC = '# Jane\n\n- Led a team of 12\n'

const claim = (overrides: Partial<FlaggedClaim> = {}): FlaggedClaim => ({
    quote: 'Led a team of 12',
    line: 3,
    verdict: 'unsupported',
    reason: 'Not in the journal.',
    question: 'How many?',
    ...overrides,
})

const fields = (overrides: Partial<InterviewEntryFields> = {}): InterviewEntryFields => ({
    type: 'project',
    title: 'Billing migration',
    startMonth: null,
    endMonth: null,
    description: 'Mentored two engineers.',
    keyMetrics: [],
    tags: [],
    ...overrides,
})

const original = { id: 'entry-id', workExperienceId: 'job-id', ...fields() } as JournalEntry

const updated: ClaimJournalChange = {
    kind: 'updated',
    workExperienceId: 'job-id',
    owner: 'Engineer at Acme',
    original,
    entry: fields({ description: 'Led five engineers.' }),
}
const added: ClaimJournalChange = {
    kind: 'new',
    workExperienceId: 'job-id',
    owner: 'Engineer at Acme',
    entry: fields({ title: 'CKA', description: null }),
}

let api: FakeApi
let check: ClaimCheck
let writes: { [K in keyof ClaimCheckJournal]: ReturnType<typeof vi.fn> }
let marked: (CheckedClaims | null)[]
let release: () => void

beforeEach(() => {
    api = fakeApi()
    api.stopClaimCheck.mockResolvedValue(undefined)
    writes = {
        createEntry: vi.fn().mockResolvedValue('new-id'),
        updateEntry: vi.fn().mockResolvedValue(undefined),
    }
    marked = []
    check = createClaimCheck({
        api,
        read: () => ({ path: 'jobs/Acme/Resume', text: DOC }),
        journal: () => writes as unknown as ClaimCheckJournal,
        mark: (checked) => void marked.push(checked),
    })
    release = setUndoScope(() => 'resume')
})

afterEach(() => {
    release()
    resetUndo()
})

async function checked(claims: FlaggedClaim[] = [claim()]) {
    api.checkClaims.mockResolvedValueOnce({ claims, checked: 5, usage: null })
    await check.run()
}

describe('run', () => {
    it('sends the document and shows what was flagged, marking the lines', async () => {
        await checked()
        expect(api.checkClaims).toHaveBeenCalledWith(
            expect.any(String),
            { path: 'jobs/Acme/Resume', text: DOC },
            'button',
        )
        expect(check.claims.value).toEqual([{ ...claim(), answer: '' }])
        expect(check.checked.value).toBe(5)
        expect(check.busy.value).toBeNull()
        expect(marked).toEqual([{ text: DOC, claims: [claim()] }])
        expect(check.flagged.value).toEqual(marked[0])
    })

    it('shows the error and keeps nothing on a failed check', async () => {
        api.checkClaims.mockRejectedValueOnce(new Error('AI features are turned off.'))
        await check.run()
        expect(check.error.value).toBe('AI features are turned off.')
        expect(check.claims.value).toBeNull()
        // The card still shows, so the error is seen.
        expect(check.shown.value).toBe(true)
    })

    it('stops the running check by its id, and a stopped one changes nothing', async () => {
        api.checkClaims.mockResolvedValueOnce(null)
        await check.run()
        expect(check.claims.value).toBeNull()

        let finish!: (value: null) => void
        api.checkClaims.mockReturnValueOnce(new Promise((r) => (finish = r)))
        const running = check.run()
        expect(check.busy.value).toBe('checking')
        check.stop()
        expect(api.stopClaimCheck).toHaveBeenCalledWith(api.checkClaims.mock.calls.at(-1)![0])
        finish(null)
        await running
        expect(check.busy.value).toBeNull()
    })

    it("drops a check's answer once cleared", async () => {
        let finish!: (value: unknown) => void
        api.checkClaims.mockReturnValueOnce(new Promise((r) => (finish = r)) as never)
        const running = check.run()
        check.clear()
        finish({ claims: [claim()], checked: 1, usage: null })
        await running
        expect(check.claims.value).toBeNull()
        expect(marked).toEqual([null])
        expect(check.flagged.value).toBeNull()
    })
})

describe('placeClaims', () => {
    const TEAM = '- Led a team of 12 at Acme'
    const text = `# Jane\n\n${TEAM}\n- Cut costs\n\n## Other\n\n${TEAM}\n`
    /** The line and words marked, for one claim of `text` laid on `now`. */
    const marks = (now: string, overrides: Partial<FlaggedClaim> = {}) =>
        placeClaims({ text, claims: [claim(overrides)] }, now).map((p) => [
            p.line,
            now.split('\n')[p.line - 1].slice(p.startColumn - 1, p.endColumn - 1),
        ])

    it('marks the words, or the whole line when it words them differently', () => {
        expect(marks(text)).toEqual([[3, 'Led a team of 12']])
        expect(marks(text, { quote: 'led a  team' })).toEqual([[3, TEAM]])
    })

    it('leaves out a claim the check could not place', () => {
        expect(marks(text, { line: null })).toEqual([])
        expect(marks(text, { line: 99 })).toEqual([])
    })

    it('follows its line past lines added and removed above it', () => {
        expect(marks(`Intro\nMore\n${text}`)).toEqual([[5, 'Led a team of 12']])
        expect(marks(text.replace('# Jane\n', ''))).toEqual([[2, 'Led a team of 12']])
    })

    it('never moves to the same words elsewhere once its own are gone', () => {
        expect(marks(text.replace(`${TEAM}\n- Cut`, '- Cut'))).toEqual([])
        expect(marks(text.replace(TEAM, '- Mentored two engineers'))).toEqual([])
    })

    it("doesn't take another job's identical line for its own", () => {
        const two =
            '# Jane\n\n## Acme\n\n- Led a team of 12\n\n## Globex Corp\n\n- Led a team of 12\n'
        const now = '# Jane\n\n## Globex\n\n- Led a team of 12\n'
        expect(placeClaims({ text: two, claims: [claim({ line: 5 })] }, now)).toEqual([])
    })

    it('keeps its mark when a line is typed under its edited line', () => {
        expect(marks(text.replace(TEAM, `${TEAM}, Ohio\n- Hired`))).toEqual([
            [3, 'Led a team of 12'],
        ])
    })

    it.each([
        ['after', '- Led a team of 12 at Globex', true],
        ['before', '- In 2020: Led a team of 12 at Acme', true],
        ['with a comma after', '- Led a team of 12, at Acme', true],
        ['with a copy before', '- Led a team of 12 at Acme. Led a team of 12 at Acme', false],
        ['into a decimal after', '- Led a team of 12.5 at Acme', false],
        ['inside', '- Led a big team of 12 at Acme', false],
        ['onto the end of', '- Led a team of 120 at Acme', false],
        ['onto the start of', '- CoLed a team of 12 at Acme', false],
    ])('on a line changed %s the words, marks only the same words', (_, line, kept) => {
        expect(marks(text.replace(TEAM, line))).toEqual(kept ? [[3, 'Led a team of 12']] : [])
    })

    it('needs every line of a quote that runs over several', () => {
        const over = { quote: `${TEAM}\n- Cut costs` }
        expect(marks(text, over)).toEqual([[3, TEAM]])
        expect(marks(text.replace('Cut costs', 'Cut waste'), over)).toEqual([])
        expect(marks(text.replace('- Cut', '- New\n- Cut'), over)).toEqual([])
    })
})

describe('sendAnswers', () => {
    it('sends only answered questions, then lists the proposed changes', async () => {
        await checked([claim(), claim({ quote: 'Kubernetes', question: 'Certified?' })])
        check.claims.value![0].answer = '  Five people. '
        api.answerClaimQuestions.mockResolvedValueOnce({ changes: [updated, added], usage: null })
        await check.sendAnswers()
        expect(api.answerClaimQuestions).toHaveBeenCalledWith(expect.any(String), {
            text: DOC,
            answers: [{ quote: 'Led a team of 12', question: 'How many?', answer: 'Five people.' }],
        })
        expect(check.changes.value.map((c) => [c.change.kind, c.checked])).toEqual([
            ['updated', true],
            ['new', true],
        ])
    })

    it('says so when the answers add nothing', async () => {
        await checked()
        check.claims.value![0].answer = 'No, that was wrong.'
        api.answerClaimQuestions.mockResolvedValueOnce({ changes: [], usage: null })
        await check.sendAnswers()
        expect(check.notice.value).toBe('Your answers add nothing new to the journal.')
    })

    it('sends nothing with no answer typed', async () => {
        await checked()
        await check.sendAnswers()
        expect(api.answerClaimQuestions).not.toHaveBeenCalled()
    })
})

describe('proposedChanges', () => {
    it('drops a rewrite that changes nothing', () => {
        expect(proposedChanges([{ ...updated, entry: fields() }])).toEqual([])
    })
})

describe('save', () => {
    async function proposed(changes = [updated, added]) {
        await checked()
        check.claims.value![0].answer = 'Five.'
        api.answerClaimQuestions.mockResolvedValueOnce({ changes, usage: null })
        await check.sendAnswers()
    }

    it('writes the kept changes under their job and clears them', async () => {
        await proposed()
        check.changes.value[1].checked = false
        await check.save()
        expect(writes.updateEntry).toHaveBeenCalledWith(
            expect.objectContaining({
                id: 'entry-id',
                workExperienceId: 'job-id',
                description: 'Led five engineers.',
            }),
        )
        expect(writes.createEntry).not.toHaveBeenCalled()
        expect(check.changes.value.map((c) => c.change.kind)).toEqual(['new'])
        expect(check.notice.value).toBe('Saved 1 change to your journal.')
    })

    it('saves a new entry under its job', async () => {
        await proposed([added])
        await check.save()
        expect(writes.createEntry).toHaveBeenCalledWith(
            expect.objectContaining({ workExperienceId: 'job-id', title: 'CKA' }),
            expect.any(Function),
        )
    })

    it('undoes an update by writing the old entry back', async () => {
        await proposed([updated])
        await check.save()
        expect(await undo()).toBe(true)
        expect(writes.updateEntry).toHaveBeenLastCalledWith(
            expect.objectContaining({ id: 'entry-id', description: 'Mentored two engineers.' }),
        )
    })

    it('keeps a change that failed to save, with the reason', async () => {
        await proposed([updated])
        writes.updateEntry.mockRejectedValueOnce(new Error('it is gone'))
        await check.save()
        expect(check.changes.value).toHaveLength(1)
        expect(check.error.value).toBe(
            'Some changes were not saved. "Billing migration": it is gone',
        )
    })
})
