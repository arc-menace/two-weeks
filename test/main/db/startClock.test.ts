import { describe, expect, it, vi } from 'vitest'
import { newestVersion, startClock } from '../../../src/db/startClock'
import { now, parseHlc } from '../../../src/db/clock'
import { companyTable, contactTable } from '../../../src/db/schema'
import { setupTestDb } from '../helpers/db'
import { makeCompany, makeContact, versionOf } from '../helpers/factories'
import { TEST_DEVICE_ID, useFakeClock } from '../helpers/clock'

setupTestDb()

const T0 = Date.UTC(2030, 0, 1)

describe('startClock', () => {
    it('starts on an empty database', async () => {
        expect(await newestVersion()).toBeNull()
        await startClock(TEST_DEVICE_ID, () => T0)
        expect(now()).toBe(`2030-01-01T00:00:00.000Z-0000-${TEST_DEVICE_ID}`)
    })

    it('resumes after the newest version in any table, with the wall clock set back', async () => {
        const fake = useFakeClock(T0)
        await makeContact()
        fake.set(T0 + 60_000)
        const company = await makeCompany()
        const newest = await versionOf(companyTable, company.id)

        // As after a restart on a laptop whose clock went back a day.
        await startClock(TEST_DEVICE_ID, () => T0 - 86_400_000)
        const contact = await makeContact()

        expect(await versionOf(contactTable, contact.id)).toBe(
            `2030-01-01T00:01:00.000Z-0001-${TEST_DEVICE_ID}`,
        )
        expect((await versionOf(contactTable, contact.id)) > newest).toBe(true)
        expect(parseHlc(newest)!.wall).toBe(T0 + 60_000)
    })

    it('stamps rows with the wall clock when it is ahead of every saved version', async () => {
        useFakeClock(T0)
        await makeCompany()
        await startClock(TEST_DEVICE_ID, () => T0 + 5000)
        const company = await makeCompany()
        expect(await versionOf(companyTable, company.id)).toBe(
            `2030-01-01T00:00:05.000Z-0000-${TEST_DEVICE_ID}`,
        )
    })

    it('ignores the blank version of a row written outside the app', async () => {
        await makeCompany({ version: '' })
        expect(await newestVersion()).toBeNull()
    })
})

it('refuses to stamp before the clock is started', async () => {
    vi.resetModules()
    const fresh = await import('../../../src/db/clock')
    expect(() => fresh.now()).toThrow('clock not started')
})
