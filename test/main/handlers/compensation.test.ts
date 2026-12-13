import { describe, expect, it } from 'vitest'
import { getDb } from '../../../src/db'
import * as schema from '../../../src/db/schema'
import {
    CreateApplication,
    GetApplicationTracker,
} from '../../../src/main/handlers/applicationTrackerHandler'
import {
    CreateApplicationTrackerStatus,
    DeleteApplicationTrackerStatus,
    GetApplicationTrackerStatus,
    SaveApplicationTrackerStatusWithPay,
    UpdateApplicationTrackerStatus,
} from '../../../src/main/handlers/applicationTrackerStatusHandler'
import {
    CreateCompensation,
    GetCompensation,
    GetCompensationForListing,
    UpdateCompensation,
} from '../../../src/main/handlers/compensationHandler'
import { GetJobListing, SaveJobListingWithPay } from '../../../src/main/handlers/jobListingHandler'
import { AppError } from '../../../src/main/handlers/shared'
import { jobListingUpdateOf } from '../../../src/shared/jobListing'
import type {
    NewApplicationTrackerStatus,
    NewCompensation,
    NewCompensationItem,
    NewJobListing,
} from '../../../src/models'
import { statusUpdateOf } from '../../../src/shared/applicationStatus'
import { blankCompensationItem as item } from '../../../src/shared/compensation'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeCompensation,
    makeCompensationItem,
    makeJobListing,
    makeJobSearch,
    makeUser,
    rawRow,
} from '../helpers/factories'

setupTestDb()

const usd = (dollars: number) => dollars * 100

function newPackage(
    items: NewCompensationItem[] = [],
    extra: Partial<NewCompensation> = {},
): NewCompensation {
    return {
        currency: 'USD',
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        items,
        ...extra,
    }
}

const salary = () => item('pay', 'base', { amountMin: usd(100000), period: 'year' })
const bonus = () =>
    item('pay', 'bonus', { percentMin: 1000, percentOf: 'base', isGuaranteed: false })

async function live(id: string) {
    const pkg = await GetCompensation(id)
    if (!pkg) throw new Error(`compensation ${id} not live`)
    return pkg
}

function listingInput(overrides: Partial<NewJobListing> = {}): NewJobListing {
    return {
        jobTitle: 'Engineer',
        companyId: null,
        hirerId: null,
        description: null,
        jobListingUrl: null,
        datePosted: null,
        employmentType: null,
        engagementType: null,
        contractLengthMonths: null,
        workplaceType: null,
        onsiteDaysPerWeek: null,
        location: null,
        travelPercent: null,
        seniority: null,
        companyLocationId: null,
        skills: [],
        compensationId: null,
        ...overrides,
    }
}

async function statusInput(
    overrides: Partial<NewApplicationTrackerStatus> = {},
): Promise<NewApplicationTrackerStatus> {
    return {
        applicationTrackerId: (await makeApplicationTracker()).id,
        status: 'Offer Received',
        title: null,
        eventDate: null,
        eventHasTime: false,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        completed: null,
        icon: null,
        color: null,
        kind: 'offer',
        compensationId: null,
        ...overrides,
    }
}

describe('GetCompensationForListing', () => {
    it("returns the listing's package", async () => {
        const pay = await makeCompensation()
        const listing = await makeJobListing({ compensationId: pay.id })
        expect((await GetCompensationForListing(listing.id))?.id).toBe(pay.id)
    })

    it('is null for a listing with no package', async () => {
        const listing = await makeJobListing()
        expect(await GetCompensationForListing(listing.id)).toBeNull()
    })

    it('is null when the package is deleted', async () => {
        const pay = await makeCompensation({ objectDeleted: isoDaysFromNow(-1) })
        const listing = await makeJobListing({ compensationId: pay.id })
        expect(await GetCompensationForListing(listing.id)).toBeNull()
    })

    it('is null when the listing is deleted', async () => {
        const pay = await makeCompensation()
        const listing = await makeJobListing({
            compensationId: pay.id,
            objectDeleted: isoDaysFromNow(-1),
        })
        expect(await GetCompensationForListing(listing.id)).toBeNull()
    })
})

describe('CreateCompensation', () => {
    it('writes the items in order and caches the yearly estimate', async () => {
        const pkg = await live(await CreateCompensation(newPackage([salary(), bonus()])))
        expect(pkg.items.map((i) => i.kind)).toEqual(['base', 'bonus'])
        expect(pkg.items[1]).toMatchObject({ percentMin: 1000, isGuaranteed: false })
        expect(pkg.estimatedAnnualMin).toBe(usd(110000))
        expect(pkg.estimatedAnnualMax).toBe(usd(110000))
    })

    it("takes the user's currency when it names none", async () => {
        await makeUser({ currency: 'EUR' })
        const pkg = await live(await CreateCompensation(newPackage([], { currency: null })))
        expect(pkg.currency).toBe('EUR')
    })

    it("keeps a named currency over the user's", async () => {
        await makeUser({ currency: 'EUR' })
        expect((await live(await CreateCompensation(newPackage([])))).currency).toBe('USD')
    })

    it('stays without a currency when the user has none', async () => {
        await makeUser()
        const pkg = await live(await CreateCompensation(newPackage([], { currency: null })))
        expect(pkg.currency).toBeNull()
    })

    it('ignores a cache value in the payload', async () => {
        const id = await CreateCompensation({
            ...newPackage([salary()]),
            estimatedAnnualMin: 1,
            estimatedAnnualMax: 2,
        } as NewCompensation)
        expect((await live(id)).estimatedAnnualMin).toBe(usd(100000))
    })

    it('caches a yearly override in place of the estimate', async () => {
        const pkg = await live(
            await CreateCompensation(
                newPackage([salary()], {
                    annualOverrideMin: usd(90000),
                    annualOverrideMax: usd(95000),
                }),
            ),
        )
        expect(pkg).toMatchObject({
            annualOverrideMin: usd(90000),
            annualOverrideMax: usd(95000),
            estimatedAnnualMin: usd(90000),
            estimatedAnnualMax: usd(95000),
        })
    })

    it.each<[string, NewCompensation]>([
        ['a lowercase currency', newPackage([], { currency: 'usd' })],
        ['zero hours a week', newPackage([], { hoursPerWeek: 0 })],
        ['an unknown category', newPackage([item('perk' as 'pay', 'snacks')])],
        ['a min above its max', newPackage([item('pay', 'base', { amountMin: 5, amountMax: 4 })])],
        ['a fractional amount', newPackage([item('pay', 'base', { amountMin: 1.5 })])],
        ['a negative percent', newPackage([item('pay', 'bonus', { percentMin: -1 })])],
        ['an override with one end', newPackage([], { annualOverrideMin: 5 })],
        [
            'an override min above its max',
            newPackage([], { annualOverrideMin: 5, annualOverrideMax: 4 }),
        ],
    ])('refuses %s with an AppError', async (_label, input) => {
        await expect(CreateCompensation(input)).rejects.toThrow(AppError)
    })
})

describe('UpdateCompensation', () => {
    it('edits kept items, adds new ones and soft-deletes the rest', async () => {
        const id = await CreateCompensation(newPackage([salary(), bonus()]))
        const [base, dropped] = (await live(id)).items
        const tips = item('pay', 'tips', { amountMin: usd(5), period: 'hour', isGuaranteed: false })

        const updated = await UpdateCompensation({
            ...(await live(id)),
            items: [tips, { ...base!, amountMin: usd(120000) }],
        })

        expect(updated.items.map((i) => i.kind)).toEqual(['tips', 'base'])
        expect(updated.items[1]).toMatchObject({ id: base!.id, amountMin: usd(120000) })
        const removed = await rawRow(schema.compensationItemTable, dropped!.id)
        expect(removed?.objectDeleted).not.toBeNull()
    })

    it('rewrites the cache on every save', async () => {
        const id = await CreateCompensation(newPackage([salary()]))
        const updated = await UpdateCompensation({
            ...(await live(id)),
            items: [salary(), bonus()],
        })
        expect(updated.estimatedAnnualMax).toBe(usd(110000))

        const yours = await UpdateCompensation({
            ...updated,
            annualOverrideMin: usd(1),
            annualOverrideMax: usd(2),
        })
        expect(yours.estimatedAnnualMax).toBe(usd(2))

        const cleared = await UpdateCompensation({
            ...yours,
            annualOverrideMin: null,
            annualOverrideMax: null,
            items: [],
        })
        expect(cleared.estimatedAnnualMin).toBeNull()
    })

    it("a reorder rewrites only the moved item's key", async () => {
        const id = await CreateCompensation(
            newPackage([salary(), bonus(), item('pay', 'tips', { amountMin: usd(5) })]),
        )
        const [base, extra, tips] = (await live(id)).items
        const keyOf = async (itemId: string) =>
            (await rawRow(schema.compensationItemTable, itemId))!.sortOrder
        const before = await Promise.all([base, extra, tips].map((i) => keyOf(i!.id)))

        const updated = await UpdateCompensation({
            ...(await live(id)),
            items: [tips!, base!, extra!],
        })

        expect(updated.items.map((i) => i.kind)).toEqual(['tips', 'base', 'bonus'])
        expect(await keyOf(base!.id)).toBe(before[0])
        expect(await keyOf(extra!.id)).toBe(before[1])
        expect(await keyOf(tips!.id)).not.toBe(before[2])
    })

    it('refuses an item that belongs to another package', async () => {
        const other = await live(await CreateCompensation(newPackage([salary()])))
        const id = await CreateCompensation(newPackage())
        await expect(
            UpdateCompensation({ ...(await live(id)), items: [other.items[0]!] }),
        ).rejects.toThrow(AppError)
        expect((await live(other.id)).items).toHaveLength(1)
    })
})

describe('who may hold a package', () => {
    it('creates the listing pay with the application', async () => {
        const trackerId = await CreateApplication({
            jobSearchId: (await makeJobSearch()).id,
            jobListing: listingInput(),
            compensation: newPackage([salary()]),
        })
        const tracker = await GetApplicationTracker(trackerId)
        expect(tracker?.jobListing.compensation?.items.map((i) => i.kind)).toEqual(['base'])
    })

    it('refuses a new package and a compensationId together', async () => {
        const pay = await makeCompensation()
        await expect(
            CreateApplication({
                jobSearchId: (await makeJobSearch()).id,
                jobListing: listingInput({ compensationId: pay.id }),
                compensation: newPackage(),
            }),
        ).rejects.toThrow(AppError)
    })

    it("refuses an event taking a listing's package", async () => {
        const pay = await makeCompensation()
        await makeJobListing({ compensationId: pay.id })
        await expect(
            CreateApplicationTrackerStatus(await statusInput({ compensationId: pay.id })),
        ).rejects.toThrow(/already belongs to jobListing/)
    })

    it("refuses a listing taking an event's package", async () => {
        const pay = await makeCompensation()
        await makeApplicationTrackerStatus({ compensationId: pay.id })
        await expect(
            CreateApplication({
                jobSearchId: (await makeJobSearch()).id,
                jobListing: listingInput({ compensationId: pay.id }),
            }),
        ).rejects.toThrow(/already belongs to applicationTrackerStatus/)
    })

    it.each(['counter', 'accepted'] as const)('lets a %s step carry pay', async (kind) => {
        const pay = await makeCompensation()
        const id = await CreateApplicationTrackerStatus(
            await statusInput({ kind, compensationId: pay.id }),
        )
        expect((await GetApplicationTrackerStatus(id))?.compensation?.id).toBe(pay.id)
    })

    it.each(['interview', null] as const)('refuses pay on a %s step', async (kind) => {
        const pay = await makeCompensation()
        await expect(
            CreateApplicationTrackerStatus(await statusInput({ kind, compensationId: pay.id })),
        ).rejects.toThrow(
            'Only a step that counts as Offer, Counteroffer or Accepted can carry pay. Remove its pay first.',
        )
    })

    it('refuses turning a paid offer into another kind while it keeps the pay', async () => {
        const pay = await makeCompensation()
        const id = await CreateApplicationTrackerStatus(
            await statusInput({ compensationId: pay.id }),
        )
        const status = (await GetApplicationTrackerStatus(id))!
        await expect(
            UpdateApplicationTrackerStatus({ ...statusUpdateOf(status), kind: 'interview' }),
        ).rejects.toThrow(AppError)
        const unpaid = {
            ...statusUpdateOf(status),
            kind: 'interview' as const,
            compensationId: null,
        }
        expect((await UpdateApplicationTrackerStatus(unpaid)).kind).toBe('interview')
    })

    it('lets an event keep its package, and flag it as a counter', async () => {
        const pay = await makeCompensation()
        const id = await CreateApplicationTrackerStatus(
            await statusInput({ compensationId: pay.id }),
        )
        const status = (await GetApplicationTrackerStatus(id))!
        expect(status.compensationFromCompany).toBe(true)

        const updated = await UpdateApplicationTrackerStatus({
            ...statusUpdateOf(status),
            compensationFromCompany: false,
        })
        expect(updated.compensation?.id).toBe(pay.id)
        expect(updated.compensationFromCompany).toBe(false)
    })
})

/** Every package row, deleted or not, so a save that leaks one shows up. */
async function packageCount() {
    return (
        await getDb().select({ id: schema.compensationTable.id }).from(schema.compensationTable)
    ).length
}

/** A package holding one item of `kind`. */
async function heldPackage(kind = 'base') {
    return (await makeCompensationItem({ kind, amountMin: usd(100000), period: 'year' }))
        .compensationId
}

async function listingWithPay() {
    const made = await makeJobListing({ compensationId: await heldPackage() })
    return (await GetJobListing(made.id))!
}

async function deadCompany() {
    return (await makeCompany({ objectDeleted: isoDaysFromNow(-1) })).id
}

describe("a listing's pay saves with the listing, all or nothing (sc-192)", () => {
    it('creates and links a package on a listing with none', async () => {
        const listing = (await GetJobListing((await makeJobListing()).id))!
        const saved = await SaveJobListingWithPay(
            jobListingUpdateOf(listing),
            newPackage([salary()]),
        )
        expect(saved.removedCompensationId).toBeNull()
        expect(saved.owner.compensation?.items.map((i) => i.kind)).toEqual(['base'])
        expect((await GetJobListing(listing.id))?.compensation?.id).toBe(
            saved.owner.compensation?.id,
        )
    })

    it('writes over the held package in place, with the listing fields', async () => {
        const listing = await listingWithPay()
        const held = listing.compensation!
        const saved = await SaveJobListingWithPay(
            { ...jobListingUpdateOf(listing), jobTitle: 'Staff Engineer' },
            { ...held, items: [{ ...held.items[0]!, amountMin: usd(130000) }, bonus()] },
        )
        expect(saved.owner.jobTitle).toBe('Staff Engineer')
        expect(saved.owner.compensation?.id).toBe(held.id)
        expect(saved.owner.compensation?.items.map((i) => i.kind)).toEqual(['base', 'bonus'])
        expect(saved.owner.compensation?.items[0]?.amountMin).toBe(usd(130000))
    })

    it('writes over the package the listing holds, not one the payload names', async () => {
        const listing = await listingWithPay()
        const other = await heldPackage('bonus')
        const saved = await SaveJobListingWithPay(
            { ...jobListingUpdateOf(listing), compensationId: other },
            newPackage([salary()]),
        )
        expect(saved.owner.compensation?.id).toBe(listing.compensation!.id)
        expect((await live(other)).items.map((i) => i.kind)).toEqual(['bonus'])
    })

    it('gives a listing whose package was deleted a new one', async () => {
        const pay = await makeCompensation({ objectDeleted: isoDaysFromNow(-1) })
        const made = await makeJobListing({ compensationId: pay.id })
        const listing = (await GetJobListing(made.id))!
        const saved = await SaveJobListingWithPay(jobListingUpdateOf(listing), newPackage())
        expect(saved.owner.compensation?.id).not.toBe(pay.id)
        expect((await rawRow(schema.compensationTable, pay.id))?.objectDeleted).not.toBeNull()
    })

    it('removes the pay: unlinks it, then deletes it with its items', async () => {
        const listing = await listingWithPay()
        const held = listing.compensation!
        const saved = await SaveJobListingWithPay(jobListingUpdateOf(listing), null)
        expect(saved.owner.compensation).toBeNull()
        expect(saved.removedCompensationId).toBe(held.id)
        expect((await rawRow(schema.jobListingTable, listing.id))?.compensationId).toBeNull()
        expect((await rawRow(schema.compensationTable, held.id))?.objectDeleted).not.toBeNull()
        const item = await rawRow(schema.compensationItemTable, held.items[0]!.id)
        expect(item?.objectDeleted).not.toBeNull()
    })

    it('removes nothing from a listing with no pay', async () => {
        const listing = (await GetJobListing((await makeJobListing()).id))!
        const saved = await SaveJobListingWithPay(jobListingUpdateOf(listing), null)
        expect(saved.removedCompensationId).toBeNull()
    })

    describe('a refused listing leaves its pay as it was', () => {
        it('keeps an edited package unchanged', async () => {
            const listing = await listingWithPay()
            const held = listing.compensation!
            await expect(
                SaveJobListingWithPay(
                    { ...jobListingUpdateOf(listing), companyId: await deadCompany() },
                    { ...held, items: [bonus()] },
                ),
            ).rejects.toThrow(/company .* not found/)
            expect((await live(held.id)).items.map((i) => i.kind)).toEqual(['base'])
            expect((await GetJobListing(listing.id))?.jobTitle).toBe(listing.jobTitle)
        })

        it('writes no new package', async () => {
            const listing = (await GetJobListing((await makeJobListing()).id))!
            const before = await packageCount()
            await expect(
                SaveJobListingWithPay(
                    { ...jobListingUpdateOf(listing), companyId: await deadCompany() },
                    newPackage([salary()]),
                ),
            ).rejects.toThrow(AppError)
            expect(await packageCount()).toBe(before)
            expect((await GetJobListing(listing.id))?.compensation).toBeNull()
        })

        it('keeps a package the save would have removed', async () => {
            const listing = await listingWithPay()
            await expect(
                SaveJobListingWithPay(
                    { ...jobListingUpdateOf(listing), companyId: await deadCompany() },
                    null,
                ),
            ).rejects.toThrow(AppError)
            expect((await GetJobListing(listing.id))?.compensation?.id).toBe(
                listing.compensation!.id,
            )
        })

        it('keeps the listing unchanged when the pay is refused', async () => {
            const listing = await listingWithPay()
            await expect(
                SaveJobListingWithPay(
                    { ...jobListingUpdateOf(listing), jobTitle: 'Renamed' },
                    newPackage([], { currency: 'usd' }),
                ),
            ).rejects.toThrow(AppError)
            expect((await GetJobListing(listing.id))?.jobTitle).toBe(listing.jobTitle)
        })
    })
})

describe("a step's pay saves with the step, all or nothing (sc-192)", () => {
    async function offerStep(overrides: Parameters<typeof makeApplicationTrackerStatus>[0] = {}) {
        const made = await makeApplicationTrackerStatus({
            status: 'Offer',
            kind: 'offer',
            ...overrides,
        })
        return (await GetApplicationTrackerStatus(made.id))!
    }

    it('creates and links a package, with the counter flag', async () => {
        const step = await offerStep()
        const saved = await SaveApplicationTrackerStatusWithPay(
            { ...statusUpdateOf(step), compensationFromCompany: false },
            newPackage([salary()]),
        )
        expect(saved.owner.compensation?.items.map((i) => i.kind)).toEqual(['base'])
        expect(saved.owner.compensationFromCompany).toBe(false)
    })

    it('writes over the held package and removes it with null', async () => {
        const pay = await heldPackage()
        const step = await offerStep({ compensationId: pay })
        const edited = await SaveApplicationTrackerStatusWithPay(
            statusUpdateOf(step),
            newPackage([bonus()]),
        )
        expect(edited.owner.compensation?.id).toBe(pay)
        expect(edited.owner.compensation?.items.map((i) => i.kind)).toEqual(['bonus'])

        const removed = await SaveApplicationTrackerStatusWithPay(statusUpdateOf(step), null)
        expect(removed.removedCompensationId).toBe(pay)
        expect(removed.owner.compensation).toBeNull()
        expect(await GetCompensation(pay)).toBeNull()
    })

    it('writes no package on a step that cannot carry pay', async () => {
        const step = await offerStep({ kind: 'interview' })
        const before = await packageCount()
        await expect(
            SaveApplicationTrackerStatusWithPay(statusUpdateOf(step), newPackage([salary()])),
        ).rejects.toThrow('Only a step that counts as Offer')
        expect(await packageCount()).toBe(before)
    })

    it('keeps the package when the step is refused', async () => {
        const pay = await heldPackage()
        const step = await offerStep({ compensationId: pay })
        await expect(
            SaveApplicationTrackerStatusWithPay(
                { ...statusUpdateOf(step), icon: '../escape' },
                newPackage([bonus()]),
            ),
        ).rejects.toThrow(AppError)
        await expect(
            SaveApplicationTrackerStatusWithPay(
                { ...statusUpdateOf(step), icon: '../escape' },
                null,
            ),
        ).rejects.toThrow(AppError)
        expect((await live(pay)).items.map((i) => i.kind)).toEqual(['base'])
        expect((await GetApplicationTrackerStatus(step.id))?.compensation?.id).toBe(pay)
    })

    it('refuses a deleted step and writes no package', async () => {
        const step = await offerStep()
        await DeleteApplicationTrackerStatus(step.id)
        const before = await packageCount()
        await expect(
            SaveApplicationTrackerStatusWithPay(statusUpdateOf(step), newPackage()),
        ).rejects.toThrow(/not found/)
        expect(await packageCount()).toBe(before)
    })
})
