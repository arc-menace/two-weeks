// createFetcher against a local node:http server, called directly because the
// json() path is only reached through board APIs on fixed hosts. Pins the size
// caps at their edges, the readable errors and the charset rules. A 429 is the queue's (http.test.ts).
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { createFetcher, decodeHtml, MAX_JSON_BYTES as CAP } from '../../../src/main/listing/fetcher'

type Handler = (req: IncomingMessage, res: ServerResponse) => void

const servers: Server[] = []

async function serve(handler: Handler) {
    const hits: IncomingMessage[] = []
    const server = createServer((req, res) => {
        hits.push(req)
        handler(req, res)
    })
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    return { url: new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`), hits }
}

afterEach(async () => {
    await Promise.all(
        servers.splice(0).map((server) => {
            server.closeAllConnections()
            return new Promise<void>((resolve) => server.close(() => resolve()))
        }),
    )
})

const fetcher = () => createFetcher(new AbortController().signal)

// By its text, which is what the user reads
const appError = (message: string) =>
    expect.objectContaining({ name: 'AppError', message }) as Error

const answer =
    (status: number, body: string | Buffer, headers: Record<string, string> = {}): Handler =>
    (_req, res) => {
        res.writeHead(status, headers)
        res.end(body)
    }

/** Written in two parts so node sends it chunked, with no content-length. */
const streamed =
    (body: string, type = 'application/json'): Handler =>
    (_req, res) => {
        res.writeHead(200, { 'content-type': type })
        res.write(body.slice(0, 10))
        res.end(body.slice(10))
    }

/** A JSON string literal exactly `bytes` long. */
const jsonOfSize = (bytes: number) => `"${'a'.repeat(bytes - 2)}"`

/** A body that never ends; `closed` resolves once the client hangs up. */
function endless(type: string) {
    let onClosed = () => {}
    const closed = new Promise<void>((resolve) => (onClosed = resolve))
    const chunk = 'x'.repeat(64 * 1024)
    const handler: Handler = (_req, res) => {
        res.writeHead(200, { 'content-type': type })
        res.on('close', onClosed)
        const pump = () => {
            while (!res.destroyed && res.write(chunk));
            if (!res.destroyed) res.once('drain', pump)
        }
        pump()
    }
    return { handler, closed }
}

describe('json', () => {
    it('parses the answer, asking for JSON with the User-Agent', async () => {
        const site = await serve(answer(200, '{"title":"Engineer"}'))
        expect(await fetcher().json(site.url)).toEqual({ title: 'Engineer' })
        expect(site.hits[0]?.headers.accept).toBe('application/json')
        expect(site.hits[0]?.headers['user-agent']).toMatch(/two-weeks/)
    })

    it('reads an answer exactly at the cap', async () => {
        const site = await serve(answer(200, jsonOfSize(CAP)))
        expect(await fetcher().json(site.url)).toHaveLength(CAP - 2)
    })

    it.each([
        ['declared by content-length', answer(200, jsonOfSize(CAP + 1))],
        ['streamed with no length', streamed(jsonOfSize(CAP + 1))],
    ])('refuses an answer one byte past the cap, %s', async (_case, handler) => {
        const site = await serve(handler)
        await expect(fetcher().json(site.url)).rejects.toThrow(
            appError('The listing was too large to read'),
        )
    })

    it('reports an answer that is not JSON', async () => {
        const site = await serve(answer(200, '<html>Sign in</html>'))
        await expect(fetcher().json(site.url)).rejects.toThrow(
            appError("The site's answer couldn't be read"),
        )
    })

    it('reports a missing posting readably', async () => {
        const site = await serve(answer(404, '{}'))
        await expect(fetcher().json(site.url)).rejects.toThrow(
            appError('That page no longer exists'),
        )
    })
})

describe('html', () => {
    it('asks for a web page', async () => {
        const site = await serve(answer(200, '<h1>Hi</h1>', { 'content-type': 'text/html' }))
        expect((await fetcher().html(site.url)).source).toBe('<h1>Hi</h1>')
        expect(site.hits[0]?.headers.accept).toBe('text/html,application/xhtml+xml')
    })

    it.each([
        [401, 'The site blocked the request'],
        [410, 'That page no longer exists'],
    ])('reports a %i readably', async (status, message) => {
        const site = await serve(answer(status, '<h1>No</h1>', { 'content-type': 'text/html' }))
        await expect(fetcher().html(site.url)).rejects.toThrow(appError(message))
    })

    // A 200 with no bytes still has a body stream; only an answer without one is empty.
    it('reports an answer with no body', async () => {
        const site = await serve(answer(204, '', { 'content-type': 'text/html' }))
        await expect(fetcher().html(site.url)).rejects.toThrow(appError('The page was empty'))
    })

    it('hangs up on a link that is not a web page instead of reading it', async () => {
        const route = endless('application/pdf')
        const site = await serve(route.handler)
        await expect(fetcher().html(site.url)).rejects.toThrow('That link is not a web page')
        await route.closed
    })
})

describe('decodeHtml', () => {
    const bytes = (...parts: (string | readonly number[])[]) =>
        new Uint8Array(Buffer.concat(parts.map((p) => Buffer.from(p as string))))
    // "Zürich" in windows-1252: ü is the single byte 0xFC.
    const zurich1252 = ['Z', [0xfc], 'rich'] as const

    it('reads a UTF-8 byte order mark over the header', () => {
        expect(
            decodeHtml(bytes([0xef, 0xbb, 0xbf], 'Zürich'), 'text/html; charset=windows-1252'),
        ).toBe('Zürich')
    })

    it.each([
        ['the first two', [0xef, 0xbb, 0x41], 'ï»A'],
        ['the first and last', [0xef, 0x41, 0xbf], 'ïA¿'],
        ['the last two', [0x41, 0xbb, 0xbf], 'A»¿'],
    ])('follows the header when only %s bytes match a BOM', (_case, start, read) => {
        expect(decodeHtml(bytes(start, ...zurich1252), 'text/html; charset=windows-1252')).toBe(
            `${read}Zürich`,
        )
    })

    it.each([
        [
            'an http-equiv <meta>',
            '<meta http-equiv="Content-Type" content="text/html; charset=windows-1252">',
        ],
        ['an unquoted charset', '<meta charset=windows-1252>'],
    ])('reads the charset from %s', (_case, meta) => {
        expect(decodeHtml(bytes(meta, ...zurich1252), 'text/html')).toBe(`${meta}Zürich`)
    })

    it('ignores a <meta> past the first kilobyte', () => {
        const head = `<!--${' '.repeat(1100)}--><meta charset="windows-1252">`
        expect(decodeHtml(bytes(head, ...zurich1252), null)).toBe(`${head}Z�rich`)
    })
})
