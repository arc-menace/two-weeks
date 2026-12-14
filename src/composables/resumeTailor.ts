// "Tailor with AI" (sc-293): a fixed run over a document's chat and claim check. A
// tailoring turn in a fresh conversation, a shortening turn only when the result is
// over the page limit, then the claim check. It drives them through their public
// state, so the edits, render check, undo and errors stay the chat's own.
import { computed, shallowRef } from 'vue'
import type { ClaimCheck } from './claimCheck'
import type { ResumeChat } from './resumeChat'
import { until } from './until'

/** The steps in the order they run, as the panel shows them. */
export const TAILOR_STEPS = ['tailoring', 'length', 'claims'] as const

export type TailorStep = (typeof TAILOR_STEPS)[number]

/** How a run ended: `failed` leaves the chat's or the check's error showing. */
export type TailorOutcome = 'done' | 'stopped' | 'failed'

// The messages go to the model, so they stay English like the prompts (docs/i18n.md).
export const TAILOR_MESSAGE = 'Tailor my resume to this job'

export const shortenMessage = (limit: number) =>
    `Shorten to ${limit} ${limit === 1 ? 'page' : 'pages'}`

export type TailorChat = Pick<ResumeChat, 'send' | 'stop' | 'reset' | 'status' | 'error'>

export type TailorClaimCheck = Pick<ClaimCheck, 'run' | 'stop' | 'clear' | 'error'>

export type ResumeTailorOptions = {
    chat: TailorChat
    claimCheck: TailorClaimCheck
    /**
     * Once the document's text as it reads now has been measured, the page limit it is
     * over; null when it is within it or can't be told. Resolves null on abort.
     */
    overLimit: (signal: AbortSignal) => Promise<number | null>
}

/** A document's render as the tabs track it. */
export type RenderedState = { rendering: boolean; outOfDate: boolean }

/**
 * Resolves true once `state` has a render of the text as it reads now, asking for one when
 * auto-render left it out of date; false on abort, or when the document is gone.
 */
export async function whenRendered(
    state: () => RenderedState | null,
    rerender: () => void,
    signal: AbortSignal,
): Promise<boolean> {
    for (;;) {
        if (!(await until(() => !state()?.rendering, signal))) return false
        const now = state()
        if (!now) return false
        if (!now.outOfDate) return true
        rerender()
        // Nothing to wait for: the render didn't start, so the text can't be measured.
        if (!state()?.rendering) return false
    }
}

export function createResumeTailor({ chat, claimCheck, overLimit }: ResumeTailorOptions) {
    /** The step running; null when no run is. */
    const step = shallowRef<TailorStep | null>(null)
    let running: AbortController | null = null

    /** No run is going any more; `why` is the abort's reason, which a run's waits read. */
    function end(why: 'stop' | 'dispose') {
        running?.abort(why)
        running = null
        step.value = null
    }

    /** Waits out the reply `sent` started; true when it ended with the user's turn and no error. */
    async function reply(sent: Promise<boolean>, signal: AbortSignal) {
        const started = await sent
        // A send waits on the style buffer before its reply starts, so a Stop can land first.
        if (started && signal.reason === 'stop' && chat.status.value === 'replying') {
            void chat.stop()
        }
        if (!started) return false
        if (!(await until(() => chat.status.value !== 'replying', signal))) return false
        return chat.status.value === 'waiting' && !chat.error.value
    }

    /**
     * Runs the steps on the document as it is. Null when it can't start: a run or a
     * reply is already going. The conversation starts over, as "New chat" does.
     */
    async function start(): Promise<TailorOutcome | null> {
        if (running || chat.status.value === 'replying') return null
        const controller = new AbortController()
        const { signal } = controller
        running = controller
        // A failure that isn't the user's stop leaves the chat's error showing.
        const ended = (): TailorOutcome =>
            signal.aborted || (chat.status.value !== 'waiting' && !chat.error.value)
                ? 'stopped'
                : 'failed'
        try {
            step.value = 'tailoring'
            claimCheck.clear()
            await chat.reset()
            if (signal.aborted) return 'stopped'
            if (!(await reply(chat.send(TAILOR_MESSAGE), signal))) return ended()

            step.value = 'length'
            const limit = await overLimit(signal)
            if (signal.aborted) return 'stopped'
            if (limit !== null) {
                const shortened = chat.send(shortenMessage(limit), { shorten: true })
                if (!(await reply(shortened, signal))) return ended()
            }

            step.value = 'claims'
            await claimCheck.run('tailor')
            if (signal.aborted) return 'stopped'
            return claimCheck.error.value ? 'failed' : 'done'
        } finally {
            if (running === controller) end('dispose')
        }
    }

    /** Ends the run at whatever step it is on; the chat stays usable. */
    function stop() {
        const current = step.value
        if (!running) return
        end('stop')
        if (current === 'claims') claimCheck.stop()
        else if (chat.status.value === 'replying') void chat.stop()
    }

    return {
        step,
        running: computed(() => step.value !== null),
        /** The chat is writing the document or its length is being measured, so it must hold still. */
        locked: computed(() => step.value === 'tailoring' || step.value === 'length'),
        start,
        stop,
        /** The document is going: the run ends without stopping a reply, which runs on (sc-427). */
        dispose: () => end('dispose'),
    }
}

export type ResumeTailor = ReturnType<typeof createResumeTailor>

/** Where "Tailor with AI" starts from outside the editor: an application, and its resume if it has one. */
export type TailorTarget = { trackerId: string; path: string | null }

export type TailorStartPorts = {
    /** Copies the master resume into the application's folder and links it; the new document's path. */
    create: (trackerId: string) => Promise<string>
    /** Opens the document's tab and chat and starts the run. */
    open: (path: string) => Promise<unknown>
}

/** Step 1: an application with no resume gets one from the master, then the run starts on it. */
export async function startTailoring(target: TailorTarget, { create, open }: TailorStartPorts) {
    const path = target.path ?? (await create(target.trackerId))
    await open(path)
    return path
}
