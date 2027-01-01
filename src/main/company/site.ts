// Reads what a company says about itself on its homepage and about page: meta tags, its
// schema.org Organization, social links, and where its careers page and job board are.
import { HTMLElement } from 'node-html-parser'
import type { SiteProfile, SocialLinks, SocialNetwork } from '../../shared/companyProfile'
import { cleanText, isObj, type Obj } from '../listing/normalize'
import { cleanHtml, meta, parseHtml, structuredData } from '../listing/trimListingHtml'
import { getHtml, RequestFailed } from './request'
import { list, onHost, str } from './values'

export type SiteRead = {
    site: SiteProfile | null
    links: SocialLinks
    /** Raw markup of the pages read, for the job board scan. */
    pages: string[]
    wikidataId: string | null
    /** The careers page, when it is on the company's own site and worth fetching. */
    careersUrl: string | null
}

const ABOUT_MAX_CHARS = 1500

const ORGANIZATION = /(?:Organization|Corporation|LocalBusiness|NGO)$/

function isOrganization(node: Obj) {
    return list(node['@type']).some((type) => typeof type === 'string' && ORGANIZATION.test(type))
}

/** Every Organization node, through arrays and `@graph`. A WebSite or WebPage node's
 *  `publisher` often holds the only one. */
function organizations(nodes: unknown[], found: Obj[] = []): Obj[] {
    for (const node of nodes) {
        if (Array.isArray(node)) organizations(node, found)
        else if (isObj(node)) {
            if (isOrganization(node)) found.push(node)
            if (node['@graph']) organizations([node['@graph']], found)
            if (isObj(node.publisher)) organizations([node.publisher], found)
        }
    }
    return found
}

function addressText(value: unknown): string | null {
    const address = list(value)[0]
    if (!isObj(address)) return cleanText(address)
    const country = isObj(address.addressCountry)
        ? address.addressCountry.name
        : address.addressCountry
    const parts = [address.addressLocality, address.addressRegion, country]
        .map(cleanText)
        .filter((part): part is string => part !== null)
    return [...new Set(parts)].join(', ') || null
}

function employeesText(value: unknown): string | null {
    // Stored in the profile and sent in the AI prompt card, so one fixed format, not the UI's
    if (typeof value === 'number') return value.toLocaleString('en-US')
    if (typeof value === 'string') return cleanText(value)
    if (!isObj(value)) return null
    if (value.value != null) return employeesText(value.value)
    const min = typeof value.minValue === 'number' ? value.minValue : null
    const max = typeof value.maxValue === 'number' ? value.maxValue : null
    if (min !== null && max !== null) return `${min}–${max}`
    return min !== null ? `${min}+` : null
}

const SOCIAL: [SocialNetwork, RegExp][] = [
    ['linkedin', /^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\/(company|school|showcase)\/[^/?#]+/i],
    [
        'x',
        /^https?:\/\/(www\.)?(twitter|x)\.com\/(?!intent|share|home|search|hashtag)[A-Za-z0-9_]{1,15}\/?(?:[?#]|$)/i,
    ],
    [
        'facebook',
        /^https?:\/\/([a-z-]+\.)?facebook\.com\/(?!sharer|share|dialog|plugins|tr\b)[^/?#]+/i,
    ],
    ['instagram', /^https?:\/\/(www\.)?instagram\.com\/(?!p\/|reel\/|explore)[^/?#]+/i],
    [
        'youtube',
        /^https?:\/\/(www\.)?youtube\.com\/(@[^/?#]+|c\/[^/?#]+|channel\/[^/?#]+|user\/[^/?#]+)/i,
    ],
    [
        'github',
        /^https?:\/\/(www\.)?github\.com\/(?!features|about|sponsors|login|orgs\/?$)[A-Za-z0-9-]+\/?(?:[?#]|$)/i,
    ],
    ['crunchbase', /^https?:\/\/(www\.)?crunchbase\.com\/organization\/[^/?#]+/i],
    // Its country sites (glassdoor.co.uk, glassdoor.com.au, glassdoor.de), not glassdoor.com.example.org.
    [
        'glassdoor',
        /^https?:\/\/(www\.)?glassdoor\.(?:co\.|com\.)?[a-z]{2,3}\/(Overview|Reviews)\/[^?#]+/i,
    ],
    ['wikipedia', /^https?:\/\/[a-z]{2,3}\.wikipedia\.org\/wiki\/[^?#]+/i],
]

/** The first link per network. sameAs comes first: it is the company naming its own profiles,
 *  where a page link may be a partner's or an embedded post. */
function socialLinks(urls: string[]): SocialLinks {
    const links: SocialLinks = {}
    for (const url of urls) {
        for (const [network, pattern] of SOCIAL) {
            if (links[network]) continue
            const match = url.match(pattern)
            if (match) links[network] = match[0].replace(/[/?#]+$/, '')
        }
    }
    return links
}

// Bot walls answer 200 with a page of their own. Titles are anchored where the words are common
// ("Access denied" alone is the block; a page about access isn't). Markers are only on the
// challenge itself, not on the protected site's normal pages.
const BLOCK_TITLE = [
    /request (?:has been|was|is) blocked/i,
    /^access denied\b/i,
    /^just a moment\W*$/i,
    /^attention required\b/i,
    /^(?:are you a robot|pardon our interruption|one more step|security check|human verification)\b/i,
    /unusual traffic/i,
]
const BLOCK_MARKERS = [
    '_cf_chl_opt',
    'cf-browser-verification',
    'captcha-delivery.com',
    'px-captcha',
]

/** A bot wall's page rather than the site (microsoft.com blocks our User-Agent this way). */
export function isBlockPageHtml(title: string, html: string): boolean {
    return (
        BLOCK_TITLE.some((pattern) => pattern.test(title)) ||
        BLOCK_MARKERS.some((marker) => html.includes(marker))
    )
}

function isBlockPage(root: HTMLElement, html: string): boolean {
    return isBlockPageHtml(cleanText(root.querySelector('title')?.text) ?? '', html)
}

const ABOUT_PATH =
    /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:about|about-us|company|who-we-are|our-story|our-company)\/?$/i
const ABOUT_TEXT = /^(?:about|about us|our story|who we are|company)$/i
const CAREERS_PATH =
    /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:careers?|jobs|join(?:-us)?|work-with-us|open-positions)\/?$/i
const CAREERS_TEXT =
    /^(?:careers?|jobs|join us|join the team|we(?:'|’)re hiring|open (?:roles|positions))$/i

// The item itself, not a url that mentions one in its query or a longer id.
const WIKIDATA_ITEM = /^https?:\/\/(?:www\.)?wikidata\.org\/(?:wiki|entity)\/(Q\d+)(?:[/?#]|$)/

type Anchor = { href: string; text: string }

function anchors(root: HTMLElement, base: string): Anchor[] {
    return root.querySelectorAll('a[href]').flatMap((a) => {
        try {
            return [
                {
                    href: new URL(a.getAttribute('href')!, base).href,
                    text: a.text.replace(/\s+/g, ' ').trim(),
                },
            ]
        } catch {
            return []
        }
    })
}

/** A same-site page whose path or link text names it. Path wins: link text is often "Learn more". */
function findPage(links: Anchor[], host: string, path: RegExp, text: RegExp): string | null {
    const onSite = links.filter((a) => onHost(a.href, host))
    const byPath = onSite.find((a) => path.test(new URL(a.href).pathname))
    if (byPath) return byPath.href
    // Link text may also point off-site, at careers.acme.com or the job board itself.
    return links.find((a) => text.test(a.text) && /^https?:/.test(a.href))?.href ?? null
}

const VICE_PRESIDENT = String.raw`(?:(?:senior |executive )?vice president|[se]?vp)`
// Only one way to split a heading into roles, or a hostile one backtracks exponentially: "of …" runs
// to the next comma, and the words of "chief … officer" can't hold another chief or officer.
const ROLE = String.raw`(?:(?:co-?)?founder|c[etfo]o|chief (?:(?!\S*\b(?:chief|officer)\b)[a-z&]+ ){1,4}officer|chief (?:engineer|scientist|architect|of staff)|managing director|president|${VICE_PRESIDENT}(?: of [^.!?,]+(?=,|$))?)`
// A heading that is only a job title, as over a person's bio. Not "Our founder's story" or "A letter
// from Jane Doe, CEO", whose text may well describe the company.
const ROLE_HEADING = new RegExp(
    String.raw`^${ROLE}(?:\s*(?:,|&|/|\band\b)\s*${ROLE})*(?:, [^.!?]{1,60})?$`,
    'i',
)
const ROLE_HEADING_MAX_CHARS = 150

const isHeading = (node: HTMLElement) => /^h\d$/i.test(node.tagName ?? '')

function isRoleHeading(node: HTMLElement): boolean {
    if (!isHeading(node)) return false
    const text = blockText(node)
    return text.length <= ROLE_HEADING_MAX_CHARS && ROLE_HEADING.test(text)
}

/** A paragraph's or item's text, without a nested item's, which is read on its own. */
function ownText(node: HTMLElement, children = node.childNodes): string {
    const parts = children.map((child) => {
        if (!(child instanceof HTMLElement)) return child.text
        const tag = child.tagName?.toLowerCase()
        if (tag === 'br' || tag === 'li') return ' '
        return tag === 'p' || isHeading(child) ? ` ${ownText(child)} ` : ownText(child)
    })
    // A designed list writes its number beside the paragraph: `<li><span>1</span><p>…`.
    const numbered = node.querySelector('p') && /^\s*\d{1,2}[.)]?\s*$/.test(parts[0] ?? '')
    return (numbered ? parts.slice(1) : parts).join('')
}

const blockText = (node: HTMLElement, children = node.childNodes) =>
    ownText(node, children).replace(/\s+/g, ' ').trim()

/** What a list item says before the bio in it: not the job title, the name over it or anything after. */
function textBeforeBio(item: HTMLElement): string {
    const title = item.childNodes.findIndex(
        (child) => child instanceof HTMLElement && isRoleHeading(child),
    )
    const before = item.childNodes.slice(0, Math.max(title, 0))
    while (before.length) {
        const last = before.at(-1)!
        if (last.text.trim() && !(last instanceof HTMLElement && isHeading(last))) break
        before.pop()
    }
    return blockText(item, before)
}

/** The about page's prose: paragraphs long enough to be sentences, not nav or buttons. */
function aboutText(root: HTMLElement, base: string): string | null {
    const html = cleanHtml(root.querySelector('main') ?? root.querySelector('body') ?? root, base)
    const blocks = parseHtml(html)
        .querySelectorAll('h1, h2, h3, h4, h5, h6, p, li')
        .map((node) => ({ node, item: node.closest('li') }))
    // An item comes before the headings in it, so the items holding a bio are found first.
    const bioCards = new Set<HTMLElement>()
    for (const { node, item } of blocks) if (item && isRoleHeading(node)) bioCards.add(item)
    let inBio = false
    const paragraphs = blocks
        .flatMap(({ node, item }) => {
            if (isHeading(node)) {
                // A job title in a list item covers that item only, not what follows the list.
                inBio = !item && isRoleHeading(node)
                return []
            }
            // A paragraph is read with its item, so an item of short ones is long enough to keep.
            if (inBio || (item && node !== item)) return []
            const outer = item && node.parentNode?.closest('li')
            if (outer && bioCards.has(outer)) {
                bioCards.add(node)
                return []
            }
            return [bioCards.has(node) ? textBeforeBio(node) : blockText(node)]
        })
        .filter((text) => text.length >= 80 && /[.!?]$/.test(text))
    let out = ''
    for (const paragraph of new Set(paragraphs)) {
        const next = out ? `${out}\n\n${paragraph}` : paragraph
        if (next.length > ABOUT_MAX_CHARS) {
            if (!out) out = `${paragraph.slice(0, ABOUT_MAX_CHARS - 1)}…`
            break
        }
        out = next
    }
    return out || null
}

export type ReadSiteOptions = {
    signal?: AbortSignal
    /** Skips the about page, for a caller that only wants the names. */
    homeOnly?: boolean
}

export async function readSite(
    site: URL,
    host: string,
    { signal, homeOnly = false }: ReadSiteOptions = {},
): Promise<SiteRead> {
    const empty: SiteRead = { site: null, links: {}, pages: [], wikidataId: null, careersUrl: null }
    const home = await getHtml(site.href, undefined, signal)
    if (!home) return empty

    const root = parseHtml(home.html)
    // Thrown, so the source reads as 'error' like a 403: nothing on it is the company's.
    if (isBlockPage(root, home.html)) throw new RequestFailed(`${home.url}: a bot block page`)
    const links = anchors(root, home.url)
    const orgs = organizations(structuredData(root))
    // A page can describe its partners or parent too; the one at this site's url is the company.
    const org =
        orgs.find((o) => typeof o.url === 'string' && onHost(o.url, host)) ?? orgs[0] ?? null
    const sameAs = org ? list(org.sameAs).filter((u): u is string => typeof u === 'string') : []

    const aboutUrl = findPage(links, host, ABOUT_PATH, ABOUT_TEXT)
    const careersUrl = findPage(links, host, CAREERS_PATH, CAREERS_TEXT)

    const fetched =
        aboutUrl && aboutUrl !== home.url && !homeOnly
            ? await getHtml(aboutUrl, undefined, signal).catch(() => null)
            : null
    const fetchedRoot = fetched ? parseHtml(fetched.html) : null
    const blocked = fetched && fetchedRoot && isBlockPage(fetchedRoot, fetched.html)
    const about = blocked ? null : fetched
    const aboutRoot = blocked ? null : fetchedRoot

    const profile: SiteProfile = {
        title:
            meta(root, 'meta[property="og:title"]') ?? cleanText(root.querySelector('title')?.text),
        description:
            meta(root, 'meta[property="og:description"]') ?? meta(root, 'meta[name="description"]'),
        siteName: meta(root, 'meta[property="og:site_name"]') ?? (org ? cleanText(org.name) : null),
        language: str(root.querySelector('html')?.getAttribute('lang')),
        legalName: org ? cleanText(org.legalName) : null,
        foundingDate: org ? cleanText(org.foundingDate) : null,
        employees: org ? employeesText(org.numberOfEmployees) : null,
        address: org ? addressText(org.address ?? org.location) : null,
        about: aboutRoot && about ? aboutText(aboutRoot, about.url) : null,
        aboutUrl,
        careersUrl,
    }

    const wikidataId = sameAs.map((u) => u.match(WIKIDATA_ITEM)?.[1]).find(Boolean) ?? null

    return {
        site: profile,
        links: socialLinks([...sameAs, ...links.map((a) => a.href)]),
        pages: [home.html, ...(about ? [about.html] : [])],
        wikidataId,
        careersUrl: careersUrl && careersUrl !== home.url ? careersUrl : null,
    }
}
