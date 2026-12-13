// The guard is module state, so every test releases what it sets.
import { describe, expect, it, vi } from 'vitest'
import { confirmLeave, setLeaveGuard } from '../../../src/composables/leaveGuard'

describe('leaveGuard', () => {
    it('lets a change through when no page has a guard', async () => {
        await expect(confirmLeave()).resolves.toBe(true)
    })

    it.each([true, false])("returns the guard's answer (%s)", async (answer) => {
        const release = setLeaveGuard(() => Promise.resolve(answer))
        await expect(confirmLeave()).resolves.toBe(answer)
        release()
    })

    it('stops asking once released', async () => {
        const guard = vi.fn(() => Promise.resolve(false))
        setLeaveGuard(guard)()

        await expect(confirmLeave()).resolves.toBe(true)
        expect(guard).not.toHaveBeenCalled()
    })

    it('keeps a newer guard when an older one is released', async () => {
        const releaseOld = setLeaveGuard(() => Promise.resolve(true))
        const releaseNew = setLeaveGuard(() => Promise.resolve(false))

        releaseOld()

        await expect(confirmLeave()).resolves.toBe(false)
        releaseNew()
    })
})
