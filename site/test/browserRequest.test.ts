// The request layer the lookup demo swaps in for the app's. The sources tell "not found" from
// "failed" by its contract, so it has to match request.ts: 404 is null, anything else throws.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeWeb } from '../../test/main/company/fakeWeb'
import { getHtml, getJson, RequestFailed } from '../.vitepress/theme/demo/browserRequest'

afterEach(() => vi.unstubAllGlobals())

const API = 'https://api.example/thing'

describe('a reply', () => {
    it('returns the parsed body', async () => {
        fakeWeb({ [API]: { name: 'Acme' } })
        expect(await getJson(API)).toEqual({ name: 'Acme' })
    })

    it.each([404, 410])('reads a %i as an answer: nothing there', async (status) => {
        fakeWeb({ [API]: { status, body: 'gone' } })
        expect(await getJson(API)).toBeNull()
    })

    it.each([403, 429, 500])('throws on a %i, carrying the status', async (status) => {
        fakeWeb({ [API]: { status, body: 'no' } })
        const error = await getJson(API).catch((e: unknown) => e)
        expect(error).toBeInstanceOf(RequestFailed)
        expect((error as RequestFailed).status).toBe(status)
    })

    it('throws when the request never gets an answer', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
        )
        await expect(getJson(API)).rejects.toBeInstanceOf(RequestFailed)
    })

    it('reads a body that is not JSON as nothing there', async () => {
        fakeWeb({ [API]: { type: 'text/html', body: '<html>moved</html>' } })
        expect(await getJson(API)).toBeNull()
    })
})

describe('a request', () => {
    // Any other header makes the browser send a preflight these APIs don't answer.
    it('sends only an accept header, whatever the source asked for', async () => {
        const web = fakeWeb({ [API]: {} })
        await getJson(API, {
            headers: { accept: 'application/dns-json', 'user-agent': 'two-weeks/1.0' },
        })
        expect(web.headersOf(API)).toEqual({ accept: 'application/dns-json' })

        await getJson(API)
        expect(web.headersOf(API)).toEqual({ accept: 'application/json' })
    })
})

describe("another site's page", () => {
    it('is never asked for, and reads as no page', async () => {
        const web = fakeWeb()
        expect(await getHtml()).toBeNull()
        expect(web.requested).toEqual([])
    })
})
