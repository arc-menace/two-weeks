// The guide's pages, in reading order. The sidebar, the previous and next links and the guide's
// index page are all drawn from this list; test/guideNav.test.ts keeps it in step with site/guide/.
// Their names and summaries are each language's (`guide` in i18n/en.ts).
import type { Catalog } from '../../i18n/en'

type Slug = keyof Catalog['guide']['page']

export interface GuidePage {
    slug: Slug
    /** The English page's clean url, as VitePress serves it. */
    link: string
}

export interface GuideGroup {
    id: keyof Catalog['guide']['groups']
    pages: GuidePage[]
}

export const GUIDE_INDEX: GuidePage = { slug: 'index', link: '/guide/' }

const pages = (...slugs: Slug[]): GuidePage[] =>
    slugs.map((slug) => ({ slug, link: `/guide/${slug}` }))

export const GUIDE_GROUPS: GuideGroup[] = [
    { id: 'start', pages: pages('getting-started') },
    {
        id: 'walkthroughs',
        pages: pages(
            'first-application',
            'tailored-resume',
            'interview-to-offer',
            'work-search-log',
        ),
    },
    {
        id: 'search',
        pages: pages(
            'home',
            'applications',
            'spreadsheet-import',
            'application-details',
            'companies',
        ),
    },
    {
        id: 'work',
        pages: pages(
            'journal',
            'resumes',
            'resume-markdown',
            'resume-styling',
            'resume-history',
            'resume-ai',
        ),
    },
    { id: 'app', pages: pages('ai', 'settings', 'shortcuts') },
    { id: 'automate', pages: pages('command-line', 'mcp') },
]

/** Every page in reading order, the index first: what previous and next step through. */
export const GUIDE_PAGES: GuidePage[] = [GUIDE_INDEX, ...GUIDE_GROUPS.flatMap((g) => g.pages)]

/** Whether a page, by its English path under site/, is laid out as part of the guide. */
export function isGuidePage(englishPath: string): boolean {
    return englishPath.startsWith('guide/')
}

/** The pages before and after an English address, or undefined at either end or for a page not in the list. */
export function guideNeighbors(link: string): { prev?: GuidePage; next?: GuidePage } {
    const at = GUIDE_PAGES.findIndex((page) => page.link === link)
    if (at === -1) return {}
    return { prev: GUIDE_PAGES[at - 1], next: GUIDE_PAGES[at + 1] }
}
