// Umami Cloud's tracker, added in the config's head (site/privacy.md, "This website", says what it
// records). Page views, client-side navigation included, need nothing here: the tracker hooks
// history itself. Clicks on an element with `data-umami-event` are tracked by the tracker too.

type EventData = Record<string, string | number | boolean>

declare global {
    interface Window {
        umami?: { track(name: string, data?: EventData): Promise<void> }
    }
}

// A no-op wherever the tracker isn't loaded: dev, the prerender, a blocker, or no website ID.
export function track(name: string, data?: EventData) {
    if (typeof window === 'undefined') return
    void window.umami?.track(name, data)?.catch(() => {})
}

// Where an outbound link goes, without its query or fragment, which can carry what a visitor typed.
// Null for the site's own pages.
export function outboundTarget(href: string | null, origin: string): string | null {
    if (!href) return null
    let url: URL
    try {
        url = new URL(href, origin)
    } catch {
        return null
    }
    if (url.protocol === 'mailto:') return `mailto:${url.pathname}`
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (url.origin === origin) return null
    return `${url.host}${url.pathname}`
}

// One listener for every link off the site, the guide's markdown links included. `auxclick`
// catches a middle-click, the usual way to open GitHub in a new tab.
export function trackOutboundLinks() {
    const onClick = (event: MouseEvent) => {
        if (event.type === 'auxclick' && event.button !== 1) return
        const link = (event.target as Element | null)?.closest?.('a[href]')
        // A link with its own event (a download) is counted by the tracker once already.
        if (!link || link.closest('[data-umami-event]')) return
        const url = outboundTarget(link.getAttribute('href'), location.origin)
        if (url) track('outbound-link', { url })
    }
    document.addEventListener('click', onClick, true)
    document.addEventListener('auxclick', onClick, true)
}
