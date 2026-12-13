// The phase order main.ts and the idle quit rely on: when a window may open, which quit
// flushes history, and which instance records its exit.
import { describe, expect, it } from 'vitest'
import { createLifecycle } from '../../../src/main/app/lifecycle'

function running() {
    const lifecycle = createLifecycle({ windowWanted: false })
    lifecycle.finishBoot()
    return lifecycle
}

describe('the window', () => {
    it('waits for boot to finish, then opens if a window was wanted at launch', () => {
        const lifecycle = createLifecycle({ windowWanted: true })
        expect(lifecycle.requestWindow()).toBe(false)
        expect(lifecycle.finishBoot()).toBe(true)
        expect(lifecycle.phase()).toEqual({ name: 'running' })
    })

    it('stays closed after a headless boot nobody asked a window of', () => {
        expect(createLifecycle({ windowWanted: false }).finishBoot()).toBe(false)
    })

    it('opens at the end of a headless boot when one is asked for during it', () => {
        const lifecycle = createLifecycle({ windowWanted: false })
        expect(lifecycle.requestWindow()).toBe(false)
        expect(lifecycle.finishBoot()).toBe(true)
    })

    it('opens straight away while running', () => {
        expect(running().requestWindow()).toBe(true)
    })

    it('stays closed once a quit has begun', () => {
        const lifecycle = running()
        lifecycle.beginQuit('quit')
        expect(lifecycle.requestWindow()).toBe(false)
        lifecycle.finishQuit()
        expect(lifecycle.requestWindow()).toBe(false)
    })

    it('finishes boot only once', () => {
        const lifecycle = createLifecycle({ windowWanted: true })
        lifecycle.finishBoot()
        expect(lifecycle.finishBoot()).toBe(false)
    })
})

describe('quitting', () => {
    it('lets only the quit that leaves running flush history', () => {
        const lifecycle = running()
        expect(lifecycle.beginQuit('quit')).toBe(true)
        expect(lifecycle.phase()).toEqual({ name: 'flushing', reason: 'quit' })
        expect(lifecycle.beginQuit('quit')).toBe(false)
    })

    it('flushes nothing and records no exit while booting', () => {
        const lifecycle = createLifecycle({ windowWanted: true })
        expect(lifecycle.beginQuit('quit')).toBe(false)
        expect(lifecycle.finishQuit()).toBeNull()
        expect(lifecycle.phase().name).toBe('booting')
    })

    it('records the reason the quit began with, once', () => {
        const lifecycle = running()
        lifecycle.beginQuit('idle')
        expect(lifecycle.beginQuit('quit')).toBe(false)
        expect(lifecycle.finishQuit()).toBe('idle')
        expect(lifecycle.phase()).toEqual({ name: 'quitting' })
        expect(lifecycle.finishQuit()).toBeNull()
    })

    it('goes back to running when kept unsaved work stops the quit', () => {
        const lifecycle = running()
        lifecycle.beginQuit('quit')
        lifecycle.cancelQuit()
        expect(lifecycle.isRunning()).toBe(true)
        expect(lifecycle.requestWindow()).toBe(true)
        expect(lifecycle.beginQuit('quit')).toBe(true)
    })

    it('ignores a kept window once will-quit is closing the database', () => {
        const lifecycle = running()
        lifecycle.finishQuit()
        lifecycle.cancelQuit()
        expect(lifecycle.isQuitting()).toBe(true)
    })

    it('records a plain quit when will-quit comes without a before-quit', () => {
        expect(running().finishQuit()).toBe('quit')
    })
})
