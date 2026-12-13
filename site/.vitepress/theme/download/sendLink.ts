// The download page's link, for a visitor on a phone to carry over to their computer.
export interface DownloadLink {
    /** The share sheet's title and the email's subject. */
    title: string
    url: string
    /** The address to type, without the scheme. */
    shown: string
    /** An email to fill in with the visitor's own address. */
    mailto: string
}

export function downloadLink(origin: string): DownloadLink {
    const title = 'Download two weeks'
    const url = new URL('/download', origin)
    const subject = encodeURIComponent(title)
    const body = encodeURIComponent(`Open this on your computer to download two weeks: ${url.href}`)
    return {
        title,
        url: url.href,
        shown: `${url.host}${url.pathname}`,
        mailto: `mailto:?subject=${subject}&body=${body}`,
    }
}
