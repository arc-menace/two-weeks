// What every AI provider implements. Features only ever see these types; flags,
// install paths, scratch directories and error wording stay in the provider's
// own file under providers/. See docs/ai.md for how to add one.
import type { AiCapabilities, AiEffort, AiModelInfo, AiUsage } from '../../shared/ai'
import type { Message } from '../../i18n'
import type { AppError } from '../handlers/shared'
import type { SpanSink } from './aiTrace'

export type { AiUsage }

/** How the user retries a failed turn, which ends its message: each task names one (aiTask.ts). */
export type AiRetry = 'sendAgain' | 'startOver' | 'tryAgain' | 'checkAgain'

/** Text that is the CLI's own, not the app's, shown as it is. */
export const cliText = (text: string): Message => ({
    key: 'errors.ai.provider.text',
    params: { text },
})

/** An AppError as a Message for a result or event field. */
export const appErrorMessage = (err: AppError): Message => err.toMessage()

/**
 * What a session may use besides talking (sc-232). One kind at most, so a session that reads
 * the user's files never also reaches the network, where a fetched url could carry them off.
 * 'web' is web search, and fetch where the CLI has one; `folder` is read-only file tools that can't leave that folder.
 */
export type AiTools = 'none' | 'web' | { folder: string }

export type AiSessionOptions = {
    /** One of the provider's models; callers check it first. */
    model: string
    /** Ignored when the provider or model has no effort setting. */
    effort: AiEffort
    systemPrompt: string
    /** Names the feature in the token log ("listing-parse"); providers ignore it. */
    feature: string
    /** Only what the provider's capabilities allow: `webTools`, `folderTools`. */
    tools?: AiTools
    /**
     * The app started this on its own (research, a background job) rather than the user
     * opening it; these are capped (MAX_APP_SESSIONS), the user's never are (sc-290).
     */
    appInitiated?: boolean
}

export type AiTurnEnd = {
    isError: boolean
    /** The provider's raw error text; turn it into UI text with `describeError`. */
    message: string | null
    usage: AiUsage | null
    /** Set by startAiSession, never a provider: the reply didn't open with the canary and its
     *  text was dropped (sc-231). */
    noCanary?: boolean
    /** Set by startAiSession, never a provider: the provider went quiet past AI_STALL_TIMEOUT_MS, so the
     *  turn was ended for it. The session lives on and drops the turn's late output (sc-230). */
    stalled?: boolean
}

export type AiSessionHandlers = {
    /** A streamed piece of assistant text. */
    onTextDelta: (text: string) => void
    /** The full text of a finished assistant message. */
    onAssistantText: (text: string) => void
    onTurnEnd: (end: AiTurnEnd) => void
    /** The turn in progress's tokens so far, from providers that report them mid-turn. The turn's
     *  end carries the final count. */
    onTurnUsage?: (usage: AiUsage) => void
    /** Called by startAiSession, never a provider: each turn's text once, as the canary gate
     *  settles it, marked passed on (shown) or cut (hidden), for the dev trace. */
    onTraceSpan?: SpanSink
    /** Called by a provider for startAiSession's watchdog, which takes it over: any output at all,
     *  thinking and tool events included, so a long think isn't taken for a stall. */
    onActivity?: () => void
    /**
     * Once, after which the session is gone. Null when the stop was asked for. `worded` is
     * the app's own wording of `error`, when the app wrote it (a CLI that wouldn't start or quit).
     */
    onExit: (error: string | null, worded?: Message) => void
}

/** Where a session's process is: `stopping` once a stop is asked for, `exited` once onExit has run. */
export type AiSessionState = 'running' | 'stopping' | 'exited'

/** One conversation: user turns in, one AiTurnEnd per turn out. */
export interface AiSession {
    /** Throws once the session has ended. */
    send(text: string): void
    /** Ends the session; onExit follows with null. Safe to call twice. */
    stop(): void
    /** Settles once the session has exited and the provider has cleaned up after it. */
    readonly closed: Promise<void>
}

export type AiDetection = { installed: boolean; version: string | null }

/** A sign-in the provider's CLI runs in the background (sc-391). */
export interface AiSignIn {
    /** The page to finish in, once the CLI prints it; null if it never does. */
    url: Promise<string | null>
    /**
     * Resolves once signed in; rejects with the CLI's reason, or after `cancel`. A reason the
     * app words itself is an AppError holding the whole "Couldn't sign in" message.
     */
    done: Promise<void>
    /** Whether the page may show a code to paste; false where its redirect always reaches the CLI (sc-741). */
    readonly takesCode: boolean
    /** Whether the CLI opens the page itself; if not, the card does (sc-741). */
    readonly opensPage: boolean
    /** A code the sign-in page showed, for when its redirect couldn't reach the CLI. */
    sendCode(code: string): void
    cancel(): void
}

export interface AiProvider {
    readonly id: string
    readonly label: string
    /** Where to get it, linked when it isn't installed. */
    readonly installUrl: string
    readonly capabilities: AiCapabilities
    readonly defaultModel: string
    readonly smallModel: string
    readonly writingModel: string
    /** Runs at the speed of the user's own hardware, so one-shot tasks drop their fixed limits (sc-121). */
    readonly userPaced?: true
    /** Silence before a turn ends as stalled, where the provider sets its own; else AI_STALL_TIMEOUT_MS. */
    stallTimeoutMs?(): Promise<number>
    detect(): Promise<AiDetection>
    /** Whether it is signed in; null when it can't tell. Absent on providers that can't say. */
    signedIn?(): Promise<boolean | null>
    /** Absent on providers that can only be signed in from a terminal. */
    signIn?(): Promise<AiSignIn>
    /** Rejects with an AppError the user can act on when the models can't be listed. */
    models(): Promise<AiModelInfo[]>
    /** Throws an AppError the user can act on when the provider is not installed. */
    startSession(options: AiSessionOptions, handlers: AiSessionHandlers): Promise<AiSession>
    /**
     * A failed turn's or exit's message as UI text. `retry` ends a sign-in hint; `worded` is
     * the app's own wording of `message`, shown unless signing in would fix it.
     */
    describeError(message: string | null, retry: AiRetry, worded?: Message): Message
    /** The raw error means signing in again would fix it. Only on providers with `signIn`. */
    isSignInError?(message: string): boolean
}
