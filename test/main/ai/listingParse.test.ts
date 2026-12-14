// "Read with AI" on a listing, run against the fake CLI (fixtures/fakeClaude.mjs)
// through the real Claude provider: the one feature suite that goes end to end. Guards the one-shot exchange: the request the
// model gets, the single fix retry, CLI errors as user-facing text, a cancel
// that stops the process, and the scratch directory never outliving it. Then
// parseListingBlock on its own: the model's answer is untrusted, so every field
// is normalized or dropped.
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CANARY } from '../../../src/main/ai/canary'
import { t } from '../../../src/i18n'
import type { ClaudeCommand } from '../../../src/main/ai/claudeCli'
import {
    listingAiReader,
    parseListingBlock,
    ParseListingUrlUsingAi,
} from '../../../src/main/ai/listingParse'
import { prepareAiTask, shutdownAi } from '../../../src/main/ai/aiTask'
import { aiSessionsClosed } from '../../../src/main/ai/providers'
import { initPrompts } from '../../../src/main/ai/prompts'
import { CancelParseListingUrl } from '../../../src/main/listing/parseListing'
import { basePackage } from '../../../src/main/listing/pay'
import { EMPTY_PARSED_LISTING, type ParsedListing } from '../../../src/shared/listingImport'
import { setupTestDb } from '../helpers/db'
import { makeSkill, makeUser, makeWorkExperience, tagRow } from '../helpers/factories'
import { recordUsage } from '../helpers/usage'

const FIXTURE = fileURLToPath(new URL('./fixtures/fakeClaude.mjs', import.meta.url))
const PROMPTS = fileURLToPath(new URL('../../../prompts', import.meta.url))

const fake = vi.hoisted(() => ({
    claude: null as ClaudeCommand | null,
    journalFails: false,
}))

vi.mock('../../../src/main/handlers/skillHandler', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../../src/main/handlers/skillHandler')>()
    return {
        ...actual,
        GetJournalSkillNames: () =>
            fake.journalFails
                ? Promise.reject(new Error('database is locked'))
                : actual.GetJournalSkillNames(),
    }
})

vi.mock('../../../src/main/ai/claudeCli', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../../src/main/ai/claudeCli')>()),
    findClaude: () => fake.claude,
}))

setupTestDb()

type Action = { out: string } | { pause: number } | { exit: number }
type Seen = { argv: string[]; stdin: { message: { content: { text: string }[] } }[] }

const line = (event: unknown) => JSON.stringify(event) + '\n'
const reply = (text: string, canary = true): Action[] => [
    {
        out: line({
            type: 'assistant',
            message: {
                model: 'claude-haiku-5-5',
                content: [{ type: 'text', text: canary ? `${CANARY}\n${text}` : text }],
            },
        }),
    },
    { out: line({ type: 'result', subtype: 'success', is_error: false, result: text }) },
]
const block = (body: unknown) => `<listing>${JSON.stringify(body)}</listing>`

const PAGE = {
    url: 'https://jobs.example.com/1',
    html: '<h1>Staff Engineer</h1><p>Build things.</p>',
}
const FOUND: ParsedListing = {
    ...EMPTY_PARSED_LISTING,
    jobTitle: 'Careers',
    description: 'x'.repeat(2000),
    compensation: basePackage({ min: 100_000, max: 120_000, currency: 'USD', period: 'year' }),
}

let tempRoot: string
let recordFile: string

beforeEach(async () => {
    initPrompts(PROMPTS)
    fake.claude = { command: process.execPath, prefixArgs: [FIXTURE], env: process.env }
    fake.journalFails = false
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-listing-test-'))
    recordFile = path.join(tempRoot, 'seen.json')
    // The provider's scratch directories land here, where a test can list them.
    for (const name of ['TMPDIR', 'TMP', 'TEMP']) vi.stubEnv(name, tempRoot)
})

afterEach(async () => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    // A test that failed mid-read leaves its CLI running, which would never close.
    shutdownAi()
    await aiSessionsClosed()
    await rm(tempRoot, { recursive: true, force: true })
})

async function scenario(onMessage: Action[][]) {
    const file = path.join(tempRoot, 'scenario.json')
    await writeFile(file, JSON.stringify({ record: recordFile, onMessage }))
    vi.stubEnv('FAKE_CLAUDE_SCENARIO', file)
}

const seen = async () => JSON.parse(await readFile(recordFile, 'utf8')) as Seen
const sentText = (s: Seen, i: number) => s.stdin[i]!.message.content[0]!.text

/** The provider's scratch directories still on disk. */
const scratchDirs = async () =>
    (await readdir(tempRoot)).filter((name) => name.startsWith('two-weeks-ai-'))

/** The scratch directories left once every session has closed. */
async function leftAfterClose() {
    await aiSessionsClosed()
    return scratchDirs()
}

/** A read as the app starts one: the user's listing model on Claude, the default provider. */
async function read(signal = new AbortController().signal, model = 'haiku') {
    await makeUser({ aiFeaturesEnabled: true, listingAiModel: model })
    return listingAiReader(await prepareAiTask('listing-parse'), signal)(PAGE, FOUND)
}

describe('listingAiReader', () => {
    it('returns the normalized block and sends the page and what the parsers found', async () => {
        await scenario([reply(block({ jobTitle: 'Staff Engineer', workplaceType: 'Remote' }))])
        const listing = await read()

        expect(listing).toMatchObject({ jobTitle: 'Staff Engineer', workplaceType: 'remote' })
        const s = await seen()
        expect(s.argv).toEqual(expect.arrayContaining(['--model', 'haiku']))
        expect(s.stdin).toHaveLength(1)
        const request = sentText(s, 0)
        expect(request).toContain(PAGE.url)
        expect(request).toContain(PAGE.html)
        expect(request).toContain('"jobTitle": "Careers"')
        // Pay in whole units, and the long description only as a preview.
        expect(request).toContain('"min": 100000')
        expect(request).toContain('(2000 characters)')
        expect(request).not.toContain('x'.repeat(1000))
    })

    it("runs the user's listing model", async () => {
        await scenario([reply(block({}))])
        await read(undefined, 'sonnet')
        expect((await seen()).argv).toEqual(expect.arrayContaining(['--model', 'sonnet']))
    })

    it("sends the journal's skill names and the found skills' years (sc-171)", async () => {
        await makeSkill({ name: 'JavaScript', yearsOfExperience: 4 })
        // A comma inside a tag stays one name; one too long for the parser isn't offered.
        const job = await makeWorkExperience()
        await tagRow(
            { workExperienceId: job.id },
            'Postgres',
            'javascript',
            'CI, CD',
            'x'.repeat(61),
        )
        await scenario([reply(block({}))])
        await makeUser({ aiFeaturesEnabled: true })
        await listingAiReader(await prepareAiTask('listing-parse'), new AbortController().signal)(
            PAGE,
            { ...FOUND, skills: [{ name: 'Go', years: 3 }] },
        )
        const request = sentText(await seen(), 0)
        expect(request).toContain(
            '<journal_skills>\n["CI, CD","JavaScript","Postgres"]\n</journal_skills>',
        )
        expect(request).toMatch(/"name": "Go",\s*"years": 3/)
    })

    it('sends an empty list with no journal skills', async () => {
        await scenario([reply(block({}))])
        await read()
        expect(sentText(await seen(), 0)).toContain('<journal_skills>\n[]\n</journal_skills>')
    })

    it('still reads when the journal cannot be read', async () => {
        fake.journalFails = true
        vi.spyOn(console, 'warn').mockImplementation(() => {})
        await scenario([reply(block({ jobTitle: 'Staff Engineer' }))])
        expect(await read()).toMatchObject({ jobTitle: 'Staff Engineer' })
        expect(sentText(await seen(), 0)).toContain('<journal_skills>\n[]\n</journal_skills>')
    })

    it('sends a malformed block back once and uses the fix', async () => {
        await scenario([
            reply('<listing>{"jobTitle": "Staff</listing>'),
            reply(block({ jobTitle: 'Staff Engineer' })),
        ])
        expect(await read()).toMatchObject({ jobTitle: 'Staff Engineer' })
        const s = await seen()
        expect(s.stdin).toHaveLength(2)
        expect(sentText(s, 1)).toContain(
            'The app could not read your reply: The block is not valid JSON',
        )
    })

    it('fails after a second unreadable answer', async () => {
        await scenario([reply('No block here.'), reply('<listing>{}')])
        await expect(read()).rejects.toThrow(
            "The AI's answer couldn't be read. The block has no closing </listing> tag.",
        )
        expect((await seen()).stdin).toHaveLength(2)
    })

    it('fails without asking again when the reply does not open with the canary (sc-231)', async () => {
        await scenario([reply(block({ jobTitle: 'Staff Engineer' }), false)])
        await expect(read()).rejects.toThrow(t('errors.ai.aiTurns.noCanary'))
        expect((await seen()).stdin).toHaveLength(1)
    })

    it('turns a sign-in error into a hint', async () => {
        await scenario([
            [
                {
                    out: line({
                        type: 'result',
                        subtype: 'success',
                        is_error: true,
                        result: 'Invalid API key · Please run /login',
                    }),
                },
            ],
        ])
        await expect(read()).rejects.toThrow("Claude Code isn't signed in")
    })

    it('reports a CLI that exits without answering', async () => {
        await scenario([[{ exit: 3 }]])
        await expect(read()).rejects.toThrow('The Claude CLI exited unexpectedly (code 3)')
    })

    it('stops the CLI on cancel and resolves empty', async () => {
        await scenario([[]]) // never answers
        const controller = new AbortController()
        const pending = read(controller.signal)
        await vi.waitFor(async () => expect((await seen()).stdin).toHaveLength(1), {
            timeout: 4000,
        })
        expect(await scratchDirs()).toHaveLength(1)

        controller.abort()
        expect(await pending).toEqual({})
        // Removed on exit, so the process is gone.
        expect(await leftAfterClose()).toEqual([])
    })

    it('starts nothing when already cancelled', async () => {
        await scenario([reply(block({ jobTitle: 'x' }))])
        const controller = new AbortController()
        controller.abort()
        expect(await read(controller.signal)).toEqual({})
        expect(await scratchDirs()).toEqual([])
    })

    it('removes its scratch directory after an answer', async () => {
        await scenario([reply(block({ jobTitle: 'Staff Engineer' }))])
        await read()
        expect((await seen()).stdin).toHaveLength(1)
        expect(await leftAfterClose()).toEqual([])
    })

    it('says so when the CLI is not installed, before making a directory', async () => {
        fake.claude = null
        await expect(read()).rejects.toThrow("Couldn't find the Claude CLI")
        expect(await scratchDirs()).toEqual([])
    })
})

describe('ParseListingUrlUsingAi', () => {
    it('stops the CLI when the read is cancelled by its request id', async () => {
        await makeUser({ aiFeaturesEnabled: true })
        await scenario([[]]) // never answers
        vi.stubGlobal('fetch', () =>
            Promise.resolve(
                new Response('<html><body><h1>Staff Engineer</h1></body></html>', {
                    headers: { 'content-type': 'text/html' },
                }),
            ),
        )
        try {
            const pending = ParseListingUrlUsingAi('req-1', PAGE.url)
            await vi.waitFor(async () => expect((await seen()).stdin).toHaveLength(1), {
                timeout: 4000,
            })
            expect(await scratchDirs()).toHaveLength(1)

            await CancelParseListingUrl('req-1')
            expect(await pending).toBeNull()
            expect(await leftAfterClose()).toEqual([])
        } finally {
            vi.unstubAllGlobals()
        }
    })

    it('refuses with AI features off', async () => {
        await makeUser({ aiFeaturesEnabled: false })
        await expect(ParseListingUrlUsingAi('id', PAGE.url)).rejects.toThrow(
            'AI features are turned off.',
        )
    })
})

describe('usage (sc-750)', () => {
    const answer = (response: () => Response) =>
        vi.stubGlobal('fetch', () => Promise.resolve(response()))
    const listingPage = () =>
        new Response('<html><body><h1>Staff Engineer</h1></body></html>', {
            headers: { 'content-type': 'text/html' },
        })

    beforeEach(async () => {
        await makeUser({ aiFeaturesEnabled: true })
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('counts a read that worked', async () => {
        const usage = recordUsage()
        await scenario([reply(block({ jobTitle: 'Staff Engineer' }))])
        answer(listingPage)
        await ParseListingUrlUsingAi('req-ok', PAGE.url)
        expect(usage.named('listing read')).toEqual([{ with: 'ai', result: 'ok', origin: 'app' }])
    })

    it('counts a read the model failed as failed', async () => {
        const usage = recordUsage()
        fake.claude = null
        answer(listingPage)
        await expect(ParseListingUrlUsingAi('req-fail', PAGE.url)).rejects.toThrow()
        expect(usage.named('listing read')).toEqual([
            { with: 'ai', result: 'failed', origin: 'app' },
        ])
    })

    it('counts a site limiting requests as rate_limited', async () => {
        const usage = recordUsage()
        answer(() => new Response('', { status: 429, headers: { 'retry-after': '1' } }))
        await expect(ParseListingUrlUsingAi('req-limited', PAGE.url)).rejects.toThrow(
            'is limiting requests',
        )
        expect(usage.named('listing read')).toEqual([
            { with: 'ai', result: 'rate_limited', origin: 'app' },
        ])
    })
})

describe('parseListingBlock', () => {
    const BASE = 'https://jobs.example.com/1'
    const parse = (body: unknown) => {
        const parsed = parseListingBlock(block(body), BASE)
        if (!('listing' in parsed)) throw new Error(parsed.error)
        return parsed.listing
    }

    it('reads every field through the normalizers', () => {
        expect(
            parse({
                jobTitle: '  Staff   Engineer ',
                companyName: 'Acme',
                companyUrl: 'acme.com/',
                description: '<p>Build things.</p>',
                datePosted: '2026-10-13',
                employmentType: 'Full-time',
                engagementType: 'contract to hire',
                workplaceType: 'Hybrid',
                onsiteDaysPerWeek: 3,
                location: 'Denver, CO',
                travelPercent: 20,
                seniority: 'staff',
                skills: [{ name: 'TypeScript', years: 5 }, 'Vue'],
                pay: { min: 120000, max: 150000, currency: 'usd', period: 'year' },
            }),
        ).toEqual({
            jobTitle: 'Staff Engineer',
            companyName: 'Acme',
            companyUrl: 'https://acme.com',
            description: '<p>Build things.</p>',
            datePosted: new Date(2026, 9, 13),
            employmentType: 'fullTime',
            engagementType: 'contractToHire',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Denver, CO',
            travelPercent: 20,
            seniority: 'staff',
            skills: [
                { name: 'TypeScript', years: 5 },
                { name: 'Vue', years: null },
            ],
            compensation: basePackage({
                min: 120000,
                max: 150000,
                currency: 'USD',
                period: 'year',
            }),
        })
    })

    it('maps a level label the model gives instead of a key', () => {
        expect(parse({ seniority: 'Entry level' }).seniority).toBe('entry')
    })

    it('reads invalid values as null, never raw', () => {
        expect(
            parse({
                jobTitle: 42,
                // The board's page, not the company's site.
                companyUrl: 'https://jobs.example.com/company/acme',
                workplaceType: 'on the moon',
                employmentType: 'sometimes',
                onsiteDaysPerWeek: 8,
                travelPercent: 120,
                seniority: 'whoever applies',
                datePosted: '3 days ago',
                skills: 'TypeScript',
                pay: { min: 5, max: 9_000_000_000, currency: 'USD', period: 'year' },
            }),
        ).toMatchObject({
            jobTitle: null,
            companyUrl: null,
            workplaceType: null,
            employmentType: null,
            engagementType: null,
            onsiteDaysPerWeek: null,
            travelPercent: null,
            seniority: null,
            datePosted: null,
            skills: null,
            compensation: null,
        })
        expect(parse({ onsiteDaysPerWeek: 2.5, travelPercent: '25%', pay: '120k' })).toMatchObject({
            onsiteDaysPerWeek: null,
            travelPercent: null,
            compensation: null,
        })
    })

    it('cleans the description: no attributes, no script, only web and mail links', () => {
        const listing = parse({
            description:
                '<p class="x" onclick="evil()">Hi <a href="javascript:alert(1)">bad</a> ' +
                '<a href="/apply">apply</a></p><script>alert(1)</script>',
        })
        expect(listing.description).toBe(
            '<p>Hi bad <a href="https://jobs.example.com/apply">apply</a></p>',
        )
    })

    it('drops a bad skill, or only its years (0 among them), and keeps the rest (sc-171)', () => {
        expect(
            parse({
                skills: [
                    { name: ' Go ', years: 3 },
                    { name: 'go', years: 9 },
                    { name: 'Rust', years: 2.5 },
                    { name: 'Bash', years: 0 },
                    { name: 'SQL', years: 51 },
                    { name: 'Docker', years: '5+' },
                    { name: 'Lua' },
                    { years: 4 },
                    42,
                    null,
                    '  ',
                    'Experience designing distributed systems that scale to millions of users',
                ],
            }).skills,
        ).toEqual([
            { name: 'Go', years: 3 },
            { name: 'Rust', years: null },
            { name: 'Bash', years: null },
            { name: 'SQL', years: null },
            { name: 'Docker', years: null },
            { name: 'Lua', years: null },
        ])
        expect(parse({ skills: [42, { years: 1 }] }).skills).toBeNull()
        expect(parse({ skills: [` ${'a'.repeat(60)} `, 'b'.repeat(61)] }).skills).toEqual([
            { name: 'a'.repeat(60), years: null },
        ])
    })

    it('caps text fields and skills', () => {
        const listing = parse({
            jobTitle: 'a'.repeat(2000),
            skills: Array.from({ length: 50 }, (_, i) => `skill ${i}`),
        })
        expect(listing.jobTitle).toHaveLength(500)
        expect(listing.skills).toHaveLength(30)
    })

    it('accepts the block inside a code fence and with text around it', () => {
        const parsed = parseListingBlock(
            'Here you go:\n<listing>\n```json\n{"jobTitle":"Engineer"}\n```\n</listing>\nDone.',
            BASE,
        )
        expect(parsed).toMatchObject({ listing: { jobTitle: 'Engineer' } })
    })

    it('names what is wrong with an unreadable block', () => {
        expect(parseListingBlock('nothing', BASE)).toEqual({
            error: 'There is no <listing> block.',
        })
        expect(parseListingBlock('<listing>{}', BASE)).toEqual({
            error: 'The block has no closing </listing> tag.',
        })
        expect(parseListingBlock('<listing>[1]</listing>', BASE)).toEqual({
            error: 'The block must be a JSON object.',
        })
        const invalid = parseListingBlock('<listing>{,}</listing>', BASE)
        expect('error' in invalid && invalid.error).toMatch(/^The block is not valid JSON/)
    })
})
