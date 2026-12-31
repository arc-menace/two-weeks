// ParseListingUrl against a local node:http server, for a page no board source
// claims. Guards what the extractor tests can't: redirects, the readable errors,
// the size cap, and cancelling by id, which is the only way the renderer can
// stop a read it no longer wants.
//
// AbortSignal.timeout() runs on node's internal timer, out of reach of fake
// timers, so the timeout test swaps in a signal it aborts itself.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CancelParseListingUrl, ParseListingUrl } from '../../../src/main/listing/parseListing'
import { recordUsage } from '../helpers/usage'

type Handler = (req: IncomingMessage, res: ServerResponse) => void

const servers: Server[] = []

async function serve(routes: Record<string, Handler>) {
    const hits: IncomingMessage[] = []
    const server = createServer((req, res) => {
        hits.push(req)
        const route = routes[new URL(req.url ?? '/', 'http://local').pathname]
        if (route) return route(req, res)
        res.writeHead(404, { 'content-type': 'text/html' })
        res.end('<h1>Not found</h1>')
    })
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, hits }
}

afterEach(async () => {
    vi.restoreAllMocks()
    await Promise.all(
        servers.splice(0).map((server) => {
            server.closeAllConnections()
            return new Promise<void>((resolve) => server.close(() => resolve()))
        }),
    )
})

const page =
    (body: string, type: string | null = 'text/html; charset=utf-8'): Handler =>
    (_req, res) => {
        res.writeHead(200, type ? { 'content-type': type } : {})
        res.end(`<html><body>${body}</body></html>`)
    }

/** A route that sends headers and some body, then stalls; `seen` resolves once it has. */
function stall(first = '<html><body><h1>Engineer</h1>') {
    let onSeen = () => {}
    const seen = new Promise<void>((resolve) => (onSeen = resolve))
    const handler: Handler = (_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html' })
        res.write(first, () => onSeen())
    }
    return { handler, seen }
}

/** A route that never answers at all. */
function hang() {
    let onSeen = () => {}
    const seen = new Promise<void>((resolve) => (onSeen = resolve))
    const handler: Handler = () => onSeen()
    return { handler, seen }
}

let nextId = 0
const id = () => `request-${nextId++}`

describe('fetching', () => {
    it('returns the trimmed page', async () => {
        const site = await serve({ '/job': page('<nav>Home</nav><h1>Engineer</h1>') })
        const result = await ParseListingUrl(id(), `${site.origin}/job`)
        expect(result).toMatchObject({ jobTitle: 'Engineer', description: '# Engineer' })
    })

    it('follows redirects and resolves links against where they landed', async () => {
        const site = await serve({
            '/short': (_req, res) => {
                res.writeHead(302, { location: '/jobs/1' })
                res.end()
            },
            '/jobs/1': page('<a href="apply">Apply</a>'),
        })
        const result = await ParseListingUrl(id(), `${site.origin}/short`)
        expect(result?.description).toBe(`[Apply](${site.origin}/jobs/apply)`)
    })

    it('sends a User-Agent', async () => {
        const site = await serve({ '/': page('<p>Hi</p>') })
        await ParseListingUrl(id(), site.origin)
        expect(site.hits[0]?.headers['user-agent']).toMatch(/two-weeks/)
    })

    it('reads a page with no content-type', async () => {
        const site = await serve({ '/': page('<p>Hi</p>', null) })
        expect((await ParseListingUrl(id(), site.origin))?.description).toBe('Hi')
    })

    // "Zürich" in windows-1252: ü is the single byte 0xFC.
    const latin1 = (type: string, head = '') =>
        ((_req, res) => {
            res.writeHead(200, { 'content-type': type })
            res.end(
                Buffer.concat([
                    Buffer.from(`<html><head>${head}</head><body><h1>Z`),
                    Buffer.from([0xfc]),
                    Buffer.from('rich</h1></body></html>'),
                ]),
            )
        }) satisfies Handler

    it("decodes by the header's charset", async () => {
        const site = await serve({ '/': latin1('text/html; charset=windows-1252') })
        expect((await ParseListingUrl(id(), site.origin))?.jobTitle).toBe('Zürich')
    })

    it('decodes by a <meta> charset when the header names none', async () => {
        const site = await serve({ '/': latin1('text/html', '<meta charset="iso-8859-1">') })
        expect((await ParseListingUrl(id(), site.origin))?.jobTitle).toBe('Zürich')
    })

    it('falls back to UTF-8 for a charset it does not know', async () => {
        const site = await serve({ '/': page('<h1>Zürich</h1>', 'text/html; charset=bogus') })
        expect((await ParseListingUrl(id(), site.origin))?.jobTitle).toBe('Zürich')
    })

    it('truncates a page past the cap instead of rejecting it', async () => {
        let onClosed = () => {}
        const closed = new Promise<void>((resolve) => (onClosed = resolve))
        const chunk = '<p>filler</p>'.repeat(5000)
        const site = await serve({
            '/': (_req, res) => {
                res.writeHead(200, { 'content-type': 'text/html' })
                res.on('close', onClosed)
                res.write('<html><body><h1>Engineer</h1>')
                const pump = () => {
                    while (!res.destroyed && res.write(chunk));
                    if (!res.destroyed) res.once('drain', pump)
                }
                pump()
            },
        })
        const result = await ParseListingUrl(id(), site.origin)
        expect(result?.description?.startsWith('# Engineer')).toBe(true)
        await closed // the endless body was hung up on, not read to the end
    })
})

describe('errors', () => {
    it.each(['', 'not a url', 'file:///etc/passwd', 'javascript:alert(1)'])(
        'rejects %j as not a web address without a request',
        async (url) => {
            await expect(ParseListingUrl(id(), url)).rejects.toThrow('That is not a web address')
        },
    )

    it.each([
        [429, 'is limiting requests. Try again in 1 second.'],
        [403, 'The site blocked the request'],
        [404, 'That page no longer exists'],
        [500, 'The site answered 500'],
    ])('reports a %i readably', async (status, message) => {
        const site = await serve({
            '/': (_req, res) => {
                res.writeHead(status, { 'content-type': 'text/html' })
                res.end('<h1>No</h1>')
            },
        })
        await expect(ParseListingUrl(id(), site.origin)).rejects.toThrow(message)
    })

    it('rejects a link that is not a web page', async () => {
        const site = await serve({ '/file.pdf': page('', 'application/pdf') })
        await expect(ParseListingUrl(id(), `${site.origin}/file.pdf`)).rejects.toThrow(
            'That link is not a web page',
        )
    })

    it('reports a site it cannot reach', async () => {
        const site = await serve({})
        const server = servers.pop()!
        await new Promise<void>((resolve) => server.close(() => resolve()))
        await expect(ParseListingUrl(id(), site.origin)).rejects.toThrow("Couldn't reach that page")
    })

    it('times out a page that stalls', async () => {
        const timeouts: AbortController[] = []
        vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
            const controller = new AbortController()
            timeouts.push(controller)
            return controller.signal
        })
        const route = stall()
        const site = await serve({ '/': route.handler })

        const pending = ParseListingUrl(id(), site.origin)
        await route.seen
        timeouts[0]!.abort(new DOMException('The operation timed out.', 'TimeoutError'))
        await expect(pending).rejects.toThrow('The page took too long to load')
    })
})

describe('cancelling', () => {
    it('resolves null when cancelled before the server answers', async () => {
        const route = hang()
        const site = await serve({ '/': route.handler })
        const requestId = id()

        const pending = ParseListingUrl(requestId, site.origin)
        await route.seen
        await CancelParseListingUrl(requestId)
        expect(await pending).toBeNull()
    })

    it('resolves null when cancelled partway through the body', async () => {
        const route = stall()
        const site = await serve({ '/': route.handler })
        const requestId = id()

        const pending = ParseListingUrl(requestId, site.origin)
        await route.seen
        await CancelParseListingUrl(requestId)
        expect(await pending).toBeNull()
    })

    it('leaves a request with another id running', async () => {
        const slow = hang()
        const site = await serve({ '/': slow.handler })

        const pending = ParseListingUrl(id(), site.origin)
        await slow.seen
        await CancelParseListingUrl(id())
        // Still in flight, so hanging up reads as a failure rather than a cancel.
        servers[0]!.closeAllConnections()
        await expect(pending).rejects.toThrow("Couldn't reach that page")
    })

    it('aborts the earlier fetch when an id is reused', async () => {
        const slow = hang()
        const site = await serve({ '/slow': slow.handler, '/fast': page('<p>Hi</p>') })
        const requestId = id()

        const first = ParseListingUrl(requestId, `${site.origin}/slow`)
        await slow.seen
        const second = ParseListingUrl(requestId, `${site.origin}/fast`)
        expect(await first).toBeNull()
        expect((await second)?.description).toBe('Hi')
    })

    it('is a no-op once the fetch has settled, or for an unknown id', async () => {
        const site = await serve({ '/': page('<p>Hi</p>') })
        const requestId = id()
        await ParseListingUrl(requestId, site.origin)
        await expect(CancelParseListingUrl(requestId)).resolves.toBeUndefined()
        await expect(CancelParseListingUrl('never-used')).resolves.toBeUndefined()
    })
})

// covers APPS-ADD-36
it('stops at a redirect to LinkedIn, before asking it', async () => {
    const usage = recordUsage()
    const location = 'https://www.linkedin.com/jobs/view/1'
    const sent = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response(null, { status: 302, headers: { location } }))
    await expect(ParseListingUrl(id(), 'https://short.example/job')).rejects.toThrow(
        "LinkedIn's terms don't allow apps to read its listings automatically",
    )
    expect(sent.mock.calls.map(([url]) => (url as URL).href)).toEqual(['https://short.example/job'])
    expect(usage.named('listing read')).toEqual([])
})

describe('usage (sc-750)', () => {
    const status =
        (code: number): Handler =>
        (_req, res) => {
            res.writeHead(code, { 'content-type': 'text/html' })
            res.end('<h1>No</h1>')
        }

    it('counts a read that worked', async () => {
        const usage = recordUsage()
        const site = await serve({ '/': page('<h1>Engineer</h1>') })
        await ParseListingUrl(id(), site.origin)
        expect(usage.named('listing read')).toEqual([
            { with: 'parser', result: 'ok', origin: 'app' },
        ])
    })

    it.each([
        [429, 'rate_limited'],
        [404, 'failed'],
        [500, 'failed'],
    ])('counts a %i as %s', async (code, result) => {
        const usage = recordUsage()
        const site = await serve({ '/': status(code) })
        await expect(ParseListingUrl(id(), site.origin)).rejects.toThrow()
        expect(usage.named('listing read')).toEqual([{ with: 'parser', result, origin: 'app' }])
    })

    it('counts nothing for a LinkedIn url, which is never tried', async () => {
        const usage = recordUsage()
        const sent = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('asked'))
        const url = 'https://www.linkedin.com/jobs/view/1'
        await expect(ParseListingUrl(id(), url)).rejects.toThrow("LinkedIn's terms")
        expect(sent).not.toHaveBeenCalled()
        expect(usage.named('listing read')).toEqual([])
    })

    it('counts nothing for a cancelled read', async () => {
        const usage = recordUsage()
        const route = hang()
        const site = await serve({ '/': route.handler })
        const requestId = id()
        const pending = ParseListingUrl(requestId, site.origin)
        await route.seen
        await CancelParseListingUrl(requestId)
        await pending
        expect(usage.named('listing read')).toEqual([])
    })
})
