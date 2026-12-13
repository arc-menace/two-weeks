// The renderer side of a listing fetch: each kind of read goes to the right
// reader in main under its own request id, and every way of abandoning one tells
// main to stop it too. Which run wins is useRequest's, tested in request.test.ts.
import { effectScope, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useListingParse } from '../../../src/composables/listingParse'
import { EMPTY_PARSED_LISTING, type ParsedListing } from '../../../src/shared/listingImport'
import { fakeApi, type FakeApi } from '../helpers/api'

// Told apart by title; the url each was read from is as good a name as any.
const listing = (url: string): ParsedListing => ({ ...EMPTY_PARSED_LISTING, jobTitle: url })

type Deferred = {
    resolve: (page: ParsedListing | null) => void
    reject: (err: Error) => void
}

let api: FakeApi
let scope: EffectScope
let fetcher: ReturnType<typeof useListingParse>
let calls: Deferred[]

beforeEach(() => {
    api = fakeApi()
    calls = []
    const pending = () =>
        new Promise<ParsedListing | null>((resolve, reject) => calls.push({ resolve, reject }))
    api.parseListingUrl.mockImplementation(pending)
    api.parseListingUrlWithAi.mockImplementation(pending)
    api.cancelParseListingUrl.mockResolvedValue(undefined)
    scope = effectScope()
    fetcher = scope.run(() => useListingParse())!
})

afterEach(() => {
    scope.stop()
})

const requestIdOf = (call: number) => api.parseListingUrl.mock.calls[call][0]

describe('a load', () => {
    it('reads plainly by default, then holds the page', async () => {
        const pending = fetcher.load('https://a.com/1')
        expect(api.parseListingUrl).toHaveBeenCalledWith(expect.any(String), 'https://a.com/1')
        expect(fetcher.state.value).toEqual({ status: 'loading', tag: 'plain' })
        calls[0].resolve(listing('https://a.com/1'))
        await pending
        expect(fetcher.listing.value?.jobTitle).toBe('https://a.com/1')
    })

    it('reads a retry plainly, tagged as a retry', () => {
        void fetcher.load('https://a.com/1', 'retry')
        expect(api.parseListingUrl).toHaveBeenCalledWith(expect.any(String), 'https://a.com/1')
        expect(fetcher.state.value).toEqual({ status: 'loading', tag: 'retry' })
    })

    it('reads with the AI when asked', async () => {
        const pending = fetcher.load('https://a.com/1', 'ai')
        expect(api.parseListingUrlWithAi).toHaveBeenCalledWith(
            expect.any(String),
            'https://a.com/1',
        )
        expect(api.parseListingUrl).not.toHaveBeenCalled()
        calls[0].reject(new Error('No AI'))
        await pending
        expect(fetcher.state.value).toEqual({ status: 'failed', tag: 'ai', error: 'No AI' })
    })
})

describe('main is told to stop', () => {
    it('the one in flight when a new one starts', () => {
        void fetcher.load('https://a.com/1')
        void fetcher.load('https://a.com/2')
        expect(api.cancelParseListingUrl).toHaveBeenCalledWith(requestIdOf(0))
        expect(requestIdOf(1)).not.toBe(requestIdOf(0))
    })

    it('on cancel, and the late page is dropped', async () => {
        const pending = fetcher.load('https://a.com/1')
        fetcher.cancel()
        expect(api.cancelParseListingUrl).toHaveBeenCalledWith(requestIdOf(0))
        calls[0].resolve(listing('https://a.com/1'))
        await pending
        expect(fetcher.listing.value).toBeNull()
    })

    it('on reset', () => {
        void fetcher.load('https://a.com/1')
        fetcher.reset()
        expect(api.cancelParseListingUrl).toHaveBeenCalledWith(requestIdOf(0))
    })

    it('when the scope is disposed', () => {
        void fetcher.load('https://a.com/1')
        scope.stop()
        expect(api.cancelParseListingUrl).toHaveBeenCalledWith(requestIdOf(0))
    })

    it('never for a read that already finished', async () => {
        const pending = fetcher.load('https://a.com/1')
        calls[0].resolve(listing('https://a.com/1'))
        await pending
        fetcher.cancel()
        fetcher.reset()
        expect(api.cancelParseListingUrl).not.toHaveBeenCalled()
    })
})
