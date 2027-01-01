// What a closing dialog shows is cleared after its fade, unless it opened again.
import { describe, expect, it, vi } from 'vitest'
import { afterFade } from '../../../src/composables/afterFade'

function fadingDialog() {
    const el = document.createElement('dialog')
    let finish!: () => void
    const finished = new Promise<void>((resolve) => (finish = resolve))
    el.getAnimations = () => [{ finished } as unknown as Animation]
    // jsdom doesn't know :popover-open.
    vi.spyOn(el, 'matches').mockImplementation(() => el.open)
    return { el, finish }
}

const settled = () => new Promise((resolve) => setTimeout(resolve))

describe('afterFade', () => {
    it('clears at once when nothing fades', () => {
        const clear = vi.fn()
        afterFade(document.createElement('dialog'), clear)
        expect(clear).toHaveBeenCalledOnce()
    })

    it('waits for the fade', async () => {
        const { el, finish } = fadingDialog()
        const clear = vi.fn()
        afterFade(el, clear)
        await settled()
        expect(clear).not.toHaveBeenCalled()
        finish()
        await settled()
        expect(clear).toHaveBeenCalledOnce()
    })

    it('keeps what a dialog opened again mid-fade shows', async () => {
        const { el, finish } = fadingDialog()
        const clear = vi.fn()
        afterFade(el, clear)
        el.open = true
        finish()
        await settled()
        expect(clear).not.toHaveBeenCalled()
    })

    it('keeps what a dialog shows when it opened again before its close event', () => {
        const el = document.createElement('dialog')
        el.open = true
        const clear = vi.fn()
        afterFade(el, clear)
        expect(clear).not.toHaveBeenCalled()
    })
})
