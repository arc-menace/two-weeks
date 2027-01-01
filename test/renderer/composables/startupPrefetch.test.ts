// The other pages' chunks are fetched once the data is in and the splash's logo has stopped moving, in
// whichever order those happen, and never after a start that failed.
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { prefetchAfterStartup, type StartupPhase } from '../../../src/composables/startupPrefetch'

function start() {
    const startup = ref<StartupPhase>('loading')
    const logoRevealed = ref(false)
    const prefetch = vi.fn()
    prefetchAfterStartup(startup, logoRevealed, prefetch)
    return { startup, logoRevealed, prefetch }
}

describe('when the prefetch starts', () => {
    it('waits for the data when the logo is revealed first', () => {
        const { startup, logoRevealed, prefetch } = start()
        logoRevealed.value = true
        expect(prefetch).not.toHaveBeenCalled()
        startup.value = 'revealing'
        expect(prefetch).toHaveBeenCalledOnce()
    })

    it('waits for the logo when the data is in first', () => {
        const { startup, logoRevealed, prefetch } = start()
        startup.value = 'revealing'
        expect(prefetch).not.toHaveBeenCalled()
        logoRevealed.value = true
        expect(prefetch).toHaveBeenCalledOnce()
    })

    it('starts before the splash is over, and not again when it ends', () => {
        const { startup, logoRevealed, prefetch } = start()
        startup.value = 'revealing'
        logoRevealed.value = true
        startup.value = 'ready'
        expect(prefetch).toHaveBeenCalledOnce()
    })
})

describe('a failed start', () => {
    it('prefetches nothing, before or after the logo is revealed', () => {
        const { startup, logoRevealed, prefetch } = start()
        startup.value = 'failed'
        logoRevealed.value = true
        expect(prefetch).not.toHaveBeenCalled()
    })

    it('prefetches nothing when the logo was revealed first', () => {
        const { startup, logoRevealed, prefetch } = start()
        logoRevealed.value = true
        startup.value = 'failed'
        expect(prefetch).not.toHaveBeenCalled()
    })
})
