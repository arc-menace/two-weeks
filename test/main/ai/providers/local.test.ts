// The local model provider (sc-121) against a node:http stand-in for Ollama and for an
// OpenAI-compatible server. Guards detection (found, not found, which kind), the request
// each turn sends (the whole history, num_ctx, think), streaming and token counts, error
// wording, a stop mid-reply, the loopback rule, and a bad block retried through AiTurns.
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { localProvider, thinkValue } from '../../../../src/main/ai/providers/local'
import { prepareAiTask } from '../../../../src/main/ai/aiTask'
import { AiTurns, askParsed, readTaggedJson } from '../../../../src/main/ai/aiTurns'
import { initPrompts } from '../../../../src/main/ai/prompts'
import { stopAllAiSessions } from '../../../../src/main/ai/providers'
import type { AiSessionHandlers, AiTurnEnd } from '../../../../src/main/ai/provider'
import { CANARY } from '../../../../src/shared/ai'
import { tm } from '../../../../src/i18n'
import { setupTestDb } from '../../helpers/db'
import { makeUser, setUser } from '../../helpers/factories'

setupTestDb()

type Body = Record<string, unknown> & { messages?: { role: string; content: string }[] }
type Handler = (req: IncomingMessage, res: ServerResponse, body: Body) => void

const servers: Server[] = []

/** A server on loopback answering `routes` by path; every POST body is kept. */
async function serve(routes: Record<string, Handler>) {
    const posts: { path: string; body: Body }[] = []
    const server = createServer((req, res) => {
        const path = new URL(req.url ?? '/', 'http://local').pathname
        let raw = ''
        req.on('data', (chunk: Buffer) => (raw += chunk.toString()))
        req.on('end', () => {
            const body = raw ? (JSON.parse(raw) as Body) : {}
            if (req.method === 'POST') posts.push({ path, body })
            const route = routes[path]
            if (!route) {
                res.writeHead(404, { 'content-type': 'application/json' })
                return res.end(JSON.stringify({ error: 'not found' }))
            }
            route(req, res, body)
        })
    })
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    await setUser({ localAiUrl: url })
    return { url, posts, server }
}

const json =
    (value: unknown, status = 200): Handler =>
    (_req, res) => {
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify(value))
    }

/** Ollama's chat: each reply in `replies` is streamed in two pieces, then a done line. */
function ollamaChat(replies: string[]): Handler {
    let turn = 0
    return (_req, res) => {
        const reply = replies[turn++] ?? ''
        res.writeHead(200, { 'content-type': 'application/x-ndjson' })
        const half = Math.ceil(reply.length / 2)
        for (const piece of [reply.slice(0, half), reply.slice(half)]) {
            res.write(
                `${JSON.stringify({ message: { role: 'assistant', content: piece }, done: false })}\n`,
            )
        }
        res.end(
            `${JSON.stringify({ message: { role: 'assistant', content: '' }, done: true, prompt_eval_count: 12, eval_count: 34 })}\n`,
        )
    }
}

function ollama(replies: string[] = [], extra: Record<string, Handler> = {}) {
    return serve({
        '/api/version': json({ version: '0.12.3' }),
        '/api/tags': json({
            models: [
                { name: 'qwen3:8b', details: { family: 'qwen3' } },
                { name: 'gpt-oss:20b', details: { family: 'gptoss' } },
                { name: 'gemma3:4b', details: { family: 'gemma3' } },
            ],
        }),
        '/api/show': (_req, res, body) =>
            json({
                capabilities:
                    body.model === 'gemma3:4b' ? ['completion'] : ['completion', 'thinking'],
            })(_req, res, body),
        '/api/chat': ollamaChat(replies),
        ...extra,
    })
}

/** Records what a session reports, with each turn's end awaitable in order. */
function recorder() {
    const deltas: string[] = []
    const texts: string[] = []
    const ends: AiTurnEnd[] = []
    const waiting: ((end: AiTurnEnd) => void)[] = []
    let exited: (error: string | null) => void = () => {}
    const exit = new Promise<string | null>((resolve) => (exited = resolve))
    const handlers: AiSessionHandlers = {
        onTextDelta: (text) => deltas.push(text),
        onAssistantText: (text) => texts.push(text),
        onTurnEnd: (end) => {
            ends.push(end)
            waiting.shift()?.(end)
        },
        onExit: (error) => exited(error),
    }
    const nextEnd = () => new Promise<AiTurnEnd>((resolve) => waiting.push(resolve))
    return { handlers, deltas, texts, ends, nextEnd, exit }
}

const start = (model: string, handlers: AiSessionHandlers, effort: 'low' | 'high' = 'low') =>
    localProvider.startSession(
        { model, effort, systemPrompt: 'Be brief.', feature: 'test' },
        handlers,
    )

beforeEach(async () => {
    await makeUser({ aiFeaturesEnabled: true, aiProvider: 'local' })
})

afterEach(async () => {
    stopAllAiSessions()
    await Promise.all(
        servers.splice(0).map((server) => {
            server.closeAllConnections()
            return new Promise<void>((resolve) => server.close(() => resolve()))
        }),
    )
})

describe('detection', () => {
    it('finds Ollama with its version, and lists its models', async () => {
        await ollama()
        expect(await localProvider.detect()).toEqual({ installed: true, version: '0.12.3' })
        expect(await localProvider.models()).toEqual([
            { id: 'qwen3:8b', label: 'qwen3:8b', supportsEffort: true },
            { id: 'gpt-oss:20b', label: 'gpt-oss:20b', supportsEffort: true },
            { id: 'gemma3:4b', label: 'gemma3:4b', supportsEffort: false },
        ])
    })

    it('finds an OpenAI-compatible server, whose models take no thinking level', async () => {
        await serve({ '/v1/models': json({ data: [{ id: 'local-model' }] }) })
        expect(await localProvider.detect()).toEqual({ installed: true, version: null })
        expect(await localProvider.models()).toEqual([
            { id: 'local-model', label: 'local-model', supportsEffort: false },
        ])
    })

    it('takes the url with a trailing /v1 the same', async () => {
        const { url } = await serve({ '/v1/models': json({ data: [{ id: 'm' }] }) })
        await setUser({ localAiUrl: `${url}/v1/` })
        expect((await localProvider.detect()).installed).toBe(true)
    })

    it('says not found when nothing is listening, and models fail with the url to start', async () => {
        const { url, server } = await serve({})
        server.closeAllConnections()
        await new Promise<void>((resolve) => server.close(() => resolve()))
        servers.splice(servers.indexOf(server), 1)
        expect(await localProvider.detect()).toEqual({ installed: false, version: null })
        await expect(localProvider.models()).rejects.toMatchObject({
            name: 'AppError',
            message: tm({ key: 'errors.ai.local.notRunning', params: { url } }),
        })
    })

    it("gives the user's stall limit", async () => {
        await setUser({ localAiStallMinutes: 12 })
        expect(await localProvider.stallTimeoutMs!()).toBe(12 * 60_000)
    })

    it('never asks a url off this machine, even one stored before the rule', async () => {
        await setUser({ localAiUrl: 'http://example.com:11434' })
        expect(await localProvider.detect()).toEqual({ installed: false, version: null })
        await expect(localProvider.models()).rejects.toMatchObject({
            message: tm({ key: 'errors.ai.local.notLocal' }),
        })
    })
})

describe('a conversation with Ollama', () => {
    it('streams each reply, ends the turn with its tokens, and resends the whole history', async () => {
        const { posts } = await ollama(['Hello there.', 'Second answer.'])
        const r = recorder()
        const session = await start('qwen3:8b', r.handlers)

        session.send('Hi')
        expect(await r.nextEnd()).toEqual({
            isError: false,
            message: null,
            usage: { inputTokens: 12, outputTokens: 34 },
        })
        expect(r.deltas).toEqual(['Hello ', 'there.'])
        expect(r.texts).toEqual(['Hello there.'])

        session.send('More')
        await r.nextEnd()
        const chats = posts.filter((p) => p.path === '/api/chat')
        expect(chats[1]!.body.messages).toEqual([
            { role: 'system', content: 'Be brief.' },
            { role: 'user', content: 'Hi' },
            { role: 'assistant', content: 'Hello there.' },
            { role: 'user', content: 'More' },
        ])
        session.stop()
    })

    it("sends the user's context size on every request", async () => {
        const { posts } = await ollama(['a', 'b'])
        await setUser({ localAiContextTokens: 65_536 })
        const r = recorder()
        const session = await start('qwen3:8b', r.handlers)
        session.send('one')
        session.send('two')
        await r.nextEnd()
        await r.nextEnd()
        const chats = posts.filter((p) => p.path === '/api/chat')
        expect(chats.map((c) => c.body.options)).toEqual([{ num_ctx: 65_536 }, { num_ctx: 65_536 }])
        session.stop()
    })

    it.each([
        ['qwen3:8b', 'low', false],
        ['qwen3:8b', 'high', true],
        ['gpt-oss:20b', 'low', 'low'],
        ['gpt-oss:20b', 'high', 'high'],
        ['gemma3:4b', 'high', undefined],
    ] as const)('sends %s at %s effort think %s', async (model, effort, think) => {
        const { posts } = await ollama(['ok'])
        const r = recorder()
        const session = await start(model, r.handlers, effort)
        session.send('go')
        await r.nextEnd()
        expect(posts.find((p) => p.path === '/api/chat')!.body.think).toBe(think)
        session.stop()
    })

    it('maps max effort to the highest level a model takes', () => {
        expect(
            thinkValue({ id: 'm', label: 'm', supportsEffort: true, think: 'levels' }, 'max'),
        ).toBe('high')
    })

    it('fails a turn for a model not pulled, worded for the user, and the session carries on', async () => {
        let calls = 0
        await ollama([], {
            '/api/chat': (req, res, body) => {
                if (calls++ === 0)
                    return json({ error: "model 'qwen3:8b' not found" }, 404)(req, res, body)
                ollamaChat(['back'])(req, res, body)
            },
        })
        const r = recorder()
        const session = await start('qwen3:8b', r.handlers)
        session.send('first')
        const end = await r.nextEnd()
        expect(end).toMatchObject({ isError: true, message: "model 'qwen3:8b' not found" })
        expect(localProvider.describeError(end.message, 'tryAgain')).toEqual({
            key: 'errors.ai.local.notPulled.tryAgain',
        })

        session.send('second')
        expect(await r.nextEnd()).toMatchObject({ isError: false })
        expect(r.texts).toEqual(['back'])
        session.stop()
    })

    it('fails a turn when the server goes away, worded as the server not answering', async () => {
        const { server } = await ollama(['unused'])
        const r = recorder()
        const session = await start('qwen3:8b', r.handlers)
        server.closeAllConnections()
        await new Promise<void>((resolve) => server.close(() => resolve()))
        servers.splice(servers.indexOf(server), 1)
        session.send('anyone?')
        const end = await r.nextEnd()
        expect(end.isError).toBe(true)
        expect(localProvider.describeError(end.message, 'sendAgain')).toEqual({
            key: 'errors.ai.local.unreachable.sendAgain',
        })
        session.stop()
    })

    it('stops mid-reply: the request is cut, no turn end comes, and the exit is clean', async () => {
        let cut = () => {}
        const cutSeen = new Promise<void>((resolve) => (cut = resolve))
        await ollama([], {
            '/api/chat': (req, res) => {
                res.writeHead(200, { 'content-type': 'application/x-ndjson' })
                res.write(`${JSON.stringify({ message: { content: 'Partial' }, done: false })}\n`)
                req.on('close', cut)
            },
        })
        const r = recorder()
        const session = await start('qwen3:8b', r.handlers)
        const firstDelta = new Promise<void>((resolve) => {
            r.handlers.onTextDelta = (text) => {
                r.deltas.push(text)
                resolve()
            }
        })
        session.send('go')
        await firstDelta
        session.stop()
        await expect(r.exit).resolves.toBeNull()
        await session.closed
        await cutSeen
        expect(r.ends).toEqual([])
        expect(() => session.send('again')).toThrow()
    })

    it('refuses a model the server does not have', async () => {
        await ollama()
        await expect(start('missing:1b', recorder().handlers)).rejects.toMatchObject({
            name: 'AppError',
        })
    })
})

describe('a conversation with an OpenAI-compatible server', () => {
    it('streams server-sent events and reads the token counts from the last one', async () => {
        const { posts } = await serve({
            '/v1/models': json({ data: [{ id: 'local-model' }] }),
            '/v1/chat/completions': (_req, res) => {
                res.writeHead(200, { 'content-type': 'text/event-stream' })
                for (const content of ['Hi ', 'you.']) {
                    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`)
                }
                res.write(
                    `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 5, completion_tokens: 2 } })}\n\n`,
                )
                res.end('data: [DONE]\n\n')
            },
        })
        const r = recorder()
        const session = await start('local-model', r.handlers)
        session.send('Hello')
        expect(await r.nextEnd()).toEqual({
            isError: false,
            message: null,
            usage: { inputTokens: 5, outputTokens: 2 },
        })
        expect(r.texts).toEqual(['Hi you.'])
        const body = posts.find((p) => p.path === '/v1/chat/completions')!.body
        expect(body).toMatchObject({ model: 'local-model', stream: true })
        expect(body).not.toHaveProperty('options')
        session.stop()
    })
})

describe('a one-shot job on a local model', () => {
    beforeEach(() => {
        initPrompts(fileURLToPath(new URL('../../../../prompts', import.meta.url)))
    })

    it('sends a malformed block back and reads the fixed one', async () => {
        const { posts } = await ollama([
            `${CANARY}\n<result>{"name": "Ada",}</result>`,
            `${CANARY}\n<result>{"name": "Ada"}</result>`,
        ])
        await setUser({ listingAiModel: 'qwen3:8b' })
        const turns = await AiTurns.open(await prepareAiTask('listing-parse'))
        const value = await askParsed(turns, 'Read this', 'result', (reply) =>
            readTaggedJson(reply, 'result'),
        )
        expect(value).toEqual({ name: 'Ada' })
        expect(posts.filter((p) => p.path === '/api/chat')).toHaveLength(2)
        turns.close()
    })
})
