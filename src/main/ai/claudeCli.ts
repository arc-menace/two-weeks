// Runs the Claude Code CLI as a long-lived child process speaking stream-json
// both ways: one process per conversation, user turns written to stdin, the
// CLI's events read line by line from stdout. Only the few events a caller
// needs are surfaced; everything else in the stream is dropped here.
import os from 'node:os'
import path from 'node:path'
import { CliProcess } from './cliProcess'
import { findCli, pathKey, type CliCommand } from './cliCommand'
import type { Message } from '../../i18n'

export type ClaudeCommand = CliCommand
export { pathKey }

/** The `claude` to spawn, or null; `~/.claude/local` is where its own installer puts it. */
export const findClaude = (): Promise<ClaudeCommand | null> =>
    findCli('claude', { unix: [path.join(os.homedir(), '.claude', 'local')] })

export type ClaudeSessionOptions = {
    model: string
    effort: string
    systemPromptFile: string
    /** An empty directory, or the folder `readTools` may read; the CLI reads project files from its cwd. */
    cwd: string
    /** WebSearch and WebFetch only. Never file, shell or MCP tools. */
    webTools?: boolean
    /** Read, Glob and Grep, held to `cwd`; never with `webTools` (AiTools). */
    readTools?: boolean
}

export type ClaudeTurnEnd = {
    isError: boolean
    message: string | null
    usage: { inputTokens: number; outputTokens: number } | null
}

export type ClaudeSessionHandlers = {
    /** A streamed piece of assistant text. */
    onTextDelta: (text: string) => void
    /** The full text of a finished assistant message. */
    onAssistantText: (text: string) => void
    onTurnEnd: (end: ClaudeTurnEnd) => void
    /** The turn in progress's tokens so far, after each model call in it. */
    onTurnUsage?: (usage: NonNullable<ClaudeTurnEnd['usage']>) => void
    /** Any stdout, including the thinking deltas and other events dropped here. */
    onActivity?: () => void
    /** Null when the exit was asked for; `worded` is the app's own wording of `error`. */
    onExit: (error: string | null, worded?: Message) => void
}

const WEB_TOOLS = 'WebSearch,WebFetch'
/**
 * Not allow-listed: in -p, a read inside the cwd needs no permission and one outside it (a
 * symlink out included) asks, which no one can answer, so it is refused. A bare `Read`
 * allow rule would let it read anywhere. Checked with 2.1.335 (docs/ai.md).
 */
const READ_TOOLS = 'Read,Glob,Grep'

export class ClaudeSession {
    private process: CliProcess
    /** Per assistant message id in this turn: each content block repeats the message's usage. */
    private turnUsage = new Map<string, NonNullable<ClaudeTurnEnd['usage']>>()

    constructor(
        command: ClaudeCommand,
        options: ClaudeSessionOptions,
        private handlers: ClaudeSessionHandlers,
    ) {
        const args = [
            ...command.prefixArgs,
            '-p',
            '--input-format',
            'stream-json',
            '--output-format',
            'stream-json',
            '--verbose',
            '--include-partial-messages',
            '--model',
            options.model,
            '--system-prompt-file',
            options.systemPromptFile,
            // A conversation, not an agent: no tools but the web ones when asked,
            // and none of the user's settings, hooks, MCP servers, skills or CLAUDE.md files.
            '--tools',
            options.webTools ? WEB_TOOLS : options.readTools ? READ_TOOLS : '',
            // Allowed up front, since -p has no one to ask.
            ...(options.webTools ? ['--allowedTools', WEB_TOOLS] : []),
            '--setting-sources',
            '',
            '--strict-mcp-config',
            '--disable-slash-commands',
            '--no-session-persistence',
        ]
        const env: NodeJS.ProcessEnv = {
            ...command.env,
            CLAUDE_CODE_EFFORT_LEVEL: options.effort,
            CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1',
            // The default is 10 with backoff: minutes of silence on an expired
            // login before the error reaches the stream.
            CLAUDE_CODE_MAX_RETRIES: process.env.CLAUDE_CODE_MAX_RETRIES ?? '2',
        }
        // Set when the app itself was started from inside a Claude Code session.
        delete env.CLAUDECODE

        this.process = new CliProcess({
            command: command.command,
            args,
            spawn: { cwd: options.cwd, env },
            cli: 'Claude',
            logPrefix: 'claude-cli',
            cantStart: 'errors.ai.claudeCli.cantStart',
            onEvent: (event) => this.readEvent(event),
            onActivity: handlers.onActivity,
            onExit: handlers.onExit,
        })
    }

    send(text: string) {
        const message = {
            type: 'user',
            session_id: '',
            parent_tool_use_id: null,
            message: { role: 'user', content: [{ type: 'text', text }] },
        }
        this.process.writeLine(JSON.stringify(message))
    }

    stop() {
        this.process.stop()
    }

    private readMessageUsage(id: unknown, raw: unknown) {
        const usage = usageOf(raw)
        if (typeof id !== 'string' || !usage || !this.handlers.onTurnUsage) return
        this.turnUsage.set(id, usage)
        this.handlers.onTurnUsage(sumUsage(this.turnUsage.values()))
    }

    private readEvent(event: Record<string, unknown>) {
        if (event.type === 'stream_event') {
            const inner = event.event as { type?: string; delta?: { type?: string; text?: string } }
            if (inner?.type === 'content_block_delta' && inner.delta?.type === 'text_delta') {
                if (inner.delta.text) this.handlers.onTextDelta(inner.delta.text)
            }
        } else if (event.type === 'assistant') {
            const message = event.message as
                { id?: unknown; model?: string; content?: unknown; usage?: unknown } | undefined
            // The CLI's own error text dressed as a reply; the result event carries it too.
            if (message?.model === '<synthetic>') return
            this.readMessageUsage(message?.id, message?.usage)
            const content = message?.content
            const text = Array.isArray(content)
                ? content
                      .filter((b: { type?: string }) => b?.type === 'text')
                      .map((b: { text?: string }) => b.text ?? '')
                      .join('')
                : ''
            if (text) this.handlers.onAssistantText(text)
        } else if (event.type === 'result') {
            this.turnUsage.clear()
            this.handlers.onTurnEnd({
                isError: event.is_error === true || event.subtype !== 'success',
                message: typeof event.result === 'string' ? event.result : null,
                usage: usageOf(event.usage),
            })
        }
    }
}

/** Input counts cache reads and writes too: a tool-using turn sends most of its input from cache. */
function sumUsage(usages: Iterable<NonNullable<ClaudeTurnEnd['usage']>>) {
    let inputTokens = 0
    let outputTokens = 0
    for (const usage of usages) {
        inputTokens += usage.inputTokens
        outputTokens += usage.outputTokens
    }
    return { inputTokens, outputTokens }
}

function usageOf(raw: unknown): ClaudeTurnEnd['usage'] {
    if (typeof raw !== 'object' || raw === null) return null
    const usage = raw as Record<string, unknown>
    const { input_tokens: input, output_tokens: output } = usage
    if (typeof input !== 'number' || typeof output !== 'number') return null
    const cached = [usage.cache_creation_input_tokens, usage.cache_read_input_tokens]
        .filter((n): n is number => typeof n === 'number')
        .reduce((sum, n) => sum + n, 0)
    return { inputTokens: input + cached, outputTokens: output }
}
