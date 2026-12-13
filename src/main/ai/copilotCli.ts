// Runs the GitHub Copilot CLI as a long-lived `copilot --acp` child process: Agent Client
// Protocol, JSON-RPC over stdio. One process and one ACP session per conversation; each
// user turn is a `session/prompt` request whose response ends the turn.
import os from 'node:os'
import path from 'node:path'
import { CliProcess } from './cliProcess'
import { findCli, type CliCommand } from './cliCommand'
import type { Message } from '../../i18n'

export type CopilotCommand = CliCommand

/** The `copilot` to spawn, or null; WinGet links its install into its own folder. */
export const findCopilot = (): Promise<CopilotCommand | null> =>
    findCli('copilot', {
        windows: [
            path.join(
                process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'),
                'Microsoft',
                'WinGet',
                'Links',
            ),
        ],
    })

export type CopilotSessionOptions = {
    model: string
    /** A custom agent in `home`'s agents folder holding the system prompt and an empty tool list. */
    agent: string
    /** COPILOT_HOME: a folder of the session's own, so its history and the user's config stay apart. */
    home: string
    /** An empty directory. */
    cwd: string
    /** web_fetch is the one tool left, and its permission asks are allowed (AiTools 'web'). */
    webFetch?: boolean
}

export type CopilotTurnEnd = {
    isError: boolean
    message: string | null
    usage: { inputTokens: number; outputTokens: number } | null
}

export type CopilotSessionHandlers = {
    onTextDelta: (text: string) => void
    onAssistantText: (text: string) => void
    onTurnEnd: (end: CopilotTurnEnd) => void
    /** Any stdout, including the updates dropped here. */
    onActivity?: () => void
    /** Null when the exit was asked for; `worded` is the app's own wording of `error`. */
    onExit: (error: string | null, worded?: Message) => void
}

type RpcMessage = {
    id?: unknown
    method?: unknown
    params?: { update?: Record<string, unknown>; options?: unknown; toolCall?: { kind?: unknown } }
    result?: Record<string, unknown>
    error?: { code?: unknown; message?: unknown }
}

/**
 * Removes every tool, Copilot's own `skill` and `sql` included, which an agent's `tools: []`
 * alone leaves (tried with 1.0.121, docs/ai.md).
 */
const NO_TOOLS = '--available-tools='
const WEB_FETCH_ONLY = '--available-tools=web_fetch'

export class CopilotSession {
    private process: CliProcess
    private nextId = 1
    private initId: number
    private newSessionId: number | null = null
    private sessionId: string | null = null
    /** Turns waiting for the ACP session, or for the turn before them to end. */
    private queue: string[] = []
    private promptId: number | null = null
    /** This turn's text by message id, in the order the messages began. */
    private messages = new Map<string, string>()
    /** Text sent with no message id: the CLI's own notices ("Info: Disabled tools: ..."), not the model's. */
    private notices: string[] = []
    /** Why the app stopped the process itself, reported as its exit error. */
    private failure: string | null = null
    private ended = false
    /** Set once a stop is asked for, so a late reply doesn't start the next request. */
    private stopped = false
    private cwd: string
    private webFetch: boolean

    constructor(
        command: CopilotCommand,
        options: CopilotSessionOptions,
        private handlers: CopilotSessionHandlers,
    ) {
        const args = [
            ...command.prefixArgs,
            '--acp',
            '--model',
            options.model,
            '--agent',
            options.agent,
            options.webFetch ? WEB_FETCH_ONLY : NO_TOOLS,
            // None of the user's AGENTS.md files, built-in MCP servers or question forms.
            '--no-custom-instructions',
            '--disable-builtin-mcps',
            '--no-ask-user',
        ]
        const env: NodeJS.ProcessEnv = { ...command.env, COPILOT_HOME: options.home }
        // Would auto-approve tools and trust the cwd's hooks; the app answers each ask itself.
        delete env.COPILOT_ALLOW_ALL
        this.process = new CliProcess({
            command: command.command,
            args,
            spawn: { cwd: options.cwd, env },
            cli: 'Copilot',
            logPrefix: 'copilot-cli',
            cantStart: 'errors.ai.copilotCli.cantStart',
            onEvent: (event) => this.readEvent(event),
            onActivity: handlers.onActivity,
            onExit: (error, worded) => {
                this.ended = true
                if (error === null && this.failure) handlers.onExit(this.failure)
                else handlers.onExit(error, worded)
            },
        })
        this.cwd = options.cwd
        this.webFetch = !!options.webFetch
        this.initId = this.request('initialize', {
            protocolVersion: 1,
            clientInfo: { name: 'two-weeks', version: '1' },
            // Says it is automation, not a person at an editor.
            clientCapabilities: { _meta: { 'github.com/copilot': { interactive: false } } },
        })
    }

    /** Throws once the session has ended. */
    send(text: string) {
        if (this.ended) throw new Error('session has ended')
        this.queue.push(text)
        this.sendNext()
    }

    stop() {
        this.stopped = true
        this.process.stop()
    }

    private request(method: string, params: Record<string, unknown>) {
        const id = this.nextId++
        this.process.writeLine(JSON.stringify({ jsonrpc: '2.0', id, method, params }))
        return id
    }

    private respond(id: unknown, body: { result: unknown } | { error: unknown }) {
        this.process.writeLine(JSON.stringify({ jsonrpc: '2.0', id, ...body }))
    }

    /** Ends the process and reports `message` as why. */
    private fail(message: string) {
        this.failure = message
        this.stop()
    }

    private sendNext() {
        if (!this.sessionId || this.promptId !== null || this.ended || this.stopped) return
        const text = this.queue.shift()
        if (text === undefined) return
        this.promptId = this.request('session/prompt', {
            sessionId: this.sessionId,
            prompt: [{ type: 'text', text }],
        })
    }

    private readEvent(message: RpcMessage) {
        if (this.stopped) return
        if (typeof message.method === 'string') {
            if (message.id !== undefined) this.answerRequest({ ...message, method: message.method })
            else if (message.method === 'session/update') this.readUpdate(message.params?.update)
            return
        }
        if (message.id === this.initId) {
            if (message.error) return this.fail(errorText(message.error))
            this.newSessionId = this.request('session/new', { cwd: this.cwd, mcpServers: [] })
        } else if (message.id === this.newSessionId) {
            const id = message.result?.sessionId
            // Signed out, the CLI refuses to open a session.
            if (message.error || typeof id !== 'string') return this.fail(errorText(message.error))
            this.sessionId = id
            this.sendNext()
        } else if (message.id === this.promptId) {
            this.endTurn(message)
        }
    }

    /**
     * Only a permission request is expected: a web session's fetch is allowed once, and any
     * other tool that somehow ran is refused with the request's own reject option, so the turn
     * goes on without it. Cancelled, which ends the turn, only when it offers none.
     */
    private answerRequest({ id, method, params }: RpcMessage & { method: string }) {
        if (method === 'session/request_permission') {
            const isFetch = params?.toolCall?.kind === 'fetch'
            const pick =
                this.webFetch && isFetch
                    ? optionOfKind(params?.options, 'allow_once')
                    : rejectOption(params?.options)
            const outcome = pick
                ? { outcome: 'selected', optionId: pick }
                : { outcome: 'cancelled' }
            this.respond(id, { result: { outcome } })
        } else {
            this.respond(id, { error: { code: -32601, message: `Method not found: ${method}` } })
        }
    }

    private readUpdate(update: Record<string, unknown> | undefined) {
        if (update?.sessionUpdate !== 'agent_message_chunk') return
        const content = update.content as { type?: unknown; text?: unknown } | undefined
        if (content?.type !== 'text' || typeof content.text !== 'string' || !content.text) return
        if (typeof update.messageId !== 'string') {
            this.notices.push(content.text)
            return
        }
        this.handlers.onTextDelta(content.text)
        this.messages.set(
            update.messageId,
            (this.messages.get(update.messageId) ?? '') + content.text,
        )
    }

    private endTurn(response: RpcMessage) {
        const texts = [...this.messages.values()]
        const notices = this.notices
        this.messages.clear()
        this.notices = []
        this.promptId = null
        for (const text of texts) this.handlers.onAssistantText(text)
        const stopReason = response.result?.stopReason
        let end: CopilotTurnEnd
        if (response.error) {
            end = { isError: true, message: errorText(response.error), usage: null }
        } else if (stopReason !== 'end_turn') {
            end = {
                isError: true,
                message: `Copilot stopped (${typeof stopReason === 'string' ? stopReason : 'no reason given'})`,
                usage: usageOf(response.result?.usage),
            }
        } else if (!texts.length && notices.length) {
            // A turn the model never answered, with only the CLI's word on why (a plan limit, say).
            end = { isError: true, message: notices.join('\n'), usage: null }
        } else {
            end = {
                isError: false,
                message: texts.join('') || null,
                usage: usageOf(response.result?.usage),
            }
        }
        this.handlers.onTurnEnd(end)
        this.sendNext()
    }
}

/** ACP's code for a request that needs the user to sign in first. */
const AUTH_REQUIRED = -32000

/** The error's message, marked as a sign-in problem when its code says so, for describeError. */
function errorText(error: RpcMessage['error']): string {
    const text = error?.message
    const message = typeof text === 'string' && text ? text : 'The Copilot CLI refused the request.'
    return error?.code === AUTH_REQUIRED ? `Authentication required: ${message}` : message
}

/** The id of a reject option, a one-off refusal first. */
function optionOfKind(options: unknown, kind: string): string | null {
    if (!Array.isArray(options)) return null
    const found = (options as { kind?: unknown; optionId?: unknown }[]).find(
        (o) => o?.kind === kind && typeof o.optionId === 'string',
    )
    return (found?.optionId as string | undefined) ?? null
}

function rejectOption(options: unknown): string | null {
    return optionOfKind(options, 'reject_once') ?? optionOfKind(options, 'reject_always')
}

function usageOf(raw: unknown): CopilotTurnEnd['usage'] {
    if (typeof raw !== 'object' || raw === null) return null
    const { inputTokens, outputTokens } = raw as Record<string, unknown>
    if (typeof inputTokens !== 'number' || typeof outputTokens !== 'number') return null
    return { inputTokens, outputTokens }
}
