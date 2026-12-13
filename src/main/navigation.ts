// The link guard's decision, without main/app/window.ts's electron wiring so it can be tested.
import { isExternalLink } from '../shared/externalLink'

/** `allow`: the page the window is meant to show. `external`: hand to the OS.
 *  `deny`: drop. */
export type LinkDecision = 'allow' | 'external' | 'deny'

/** The page the window is meant to show. `appUrl` is the Vite dev server, matched by
 *  origin, or the packaged index.html, matched exactly apart from query and hash. */
export function isAppUrl(url: string, appUrl: string) {
    try {
        const target = new URL(url)
        const app = new URL(appUrl)
        if (app.protocol === 'file:') {
            return (
                target.protocol === 'file:' &&
                target.host === app.host &&
                target.pathname === app.pathname
            )
        }
        return target.origin === app.origin
    } catch {
        return false
    }
}

export function decideLink(url: string, appUrl: string): LinkDecision {
    if (isAppUrl(url, appUrl)) return 'allow'
    return isExternalLink(url) ? 'external' : 'deny'
}
