// The guided tour's content (sc-124); steps.test.ts checks each `data-tour` anchor exists, since a missing one is skipped silently.
import { t } from '../../i18n'

export interface TourStep {
    /** The `data-tour` value of the element it points at; unique across steps. */
    target: string
    /** The page it is on. Left out for a company's page, which `opens` picks. */
    route?: string
    title: string
    body: string
    /** Left out with AI features off. */
    requiresAi?: boolean
    /** Left out unless company research can run (AI on, with a provider that searches the web). */
    requiresResearch?: boolean
    /**
     * The `data-tour` anchor the user is asked to click. The stop has no Next: the click is let
     * through, and the tour moves on once the next stop's element shows up.
     */
    waitsForClick?: string
    /**
     * Inside what the stop waits on a click of, a selector for the one thing its rings go round when
     * that is a list rather than a button (the first company card). Any of the list still counts.
     */
    suggests?: string
    /** What the tour opens to reach the stop when the user's own click didn't. */
    opens?: 'newApplication' | 'company' | 'savedApplication' | 'newEvent' | 'board'
    /** The `data-tour` anchor of the tab the target is under in a narrow window; the tour picks it there. */
    underTab?: string
    /** A form the stop shows; leaving the stop backs out of it with Escape, so nothing is half added. */
    leaveWithEscape?: boolean
    /** More `data-tour` anchors lit along with the target, each exactly its own shape, unpadded. */
    also?: string[]
    /**
     * Puts the popover at `at` on the box of `over` (a `data-tour` anchor, the target when left out),
     * rather than below the target, where it would cover what the stop is about.
     */
    card?: { over?: string; at: TourCardPlace }
    /**
     * Reshapes the target's lit box: `widthOf` ends it where that anchor ends (short of a scrollbar
     * gutter), `toBottom` runs it off the window's bottom edge, for a column that reaches it, and `widen`
     * adds that many pixels to each side, past the usual padding.
     */
    lit?: { widthOf?: string; toBottom?: boolean; widen?: number }
    /** A `data-tour` anchor scrolled into view instead of the target, and where it lands (centered by default). */
    scrollTo?: { anchor: string; block: ScrollLogicalPosition }
}

/** Inside the box, at a corner, middle or edge; or outside it: `before` to its left, centered on it, or `above` (right edges lined up). */
export type TourCardPlace =
    'top-start' | 'center' | 'end-center' | 'bottom-end' | 'before' | 'above'

/** Every `data-tour` anchor a stop reads. */
export const anchorsOf = (step: TourStep): string[] => [
    step.target,
    ...(step.waitsForClick ? [step.waitsForClick] : []),
    ...(step.underTab ? [step.underTab] : []),
    ...(step.also ?? []),
    ...(step.card?.over ? [step.card.over] : []),
    ...(step.scrollTo ? [step.scrollTo.anchor] : []),
    ...(step.lit?.widthOf ? [step.lit.widthOf] : []),
]

export interface TourContext {
    aiEnabled: boolean
    researchAvailable: boolean
}

type TourStepId =
    | 'home'
    | 'applicationsAdd'
    | 'newApplicationUrl'
    | 'newApplicationCompany'
    | 'addEvent'
    | 'newEvent'
    | 'board'
    | 'companies'
    | 'companyDetails'
    | 'companyResearch'
    | 'documents'
    | 'documentAiChat'
    | 'journal'
    | 'journalInterview'

/** The steps with a `bodyAi` that mentions the AI, read with AI features on. */
type AiBodyStepId = 'newApplicationUrl'

type StepFields = Omit<TourStep, 'title' | 'body'> & { id: TourStepId }

// Order is the order the user sees. The popover is narrow, so keep bodies short.
const STEPS: StepFields[] = [
    {
        id: 'home',
        target: 'home-page',
        route: '/',
        card: { over: 'home-page', at: 'end-center' },
    },
    {
        id: 'applicationsAdd',
        target: 'applications-column',
        lit: { widthOf: 'applications-add', toBottom: true, widen: 8 },
        route: '/applications',
        waitsForClick: 'applications-add',
        card: { over: 'application-details', at: 'center' },
    },
    {
        id: 'newApplicationUrl',
        target: 'new-application-url',
        route: '/applications',
        opens: 'newApplication',
    },
    {
        id: 'newApplicationCompany',
        target: 'listing-company',
        route: '/applications',
        opens: 'newApplication',
    },
    {
        id: 'addEvent',
        target: 'application-details',
        route: '/applications',
        opens: 'savedApplication',
        waitsForClick: 'timeline-add',
        card: { over: 'application-list', at: 'center' },
        scrollTo: { anchor: 'application-timeline', block: 'start' },
    },
    {
        id: 'newEvent',
        target: 'timeline-new-event',
        route: '/applications',
        opens: 'newEvent',
        leaveWithEscape: true,
        card: { over: 'application-list', at: 'center' },
        scrollTo: { anchor: 'application-timeline', block: 'start' },
    },
    {
        id: 'board',
        target: 'applications-board',
        route: '/applications',
        opens: 'board',
        // Over the columns' lower end, clear of their headers and first cards.
        card: { at: 'bottom-end' },
    },
    {
        id: 'companies',
        target: 'companies-page',
        route: '/companies',
        waitsForClick: 'companies-list',
        // The first is Lumen Robotics in the example, the company the later stops open on Back.
        suggests: '.tw-card-link, .company-row',
    },
    {
        id: 'companyDetails',
        target: 'company-page',
        opens: 'company',
        card: { at: 'bottom-end' },
    },
    {
        id: 'companyResearch',
        target: 'company-research',
        opens: 'company',
        underTab: 'company-profile-tab',
        requiresResearch: true,
        card: { at: 'before' },
    },
    { id: 'documents', target: 'documents-page', route: '/resumes' },
    { id: 'documentAiChat', target: 'document-ai-chat', route: '/resumes', requiresAi: true },
    { id: 'journal', target: 'journal-page', route: '/journal' },
    {
        id: 'journalInterview',
        target: 'journal-interview',
        route: '/journal',
        requiresAi: true,
        card: { at: 'above' },
    },
]

/** The sidebar item lit on each page's stops; a company's page lights Companies, as the sidebar does. */
const NAV_ANCHORS: Record<string, string> = {
    '/': 'nav-home',
    '/applications': 'nav-applications',
    '/companies': 'nav-companies',
    '/resumes': 'nav-documents',
    '/journal': 'nav-journal',
}

/** Not inside the new application dialog, whose own backdrop dims the sidebar. */
function navAnchor({ route, opens }: StepFields): string | undefined {
    if (opens === 'newApplication') return undefined
    return NAV_ANCHORS[opens === 'company' ? '/companies' : (route ?? '')]
}

// Getters, so a step's text is read in the UI's language when the popover shows it, not at import
function toStep(step: StepFields, aiEnabled: boolean): TourStep {
    const { id, ...fields } = step
    const nav = navAnchor(step)
    return {
        ...fields,
        also: [...(nav ? [nav] : []), ...(fields.also ?? [])],
        get title() {
            return t(`composables.tour.steps.${id}.title`)
        },
        get body() {
            return aiEnabled && hasAiBody(id)
                ? t(`composables.tour.steps.${id}.bodyAi`)
                : t(`composables.tour.steps.${id}.body`)
        },
    }
}

const hasAiBody = (id: TourStepId): id is AiBodyStepId => id === 'newApplicationUrl'

/** Every step, whatever the context; for checking the anchors. */
export const TOUR_STEPS: TourStep[] = STEPS.map((step) => toStep(step, false))

export function tourStepsFor(ctx: TourContext): TourStep[] {
    return STEPS.filter(
        (step) =>
            (!step.requiresAi || ctx.aiEnabled) &&
            (!step.requiresResearch || ctx.researchAvailable),
    ).map((step) => toStep(step, ctx.aiEnabled))
}

export const tourSelector = (target: string) => `[data-tour="${target}"]`
