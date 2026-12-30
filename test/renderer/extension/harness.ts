// Runs the browser extension's own files as the browser does, plain scripts against a `browser`
// global, with only that global faked. See docs/extension.md.
import { flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import backgroundScript from '../../../extension/web/background.js?raw'
import popupHtml from '../../../extension/web/popup.html?raw'
import popupScript from '../../../extension/web/popup.js?raw'

export type Message = { type: string; [key: string]: unknown }
export type Reply = { ok: boolean; [key: string]: unknown }
type Send = (message: Message) => Promise<unknown>
type Listener = (
    message: Message,
    sender: unknown,
    sendResponse: (reply: unknown) => void,
) => boolean
type Host = (message: Message) => Promise<Reply>
type Tab = { id: number; url: string; title: string }

export const JOB_URL = 'https://acme.example/jobs/1'

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')

/** Runs a script with `scope`'s names as its globals. */
function runScript(script: string, scope: Record<string, unknown>): unknown {
    // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the file is a plain script, not a module
    const run = new Function(...Object.keys(scope), script) as (...args: unknown[]) => unknown
    return run(...Object.values(scope))
}

/** The background script on one open tab; `host` answers what it sends the app. */
export function startBackground({
    host,
    page = '<h1>Engineer</h1>',
    tab = { id: 1, url: JOB_URL, title: 'Engineer at Acme' },
    injectable = true,
}: {
    host: Host
    page?: string
    tab?: Tab
    /** False for a page the browser keeps extensions out of. */
    injectable?: boolean
}) {
    const doc = parse(page)
    const sent = vi.fn(host)
    let listener: Listener | undefined
    runScript(backgroundScript, {
        browser: {
            tabs: { query: () => Promise.resolve([tab]) },
            scripting: {
                executeScript: ({ func }: { func: () => unknown }) => {
                    if (!injectable) return Promise.reject(new Error('Cannot access this page'))
                    // From its source, as the browser sends it: it can't use anything of the background's
                    const result = runScript(`return (${func.toString()})()`, {
                        document: doc,
                        location: { href: tab.url },
                    })
                    return Promise.resolve([{ result }])
                },
            },
            runtime: {
                sendNativeMessage: (_host: string, message: Message) => sent(message),
                onMessage: { addListener: (added: Listener) => (listener = added) },
            },
        },
    })
    /** As Chrome does: a reply counts only through sendResponse, from a listener that returned true. */
    const send: Send = (message) =>
        new Promise((resolve) => {
            if (listener!(message, {}, resolve) !== true) resolve(undefined)
        })
    /** What reached the app, of one type. */
    const received = (type: string) =>
        sent.mock.calls.map(([message]) => message).filter((message) => message.type === type)
    return { send, received, doc }
}

/** Opens the popup and waits for its first check. */
export async function openPopup(send: Send, userAgent = 'Version/27.2 Safari/605.1.15') {
    const doc = parse(popupHtml)
    let closes = 0
    runScript(popupScript, {
        document: doc,
        navigator: { userAgent },
        browser: { runtime: { sendMessage: send } },
        window: { close: () => closes++ },
    })
    await flushPromises()
    const buttons = () => [...doc.querySelectorAll('button')]
    const shown = () => buttons().filter((button) => !button.closest('[hidden]'))
    return {
        closes: () => closes,
        status: () => doc.getElementById('status')!.textContent,
        buttons: () => shown().map((button) => button.textContent),
        primary: () =>
            shown()
                .filter((button) => button.classList.contains('primary'))
                .map((button) => button.textContent),
        disabled: () => shown().map((button) => button.disabled),
        async click(label: string) {
            const button = shown().find((b) => b.textContent === label)
            if (!button) throw new Error(`no "${label}" button`)
            button.click()
            await flushPromises()
        },
    }
}
