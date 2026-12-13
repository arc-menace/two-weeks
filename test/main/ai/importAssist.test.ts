// AI help for the spreadsheet import, on the fake AI provider, whose sessions
// answer each turn from a script. Guards the mapping call, the
// batch retry, cancel keeping finished batches, and rewritten rows going
// through the same preview and commit as mapped ones, with nothing written first.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
    REWRITE_BATCH,
    RewriteImportRows,
    StopImportRewrite,
    SuggestImportMapping,
} from '../../../src/main/ai/importAssist'
import { initPrompts } from '../../../src/main/ai/prompts'
import { GetAllApplicationTrackers } from '../../../src/main/handlers/applicationTrackerHandler'
import { CommitImport, PreviewImport } from '../../../src/main/import/applicationImport'
import { CloseImport } from '../../../src/main/import/session'
import type { ImportRewriteProgress } from '../../../src/shared/applicationImport'
import { setupTestDb, testDir } from '../helpers/db'
import { makeApplicationStatusOption, makeJobSearch, makeUser, setUser } from '../helpers/factories'
import { useFakeProvider, type Script } from './fakeProvider'
import { tm } from '../../../src/i18n'
import { openImport } from '../import/openImport'

setupTestDb()
const ai = useFakeProvider()

const PROMPTS = fileURLToPath(new URL('../../../prompts', import.meta.url))

beforeEach(async () => {
    initPrompts(PROMPTS)
    await makeUser({ aiFeaturesEnabled: true })
})

/** A one-column sheet of "Company - Title" cells, `count` rows. */
async function messyFile(count: number) {
    const file = path.join(testDir(), 'messy.csv')
    const rows = Array.from({ length: count }, (_, i) => `"Company ${i + 1} - Engineer ${i + 1}"`)
    await writeFile(file, ['Job', ...rows].join('\n'))
    return file
}

async function open(count: number) {
    const search = await makeJobSearch({ name: 'Spring' })
    const opened = await openImport(await messyFile(count), search.id)
    return { ...opened, choices: { ...opened.choices, rewritten: true } }
}

/** The row numbers in a batch message. */
const rowsIn = (sent: string) => [...sent.matchAll(/"row":(\d+)/g)].map((m) => Number(m[1]))

let lastBatch: number[] = []

/** Rewrites every row of the last batch it was sent, as a model would after a retry. */
const rewriteAll: Script = (sent) => {
    if (rowsIn(sent).length) lastBatch = rowsIn(sent)
    const objects = lastBatch.map((row) => ({
        row,
        company: `Company ${row - 1}`,
        jobTitle: `Engineer ${row - 1}`,
        dateApplied: 'not a date',
    }))
    return `<import_rows>${JSON.stringify(objects)}</import_rows>`
}

const garbage: Script = (sent) => {
    if (rowsIn(sent).length) lastBatch = rowsIn(sent)
    return 'Sorry, here are the rows: [oops'
}

describe('SuggestImportMapping', () => {
    it('sends the header and 20 sample rows, and returns the checked mapping', async () => {
        const option = await makeApplicationStatusOption({ status: 'Interviewing' })
        const search = await makeJobSearch()
        const file = path.join(testDir(), 'apps.csv')
        const rows = Array.from({ length: 30 }, (_, i) => `Acme ${i},Dev,Phone screen`)
        await writeFile(file, ['Where,What,Stage', ...rows].join('\n'))
        const { token, choices } = await openImport(file, search.id)
        ai.script.push(
            () =>
                '<import_mapping>{"columns":{"0":"company","1":"jobTitle","2":"status","3":"url"},' +
                '"statuses":{"Phone screen":"Interviewing"}}</import_mapping>',
        )

        const suggestion = await SuggestImportMapping(token, choices)

        expect(suggestion).toEqual({
            mapping: { company: 0, jobTitle: 1, status: 2 },
            statuses: { 'phone screen': { action: 'option', optionId: option.id } },
        })
        const [session] = ai.sessions
        expect(session!.sent).toHaveLength(1)
        expect(rowsIn(session!.sent[0]!)).toEqual(Array.from({ length: 20 }, (_, i) => i + 2))
        expect(session!.sent[0]).toContain('"Interviewing"')
        expect(session!.sent[0]).not.toContain('{{')
        expect(session!.stopped).toBe(true)
    })

    it("runs the user's saved model and thinking level, or the provider's default", async () => {
        const { token, choices } = await open(3)
        ai.script.push(() => '<import_mapping>{"columns":{},"statuses":{}}</import_mapping>')
        await SuggestImportMapping(token, choices)
        expect(ai.sessions[0]!.options).toMatchObject({ model: 'fake-large', effort: 'low' })

        await setUser({ aiModel: 'fake-small', aiEffort: 'high' })
        ai.script.push(() => '<import_mapping>{"columns":{},"statuses":{}}</import_mapping>')
        await SuggestImportMapping(token, choices)
        expect(ai.sessions[1]!.options).toMatchObject({ model: 'fake-small', effort: 'high' })
    })

    it('refuses with AI features off, for the mapping and the rewrite', async () => {
        await setUser({ aiFeaturesEnabled: false })
        const { token, choices } = await open(3)
        await expect(SuggestImportMapping(token, choices)).rejects.toThrow(
            'AI features are turned off.',
        )
        expect(await RewriteImportRows(token, choices, () => {})).toMatchObject({
            rows: 0,
            error: { key: 'errors.ai.aiTask.aiOff' },
        })
        expect(ai.sessions).toHaveLength(0)
    })

    it('sends a malformed reply back, then gives up after two retries', async () => {
        const { token, choices } = await open(3)
        ai.script.push(garbage, garbage, garbage)

        await expect(SuggestImportMapping(token, choices)).rejects.toThrow(
            'The suggested mapping could not be read.',
        )
        const sent = ai.sessions[0]!.sent
        expect(sent).toHaveLength(3)
        expect(sent[1]).toContain('Reply with only the corrected <import_mapping>')
    })
})

describe('RewriteImportRows', () => {
    it('rewrites in batches on one session, and preview reads the rows through the normalizer', async () => {
        const count = REWRITE_BATCH + 10
        const { token, choices } = await open(count)
        ai.script.push(rewriteAll, rewriteAll)
        const progress: ImportRewriteProgress[] = []

        const result = await RewriteImportRows(token, choices, (p) => progress.push(p))

        expect(result).toEqual({
            rows: count,
            total: count,
            failed: 0,
            stopped: false,
            error: null,
        })
        expect(ai.sessions).toHaveLength(1)
        expect(ai.sessions[0]!.sent.map((s) => rowsIn(s).length)).toEqual([REWRITE_BATCH, 10])
        expect(progress.map((p) => p.done)).toEqual([REWRITE_BATCH, count])

        const preview = await PreviewImport(token, choices)
        expect(preview.rows).toHaveLength(count)
        expect(preview.rows[0]).toMatchObject({
            row: 2,
            jobTitle: 'Engineer 1',
            companyName: 'Company 1',
        })
        expect(preview.rows[0]!.warnings.map(tm)).toEqual(["Date applied isn't a date"])
        expect(await GetAllApplicationTrackers()).toHaveLength(0)
    })

    it('retries an unreadable batch, and marks it as errors after two retries', async () => {
        const { token, choices } = await open(REWRITE_BATCH * 2)
        // First batch: fixed on the second try. Second batch: never readable.
        ai.script.push(garbage, rewriteAll, garbage, garbage, garbage)

        const result = await RewriteImportRows(token, choices, () => {})

        expect(result).toMatchObject({ rows: REWRITE_BATCH * 2, failed: REWRITE_BATCH })
        const sent = ai.sessions[0]!.sent
        expect(sent).toHaveLength(5)
        expect(sent[1]).toContain('Reply with only the corrected <import_rows>')
        const preview = await PreviewImport(token, choices)
        expect(preview.rows[0]!.errors).toEqual([])
        expect(preview.rows.at(-1)!.errors.map(tm)).toEqual(["The AI's reply couldn't be read"])
    })

    it('keeps the finished batches when stopped mid-run, and imports only those', async () => {
        const { token, choices } = await open(REWRITE_BATCH * 3)
        ai.script.push(rewriteAll, () => {
            void StopImportRewrite(token)
            return null
        })

        const result = await RewriteImportRows(token, choices, () => {})

        expect(result).toMatchObject({ rows: REWRITE_BATCH, stopped: true, error: null })
        expect(ai.sessions[0]!.stopped).toBe(true)
        const preview = await PreviewImport(token, choices)
        expect(preview.rows).toHaveLength(REWRITE_BATCH)

        const committed = await CommitImport(token, choices, [])
        expect(committed).toMatchObject({ created: REWRITE_BATCH, failed: [] })
        const trackers = await GetAllApplicationTrackers()
        expect(trackers.map((t) => t.jobListing.jobTitle)).toContain('Engineer 1')
    })

    it('stops the run and lets the file go when the import closes', async () => {
        const { token, choices } = await open(3)
        ai.script.push(() => null)
        const run = RewriteImportRows(token, choices, () => {})
        await vi.waitFor(() => expect(ai.sessions[0]?.sent).toHaveLength(1))

        await CloseImport(token)

        await expect(run).resolves.toMatchObject({ rows: 0, stopped: true })
        expect(ai.sessions[0]!.stopped).toBe(true)
        await expect(PreviewImport(token, choices)).rejects.toThrow('no longer open')
    })

    it("ends with the provider's error and keeps what was done", async () => {
        const { token, choices } = await open(REWRITE_BATCH * 2)
        ai.script.push(rewriteAll, () => {
            queueMicrotask(() => ai.sessions[0]!.fail('authentication_error: invalid x-api-key'))
            return null
        })

        const result = await RewriteImportRows(token, choices, () => {})

        expect(result.rows).toBe(REWRITE_BATCH)
        expect(result.error && tm(result.error)).toBe(
            '[fake] authentication_error: invalid x-api-key (try again)',
        )
        expect((await PreviewImport(token, choices)).rows).toHaveLength(REWRITE_BATCH)
    })

    it('needs a rewrite made from the same rows', async () => {
        const { token, choices } = await open(3)
        await expect(PreviewImport(token, choices)).rejects.toThrow('Rewrite them again')
        ai.script.push(rewriteAll)
        await RewriteImportRows(token, choices, () => {})
        await expect(PreviewImport(token, { ...choices, firstDataRow: 3 })).rejects.toThrow(
            'Rewrite them again',
        )
    })

    it('refuses a second run on the same file while one is going', async () => {
        const { token, choices } = await open(3)
        ai.script.push(() => null)
        const first = RewriteImportRows(token, choices, () => {})
        await expect(RewriteImportRows(token, choices, () => {})).rejects.toThrow(
            'already being rewritten',
        )
        await StopImportRewrite(token)
        await expect(first).resolves.toMatchObject({ rows: 0, stopped: true })
    })
})
