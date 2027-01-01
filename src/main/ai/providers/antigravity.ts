// The Antigravity CLI (`agy`) as an AiProvider. It has no system prompt or tool
// flags, so each session's empty temp cwd holds a workspace agent: the prompt as
// its body and its tool list. Removed when the CLI exits.
import { execFile } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { AgySession, findAgy } from '../agyCli'
import { cliText, type AiProvider, type AiSession } from '../provider'
import { startInScratchDir } from './scratchDir'
import { AppError } from '../../handlers/shared'
import { modelOrDefault, type AiEffort, type AiModelInfo } from '../../../shared/ai'

const AUTH_ERROR = /unauthenticated|not (signed|logged) in|sign in|log ?in|\b401\b|credentials/i

export const AGY_NOT_FOUND = 'errors.ai.antigravity.notFound'

const AGENT = 'two-weeks'
const COMMAND_TIMEOUT_MS = 15_000
const VERSION_TIMEOUT_MS = 5000

// Gemini comes as one id per thinking level; the app shows one model and picks
// the id from the effort setting.
const LEVELS = ['low', 'medium', 'high', 'xhigh'] as const
type Level = (typeof LEVELS)[number]
const VARIANT = /^(.+)-(low|medium|high|xhigh)$/

// "Max" is the most the model can do, so it asks for agy's top level (as on Codex).
const WANTED: Record<AiEffort, Level> = {
    low: 'low',
    medium: 'medium',
    high: 'high',
    max: 'xhigh',
}

type Listing = [id: string, label: string][]

type AgyModel = AiModelInfo & { variants: Partial<Record<Level, string>> }

/** Folds `<base>-low|medium|high|xhigh` ids into one model when more than one level exists. */
export function modelsFromListing(listing: Listing): AgyModel[] {
    const groups = new Map<string, { label: string; variants: Partial<Record<Level, string>> }>()
    for (const [id, label] of listing) {
        const [, base, level] = VARIANT.exec(id) ?? []
        if (!base || !level) continue
        const group = groups.get(base) ?? {
            label: label.replace(/\s*\((low|medium|high|xhigh)\)$/i, ''),
            variants: {},
        }
        group.variants[level as Level] = id
        groups.set(base, group)
    }
    const models: AgyModel[] = []
    const added = new Set<string>()
    for (const [id, label] of listing) {
        const base = VARIANT.exec(id)?.[1]
        const group = base ? groups.get(base) : undefined
        if (base && group && Object.keys(group.variants).length > 1) {
            if (added.has(base)) continue
            added.add(base)
            models.push({
                id: base,
                label: group.label,
                supportsEffort: true,
                variants: group.variants,
            })
        } else {
            models.push({ id, label, supportsEffort: false, variants: {} })
        }
    }
    return models
}

/** The id to run: the variant closest to `effort`, or the model itself. */
export function concreteModel(model: AgyModel, effort: AiEffort): string {
    if (!model.supportsEffort) return model.id
    const wanted = LEVELS.indexOf(WANTED[effort])
    const byDistance = [...LEVELS].sort(
        (a, b) => Math.abs(LEVELS.indexOf(a) - wanted) - Math.abs(LEVELS.indexOf(b) - wanted),
    )
    return model.variants[byDistance.find((level) => model.variants[level])!]!
}

export function parseModelListing(stdout: string): Listing {
    return stdout
        .split(/\r?\n/)
        .map((line) => line.split('\t').map((part) => part.trim()))
        .filter((parts): parts is [string, string] => Boolean(parts[0] && parts[1]))
}

export const AGY_MODELS_FAILED = 'errors.ai.antigravity.modelsFailed'

// The default while agy lists it, and what shows before the first listing.
const PREFERRED_MODEL = 'gemini-3.8-flash'
let lastListing: AgyModel[] = []
let cachedModels: Promise<AgyModel[]> | null = null

/** agy's models change with each Gemini release, so once listed the default is always one of them. */
const defaultModel = () => modelOrDefault(lastListing, null, PREFERRED_MODEL)

/** Asked once per run; a failed listing is reported and not cached, so a retry asks again. */
function listModels(): Promise<AgyModel[]> {
    const command = findAgy()
    if (!command) return Promise.reject(new AppError(AGY_NOT_FOUND))
    cachedModels ??= promisify(execFile)(command.command, [...command.prefixArgs, 'models'], {
        timeout: COMMAND_TIMEOUT_MS,
        windowsHide: true,
    }).then(({ stdout }) => {
        const listing = parseModelListing(stdout)
        if (!listing.length) throw new Error('empty model listing')
        lastListing = modelsFromListing(listing)
        return lastListing
    })
    return cachedModels.catch((err: unknown) => {
        cachedModels = null
        console.warn('[ai] agy models failed:', err)
        throw new AppError(AGY_MODELS_FAILED)
    })
}

// search_web also reads URLs; with only it agy offers no shell or file tools (docs/ai.md).
const WEB_TOOLS = ['search_web']

function agentFile(systemPrompt: string, web: boolean) {
    const [description, tools] = web
        ? ['A conversation with web search only.', WEB_TOOLS]
        : ['A conversation with no tools.', []]
    return [
        '---',
        `name: ${AGENT}`,
        `description: ${description}`,
        `tools: [${tools.join(', ')}]`,
        'subagent: false',
        '---',
        systemPrompt,
        '',
    ].join('\n')
}

export const antigravityProvider: AiProvider = {
    id: 'antigravity',
    label: 'Antigravity',
    installUrl: 'https://antigravity.google/download',
    // No folder tools: agy can't be shown to hold its file tools to one folder, and its agent file would have to sit in it.
    capabilities: {
        effort: true,
        webTools: true,
        webToolsOnly: true,
        folderTools: false,
        toolFreeRun: true,
        maxContextTokens: 128_000,
    },
    get defaultModel() {
        return defaultModel()
    },
    get smallModel() {
        return defaultModel()
    },
    get writingModel() {
        return defaultModel()
    },

    async detect() {
        const command = findAgy()
        if (!command) return { installed: false, version: null }
        try {
            const { stdout } = await promisify(execFile)(
                command.command,
                [...command.prefixArgs, '--version'],
                {
                    timeout: VERSION_TIMEOUT_MS,
                    windowsHide: true,
                },
            )
            return { installed: true, version: stdout.trim().split(/\s/)[0] || null }
        } catch {
            return { installed: true, version: null }
        }
    },

    models: async () =>
        (await listModels()).map(({ id, label, supportsEffort, variants }) => ({
            id,
            label,
            supportsEffort,
            ...(supportsEffort && { variantIds: Object.values(variants) }),
        })),

    async startSession(options, handlers): Promise<AiSession> {
        const command = findAgy()
        if (!command) throw new AppError(AGY_NOT_FOUND)
        const model = (await listModels()).find((m) => m.id === options.model)
        if (!model) throw new AppError('errors.ai.providers.unknownModel')
        return startInScratchDir(handlers, async (workDir, wrapped) => {
            const agentsDir = path.join(workDir, '.agents', 'agents')
            await mkdir(agentsDir, { recursive: true })
            await writeFile(
                path.join(agentsDir, `${AGENT}.md`),
                agentFile(options.systemPrompt, options.tools === 'web'),
                'utf8',
            )
            return new AgySession(
                command,
                { model: concreteModel(model, options.effort), agent: AGENT, cwd: workDir },
                wrapped,
            )
        })
    },

    describeError(message, retry, worded) {
        if (message && AUTH_ERROR.test(message)) {
            return { key: `errors.ai.antigravity.signedOut.${retry}` }
        }
        if (worded) return worded
        return message === null ? { key: 'errors.ai.provider.modelError' } : cliText(message)
    },
}
