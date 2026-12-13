// StartInterview's awaits, raced: same-id starts, and a stop before the start finishes.
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initPrompts } from '../../../src/main/ai/prompts'
import { StartInterview, StopInterview } from '../../../src/main/ai/interview'
import { shutdownAi } from '../../../src/main/ai/aiTask'
import type { InterviewStartOptions } from '../../../src/shared/ai'
import { setupTestDb } from '../helpers/db'
import { makeUser } from '../helpers/factories'
import { useFakeProvider } from './fakeProvider'

setupTestDb()
const ai = useFakeProvider()

const ID = '3f0c7a52-9d1e-4b1a-8c55-0a1b2c3d4e5f'
const OPTIONS: InterviewStartOptions = {
    model: 'fake-large',
    effort: 'low',
    target: { kind: 'job', id: null },
    draft: {
        title: '',
        companyName: null,
        startMonth: null,
        endMonth: null,
        current: false,
        description: null,
        tags: [],
    },
}

beforeEach(async () => {
    initPrompts(fileURLToPath(new URL('../../../prompts', import.meta.url)))
    await makeUser({ aiFeaturesEnabled: true })
})

afterEach(() => {
    shutdownAi()
})

describe('StartInterview', () => {
    it('starts only one interview when called twice at once with the same id', async () => {
        const results = await Promise.allSettled([
            StartInterview(ID, OPTIONS, () => {}),
            StartInterview(ID, OPTIONS, () => {}),
        ])
        expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected'])
        expect(ai.sessions).toHaveLength(1)
    })

    it('starts no session when stopped before the start finished', async () => {
        const start = StartInterview(ID, OPTIONS, () => {})
        await StopInterview(ID)
        await expect(start).resolves.toBeUndefined()
        expect(ai.sessions).toHaveLength(0)
    })

    it('stops a session that finished starting after the stop', async () => {
        let release = () => {}
        ai.startGate = new Promise<void>((resolve) => (release = resolve))
        const start = StartInterview(ID, OPTIONS, () => {})
        await vi.waitFor(() => expect(ai.starts).toBe(1))
        await StopInterview(ID)
        release()
        await expect(start).resolves.toBeUndefined()
        expect(ai.last.stopped).toBe(true)
        expect(ai.last.sent).toEqual([])
    })

    it('starts no session when the app quits before the start finished', async () => {
        const start = StartInterview(ID, OPTIONS, () => {})
        shutdownAi()
        await start
        expect(ai.sessions).toHaveLength(0)
    })

    it('frees the id when the session cannot start', async () => {
        ai.startError = new Error('spawn EINVAL')
        await expect(StartInterview(ID, OPTIONS, () => {})).rejects.toThrow('spawn EINVAL')

        ai.startError = null
        await expect(StartInterview(ID, OPTIONS, () => {})).resolves.toBeUndefined()
        expect(ai.sessions).toHaveLength(1)
    })
})
