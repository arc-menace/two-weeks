// `two-weeks native-host`: the frames a browser sends and reads, and what each of the
// extension's messages does, over a real socket and a real migrated database.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import path from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { connect } from '../../../src/cli/connection'
import {
    createNativeHostHandler,
    frame,
    MAX_MESSAGE_BYTES,
    serveNativeHost,
    type HostReply,
} from '../../../src/cli/nativeHost'
import { runCli } from '../../../src/cli/run'
import { startRpcServer, type RpcServer } from '../../../src/rpc/server'
import {
    CHROMIUM_EXTENSION_ID,
    FIREFOX_EXTENSION_ID,
    NATIVE_HOST_NAME,
} from '../../../src/shared/browserExtension'
import { SAFARI_HOST_SCRIPT } from '../../../src/shared/safariExtension'
import { setupTestDb, testDir } from '../helpers/db'
import {
    makeApplicationTracker,
    makeCompany,
    makeJobListing,
    makeJobSearch,
    makeUser,
} from '../helpers/factories'

setupTestDb()

const LISTING_URL = 'https://careers.initech.example/jobs/42'
const PAGE = `<html><head><title>Careers</title>
<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: 'Platform Engineer',
    hiringOrganization: { '@type': 'Organization', name: 'Initech' },
    description: '<p>Ship things.</p>',
})}</script></head><body><h1>Platform Engineer</h1><p>Ship things.</p></body></html>`

const showWindow = vi.fn()
let server: RpcServer | null
const handle = createNativeHostHandler({ flavor: 'dev', connect })

async function startServer() {
    const userData = await mkdtemp(path.join(testDir(), 'userData-'))
    vi.stubEnv('TWOWEEKS_USER_DATA', userData)
    server = await startRpcServer(userData, {
        status: vi.fn(),
        showWindow,
        quit: vi.fn(),
        onActivity: vi.fn(),
    })
}

beforeEach(async () => {
    const search = await makeJobSearch({ name: 'Spring' })
    await makeUser({ activeJobSearchId: search.id })
    await startServer()
})

afterEach(async () => {
    await server?.close()
    server = null
    vi.unstubAllEnvs()
    showWindow.mockClear()
})

/** Every reply `serveNativeHost` wrote for `chunks`, sent as given. */
async function serve(chunks: Buffer[]): Promise<HostReply[]> {
    const input = new PassThrough()
    const output = new PassThrough()
    const written: Buffer[] = []
    output.on('data', (chunk: Buffer) => written.push(chunk))
    for (const chunk of chunks) input.write(chunk)
    input.end()
    await serveNativeHost({ flavor: 'dev', connect }, input, output)
    let rest = Buffer.concat(written)
    const replies: HostReply[] = []
    while (rest.length) {
        const length = rest.readUInt32LE(0)
        replies.push(JSON.parse(rest.subarray(4, 4 + length).toString('utf8')) as HostReply)
        rest = rest.subarray(4 + length)
    }
    return replies
}

describe('framing', () => {
    it('answers each message in order, however the bytes arrive', async () => {
        const both = Buffer.concat([frame({ type: 'nope' }), frame({ type: 'check', url: 5 })])
        const replies = await serve([both.subarray(0, 3), both.subarray(3, 20), both.subarray(20)])
        expect(replies).toEqual([
            { ok: false, error: { kind: 'usage', message: 'unknown message type: nope' } },
            { ok: false, error: { kind: 'usage', message: 'url must be text' } },
        ])
    })

    it('answers a body that is not JSON and keeps reading', async () => {
        const bad = Buffer.concat([Buffer.from([3, 0, 0, 0]), Buffer.from('{{{')])
        const replies = await serve([bad, frame({ type: 'nope' })])
        expect(replies.map((r) => !r.ok && r.error.message)).toEqual([
            'message is not JSON',
            'unknown message type: nope',
        ])
    })

    it('refuses a message past the size cap and stops', async () => {
        const head = Buffer.alloc(4)
        head.writeUInt32LE(MAX_MESSAGE_BYTES + 1)
        const replies = await serve([head, frame({ type: 'nope' })])
        expect(replies).toEqual([
            { ok: false, error: { kind: 'usage', message: 'message too large' } },
        ])
    })
})

describe('started by a browser', () => {
    // The arguments each one gives the program its host manifest names
    it.each([
        ['Chrome', [`chrome-extension://${CHROMIUM_EXTENSION_ID}/`, '--parent-window=0']],
        ['Firefox', ['/home/ada/.mozilla/net.two_weeks.host.json', FIREFOX_EXTENSION_ID]],
    ])('serves %s with no command given', async (_, argv) => {
        const serveNativeHost = vi.fn(() => Promise.resolve())
        const print = vi.fn()
        const code = await runCli(argv, {
            flavor: 'packaged',
            version: '9.9.9',
            connect,
            peekLastExit: () => null,
            out: print,
            err: print,
            serveNativeHost,
        })
        expect(code).toBe(0)
        expect(serveNativeHost).toHaveBeenCalledOnce()
        expect(print).not.toHaveBeenCalled()
    })
})

describe('saving the open tab', () => {
    it('adds the application from the page it was sent, to the current job search', async () => {
        const reply = await handle({ type: 'save', url: LISTING_URL, html: PAGE })
        expect(reply).toMatchObject({
            ok: true,
            type: 'save',
            title: 'Platform Engineer',
            company: 'Initech',
            search: 'Spring',
        })
    })

    it('adds an Applied step when asked', async () => {
        const reply = await handle({ type: 'save', url: LISTING_URL, html: PAGE, applied: true })
        const { connection } = await connect('dev', true)
        const tracker = await connection.call(
            'applicationTracker:get',
            (reply as { id: string }).id,
        )
        connection.close()
        expect(tracker!.statuses.map((s) => s.kind)).toEqual(['saved', 'applied'])
    })

    it('says when the url was already on an application', async () => {
        const message = { type: 'save', url: LISTING_URL, html: PAGE }
        expect(await handle(message)).toMatchObject({ ok: true, duplicate: false })
        expect(await handle(message)).toMatchObject({ ok: true, duplicate: true })
    })

    it('needs the page', async () => {
        expect(await handle({ type: 'save', url: LISTING_URL })).toEqual({
            ok: false,
            error: { kind: 'usage', message: 'html must be text' },
        })
    })

    it("answers with the app's own message when the save is refused", async () => {
        const reply = await handle({ type: 'save', url: 'about:blank', html: PAGE })
        expect(reply).toEqual({
            ok: false,
            error: { kind: 'usage', message: 'That is not a web address' },
        })
    })
})

describe('checking the open tab', () => {
    it('finds the application saved from this url, tracking parameters aside', async () => {
        const fresh = await handle({ type: 'check', url: LISTING_URL })
        expect(fresh).toEqual({ ok: true, type: 'check', running: true, saved: null })

        const company = await makeCompany({ name: 'Initech' })
        const listing = await makeJobListing({
            jobTitle: 'Platform Engineer',
            companyId: company.id,
            jobListingUrl: LISTING_URL,
        })
        const saved = await makeApplicationTracker({ jobListingId: listing.id })
        expect(await handle({ type: 'check', url: `${LISTING_URL}/?utm_source=feed` })).toEqual({
            ok: true,
            type: 'check',
            running: true,
            saved: { id: saved.id, title: 'Platform Engineer', company: 'Initech' },
        })
    })

    it('finds a url stored with no scheme', async () => {
        const listing = await makeJobListing({ jobListingUrl: 'careers.initech.example/jobs/42' })
        const saved = await makeApplicationTracker({ jobListingId: listing.id })
        expect(await handle({ type: 'check', url: LISTING_URL })).toMatchObject({
            saved: { id: saved.id },
        })
    })

    it('says the app is not running rather than starting it', async () => {
        await server!.close()
        server = null
        expect(await handle({ type: 'check', url: LISTING_URL })).toEqual({
            ok: true,
            type: 'check',
            running: false,
            saved: null,
        })
    })
})

it('opens the window', async () => {
    expect(await handle({ type: 'open' })).toEqual({ ok: true, type: 'open' })
    expect(showWindow).toHaveBeenCalledOnce()
})

describe("the extension's own copies of the host's names", () => {
    const extension = path.join(__dirname, '../../../extension/web')

    const manifest = JSON.parse(readFileSync(path.join(extension, 'manifest.json'), 'utf8')) as {
        key: string
        browser_specific_settings: { gecko: { id: string } }
        icons: Record<string, string>
        action: { default_icon: Record<string, string> }
    }

    it('has the id the Firefox host manifest allows', () => {
        expect(manifest.browser_specific_settings.gecko.id).toBe(FIREFOX_EXTENSION_ID)
    })

    it('has the key that gives Chrome and Edge the id their host manifest allows', () => {
        // Chrome's rule: the key's SHA-256, its first 32 hex digits written as a to p.
        const hash = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex')
        const id = hash.slice(0, 32).replace(/./g, (d) => 'abcdefghijklmnop'[parseInt(d, 16)]!)
        expect(id).toBe(CHROMIUM_EXTENSION_ID)
    })

    it('names only PNG icons, each drawn at the size it is listed for', () => {
        const listed = [manifest.icons, manifest.action.default_icon].flatMap(Object.entries)
        for (const [size, file] of listed) {
            const png = readFileSync(path.join(extension, file as string))
            expect(png.toString('latin1', 1, 4)).toBe('PNG')
            expect(png.readUInt32BE(16)).toBe(Number(size))
        }
    })

    it('asks for the host by its name', () => {
        const background = readFileSync(path.join(extension, 'background.js'), 'utf8')
        expect(background).toContain(`const HOST = '${NATIVE_HOST_NAME}'`)
    })
})

describe("the Safari build's names, repeated in its Swift", () => {
    const read = (file: string) => readFileSync(path.join(__dirname, '../../..', file), 'utf8')
    const setup = read('scripts/install-extension-safari.ts')
    const named = (name: string) => new RegExp(`const ${name} = '([^']+)'`).exec(setup)?.[1]

    it('opens the settings of the extension the setup builds', () => {
        const app = read('extension/safari/DevApp/main.swift')
        expect(app).toContain(`let extensionId = "${named('APP_ID')}.extension"`)
    })

    it('runs the host script the app and the setup write', () => {
        const handler = read('extension/safari/Extension/SafariWebExtensionHandler.swift')
        expect(handler).toContain(`let hostScript = "${SAFARI_HOST_SCRIPT}"`)
    })
})
