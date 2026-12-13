// The tour's content against the app's source: every stop has an anchor that exists,
// every anchor belongs to a stop, and the conditions drop the right stops (sc-124).
// Reads the .vue files as text rather than mounting pages, so a renamed or deleted
// anchor fails here in milliseconds instead of being skipped quietly at runtime.
import { describe, expect, it, vi } from 'vitest'
import { anchorsOf, TOUR_STEPS, tourStepsFor } from '../../../../src/composables/tour/steps'

// The router imports the layout and home page; only its route table matters here.
vi.mock('../../../../src/pages/AppLayout.vue', () => ({ default: {} }))
vi.mock('../../../../src/pages/HomePage.vue', () => ({ default: {} }))

// Stryker disable all: Vite needs the glob's arguments as literals.
const sources = import.meta.glob<string>('../../../../src/**/*.vue', {
    query: '?raw',
    import: 'default',
    eager: true,
})
// Stryker restore all

/** Each `data-tour="..."` in the source, with the file it is in. A bound one (`:data-tour`) reads
 *  its value from data, so the value is matched there instead: the sidebar's `tour: '...'`. */
const anchors = Object.entries(sources).flatMap(([file, text]) =>
    [...text.matchAll(/(?<!:)data-tour="([^"]+)"|\btour: '([^']+)'/g)].map((m) => ({
        target: m[1] ?? m[2],
        file: file.replace(/^(\.\.\/)+/, ''),
    })),
)

/** Every anchor the tour looks for. */
const tourAnchors = TOUR_STEPS.flatMap(anchorsOf)

describe('tour anchors', () => {
    it.each([...new Set(tourAnchors)].map((target) => [target]))(
        '%s is marked in exactly one component',
        (target) => {
            expect(anchors.filter((a) => a.target === target).map((a) => a.file)).toHaveLength(1)
        },
    )

    it('every data-tour in the source belongs to a stop', () => {
        const targets = new Set(tourAnchors)
        expect(anchors.filter((a) => !targets.has(a.target))).toEqual([])
    })
})

describe('tour steps', () => {
    it('targets are unique', () => {
        const targets = TOUR_STEPS.map((s) => s.target)
        expect(new Set(targets).size).toBe(targets.length)
    })

    it.each(TOUR_STEPS.map((s) => [s.target, s]))('%s has a title and a body', (_, step) => {
        expect(step.title.trim()).not.toBe('')
        expect(step.body.trim()).not.toBe('')
    })

    it.each(TOUR_STEPS.filter((s) => s.route).map((s) => [s.target, s.route!]))(
        '%s is on a real page (%s)',
        async (_, route) => {
            const { router } = await import('../../../../src/router')
            expect(router.resolve(route).matched.length).toBeGreaterThan(0)
        },
    )

    it.each(TOUR_STEPS.map((s) => [s.target, s]))('%s has a way to its page', (_, step) => {
        expect(step.route !== undefined || step.opens === 'company').toBe(true)
    })

    it.each(TOUR_STEPS.filter((s) => s.waitsForClick).map((s) => [s.target]))(
        '%s waits for a click that leads to a later stop',
        (target) => {
            expect(TOUR_STEPS.at(-1)!.target).not.toBe(target)
        },
    )
})

describe('tourStepsFor', () => {
    const targets = (aiEnabled: boolean, researchAvailable = aiEnabled) =>
        tourStepsFor({ aiEnabled, researchAvailable }).map((s) => s.target)

    it('keeps every stop with AI on and research available', () => {
        expect(targets(true)).toEqual(TOUR_STEPS.map((s) => s.target))
    })

    it('drops the AI and research stops with AI off, keeping the order of the rest', () => {
        const ai = TOUR_STEPS.filter((s) => s.requiresAi || s.requiresResearch).map((s) => s.target)
        expect(ai.length).toBeGreaterThan(0)
        expect(targets(false)).toEqual(
            TOUR_STEPS.map((s) => s.target).filter((t) => !ai.includes(t)),
        )
    })

    it('drops the research stop when research cannot run, keeping the order of the rest', () => {
        const research = TOUR_STEPS.filter((s) => s.requiresResearch).map((s) => s.target)
        expect(research).toEqual(['company-research'])
        expect(targets(true, false)).toEqual(
            TOUR_STEPS.map((s) => s.target).filter((t) => !research.includes(t)),
        )
    })

    it("lights the sidebar's item for the stop's page, but not inside the dialog", () => {
        const nav = (target: string) =>
            TOUR_STEPS.find((s) => s.target === target)!.also?.filter((a) => a.startsWith('nav-'))
        expect(nav('home-page')).toEqual(['nav-home'])
        expect(nav('applications-column')).toEqual(['nav-applications'])
        expect(nav('company-page')).toEqual(['nav-companies'])
        expect(nav('documents-page')).toEqual(['nav-documents'])
        expect(nav('journal-page')).toEqual(['nav-journal'])
        expect(nav('new-application-url')).toEqual([])
    })

    // The journal's body opens "Finally": it is the last page either way.
    it('ends on "Interview me" with AI on and on the Career Journal with it off', () => {
        expect(targets(true).slice(-2)).toEqual(['journal-page', 'journal-interview'])
        expect(targets(false).at(-1)).toBe('journal-page')
    })

    // ONB-25, ONB-34: the card above has no fallback, so it needs the button scrolled to the middle.
    it('puts "Interview me"\'s card above the button, which it centers', () => {
        const interview = TOUR_STEPS.find((s) => s.target === 'journal-interview')!
        expect(interview.card).toEqual({ at: 'above' })
        expect(interview.scrollTo).toBeUndefined()
    })

    it('mentions the AI assistant on the link stop only with AI on', () => {
        const body = (aiEnabled: boolean) =>
            tourStepsFor({ aiEnabled, researchAvailable: false }).find(
                (s) => s.target === 'new-application-url',
            )!.body
        expect(body(true)).toContain('AI assistant')
        expect(body(false)).not.toContain('AI')
    })
})
