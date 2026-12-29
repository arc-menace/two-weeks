// The one door between the app's features and a model (docs/ai.md). A feature names its
// task and gets a session; whether AI is on, which provider, model, thinking level and
// prompt it runs on, how a failed turn is worded and what stops on quit are decided here.
import type { AiRetry, AiSessionHandlers, AiTools, AiTurnEnd } from './provider'
import {
    activeAiProvider,
    AI_STALL_TIMEOUT_MS,
    startAiSession,
    stopAllAiSessions,
    type TrackedAiSession,
} from './providers'
import { taskSystemPrompt } from './taskPrompts'
import { AppError } from '../handlers/shared'
import { GetDeviceSettings, GetUser } from '../handlers/userHandler'
import type { AiEffort } from '../../shared/ai'
import { aiPromptTask, type AiPromptTaskId } from '../../shared/aiPrompts'
import { taskEffort, taskModelId } from '../../shared/aiTaskSettings'
import type { User } from '../../models'
import type { Message } from '../../i18n'
import { usageProvider } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

/** What a task needs beyond its model and thinking level, which are in AI_TASK_SETTINGS. */
type TaskSettings = {
    /** How the user retries, ending a failed turn's message. */
    retry: AiRetry
    /** 'web' is refused on a provider without it; 'folder' just runs without (AiTask.folderTools). */
    tools?: 'web' | 'folder'
    /** The app runs it on its own, so it counts toward MAX_APP_SESSIONS (sc-290). */
    appInitiated?: true
}

/** A new task gets its line here and in AI_TASK_SETTINGS, not a lookup of its own. */
const TASK_SETTINGS: Record<AiPromptTaskId, TaskSettings> = {
    // Its pickers aren't saved settings: the renderer sends them as `pick`.
    'work-experience-interview': { retry: 'startOver' },
    'outside-work-interview': { retry: 'startOver' },
    'education-interview': { retry: 'startOver' },
    'award-interview': { retry: 'startOver' },
    'resume-chat': { retry: 'sendAgain', tools: 'folder' },
    'question-chat': { retry: 'sendAgain' },
    'resume-import': { retry: 'tryAgain' },
    'claim-check': { retry: 'checkAgain' },
    'listing-parse': { retry: 'tryAgain' },
    'company-research': {
        retry: 'tryAgain',
        tools: 'web',
        // A batch runs from a queue long after the click that asked for it.
        appInitiated: true,
    },
    'import-mapping': { retry: 'tryAgain' },
    'import-rewrite': { retry: 'tryAgain' },
}

export type AiTaskOptions = {
    /** The renderer's own pick, for a task whose pickers aren't saved settings. */
    pick?: { model: unknown; effort: AiEffort }
    /** Instruction files this run doesn't use (the interview's review.md on a new job). */
    skipPromptParts?: readonly string[]
    /** The folder a 'folder' task may read, when there is one. */
    folder?: string
}

export type AiTaskTurnEnd = AiTurnEnd & {
    /** What to tell the user about a failed or dropped turn; null when it went fine. */
    error: Message | null
    /** The app can fix `error` by signing the provider in again (sc-391). */
    signIn?: true
}

export type AiTaskHandlers = Omit<AiSessionHandlers, 'onTurnEnd' | 'onExit'> & {
    onTurnEnd: (end: AiTaskTurnEnd) => void
    /** As AiSessionHandlers.onExit, worded; `signIn` as on AiTaskTurnEnd. */
    onExit: (error: Message | null, signIn?: true) => void
}

/** A task cleared to run, with what it will run on. */
export type AiTask = {
    /** The user row the prompt and the features read; the settings come from the device's. */
    user: User
    providerLabel: string
    model: string
    /** The model as the pickers name it. */
    modelLabel: string
    effort: AiEffort
    /** False when the provider or model takes no thinking level, so `effort` goes unused. */
    usesEffort: boolean
    /** The session can read `options.folder`, so the prompt may say so. */
    folderTools: boolean
    /** False on a user-paced provider (a local model), where a job's fixed time limit is dropped. */
    fixedTimeouts: boolean
    /** Reads the task's prompt and starts a session. */
    start(handlers: AiTaskHandlers): Promise<TrackedAiSession>
}

/**
 * Every AI feature starts here. Throws when AI is off or the provider can't do what the
 * task needs; split from `start` so a feature can refuse before its own slow work.
 */
export async function prepareAiTask(
    id: AiPromptTaskId,
    options: AiTaskOptions = {},
): Promise<AiTask> {
    const [user, device] = await Promise.all([GetUser(), GetDeviceSettings()])
    if (!device.aiFeaturesEnabled) throw new AppError('errors.ai.aiTask.aiOff')
    const settings = TASK_SETTINGS[id]
    const provider = activeAiProvider(device)
    if (settings.tools === 'web') {
        if (!device.aiWebSearchEnabled) throw new AppError('errors.ai.aiTask.webSearchOff')
        if (!provider.capabilities.webTools)
            throw new AppError('errors.ai.providers.noWebSearch', { provider: provider.label })
    }
    const models = await provider.models()
    const { pick } = options
    if (pick && !models.some((m) => m.id === pick.model))
        throw new AppError('errors.ai.providers.unknownModel')
    const model = pick ? (pick.model as string) : taskModelId(id, device, models, provider)
    const effort = pick ? pick.effort : taskEffort(id, device)
    const info = models.find((m) => m.id === model)
    const folderTools =
        settings.tools === 'folder' && !!options.folder && provider.capabilities.folderTools
    const stallMs = (await provider.stallTimeoutMs?.()) ?? AI_STALL_TIMEOUT_MS
    const tools: AiTools | undefined =
        settings.tools === 'web' ? 'web' : folderTools ? { folder: options.folder! } : undefined

    return {
        user,
        providerLabel: provider.label,
        model,
        modelLabel: info?.label ?? model,
        effort,
        usesEffort: provider.capabilities.effort && !!info?.supportsEffort,
        folderTools,
        fixedTimeouts: !provider.userPaced,
        start: async (handlers) => {
            const signIn = (message: string | null) =>
                message !== null && provider.isSignInError?.(message) ? true : undefined
            const usage = { task: id, provider: usageProvider(provider.id) }
            // Once a session, so a chat's later failed turns or the exit after one aren't counted
            // again. Company research starts one per company, so its sessions aren't a user's
            // click; it has `company research ended` instead.
            let failedSent = !!settings.appInitiated
            const failed = (
                reason: 'signed-out' | 'stalled' | 'canary-dropped' | 'other',
                detail?: unknown,
            ) => {
                console.error(`[ai] ${id} on ${provider.id} failed (${reason}):`, detail)
                if (failedSent) return
                failedSent = true
                track('ai session failed', { ...usage, reason })
            }
            let session: TrackedAiSession | null = null
            session = await startAiSession(
                provider,
                {
                    model,
                    effort,
                    systemPrompt: await taskSystemPrompt(id, user, options.skipPromptParts),
                    feature: aiPromptTask(id).folder,
                    tools,
                    appInitiated: settings.appInitiated,
                },
                {
                    ...handlers,
                    onTurnEnd: (end) => {
                        const error: Message | null = end.stalled
                            ? stalledMessage(settings.retry, stallMs)
                            : end.isError
                              ? provider.describeError(end.message, settings.retry)
                              : end.noCanary
                                ? { key: 'errors.ai.canary.dropped' }
                                : null
                        const fixable = end.isError && !end.stalled && signIn(end.message)
                        // The same order as `error` above.
                        if (end.stalled) failed('stalled')
                        else if (end.isError) failed(fixable ? 'signed-out' : 'other', end.message)
                        else if (end.noCanary) failed('canary-dropped')
                        handlers.onTurnEnd({ ...end, error, ...(fixable && { signIn: true }) })
                        // A model that dropped the canary has lost its instructions, so nothing carries on here.
                        if (end.noCanary) session?.stop()
                    },
                    // A login that expired can kill the CLI rather than fail a turn, so it's worded the same.
                    onExit: (error, worded) => {
                        // A null error is an exit that was asked for, not a failure.
                        if (error !== null) failed(signIn(error) ? 'signed-out' : 'other', error)
                        handlers.onExit(
                            error === null
                                ? null
                                : provider.describeError(error, settings.retry, worded),
                            signIn(error),
                        )
                    },
                },
                stallMs,
            ).catch((err: unknown) => {
                console.error(`[ai] ${id} on ${provider.id} could not start:`, err)
                throw err
            })
            if (!settings.appInitiated) track('ai session started', usage)
            return session
        },
    }
}

/** A stalled turn's text: the provider said nothing, so there is no reason of its own to give. */
export function stalledMessage(retry: AiRetry, stallMs = AI_STALL_TIMEOUT_MS): Message {
    const minutes = stallMs / 60_000
    return { key: `errors.ai.aiTask.stalled.${retry}`, params: { minutes }, plural: minutes }
}

const shutdownHooks = new Set<() => void>()

/** For what `stopAllAiSessions` can't see: a queue, a conversation still starting, a sign-in. */
export function onAiShutdown(stop: () => void) {
    shutdownHooks.add(stop)
}

/** On quit, so nothing AI outlives the app. */
export function shutdownAi() {
    for (const stop of shutdownHooks) stop()
    stopAllAiSessions()
}
