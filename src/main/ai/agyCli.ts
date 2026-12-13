// Runs the Antigravity CLI (`agy`) as a long-lived child process speaking
// stream-json both ways, like claudeCli.ts. Its events differ: text arrives as
// `step_update` deltas and each turn ends with a `result`.
import { existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { CliProcess } from './cliProcess'
import type { Message } from '../../i18n'

export type AgyCommand = { command: string; prefixArgs: string[] }

const IS_WINDOWS = process.platform === 'win32'

/** Install locations a GUI-launched app may not have on its PATH. */
function fallbackDirs() {
    const home = os.homedir()
    return IS_WINDOWS
        ? [path.join(process.env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local'), 'agy', 'bin')]
        : [path.join(home, '.local', 'bin'), '/usr/local/bin', '/opt/homebrew/bin']
}

/** The `agy` executable, or null. PATH first, so it is the one the user runs. */
export function findAgy(): AgyCommand | null {
    const name = IS_WINDOWS ? 'agy.exe' : 'agy'
    const dirs = [
        ...(process.env.PATH ?? '').split(path.delimiter).filter(Boolean),
        ...fallbackDirs(),
    ]
    for (const dir of dirs) {
        const bin = path.join(dir, name)
        if (existsSync(bin)) return { command: bin, prefixArgs: [] }
    }
    return null
}

export type AgySessionOptions = {
    /** A concrete model id, effort already folded in. */
    model: string
    /** A workspace agent in `cwd` holding the system prompt and an empty tool list. */
    agent: string
    cwd: string
}

export type AgyTurnEnd = {
    isError: boolean
    message: string | null
    usage: { inputTokens: number; outputTokens: number } | null
}

export type AgySessionHandlers = {
    onTextDelta: (text: string) => void
    onAssistantText: (text: string) => void
    onTurnEnd: (end: AgyTurnEnd) => void
    /** Any stdout, including the step updates dropped here. */
    onActivity?: () => void
    /** Null when the exit was asked for; `worded` is the app's own wording of `error`. */
    onExit: (error: string | null, worded?: Message) => void
}

type StepUpdate = {
    step_index?: number
    state?: string
    step_type?: string
    text_delta?: string
}

type Result = {
    status?: string
    response?: string
    error?: string
    usage?: unknown
}

export class AgySession {
    private process: CliProcess
    /** Text of agent responses still streaming, by step. */
    private steps = new Map<number, string>()

    constructor(
        command: AgyCommand,
        options: AgySessionOptions,
        private handlers: AgySessionHandlers,
    ) {
        const args = [
            ...command.prefixArgs,
            '--input-format',
            'stream-json',
            '--output-format',
            'stream-json',
            '--model',
            options.model,
            '--agent',
            options.agent,
            '--disable-slash-commands',
            // -p takes the prompt as its value; stream-json reads turns from stdin.
            '--print=',
        ]
        this.process = new CliProcess({
            command: command.command,
            args,
            spawn: { cwd: options.cwd },
            cli: 'Antigravity',
            logPrefix: 'agy-cli',
            cantStart: 'errors.ai.agyCli.cantStart',
            onEvent: (event) => this.readEvent(event),
            onActivity: handlers.onActivity,
            onExit: handlers.onExit,
        })
    }

    send(text: string) {
        this.process.writeLine(JSON.stringify({ event: 'user', message: { content: text } }))
    }

    stop() {
        this.process.stop()
    }

    private readEvent(event: Record<string, unknown>) {
        if (event.event === 'step_update') {
            const step = event.step_update as StepUpdate | undefined
            if (step?.step_type !== 'agent_response' || typeof step.step_index !== 'number') return
            const delta = typeof step.text_delta === 'string' ? step.text_delta : ''
            if (delta) this.handlers.onTextDelta(delta)
            const text = (this.steps.get(step.step_index) ?? '') + delta
            if (step.state === 'DONE') {
                this.steps.delete(step.step_index)
                if (text) this.handlers.onAssistantText(text)
            } else {
                this.steps.set(step.step_index, text)
            }
        } else if (event.event === 'result') {
            const result = event.result as Result | undefined
            const isError = result?.status !== 'SUCCESS'
            const message = isError ? result?.error : result?.response
            this.steps.clear()
            this.handlers.onTurnEnd({
                isError,
                message: typeof message === 'string' && message ? message : null,
                usage: usageOf(result?.usage),
            })
        }
    }
}

function usageOf(raw: unknown): AgyTurnEnd['usage'] {
    if (typeof raw !== 'object' || raw === null) return null
    const { input_tokens: input, output_tokens: output } = raw as Record<string, unknown>
    if (typeof input !== 'number' || typeof output !== 'number') return null
    return { inputTokens: input, outputTokens: output }
}
