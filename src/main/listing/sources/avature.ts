// Avature renders the listing in the page but publishes no JSON-LD. Its facts are
// label and value pairs in shared template classes, with the labels each employer's
// own, so they are found by what the label says.
import type { HTMLElement } from 'node-html-parser'
import { cleanText, joinPlaces, mapEmployment, mapWorkplace, parseDate } from '../normalize'
import { parseHtml, trimListingHtml } from '../trimListingHtml'
import type { ListingSource } from './source'

const HOST = /\.avature\.net$/i
const PATH = /\/JobDetail(?:\/|$)/i
const EMPLOYMENT = /^(?:hire|employment|job|position) type$|^(?:time type|schedule)$/i
// Not "Workplace Address", whose "Office Park" would read as onsite.
const WORKPLACE = /^(?:work ?place|work(?:ing)?)(?: (?:model|arrangement|type))$|^work ?place$/i
const FIELD = 'article__content__view__field'

const textOf = (el: HTMLElement | null) => cleanText(el?.textContent)

/** A field can list several values, as list items or on lines of their own. A comma
 *  at a line's edge means one value laid out over several. */
function valuesOf(el: HTMLElement | null): string | null {
    const lines = (el?.innerHTML ?? '').split(/<br\b[^>]*>|<\/(?:li|p|div)>/i)
    const text = lines.map((line) => textOf(parseHtml(line)) ?? '').join('\n')
    const values = text.replace(/\s*,\s*\n\s*|\s*\n\s*,\s*/g, ', ').split('\n')
    return joinPlaces(values.map((value) => [value]))
}

function fieldsOf(root: HTMLElement): [string, string][] {
    return root.querySelectorAll(`.${FIELD}`).flatMap((field): [string, string][] => {
        const label = textOf(field.querySelector(`.${FIELD}__label`))?.replace(/\s*:$/, '')
        const value = valuesOf(field.querySelector(`.${FIELD}__value`))
        return label && value ? [[label, value]] : []
    })
}

/** "Remote Eligible: No" rules out remote but doesn't say onsite from hybrid. */
function workplace(find: (label: RegExp) => string | null) {
    const remote = find(/^remote\b/i)
    if (remote && /^(?:yes|true)\b/i.test(remote)) return { type: 'remote', notRemote: false }
    const notRemote = !!remote && /^(?:no|not|none|false|n\/?a)\b/i.test(remote)
    const stated = find(WORKPLACE)
    return { type: (notRemote ? null : mapWorkplace(remote)) ?? mapWorkplace(stated), notRemote }
}

export const avature: ListingSource = {
    matches: (url) => HOST.test(url.hostname) && PATH.test(url.pathname),

    async read(url, fetcher) {
        const { source, url: landed } = await fetcher.html(url)
        const root = parseHtml(source)
        const fields = fieldsOf(root)
        const find = (label: RegExp) => fields.find(([name]) => label.test(name))?.[1] ?? null
        const { type: workplaceType, notRemote } = workplace(find)
        return {
            listing: {
                // The brand hiring, where the site belongs to its parent (Molex, on Koch's).
                companyName: find(/^company$/i),
                datePosted: parseDate(find(/^(?:date posted|posted(?: date| on)?|posting date)$/i)),
                ...mapEmployment(
                    fields.filter(([name]) => EMPLOYMENT.test(name)).map(([, value]) => value),
                ),
                workplaceType,
                location:
                    find(/^(?:job |work )?locations?(?:\(s\))?$/i) ??
                    joinPlaces([[find(/^city$/i), find(/^state\b/i), find(/^country\b/i)]]),
            },
            page: trimListingHtml(root, landed),
            notRemote,
        }
    },
}
