// Guards the fake window.api: it must mirror the contract exactly, or store
// tests built on it would pass against an API the app does not have.
import { describe, expect, it, vi } from 'vitest'
import { apiChannels, eventChannels } from '../../../src/shared/ipcContract'
import { fakeApi } from './api'
import { buildCompany } from './models'

describe('fakeApi', () => {
    it('has a mock for every api channel', () => {
        const api: Record<string, unknown> = fakeApi()
        for (const method of Object.keys(apiChannels)) {
            expect(vi.isMockFunction(api[method]), method).toBe(true)
        }
    })

    it('has a subscribe mock for every event channel', () => {
        const api: Record<string, unknown> = fakeApi()
        for (const method of Object.keys(eventChannels)) {
            expect(vi.isMockFunction(api[method]), method).toBe(true)
        }
    })

    it('installs itself on window.api', async () => {
        const api = fakeApi()
        const company = buildCompany()
        api.getAllCompanies.mockResolvedValue([company])
        await expect(window.api.getAllCompanies()).resolves.toEqual([company])
    })

    it('starts every call with fresh mocks', () => {
        fakeApi().getAllCompanies.mockResolvedValue([])
        const next = fakeApi()
        expect(next.getAllCompanies()).toBeUndefined()
        expect(window.api).toBe(next)
    })

    it('delivers emitted events to a subscribed listener', () => {
        const api = fakeApi()
        const listener = vi.fn()
        api.onInterviewEvent(listener)
        const event = { type: 'ended', sessionId: 's1' } as const
        api.emit('onInterviewEvent', event)
        expect(listener).toHaveBeenCalledExactlyOnceWith(event)
    })

    it('stops delivering to a listener once it unsubscribes', () => {
        const api = fakeApi()
        const listener = vi.fn()
        const unsubscribe = api.onInterviewEvent(listener)
        unsubscribe()
        api.emit('onInterviewEvent', { type: 'ended', sessionId: 's1' })
        expect(listener).not.toHaveBeenCalled()
    })
})
