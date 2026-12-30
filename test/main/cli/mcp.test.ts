// `two-weeks mcp`: tools generated from the command specs, schema checks that
// stop a bad call before it connects, results that match `--json`, and the
// JSON-RPC framing an MCP client relies on.
import { readFileSync } from 'node:fs'
import { PassThrough, Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import { CliError, type AppStart, type Connection } from '../../../src/cli/connection'
import {
    argvOf,
    checkInput,
    createMcpHandler,
    serveMcp,
    toolOf,
    type McpDeps,
} from '../../../src/cli/mcp'
import { DATA_COMMANDS, runCli } from '../../../src/cli/run'
import { readText, reserveStdin, type Command } from '../../../src/cli/spec'

const close = vi.fn()
const connection = { close } as unknown as Connection

function setup(commands: Command[], started: AppStart | null = null) {
    const connect = vi.fn(() => Promise.resolve({ connection, started }))
    const deps: McpDeps = { flavor: 'dev', connect, commands, version: '9.9.9' }
    return { connect, handle: createMcpHandler(deps) }
}

const runThing = vi.fn((_app: Connection, args: string[], values: Record<string, unknown>) =>
    Promise.resolve({ data: { args, values }, text: 'done' }),
)

const COMMANDS: Command[] = [
    {
        usage: 'things tag <id...>',
        summary: 'Tag things',
        help: '--name <text>  --all',
        options: {
            name: { type: 'string' },
            all: { type: 'boolean' },
            label: { type: 'string', multiple: true },
        },
        run: runThing,
    },
    {
        usage: 'things rename <name|id> [note]',
        summary: 'Rename',
        options: { name: { type: 'string' } },
        run: runThing,
    },
]

const call = (name: string, args: unknown, id = 1) => ({
    jsonrpc: '2.0',
    id,
    method: 'tools/call',
    params: { name, arguments: args },
})

type Answer = { result: { content: { text: string }[]; isError?: boolean } }

const body = (answer: object | null) =>
    JSON.parse((answer as Answer).result.content[0]!.text) as Record<string, unknown>

describe('every data command as a tool', () => {
    const tools = DATA_COMMANDS.map(toolOf)

    it('has a unique name a client accepts', () => {
        const names = tools.map((t) => t.name)
        expect(new Set(names).size).toBe(names.length)
        for (const name of names) expect(name).toMatch(/^[a-zA-Z0-9_-]{1,64}$/)
    })

    it('gives each positional and flag its own property', () => {
        for (const tool of tools) {
            const slots = tool.command.usage.split(' ').filter((w) => /^[<[]/.test(w)).length
            const flags = Object.keys(tool.command.options ?? {}).length
            expect(Object.keys(tool.inputSchema.properties), tool.name).toHaveLength(slots + flags)
        }
    })

    it('requires exactly the required positionals', () => {
        for (const tool of tools) {
            const required = tool.command.usage.split(' ').filter((w) => w.startsWith('<'))
            expect(tool.inputSchema.required, tool.name).toHaveLength(required.length)
        }
    })
})

describe('the schema', () => {
    const tag = toolOf(COMMANDS[0]!)
    const rename = toolOf(COMMANDS[1]!)

    it('types positionals, variadics and flags, refusing extra properties', () => {
        expect(tag.name).toBe('things_tag')
        expect(tag.inputSchema).toEqual({
            type: 'object',
            properties: {
                id: { type: 'array', items: { type: 'string' }, minItems: 1 },
                name: { type: 'string' },
                all: { type: 'boolean' },
                label: { type: 'array', items: { type: 'string' } },
            },
            required: ['id'],
            additionalProperties: false,
        })
        expect(tag.description).toContain('Flags: --name <text>  --all')
    })

    it('mentions id prefixes only for a tool that takes an id', () => {
        expect(tag.description).toContain('unique prefix')
        const list = toolOf({ usage: 'things list', summary: 'All', run: runThing })
        expect(list.description).not.toContain('unique prefix')
    })

    it('names a placeholder with choices by both', () => {
        expect(rename.inputSchema.required).toEqual(['name_or_id'])
        expect(Object.keys(rename.inputSchema.properties)).toEqual(['name_or_id', 'note', 'name'])
    })

    it.each([
        [[], 'arguments must be an object'],
        [{ id: ['a'], extra: 1 }, 'unknown argument: extra'],
        [{}, 'missing argument: id'],
        [{ id: 'a' }, 'id must be a list of text'],
        [{ id: ['a', 2] }, 'id must be a list of text'],
        [{ id: [] }, 'id needs at least 1 item'],
        [{ id: ['a'], name: 5 }, 'name must be text, not number'],
        [{ id: ['a'], all: 'yes' }, 'all must be true or false, not string'],
        [{ id: ['a'], name: null }, 'name must be text, not null'],
    ])('refuses %j', (input, message) => {
        expect(checkInput(tag.inputSchema, input)).toBe(message)
    })

    it('maps input back to positionals and flag values', () => {
        expect(argvOf(COMMANDS[0]!, { id: ['a', 'b'], all: true, label: ['x'] })).toEqual({
            args: ['a', 'b'],
            values: { all: true, label: ['x'] },
        })
        expect(argvOf(COMMANDS[1]!, { name_or_id: 'New', name: 'flag' })).toEqual({
            args: ['New'],
            values: { name: 'flag' },
        })
    })
})

describe('tools/call', () => {
    it('marks its connection as the MCP server, so the app can tell an agent from a person', async () => {
        const own = { close, client: 'cli' } as unknown as Connection
        const connect = vi.fn(() => Promise.resolve({ connection: own, started: null }))
        const handle = createMcpHandler({
            flavor: 'dev',
            connect,
            commands: COMMANDS,
            version: '1',
        })
        await handle(call('things_rename', { name_or_id: 'New' }))
        expect(own.client).toBe('mcp')
    })

    it('refuses a malformed call without connecting', async () => {
        const { connect, handle } = setup(COMMANDS)
        const answer = await handle(call('things_tag', { id: 'one' }))
        expect((answer as Answer).result.isError).toBe(true)
        expect(body(answer)).toEqual({
            ok: false,
            error: { kind: 'usage', message: 'id must be a list of text' },
        })
        expect(connect).not.toHaveBeenCalled()
    })

    it('answers with what --json prints for the same command', async () => {
        const { handle } = setup(DATA_COMMANDS)
        const out: string[] = []
        const connect = () => Promise.resolve({ connection, started: null })
        const listing = { data: [{ id: 'abc' }], text: 'x' }
        const searches = DATA_COMMANDS.find((c) => c.usage === 'searches list')!
        vi.spyOn(searches, 'run').mockResolvedValue(listing)
        await runCli(['searches', 'list', '--json'], {
            flavor: 'dev',
            version: '9.9.9',
            connect,
            peekLastExit: () => null,
            out: (t) => out.push(t),
            err: () => {},
        })
        const answer = await handle(call('searches_list', {}))
        expect(body(answer)).toEqual(JSON.parse(out.join('\n')))
        expect(close).toHaveBeenCalled()
    })

    it('reports an app it had to start, as --json does', async () => {
        const started: AppStart = {
            reason: 'idle',
            stoppedAt: '2026-12-01T00:00:00Z',
            idleMinutes: 15,
        }
        const { handle } = setup(COMMANDS, started)
        const answer = await handle(call('things_tag', { id: ['a'] }))
        expect(body(answer)).toMatchObject({ ok: true, appStarted: started })
    })

    it('carries a failure kind and its details, marked as an error', async () => {
        const { handle } = setup([
            {
                ...COMMANDS[0]!,
                run: () =>
                    Promise.reject(
                        new CliError('Slow down', 1, 'rateLimited', {
                            host: 'example.com',
                            retryAfterMs: 500,
                        }),
                    ),
            },
        ])
        const answer = await handle(call('things_tag', { id: ['a'] }))
        expect((answer as Answer).result.isError).toBe(true)
        expect(body(answer)).toEqual({
            ok: false,
            error: {
                kind: 'rateLimited',
                message: 'Slow down',
                host: 'example.com',
                retryAfterMs: 500,
            },
            appStarted: null,
        })
    })
})

describe('the protocol', () => {
    it('echoes a protocol version it knows and falls back to its newest otherwise', async () => {
        const { handle } = setup(COMMANDS)
        const init = (protocolVersion: string) =>
            handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion } })
        expect(await init('2025-06-18')).toMatchObject({
            result: {
                protocolVersion: '2025-06-18',
                capabilities: { tools: {} },
                serverInfo: { name: 'two-weeks', version: '9.9.9' },
            },
        })
        expect(await init('1999-01-01')).toMatchObject({
            result: { protocolVersion: '2025-11-25' },
        })
    })

    it('lists tools without their command', async () => {
        const { handle } = setup(COMMANDS)
        const answer = (await handle({ jsonrpc: '2.0', id: 2, method: 'tools/list' })) as {
            result: { tools: Record<string, unknown>[] }
        }
        expect(answer.result.tools.map((t) => Object.keys(t))).toEqual([
            ['name', 'description', 'inputSchema'],
            ['name', 'description', 'inputSchema'],
        ])
    })

    it('answers an unknown tool or method with a JSON-RPC error, and a notification not at all', async () => {
        const { handle } = setup(COMMANDS)
        expect(await handle(call('nope', {}, 3))).toEqual({
            jsonrpc: '2.0',
            id: 3,
            error: { code: -32602, message: 'Unknown tool: nope' },
        })
        expect(await handle({ jsonrpc: '2.0', id: 4, method: 'resources/list' })).toMatchObject({
            error: { code: -32601 },
        })
        expect(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull()
    })

    it('reads lines, answers bad JSON, and waits for calls in flight before ending', async () => {
        let finish!: () => void
        const slow: Command = {
            usage: 'slow',
            summary: 'Slow',
            run: () => new Promise((resolve) => (finish = () => resolve({ data: 1, text: '1' }))),
        }
        const connect = vi.fn(() => Promise.resolve({ connection, started: null }))
        const input = new PassThrough()
        const output = new PassThrough()
        const lines: string[] = []
        output.on('data', (chunk: Buffer) => lines.push(...String(chunk).trim().split('\n')))
        const served = serveMcp(
            { flavor: 'dev', connect, commands: [slow], version: '1' },
            input,
            output,
        )
        input.write('not json\n')
        input.write(`${JSON.stringify(call('slow', {}, 7)).slice(0, 10)}`)
        input.end(`${JSON.stringify(call('slow', {}, 7)).slice(10)}\n`)
        await vi.waitFor(() => expect(connect).toHaveBeenCalled())
        finish()
        await served
        expect(JSON.parse(lines[0]!)).toMatchObject({ id: null, error: { code: -32700 } })
        expect(JSON.parse(lines[1]!)).toMatchObject({ id: 7, result: { content: [{}] } })
    })

    it('keeps a character split across two chunks (sc-803)', async () => {
        const bytes = Buffer.from(`${JSON.stringify(call('echo', { name: '日本語' }))}\n`)
        const inside = bytes.indexOf(Buffer.from('本')) + 1
        const run = vi.fn((_app: Connection, [name]: string[]) =>
            Promise.resolve({ data: name, text: '' }),
        )
        const served = serveMcp(
            {
                flavor: 'dev',
                connect: () => Promise.resolve({ connection, started: null }),
                commands: [{ usage: 'echo <name>', summary: 'Echo', run }],
                version: '1',
            },
            Readable.from([bytes.subarray(0, inside), bytes.subarray(inside)]),
            new PassThrough().resume(),
        )
        await served
        expect(run.mock.calls[0]![1]).toEqual(['日本語'])
    })
})

describe('stdin under mcp', () => {
    it('refuses - as a source, since stdin carries the protocol', async () => {
        reserveStdin()
        try {
            await expect(readText('-')).rejects.toThrow('give a file path instead of -')
        } finally {
            reserveStdin(false)
        }
    })
})

describe('two-weeks mcp', () => {
    const base = {
        flavor: 'dev' as const,
        version: '9.9.9',
        connect: vi.fn() as never,
        peekLastExit: () => null,
    }

    it('serves until its input ends and prints nothing of its own', async () => {
        const out: string[] = []
        const serve = vi.fn(() => Promise.resolve())
        const code = await runCli(['mcp'], {
            ...base,
            out: (t) => out.push(t),
            err: (t) => out.push(t),
            serveMcp: serve,
        })
        expect(code).toBe(0)
        expect(serve).toHaveBeenCalledOnce()
        expect(out).toEqual([])
    })

    it('takes no arguments', async () => {
        const err: string[] = []
        const serve = vi.fn(() => Promise.resolve())
        const code = await runCli(['mcp', 'extra'], {
            ...base,
            out: () => {},
            err: (t) => err.push(t),
            serveMcp: serve,
        })
        expect(code).toBe(2)
        expect(err.join('\n')).toContain('mcp takes no arguments')
        expect(serve).not.toHaveBeenCalled()
    })
})

describe('what comes beside an answer', () => {
    const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }
    it('puts the note for a source checkout in initialize, and nothing when there is none', async () => {
        const base: McpDeps = {
            flavor: 'packaged',
            connect: vi.fn(),
            commands: COMMANDS,
            version: '9.9.9',
        }
        const noted = createMcpHandler({ ...base, notice: () => Promise.resolve('Use the other') })
        expect(await noted(initialize)).toMatchObject({ result: { instructions: 'Use the other' } })
        const { result } = (await createMcpHandler(base)(initialize)) as { result: object }
        expect(result).not.toHaveProperty('instructions')
    })

    it('sends the easter egg as a picture after the answer', async () => {
        const image = 'assets/easter-egg.png'
        const app = { close, easterEgg: () => Promise.resolve(image) } as unknown as Connection
        const handle = createMcpHandler({
            flavor: 'dev',
            connect: () => Promise.resolve({ connection: app, started: null }),
            commands: DATA_COMMANDS,
            version: '9.9.9',
        })
        const answer = await handle(call('easter-egg', {}))
        expect(body(answer)).toMatchObject({ ok: true, data: { image } })
        expect((answer as Answer).result.content.slice(1)).toEqual([
            { type: 'image', data: readFileSync(image, 'base64'), mimeType: 'image/png' },
        ])
    })
})
