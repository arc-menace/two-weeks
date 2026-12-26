// The download page's link, for a visitor on a phone to carry over to their computer.
import type { Catalog } from '../../i18n'

export interface DownloadLink {
    /** The share sheet's title and the email's subject. */
    title: string
    url: string
    /** The address to type, without the scheme. */
    shown: string
    /** An email to fill in with the visitor's own address. */
    mailto: string
}

/** `path` is the page's address in the visitor's language, which the link keeps. */
export function downloadLink(
    origin: string,
    path: string,
    text: Pick<Catalog['download']['send'], 'subject' | 'message'>,
): DownloadLink {
    const url = new URL(path, origin)
    const subject = encodeURIComponent(text.subject)
    const body = encodeURIComponent(text.message({ url: url.href }))
    return {
        title: text.subject,
        url: url.href,
        shown: `${url.host}${url.pathname}`,
        mailto: `mailto:?subject=${subject}&body=${body}`,
    }
}
