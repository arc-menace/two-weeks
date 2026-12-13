import { describe, expect, it, vi } from 'vitest'
import { onPasted } from '../../../src/composables/paste'

describe('onPasted', () => {
    it('runs for a paste', () => {
        const handler = vi.fn()
        onPasted(handler)(new InputEvent('input', { inputType: 'insertFromPaste' }))
        expect(handler).toHaveBeenCalledOnce()
    })

    it('ignores typing and other edits', () => {
        const handler = vi.fn()
        const listener = onPasted(handler)
        listener(new InputEvent('input', { inputType: 'insertText', data: 'a' }))
        listener(new InputEvent('input', { inputType: 'deleteContentBackward' }))
        listener(new Event('input'))
        expect(handler).not.toHaveBeenCalled()
    })
})
