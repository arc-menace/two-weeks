// The guide's pages, in reading order. The sidebar, the previous and next links and the guide's
// index page are all drawn from this list; test/guideNav.test.ts keeps it in step with site/guide/.

export interface GuidePage {
    /** The short name the sidebar shows. */
    text: string
    /** The clean url, as VitePress serves it. */
    link: string
    /** One line for the index page. */
    summary: string
}

export interface GuideGroup {
    text: string
    pages: GuidePage[]
}

export const GUIDE_INDEX: GuidePage = {
    text: 'Overview',
    link: '/guide/',
    summary: 'Every page of the docs.',
}

export const GUIDE_GROUPS: GuideGroup[] = [
    {
        text: 'Start here',
        pages: [
            {
                text: 'Getting started',
                link: '/guide/getting-started',
                summary: 'Setup, the tour, finding your way around, and where your data lives.',
            },
        ],
    },
    {
        text: 'Walkthroughs',
        pages: [
            {
                text: 'Track your first application',
                link: '/guide/first-application',
                summary:
                    'Save a job from its link, record that you applied and follow it to the end.',
            },
            {
                text: 'Send a tailored resume',
                link: '/guide/tailored-resume',
                summary:
                    'Fill in your journal, write a resume for one job, check it and export the PDF.',
            },
            {
                text: 'From interview to offer',
                link: '/guide/interview-to-offer',
                summary:
                    'Schedule interviews, follow up, record an offer and a counter, and decide.',
            },
            {
                text: 'Keep a work search log',
                link: '/guide/work-search-log',
                summary:
                    'Log your search week by week and save the report for an unemployment claim.',
            },
        ],
    },
    {
        text: 'Your job search',
        pages: [
            {
                text: 'Home',
                link: '/guide/home',
                summary:
                    'Start your day here: your goal, the week ahead, and what is waiting on you.',
            },
            {
                text: 'Applications',
                link: '/guide/applications',
                summary: 'Add an application from a link, then find, sort and compare them.',
            },
            {
                text: 'Import a spreadsheet',
                link: '/guide/spreadsheet-import',
                summary: 'Bring in applications you tracked somewhere else.',
            },
            {
                text: 'Application details',
                link: '/guide/application-details',
                summary:
                    'The timeline, people, pros and cons, documents and questions on one application.',
            },
            {
                text: 'Companies',
                link: '/guide/companies',
                summary:
                    'A page per company: its logo, the public facts the app looks up, contacts and research.',
            },
        ],
    },
    {
        text: 'Work history and resumes',
        pages: [
            {
                text: 'Journal',
                link: '/guide/journal',
                summary:
                    'Your jobs, highlights, education, skills and references, and the AI interview.',
            },
            {
                text: 'Resumes',
                link: '/guide/resumes',
                summary: 'Write resumes and cover letters, preview them and export a PDF.',
            },
            {
                text: 'Markdown and styles',
                link: '/guide/resume-markdown',
                summary: 'How a document is written, styled and reused as a template.',
            },
            {
                text: 'Custom styles',
                link: '/guide/resume-styling',
                summary:
                    'Advanced: edit the style file, write your own style, and what is possible.',
            },
            {
                text: 'Version history',
                link: '/guide/resume-history',
                summary: 'Earlier versions, restoring one, and the copy you sent.',
            },
            {
                text: 'AI chat',
                link: '/guide/resume-ai',
                summary: 'Ask AI to edit a document or answer an application question.',
            },
        ],
    },
    {
        text: 'The app',
        pages: [
            {
                text: 'AI setup',
                link: '/guide/ai',
                summary:
                    'The AI providers two weeks works with and what each feature sends. AI is optional.',
            },
            {
                text: 'Settings',
                link: '/guide/settings',
                summary: 'Job searches, statuses, goals, ghosting, calendars and the rest.',
            },
            {
                text: 'Shortcuts and undo',
                link: '/guide/shortcuts',
                summary: 'The default keys, changing them, and what undo covers.',
            },
        ],
    },
]

/** Every page in reading order, the index first: what previous and next step through. */
export const GUIDE_PAGES: GuidePage[] = [GUIDE_INDEX, ...GUIDE_GROUPS.flatMap((g) => g.pages)]

/** Whether a page, by its path under site/, is laid out as part of the guide. */
export function isGuidePage(relativePath: string): boolean {
    return relativePath.startsWith('guide/')
}

/** The clean url of a page from its path under site/, e.g. `guide/home.md` to `/guide/home`. */
export function guideLink(relativePath: string): string {
    return `/${relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')}`
}

/** The pages before and after one, or undefined at either end or for a page not in the list. */
export function guideNeighbors(link: string): { prev?: GuidePage; next?: GuidePage } {
    const at = GUIDE_PAGES.findIndex((page) => page.link === link)
    if (at === -1) return {}
    return { prev: GUIDE_PAGES[at - 1], next: GUIDE_PAGES[at + 1] }
}
