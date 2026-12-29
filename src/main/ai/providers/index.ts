// The provider registry, and where sessions are tracked from start to quit. Features
// don't call this: they go through aiTask.ts, which picks the provider and the settings.
// A new provider is a file in this folder plus one line in PROVIDERS.
import {
    appErrorMessage,
    cliText,
    type AiProvider,
    type AiSession,
    type AiSessionHandlers,
    type AiSessionOptions,
    type AiSessionState,
    type AiUsage,
} from '../provider'
import { antigravityProvider } from './antigravity'
import { claudeProvider } from './claude'
import { codexProvider } from './codex'
import { copilotProvider } from './copilot'
import { localProvider } from './local'
import { AppError } from '../../handlers/shared'
import { CanaryGate } from '../canary'
import { DEFAULT_AI_PROVIDER, type AiProviderInfo } from '../../../shared/ai'
import type { DeviceSettings } from '../../../models'

const PROVIDERS: AiProvider[] = [
    claudeProvider,
    codexProvider,
    antigravityProvider,
    copilotProvider,
    localProvider,
]

const registry = new Map(PROVIDERS.map((p) => [p.id, p]))

/** Tests swap in the fake provider here. Returns the one it replaced. */
export function registerAiProvider(provider: AiProvider): AiProvider | undefined {
    const previous = registry.get(provider.id)
    registry.set(provider.id, provider)
    return previous
}

export function aiProviders(): AiProvider[] {
    return [...registry.values()]
}

export function isAiProviderId(value: unknown): value is string {
    return typeof value === 'string' && registry.has(value)
}

export function aiProviderById(id: string): AiProvider {
    const provider = registry.get(id)
    if (!provider) throw new AppError('errors.ai.providers.unknownProvider')
    return provider
}

/** This machine's provider, or the default when it is unset or gone. */
export function activeAiProvider(device: Pick<DeviceSettings, 'aiProvider'> | null): AiProvider {
    return registry.get(device?.aiProvider ?? '') ?? registry.get(DEFAULT_AI_PROVIDER)!
}

/** Throws unless `model` is one the provider offers. */
export async function checkModel(provider: AiProvider, model: unknown): Promise<string> {
    const models = await provider.models()
    if (!models.some((m) => m.id === model)) throw new AppError('errors.ai.providers.unknownModel')
    return model as string
}

// Each running session's stop, so quitting goes through the same stop a caller would.
const live = new Set<() => void>()
// Sessions not yet closed: `live` lets go at the exit, before the provider's cleanup is done.
const closing = new Set<Promise<void>>()

/** A session that totals the tokens its turns report. */
export interface TrackedAiSession extends AiSession {
    /** Summed over every turn, the one in progress included; null until one reports usage. */
    usage(): AiUsage | null
    /** What it was started with, for the dev trace. */
    readonly systemPrompt: string
    /** The one record of whether the session is over; callers read it rather than keep their own. */
    readonly state: AiSessionState
}

export function addUsage(total: AiUsage | null, more: AiUsage): AiUsage {
    return {
        inputTokens: (total?.inputTokens ?? 0) + more.inputTokens,
        outputTokens: (total?.outputTokens ?? 0) + more.outputTokens,
    }
}

/**
 * Sessions the app may run at once on its own (sc-290): research now, background jobs
 * later. The user's own chats are never refused here; the renderer warns past
 * RECOMMENDED_LIVE_CHATS instead. Research runs one at a time, so this leaves room for one more kind.
 */
export const MAX_APP_SESSIONS = 2

/** App-initiated sessions running or starting, so a burst of starts can't all pass the check. */
let appSessions = 0

export const appSessionCount = () => appSessions

/** Silence after which a turn ends as stalled; any output resets it, so it only catches a hang (sc-230). */
export const AI_STALL_TIMEOUT_MS = 3 * 60_000

/** Every session starts here (from aiTask.ts, never a feature), so quitting can stop them all
 *  and every run's tokens are counted. The total is logged when the session ends. */
export async function startAiSession(
    provider: AiProvider,
    options: AiSessionOptions,
    handlers: AiSessionHandlers,
    stallMs = AI_STALL_TIMEOUT_MS,
): Promise<TrackedAiSession> {
    if (options.tools === 'web' && !provider.capabilities.webTools) {
        throw new AppError('errors.ai.providers.noWebSearch', { provider: provider.label })
    }
    if (typeof options.tools === 'object' && !provider.capabilities.folderTools) {
        throw new AppError('errors.ai.providers.noFolderTools', { provider: provider.label })
    }
    if (options.appInitiated) {
        if (appSessions >= MAX_APP_SESSIONS) {
            throw new AppError('errors.ai.providers.tooManyTasks')
        }
        appSessions++
    }
    let released = !options.appInitiated
    const release = () => {
        if (!released) appSessions--
        released = true
    }
    let session: AiSession | null = null
    let state: AiSessionState = 'running'
    const stop = () => {
        if (state !== 'running') return
        state = 'stopping'
        session?.stop()
    }
    let usage: AiUsage | null = null
    let turnUsage: AiUsage | null = null
    let turns = 0
    // Two gates, since a provider may send the same text both streamed and whole. The trace
    // hears a turn once: the pieces when it streamed, else the whole message.
    let streamed = false
    const deltas = new CanaryGate((kind, text) => handlers.onTraceSpan?.(kind, text))
    const messages = new CanaryGate((kind, text) => {
        if (!streamed) handlers.onTraceSpan?.(kind, text)
    })
    // Turns sent whose end the caller is still owed.
    let pendingTurns = 0
    // Turns ended as stalled whose late output is still to come. A provider answers turns in
    // order, so until those ends arrive, all output is theirs and is dropped.
    let staleTurns = 0
    let watchdog: ReturnType<typeof setTimeout> | undefined
    const disarm = () => clearTimeout(watchdog)
    const rearm = () => {
        disarm()
        if (pendingTurns > 0 && state !== 'exited') watchdog = setTimeout(endStalledTurn, stallMs)
    }
    /** True when either gate saw a reply without the canary; readies both for the next turn. */
    const resetGates = () => {
        const missing = [messages.end(), deltas.end()].includes(true)
        streamed = false
        return missing
    }
    const endStalledTurn = () => {
        pendingTurns--
        staleTurns++
        resetGates()
        handlers.onTurnEnd({ isError: true, message: null, usage: turnUsage, stalled: true })
        // Silent through a whole later turn too: nothing will come, so a fresh session is the way on.
        if (staleTurns > 1) return stop()
        rearm()
    }
    const wrapped: AiSessionHandlers = {
        ...handlers,
        onActivity: rearm,
        onTextDelta: (text) => {
            rearm()
            if (staleTurns) return
            streamed = true
            const passed = deltas.push(text)
            if (passed) handlers.onTextDelta(passed)
        },
        onAssistantText: (text) => {
            rearm()
            if (staleTurns) return
            const passed = messages.push(text)
            if (passed) handlers.onAssistantText(passed)
        },
        onTurnUsage: (current) => {
            rearm()
            turnUsage = current
            // A stale turn's tokens count in the total but not toward the reply the caller is on.
            if (!staleTurns) handlers.onTurnUsage?.(current)
        },
        onTurnEnd: (end) => {
            turns++
            // The end's count is final; a provider that only reports mid-turn falls back on that.
            const final = end.usage ?? turnUsage
            if (final) usage = addUsage(usage, final)
            turnUsage = null
            if (staleTurns) {
                // Its caller was already told; only its tokens still count.
                staleTurns--
                resetGates()
                return rearm()
            }
            pendingTurns = Math.max(0, pendingTurns - 1)
            rearm()
            // Either gate can tell: a turn may come only streamed or only whole.
            const noCanary = resetGates()
            handlers.onTurnEnd(!end.isError && noCanary ? { ...end, noCanary } : end)
        },
        onExit: (error, worded) => {
            state = 'exited'
            release()
            disarm()
            live.delete(stop)
            if (usage) {
                console.info(
                    `[ai] ${options.feature} on ${provider.id}: ${turns} turns, ` +
                        `${usage.inputTokens} input and ${usage.outputTokens} output tokens, model:`,
                    // The user names their own local models.
                    options.model,
                )
            }
            handlers.onExit(error, worded)
        },
    }
    session = await provider.startSession(options, wrapped).catch((err: unknown) => {
        // A session that never started never exits, so its place is given back here.
        release()
        throw err
    })
    // An exit before the start returned has already let go of it. Cast, since TypeScript doesn't
    // see the onExit callback set it during the await.
    if ((state as AiSessionState) !== 'exited') live.add(stop)
    const started = session
    const closed = started.closed
    closing.add(closed)
    void closed.finally(() => closing.delete(closed))
    return {
        send: (text) => {
            started.send(text)
            pendingTurns++
            rearm()
        },
        stop,
        closed,
        usage: () => (turnUsage ? addUsage(usage, turnUsage) : usage),
        systemPrompt: options.systemPrompt,
        get state() {
            return state
        },
    }
}

/** On quit, so no provider process outlives the app. */
export function stopAllAiSessions() {
    for (const stop of live) stop()
}

/** Settles once every session started so far has closed, its scratch folder removed. */
export async function aiSessionsClosed(): Promise<void> {
    await Promise.all(closing)
}

/** A failed listing comes back as its message, so the renderer can say so and offer a retry. */
async function modelsOrError(
    provider: AiProvider,
): Promise<Pick<AiProviderInfo, 'models' | 'modelsError'>> {
    try {
        return { models: await provider.models(), modelsError: null }
    } catch (err) {
        const modelsError =
            err instanceof AppError
                ? appErrorMessage(err)
                : cliText(err instanceof Error ? err.message : String(err))
        return { models: [], modelsError }
    }
}

export async function ListAiProviders(): Promise<AiProviderInfo[]> {
    return Promise.all(
        aiProviders().map(async (p) => {
            const detection = await p.detect()
            return {
                id: p.id,
                label: p.label,
                installUrl: p.installUrl,
                ...detection,
                signedIn: detection.installed && p.signedIn ? await p.signedIn() : null,
                canSignIn: !!p.signIn,
                capabilities: { ...p.capabilities },
                ...(await modelsOrError(p)),
                defaultModel: p.defaultModel,
                smallModel: p.smallModel,
                writingModel: p.writingModel,
            }
        }),
    )
}
