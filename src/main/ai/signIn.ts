// The provider sign-ins the app runs for the user (sc-391), at most one per provider. Split
// into start and finish so the renderer gets the page's url before the user has finished.
import type { AiSignIn } from './provider'
import { onAiShutdown } from './aiTask'
import { aiProviderById } from './providers'
import { AppError } from '../handlers/shared'
import type { AiSignInStart } from '../../shared/ai'
import { usageProvider } from '../telemetry/events'
import { track } from '../telemetry/telemetry'

const running = new Map<string, AiSignIn>()
// Bumped by every start, cancel and quit, so a start still finding the CLI knows it was overtaken.
const generations = new Map<string, number>()
// Providers whose sign-in the user hasn't finished or cancelled, so each counts once as either.
const pending = new Set<string>()

function nextGeneration(providerId: string): number {
    const generation = (generations.get(providerId) ?? 0) + 1
    generations.set(providerId, generation)
    return generation
}

function signInFor(providerId: string): AiSignIn {
    const signIn = running.get(providerId)
    if (!signIn) throw new AppError('errors.ai.signIn.notRunning')
    return signIn
}

/** Starts the provider's sign-in, replacing one already running, and returns its page. */
export async function StartAiSignIn(providerId: string): Promise<AiSignInStart> {
    const provider = aiProviderById(providerId)
    if (!provider.signIn) {
        throw new AppError('errors.ai.signIn.notSupported', { provider: provider.label })
    }
    running.get(providerId)?.cancel()
    pending.add(providerId)
    const generation = nextGeneration(providerId)
    const signIn = await provider.signIn()
    // A later start, a cancel or a quit came while this one was finding the CLI.
    if (generations.get(providerId) !== generation) {
        signIn.cancel()
        // The card ignores an overtaken start's answer.
        return { url: null, takesCode: false, opensPage: true }
    }
    // Kept after it ends, so a finish asked for after a quick exit still gets its result.
    running.set(providerId, signIn)
    return { url: await signIn.url, takesCode: signIn.takesCode, opensPage: signIn.opensPage }
}

/** Resolves once signed in; throws with the CLI's reason when the sign-in fails. */
export async function FinishAiSignIn(providerId: string): Promise<void> {
    const signIn = signInFor(providerId)
    const generation = generations.get(providerId)
    const provider = usageProvider(providerId)
    try {
        await signIn.done
        pending.delete(providerId)
        track('ai sign in', { provider, outcome: 'success' })
    } catch (err) {
        // A cancel, quit or later start ended it, which counts as that, not a failure.
        if (generations.get(providerId) === generation) {
            pending.delete(providerId)
            track('ai sign in', { provider, outcome: 'failed' })
        }
        // Already worded by the app
        if (err instanceof AppError) throw err
        const reason = (err as Error).message.replace(/^Login failed:\s*/i, '')
        throw new AppError('errors.ai.signIn.failed', { reason })
    }
}

export function SendAiSignInCode(providerId: string, code: string): Promise<void> {
    // In a then, so a throw reaches the caller as a rejection.
    return Promise.resolve().then(() => {
        if (typeof code !== 'string' || !code.trim()) throw new AppError('errors.ai.signIn.noCode')
        signInFor(providerId).sendCode(code)
    })
}

export function CancelAiSignIn(providerId: string): Promise<void> {
    nextGeneration(providerId)
    running.get(providerId)?.cancel()
    if (pending.delete(providerId)) {
        track('ai sign in', { provider: usageProvider(providerId), outcome: 'cancelled' })
    }
    return Promise.resolve()
}

// On quit, so no login process outlives the app.
onAiShutdown(() => {
    for (const providerId of generations.keys()) nextGeneration(providerId)
    for (const signIn of running.values()) signIn.cancel()
    pending.clear()
})
