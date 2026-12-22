// The work search report's rules (sc-498): what counts as activity, the benefit weeks, and the
// rows a state's log asks for. Dates are built with local constructors so every case holds in
// any timezone; the clock-change cases exercise a real transition when the machine's zone has one.
import { describe, expect, it } from 'vitest'
import { tm } from '../../src/i18n'
import type {
    ApplicationContact,
    ApplicationTracker,
    ApplicationTrackerStatus,
    CompanyRef,
    JobListing,
    JobSearchActivity,
} from '../../src/models'
import { STATUS_KINDS, type StatusKind } from '../../src/shared/applicationStatus'
import type { JobSearchActivityKind } from '../../src/shared/jobSearchActivity'
import {
    buildWorkSearchReport,
    lastBenefitWeek,
    MAX_REPORT_DAYS,
    reportLink,
    startOfBenefitWeek,
    weekTotal,
    workSearchActivity,
    workSearchRangeProblem,
    workSearchReportFileName,
    type ReportLookups,
    type WorkSearchRange,
} from '../../src/shared/workSearchReport'

const at = (year: number, month: number, day: number, hour = 0, minute = 0) =>
    new Date(year, month - 1, day, hour, minute)
/** A day of November 2026. The 1st is a Sunday. */
const nov = (day: number, hour = 12) => at(2026, 11, day, hour)

// Wednesday 25 Nov 2026, mid-afternoon.
const NOW = at(2026, 11, 25, 15)
/** Two whole benefit weeks. */
const TWO_WEEKS: WorkSearchRange = { from: nov(8, 0), to: nov(21, 0) }

let seq = 0

/** A step that happened, of the kind given. */
function step(
    kind: StatusKind | null,
    eventDate: Date | null,
    extra: Partial<ApplicationTrackerStatus> = {},
): ApplicationTrackerStatus {
    seq++
    return {
        id: `s${seq}`,
        objectCreated: at(2026, 1, 1),
        position: `a${String(seq).padStart(4, '0')}`,
        status: kind ?? 'Coffee chat',
        title: null,
        eventDate,
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        completed: true,
        icon: null,
        color: null,
        kind,
        compensation: null,
        compensationFromCompany: true,
        ...extra,
    }
}

const ACME: CompanyRef = { id: 'acme', name: 'Acme' }
const APEX: CompanyRef = { id: 'apex', name: 'Apex Staffing' }

function tracker(
    statuses: ApplicationTrackerStatus[],
    listing: Partial<JobListing> = {},
    contacts: Pick<ApplicationContact, 'contactId' | 'role'>[] = [],
): ApplicationTracker {
    return {
        id: `t${++seq}`,
        statuses,
        contacts,
        jobListing: {
            jobTitle: 'Engineer',
            company: ACME,
            hirer: null,
            jobListingUrl: null,
            location: null,
            companyLocationId: null,
            ...listing,
        },
    } as ApplicationTracker
}

const activity = (
    trackers: ApplicationTracker[],
    range = TWO_WEEKS,
    autoComplete = true,
    now = NOW,
    logged: JobSearchActivity[] = [],
) => workSearchActivity(trackers, logged, range, autoComplete, now)

/** The ids listed, week by week. */
const listed = (...args: Parameters<typeof activity>) =>
    activity(...args).weeks.map((w) => w.steps.map((s) => s.status.id))

/** An activity logged on the search, at local midnight of its day as the app stores one. */
function logActivity(
    kind: JobSearchActivityKind,
    eventDate: Date,
    extra: Partial<JobSearchActivity> = {},
): JobSearchActivity {
    return {
        id: `l${++seq}`,
        objectCreated: at(2026, 1, 1),
        objectUpdated: null,
        objectDeleted: null,
        jobSearchId: 'search',
        kind,
        name: 'Denver Tech Job Fair',
        eventDate,
        location: null,
        contact: null,
        contactMethod: null,
        notes: null,
        ...extra,
    }
}

const NO_LOOKUPS: ReportLookups = {
    companyUrls: new Map(),
    companyPhones: new Map(),
    addresses: new Map(),
    contacts: new Map(),
}

function report(
    trackers: ApplicationTracker[],
    lookups: Partial<ReportLookups> = {},
    range = TWO_WEEKS,
    claimant: string | null = null,
    logged: JobSearchActivity[] = [],
) {
    return buildWorkSearchReport(activity(trackers, range, true, NOW, logged), {
        range,
        claimant,
        lookups: { ...NO_LOOKUPS, ...lookups },
        autoComplete: true,
        now: NOW,
        locale: 'en-US',
    })
}

/** Every row, oldest first. */
const rows = (...args: Parameters<typeof report>) => report(...args).weeks.flatMap((w) => w.rows)

/** The one row of a tracker with a single applied step. */
const rowOf = (listing: Partial<JobListing>, lookups: Partial<ReportLookups> = {}) =>
    rows([tracker([step('applied', nov(9))], listing)], lookups)[0]!

describe('what counts as an activity', () => {
    const NOT_ACTIVITY: StatusKind[] = ['saved', 'rejected', 'withdrawn', 'ghosted']

    it.each(STATUS_KINDS)('a %s step counts unless it is saving or an ending', (kind) => {
        const found = activity([tracker([step(kind, nov(9))])])
        expect(found.total).toBe(NOT_ACTIVITY.includes(kind) ? 0 : 1)
    })

    it('counts a step of no kind', () => {
        expect(activity([tracker([step(null, nov(9))])]).total).toBe(1)
    })

    it('leaves out a step marked not happened, even when its date has passed', () => {
        expect(activity([tracker([step('interview', nov(9), { completed: false })])]).total).toBe(0)
    })

    it('follows the auto-complete setting for a step never marked either way', () => {
        const unmarked = [tracker([step('interview', nov(9), { completed: null })])]
        expect(activity(unmarked, TWO_WEEKS, true).total).toBe(1)
        expect(activity(unmarked, TWO_WEEKS, false).total).toBe(0)
    })

    it('leaves out an unmarked step logged ahead for today, which is still to come', () => {
        const today = step('interview', at(2026, 11, 25), {
            completed: null,
            eventDateSetAt: nov(20),
        })
        const range = { from: nov(22, 0), to: nov(28, 0) }
        expect(activity([tracker([today])], range).total).toBe(0)
    })

    it('counts a step done today', () => {
        const range = { from: nov(22, 0), to: nov(28, 0) }
        expect(activity([tracker([step('applied', nov(25, 9))])], range).total).toBe(1)
    })

    it('leaves out a step dated after today, even when marked done', () => {
        const range = { from: nov(22, 0), to: nov(28, 0) }
        expect(activity([tracker([step('applied', nov(26, 0))])], range).total).toBe(0)
    })

    it('takes both ends of the range as whole days', () => {
        const first = step('applied', nov(8, 0))
        const last = step('applied', at(2026, 11, 21, 23, 59))
        const before = step('applied', at(2026, 11, 7, 23, 59))
        const after = step('applied', nov(22, 0))
        expect(listed([tracker([before, first, last, after])])).toEqual([[first.id], [last.id]])
    })

    it('reads the range by its days, whatever time its dates carry', () => {
        const range = { from: nov(8, 18), to: nov(8, 9) }
        expect(workSearchRangeProblem(range)).toBeNull()
        expect(activity([tracker([step('applied', nov(8, 7))])], range).total).toBe(1)
    })

    it('counts undated activities apart instead of listing them', () => {
        const found = activity([
            tracker([step('applied', null), step('interview', null), step('applied', nov(9))]),
        ])
        expect(found.total).toBe(1)
        expect(found.undated).toBe(2)
    })

    it('counts no undated step that would not be an activity with a date', () => {
        const found = activity([
            tracker([
                step('saved', null),
                step('rejected', null),
                step('interview', null, { completed: false }),
            ]),
        ])
        expect(found.undated).toBe(0)
    })

    it('counts an undated step never marked either way only when a date would make it happened', () => {
        const unmarked = [tracker([step('applied', null, { completed: null })])]
        expect(activity(unmarked, TWO_WEEKS, true).undated).toBe(1)
        expect(activity(unmarked, TWO_WEEKS, false).undated).toBe(0)
    })
})

describe('benefit weeks', () => {
    const days = (found: ReturnType<typeof activity>) =>
        found.weeks.map((w) => [w.start, w.end, w.from, w.to].map((d) => d.getDate()))

    it('start on Sunday', () => {
        expect(startOfBenefitWeek(nov(1, 0))).toEqual(nov(1, 0))
        expect(startOfBenefitWeek(nov(4, 15))).toEqual(nov(1, 0))
        expect(startOfBenefitWeek(nov(7, 23))).toEqual(nov(1, 0))
        expect(startOfBenefitWeek(nov(8, 0))).toEqual(nov(8, 0))
    })

    it('split a range of whole weeks into Sunday-to-Saturday weeks', () => {
        expect(days(activity([]))).toEqual([
            [8, 14, 8, 14],
            [15, 21, 15, 21],
        ])
    })

    it('keep the whole week but note the days covered when the range starts or ends midweek', () => {
        expect(days(activity([], { from: nov(11), to: nov(17) }))).toEqual([
            [8, 14, 11, 14],
            [15, 21, 15, 17],
        ])
    })

    it('give a one-day range its one week', () => {
        expect(days(activity([], { from: nov(11), to: nov(11) }))).toEqual([[8, 14, 11, 11]])
    })

    it('keep a week with no activity', () => {
        const only = step('applied', nov(24))
        const range = { from: nov(8, 0), to: nov(28, 0) }
        expect(listed([tracker([only])], range)).toEqual([[], [], [only.id]])
    })

    it('list a week oldest first across applications', () => {
        const late = step('interview', nov(12))
        const early = step('applied', nov(9))
        const middle = step('applied', nov(10))
        expect(listed([tracker([late, early]), tracker([middle])])).toEqual([
            [early.id, middle.id, late.id],
            [],
        ])
    })

    it.each([
        ['the clocks go back', at(2026, 10, 25), at(2026, 10, 31, 23), at(2026, 11, 1, 0, 30)],
        ['the clocks go forward', at(2026, 3, 1), at(2026, 3, 7, 23), at(2026, 3, 8, 0, 30)],
    ])('put each day in its week when %s', (_name, from, saturday, sunday) => {
        const lastDay = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 13, 23)
        const steps = [step('applied', saturday), step('applied', sunday), step('applied', lastDay)]
        const range = { from, to: lastDay }
        expect(listed([tracker(steps)], range)).toEqual([
            [steps[0]!.id],
            [steps[1]!.id, steps[2]!.id],
        ])
    })

    it.each([
        ['a Sunday', nov(22)],
        ['midweek', nov(25)],
        ['a Saturday', nov(28)],
    ])('open on the week before this one on %s', (_name, today) => {
        expect(lastBenefitWeek(today)).toEqual({ from: nov(15, 0), to: nov(21, 0) })
    })
})

describe('the range', () => {
    const daysFrom = (days: number) => ({
        from: at(2025, 1, 1),
        to: new Date(2025, 0, 1 + days - 1),
    })

    it('may be a single day', () => {
        expect(workSearchRangeProblem({ from: nov(9), to: nov(9) })).toBeNull()
    })

    it('may not end before it starts', () => {
        expect(tm(workSearchRangeProblem({ from: nov(9), to: nov(8) })!)).toBe(
            'The end date is before the start date.',
        )
    })

    it('may span two years and no more', () => {
        expect(workSearchRangeProblem(daysFrom(MAX_REPORT_DAYS))).toBeNull()
        expect(tm(workSearchRangeProblem(daysFrom(MAX_REPORT_DAYS + 1))!)).toBe(
            'Pick a range of two years or less.',
        )
    })
})

describe('a link in the report', () => {
    it('shows the site and path without the scheme or www, and links to the whole address', () => {
        expect(reportLink('https://www.acme.example/jobs/1?utm=x')).toEqual({
            text: 'acme.example/jobs/1',
            url: 'https://www.acme.example/jobs/1?utm=x',
        })
    })

    it('reads a bare site as https and shows no lone slash', () => {
        expect(reportLink('acme.example')).toEqual({
            text: 'acme.example',
            url: 'https://acme.example/',
        })
    })

    it('cuts a long address to 60 characters', () => {
        const link = reportLink(`https://jobs.acme.example/${'a'.repeat(80)}`)!
        expect(link.text).toHaveLength(60)
        expect(link.text.endsWith('…')).toBe(true)
        expect(link.url).toContain('a'.repeat(80))
    })

    it.each([null, '', '  ', 'not a url', 'file:///etc/passwd'])('is none for %j', (raw) => {
        expect(reportLink(raw)).toBeNull()
    })
})

describe('a row', () => {
    it('reads as one line of a work search log', () => {
        const listing = { jobTitle: 'Controls Engineer', jobListingUrl: 'https://acme.example/j/1' }
        expect(rowOf(listing)).toEqual({
            date: 'Mon, Nov 9, 2026',
            activity: 'Application submitted',
            details: [],
            employer: 'Acme',
            employerLines: [],
            links: [{ text: 'acme.example/j/1', url: 'https://acme.example/j/1' }],
            contacts: [],
            method: 'Online',
            position: 'Controls Engineer',
            result: 'Awaiting response',
        })
    })

    describe('activity', () => {
        it.each<[StatusKind, string]>([
            ['applied', 'Application submitted'],
            ['interview', 'Interview'],
            ['followUp', 'Follow-up'],
            ['offer', 'Offer received'],
            ['counter', 'Counteroffer'],
            ['accepted', 'Offer accepted'],
        ])('names a %s step in fixed words', (kind, words) => {
            const custom = step(kind, nov(9), { status: 'My own name' })
            expect(rows([tracker([custom])])[0]!.activity).toBe(words)
        })

        it("names a step of no kind by the user's status", () => {
            expect(rows([tracker([step(null, nov(9))])])[0]).toMatchObject({
                activity: 'Coffee chat',
                details: [],
            })
        })

        it.each([
            ['Applied', 'applied'],
            ['Interview', 'interview'],
            ['INTERVIEW', 'interview'],
            ['Application submitted', 'applied'],
        ] as const)('adds nothing under it for a status that only says "%s"', (status, kind) => {
            expect(rows([tracker([step(kind, nov(9), { status })])])[0]!.details).toEqual([])
        })

        it("adds the user's status when it says more than the kind", () => {
            const screening = step('interview', nov(9), { status: 'Recruiter Screening' })
            expect(rows([tracker([screening])])[0]!.details).toEqual(['Recruiter Screening'])
        })

        it("adds the step's title in place of its status", () => {
            const panel = step('interview', nov(9), {
                status: 'Recruiter Screening',
                title: ' Panel with the CTO ',
            })
            expect(rows([tracker([panel])])[0]!.details).toEqual(['Panel with the CTO'])
        })

        it('adds where it was held', () => {
            const onsite = step('interview', nov(9), { location: ' Room 4 ' })
            expect(rows([tracker([onsite])])[0]!.details).toEqual(['Room 4'])
        })

        it('leaves a meeting link out of the text', () => {
            const call = step('interview', nov(9), { location: 'https://meet.example/abc' })
            expect(rows([tracker([call])])[0]!.details).toEqual([])
        })
    })

    describe('employer', () => {
        it('is the company the job is for', () => {
            expect(rowOf({ company: ACME, hirer: null })).toMatchObject({
                employer: 'Acme',
                employerLines: [],
            })
        })

        it('names the agency under the company when there are both', () => {
            expect(rowOf({ company: ACME, hirer: APEX })).toMatchObject({
                employer: 'Acme',
                employerLines: ['Through Apex Staffing'],
            })
        })

        it('does not name a company as its own agency', () => {
            expect(rowOf({ company: ACME, hirer: ACME }).employerLines).toEqual([])
        })

        it('is the agency when the company is not known', () => {
            const urls = new Map([['apex', 'apex.example']])
            expect(rowOf({ company: null, hirer: APEX }, { companyUrls: urls })).toMatchObject({
                employer: 'Apex Staffing',
                employerLines: [],
                links: [{ text: 'apex.example', url: 'https://apex.example/' }],
            })
        })

        it('says so when there is neither', () => {
            expect(rowOf({ company: null, hirer: null }).employer).toBe('Unknown employer')
        })

        it("gives the office's address before the listing's location", () => {
            const addresses = new Map([['office', '1200 17th St, Denver, CO']])
            const listing = { companyLocationId: 'office', location: 'Denver' }
            expect(rowOf(listing, { addresses }).employerLines).toEqual([
                '1200 17th St, Denver, CO',
            ])
        })

        it("falls back to the listing's location when the office is gone", () => {
            const listing = { companyLocationId: 'office', location: ' Denver ' }
            expect(rowOf(listing).employerLines).toEqual(['Denver'])
        })

        it("gives the company's phone under its address", () => {
            const companyPhones = new Map([['acme', '(303) 555-0100']])
            expect(rowOf({ location: 'Denver' }, { companyPhones }).employerLines).toEqual([
                'Denver',
                '(303) 555-0100',
            ])
        })

        it("gives the agency's phone only when the company is not known", () => {
            const companyPhones = new Map([['apex', '(303) 555-0199']])
            const lines = (company: CompanyRef | null) =>
                rowOf({ company, hirer: APEX }, { companyPhones }).employerLines
            expect(lines(null)).toEqual(['(303) 555-0199'])
            expect(lines(ACME)).toEqual(['Through Apex Staffing'])
        })

        it("links the company's site, then the listing", () => {
            const companyUrls = new Map([['acme', 'https://www.acme.example']])
            const listing = { jobListingUrl: 'https://boards.example/acme/1' }
            expect(rowOf(listing, { companyUrls }).links.map((l) => l.text)).toEqual([
                'acme.example',
                'boards.example/acme/1',
            ])
        })

        it('links nothing that is not a web address', () => {
            const companyUrls = new Map<string, string | null>([['acme', null]])
            expect(rowOf({ jobListingUrl: 'see the email' }, { companyUrls }).links).toEqual([])
        })
    })

    describe('person contacted', () => {
        const people = (contacts: ReportLookups['contacts'], links: [string, string | null][]) =>
            rows(
                [
                    tracker(
                        [step('applied', nov(9))],
                        {},
                        links.map(([contactId, role]) => ({ contactId, role })),
                    ),
                ],
                { contacts },
            )[0]!.contacts

        type Person = ReportLookups['contacts'] extends ReadonlyMap<string, infer P> ? P : never
        const person = (overrides: Partial<Person> = {}): Person => ({
            firstName: 'Ada',
            lastName: 'Byron',
            email: null,
            phone: null,
            jobTitle: null,
            ...overrides,
        })

        it("lists the application's people in order, with how to reach them", () => {
            const contacts = new Map([
                ['a', person({ email: 'ada@acme.example', phone: '303-555-0142' })],
                ['b', person({ firstName: 'Grace', lastName: null, phone: '303-555-0100' })],
            ])
            expect(
                people(contacts, [
                    ['b', null],
                    ['a', 'Recruiter'],
                ]),
            ).toEqual([
                ['Grace', '303-555-0100'],
                ['Ada Byron, Recruiter', 'ada@acme.example · 303-555-0142'],
            ])
        })

        it("gives the role on this application before the person's job title", () => {
            const contacts = new Map([['a', person({ jobTitle: 'Talent Partner' })]])
            expect(people(contacts, [['a', 'Recruiter']])).toEqual([['Ada Byron, Recruiter']])
            expect(people(contacts, [['a', ' ']])).toEqual([['Ada Byron, Talent Partner']])
        })

        it('leaves out a person the lookups do not hold', () => {
            expect(people(new Map(), [['gone', 'Recruiter']])).toEqual([])
        })
    })

    describe('how contacted', () => {
        const methodOf = (kind: StatusKind, listing: Partial<JobListing>, location?: string) =>
            rows([tracker([step(kind, nov(9), { location: location ?? null })], listing)])[0]!
                .method

        it('is online for an application to a listing with a link', () => {
            expect(methodOf('applied', { jobListingUrl: 'acme.example/jobs/1' })).toBe('Online')
        })

        it('is online for a step held at a link', () => {
            expect(methodOf('interview', {}, 'https://meet.example/abc')).toBe('Online')
        })

        it('is what the user recorded, over what the record shows (sc-500)', () => {
            const recorded = (contactMethod: ApplicationTrackerStatus['contactMethod']) =>
                rows([
                    tracker([step('applied', nov(9), { contactMethod })], {
                        jobListingUrl: 'acme.example/jobs/1',
                    }),
                ])[0]!.method
            expect(recorded('inPerson')).toBe('In person')
            expect(recorded('phone')).toBe('Phone')
            expect(recorded('email')).toBe('Email')
            expect(recorded('mail')).toBe('Mail')
            expect(recorded(null)).toBe('Online')
        })

        it.each([
            ['an application with no link', 'applied', {}, undefined],
            ['an interview, whatever the listing', 'interview', { jobListingUrl: 'a.example' }, ''],
            ['a place with a dot in it', 'interview', {}, 'St. Louis office'],
        ] as const)('is left blank for %s', (_name, kind, listing, location) => {
            expect(methodOf(kind, listing, location)).toBeNull()
        })
    })

    describe('result', () => {
        it.each<[StatusKind, string]>([
            ['interview', 'Interviewing'],
            ['offer', 'Offer received'],
            ['counter', 'Negotiating offer'],
            ['accepted', 'Offer accepted'],
            ['rejected', 'Not selected'],
            ['withdrawn', 'Withdrew'],
            ['ghosted', 'No response'],
        ])('reads where the application stands now: at %s', (kind, words) => {
            // After the range, so the row is the application and the result is today's.
            const application = tracker([step('applied', nov(9)), step(kind, nov(23))])
            expect(rows([application])).toEqual([expect.objectContaining({ result: words })])
        })

        it('is the same on every row of an application', () => {
            const application = tracker([
                step('applied', nov(9)),
                step('interview', nov(12)),
                step('rejected', nov(16)),
            ])
            expect(rows([application]).map((r) => r.result)).toEqual([
                'Not selected',
                'Not selected',
            ])
        })

        it('still awaits a response after a follow-up', () => {
            const application = tracker([step('applied', nov(9)), step('followUp', nov(16))])
            expect(rows([application]).map((r) => r.result)).toEqual([
                'Awaiting response',
                'Awaiting response',
            ])
        })

        it('ignores a step that has not happened', () => {
            const booked = step('interview', at(2026, 12, 2), { completed: null })
            expect(rows([tracker([step('applied', nov(9)), booked])])[0]!.result).toBe(
                'Awaiting response',
            )
        })

        it("is the current step's own name when it has no kind", () => {
            const application = tracker([step('applied', nov(9)), step(null, nov(10))])
            expect(rows([application])[0]!.result).toBe('Coffee chat')
        })

        it('is not applied yet for a saved listing the user only chased', () => {
            const application = tracker([step('saved', nov(8)), step('followUp', nov(9))])
            expect(rows([application])[0]!.result).toBe('Not applied yet')
        })

        it('is blank when no step stands as current', () => {
            expect(rows([tracker([step('followUp', nov(9))])])[0]!.result).toBe('')
        })
    })
})

describe('the report', () => {
    const SIX = [
        tracker([step('applied', nov(9)), step('interview', nov(12)), step('interview', nov(17))]),
        tracker([step('applied', nov(10)), step('followUp', nov(18))]),
        tracker([step('applied', nov(16))]),
    ]

    it('is headed by who, when and how much', () => {
        expect(report(SIX, {}, TWO_WEEKS, ' Sam Example ')).toMatchObject({
            title: 'Work Search Activity Report',
            claimant: 'Sam Example',
            period: 'November 8, 2026 – November 21, 2026',
            summary:
                '6 activities over 2 weeks: 3 applications submitted, 2 interviews, 1 follow-up',
            footer: "Generated November 25, 2026 by two weeks from the claimant's own job search records.",
            // Listed whole, since users see them and the template lays out seven cells a row.
            columns: [
                'Date',
                'Activity',
                'Employer and contact details',
                'Person contacted',
                'How contacted',
                'Position sought',
                'Result so far',
            ],
            emptyWeek: 'No work search activities recorded for this week.',
        })
    })

    it.each([null, '', '   '])('has no claimant for a name of %j', (name) => {
        expect(report(SIX, {}, TWO_WEEKS, name).claimant).toBeNull()
    })

    it('counts one of each in the singular', () => {
        const range = { from: nov(8, 0), to: nov(14, 0) }
        expect(report([tracker([step('applied', nov(9))])], {}, range).summary).toBe(
            '1 activity over 1 week: 1 application submitted',
        )
    })

    it('counts steps of no kind as other activities, last', () => {
        const mixed = [
            tracker([step(null, nov(9)), step('offer', nov(10)), step('applied', nov(11))]),
        ]
        expect(report(mixed).summary).toBe(
            '3 activities over 2 weeks: 1 application submitted, 1 offer received, 1 other activity',
        )
        expect(report([tracker([step(null, nov(9)), step(null, nov(10))])]).summary).toBe(
            '2 activities over 2 weeks: 2 other activities',
        )
    })

    it('heads each week with its days and count', () => {
        const { weeks } = report(SIX)
        expect(weeks.map(({ heading, note, count }) => ({ heading, note, count }))).toEqual([
            {
                heading: 'Week of Sunday, November 8, 2026 – Saturday, November 14, 2026',
                note: null,
                count: '3 activities',
            },
            {
                heading: 'Week of Sunday, November 15, 2026 – Saturday, November 21, 2026',
                note: null,
                count: '3 activities',
            },
        ])
    })

    it('notes the days covered of a week the range holds only part of', () => {
        const range = { from: nov(11), to: nov(17) }
        const { weeks } = report([tracker([step('applied', nov(12))])], {}, range)
        expect(weeks.map(({ note, count, rows }) => [note, count, rows.length])).toEqual([
            ['This report covers Nov 11 – Nov 14 of this week.', '1 activity', 1],
            ['This report covers Nov 15 – Nov 17 of this week.', '0 activities', 0],
        ])
    })

    it('counts logged activities by kind after the applications, with Other last (sc-499)', () => {
        const logged = [
            logActivity('jobFair', nov(9)),
            logActivity('jobFair', nov(10)),
            logActivity('other', nov(11)),
            logActivity('skillsDevelopment', nov(12)),
        ]
        expect(
            report(
                [tracker([step(null, nov(9)), step('applied', nov(9))])],
                {},
                TWO_WEEKS,
                null,
                logged,
            ).summary,
        ).toBe(
            '6 activities over 2 weeks: 1 application submitted, 2 job fairs, 1 skills development activity, 2 other activities',
        )
    })

    it('names its file by the range, as sortable dates', () => {
        expect(workSearchReportFileName({ from: at(2026, 1, 4), to: at(2026, 11, 21) })).toBe(
            'Work search report 2026-01-04 to 2026-11-21.pdf',
        )
    })
})

describe('activities logged on the search (sc-499)', () => {
    it('land in their benefit week beside the steps and count toward it', () => {
        const { weeks, total } = activity(
            [tracker([step('applied', nov(9))])],
            TWO_WEEKS,
            true,
            NOW,
            [logActivity('jobFair', nov(10, 0)), logActivity('workshop', nov(16, 0))],
        )
        expect(weeks.map((w) => [w.steps.length, w.logged.length, weekTotal(w)])).toEqual([
            [1, 1, 2],
            [0, 1, 1],
        ])
        expect(total).toBe(3)
    })

    it('leave out one outside the range or dated after today', () => {
        const { total } = activity([], { from: nov(8, 0), to: nov(28, 0) }, true, NOW, [
            logActivity('jobFair', nov(7, 0)),
            logActivity('jobFair', nov(25, 0)),
            logActivity('jobFair', nov(26, 0)),
        ])
        expect(total).toBe(1)
    })

    it('read as a line of the log, the event standing in for the employer', () => {
        const row = rows([], {}, TWO_WEEKS, null, [
            logActivity('jobFair', nov(10, 0), {
                name: 'Denver Tech Job Fair',
                location: 'Colorado Convention Center',
                contact: 'Pat Lee, Acme recruiter',
                contactMethod: 'inPerson',
                notes: 'Talked to six employers',
            }),
        ])[0]
        expect(row).toEqual({
            date: 'Tue, Nov 10, 2026',
            activity: 'Job fair',
            details: ['Talked to six employers'],
            employer: 'Denver Tech Job Fair',
            employerLines: ['Colorado Convention Center'],
            links: [],
            contacts: [['Pat Lee, Acme recruiter']],
            method: 'In person',
            position: '',
            result: '',
        })
    })

    it('link a web address and read it as online unless a method is recorded', () => {
        const at = (contactMethod: JobSearchActivity['contactMethod']) =>
            rows([], {}, TWO_WEEKS, null, [
                logActivity('jobBoard', nov(10, 0), {
                    location: 'https://www.indeed.com/profile',
                    contactMethod,
                }),
            ])[0]!
        expect(at(null)).toMatchObject({
            employerLines: [],
            links: [{ text: 'indeed.com/profile', url: 'https://www.indeed.com/profile' }],
            method: 'Online',
        })
        expect(at('email').method).toBe('Email')
    })

    it('leave how contacted blank when nothing shows it', () => {
        expect(
            rows([], {}, TWO_WEEKS, null, [logActivity('workshop', nov(10, 0))])[0]!.method,
        ).toBeNull()
    })

    it('sort with the steps by day', () => {
        const listedRows = rows(
            [tracker([step('applied', nov(9)), step('interview', nov(11))])],
            {},
            TWO_WEEKS,
            null,
            [logActivity('jobFair', nov(10, 0)), logActivity('workshop', nov(8, 0))],
        )
        expect(listedRows.map((r) => r.activity)).toEqual([
            'Job search workshop',
            'Application submitted',
            'Job fair',
            'Interview',
        ])
    })
})
