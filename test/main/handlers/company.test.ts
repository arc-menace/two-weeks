import { existsSync } from 'node:fs'
import { readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as schema from '../../../src/db/schema'
import {
    ClearCompanyLogo,
    CreateCompany,
    DeleteCompany,
    GetAllCompanies,
    GetCompany,
    RestoreCompany,
    ResolveCompanyLogo,
    SaveCompanyResearch,
    ResolveCompanyProfile,
    DraftCompanyLogoFromBytes,
    DraftCompanyLogoFromFile,
    DraftCompanyLogoFromSite,
    SaveCompanyLogo,
    UpdateCompany,
} from '../../../src/main/handlers/companyHandler'
import { lookupCompanyProfile } from '../../../src/main/company/profile'
import type { Company } from '../../../src/models'
import { companyLogoNeedsLookup } from '../../../src/shared/companyLogo'
import { getImageDir } from '../../../src/main/images/imageStore'
import { PreviewCompanyLogo } from '../../../src/main/images/logoPreview'
import { lookUpSiteIcon } from '../../../src/main/images/siteIcon'
import { AppError } from '../../../src/main/handlers/shared'
import { CreateWorkExperience } from '../../../src/main/handlers/workExperienceHandler'
import { setupTestDb, testDir } from '../helpers/db'
import { recordUsage } from '../helpers/usage'
import {
    buildCompanyProfile,
    isoDaysFromNow,
    makeCompany,
    makeJobListing,
    PNG_BYTES,
    rawRow,
} from '../helpers/factories'

vi.mock('../../../src/main/images/siteIcon', () => ({ lookUpSiteIcon: vi.fn() }))
vi.mock('../../../src/main/company/profile', () => ({ lookupCompanyProfile: vi.fn() }))
// Most tests only care about the bytes, so they script this; `siteBlocked` covers the rest.
const fetchIcon = vi.fn<(url: string | null) => Promise<Uint8Array | null>>()
let siteBlocked = false
const lookup = vi.mocked(lookupCompanyProfile)

setupTestDb()
beforeEach(async () => {
    fetchIcon.mockReset()
    siteBlocked = false
    vi.mocked(lookUpSiteIcon).mockImplementation(async (url) => {
        const bytes = await fetchIcon(url)
        return bytes ? { bytes, blocked: false } : { bytes: null, blocked: siteBlocked }
    })
    lookup.mockReset()
    await rm(getImageDir(), { recursive: true, force: true })
})

const filesOnDisk = async () =>
    existsSync(getImageDir()) ? (await readdir(getImageDir())).sort() : []

async function pickable(name: string) {
    const source = path.join(testDir(), name)
    await writeFile(source, PNG_BYTES)
    return source
}

async function live(id: string) {
    const company = await GetCompany(id)
    if (!company) throw new Error(`company ${id} not live`)
    return company
}

describe('UpdateCompany', () => {
    it('marks a scraped logo stale when the url changes', async () => {
        const company = await makeCompany({
            logoSource: 'site',
            logoFetchedAt: isoDaysFromNow(-1),
            logoLookupFailed: true,
        })
        const updated = await UpdateCompany({
            ...(await live(company.id)),
            url: 'https://new.example',
        })
        expect(updated.logoFetchedAt).toBeNull()
        expect(updated.logoLookupFailed).toBe(false)
    })

    it('leaves a user-picked logo alone when the url changes', async () => {
        const fetchedAt = isoDaysFromNow(-1)
        const company = await makeCompany({ logoSource: 'user', logoFetchedAt: fetchedAt })
        const updated = await UpdateCompany({
            ...(await live(company.id)),
            url: 'https://new.example',
        })
        expect(updated.logoFetchedAt?.toISOString()).toBe(fetchedAt)
    })

    it('leaves a removed logo whose lookup then missed alone when the url changes', async () => {
        const fetchedAt = isoDaysFromNow(-1)
        const company = await makeCompany({
            logoSource: 'user',
            logoFetchedAt: fetchedAt,
            logoLookupFailed: true,
        })
        const updated = await UpdateCompany({
            ...(await live(company.id)),
            url: 'https://new.example',
        })
        expect(updated.logoFetchedAt?.toISOString()).toBe(fetchedAt)
        expect(updated.logoLookupFailed).toBe(true)
        expect(companyLogoNeedsLookup(updated)).toBe(false)
    })

    it('leaves the logo alone when the url is unchanged', async () => {
        const fetchedAt = isoDaysFromNow(-1)
        const company = await makeCompany({ logoSource: 'site', logoFetchedAt: fetchedAt })
        const updated = await UpdateCompany({ ...(await live(company.id)), name: 'Renamed' })
        expect(updated.name).toBe('Renamed')
        expect(updated.logoFetchedAt?.toISOString()).toBe(fetchedAt)
    })

    it('marks the profile stale when the url changes, keeping it on screen', async () => {
        const profile = JSON.stringify(buildCompanyProfile())
        const company = await makeCompany({ profile, profileFetchedAt: isoDaysFromNow(-1) })
        const updated = await UpdateCompany({
            ...(await live(company.id)),
            url: 'https://new.example',
        })
        expect(updated.profileFetchedAt).toBeNull()
        expect(updated.profile).toEqual(buildCompanyProfile())
    })

    it('leaves the profile current when the url is unchanged', async () => {
        const fetchedAt = isoDaysFromNow(-1)
        const company = await makeCompany({
            profile: JSON.stringify(buildCompanyProfile()),
            profileFetchedAt: fetchedAt,
        })
        const updated = await UpdateCompany({ ...(await live(company.id)), name: 'Renamed' })
        expect(updated.profileFetchedAt?.toISOString()).toBe(fetchedAt)
    })

    // The type rules these fields out, but a renderer can send anything.
    it('ignores profile columns in the payload', async () => {
        const company = await makeCompany()
        const payload: Company = {
            ...(await live(company.id)),
            profile: buildCompanyProfile({ url: 'https://evil.example/' }),
            profileFetchedAt: new Date(),
        }
        await UpdateCompany(payload)
        const raw = await rawRow(schema.companyTable, company.id)
        expect(raw).toMatchObject({ profile: null, profileFetchedAt: null })
    })

    it('ignores logo columns in the payload', async () => {
        const company = await makeCompany()
        const payload: Company = {
            ...(await live(company.id)),
            logoFileName: '../../evil.png',
            logoSource: 'user',
            logoLookupFailed: true,
        }
        await UpdateCompany(payload)
        const raw = await rawRow(schema.companyTable, company.id)
        expect(raw).toMatchObject({ logoFileName: null, logoSource: null, logoLookupFailed: false })
    })
})

describe('text fields', () => {
    const input = {
        name: 'Initech',
        url: null,
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
    }

    it('trims the text and stores blank optional text as null', async () => {
        const id = await CreateCompany({
            name: '  Initech ',
            url: ' https://initech.example ',
            description: '   ',
            phone: '  ',
            reviewsUrl: '',
            reviewsRating: null,
        })
        const company = await live(id)
        expect(company.name).toBe('Initech')
        expect(company.url).toBe('https://initech.example')
        expect(company.description).toBeNull()
        expect(company.phone).toBeNull()
        expect(company.reviewsUrl).toBeNull()
    })

    // A renderer can send anything, so a non-string is checked rather than left to the driver.
    const badNames: [string, unknown][] = [
        ['an empty name', ''],
        ['a whitespace name', '   '],
        ['a non-string name', 42],
    ]

    it.each(badNames)('create refuses %s and writes nothing', async (_label, name) => {
        await expect(CreateCompany({ ...input, name: name as string })).rejects.toThrow(AppError)
        expect(await GetAllCompanies()).toEqual([])
    })

    it.each(badNames)('update refuses %s', async (_label, name) => {
        const company = await makeCompany()
        await expect(
            UpdateCompany({ ...(await live(company.id)), name: name as string }),
        ).rejects.toThrow(AppError)
        expect((await live(company.id)).name).toBe(company.name)
    })

    it('refuses a non-string url', async () => {
        await expect(CreateCompany({ ...input, url: 42 as unknown as string })).rejects.toThrow(
            AppError,
        )
    })

    it('leaves the logo and profile current when the url differs only by whitespace', async () => {
        const fetchedAt = isoDaysFromNow(-1)
        const company = await makeCompany({
            url: 'https://initech.example',
            logoSource: 'site',
            logoFetchedAt: fetchedAt,
            profile: JSON.stringify(buildCompanyProfile()),
            profileFetchedAt: fetchedAt,
        })
        const updated = await UpdateCompany({
            ...(await live(company.id)),
            url: ' https://initech.example  ',
        })
        expect(updated.url).toBe('https://initech.example')
        expect(updated.logoFetchedAt?.toISOString()).toBe(fetchedAt)
        expect(updated.profileFetchedAt?.toISOString()).toBe(fetchedAt)
    })
})

describe('reviews', () => {
    const input = { name: 'Initech', url: null, description: null, phone: null, reviewsUrl: null }

    it('stores the reviews url and dates a rating given at create', async () => {
        const id = await CreateCompany({
            ...input,
            reviewsUrl: 'glassdoor.com/Reviews/initech',
            reviewsRating: 38,
        })
        const company = await live(id)
        expect(company.reviewsUrl).toBe('glassdoor.com/Reviews/initech')
        expect(company.reviewsCheckedAt).toBeInstanceOf(Date)
    })

    it('leaves the date empty when created without a rating', async () => {
        const id = await CreateCompany({ ...input, reviewsRating: null })
        expect((await live(id)).reviewsCheckedAt).toBeNull()
    })

    it('dates a changed rating', async () => {
        const company = await makeCompany({
            reviewsRating: 38,
            reviewsCheckedAt: isoDaysFromNow(-30),
        })
        const updated = await UpdateCompany({ ...(await live(company.id)), reviewsRating: 41 })
        expect(updated.reviewsCheckedAt!.getTime()).toBeGreaterThan(Date.now() - 60_000)
    })

    it('keeps the date when the rating is unchanged', async () => {
        const checkedAt = isoDaysFromNow(-30)
        const company = await makeCompany({ reviewsRating: 38, reviewsCheckedAt: checkedAt })
        const updated = await UpdateCompany({ ...(await live(company.id)), name: 'Renamed' })
        expect(updated.reviewsCheckedAt?.toISOString()).toBe(checkedAt)
    })

    it('clears the date with the rating', async () => {
        const company = await makeCompany({
            reviewsRating: 38,
            reviewsCheckedAt: isoDaysFromNow(-30),
        })
        const updated = await UpdateCompany({ ...(await live(company.id)), reviewsRating: null })
        expect(updated.reviewsCheckedAt).toBeNull()
    })

    it('ignores a checked date in the payload', async () => {
        const company = await makeCompany()
        const payload: Company = { ...(await live(company.id)), reviewsCheckedAt: new Date() }
        await UpdateCompany(payload)
        expect((await rawRow(schema.companyTable, company.id))?.reviewsCheckedAt).toBeNull()
    })

    it('rejects a rating out of range on create and update', async () => {
        await expect(CreateCompany({ ...input, reviewsRating: 51 })).rejects.toThrow(AppError)
        const company = await makeCompany()
        await expect(
            UpdateCompany({ ...(await live(company.id)), reviewsRating: 9 }),
        ).rejects.toThrow(AppError)
    })
})

describe('PreviewCompanyLogo', () => {
    it('returns the site icon as a data url and writes no file', async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        const src = await PreviewCompanyLogo('https://preview-one.example')
        expect(src).toBe(`data:image/png;base64,${Buffer.from(PNG_BYTES).toString('base64')}`)
        expect(await filesOnDisk()).toEqual([])
    })

    it('returns null for a site with no icon', async () => {
        fetchIcon.mockResolvedValue(null)
        expect(await PreviewCompanyLogo('https://preview-two.example')).toBeNull()
    })

    it("doesn't look up a platform page, whose icon is the platform's", async () => {
        expect(await PreviewCompanyLogo('https://www.linkedin.com/company/acme')).toBeNull()
        expect(fetchIcon).not.toHaveBeenCalled()
    })

    it('hands its icon to the lookup on the company made with that site, once', async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        await PreviewCompanyLogo('https://preview-three.example')
        fetchIcon.mockClear()
        const company = await makeCompany({ url: 'https://preview-three.example/' })

        const resolved = await ResolveCompanyLogo(company.id)
        expect(fetchIcon).not.toHaveBeenCalled()
        expect(resolved).toMatchObject({ logoSource: 'site', logoLookupFailed: false })
        expect(await filesOnDisk()).toEqual([resolved.logoFileName])

        await ResolveCompanyLogo(company.id)
        expect(fetchIcon).toHaveBeenCalledTimes(1)
    })
})

describe('ResolveCompanyLogo', () => {
    it('caches a found icon and records it as scraped', async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        const company = await makeCompany()

        const resolved = await ResolveCompanyLogo(company.id)

        expect(fetchIcon).toHaveBeenCalledWith(company.url)
        expect(resolved).toMatchObject({ logoSource: 'site', logoLookupFailed: false })
        expect(resolved.logoFetchedAt).toBeInstanceOf(Date)
        expect(existsSync(path.join(getImageDir(), resolved.logoFileName!))).toBe(true)
    })

    it('records a miss and keeps the logo it already had', async () => {
        fetchIcon.mockResolvedValue(null)
        const company = await makeCompany({ logoFileName: 'old.png', logoSource: 'site' })

        const resolved = await ResolveCompanyLogo(company.id)

        expect(resolved).toMatchObject({
            logoLookupFailed: true,
            logoLookupBlocked: false,
            logoFileName: 'old.png',
        })
        expect(resolved.logoFetchedAt).toBeInstanceOf(Date)
    })

    it('records that the site refused the lookup', async () => {
        fetchIcon.mockResolvedValue(null)
        siteBlocked = true
        const company = await makeCompany()
        const resolved = await ResolveCompanyLogo(company.id)
        expect(resolved).toMatchObject({ logoLookupFailed: true, logoLookupBlocked: true })
    })

    it('clears a blocked mark when a later lookup misses for another reason', async () => {
        const company = await makeCompany({ logoLookupFailed: true, logoLookupBlocked: true })
        fetchIcon.mockResolvedValue(null)
        expect((await ResolveCompanyLogo(company.id)).logoLookupBlocked).toBe(false)
    })

    it('records bytes that are not an image as a miss', async () => {
        fetchIcon.mockResolvedValue(new TextEncoder().encode('<html>'))
        const company = await makeCompany()
        expect((await ResolveCompanyLogo(company.id)).logoLookupFailed).toBe(true)
    })

    it("records a miss without fetching for a page on a platform, not the company's site", async () => {
        const company = await makeCompany({ url: 'https://www.linkedin.com/company/acme' })
        const resolved = await ResolveCompanyLogo(company.id)
        expect(fetchIcon).not.toHaveBeenCalled()
        expect(resolved).toMatchObject({ logoLookupFailed: true, logoFileName: null })
    })

    it("looks up the platform's own site for the platform itself", async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        const company = await makeCompany({ name: 'GitLab', url: 'https://about.gitlab.com' })
        const resolved = await ResolveCompanyLogo(company.id)
        expect(fetchIcon).toHaveBeenCalled()
        expect(resolved).toMatchObject({ logoSource: 'site', logoLookupFailed: false })
    })

    it('never replaces a logo the user picked', async () => {
        const company = await makeCompany({ logoFileName: 'mine.png', logoSource: 'user' })
        const resolved = await ResolveCompanyLogo(company.id)
        expect(fetchIcon).not.toHaveBeenCalled()
        expect(resolved.logoFileName).toBe('mine.png')
    })

    it('throws an AppError for a deleted company', async () => {
        const company = await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
        await expect(ResolveCompanyLogo(company.id)).rejects.toThrow(AppError)
    })

    it('removes the file it replaced, after the row points at the new one', async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        const company = await makeCompany()
        const first = await ResolveCompanyLogo(company.id)
        const second = await ResolveCompanyLogo(company.id)

        expect(second.logoFileName).not.toBe(first.logoFileName)
        expect(await filesOnDisk()).toEqual([second.logoFileName])
    })

    describe('when something changes during the fetch', () => {
        it('keeps a removal made meanwhile', async () => {
            fetchIcon.mockResolvedValueOnce(PNG_BYTES)
            const company = await makeCompany()
            await ResolveCompanyLogo(company.id)
            fetchIcon.mockImplementation(async () => {
                await ClearCompanyLogo(company.id)
                return PNG_BYTES
            })

            const resolved = await ResolveCompanyLogo(company.id)

            expect(resolved).toMatchObject({ logoSource: 'user', logoFileName: null })
            expect(await filesOnDisk()).toEqual([])
        })

        it('keeps a logo the user picked meanwhile', async () => {
            const company = await makeCompany()
            const source = await pickable('picked.png')
            let picked: Company | null = null
            fetchIcon.mockImplementation(async () => {
                const draft = await DraftCompanyLogoFromFile(company.id, source)
                picked = await SaveCompanyLogo(company.id, draft.token)
                return PNG_BYTES
            })

            const resolved = await ResolveCompanyLogo(company.id)

            expect(resolved).toMatchObject({
                logoSource: 'user',
                logoFileName: picked!.logoFileName,
            })
            expect(await filesOnDisk()).toEqual([picked!.logoFileName])
        })

        it("drops the old site's icon when the url changed, leaving the company stale", async () => {
            const company = await makeCompany({ url: 'https://old.example' })
            fetchIcon.mockImplementation(async () => {
                await UpdateCompany({ ...(await live(company.id)), url: 'https://new.example' })
                return PNG_BYTES
            })

            const resolved = await ResolveCompanyLogo(company.id)

            expect(resolved).toMatchObject({ url: 'https://new.example', logoFileName: null })
            expect(resolved.logoFetchedAt).toBeNull()
            expect(await filesOnDisk()).toEqual([])
        })

        it('does not record a miss for the old url either', async () => {
            const company = await makeCompany({ url: 'https://old.example' })
            fetchIcon.mockImplementation(async () => {
                await UpdateCompany({ ...(await live(company.id)), url: 'https://new.example' })
                return null
            })

            const resolved = await ResolveCompanyLogo(company.id)

            expect(resolved).toMatchObject({ logoLookupFailed: false, logoFetchedAt: null })
        })

        it('keeps the old file for undo when the company was deleted', async () => {
            fetchIcon.mockResolvedValue(PNG_BYTES)
            const company = await makeCompany()
            const { logoFileName } = await ResolveCompanyLogo(company.id)
            fetchIcon.mockImplementation(async () => {
                await DeleteCompany(company.id)
                return PNG_BYTES
            })

            await expect(ResolveCompanyLogo(company.id)).rejects.toThrow(AppError)

            expect(await filesOnDisk()).toEqual([logoFileName])
            await RestoreCompany(company.id)
            expect((await live(company.id)).logoFileName).toBe(logoFileName)
        })

        it("lets the first of two overlapping lookups win and removes the loser's file", async () => {
            const company = await makeCompany()
            let release!: () => void
            const held = new Promise<void>((resolve) => (release = resolve))
            fetchIcon.mockImplementationOnce(async () => {
                await held
                return PNG_BYTES
            })
            fetchIcon.mockResolvedValueOnce(PNG_BYTES)

            const slow = ResolveCompanyLogo(company.id)
            const fast = await ResolveCompanyLogo(company.id)
            release()
            const late = await slow

            expect(late.logoFileName).toBe(fast.logoFileName)
            expect(await filesOnDisk()).toEqual([fast.logoFileName])
        })
    })
})

describe('ResolveCompanyProfile', () => {
    it('stores what the lookup found, with the time', async () => {
        const profile = buildCompanyProfile({ links: { x: 'https://x.com/acme' } })
        lookup.mockResolvedValue(profile)
        const company = await makeCompany({ name: 'Acme', url: 'acme.example' })

        const resolved = await ResolveCompanyProfile(company.id)

        expect(lookup).toHaveBeenCalledWith('acme.example', 'Acme')
        expect(resolved.profile).toEqual(profile)
        expect(resolved.profileFetchedAt).toBeInstanceOf(Date)
    })

    it('throws an AppError for a company with no url or an unusable one', async () => {
        const noUrl = await makeCompany({ url: null })
        await expect(ResolveCompanyProfile(noUrl.id)).rejects.toThrow(AppError)
        expect(lookup).not.toHaveBeenCalled()

        lookup.mockResolvedValue(null)
        const bad = await makeCompany({ url: 'file:///etc' })
        await expect(ResolveCompanyProfile(bad.id)).rejects.toThrow(/not a website/)
    })

    it("drops a lookup that finishes after the url changed, since it's the old site's", async () => {
        const company = await makeCompany({ url: 'https://old.example' })
        lookup.mockImplementation(async () => {
            await UpdateCompany({ ...(await live(company.id)), url: 'https://new.example' })
            return buildCompanyProfile({ url: 'https://old.example/' })
        })

        const resolved = await ResolveCompanyProfile(company.id)

        expect(resolved.url).toBe('https://new.example')
        expect(resolved.profile).toBeNull()
        expect((await rawRow(schema.companyTable, company.id))?.profile).toBeNull()
    })
})

describe('the Logo modal drafts', () => {
    it('holds a chosen file without writing anything', async () => {
        const company = await makeCompany()

        const draft = await DraftCompanyLogoFromFile(company.id, await pickable('picked.png'))

        expect(draft.source).toBe('user')
        expect(draft.src).toMatch(/^data:image\/png;base64,/)
        expect(await filesOnDisk()).toEqual([])
        expect((await live(company.id)).logoFileName).toBeNull()
    })

    it('saves a held file as user-picked, replacing a scraped logo and its file', async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        const company = await makeCompany()
        await ResolveCompanyLogo(company.id)

        const draft = await DraftCompanyLogoFromBytes(company.id, PNG_BYTES)
        const updated = await SaveCompanyLogo(company.id, draft.token)

        expect(updated.logoSource).toBe('user')
        expect(await filesOnDisk()).toEqual([updated.logoFileName])
    })

    it('refuses a file that is not an image, with a readable message', async () => {
        const source = path.join(testDir(), 'notes.txt')
        await writeFile(source, 'hello')
        const company = await makeCompany()
        await expect(DraftCompanyLogoFromFile(company.id, source)).rejects.toThrow(
            /not an image the app can use as a logo/,
        )
    })

    it("finds the site's logo over one the user chose, saved as the site's", async () => {
        const company = await makeCompany()
        const chosen = await DraftCompanyLogoFromBytes(company.id, PNG_BYTES)
        await SaveCompanyLogo(company.id, chosen.token)
        fetchIcon.mockResolvedValue(PNG_BYTES)

        const found = await DraftCompanyLogoFromSite(company.id)
        expect(found.draft?.source).toBe('site')
        const saved = await SaveCompanyLogo(company.id, found.draft!.token)

        expect(saved).toMatchObject({ logoSource: 'site', logoLookupFailed: false })
    })

    it('records nothing when the site has no logo, and says whether it was blocked', async () => {
        const company = await makeCompany()
        siteBlocked = true

        expect(await DraftCompanyLogoFromSite(company.id)).toEqual({ draft: null, blocked: true })
        expect(await live(company.id)).toMatchObject({
            logoLookupFailed: false,
            logoFetchedAt: null,
        })
    })

    it('saves a draft once, and only for its own company', async () => {
        const company = await makeCompany()
        const other = await makeCompany({ name: 'Other' })
        const draft = await DraftCompanyLogoFromBytes(company.id, PNG_BYTES)

        await expect(SaveCompanyLogo(other.id, draft.token)).rejects.toThrow(AppError)
        await SaveCompanyLogo(company.id, draft.token)
        await expect(SaveCompanyLogo(company.id, draft.token)).rejects.toThrow(AppError)
    })

    it('keeps a draft whose save failed, so Done can be pressed again', async () => {
        const company = await makeCompany()
        const draft = await DraftCompanyLogoFromBytes(company.id, PNG_BYTES)
        // A file where the image folder goes makes the write fail.
        await writeFile(getImageDir(), 'in the way')

        await expect(SaveCompanyLogo(company.id, draft.token)).rejects.toThrow()
        await rm(getImageDir())
        const saved = await SaveCompanyLogo(company.id, draft.token)

        expect(saved.logoSource).toBe('user')
        expect(await filesOnDisk()).toEqual([saved.logoFileName])
    })
})

describe('ClearCompanyLogo', () => {
    it("deletes the cached file and records the removal as the user's", async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        const company = await makeCompany()
        const { logoFileName } = await ResolveCompanyLogo(company.id)

        const cleared = await ClearCompanyLogo(company.id)

        expect(cleared).toMatchObject({
            logoFileName: null,
            logoSource: 'user',
            logoFetchedAt: null,
            logoLookupFailed: false,
        })
        expect(existsSync(path.join(getImageDir(), logoFileName!))).toBe(false)
    })

    it('still lets an explicit lookup find a logo again', async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        const company = await makeCompany()
        await ResolveCompanyLogo(company.id)
        await ClearCompanyLogo(company.id)

        const found = await ResolveCompanyLogo(company.id)

        expect(found).toMatchObject({ logoSource: 'site', logoLookupFailed: false })
        expect(found.logoFileName).not.toBeNull()
    })

    it('throws for a deleted company and keeps its file for undo', async () => {
        fetchIcon.mockResolvedValue(PNG_BYTES)
        const company = await makeCompany()
        const { logoFileName } = await ResolveCompanyLogo(company.id)
        await DeleteCompany(company.id)

        await expect(ClearCompanyLogo(company.id)).rejects.toThrow(AppError)
        expect(await filesOnDisk()).toEqual([logoFileName])
    })
})

describe('SaveCompanyResearch', () => {
    const source = { title: 'Acme newsroom', url: 'https://acme.example/news' }

    it("appends the notes after the user's own, a blank line between", async () => {
        const company = await makeCompany({ description: 'Met Dana at a meetup.' })
        const saved = await SaveCompanyResearch(company.id, {
            fields: [],
            facts: [],
            notes: '- Raised a Series B in 2026',
        })
        expect(saved.description).toBe('Met Dana at a meetup.\n\n- Raised a Series B in 2026')
    })

    it('writes the notes alone when the company has none', async () => {
        const company = await makeCompany({ description: '  ' })
        const saved = await SaveCompanyResearch(company.id, {
            fields: [],
            facts: [],
            notes: '- Founded in 2019',
        })
        expect(saved.description).toBe('- Founded in 2019')
    })

    it('changes only the fields it was given', async () => {
        const company = await makeCompany({
            url: 'acme.example',
            phone: '(303) 555-0100',
            reviewsUrl: 'glassdoor.com/old',
            reviewsRating: 38,
            reviewsCheckedAt: isoDaysFromNow(-30),
        })
        const saved = await SaveCompanyResearch(company.id, {
            fields: [
                {
                    field: 'reviewsRating',
                    value: 41,
                    current: 38,
                    reason: 'Glassdoor shows 4.1',
                    source,
                },
            ],
            facts: [],
            notes: null,
        })
        expect(saved).toMatchObject({
            url: 'acme.example',
            phone: '(303) 555-0100',
            reviewsUrl: 'glassdoor.com/old',
            reviewsRating: 41,
        })
        expect(saved.reviewsCheckedAt!.getTime()).toBeGreaterThan(Date.now() - 60_000)
    })

    it('marks the logo and profile stale when it changes the url', async () => {
        const company = await makeCompany({
            url: 'acme.example',
            logoSource: 'site',
            logoFetchedAt: isoDaysFromNow(-1),
            profileFetchedAt: isoDaysFromNow(-1),
        })
        const saved = await SaveCompanyResearch(company.id, {
            fields: [
                { field: 'url', value: 'https://acme.com/', current: null, reason: '', source },
            ],
            facts: [],
            notes: null,
        })
        expect(saved).toMatchObject({
            url: 'https://acme.com/',
            logoFetchedAt: null,
            profileFetchedAt: null,
        })
    })

    it('rejects a field value that is not a web address or rating', async () => {
        const company = await makeCompany()
        const save = (field: 'url' | 'reviewsRating', value: unknown) =>
            SaveCompanyResearch(company.id, {
                fields: [{ field, value, current: null, reason: '', source } as never],
                facts: [],
                notes: null,
            })
        await expect(save('url', 'javascript:alert(1)')).rejects.toThrow(AppError)
        await expect(save('reviewsRating', 7)).rejects.toThrow(AppError)
    })

    it('stores kept facts with the date, replacing earlier research by label', async () => {
        const company = await makeCompany({
            research: JSON.stringify({
                version: 1,
                facts: [
                    { label: 'CEO', value: 'Old CEO', source },
                    { label: 'Founded', value: '2019', source },
                ],
            }),
        })
        const saved = await SaveCompanyResearch(company.id, {
            fields: [],
            facts: [
                { label: 'CEO', value: 'New CEO', source },
                { label: 'Funding', value: 'Series B, $40M total, 2026', source },
            ],
            notes: null,
        })
        expect(saved.research?.facts).toEqual([
            { label: 'CEO', value: 'New CEO', source },
            { label: 'Founded', value: '2019', source },
            { label: 'Funding', value: 'Series B, $40M total, 2026', source },
        ])
        expect(saved.researchedAt!.getTime()).toBeGreaterThan(Date.now() - 60_000)
    })

    it('drops facts with an unknown label or no web source', async () => {
        const company = await makeCompany()
        const saved = await SaveCompanyResearch(company.id, {
            facts: [
                { label: 'Mascot' as never, value: 'Road runner', source },
                { label: 'CEO', value: 'Dana', source: { title: 'x', url: 'file:///etc' } },
            ],
            fields: [],
            notes: null,
        })
        expect(saved.research?.facts).toEqual([])
    })

    it('throws an AppError for a deleted company', async () => {
        const company = await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
        await expect(
            SaveCompanyResearch(company.id, { fields: [], facts: [], notes: 'x' }),
        ).rejects.toThrow(AppError)
    })
})

describe('usage events', () => {
    const input = {
        name: 'Initech',
        url: null,
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
    }

    describe('company added', () => {
        it('says whether the company was given a website', async () => {
            const usage = recordUsage()
            await CreateCompany({ ...input, url: 'initech.example' })
            await CreateCompany({ ...input, url: '  ' })
            expect(usage.named('company added')).toEqual([
                { has_website: 'yes', origin: 'app' },
                { has_website: 'no', origin: 'app' },
            ])
        })

        it('is not sent for a company a resume import made', async () => {
            const usage = recordUsage()
            await CreateCompany(input, true)
            expect(usage.named('company added')).toEqual([])
        })

        it('is not sent for a company made inside another save', async () => {
            const usage = recordUsage()
            await CreateWorkExperience({
                companyId: null,
                newCompany: input,
                title: 'Engineer',
                description: null,
                startMonth: null,
                endMonth: null,
                tags: [],
            })
            expect(usage.named('company added')).toEqual([])
        })
    })

    describe('company deleted', () => {
        it('says none when no listing names the company', async () => {
            const company = await makeCompany()
            const usage = recordUsage()
            await DeleteCompany(company.id)
            expect(usage.named('company deleted')).toEqual([
                { applications: 'none', origin: 'app' },
            ])
        })

        it('says left when its listings stay without it', async () => {
            const company = await makeCompany()
            await makeJobListing({ hirerId: company.id })
            const usage = recordUsage()
            await DeleteCompany(company.id)
            expect(usage.named('company deleted')).toEqual([
                { applications: 'left', origin: 'app' },
            ])
        })

        it('says moved when its listings go to another company', async () => {
            const [from, to] = [await makeCompany(), await makeCompany()]
            await makeJobListing({ companyId: from.id })
            const usage = recordUsage()
            await DeleteCompany(from.id, to.id)
            expect(usage.named('company deleted')).toEqual([
                { applications: 'moved', origin: 'app' },
            ])
        })

        it('sends nothing for an undo or redo, which still deletes (sc-752)', async () => {
            const company = await makeCompany()
            const usage = recordUsage()
            expect(await DeleteCompany(company.id, null, true)).not.toBeNull()
            expect(usage.named('company deleted')).toEqual([])
        })

        it('says none when moving a company with no listings, and nothing for one already gone', async () => {
            const [from, to] = [await makeCompany(), await makeCompany()]
            const gone = await makeCompany({ objectDeleted: isoDaysFromNow(-1) })
            const usage = recordUsage()
            await DeleteCompany(from.id, to.id)
            await DeleteCompany(gone.id)
            expect(usage.named('company deleted')).toEqual([
                { applications: 'none', origin: 'app' },
            ])
        })
    })

    describe('company logo set', () => {
        it('says lookup for a site logo, file for a chosen image, dropped for a dropped one, removed for a clear', async () => {
            const company = await makeCompany()
            fetchIcon.mockResolvedValue(PNG_BYTES)
            const usage = recordUsage()

            const found = await DraftCompanyLogoFromSite(company.id)
            await SaveCompanyLogo(company.id, found.draft!.token)
            const picked = await DraftCompanyLogoFromFile(company.id, await pickable('p.png'))
            await SaveCompanyLogo(company.id, picked.token)
            const dropped = await DraftCompanyLogoFromBytes(company.id, PNG_BYTES)
            await SaveCompanyLogo(company.id, dropped.token)
            await ClearCompanyLogo(company.id)

            expect(usage.named('company logo set')).toEqual([
                { source: 'lookup', origin: 'app' },
                { source: 'file', origin: 'app' },
                { source: 'dropped', origin: 'app' },
                { source: 'removed', origin: 'app' },
            ])
        })

        it('is not sent for the automatic lookup or a save that fails', async () => {
            const company = await makeCompany()
            fetchIcon.mockResolvedValue(PNG_BYTES)
            const usage = recordUsage()
            await ResolveCompanyLogo(company.id)
            await expect(SaveCompanyLogo(company.id, 'no-such-token')).rejects.toThrow(AppError)
            expect(usage.named('company logo set')).toEqual([])
        })
    })
})
