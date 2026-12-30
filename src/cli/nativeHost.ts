// `two-weeks native-host`: what the browser extension talks to. The browser starts it and
// speaks native messaging on stdio; each message becomes CLI work over the app's socket.
// See docs/extension.md.
import type { Readable, Writable } from 'node:stream'
import type { AppFlavor } from '../rpc/paths'
import { FIREFOX_EXTENSION_ID } from '../shared/browserExtension'
import { findByListingUrl } from '../shared/externalLink'
import { activeJobSearchIdOf } from '../shared/jobSearch'
import { addApp } from './commands/apps'
import { errorBody, failureOf, type Connected } from './connection'
import { loadBasics } from './lookup'

/** Whether a browser started this process. A host manifest names a program but no arguments, so the shipped CLI
 *  gets the browser's own: Chrome and Edge give the extension's origin first, Firefox the manifest, then its id. */
export const startedByBrowser = ([first, second]: string[]) =>
    first?.startsWith('chrome-extension://') === true || second === FIREFOX_EXTENSION_ID

export type NativeHostDeps = {
    flavor: AppFlavor
    connect: {
        (flavor: AppFlavor, start: true): Promise<Connected>
        (flavor: AppFlavor, start: false): Promise<Connected | null>
    }
}

type Saved = { id: string; title: string; company: string | null }

export type HostReply =
    | { ok: true; type: 'check'; running: boolean; saved: Saved | null }
    | ({ ok: true; type: 'save'; search: string; duplicate: boolean } & Saved)
    | { ok: true; type: 'open' }
    | { ok: false; error: { kind: string; message: string } }

const usage = (message: string): HostReply => ({ ok: false, error: { kind: 'usage', message } })

/** Answers one message from the extension. Never throws: a failure is a reply. */
export function createNativeHostHandler(deps: NativeHostDeps) {
    /** Never starts the app: opening the popup isn't a reason to. */
    async function check(url: string): Promise<HostReply> {
        const live = await deps.connect(deps.flavor, false)
        if (!live) return { ok: true, type: 'check', running: false, saved: null }
        try {
            const trackers = await live.connection.call('applicationTracker:getAll')
            const { device, searches } = await loadBasics(live.connection)
            const match = findByListingUrl(trackers, url, activeJobSearchIdOf(device, searches))
            const saved = match && {
                id: match.id,
                title: match.jobListing.jobTitle,
                company: match.jobListing.company?.name ?? null,
            }
            return { ok: true, type: 'check', running: true, saved: saved ?? null }
        } finally {
            live.connection.close()
        }
    }

    async function save(url: string, page: string, applied: boolean): Promise<HostReply> {
        const { connection } = await deps.connect(deps.flavor, true)
        try {
            const output = await addApp(connection, { url, page, applied })
            const added = output.data as Saved & { jobSearchId: string; duplicateOf: string | null }
            const searches = await connection.call('jobSearch:getAll')
            return {
                ok: true,
                type: 'save',
                id: added.id,
                title: added.title,
                company: added.company,
                search: searches.find((s) => s.id === added.jobSearchId)?.name ?? '',
                // The popup's check can't warn when the app was closed, so the save says it.
                duplicate: added.duplicateOf !== null,
            }
        } finally {
            connection.close()
        }
    }

    async function open(): Promise<HostReply> {
        const { connection } = await deps.connect(deps.flavor, true)
        try {
            await connection.showWindow()
            return { ok: true, type: 'open' }
        } finally {
            connection.close()
        }
    }

    return async (message: unknown): Promise<HostReply> => {
        const m = (message ?? {}) as Record<string, unknown>
        try {
            if (m.type === 'open') return await open()
            if (m.type !== 'check' && m.type !== 'save')
                return usage(`unknown message type: ${String(m.type)}`)
            if (typeof m.url !== 'string') return usage('url must be text')
            if (m.type === 'check') return await check(m.url)
            if (typeof m.html !== 'string') return usage('html must be text')
            return await save(m.url, m.html, m.applied === true)
        } catch (err) {
            const { kind, message: text } = errorBody(failureOf(err))
            return { ok: false, error: { kind, message: text } }
        }
    }
}

/** A message past this is refused: a page is cut to 2MB by the app anyway. */
export const MAX_MESSAGE_BYTES = 16 * 1024 * 1024

/** Native messaging's frame: a 32-bit length in native byte order, then that much UTF-8 JSON. */
export function frame(message: unknown): Buffer {
    const body = Buffer.from(JSON.stringify(message))
    const head = Buffer.alloc(4)
    head.writeUInt32LE(body.length)
    return Buffer.concat([head, body])
}

/** Serves framed messages one at a time until `input` ends. */
export async function serveNativeHost(
    deps: NativeHostDeps,
    input: Readable,
    output: Writable,
): Promise<void> {
    const handle = createNativeHostHandler(deps)
    let buffered = Buffer.alloc(0)
    for await (const chunk of input) {
        buffered = Buffer.concat([buffered, chunk as Buffer])
        while (buffered.length >= 4) {
            const length = buffered.readUInt32LE(0)
            // The stream can't be read past a frame that isn't taken, so this ends it.
            if (length > MAX_MESSAGE_BYTES) {
                output.write(frame(usage('message too large')))
                return
            }
            if (buffered.length < 4 + length) break
            const body = buffered.subarray(4, 4 + length).toString('utf8')
            buffered = buffered.subarray(4 + length)
            let message: unknown
            try {
                message = JSON.parse(body)
            } catch {
                output.write(frame(usage('message is not JSON')))
                continue
            }
            output.write(frame(await handle(message)))
        }
    }
}
