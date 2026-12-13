// A model server on the user's own machine as an AiProvider (sc-121): Ollama, or any server
// that speaks OpenAI's chat completions (LM Studio, llama.cpp). Stateless HTTP, so each
// session keeps its history and sends it whole every turn. Loopback only, so the user's
// journal can't be sent to a remote host from here (docs/ai.md).
import { cliText, type AiProvider, type AiSession, type AiSessionHandlers } from '../provider'
import { AppError } from '../../handlers/shared'
import { eq } from 'drizzle-orm'
import { getDb } from '../../../db'
import * as schema from '../../../db/schema'
import { AI_EFFORTS, type AiEffort, type AiModelInfo, type AiUsage } from '../../../shared/ai'
import {
    DEFAULT_LOCAL_AI_CONTEXT,
    DEFAULT_LOCAL_AI_URL,
    LOCAL_AI_PROVIDER,
    isLoopbackUrl,
    localAiBase,
} from '../../../shared/localAi'

/** Short, so Settings says "not found" at once when nothing is listening. */
const PROBE_TIMEOUT_MS = 2000
const LIST_TIMEOUT_MS = 10_000

export const LOCAL_NOT_RUNNING = 'errors.ai.local.notRunning'
export const LOCAL_NOT_LOCAL = 'errors.ai.local.notLocal'

type ServerKind = 'ollama' | 'openai'
type Server = { kind: ServerKind; base: string; version: string | null }

type LocalSettings = { url: string; contextTokens: number; stallMinutes: number }

// Read here rather than through GetDeviceSettings: the user handler imports the provider registry.
async function localSettings(): Promise<LocalSettings> {
    const t = schema.deviceSettingsTable
    const [row] = await getDb()
        .select({
            url: t.localAiUrl,
            contextTokens: t.localAiContextTokens,
            stallMinutes: t.localAiStallMinutes,
        })
        .from(t)
        .where(eq(t.id, schema.DEVICE_SETTINGS_ID))
        .limit(1)
    if (!row) throw new Error('device settings row missing: createSingletonRows runs at startup')
    return { ...row, url: row.url ?? DEFAULT_LOCAL_AI_URL }
}

/** Every request: the url checked again and redirects refused, so nothing reaches another host. */
function localFetch(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
    if (!isLoopbackUrl(url)) throw new AppError(LOCAL_NOT_LOCAL)
    const { timeoutMs, signal, ...rest } = init
    const signals = [signal, timeoutMs ? AbortSignal.timeout(timeoutMs) : null].filter(
        (s): s is AbortSignal => !!s,
    )
    return fetch(url, {
        ...rest,
        redirect: 'error',
        signal: signals.length ? AbortSignal.any(signals) : undefined,
    })
}

async function getJson(url: string, timeoutMs: number): Promise<unknown> {
    const res = await localFetch(url, { timeoutMs })
    if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
    return res.json()
}

/** The server at `url`, or null. Ollama first: it answers OpenAI's routes too, but only its own take `num_ctx`. */
export async function findServer(url: string): Promise<Server | null> {
    if (!isLoopbackUrl(url)) return null
    const base = localAiBase(url)
    try {
        const body = (await getJson(`${base}/api/version`, PROBE_TIMEOUT_MS)) as {
            version?: unknown
        }
        if (typeof body?.version === 'string')
            return { kind: 'ollama', base, version: body.version }
    } catch {
        // Not Ollama, or nothing there; try the other kind.
    }
    try {
        const body = (await getJson(`${base}/v1/models`, PROBE_TIMEOUT_MS)) as { data?: unknown }
        if (Array.isArray(body?.data)) return { kind: 'openai', base, version: null }
    } catch {
        // Nothing there.
    }
    return null
}

async function serverOrThrow(): Promise<Server & LocalSettings> {
    const settings = await localSettings()
    if (!isLoopbackUrl(settings.url)) throw new AppError(LOCAL_NOT_LOCAL)
    const server = await findServer(settings.url)
    if (!server) throw new AppError(LOCAL_NOT_RUNNING, { url: settings.url })
    return { ...server, ...settings }
}

/** A model and how it takes a thinking level, kept beside what the renderer sees. */
type LocalModel = AiModelInfo & { think: 'levels' | 'switch' | null }

type OllamaTag = { name?: unknown; details?: { family?: unknown } }
type OllamaShow = { capabilities?: unknown }

/** What `/api/show` says the model can do; none when it won't say, so it just runs without thinking. */
async function showCapabilities(base: string, model: string): Promise<unknown[]> {
    try {
        const res = await localFetch(`${base}/api/show`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model }),
            timeoutMs: LIST_TIMEOUT_MS,
        })
        if (!res.ok) return []
        const show = (await res.json()) as OllamaShow
        return Array.isArray(show.capabilities) ? (show.capabilities as unknown[]) : []
    } catch {
        return []
    }
}

async function ollamaModels(base: string): Promise<LocalModel[]> {
    const tags = (await getJson(`${base}/api/tags`, LIST_TIMEOUT_MS)) as { models?: OllamaTag[] }
    const names = (tags.models ?? []).filter(
        (m): m is OllamaTag & { name: string } => typeof m.name === 'string',
    )
    return Promise.all(
        names.map(async (m) => {
            const capabilities = await showCapabilities(base, m.name)
            const thinks = capabilities.includes('thinking')
            // gpt-oss takes a level and ignores true/false; the others take only true/false.
            const levels =
                typeof m.details?.family === 'string' && /gpt-?oss/i.test(m.details.family)
            return {
                id: m.name,
                label: m.name,
                supportsEffort: thinks,
                think: thinks ? (levels ? 'levels' : 'switch') : null,
            }
        }),
    )
}

async function openAiModels(base: string): Promise<LocalModel[]> {
    const body = (await getJson(`${base}/v1/models`, LIST_TIMEOUT_MS)) as {
        data?: { id?: unknown }[]
    }
    return (body.data ?? [])
        .filter((m): m is { id: string } => typeof m.id === 'string')
        .map((m) => ({ id: m.id, label: m.id, supportsEffort: false, think: null }))
}

async function listModels(server: Server): Promise<LocalModel[]> {
    try {
        return server.kind === 'ollama'
            ? await ollamaModels(server.base)
            : await openAiModels(server.base)
    } catch (err) {
        console.warn('[ai] local models failed:', err)
        throw new AppError('errors.ai.local.modelsFailed')
    }
}

/** Ollama's `think`: a level where the model takes one, else on unless low; absent where it can't think. */
export function thinkValue(model: LocalModel, effort: AiEffort): boolean | string | undefined {
    if (model.think === 'levels') return AI_EFFORTS.indexOf(effort) >= 2 ? 'high' : effort
    if (model.think === 'switch') return effort !== 'low'
    return undefined
}

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

const count = (value: unknown) => (typeof value === 'number' ? value : 0)
const tokens = (input: unknown, output: unknown): AiUsage => ({
    inputTokens: count(input),
    outputTokens: count(output),
})

/** What one streamed line said. */
type Chunk = { text?: string; thinking?: boolean; usage?: AiUsage; error?: string }

/** Ollama's NDJSON: a message piece per line, the last with `done` and the token counts. */
export function ollamaChunk(line: string): Chunk | null {
    const data = JSON.parse(line) as {
        message?: { content?: unknown; thinking?: unknown }
        done?: unknown
        prompt_eval_count?: unknown
        eval_count?: unknown
        error?: unknown
    }
    if (typeof data.error === 'string') return { error: data.error }
    const chunk: Chunk = {}
    if (typeof data.message?.content === 'string' && data.message.content)
        chunk.text = data.message.content
    if (typeof data.message?.thinking === 'string' && data.message.thinking) chunk.thinking = true
    if (data.done === true) {
        chunk.usage = tokens(data.prompt_eval_count, data.eval_count)
    }
    return chunk
}

/** OpenAI's SSE: `data:` lines with a delta each, usage on the last when asked for, then `[DONE]`. */
export function openAiChunk(line: string): Chunk | null {
    if (!line.startsWith('data:')) return null
    const payload = line.slice(5).trim()
    if (payload === '[DONE]') return null
    const data = JSON.parse(payload) as {
        choices?: {
            delta?: { content?: unknown; reasoning_content?: unknown; reasoning?: unknown }
        }[]
        usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } | null
        error?: { message?: unknown }
    }
    if (data.error)
        return { error: typeof data.error.message === 'string' ? data.error.message : 'error' }
    const chunk: Chunk = {}
    const delta = data.choices?.[0]?.delta
    if (typeof delta?.content === 'string' && delta.content) chunk.text = delta.content
    if (delta?.reasoning_content || delta?.reasoning) chunk.thinking = true
    if (data.usage) {
        chunk.usage = tokens(data.usage.prompt_tokens, data.usage.completion_tokens)
    }
    return chunk
}

/** The raw text of a failed request, as the server put it. */
async function errorText(res: Response): Promise<string> {
    const body = await res.text().catch(() => '')
    try {
        const data = JSON.parse(body) as { error?: unknown }
        const error = data.error as string | { message?: unknown } | undefined
        if (typeof error === 'string') return error
        if (typeof error?.message === 'string') return error.message
    } catch {
        // Not JSON; the status says it.
    }
    return `${res.status} ${res.statusText}`.trim()
}

type SessionConfig = {
    server: Server
    model: LocalModel
    effort: AiEffort
    systemPrompt: string
    contextTokens: number
}

/** One conversation: turns run one at a time, each sending the whole history. */
export class LocalSession implements AiSession {
    private history: ChatMessage[]
    private queue: string[] = []
    private running = false
    private ended = false
    private readonly controller = new AbortController()
    private resolveClosed!: () => void
    readonly closed = new Promise<void>((resolve) => (this.resolveClosed = resolve))

    constructor(
        private config: SessionConfig,
        private handlers: AiSessionHandlers,
    ) {
        this.history = [{ role: 'system', content: config.systemPrompt }]
    }

    send(text: string) {
        if (this.ended) throw new Error('the session has ended')
        this.queue.push(text)
        void this.pump()
    }

    stop() {
        if (this.ended) return
        this.controller.abort()
        this.exit(null)
    }

    private exit(error: string | null) {
        if (this.ended) return
        this.ended = true
        this.queue = []
        this.handlers.onExit(error)
        this.resolveClosed()
    }

    private async pump() {
        if (this.running) return
        this.running = true
        while (this.queue.length && !this.ended) await this.turn(this.queue.shift()!)
        this.running = false
    }

    private request(messages: ChatMessage[]) {
        const { server, model, effort, contextTokens } = this.config
        const body =
            server.kind === 'ollama'
                ? {
                      model: model.id,
                      messages,
                      stream: true,
                      think: thinkValue(model, effort),
                      // Ollama cuts an overlong prompt rather than refuse it, and its default is 4K.
                      options: { num_ctx: contextTokens },
                  }
                : {
                      model: model.id,
                      messages,
                      stream: true,
                      stream_options: { include_usage: true },
                  }
        const path = server.kind === 'ollama' ? '/api/chat' : '/v1/chat/completions'
        return localFetch(`${server.base}${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            signal: this.controller.signal,
        })
    }

    private async turn(text: string) {
        const messages: ChatMessage[] = [...this.history, { role: 'user', content: text }]
        const parse = this.config.server.kind === 'ollama' ? ollamaChunk : openAiChunk
        let reply = ''
        let usage: AiUsage | null = null
        try {
            const res = await this.request(messages)
            if (!res.ok || !res.body) return this.failTurn(await errorText(res))
            const decoder = new TextDecoder()
            let buffered = ''
            const take = (line: string) => {
                if (!line.trim()) return null
                const chunk = parse(line.trim())
                if (!chunk) return null
                if (chunk.error) return chunk.error
                if (chunk.thinking) this.handlers.onActivity?.()
                if (chunk.text) {
                    reply += chunk.text
                    this.handlers.onTextDelta(chunk.text)
                }
                if (chunk.usage) usage = chunk.usage
                return null
            }
            for await (const piece of res.body as unknown as AsyncIterable<Uint8Array>) {
                buffered += decoder.decode(piece, { stream: true })
                const lines = buffered.split('\n')
                buffered = lines.pop()!
                for (const line of lines) {
                    const error = take(line)
                    if (error) return this.failTurn(error)
                }
            }
            const error = take(buffered + decoder.decode())
            if (error) return this.failTurn(error)
        } catch (err) {
            if (this.ended) return
            return this.failTurn(connectionError(err))
        }
        if (this.ended) return
        // The reply goes into the history as the model wrote it, canary and all.
        this.history = [...messages, { role: 'assistant', content: reply }]
        if (reply) this.handlers.onAssistantText(reply)
        this.handlers.onTurnEnd({ isError: false, message: null, usage })
    }

    /** The turn is dropped from the history, so a retry sends it fresh; the session lives on. */
    private failTurn(message: string) {
        if (this.ended) return
        this.handlers.onTurnEnd({ isError: true, message, usage: null })
    }
}

/** Node's fetch hides the reason in `cause`; refused, reset and closed all mean the server is gone. */
function connectionError(err: unknown): string {
    const cause = (err as { cause?: { code?: unknown } })?.cause
    if (cause && typeof cause.code === 'string') return cause.code
    return err instanceof Error ? err.message : String(err)
}

// UND_ERR_SOCKET: undici's "other side closed", what a kept-alive socket the server dropped gives on Linux.
const UNREACHABLE =
    /ECONNREFUSED|ECONNRESET|UND_ERR_SOCKET|EHOSTUNREACH|fetch failed|socket hang up/i
const NOT_PULLED = /model ['"]?[^'"]*['"]? not found|not found, try pulling/i

export const localProvider: AiProvider = {
    id: LOCAL_AI_PROVIDER,
    label: 'Local model',
    installUrl: 'https://ollama.com/download',
    // No tools: neither server kind has web search, and none holds file reads to a folder.
    capabilities: {
        effort: true,
        webTools: false,
        webToolsOnly: false,
        folderTools: false,
        toolFreeRun: true,
        maxContextTokens: DEFAULT_LOCAL_AI_CONTEXT,
    },
    // Ids are whatever the user has installed; an empty one falls back to their first model.
    defaultModel: '',
    smallModel: '',
    writingModel: '',
    userPaced: true,
    stallTimeoutMs: async () => (await localSettings()).stallMinutes * 60_000,

    async detect() {
        const { url } = await localSettings()
        const server = await findServer(url)
        return server
            ? { installed: true, version: server.version }
            : { installed: false, version: null }
    },

    async models() {
        const server = await serverOrThrow()
        return (await listModels(server)).map(({ id, label, supportsEffort }) => ({
            id,
            label,
            supportsEffort,
        }))
    },

    async startSession(options, handlers): Promise<AiSession> {
        const server = await serverOrThrow()
        const model = (await listModels(server)).find((m) => m.id === options.model)
        if (!model) throw new AppError('errors.ai.providers.unknownModel')
        return new LocalSession(
            {
                server,
                model,
                effort: options.effort,
                systemPrompt: options.systemPrompt,
                contextTokens: server.contextTokens,
            },
            handlers,
        )
    },

    describeError(message, retry, worded) {
        if (message && UNREACHABLE.test(message))
            return { key: `errors.ai.local.unreachable.${retry}` }
        if (message && NOT_PULLED.test(message))
            return { key: `errors.ai.local.notPulled.${retry}` }
        if (worded) return worded
        return message === null ? { key: 'errors.ai.provider.modelError' } : cliText(message)
    },
}
