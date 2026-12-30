// The extension's background script: what leaves the page, and when a save starts.
import { flushPromises } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { startBackground, type Reply } from './harness'

const saved: Reply = { ok: true, type: 'save', id: 'a' }
const answer = (reply: Reply) => () => Promise.resolve(reply)

/** The html a save of `page` sends the app. */
async function sentPage(page: string) {
    const { send, received, doc } = startBackground({ host: answer(saved), page })
    const before = doc.documentElement.outerHTML
    await send({ type: 'save' })
    expect(doc.documentElement.outerHTML).toBe(before)
    return received('save')[0].html as string
}

describe('what a save sends of the page', () => {
    it.each([
        ['an input', '<input value="SECRET">'],
        ['a text area', '<textarea>SECRET</textarea>'],
        ['a select', '<select><option>SECRET</option></select>'],
        ['a rich-text box', '<div contenteditable>SECRET</div>'],
        ['a rich-text box set to true', '<div contenteditable="true"><p>SECRET</p></div>'],
        ['a plain-text editable box', '<div contenteditable="plaintext-only">SECRET</div>'],
    ])('leaves out what was typed in %s', async (_what, field) => {
        const html = await sentPage(`<h1>Engineer</h1><form>${field}</form>`)
        expect(html).toContain('Engineer')
        expect(html).not.toContain('SECRET')
    })

    it('keeps text marked as not editable', async () => {
        expect(await sentPage('<p contenteditable="false">Ship things</p>')).toContain(
            'Ship things',
        )
    })

    it('keeps the structured data and drops every other script', async () => {
        const html = await sentPage(
            '<script type="application/ld+json">{"title":"LD"}</script>' +
                '<script id="__NEXT_DATA__" type="application/json">{"title":"NEXT"}</script>' +
                '<script>var token = "SECRET"</script>',
        )
        expect(html).toContain('LD')
        expect(html).toContain('NEXT')
        expect(html).not.toContain('SECRET')
    })
})

describe('starting a save', () => {
    it('joins one already running for the tab', async () => {
        let finish!: (reply: Reply) => void
        const { send, received } = startBackground({
            host: () => new Promise((resolve) => (finish = resolve)),
        })
        const replies = [send({ type: 'save' }), send({ type: 'save' }), send({ type: 'join' })]
        await flushPromises()
        finish(saved)
        expect(await Promise.all(replies)).toEqual([saved, saved, saved])
        expect(received('save')).toHaveLength(1)
    })

    it('never happens from a join', async () => {
        const { send, received } = startBackground({ host: answer(saved) })
        expect(await send({ type: 'join' })).toEqual({ ok: true, type: 'ended' })
        expect(received('save')).toEqual([])
    })

    it('works again after one that failed', async () => {
        const failed: Reply = { ok: false, error: { kind: 'app', message: 'No' } }
        const replies = [failed, saved]
        const { send } = startBackground({ host: () => Promise.resolve(replies.shift()!) })
        expect(await send({ type: 'save' })).toEqual(failed)
        expect(await send({ type: 'save' })).toEqual(saved)
    })
})

describe('when there is nothing to save', () => {
    it.each(['about:blank', 'file:///Users/me/job.html'])(
        'never asks the app about %s',
        async (url) => {
            const { send, received } = startBackground({
                host: answer(saved),
                tab: { id: 1, url, title: '' },
            })
            for (const type of ['check', 'save'])
                expect(await send({ type })).toMatchObject({ error: { kind: 'notWebPage' } })
            expect([...received('check'), ...received('save')]).toEqual([])
        },
    )

    it('says so for a page the browser protects', async () => {
        const { send, received } = startBackground({ host: answer(saved), injectable: false })
        expect(await send({ type: 'save' })).toMatchObject({ error: { kind: 'page' } })
        expect(received('save')).toEqual([])
    })

    it("answers with the browser's reason when the host can't be reached", async () => {
        const { send } = startBackground({ host: () => Promise.reject(new Error('No such host')) })
        expect(await send({ type: 'open' })).toEqual({
            ok: false,
            error: { kind: 'noHost', message: 'No such host' },
        })
    })
})
