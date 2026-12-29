import { nextTick } from 'vue'
import type { Router } from 'vitepress'

// VitePress swaps pages in place and scrolls to anchors itself, but moves no focus: a screen
// reader hears nothing after a link, and the skip link left focus on itself.
export function manageFocus(router: Router) {
    // The first call is the page's own load, where focus belongs at the top for the skip link.
    let loaded = false
    const before = router.onAfterRouteChange
    router.onAfterRouteChange = async (href) => {
        await before?.(href)
        if (!loaded) {
            loaded = true
            return
        }
        // The new page renders on the next tick.
        await nextTick()
        const { hash } = new URL(href, location.href)
        focusTarget(hash)
    }

    // A link to this page or an anchor on it never reaches the router's hooks: it only scrolls.
    document.addEventListener('click', (event) => {
        if (!event.defaultPrevented || !(event.target instanceof Element)) return
        const link = event.target.closest<HTMLAnchorElement>('a[href]')
        if (!link) return
        const url = new URL(link.href)
        if (url.pathname !== location.pathname || url.search !== location.search) return
        // After the router's own scroll, which waits a frame.
        requestAnimationFrame(() => focusTarget(url.hash))
    })
}

function focusTarget(hash: string) {
    focus(hash ? byHash(hash) : document.querySelector<HTMLElement>('main h1'))
}

function byHash(hash: string): HTMLElement | null {
    try {
        return document.getElementById(decodeURIComponent(hash.slice(1)))
    } catch {
        // A malformed escape in the hash.
        return null
    }
}

function focus(target: HTMLElement | null) {
    if (!target) return
    // A heading or <main> can't take focus until it is given a tabindex.
    if (!target.matches('a[href], button, input, select, textarea, [tabindex]')) {
        target.setAttribute('tabindex', '-1')
    }
    // The router has already scrolled; focusing mustn't scroll again past the sticky header.
    target.focus({ preventScroll: true })
}
