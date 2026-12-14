// An application's pros and cons. Soft delete, restore and payload columns are covered for
// every entity in lifecycle.test.ts.
import { afterEach, describe, expect, it } from 'vitest'
import { CreateApplicationProCon } from '../../../src/main/handlers/applicationProConHandler'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { setupTestDb } from '../helpers/db'
import { makeApplicationTracker } from '../helpers/factories'
import { recordUsage } from '../helpers/usage'

setupTestDb()
// A failed assertion mustn't leave consent and a fake adapter on for later tests.
afterEach(() => initTelemetry({ crash: null, usage: null }))

describe('pro or con added usage', () => {
    it('reports which side was added, and not its title or notes', async () => {
        const usage = recordUsage()
        const { id: applicationTrackerId } = await makeApplicationTracker()
        for (const side of ['pro', 'con'] as const) {
            await CreateApplicationProCon({
                applicationTrackerId,
                side,
                title: 'Remote',
                notes: 'Fully remote team',
                weight: 3,
            })
        }
        expect(usage.named('pro or con added')).toEqual([
            { side: 'pro', origin: 'app' },
            { side: 'con', origin: 'app' },
        ])
    })

    it('reports nothing for one refused', async () => {
        const usage = recordUsage()
        const { id: applicationTrackerId } = await makeApplicationTracker()
        await expect(
            CreateApplicationProCon({
                applicationTrackerId,
                side: 'pro',
                title: '',
                notes: null,
                weight: 3,
            }),
        ).rejects.toThrow()
        expect(usage.sent()).toEqual([])
    })
})
