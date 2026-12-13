// Back and forward through the router's memory history from a mouse's side buttons
// or a keyboard's browser keys. The rebindable shortcuts are navigation.back/forward.
import type { Router } from 'vue-router'

const BACK_BUTTON = 3
const FORWARD_BUTTON = 4

/** Like the shortcuts, nothing moves under an open modal. */
function step(router: Router, delta: -1 | 1, event: Event) {
    event.preventDefault()
    if (!document.querySelector('dialog[open]')) router.go(delta)
}

export function installHistoryNav(router: Router): () => void {
    const onMouseUp = (event: MouseEvent) => {
        if (event.button === BACK_BUTTON) step(router, -1, event)
        else if (event.button === FORWARD_BUTTON) step(router, 1, event)
    }
    const onKeydown = (event: KeyboardEvent) => {
        if (event.key === 'BrowserBack') step(router, -1, event)
        else if (event.key === 'BrowserForward') step(router, 1, event)
    }
    window.addEventListener('mouseup', onMouseUp)
    window.addEventListener('keydown', onKeydown)
    return () => {
        window.removeEventListener('mouseup', onMouseUp)
        window.removeEventListener('keydown', onKeydown)
    }
}
