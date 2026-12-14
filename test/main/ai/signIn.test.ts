// The app's provider sign-ins (sc-391): one per provider, start then finish, and how a failure
// reaches the user. Runs on a fake provider whose sign-in the test settles by hand.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AiSignIn } from '../../../src/main/ai/provider'
import { registerAiProvider } from '../../../src/main/ai/providers'
import { claudeProvider } from '../../../src/main/ai/providers/claude'
import {
    CancelAiSignIn,
    FinishAiSignIn,
    SendAiSignInCode,
    StartAiSignIn,
} from '../../../src/main/ai/signIn'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import { FakeProvider } from './fakeProvider'
import { recordUsage } from '../helpers/usage'

type ManualSignIn = AiSignIn & {
    codes: string[]
    cancelled: boolean
    succeed(): void
    fail(message: string): void
}

function manualSignIn(url: string | null = 'https://example.com/sign-in'): ManualSignIn {
    let resolve!: () => void
    let reject!: (err: Error) => void
    const done = new Promise<void>((res, rej) => ((resolve = res), (reject = rej)))
    done.catch(() => {})
    const signIn: ManualSignIn = {
        url: Promise.resolve(url),
        done,
        takesCode: true,
        opensPage: true,
        codes: [],
        cancelled: false,
        sendCode: (code) => signIn.codes.push(code),
        cancel: () => {
            signIn.cancelled = true
            reject(new Error('Sign-in cancelled.'))
        },
        succeed: () => resolve(),
        fail: (message) => reject(new Error(message)),
    }
    return signIn
}

/** Makes the provider's next sign-in wait, as finding the CLI can, until resolve is called. */
function deferredSignIn() {
    const signIn = manualSignIn()
    let resolve!: () => void
    const found = new Promise<void>((res) => (resolve = res))
    nextSignIn = found.then(() => signIn)
    return { signIn, resolve }
}

let provider: FakeProvider
let nextSignIn: Promise<AiSignIn> | null
let started: ManualSignIn[]
// Indexed reads are possibly undefined here; every test starts the ones it reads.
const run = (index: number) => started[index]!

beforeEach(() => {
    started = []
    nextSignIn = null
    provider = new FakeProvider()
    Object.assign(provider, {
        signIn: () => {
            if (nextSignIn) {
                const deferred = nextSignIn
                nextSignIn = null
                return deferred
            }
            const signIn = manualSignIn()
            started.push(signIn)
            return Promise.resolve(signIn)
        },
    })
    registerAiProvider(provider)
})

afterEach(() => {
    shutdownAi()
    registerAiProvider(claudeProvider)
})

describe('starting and finishing', () => {
    it('returns the page, then finishes once the provider is signed in', async () => {
        expect(await StartAiSignIn(provider.id)).toEqual({
            url: 'https://example.com/sign-in',
            takesCode: true,
            opensPage: true,
        })
        const finished = FinishAiSignIn(provider.id)
        run(0).succeed()
        await expect(finished).resolves.toBeUndefined()
    })

    it('still finishes when the sign-in ended before finish was asked for', async () => {
        await StartAiSignIn(provider.id)
        run(0).succeed()
        await run(0).done
        await expect(FinishAiSignIn(provider.id)).resolves.toBeUndefined()
    })

    it('a second start cancels the first', async () => {
        await StartAiSignIn(provider.id)
        await StartAiSignIn(provider.id)
        expect(run(0).cancelled).toBe(true)
        expect(run(1).cancelled).toBe(false)
    })

    it('two starts at once leave only the later one running', async () => {
        await Promise.all([StartAiSignIn(provider.id), StartAiSignIn(provider.id)])
        expect(started.map((s) => s.cancelled)).toEqual([true, false])
    })

    it('a later start that finds the CLI first still wins', async () => {
        const slow = deferredSignIn()
        const first = StartAiSignIn(provider.id)
        await StartAiSignIn(provider.id)
        slow.resolve()
        expect(await first).toEqual({ url: null, takesCode: false, opensPage: true })
        expect(slow.signIn.cancelled).toBe(true)
        expect(run(0).cancelled).toBe(false)
    })

    it.each([
        ['cancel', () => CancelAiSignIn(provider.id)],
        ['quit', () => Promise.resolve(shutdownAi())],
    ])('a %s while the CLI is being found stops the sign-in once it starts', async (_, stop) => {
        const slow = deferredSignIn()
        const start = StartAiSignIn(provider.id)
        await stop()
        slow.resolve()
        expect(await start).toEqual({ url: null, takesCode: false, opensPage: true })
        expect(slow.signIn.cancelled).toBe(true)
    })

    it('refuses a provider that cannot sign in from the app', async () => {
        const plain = Object.assign(new FakeProvider(), { id: 'plain', label: 'Plain AI' })
        registerAiProvider(plain)
        await expect(StartAiSignIn('plain')).rejects.toThrow(
            "Plain AI can't be signed in from the app.",
        )
    })

    it('cancel and quit stop a running sign-in', async () => {
        await StartAiSignIn(provider.id)
        await CancelAiSignIn(provider.id)
        expect(run(0).cancelled).toBe(true)
        await StartAiSignIn(provider.id)
        shutdownAi()
        expect(run(1).cancelled).toBe(true)
    })
})

describe('failures', () => {
    it("words a failure as couldn't sign in, without the CLI's Login failed prefix", async () => {
        await StartAiSignIn(provider.id)
        run(0).fail('Login failed: network down')
        await expect(FinishAiSignIn(provider.id)).rejects.toThrow("Couldn't sign in: network down")
    })

    it('finish with nothing started says so', async () => {
        const other = Object.assign(new FakeProvider(), {
            id: 'other',
            signIn: () => Promise.resolve(manualSignIn()),
        })
        registerAiProvider(other)
        await expect(FinishAiSignIn('other')).rejects.toThrow('No sign-in is running.')
    })
})

describe('codes', () => {
    it('passes a pasted code to the running sign-in', async () => {
        await StartAiSignIn(provider.id)
        await SendAiSignInCode(provider.id, 'abc#def')
        expect(run(0).codes).toEqual(['abc#def'])
    })

    it('rejects a blank code', async () => {
        await StartAiSignIn(provider.id)
        await expect(SendAiSignInCode(provider.id, '   ')).rejects.toThrow('Paste the code first.')
        expect(run(0).codes).toEqual([])
    })
})

describe('usage (sc-750)', () => {
    const outcomes = (usage: ReturnType<typeof recordUsage>) =>
        usage.named('ai sign in').map((props) => props.outcome)

    it('counts a sign-in that finished as success, for its provider', async () => {
        const usage = recordUsage()
        await StartAiSignIn(provider.id)
        run(0).succeed()
        await FinishAiSignIn(provider.id)
        expect(usage.named('ai sign in')).toEqual([
            { provider: 'claude', outcome: 'success', origin: 'app' },
        ])
    })

    it('counts a sign-in that failed as failed, without its reason', async () => {
        const usage = recordUsage()
        await StartAiSignIn(provider.id)
        run(0).fail('Login failed: network down')
        await expect(FinishAiSignIn(provider.id)).rejects.toThrow()
        expect(usage.named('ai sign in')).toEqual([
            { provider: 'claude', outcome: 'failed', origin: 'app' },
        ])
    })

    it('counts a cancel once, as cancelled rather than failed', async () => {
        const usage = recordUsage()
        await StartAiSignIn(provider.id)
        const finished = FinishAiSignIn(provider.id)
        await CancelAiSignIn(provider.id)
        await CancelAiSignIn(provider.id)
        await expect(finished).rejects.toThrow()
        expect(outcomes(usage)).toEqual(['cancelled'])
    })

    it('counts no cancel once the sign-in has finished', async () => {
        const usage = recordUsage()
        await StartAiSignIn(provider.id)
        run(0).succeed()
        await FinishAiSignIn(provider.id)
        await CancelAiSignIn(provider.id)
        expect(outcomes(usage)).toEqual(['success'])
    })

    it('counts nothing for a sign-in a quit stopped', async () => {
        const usage = recordUsage()
        await StartAiSignIn(provider.id)
        const finished = FinishAiSignIn(provider.id)
        shutdownAi()
        await expect(finished).rejects.toThrow()
        expect(outcomes(usage)).toEqual([])
    })
})
