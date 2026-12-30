// `two-weeks mcp`: the CLI's data commands as MCP tools over stdio, one tool per
// command, each answering with what `--json` prints. See docs/cli.md.
import { readFile } from 'node:fs/promises'
import type { Readable, Writable } from 'node:stream'
import { StringDecoder } from 'node:string_decoder'
import type { AppFlavor } from '../rpc/paths'
import { errorBody, failureOf, type AppStart, type Connected } from './connection'
import { checkArity, isVariadic, pathOf, placeholders, type Command, type Values } from './spec'

type Schema =
    | { type: 'string' | 'boolean'; description?: string }
    | { type: 'array'; items: { type: 'string' }; minItems?: number; description?: string }

export type InputSchema = {
    type: 'object'
    properties: Record<string, Schema>
    required: string[]
    additionalProperties: false
}

export type Tool = {
    name: string
    description: string
    inputSchema: InputSchema
    command: Command
}

type Slot = { property: string; required: boolean; variadic: boolean }

/** `<name|id>` → name_or_id. No positional shares a flag's name (a test pins that). */
function slotsOf(command: Command): Slot[] {
    return placeholders(command).map((w) => ({
        property: w.replace(/[<>[\].]/g, '').replace(/\|/g, '_or_'),
        required: w.startsWith('<'),
        variadic: isVariadic(w),
    }))
}

export function toolOf(command: Command): Tool {
    const properties: Record<string, Schema> = {}
    const required: string[] = []
    const slots = slotsOf(command)
    for (const slot of slots) {
        properties[slot.property] = slot.variadic
            ? { type: 'array', items: { type: 'string' }, minItems: slot.required ? 1 : 0 }
            : { type: 'string' }
        if (slot.required) required.push(slot.property)
    }
    for (const [name, option] of Object.entries(command.options ?? {})) {
        properties[name] =
            option.type === 'boolean'
                ? { type: 'boolean' }
                : option.multiple
                  ? { type: 'array', items: { type: 'string' } }
                  : { type: 'string' }
    }
    const description = [
        command.summary,
        `CLI: two-weeks ${command.usage}`,
        // The flags' own help, which says each one's format; each flag is the property of its name.
        ...(command.help ? [`Flags: ${command.help.replace(/\n/g, '  ')}`] : []),
        ...(slots.some((s) => /id/i.test(s.property))
            ? ['Ids take any unique prefix of 4 or more characters.']
            : []),
        ...(command.options ? ['An empty string clears a field.'] : []),
    ].join('\n')
    return {
        name: pathOf(command).join('_'),
        description,
        inputSchema: { type: 'object', properties, required, additionalProperties: false },
        command,
    }
}

/** What's wrong with `input` for `schema`, or null when it fits. */
export function checkInput(schema: InputSchema, input: unknown): string | null {
    if (typeof input !== 'object' || input === null || Array.isArray(input))
        return 'arguments must be an object'
    const record = input as Record<string, unknown>
    for (const key of Object.keys(record))
        if (!(key in schema.properties)) return `unknown argument: ${key}`
    for (const key of schema.required)
        if (record[key] === undefined) return `missing argument: ${key}`
    for (const [key, value] of Object.entries(record)) {
        const want = schema.properties[key]!
        if (want.type === 'array') {
            if (!Array.isArray(value) || value.some((v) => typeof v !== 'string'))
                return `${key} must be a list of text`
            if (want.minItems && value.length < want.minItems)
                return `${key} needs at least ${want.minItems} item`
        } else if (typeof value !== want.type) {
            return `${key} must be ${want.type === 'string' ? 'text' : 'true or false'}, not ${value === null ? 'null' : typeof value}`
        }
    }
    return null
}

/** The positionals and flag values `command.run` takes, from checked input. */
export function argvOf(command: Command, input: Record<string, unknown>) {
    const args: string[] = []
    for (const slot of slotsOf(command)) {
        const value = input[slot.property]
        if (value === undefined) break
        if (Array.isArray(value)) args.push(...(value as string[]))
        else args.push(value as string)
    }
    const values: Values = {}
    for (const name of Object.keys(command.options ?? {}))
        if (input[name] !== undefined) values[name] = input[name] as Values[string]
    return { args, values }
}

export type McpDeps = {
    flavor: AppFlavor
    connect: (flavor: AppFlavor, start: true) => Promise<Connected>
    commands: Command[]
    version: string
    /** Only from source against an install: the note that sends the agent to the shipped CLI. */
    notice?: () => Promise<string | null>
}

type JsonRpc = { jsonrpc: '2.0'; id?: string | number | null; method?: string; params?: unknown }

type Block = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: 'image/png' }
type ToolResult = { content: Block[]; isError?: boolean }

const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

/** Handles one parsed message; resolves the response, or null for a notification. */
export function createMcpHandler(deps: McpDeps) {
    const tools = deps.commands.map(toolOf)
    const byName = new Map(tools.map((t) => [t.name, t]))

    async function callTool(tool: Tool, input: unknown): Promise<ToolResult> {
        // Reported as a tool error, not a protocol one, so the agent sees it and can fix the call.
        const problem = checkInput(tool.inputSchema, input ?? {})
        if (problem) return envelope({ ok: false, error: { kind: 'usage', message: problem } })
        const { args, values } = argvOf(tool.command, (input ?? {}) as Record<string, unknown>)
        let appStarted: AppStart | null = null
        try {
            checkArity(tool.command, args)
            const { connection, started } = await deps.connect(deps.flavor, true)
            appStarted = started
            connection.client = 'mcp'
            try {
                const output = await tool.command.run(connection, args, values)
                const answer = envelope({ ok: true, data: output.data, appStarted })
                if (output.image) answer.content.push(await imageBlock(output.image))
                return answer
            } finally {
                connection.close()
            }
        } catch (err) {
            return envelope({ ok: false, error: errorBody(failureOf(err)), appStarted })
        }
    }

    async function result(method: string, params: Record<string, unknown>): Promise<unknown> {
        switch (method) {
            case 'initialize': {
                const asked = params.protocolVersion
                const instructions = await deps.notice?.()
                const protocolVersion =
                    typeof asked === 'string' && PROTOCOL_VERSIONS.includes(asked)
                        ? asked
                        : PROTOCOL_VERSIONS[0]
                return {
                    protocolVersion,
                    capabilities: { tools: {} },
                    serverInfo: { name: 'two-weeks', version: deps.version },
                    ...(instructions ? { instructions } : {}),
                }
            }
            case 'ping':
                return {}
            case 'tools/list':
                return {
                    tools: tools.map(({ name, description, inputSchema }) => ({
                        name,
                        description,
                        inputSchema,
                    })),
                }
            case 'tools/call': {
                const tool = byName.get(String(params.name))
                if (!tool) throw new RpcFault(-32602, `Unknown tool: ${String(params.name)}`)
                return callTool(tool, params.arguments)
            }
            default:
                throw new RpcFault(-32601, `Method not found: ${method}`)
        }
    }

    return async (message: unknown): Promise<object | null> => {
        const request = message as JsonRpc
        const isRequest = request?.id !== undefined && request.id !== null
        if (typeof request?.method !== 'string') {
            return isRequest ? fault(request.id!, -32600, 'Invalid request') : null
        }
        // Notifications (initialized, cancelled) need no answer.
        if (!isRequest) return null
        try {
            const params = (request.params ?? {}) as Record<string, unknown>
            return { jsonrpc: '2.0', id: request.id, result: await result(request.method, params) }
        } catch (err) {
            if (err instanceof RpcFault) return fault(request.id!, err.code, err.message)
            return fault(request.id!, -32603, err instanceof Error ? err.message : String(err))
        }
    }
}

class RpcFault extends Error {
    constructor(
        readonly code: number,
        message: string,
    ) {
        super(message)
    }
}

function fault(id: string | number | null, code: number, message: string) {
    return { jsonrpc: '2.0', id, error: { code, message } }
}

async function imageBlock(file: string): Promise<Block> {
    return { type: 'image', data: await readFile(file, 'base64'), mimeType: 'image/png' }
}

function envelope(body: { ok: boolean } & Record<string, unknown>): ToolResult {
    return {
        content: [{ type: 'text', text: JSON.stringify(body, null, 2) }],
        ...(body.ok ? {} : { isError: true }),
    }
}

/** Serves newline-delimited JSON-RPC until `input` ends. */
export async function serveMcp(deps: McpDeps, input: Readable, output: Writable): Promise<void> {
    const handle = createMcpHandler(deps)
    const inFlight = new Set<Promise<void>>()
    const send = (response: object | null) => {
        if (response) output.write(`${JSON.stringify(response)}\n`)
    }
    // Holds back a character split across chunks.
    const decoder = new StringDecoder('utf8')
    let buffered = ''
    for await (const chunk of input) {
        buffered += typeof chunk === 'string' ? chunk : decoder.write(chunk as Buffer)
        let newline: number
        while ((newline = buffered.indexOf('\n')) >= 0) {
            const line = buffered.slice(0, newline).trim()
            buffered = buffered.slice(newline + 1)
            if (!line) continue
            let message: unknown
            try {
                message = JSON.parse(line)
            } catch {
                send(fault(null, -32700, 'Parse error'))
                continue
            }
            // Calls run side by side; each answer carries its request's id.
            const work = handle(message).then(send)
            inFlight.add(work)
            void work.finally(() => inFlight.delete(work))
        }
    }
    await Promise.all(inFlight)
}
