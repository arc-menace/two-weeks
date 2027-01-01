// The param table both IPC and the CLI socket check arguments against (sc-352). Guards
// that every channel has an entry, that a valid call passes untouched, and that a bad one
// is refused with a message naming the channel and the path to what is wrong. The typecheck
// also runs the object-check cases: it keeps a model's fields and their checks in step.
import { describe, expect, it } from 'vitest'
import type { NewCompany, NewCompensation } from '../../../src/models'
import { apiChannels, type IpcContract } from '../../../src/shared/ipcContract'
import { num, object, str, type Fields } from '../../../src/main/ipc/check'
import { checkParams, PARAMS, SOCKET_PARAMS } from '../../../src/main/ipc/params'
import { socketHandlers } from '../../../src/main/ipc/channels'

const company: NewCompany = {
    name: 'Initech',
    url: null,
    description: null,
    phone: null,
    reviewsUrl: null,
    reviewsRating: null,
}

const pay: NewCompensation = {
    currency: 'USD',
    hoursPerWeek: null,
    notes: null,
    annualOverrideMin: null,
    annualOverrideMax: null,
    items: [
        {
            category: 'pay',
            kind: 'base',
            label: null,
            amountMin: 10_000_000,
            amountMax: null,
            period: 'year',
            percentMin: null,
            percentMax: null,
            percentOf: null,
            quantity: null,
            quantityUnit: null,
            isGuaranteed: true,
            details: null,
            notes: null,
        },
    ],
}

/** The message checkParams throws, or null when the call fits. */
function problem(channel: keyof IpcContract, ...args: unknown[]) {
    try {
        checkParams(channel, args)
        return null
    } catch (err) {
        expect((err as Error).name).toBe('AppError')
        return (err as Error).message
    }
}

describe('the table', () => {
    it('has an entry for every channel and no more', () => {
        expect(Object.keys(PARAMS).sort()).toEqual([...new Set(Object.values(apiChannels))].sort())
    })

    it('has an entry for every socket-only channel, none sharing a name with a window channel', () => {
        expect(Object.keys(SOCKET_PARAMS).sort()).toEqual(Object.keys(socketHandlers).sort())
        expect(Object.keys(SOCKET_PARAMS).filter((c) => Object.hasOwn(PARAMS, c))).toEqual([])
    })

    it('names each of a channel’s params once', () => {
        for (const [channel, params] of Object.entries({ ...PARAMS, ...SOCKET_PARAMS })) {
            const names = params.map(([name]) => name)
            expect(new Set(names).size, channel).toBe(names.length)
        }
    })

    it('won’t compile an object check that misses, mistypes or outlives a field of its type', () => {
        // @ts-expect-error note has no check
        object<{ name: string; note: string | null }>({ name: str })
        // @ts-expect-error an optional field needs its check too
        object<{ name: string; note?: string }>({ name: str })
        // @ts-expect-error a check admitting another type
        object<{ name: string }>({ name: num })
        // @ts-expect-error a field piece keeping the check of a field the type dropped
        void ({ name: str, gone: str } satisfies Fields<{ name: string }>)
        expect(object<{ name: string }>({ name: str })({ name: 'x' }, 'input')).toBeNull()
    })
})

describe('a call that fits', () => {
    it('passes', () => {
        expect(problem('company:create', company)).toBeNull()
        expect(problem('company:getAll')).toBeNull()
    })

    it('passes with optional params left off or given', () => {
        expect(problem('company:delete', 'id')).toBeNull()
        expect(problem('company:delete', 'id', null)).toBeNull()
        expect(problem('company:delete', 'id', 'other')).toBeNull()
        expect(problem('company:delete', 'id', null, true)).toBeNull()
        expect(problem('applicationTracker:delete', 'id', true)).toBeNull()
        expect(problem('user:update', {}, true)).toBeNull()
    })

    it('passes with optional fields left off', () => {
        const listing = {
            jobTitle: 'Engineer',
            description: null,
            jobListingUrl: null,
            datePosted: new Date('2026-11-01'),
            employmentType: null,
            engagementType: null,
            contractLengthMonths: null,
            workplaceType: null,
            onsiteDaysPerWeek: null,
            location: null,
            companyLocationId: null,
            travelPercent: null,
            seniority: null,
            skills: [{ name: 'TypeScript', years: 3 }],
            companyId: null,
            hirerId: null,
            compensationId: null,
        }
        expect(
            problem('applicationTracker:create', { jobSearchId: 's', jobListing: listing }),
        ).toBeNull()
        expect(
            problem('applicationTracker:create', {
                jobSearchId: 's',
                jobListing: listing,
                compensation: pay,
                savedAt: new Date(),
                applied: { eventDate: null },
                notes: null,
                origin: 'recruiter',
            }),
        ).toBeNull()
    })

    it('passes a patch with any of its fields left off (sc-537)', () => {
        expect(problem('user:update', {})).toBeNull()
        expect(problem('user:update', { firstName: 'Ada', ghostedAfterDays: null })).toBeNull()
        expect(problem('deviceSettings:update', { theme: 'dark' })).toBeNull()
    })

    it('passes with keys the signature does not name', () => {
        expect(problem('company:create', { ...company, logoFileName: 'x.png' })).toBeNull()
    })

    it('passes either shape of a union', () => {
        expect(problem('compensation:restoreInto', { listingId: 'l' }, 'c')).toBeNull()
        expect(
            problem('compensation:restoreInto', { stepId: 's', fromCompany: true }, 'c'),
        ).toBeNull()
    })

    it('passes any object where the handler normalizes the value', () => {
        const rule = { side: 'pro', title: null, weight: 3, condition: { anything: true } }
        expect(problem('proConRule:create', rule)).toBeNull()
    })
})

describe('a call that does not fit', () => {
    it('names a missing param', () => {
        expect(problem('company:get')).toBe('company:get: id must be text, not undefined')
    })

    it('counts the params', () => {
        expect(problem('company:getAll', 'x')).toBe('company:getAll takes no arguments, not 1')
        expect(problem('company:get', 'a', 'b')).toBe('company:get takes at most 1, not 2')
    })

    it('names a field of the wrong type by its path', () => {
        expect(problem('company:create', { ...company, name: 3 })).toBe(
            'company:create: input.name must be text, not number',
        )
    })

    it('checks each field a patch gives', () => {
        expect(problem('user:update', { autoCompleteStatuses: 'yes' })).toBe(
            'user:update: patch.autoCompleteStatuses must be true or false, not text',
        )
        expect(problem('deviceSettings:update', { theme: 'sepia' })).toBe(
            'deviceSettings:update: patch.theme must be one of "light", "dark", not text',
        )
    })

    it("checks a JSON column's patch key by key (sc-729)", () => {
        expect(
            problem('user:update', {
                resumeValidation: { checks: { pages: false } },
                aiPrompts: { 'listing-parse': { notes: 'x' } },
            }),
        ).toBeNull()
        expect(
            problem('deviceSettings:update', { keyboardShortcuts: { reset: ['tabs.next'] } }),
        ).toBeNull()
        expect(problem('user:update', { resumeValidation: { checks: { pages: 'off' } } })).toBe(
            'user:update: patch.resumeValidation.checks.pages must be true or false, not text',
        )
        expect(
            problem('deviceSettings:update', { keyboardShortcuts: { set: { 'tabs.next': 3 } } }),
        ).toMatch(/^deviceSettings:update: patch\.keyboardShortcuts\.set\.tabs\.next must be/)
    })

    it('names an entry in a list by its index', () => {
        const items = [pay.items[0], { ...pay.items[0], isGuaranteed: 'yes' }]
        expect(problem('compensation:create', { ...pay, items })).toBe(
            'compensation:create: input.items[1].isGuaranteed must be true or false, not text',
        )
    })

    it('refuses a missing field that may be null but not absent', () => {
        const { url: _url, ...noUrl } = company
        expect(problem('company:create', noUrl)).toBe(
            'company:create: input.url must be text, not undefined',
        )
    })

    it('refuses something other than an object where one is expected', () => {
        expect(problem('company:create', null)).toBe(
            'company:create: input must be an object, not null',
        )
        expect(problem('company:create', [company])).toBe(
            'company:create: input must be an object, not a list',
        )
    })

    it('refuses a date as text, and an invalid date', () => {
        const search = { name: 'Fall', icon: null, startDate: '2026-11-01', endDate: null }
        expect(problem('jobSearch:create', search)).toBe(
            'jobSearch:create: input.startDate must be a date, not text',
        )
        expect(problem('jobSearch:create', { ...search, startDate: new Date('nope') })).toBe(
            'jobSearch:create: input.startDate must be a date, not an invalid date',
        )
    })

    it('refuses a number that is not finite', () => {
        expect(problem('company:create', { ...company, reviewsRating: Number.NaN })).toBe(
            'company:create: input.reviewsRating must be a number, not NaN',
        )
    })

    it('lists the values a closed field allows', () => {
        expect(problem('documents:create', 'jobs/a', 'letter')).toBe(
            'documents:create: kind must be one of "resume", "cover-letter", not text',
        )
    })

    it('says what each shape of a union wanted', () => {
        expect(problem('compensation:restoreInto', {}, 'c')).toBe(
            'compensation:restoreInto: owner.listingId must be text, not undefined; or owner.stepId must be text, not undefined',
        )
    })

    it('still checks the top level where the handler normalizes the rest', () => {
        const rule = { side: 'pro', title: null, weight: 3, condition: 'always' }
        expect(problem('proConRule:create', rule)).toBe(
            'proConRule:create: input.condition must be an object, not text',
        )
    })
})
