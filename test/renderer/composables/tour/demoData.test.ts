// The tour's example search (sc-124): that it fills every Home card through Home's own
// rules on any day of the week, that its rows hang together, and that nothing in it can
// set off a write (an accepted offer opens the celebration). Rows are checked by the
// rules every one must follow, not one by one, so a row added later is covered too.
import { describe, expect, it } from 'vitest'
import { buildDemoData, DEMO_ID_PREFIX } from '../../../../src/composables/tour/demoData'
import {
    addDays,
    applicationTotals,
    startOfWeek,
    upcomingEvents,
    weekBoard,
} from '../../../../src/shared/applicationStats'
import { DEFAULT_STATUS_OPTIONS } from '../../../../src/shared/applicationStatus'
import { companyProfileNeedsLookup } from '../../../../src/shared/companyProfile'
import { compareKeys } from '../../../../src/shared/orderKey'

// A Monday at noon; the week cases walk from here to Sunday.
const MONDAY = new Date(2026, 9, 12, 12)
const WEEK = Array.from({ length: 7 }, (_, i): [string, Date] => [
    addDays(MONDAY, i).toDateString(),
    new Date(2026, 9, 12 + i, 12),
])

const demo = buildDemoData(MONDAY)

/** Every row in the example with an id, nested ones included. */
function allRows() {
    const { jobSearch, companies, trackers, workExperiences } = demo
    return [
        jobSearch,
        ...companies,
        ...trackers.flatMap((t) => [
            t,
            t.jobListing,
            ...(t.jobListing.compensation
                ? [t.jobListing.compensation, ...t.jobListing.compensation.items]
                : []),
            ...t.statuses,
            ...t.prosCons,
        ]),
        ...workExperiences.flatMap((w) => [w, ...(w.company ? [w.company] : []), ...w.entries]),
    ]
}

describe('ids', () => {
    it('all carry the demo prefix', () => {
        expect(allRows().filter((r) => !r.id.startsWith(DEMO_ID_PREFIX))).toEqual([])
    })

    it('never repeat', () => {
        const ids = allRows().map((r) => r.id)
        expect(new Set(ids).size).toBe(ids.length)
    })

    it('are the same on every build, so nothing keys off a random one', () => {
        expect(buildDemoData(MONDAY).trackers.map((t) => t.id)).toEqual(
            demo.trackers.map((t) => t.id),
        )
    })
})

describe('applications', () => {
    it('are all in the example search', () => {
        expect(demo.trackers.every((t) => t.jobSearchId === demo.jobSearch.id)).toBe(true)
    })

    it('name only companies in the example', () => {
        const ids = new Set(demo.companies.map((c) => c.id))
        for (const t of demo.trackers) {
            expect(ids.has(t.jobListing.company!.id)).toBe(true)
            expect(t.jobListing.company!.name).toBe(
                demo.companies.find((c) => c.id === t.jobListing.company!.id)!.name,
            )
        }
    })

    it('the first, which Applications opens as a preview, has a timeline, pay and pros and cons', () => {
        const [first] = demo.trackers
        expect(first.jobListing.jobTitle).toBe('Senior Software Engineer')
        expect(first.jobListing.company?.name).toBe('Lumen Robotics')
        expect(first.statuses.length).toBeGreaterThan(1)
        expect(first.jobListing.compensation?.items.length).toBeGreaterThan(0)
        expect(first.prosCons.some((p) => p.side === 'pro')).toBe(true)
        expect(first.prosCons.some((p) => p.side === 'con')).toBe(true)
    })

    it('include no accepted offer, which would open the celebration', () => {
        const kinds = demo.trackers.flatMap((t) => t.statuses.map((s) => s.kind))
        expect(kinds).not.toContain('accepted')
    })
})

describe('companies', () => {
    // A lookup would ask main about a row only the stores have, and show its error on the company page.
    it('are looked up already, with a site and a job board found', () => {
        for (const company of demo.companies) {
            expect(companyProfileNeedsLookup(company, MONDAY)).toBe(false)
            expect(company.profile?.sources).toMatchObject({ site: 'found', jobs: 'found' })
        }
    })
})

describe('steps', () => {
    const steps = demo.trackers.flatMap((t) => t.statuses)

    it('each match a default status, so they show its icon and color', () => {
        for (const s of steps) {
            const option = DEFAULT_STATUS_OPTIONS.find((o) => o.status === s.status)
            expect(option, s.status).toBeDefined()
            expect(s.icon).toBe(option!.icon)
            expect(s.kind).toBe(option!.kind)
        }
    })

    it('are in timeline order, by position and by date', () => {
        for (const t of demo.trackers) {
            const byKey = [...t.statuses].sort((a, b) => compareKeys(a.position, b.position))
            expect(byKey).toEqual(t.statuses)
            const times = t.statuses.map((s) => s.eventDate!.getTime())
            expect(times).toEqual([...times].sort((a, b) => a - b))
        }
    })

    it('are done once their date has passed and not before', () => {
        for (const s of steps) {
            expect(s.completed).toBe(s.eventDate!.getTime() <= MONDAY.getTime())
        }
    })
})

describe('Home, on any day of the week', () => {
    it.each(WEEK)('%s: enough applied for the stats', (_, now) => {
        // HomePage's MIN_APPLIED.
        expect(applicationTotals(buildDemoData(now).trackers, now).applied).toBeGreaterThanOrEqual(
            5,
        )
    })

    it.each(WEEK)('%s: the week board has something on it', (_, now) => {
        const board = weekBoard(buildDemoData(now).trackers, now)
        expect(board.some((d) => d.sent.length + d.steps.length > 0)).toBe(true)
    })

    it.each(WEEK)('%s: "After this week" has something in it', (_, now) => {
        const nextWeek = addDays(startOfWeek(now), 7)
        expect(
            upcomingEvents(buildDemoData(now).trackers, true, now, 5, nextWeek).length,
        ).toBeGreaterThan(0)
    })
})

describe('journal', () => {
    it('has two jobs, each with an entry that points back at it', () => {
        expect(demo.workExperiences).toHaveLength(2)
        for (const w of demo.workExperiences) {
            expect(w.entries.length).toBeGreaterThan(0)
            expect(w.entries.every((e) => e.workExperienceId === w.id)).toBe(true)
        }
    })

    it('has one current job', () => {
        expect(demo.workExperiences.filter((w) => w.endMonth === null)).toHaveLength(1)
    })
})
