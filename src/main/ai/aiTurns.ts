// One-shot use of a task: a fixed prompt in, a tagged JSON block out. One session
// per job, each turn awaited as its full text, and every way a job can end worded here.
import type { AiTask } from './aiTask'
import type { TrackedAiSession } from './providers'
import type { AiUsage } from './provider'
import { AppError } from '../handlers/shared'
import type { Message, MessageKey } from '../../i18n'

/** Times a block that failed is sent back to the model to fix, in one-shot jobs and conversations alike. */
export const MAX_FIX_ATTEMPTS = 2

/**
 * The reply still couldn't be read after the retries. `detail` is what was wrong with it, in the
 * English the model was told, so it stays English.
 */
export class UnreadableReplyError extends AppError {
    constructor(readonly detail: string) {
        super('errors.ai.aiTurns.unreadable', { detail })
    }
}

const messageError = (message: Message) => new AppError(message.key, message.params)

/** The job was stopped by its caller before the turn finished. */
export class TurnsClosedError extends Error {}

/** Why the job stopped its own session. */
type StopReason = 'closed' | 'timedOut'

type Pending = { resolve: (text: string) => void; reject: (err: Error) => void }

export type AiTurnsOptions = {
    /** The job's tokens so far, after each model call and turn. */
    onUsage?: (usage: AiUsage) => void
    /** Closes the job when it aborts. */
    signal?: AbortSignal
    /** Past this the job fails with `timeoutMessage`; dropped where the task has no fixed timeouts. */
    timeoutMs?: number
    timeoutMessage?: MessageKey
}

export class AiTurns {
    /** Null only until the start returns; still read after the exit, for its tokens. */
    private session: TrackedAiSession | null = null
    private pending: Pending | null = null
    private turnText = ''
    /** Why this side stopped the session, so its exit is worded as that and not as a failure. */
    private stopReason: StopReason | null = null
    /** Why the session is gone, for an ask that comes after. */
    private ended: Error | null = null
    private stops: { signal: AbortSignal; stop: () => void }[] = []

    private constructor(
        private task: AiTask,
        private options: AiTurnsOptions,
    ) {}

    static async open(task: AiTask, options: AiTurnsOptions = {}): Promise<AiTurns> {
        const turns = new AiTurns(task, options)
        // From before the start, so a slow start counts against the limit.
        const timeout =
            options.timeoutMs && task.fixedTimeouts ? AbortSignal.timeout(options.timeoutMs) : null
        turns.session = await task.start({
            onTextDelta: () => {},
            onAssistantText: (text) => (turns.turnText += text),
            onTurnUsage: () => turns.reportUsage(),
            onTurnEnd: (end) => {
                const text = turns.turnText
                turns.turnText = ''
                turns.reportUsage()
                if (end.error === null) return turns.settle(text)
                // A one-shot job has nothing to carry on from after a dropped reply.
                turns.settle(
                    end.noCanary
                        ? new AppError('errors.ai.aiTurns.noCanary')
                        : messageError(end.error),
                )
                if (end.noCanary) turns.close()
            },
            onExit: (error) => turns.exited(error),
        })
        if (timeout) {
            turns.stopOn(timeout, () => turns.stop('timedOut'))
        }
        if (options.signal) turns.stopOn(options.signal, () => turns.close())
        return turns
    }

    /** Sends one user turn and resolves with the reply's text. */
    ask(text: string): Promise<string> {
        if (this.ended) return Promise.reject(this.ended)
        if (this.session?.state !== 'running') return Promise.reject(new TurnsClosedError())
        if (this.pending) return Promise.reject(new Error('a turn is already running'))
        return new Promise((resolve, reject) => {
            this.pending = { resolve, reject }
            this.turnText = ''
            this.session!.send(text)
        })
    }

    /** Tokens over every turn so far. */
    get usage(): AiUsage | null {
        return this.session?.usage() ?? null
    }

    close() {
        this.stop('closed')
    }

    /** The first reason given wins; one given while another stop is under way still words the exit. */
    private stop(reason: StopReason) {
        if (!this.session || this.session.state === 'exited') return
        this.stopReason ??= reason
        this.session.stop()
    }

    private stopOn(signal: AbortSignal, stop: () => void) {
        if (signal.aborted) return stop()
        signal.addEventListener('abort', stop)
        this.stops.push({ signal, stop })
    }

    private reportUsage() {
        const usage = this.usage
        if (usage) this.options.onUsage?.(usage)
    }

    private settle(outcome: string | Error) {
        const pending = this.pending
        this.pending = null
        if (!pending) return
        if (typeof outcome === 'string') pending.resolve(outcome)
        else pending.reject(outcome)
    }

    private exited(error: Message | null) {
        for (const { signal, stop } of this.stops) signal.removeEventListener('abort', stop)
        this.ended =
            this.stopReason === 'timedOut'
                ? new AppError(this.options.timeoutMessage ?? 'errors.ai.aiTurns.timedOut')
                : this.stopReason === 'closed'
                  ? new TurnsClosedError()
                  : error
                    ? messageError(error)
                    : new AppError('errors.ai.aiTurns.stoppedEarly', {
                          provider: this.task.providerLabel,
                      })
        this.settle(this.ended)
    }
}

export type BlockRead<T> = { value: T } | { error: string }

/** The JSON between `<tag>` and `</tag>` in a reply. */
export function readTaggedJson(reply: string, tag: string): BlockRead<unknown> {
    const openTag = `<${tag}>`
    const closeTag = `</${tag}>`
    const start = reply.indexOf(openTag)
    if (start === -1) return { error: `The reply has no ${openTag} block.` }
    const end = reply.indexOf(closeTag, start)
    if (end === -1) return { error: `The block has no closing ${closeTag} tag.` }
    const body = reply
        .slice(start + openTag.length, end)
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
    try {
        return { value: JSON.parse(body) as unknown }
    } catch (err) {
        return { error: `The block is not valid JSON: ${(err as Error).message}` }
    }
}

/**
 * Asks, then parses the reply. An unreadable reply is sent back with the error
 * up to `maxFixes` times before UnreadableReplyError.
 */
export async function askParsed<T>(
    turns: AiTurns,
    text: string,
    tag: string,
    parse: (reply: string) => BlockRead<T>,
    maxFixes = MAX_FIX_ATTEMPTS,
): Promise<T> {
    let reply = await turns.ask(text)
    for (let attempt = 0; ; attempt++) {
        const parsed = parse(reply)
        if ('value' in parsed) return parsed.value
        if (attempt >= maxFixes) throw new UnreadableReplyError(parsed.error)
        reply = await turns.ask(
            `The app could not read your reply: ${parsed.error} ` +
                `Reply with only the corrected <${tag}>...</${tag}> block.`,
        )
    }
}
