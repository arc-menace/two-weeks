// Back and forward from a mouse's side buttons and a keyboard's browser keys,
// and nothing moving under an open modal.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Router } from 'vue-router'
import { installHistoryNav } from '../../../src/composables/historyNav'

const go = vi.fn()
let uninstall: () => void

beforeEach(() => {
    go.mockReset()
    uninstall = installHistoryNav({ go } as unknown as Router)
})

afterEach(() => {
    uninstall()
    document.body.innerHTML = ''
})

function mouseUp(button: number) {
    const event = new MouseEvent('mouseup', { button, cancelable: true })
    window.dispatchEvent(event)
    return event
}

function keydown(key: string) {
    const event = new KeyboardEvent('keydown', { key, cancelable: true })
    window.dispatchEvent(event)
    return event
}

describe('mouse side buttons', () => {
    it('go back on the back button and forward on the forward button', () => {
        expect(mouseUp(3).defaultPrevented).toBe(true)
        expect(go).toHaveBeenLastCalledWith(-1)
        expect(mouseUp(4).defaultPrevented).toBe(true)
        expect(go).toHaveBeenLastCalledWith(1)
    })

    it.each([0, 1, 2])('leave button %i alone', (button) => {
        expect(mouseUp(button).defaultPrevented).toBe(false)
        expect(go).not.toHaveBeenCalled()
    })
})

describe('browser keys', () => {
    it('go back and forward', () => {
        expect(keydown('BrowserBack').defaultPrevented).toBe(true)
        expect(go).toHaveBeenLastCalledWith(-1)
        expect(keydown('BrowserForward').defaultPrevented).toBe(true)
        expect(go).toHaveBeenLastCalledWith(1)
    })

    it('leave other keys alone', () => {
        expect(keydown('Backspace').defaultPrevented).toBe(false)
        expect(keydown('ArrowLeft').defaultPrevented).toBe(false)
        expect(go).not.toHaveBeenCalled()
    })
})

describe('under an open modal', () => {
    it('do not move, and still keep the browser from moving', () => {
        const dialog = document.createElement('dialog')
        dialog.setAttribute('open', '')
        document.body.append(dialog)
        expect(mouseUp(3).defaultPrevented).toBe(true)
        expect(keydown('BrowserForward').defaultPrevented).toBe(true)
        expect(go).not.toHaveBeenCalled()
    })

    it('move again under a closed one', () => {
        document.body.append(document.createElement('dialog'))
        mouseUp(3)
        expect(go).toHaveBeenCalledWith(-1)
    })
})

describe('uninstalling', () => {
    it('stops listening', () => {
        uninstall()
        mouseUp(3)
        keydown('BrowserBack')
        expect(go).not.toHaveBeenCalled()
    })
})
