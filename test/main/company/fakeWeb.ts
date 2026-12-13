// Every profile source asks a fixed third-party host, so instead of a local server these tests
// stub `fetch` and answer by url: exactly, or by prefix for a key ending in `*`. Unrouted urls
// answer 404, which the sources read as "not found" rather than an error.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { vi } from 'vitest'

export type Reply = { status?: number; type?: string; body: string; url?: string }
type Handler = (init: RequestInit | undefined, url: URL) => Reply
/** A Reply, a JSON string, any other value (sent as JSON), or a handler. */
export type Route = Reply | string | object | Handler

export const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8')
export const fixtureJson = (name: string): unknown => JSON.parse(fixture(name))

export const html = (body: string, extra: Partial<Reply> = {}): Reply => ({
    type: 'text/html; charset=utf-8',
    body: `<!doctype html><html>${body}</html>`,
    ...extra,
})

function toReply(route: Route, init: RequestInit | undefined, url: string): Reply {
    if (typeof route === 'function') return (route as Handler)(init, new URL(url))
    if (typeof route === 'string') return { type: 'application/json', body: route }
    if ('body' in route && typeof route.body === 'string') return route
    return { type: 'application/json', body: JSON.stringify(route) }
}

export type FakeWeb = {
    routes: Record<string, Route>
    /** Every url asked for, in order. */
    requested: string[]
    headersOf: (url: string) => Record<string, string> | undefined
}

export function fakeWeb(routes: Record<string, Route> = {}): FakeWeb {
    const requested: string[] = []
    const headers = new Map<string, Record<string, string>>()
    const web: FakeWeb = { routes, requested, headersOf: (url) => headers.get(url) }

    vi.stubGlobal(
        'fetch',
        vi.fn((input: string | URL, init?: RequestInit) => {
            const url = input.toString()
            requested.push(url)
            headers.set(url, (init?.headers ?? {}) as Record<string, string>)
            const prefix = Object.keys(web.routes)
                .filter((key) => key.endsWith('*') && url.startsWith(key.slice(0, -1)))
                .sort((a, b) => b.length - a.length)[0]
            const route = web.routes[url] ?? (prefix ? web.routes[prefix] : undefined)
            const reply =
                route === undefined ? { status: 404, body: 'not found' } : toReply(route, init, url)
            const response = new Response(reply.body, {
                status: reply.status ?? 200,
                headers: { 'content-type': reply.type ?? 'text/plain' },
            })
            // Response.url is read-only and empty for a constructed Response.
            Object.defineProperty(response, 'url', { value: reply.url ?? url })
            return Promise.resolve(response)
        }),
    )
    return web
}
