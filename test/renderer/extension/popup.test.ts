// The extension's popup: what it says and offers for each answer, alone and over the real
// background script.
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { openPopup, startBackground, type Message, type Reply } from './harness'

const checked: Reply = { ok: true, type: 'check', running: true, saved: null }
const already = { id: 'a', title: 'Engineer', company: 'Acme' }
const saved: Reply = { ok: true, type: 'save', ...already, search: 'Spring', duplicate: false }

/** A background that answers each message type with a fixed reply. */
const answers =
    (replies: Record<string, Reply>) =>
    (message: Message): Promise<unknown> =>
        Promise.resolve(replies[message.type])

describe('on opening', () => {
    it.each([
        ['a new listing', {}, 'Save this listing to your current job search.', []],
        [
            'the app closed',
            { running: false },
            "two weeks isn't running. Saving starts it in the background, which can take a minute.",
            [],
        ],
        [
            'a saved listing',
            { saved: already },
            'Already saved as Engineer — Acme.',
            ['Open two weeks'],
        ],
        [
            'a saved listing with no company',
            { saved: { ...already, company: null } },
            'Already saved as Engineer.',
            ['Open two weeks'],
        ],
    ])('with %s, says so', async (_what, reply, status, extra) => {
        const popup = await openPopup(answers({ check: { ...checked, ...reply } }))
        expect(popup.status()).toBe(status)
        const save = extra.length ? 'Save again' : 'Save'
        expect(popup.buttons()).toEqual([...extra, save, 'Save as applied'])
        expect(popup.primary()).toEqual(extra.length ? extra : [save])
    })
})

// covers EXT-18
describe('on LinkedIn', () => {
    const REFUSED =
        "LinkedIn's terms don't allow extensions to read its pages, so two weeks can't save from here. " +
        "Open the job on the company's own site to save it, or add it by hand in the app."
    const open = (url: string) =>
        startBackground({
            host: () => Promise.resolve(checked),
            tab: { id: 1, url, title: 'Engineer' },
        })

    it.each([
        'https://www.linkedin.com/jobs/view/4430717030',
        'https://de.linkedin.com/jobs/',
        'https://linkedin.com/feed/',
        'https://lnkd.in/abc123',
        'https://www.linkedin.com./jobs/view/4430717030',
    ])('says why and offers nothing: %s', async (url) => {
        const { send, received } = open(url)
        const popup = await openPopup(send)
        expect(popup.status()).toBe(REFUSED)
        expect(popup.buttons()).toEqual([])
        expect(await send({ type: 'save', applied: false })).toMatchObject({ ok: false })
        expect([...received('check'), ...received('save')]).toEqual([])
    })

    it('leaves a look-alike host alone', async () => {
        const popup = await openPopup(open('https://notlinkedin.com/jobs/1').send)
        expect(popup.buttons()).toEqual(['Save', 'Save as applied'])
    })
})

describe('saving', () => {
    it.each([
        ['Save', false, false, 'Saved Engineer — Acme to Spring.'],
        ['Save as applied', true, false, 'Saved Engineer — Acme to Spring, as applied.'],
        [
            'Save',
            false,
            true,
            'Saved Engineer — Acme to Spring. It was already saved, so you now have it twice.',
        ],
    ])('"%s" reports what was saved', async (label, applied, duplicate, status) => {
        const { send, received } = startBackground({
            host: (message) =>
                Promise.resolve(message.type === 'save' ? { ...saved, duplicate } : checked),
        })
        const popup = await openPopup(send)
        await popup.click(label)
        expect(received('save')).toMatchObject([{ applied }])
        expect(popup.status()).toBe(status)
        expect(popup.buttons()).toEqual(['Open two weeks'])
    })

    it('goes on when the popup closes, and one reopened meanwhile shows its result', async () => {
        let finish!: (reply: Reply) => void
        const { send, received } = startBackground({
            host: (message) =>
                message.type === 'save'
                    ? new Promise((resolve) => (finish = resolve))
                    : Promise.resolve(checked),
        })
        await (await openPopup(send)).click('Save as applied')
        const reopened = await openPopup(send)
        expect(reopened.status()).toBe('Saving…')
        expect(reopened.disabled()).toEqual([true, true])

        finish(saved)
        await flushPromises()
        expect(reopened.status()).toBe('Saved Engineer — Acme to Spring, as applied.')
        expect(received('save')).toHaveLength(1)
    })

    it('is checked for again, not repeated, when it ends as the popup reopens', async () => {
        const checks: Reply[] = [
            { ...checked, saving: true },
            { ...checked, saved: already },
        ]
        const asked: string[] = []
        const popup = await openPopup((message) => {
            asked.push(message.type)
            return Promise.resolve(
                message.type === 'check' ? checks.shift() : { ok: true, type: 'ended' },
            )
        })
        expect(popup.status()).toBe('Already saved as Engineer — Acme.')
        expect(asked).toEqual(['check', 'join', 'check'])
    })

    it('can be tried again after it fails', async () => {
        const popup = await openPopup(
            answers({
                check: checked,
                save: { ok: false, error: { kind: 'app', message: 'Try again in 20 seconds.' } },
            }),
        )
        await popup.click('Save')
        expect(popup.status()).toBe('Try again in 20 seconds.')
        expect(popup.buttons()).toEqual(['Save', 'Save as applied'])
        expect(popup.disabled()).toEqual([false, false])
    })
})

describe('a failure', () => {
    const SAFARI = 'Version/27.2 Safari/605.1.15'
    const FIREFOX = 'Gecko/20100101 Firefox/140.0'
    const CHROME = 'Chrome/159.0.0.0 Safari/537.36'
    const EDGE = `${CHROME} Edg/159.0.0.0`

    it.each([
        ['notWebPage', SAFARI, "This tab isn't a web page."],
        ['page', SAFARI, "Safari doesn't let extensions read this page."],
        ['page', FIREFOX, "Firefox doesn't let extensions read this page."],
        [
            'noHost',
            SAFARI,
            "Couldn't reach two weeks. Check that two weeks is in your Applications folder, quit it and open it again, then try once more. (why)",
        ],
        [
            'noHost',
            FIREFOX,
            'Couldn\'t reach two weeks. In the app, turn on Settings > "Experimental", then "Firefox" under it, and restart Firefox. (why)',
        ],
        ['page', CHROME, "Chrome doesn't let extensions read this page."],
        ['page', EDGE, "Edge doesn't let extensions read this page."],
        [
            'noHost',
            CHROME,
            'Couldn\'t reach two weeks. In the app, turn on Settings > "Experimental", then "Chrome" under it. (why)',
        ],
        [
            'noHost',
            EDGE,
            'Couldn\'t reach two weeks. In the app, turn on Settings > "Experimental", then "Edge" under it. (why)',
        ],
        ['noAnswer', SAFARI, "two weeks didn't answer. (why)"],
    ])('of kind %s in %s is explained', async (kind, userAgent, status) => {
        const reply = { ok: false, error: { kind, message: 'why' } }
        const popup = await openPopup(answers({ check: reply }), userAgent)
        expect(popup.status()).toBe(status)
        expect(popup.buttons()).toEqual([])
    })

    it.each([
        ['throws', () => Promise.reject(new Error('gone')), 'gone'],
        ['does not answer', () => Promise.resolve(undefined), 'no answer'],
    ])('of the extension itself is explained when it %s', async (_what, send, reason) => {
        const popup = await openPopup(send)
        expect(popup.status()).toBe(`Something went wrong in the extension. (${reason})`)
    })
})

describe('"Open two weeks"', () => {
    it.each([
        ['closes the popup', { ok: true, type: 'open' }, 1],
        ['stays open to say why it failed', { ok: false, error: { kind: 'x', message: 'No' } }, 0],
    ])('%s', async (_what, open, closed) => {
        const popup = await openPopup(answers({ check: { ...checked, saved: already }, open }))
        await popup.click('Open two weeks')
        expect(popup.closes()).toBe(closed)
        if (!closed) expect(popup.status()).toBe('No')
    })
})
