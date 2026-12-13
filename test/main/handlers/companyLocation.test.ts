import { eq } from 'drizzle-orm'
import { describe, expect, it, vi } from 'vitest'
import * as schema from '../../../src/db/schema'
import { DeleteCompany, RestoreCompany } from '../../../src/main/handlers/companyHandler'
import {
    CreateCompanyLocation,
    DeleteCompanyLocation,
    GetAllCompanyLocations,
    GetCompanyLocation,
    RestoreCompanyLocation,
    UpdateCompanyLocation,
} from '../../../src/main/handlers/companyLocationHandler'
import { GetJobListing, UpdateJobListing } from '../../../src/main/handlers/jobListingHandler'
import { AppError } from '../../../src/main/handlers/shared'
import type { NewCompanyLocation } from '../../../src/models'
import { jobListingUpdateOf } from '../../../src/shared/jobListing'
import { setupTestDb, writableDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeCompany,
    makeCompanyLocation,
    makeJobListing,
    rawRow,
} from '../helpers/factories'

setupTestDb()

async function newLocation(
    overrides: Partial<NewCompanyLocation> = {},
): Promise<NewCompanyLocation> {
    return {
        companyId: overrides.companyId ?? (await makeCompany()).id,
        label: 'HQ',
        address: '1 Main St, Bentonville, AR',
        commuteMinutes: 25,
        commuteMiles: 14,
        ...overrides,
    }
}

async function liveListing(id: string) {
    const listing = await GetJobListing(id)
    if (!listing) throw new Error(`listing ${id} not live`)
    return listing
}

describe('writing a location', () => {
    it('round-trips every field, trimmed', async () => {
        const input = await newLocation({ label: '  HQ ', address: ' 1 Main St ' })
        const location = await GetCompanyLocation(await CreateCompanyLocation(input))
        expect(location).toMatchObject({
            companyId: input.companyId,
            label: 'HQ',
            address: '1 Main St',
            commuteMinutes: 25,
            commuteMiles: 14,
        })
    })

    it('writes a blank label as null', async () => {
        const id = await CreateCompanyLocation(await newLocation({ label: '  ' }))
        expect((await GetCompanyLocation(id))?.label).toBeNull()
    })

    it.each([
        ['a missing company', () => Promise.resolve({ companyId: crypto.randomUUID() })],
        [
            'a deleted company',
            async () => ({
                companyId: (await makeCompany({ objectDeleted: isoDaysFromNow(-1) })).id,
            }),
        ],
    ])('refuses %s', async (_label, fields) => {
        await expect(CreateCompanyLocation(await newLocation(await fields()))).rejects.toThrow(
            AppError,
        )
    })

    const invalid: [string, Partial<NewCompanyLocation>][] = [
        ['a blank address', { address: '   ' }],
        ['negative minutes', { commuteMinutes: -1 }],
        ['601 minutes', { commuteMinutes: 601 }],
        ['fractional minutes', { commuteMinutes: 2.5 }],
        ['1001 miles', { commuteMiles: 1001 }],
    ]

    it.each(invalid)('create refuses %s and writes nothing', async (_label, fields) => {
        await expect(CreateCompanyLocation(await newLocation(fields))).rejects.toThrow(AppError)
        expect(await GetAllCompanyLocations()).toEqual([])
    })

    it.each(invalid)('update refuses %s', async (_label, fields) => {
        const location = await makeCompanyLocation()
        await expect(
            UpdateCompanyLocation({
                id: location.id,
                label: null,
                address: location.address,
                commuteMinutes: null,
                commuteMiles: null,
                ...fields,
            }),
        ).rejects.toThrow(AppError)
    })

    it('keeps the company on update', async () => {
        const location = await makeCompanyLocation()
        const other = await makeCompany()
        const updated = await UpdateCompanyLocation({
            id: location.id,
            companyId: other.id,
            label: null,
            address: '2 Elm St',
            commuteMinutes: null,
            commuteMiles: null,
        } as never)
        expect(updated.companyId).toBe(location.companyId)
    })
})

describe('a listing at a location', () => {
    async function listingAt(companyId: string, workplaceType = 'onsite') {
        const location = await makeCompanyLocation({ companyId })
        const listing = await makeJobListing({
            companyId,
            workplaceType,
            companyLocationId: location.id,
        })
        return { location, listing: await liveListing(listing.id) }
    }

    it("keeps one of its company's locations", async () => {
        const company = await makeCompany()
        const { location, listing } = await listingAt(company.id)
        const saved = await UpdateJobListing(jobListingUpdateOf(listing))
        expect(saved.companyLocationId).toBe(location.id)
    })

    it("drops another company's location without an error", async () => {
        const company = await makeCompany()
        const { listing } = await listingAt(company.id)
        const elsewhere = await makeCompanyLocation()
        const saved = await UpdateJobListing({
            ...jobListingUpdateOf(listing),
            companyLocationId: elsewhere.id,
        })
        expect(saved.companyLocationId).toBeNull()
    })

    it('drops the location when the company changes', async () => {
        const company = await makeCompany()
        const { listing } = await listingAt(company.id)
        const other = await makeCompany()
        const saved = await UpdateJobListing({
            ...jobListingUpdateOf(listing),
            companyId: other.id,
        })
        expect(saved.companyLocationId).toBeNull()
    })

    it('drops the location of a remote job', async () => {
        const company = await makeCompany()
        const { listing } = await listingAt(company.id)
        const saved = await UpdateJobListing({
            ...jobListingUpdateOf(listing),
            workplaceType: 'remote',
        })
        expect(saved.companyLocationId).toBeNull()
    })

    it('drops the location when the company is cleared', async () => {
        const company = await makeCompany()
        const { listing } = await listingAt(company.id)
        const saved = await UpdateJobListing({ ...jobListingUpdateOf(listing), companyId: null })
        expect(saved.companyLocationId).toBeNull()
    })

    it('reads a deleted location as none, and a restored one back', async () => {
        const company = await makeCompany()
        const { location, listing } = await listingAt(company.id)
        await DeleteCompanyLocation(location.id)
        expect((await liveListing(listing.id)).companyLocationId).toBeNull()

        expect(await RestoreCompanyLocation(location.id)).toBe(true)
        expect((await liveListing(listing.id)).companyLocationId).toBe(location.id)
    })

    it('deletes and restores the locations with their company', async () => {
        const company = await makeCompany()
        const { location, listing } = await listingAt(company.id)
        await DeleteCompany(company.id)
        expect(await GetCompanyLocation(location.id)).toBeNull()

        await RestoreCompany(company.id)
        expect(await GetCompanyLocation(location.id)).not.toBeNull()
        expect((await liveListing(listing.id)).companyLocationId).toBe(location.id)
    })

    it('clears the location of a listing a company delete moves, and keeps it in the deletion', async () => {
        const company = await makeCompany()
        const target = await makeCompany()
        const { location, listing } = await listingAt(company.id)
        const noOffice = await makeJobListing({ companyId: company.id, workplaceType: 'onsite' })

        const deletion = await DeleteCompany(company.id, target.id)

        expect((await rawRow(schema.jobListingTable, listing.id))?.companyLocationId).toBeNull()
        expect(deletion?.companyLocationIds).toEqual({ [listing.id]: location.id })
        expect(deletion?.companyListingIds.sort()).toEqual([listing.id, noOffice.id].sort())
    })

    it('puts the location back when the undo moves the listing back', async () => {
        const company = await makeCompany()
        const target = await makeCompany()
        const { location, listing } = await listingAt(company.id)
        const deletion = await DeleteCompany(company.id, target.id)

        expect(await RestoreCompany(company.id, deletion)).toBe(true)

        expect((await liveListing(listing.id)).companyLocationId).toBe(location.id)
    })

    it("swaps an office picked at the target since for the old one, so it stays its company's", async () => {
        const company = await makeCompany()
        const target = await makeCompany()
        const { location, listing } = await listingAt(company.id)
        const deletion = await DeleteCompany(company.id, target.id)
        const targetOffice = await makeCompanyLocation({ companyId: target.id })
        await UpdateJobListing({
            ...jobListingUpdateOf(await liveListing(listing.id)),
            companyLocationId: targetOffice.id,
        })

        await RestoreCompany(company.id, deletion)

        expect((await rawRow(schema.jobListingTable, listing.id))?.companyLocationId).toBe(
            location.id,
        )
    })

    it("restores no office that isn't the restored company's", async () => {
        const company = await makeCompany()
        const target = await makeCompany()
        const { listing } = await listingAt(company.id)
        const elsewhere = await makeCompanyLocation({ companyId: target.id })
        const deletion = await DeleteCompany(company.id, target.id)
        if (!deletion) throw new Error('company not deleted')

        await RestoreCompany(company.id, {
            ...deletion,
            companyLocationIds: { [listing.id]: elsewhere.id },
        })

        expect(await rawRow(schema.jobListingTable, listing.id)).toMatchObject({
            companyId: company.id,
            companyLocationId: null,
        })
    })

    it('restores no office deleted on its own before the move', async () => {
        const company = await makeCompany()
        const target = await makeCompany()
        const { location, listing } = await listingAt(company.id)
        await DeleteCompanyLocation(location.id)
        const deletion = await DeleteCompany(company.id, target.id)

        await RestoreCompany(company.id, deletion)

        expect(await rawRow(schema.jobListingTable, listing.id)).toMatchObject({
            companyId: company.id,
            companyLocationId: null,
        })
    })

    it('puts a moved listing back at its office from the deletion the delete stored', async () => {
        const company = await makeCompany()
        const target = await makeCompany()
        const { location, listing } = await listingAt(company.id)
        await DeleteCompany(company.id, target.id)

        await RestoreCompany(company.id)

        expect(await rawRow(schema.jobListingTable, listing.id)).toMatchObject({
            companyId: company.id,
            companyLocationId: location.id,
        })
    })

    it("logs a listing that names another company's office, and reads it as none", async () => {
        const company = await makeCompany()
        const { listing } = await listingAt(company.id)
        const other = await makeCompany()
        await writableDb()
            .update(schema.jobListingTable)
            .set({ companyId: other.id })
            .where(eq(schema.jobListingTable.id, listing.id))
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})

        const read = await liveListing(listing.id)
        const logged = error.mock.calls.length
        error.mockRestore()
        expect(read.companyLocationId).toBeNull()
        expect(logged).toBe(1)
    })
})
