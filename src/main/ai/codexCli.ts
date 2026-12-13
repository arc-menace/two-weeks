// Runs the Codex CLI as `codex app-server`: JSON-RPC over stdio, one line per message, with
// one thread per process for many turns. A session is `initialize`, `account/read`,
// `thread/start`, then one `turn/start` per user message; the app answers none of the
// server's requests, so a tool needing approval is refused.
import os from 'node:os'
import { CliProcess } from './cliProcess'
import { findCli, type CliCommand } from './cliCommand'
import { GetAppVersion } from '../about'
import { AppError } from '../handlers/shared'
import type { AiSignIn } from './provider'
import { t, type Message } from '../../i18n'

export type CodexCommand = CliCommand

export const findCodex = (): Promise<CodexCommand | null> => findCli('codex')

/** Codex's name for a failure kind, in front of the error text so `describeError` can read it. */
export type CodexErrorKind =
    | 'unauthorized'
    | 'usageLimitExceeded'
    | 'serverOverloaded'
    | 'contextWindowExceeded'
    | (string & {})

/** `[kind] text`, how a failure with a known kind is passed on as a turn's or exit's message. */
export const taggedError = (kind: CodexErrorKind, text: string) => `[${kind}] ${text}`

export const NOT_SIGNED_IN = taggedError('unauthorized', 'Codex is not signed in.')

// app-server's error code for an overloaded server; the user retries, not the app.
const OVERLOADED = -32001
const METHOD_NOT_FOUND = -32601
const STOPPED = 'The Codex CLI was stopped.'

const CLIENT = { name: 'two_weeks', title: 'two weeks' }

class RpcError extends Error {
    constructor(
        readonly code: number,
        message: string,
    ) {
        super(message)
    }
}

type Pending = { resolve: (result: unknown) => void; reject: (err: Error) => void }

type RpcOptions = {
    command: CodexCommand
    args: string[]
    cwd: string
    onNotification: (method: string, params: Record<string, unknown>) => void
    onActivity?: () => void
    onExit: (error: string | null, worded?: Message) => void
}

/** Requests matched to their responses by id, over one `codex app-server` process. */
class CodexRpc {
    private process: CliProcess
    private nextId = 1
    private pending = new Map<number, Pending>()

    constructor(private options: RpcOptions) {
        this.process = new CliProcess({
            command: options.command.command,
            args: [...options.command.prefixArgs, 'app-server', ...options.args],
            spawn: { cwd: options.cwd, env: options.command.env },
            cli: 'Codex',
            logPrefix: 'codex-cli',
            cantStart: 'errors.ai.codexCli.cantStart',
            onEvent: (event) => this.read(event),
            onActivity: options.onActivity,
            onExit: (error, worded) => {
                const reason = new Error(error ?? STOPPED)
                for (const { reject } of this.pending.values()) reject(reason)
                this.pending.clear()
                options.onExit(error, worded)
            },
        })
    }

    request<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
        const id = this.nextId++
        return new Promise<T>((resolve, reject) => {
            this.pending.set(id, { resolve: resolve as (r: unknown) => void, reject })
            try {
                this.process.writeLine(JSON.stringify({ id, method, params }))
            } catch (err) {
                this.pending.delete(id)
                reject(err instanceof Error ? err : new Error(String(err)))
            }
        })
    }

    notify(method: string) {
        this.process.writeLine(JSON.stringify({ method }))
    }

    stop() {
        this.process.stop()
    }

    private read(event: Record<string, unknown>) {
        const { id, method } = event
        if (typeof method === 'string' && id !== undefined) {
            // An approval or other server request: with approvals off none should come, and any that does is refused.
            this.process.writeLine(
                JSON.stringify({ id, error: { code: METHOD_NOT_FOUND, message: 'Not supported' } }),
            )
        } else if (typeof method === 'string') {
            this.options.onNotification(method, asRecord(event.params))
        } else if (typeof id === 'number') {
            const waiting = this.pending.get(id)
            if (!waiting) return
            this.pending.delete(id)
            const error = asRecord(event.error)
            if (event.error !== undefined) {
                const code = typeof error.code === 'number' ? error.code : 0
                waiting.reject(
                    new RpcError(code, stringOr(error.message, 'Codex refused the request.')),
                )
            } else waiting.resolve(event.result)
        }
    }
}

const asRecord = (value: unknown): Record<string, unknown> =>
    typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

const stringOr = (value: unknown, fallback: string) =>
    typeof value === 'string' && value ? value : fallback

async function initialize(rpc: CodexRpc) {
    // Unset outside the app (tests, the CLI), where it throws.
    const version = await Promise.resolve()
        .then(GetAppVersion)
        .catch(() => '0.0.0')
    await rpc.request('initialize', { clientInfo: { ...CLIENT, version } })
    rpc.notify('initialized')
}

type Request = CodexRpc['request']

/** Whether Codex holds a login. ChatGPT sign-in and an API key both count. */
async function signedIn(request: Request): Promise<boolean> {
    const result = asRecord(await request('account/read', { refreshToken: false }))
    return !(result.account == null && result.requiresOpenaiAuth !== false)
}

const QUERY_TIMEOUT_MS = 15_000

/**
 * Runs `ask` against a short-lived app-server and stops it after: for the model list
 * and the sign-in check, which have no session to ride on.
 */
export async function codexQuery<T>(
    command: CodexCommand,
    ask: (request: Request) => Promise<T>,
): Promise<T> {
    let failed: (err: Error) => void = () => {}
    const exited = new Promise<never>((_, reject) => (failed = reject))
    const rpc = new CodexRpc({
        command,
        args: [],
        cwd: os.tmpdir(),
        onNotification: () => {},
        onExit: (error) => failed(new Error(error ?? STOPPED)),
    })
    let timer: NodeJS.Timeout | undefined
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(
            () => reject(new Error('The Codex CLI took too long to answer.')),
            QUERY_TIMEOUT_MS,
        )
    })
    try {
        return await Promise.race([
            initialize(rpc).then(() => ask(rpc.request.bind(rpc))),
            exited,
            timeout,
        ])
    } finally {
        clearTimeout(timer)
        exited.catch(() => {})
        rpc.stop()
    }
}

export const codexSignedIn = (command: CodexCommand) => codexQuery(command, signedIn)

// The page comes with the first answer; past this the UI stops waiting for it.
const SIGN_IN_URL_TIMEOUT_MS = 15_000
// Long enough to finish in the browser, short enough that a forgotten login doesn't linger.
const SIGN_IN_TIMEOUT_MS = 15 * 60_000
// How long a cancel waits for app-server to drop the login before stopping it anyway.
const CANCEL_GRACE_MS = 2_000

/**
 * ChatGPT sign-in through `account/login/start` (sc-741). The browser's redirect lands on a
 * localhost server app-server runs for the login, so there is no code to paste, and the process
 * lives until `account/login/completed` says how it went.
 */
export function startCodexSignIn(command: CodexCommand): AiSignIn {
    let loginId: string | null = null
    let settled = false
    let cancelled = false
    let resolveUrl!: (url: string | null) => void
    const url = new Promise<string | null>((resolve) => (resolveUrl = resolve))
    let finish: (error: Error | null) => void = () => {}
    let started = false
    const early: Record<string, unknown>[] = []

    const completed = (params: Record<string, unknown>) => {
        // Another client's login, not this one's end.
        if (typeof params.loginId === 'string' && params.loginId !== loginId) return
        if (params.success === true) finish(null)
        else if (typeof params.error === 'string' && params.error) finish(new Error(params.error))
        else finish(new AppError('errors.ai.signIn.notFinished', { provider: 'Codex' }))
    }

    const rpc = new CodexRpc({
        command,
        args: [],
        cwd: os.tmpdir(),
        onNotification: (method, params) => {
            if (method !== 'account/login/completed' || cancelled) return
            // Can come in the same read as the start's answer, before its id is known.
            if (!started) early.push(params)
            else completed(params)
        },
        onExit: (error, worded) => {
            // Null only follows a stop the app asked for, which a cancel or a settled login made.
            if (cancelled || error === null) finish(new AppError('errors.ai.signIn.cancelled'))
            else if (worded)
                finish(
                    new AppError('errors.ai.signIn.failed', {
                        reason: t(worded.key, worded.params),
                    }),
                )
            else finish(new Error(error))
        },
    })

    const urlTimer = setTimeout(() => resolveUrl(null), SIGN_IN_URL_TIMEOUT_MS)
    const loginTimer = setTimeout(
        () => finish(new AppError('errors.ai.signIn.timedOut')),
        SIGN_IN_TIMEOUT_MS,
    )
    const done = new Promise<void>((resolve, reject) => {
        finish = (error) => {
            if (settled) return
            settled = true
            clearTimeout(urlTimer)
            clearTimeout(loginTimer)
            resolveUrl(null)
            rpc.stop()
            if (error === null) resolve()
            else reject(error)
        }
    })
    // Callers that only cancel never await it.
    done.catch(() => {})

    void (async () => {
        await initialize(rpc)
        const result = asRecord(await rpc.request('account/login/start', { type: 'chatgpt' }))
        if (typeof result.loginId === 'string') loginId = result.loginId
        if (typeof result.authUrl !== 'string' || !result.authUrl) {
            throw new AppError('errors.ai.signIn.noPage', { provider: 'Codex' })
        }
        resolveUrl(result.authUrl)
        started = true
        for (const params of early.splice(0)) completed(params)
    })().catch((err: unknown) => {
        if (!cancelled) finish(err instanceof Error ? err : new Error(String(err)))
    })

    return {
        url,
        done,
        takesCode: false,
        opensPage: false,
        sendCode() {},
        cancel() {
            if (settled || cancelled) return
            cancelled = true
            const stop = () => finish(new AppError('errors.ai.signIn.cancelled'))
            if (loginId === null) return stop()
            // Asked first, so app-server closes its localhost callback rather than being killed mid-login.
            const grace = setTimeout(stop, CANCEL_GRACE_MS)
            void rpc
                .request('account/login/cancel', { loginId })
                .catch(() => {})
                .finally(() => {
                    clearTimeout(grace)
                    stop()
                })
        },
    }
}

export type CodexSessionOptions = {
    model: string
    /** One of the model's `supportedReasoningEfforts`, or null for a model without any. */
    effort: string | null
    /** The system prompt, which replaces Codex's own instructions. */
    instructionsFile: string
    /** An empty directory, so no AGENTS.md or project config is read. */
    cwd: string
    /** Live web search, the one tool left on (AiTools 'web'). */
    webSearch?: boolean
}

export type CodexUsage = { inputTokens: number; outputTokens: number }

export type CodexTurnEnd = {
    isError: boolean
    message: string | null
    usage: CodexUsage | null
}

export type CodexSessionHandlers = {
    onTextDelta: (text: string) => void
    onAssistantText: (text: string) => void
    onTurnEnd: (end: CodexTurnEnd) => void
    /** The turn in progress's tokens so far. */
    onTurnUsage?: (usage: CodexUsage) => void
    /** Any stdout, including the reasoning and other events dropped here. */
    onActivity?: () => void
    /** Null when the exit was asked for; `worded` is the app's own wording of `error`. */
    onExit: (error: string | null, worded?: Message) => void
}

/** A TOML string, for a `-c` value: JSON's escapes are valid in TOML's basic strings. */
const toml = (value: string) => JSON.stringify(value)

/**
 * A conversation, not an agent. Codex has no "no tools" switch, so each tool and each piece
 * of the user's setup is turned off on its own, and the sandbox is read-only with no one to
 * approve anything, for whatever is left (docs/ai.md).
 */
export function codexArgs(
    options: Pick<CodexSessionOptions, 'instructionsFile' | 'webSearch'>,
): string[] {
    const config = [
        `model_instructions_file=${toml(options.instructionsFile)}`,
        'features.shell_tool=false',
        'features.apps=false',
        // Image viewing reads any file; goals are tools too. Checked on 0.166 by asking a session to
        // list its tools: apply_patch, a clock and MCP resource reads (no servers) are all that stay.
        // Turning off more of `codex features list` swapped in exec and agent tools, so leave the rest.
        'features.view_image=false',
        'features.goals=false',
        options.webSearch ? 'web_search="live"' : 'web_search="disabled"',
        'skills.bundled.enabled=false',
        'history.persistence="none"',
        'project_doc_max_bytes=0',
        'mcp_servers={}',
    ]
    return config.flatMap((entry) => ['-c', entry])
}

type Totals = CodexUsage

export class CodexSession {
    private rpc: CodexRpc
    private threadId: string | null = null
    private queued: string[] = []
    private turnActive = false
    private exited = false
    // So a stop during the handshake ends as a stop, not as whatever the handshake found.
    private stopping = false
    /** Set when the session ends itself (not signed in, a failed start), reported in place of the stop. */
    private failure: string | null = null
    /** The thread's totals at the end of the last turn, so a turn's own count is the difference. */
    private baseline: Totals = { inputTokens: 0, outputTokens: 0 }
    private latest: Totals | null = null

    constructor(
        command: CodexCommand,
        private options: CodexSessionOptions,
        private handlers: CodexSessionHandlers,
    ) {
        this.rpc = new CodexRpc({
            command,
            args: codexArgs(options),
            cwd: options.cwd,
            onNotification: (method, params) => this.read(method, params),
            onActivity: handlers.onActivity,
            onExit: (error, worded) => {
                this.exited = true
                if (this.failure !== null) handlers.onExit(this.failure)
                else handlers.onExit(error, worded)
            },
        })
        void this.start()
    }

    send(text: string) {
        if (this.exited) throw new Error('session has ended')
        this.queued.push(text)
        this.startNextTurn()
    }

    stop() {
        this.stopping = true
        this.rpc.stop()
    }

    private async start() {
        try {
            await initialize(this.rpc)
            if (!(await signedIn(this.rpc.request.bind(this.rpc)))) return this.fail(NOT_SIGNED_IN)
            const result = asRecord(
                await this.rpc.request('thread/start', {
                    model: this.options.model,
                    cwd: this.options.cwd,
                    approvalPolicy: 'never',
                    sandbox: 'read-only',
                }),
            )
            const id = asRecord(result.thread).id
            if (typeof id !== 'string') return this.fail('Codex started no conversation.')
            this.threadId = id
            this.startNextTurn()
        } catch (err) {
            // An exit already said why.
            if (!this.exited) this.fail(errorText(err))
        }
    }

    private fail(message: string) {
        if (this.exited || this.stopping) return
        this.failure = message
        this.rpc.stop()
    }

    private startNextTurn() {
        if (this.threadId === null || this.turnActive || this.exited) return
        const text = this.queued.shift()
        if (text === undefined) return
        this.turnActive = true
        this.rpc
            .request('turn/start', {
                threadId: this.threadId,
                input: [{ type: 'text', text }],
                ...(this.options.effort ? { effort: this.options.effort } : {}),
            })
            .catch((err: unknown) => {
                if (this.exited) return
                this.endTurn({ isError: true, message: errorText(err), usage: null })
            })
    }

    private endTurn(end: CodexTurnEnd) {
        this.turnActive = false
        this.handlers.onTurnEnd(end)
        this.startNextTurn()
    }

    private read(method: string, params: Record<string, unknown>) {
        if (method === 'item/agentMessage/delta') {
            if (typeof params.delta === 'string' && params.delta)
                this.handlers.onTextDelta(params.delta)
        } else if (method === 'item/completed') {
            const item = asRecord(params.item)
            if (item.type === 'agentMessage' && typeof item.text === 'string' && item.text) {
                this.handlers.onAssistantText(item.text)
            }
        } else if (method === 'thread/tokenUsage/updated') {
            const total = totalsOf(asRecord(params.tokenUsage).total)
            if (!total) return
            this.latest = total
            this.handlers.onTurnUsage?.(this.turnUsage())
        } else if (method === 'turn/completed') {
            if (!this.turnActive) return
            const usage = this.latest ? this.turnUsage() : null
            if (this.latest) this.baseline = this.latest
            this.latest = null
            const turn = asRecord(params.turn)
            const isError = turn.status !== 'completed'
            this.endTurn({ isError, message: isError ? turnError(turn.error) : null, usage })
        }
    }

    private turnUsage(): CodexUsage {
        return {
            inputTokens: Math.max(0, this.latest!.inputTokens - this.baseline.inputTokens),
            outputTokens: Math.max(0, this.latest!.outputTokens - this.baseline.outputTokens),
        }
    }
}

function totalsOf(raw: unknown): Totals | null {
    const { inputTokens, outputTokens } = asRecord(raw)
    if (typeof inputTokens !== 'number' || typeof outputTokens !== 'number') return null
    return { inputTokens, outputTokens }
}

/** A unit variant comes as its name, one with data as an object keyed by it. */
function errorKind(info: unknown): string | null {
    if (typeof info === 'string') return info
    const keys = Object.keys(asRecord(info))
    return keys.length === 1 ? keys[0]! : null
}

function turnError(raw: unknown): string | null {
    const error = asRecord(raw)
    const text = typeof error.message === 'string' && error.message ? error.message : null
    const kind = errorKind(error.codexErrorInfo)
    return kind ? taggedError(kind, text ?? kind) : text
}

function errorText(err: unknown): string {
    if (err instanceof RpcError && err.code === OVERLOADED) {
        return taggedError('serverOverloaded', err.message)
    }
    return err instanceof Error ? err.message : String(err)
}
