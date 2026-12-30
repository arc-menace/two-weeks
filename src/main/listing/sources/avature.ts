// Avature renders the listing in the page but publishes no JSON-LD. Its facts are
// label and value pairs in shared template classes, with the labels each employer's
// own, so they are found by what the label says.
import type { HTMLElement } from 'node-html-parser'
import { cleanText, joinPlaces, mapEmployment, mapWorkplace, parseDate } from '../normalize'
import { parseHtml, trimListingHtml } from '../trimListingHtml'
import type { ListingSource } from './source'

const HOST = /\.avature\.net$/i
const PATH = /\/JobDetail(?:\/|$)/i
const FIELD = 'article__content__view__field'

const textOf = (el: HTMLElement | null) => cleanText(el?.textContent)

function fieldsOf(root: HTMLElement): [string, string][] {
    return root.querySelectorAll(`.${FIELD}`).flatMap((field): [string, string][] => {
        const label = textOf(field.querySelector(`.${FIELD}__label`))?.replace(/\s*:$/, '')
        const value = textOf(field.querySelector(`.${FIELD}__value`))
        return label && value ? [[label, value]] : []
    })
}

/** "Remote Eligible: No" rules out remote but doesn't say onsite from hybrid. */
function workplace(find: (label: RegExp) => string | null) {
    const remote = find(/^remote\b/i)
    if (remote && /^(?:no|not|false)\b/i.test(remote)) return { type: null, notRemote: true }
    if (remote && /^(?:yes|true)\b/i.test(remote)) return { type: 'remote', notRemote: false }
    const stated = remote ?? find(/^(?:work ?place|work(?:ing)? (?:model|arrangement|type))\b/i)
    return { type: mapWorkplace(stated), notRemote: false }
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
                    find(/^(?:hire|employment|job|position) type$|^(?:time type|schedule)$/i),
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
