// When the focused element is removed (a deleted row, a closed panel, the page a
// route change swapped out) the browser drops focus on <body>, and the next Tab
// starts over at the window's first control. This hands it to `fallback` instead.

/** Watches for the focused element leaving the DOM; returns the uninstall. */
export function installFocusRescue(fallback: () => HTMLElement | null | undefined): () => void {
    let last: Element | null = null
    let pending = 0

    const track = (event: FocusEvent) => {
        last = event.target instanceof Element ? event.target : null
    }

    // A blank click leaves the element in place; forget it, so a later removal doesn't move focus unprompted.
    const forget = (event: FocusEvent) => {
        if (event.relatedTarget) return
        const target = event.target
        queueMicrotask(() => {
            const active = document.activeElement
            const onBody = !active || active === document.body
            if (onBody && target === last && last?.isConnected) last = null
        })
    }

    // A task later, so a component that moves focus itself on the next tick goes first.
    const check = () => {
        pending = 0
        const active = document.activeElement
        if (active && active !== document.body) return
        if (!last || last.isConnected) return
        last = null
        fallback()?.focus({ preventScroll: true })
    }

    const observer = new MutationObserver(() => {
        if (!pending && last && !last.isConnected) pending = window.setTimeout(check)
    })

    document.addEventListener('focusin', track)
    document.addEventListener('focusout', forget)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => {
        document.removeEventListener('focusin', track)
        document.removeEventListener('focusout', forget)
        observer.disconnect()
        window.clearTimeout(pending)
    }
}
