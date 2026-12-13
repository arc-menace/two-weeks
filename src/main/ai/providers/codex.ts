// The Codex CLI as an AiProvider. Each session's temp folder holds the system prompt file
// beside an empty cwd, and is removed when the CLI exits. Models and the sign-in check come from a
// short-lived app-server, since Codex has no plain command for either.
import { execFile } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { CodexSession, codexQuery, codexSignedIn, findCodex, startCodexSignIn } from '../codexCli'
import { cliText, type AiProvider, type AiSession } from '../provider'
import { startInScratchDir } from './scratchDir'
import { AppError } from '../../handlers/shared'
import type { AiEffort, AiModelInfo } from '../../../shared/ai'

export const CODEX_NOT_FOUND = 'errors.ai.codex.notFound'
export const CODEX_MODELS_FAILED = 'errors.ai.codex.modelsFailed'

const AUTH_ERROR = /unauthorized|not signed in|not logged in|\b401\b|codex login/i
const TAGGED = /^\[(\w+)\] ([\s\S]*)$/

/** The regex only for untagged text, so a tagged limit or overload mentioning a login keeps its own wording. */
function isAuthError(message: string): boolean {
    const kind = TAGGED.exec(message)?.[1]
    return kind === 'unauthorized' || (!kind && AUTH_ERROR.test(message))
}

// Codex's levels, least to most; the app's `max` asks for the most the model has.
const CODEX_EFFORTS = ['minimal', 'low', 'medium', 'high', 'xhigh'] as const
const WANTED: Record<AiEffort, (typeof CODEX_EFFORTS)[number]> = {
    low: 'low',
    medium: 'medium',
    high: 'high',
    max: 'xhigh',
}

const VERSION_TIMEOUT_MS = 5000
const MAX_MODEL_PAGES = 5

export type CodexModel = AiModelInfo & { efforts: string[]; isDefault: boolean }

/** The model list's entries as the app keeps them; one it can't read is skipped. */
export function modelsFromListing(entries: unknown[]): CodexModel[] {
    return entries.flatMap((raw): CodexModel[] => {
        const entry = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>
        const id = typeof entry.id === 'string' ? entry.id : entry.model
        if (typeof id !== 'string' || !id) return []
        const efforts = (
            Array.isArray(entry.supportedReasoningEfforts) ? entry.supportedReasoningEfforts : []
        )
            .map((e: unknown) =>
                typeof e === 'string' ? e : (e as { reasoningEffort?: unknown })?.reasoningEffort,
            )
            .filter((e): e is string => typeof e === 'string')
        return [
            {
                id,
                label:
                    typeof entry.displayName === 'string' && entry.displayName
                        ? entry.displayName
                        : id,
                supportsEffort: efforts.length > 1,
                efforts,
                isDefault: entry.isDefault === true,
            },
        ]
    })
}

/** The model's level nearest the one asked for, or null for a model with none. */
export function codexEffort(model: Pick<CodexModel, 'efforts'>, effort: AiEffort): string | null {
    const known = model.efforts.filter((e) => (CODEX_EFFORTS as readonly string[]).includes(e))
    if (!known.length) return model.efforts[0] ?? null
    const rank = (e: string) => (CODEX_EFFORTS as readonly string[]).indexOf(e)
    const wanted = rank(WANTED[effort])
    return known.reduce((best, e) =>
        Math.abs(rank(e) - wanted) < Math.abs(rank(best) - wanted) ? e : best,
    )
}

// Shown only before the first listing; any session checks the model against the listing first.
const FALLBACK_MODEL = 'gpt-5-codex'
let lastListing: CodexModel[] = []
let cachedModels: Promise<CodexModel[]> | null = null

/** Asked once per run; a failed listing is reported and not cached, so a retry asks again. */
async function listModels(): Promise<CodexModel[]> {
    const command = await findCodex()
    if (!command) throw new AppError(CODEX_NOT_FOUND)
    cachedModels ??= codexQuery(command, async (request) => {
        const entries: unknown[] = []
        let cursor: string | null = null
        for (let page = 0; page < MAX_MODEL_PAGES; page++) {
            const result: { data?: unknown; nextCursor?: unknown } = await request(
                'model/list',
                cursor ? { cursor } : {},
            )
            if (Array.isArray(result?.data)) entries.push(...(result.data as unknown[]))
            cursor = typeof result?.nextCursor === 'string' ? result.nextCursor : null
            if (!cursor) break
        }
        const models = modelsFromListing(entries)
        if (!models.length) throw new Error('empty model listing')
        lastListing = models
        return models
    })
    return cachedModels.catch((err: unknown) => {
        cachedModels = null
        console.warn('[ai] codex models failed:', err)
        throw new AppError(CODEX_MODELS_FAILED)
    })
}

/** Codex's models change with each release, so the defaults come from its listing once read. */
function listed(pick: (models: CodexModel[]) => CodexModel | undefined): string {
    return pick(lastListing)?.id ?? FALLBACK_MODEL
}

const defaultModel = (models: CodexModel[]) => models.find((m) => m.isDefault) ?? models[0]
/** Codex's small models, by name since the listing doesn't say. */
const isMini = (id: string) => /mini/i.test(id)

export const codexProvider: AiProvider = {
    id: 'codex',
    label: 'Codex',
    installUrl: 'https://developers.openai.com/codex/cli',
    // Web search is live search with the rest turned off, unproven (webToolsOnly); no folder tools until shown.
    capabilities: {
        effort: true,
        webTools: true,
        webToolsOnly: false,
        folderTools: false,
        toolFreeRun: true,
        maxContextTokens: 200_000,
    },
    get defaultModel() {
        return listed(defaultModel)
    },
    get smallModel() {
        return listed((models) => models.find((m) => isMini(m.id)) ?? defaultModel(models))
    },
    get writingModel() {
        return listed(defaultModel)
    },

    async detect() {
        const command = await findCodex()
        if (!command) return { installed: false, version: null }
        try {
            const { stdout } = await promisify(execFile)(
                command.command,
                [...command.prefixArgs, '--version'],
                { timeout: VERSION_TIMEOUT_MS, windowsHide: true, env: command.env },
            )
            // "codex-cli 0.98.0"
            const version = stdout
                .trim()
                .split(/\s+/)
                .find((part) => /^\d/.test(part))
            return { installed: true, version: version ?? null }
        } catch {
            return { installed: true, version: null }
        }
    },

    async signedIn() {
        const command = await findCodex()
        if (!command) return null
        return codexSignedIn(command).catch((err: unknown) => {
            console.warn('[ai] codex account check failed:', err)
            return null
        })
    },

    async signIn() {
        const command = await findCodex()
        if (!command) throw new AppError(CODEX_NOT_FOUND)
        return startCodexSignIn(command)
    },

    async models() {
        return (await listModels()).map(({ id, label, supportsEffort }) => ({
            id,
            label,
            supportsEffort,
            ...(isMini(id) && { limited: true as const }),
        }))
    },

    async startSession(options, handlers): Promise<AiSession> {
        const command = await findCodex()
        if (!command) throw new AppError(CODEX_NOT_FOUND)
        const model = (await listModels()).find((m) => m.id === options.model)
        if (!model) throw new AppError('errors.ai.providers.unknownModel')
        return startInScratchDir(handlers, async (workDir, wrapped) => {
            // The prompt beside the cwd, not in it, so the cwd Codex sees is empty.
            const cwd = path.join(workDir, 'work')
            await mkdir(cwd)
            const instructionsFile = path.join(workDir, 'system-prompt.md')
            await writeFile(instructionsFile, `${options.systemPrompt}\n`, 'utf8')
            return new CodexSession(
                command,
                {
                    model: model.id,
                    effort: codexEffort(model, options.effort),
                    instructionsFile,
                    cwd,
                    webSearch: options.tools === 'web',
                },
                wrapped,
            )
        })
    },

    isSignInError: isAuthError,

    describeError(message, retry, worded) {
        const [, kind, text = message] = (message && TAGGED.exec(message)) || []
        if (message && isAuthError(message)) {
            return { key: `errors.ai.codex.signedOut.${retry}` }
        }
        if (kind === 'usageLimitExceeded')
            return { key: 'errors.ai.codex.usageLimit', params: { detail: text! } }
        if (kind === 'serverOverloaded') return { key: 'errors.ai.codex.overloaded' }
        if (kind === 'contextWindowExceeded') return { key: 'errors.ai.codex.contextFull' }
        if (worded) return worded
        return text ? cliText(text) : { key: 'errors.ai.provider.modelError' }
    },
}
