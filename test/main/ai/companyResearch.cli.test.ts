// Company research end to end through the real Claude provider, against the fake CLI
// (fixtures/fakeClaude.mjs): the CLI gets the web tools and nothing else, and its answer
// becomes a parsed proposal. The queue's rules are in companyResearch.test.ts.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CANARY } from '../../../src/main/ai/canary'
import type { ClaudeCommand } from '../../../src/main/ai/claudeCli'
import { GetResearchJobs, ResearchCompanies } from '../../../src/main/ai/companyResearch'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import { initPrompts } from '../../../src/main/ai/prompts'
import { initResearchJobsFile, researchJobsSettled } from '../../../src/main/ai/researchJobsFile'
import { setupTestDb } from '../helpers/db'
import { makeCompany, makeUser } from '../helpers/factories'

const FIXTURE = fileURLToPath(new URL('./fixtures/fakeClaude.mjs', import.meta.url))
const PROMPTS = fileURLToPath(new URL('../../../prompts', import.meta.url))

const fake = vi.hoisted(() => ({ claude: null as ClaudeCommand | null }))

vi.mock('../../../src/main/ai/claudeCli', async (importOriginal) => ({
    ...(await importOriginal<typeof import('../../../src/main/ai/claudeCli')>()),
    findClaude: () => fake.claude,
}))

setupTestDb()

const line = (event: unknown) => JSON.stringify(event) + '\n'
const reply = (text: string) => [
    {
        out: line({
            type: 'assistant',
            message: {
                model: 'claude-haiku-5-5',
                content: [{ type: 'text', text: `${CANARY}\n${text}` }],
            },
        }),
    },
    { out: line({ type: 'result', subtype: 'success', is_error: false, result: text }) },
]

const NEWS = { title: 'Acme raises $40M', url: 'https://news.example/acme' }

let tempRoot: string
let recordFile: string

beforeEach(async () => {
    initPrompts(PROMPTS)
    fake.claude = { command: process.execPath, prefixArgs: [FIXTURE], env: process.env }
    tempRoot = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-research-test-'))
    recordFile = path.join(tempRoot, 'seen.json')
    initResearchJobsFile(path.join(tempRoot, 'research-jobs.json'))
    await makeUser({ aiFeaturesEnabled: true, aiWebSearchEnabled: true })
})

afterEach(async () => {
    shutdownAi()
    vi.unstubAllEnvs()
    await researchJobsSettled()
    await rm(tempRoot, { recursive: true, force: true })
})

it('runs the CLI with web tools only and turns its answer into a proposal', async () => {
    const scenario = path.join(tempRoot, 'scenario.json')
    const answer = `<research>${JSON.stringify({
        sources: [NEWS],
        facts: [{ label: 'Funding', value: 'Series B, $40M total', source: NEWS.url }],
        fields: [{ field: 'reviewsRating', value: 4.1, reason: 'Glassdoor', source: NEWS.url }],
    })}</research>`
    await writeFile(scenario, JSON.stringify({ record: recordFile, onMessage: [reply(answer)] }))
    vi.stubEnv('FAKE_CLAUDE_SCENARIO', scenario)

    const company = await makeCompany({ name: 'Acme' })
    await ResearchCompanies([company.id], () => {})
    await vi.waitFor(async () => expect((await GetResearchJobs())[0]?.state).toBe('ready'), {
        timeout: 5000,
    })

    const { argv } = JSON.parse(await readFile(recordFile, 'utf8')) as { argv: string[] }
    expect(argv[argv.indexOf('--tools') + 1]).toBe('WebSearch,WebFetch')
    expect(argv[argv.indexOf('--allowedTools') + 1]).toBe('WebSearch,WebFetch')
    expect(argv).toEqual(expect.arrayContaining(['--strict-mcp-config', '--setting-sources']))

    const [job] = await GetResearchJobs()
    expect(job).toMatchObject({ state: 'ready' })
    expect(job!.state === 'ready' && job!.proposal).toMatchObject({
        facts: [{ label: 'Funding', value: 'Series B, $40M total' }],
        fields: [{ field: 'reviewsRating', value: 41 }],
    })
})
