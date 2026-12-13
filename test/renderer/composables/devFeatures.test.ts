// The Developer features switch's stored value (SET-34).
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Read once at module load, so each test gets a fresh module.
async function load() {
    vi.resetModules()
    return (await import('../../../src/composables/devFeatures')).devFeaturesEnabled
}

beforeEach(() => localStorage.clear())

describe('devFeaturesEnabled', () => {
    // covers SET-34
    it.each([
        ['true', true],
        ['false', false],
    ])('reads a stored %s', async (raw, value) => {
        localStorage.setItem('devFeaturesEnabled', raw)
        expect((await load()).value).toBe(value)
    })

    // covers SET-34
    it.each([null, '"yes"', '{oops'])('falls back to the build default for %s', async (raw) => {
        if (raw !== null) localStorage.setItem('devFeaturesEnabled', raw)
        expect((await load()).value).toBe(import.meta.env.DEV)
    })

    // covers SET-34
    it('saves a change', async () => {
        const enabled = await load()
        enabled.value = !enabled.value
        expect(localStorage.getItem('devFeaturesEnabled')).toBe(String(enabled.value))
    })

    // covers SET-34
    it('still loads and switches when storage throws', async () => {
        const denied = () => {
            throw new Error('denied')
        }
        const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denied)
        const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denied)
        try {
            const enabled = await load()
            expect(enabled.value).toBe(import.meta.env.DEV)
            enabled.value = !enabled.value
            expect(enabled.value).toBe(!import.meta.env.DEV)
            // Proves the throwing storage was the one asked, not a copy the spies missed.
            expect(read).toHaveBeenCalled()
            expect(write).toHaveBeenCalled()
        } finally {
            vi.restoreAllMocks()
        }
    })
})

describe('usePretendNoAiProviders', () => {
    it('follows the session flag and reloads the providers when switched', async () => {
        vi.resetModules()
        const dev = await import('../../../src/composables/devFeatures')
        const userStore = { loadAiProviders: vi.fn(() => Promise.resolve()) }
        const pretend = dev.usePretendNoAiProviders(userStore)
        expect(pretend.value).toBe(false)
        pretend.value = true
        expect(dev.pretendNoAiProviders.value).toBe(true)
        expect(userStore.loadAiProviders).toHaveBeenCalledOnce()
    })
})
