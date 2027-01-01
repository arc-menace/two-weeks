// Companies and their logos: list refreshes, the in-place swap that also patches
// the copies hydrated into the journal and applications, and the startup logo sweep. The sweep
// runs against strangers' web servers in the background, so it must ask only for
// the companies that need it, ask once, and survive one failing.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Company } from '../../../src/models'
import { LOGO_REFRESH_DAYS } from '../../../src/shared/companyLogo'
import { useApplicationStore } from '../../../src/store/applications'
import { useCompanyStore } from '../../../src/store/companies'
import { useJournalStore } from '../../../src/store/journal'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationTracker,
    buildCompany,
    buildContact,
    buildJobListing,
    buildWorkExperience,
    buildWorkExperienceReference,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

let api: FakeApi
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 5, 15, 12))
    api = fakeApi()
})
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000)

/** A company whose logo was fetched recently; later overrides win. */
function withLogo(overrides: Partial<Company> = {}): Company {
    return buildCompany({
        logoFileName: 'logo.png',
        logoSource: 'site',
        logoFetchedAt: daysAgo(1),
        ...overrides,
    })
}

/** The same company after a successful lookup. */
function logoed(company: Company): Company {
    return withLogo({ ...company, logoFileName: 'logo.png', logoSource: 'site' })
}

function names(companies: Company[]) {
    return companies.map((c) => c.name)
}

describe('createCompany', () => {
    it('reads the new company alone and adds it after the ones held', async () => {
        const created = buildCompany({ name: 'Initech' })
        const existing = buildCompany({ name: 'Acme' })
        api.createCompany.mockResolvedValue(created.id)
        api.getCompany.mockResolvedValue(created)
        const companyStore = useCompanyStore()
        companyStore.companies = [existing]
        const held = companyStore.companies[0]

        const id = await companyStore.createCompany({
            name: 'Initech',
            url: null,
            description: null,
            phone: null,
            reviewsUrl: null,
            reviewsRating: null,
        })

        expect(id).toBe(created.id)
        expect(names(companyStore.companies)).toEqual(['Acme', 'Initech'])
        expect(api.getCompany).toHaveBeenCalledExactlyOnceWith(created.id)
        expect(api.getAllCompanies).not.toHaveBeenCalled()
        expect(companyStore.companies[0]).toBe(held)
    })

    // The join caches each tracker on its company's identity, so a whole-list reload rebuilt them all.
    it('leaves the trackers at other companies as they were', async () => {
        const created = buildCompany({ name: 'Initech' })
        seedApplicationTrackers([
            buildApplicationTracker({ jobListing: buildJobListing({ company: buildCompany() }) }),
            buildApplicationTracker({ jobListing: buildJobListing({ hirer: buildCompany() }) }),
        ])
        const shown = [...useApplicationStore().applicationTrackers]
        api.createCompany.mockResolvedValue(created.id)
        api.getCompany.mockResolvedValue(created)

        await useCompanyStore().createCompany({
            name: 'Initech',
            url: null,
            description: null,
            phone: null,
            reviewsUrl: null,
            reviewsRating: null,
        })

        const now = useApplicationStore().applicationTrackers
        expect(now).toHaveLength(2)
        now.forEach((tracker, i) => expect(tracker).toBe(shown[i]))
    })

    it('passes the input through to the api', async () => {
        api.createCompany.mockResolvedValue('id')
        const input = {
            name: 'Initech',
            url: 'https://initech.example',
            description: 'TPS',
            phone: null,
            reviewsUrl: null,
            reviewsRating: null,
        }

        await useCompanyStore().createCompany(input)

        expect(api.createCompany).toHaveBeenCalledExactlyOnceWith(input, undefined)
    })

    it('keeps the list and skips the refetch when the create fails', async () => {
        const existing = buildCompany()
        api.createCompany.mockRejectedValue(new Error('name taken'))
        const companyStore = useCompanyStore()
        companyStore.companies = [existing]

        await expect(
            companyStore.createCompany({
                name: 'Acme',
                url: null,
                description: null,
                phone: null,
                reviewsUrl: null,
                reviewsRating: null,
            }),
        ).rejects.toThrow('name taken')

        expect(companyStore.companies).toEqual([existing])
        expect(api.getCompany).not.toHaveBeenCalled()
    })

    it('keeps the list when the refetch fails', async () => {
        const existing = buildCompany()
        api.createCompany.mockResolvedValue('id')
        api.getCompany.mockRejectedValue(new Error('db down'))
        const companyStore = useCompanyStore()
        companyStore.companies = [existing]

        await expect(
            companyStore.createCompany({
                name: 'New',
                url: null,
                description: null,
                phone: null,
                reviewsUrl: null,
                reviewsRating: null,
            }),
        ).rejects.toThrow('db down')

        expect(companyStore.companies).toEqual([existing])
    })
})

describe('updateCompany', () => {
    it('swaps the company in place and keeps the list order', async () => {
        const [a, b, c] = ['A', 'B', 'C'].map((name) => buildCompany({ name }))
        const renamed = { ...b, name: 'B2' }
        api.updateCompany.mockResolvedValue(renamed)
        const companyStore = useCompanyStore()
        companyStore.companies = [a, b, c]

        await companyStore.updateCompany(renamed)

        expect(names(companyStore.companies)).toEqual(['A', 'B2', 'C'])
        expect(api.updateCompany).toHaveBeenCalledExactlyOnceWith(renamed)
    })

    it('does not add a company it does not already hold', async () => {
        const known = buildCompany({ name: 'Known' })
        const stranger = buildCompany({ name: 'Stranger' })
        api.updateCompany.mockResolvedValue(stranger)
        const companyStore = useCompanyStore()
        companyStore.companies = [known]

        await companyStore.updateCompany(stranger)

        expect(names(companyStore.companies)).toEqual(['Known'])
    })

    it('leaves the list untouched when the update fails', async () => {
        const company = buildCompany({ name: 'Before' })
        api.updateCompany.mockRejectedValue(new Error('db down'))
        const companyStore = useCompanyStore()
        companyStore.companies = [company]

        await expect(companyStore.updateCompany({ ...company, name: 'After' })).rejects.toThrow(
            'db down',
        )

        expect(names(companyStore.companies)).toEqual(['Before'])
    })

    it('skips rows with no company', () => {
        const company = buildCompany({ name: 'Old' })
        const applicationStore = useApplicationStore()
        const journalStore = useJournalStore()
        seedApplicationTrackers([buildApplicationTracker()])
        journalStore.workExperiences = [
            buildWorkExperience({
                references: [buildWorkExperienceReference({ contact: buildContact() })],
            }),
        ]
        journalStore.contacts = [buildContact()]

        useCompanyStore().replaceCompany({ ...company, name: 'New' })

        expect(applicationStore.applicationTrackers.map((t) => t.jobListing)[0].company).toBeNull()
        expect(applicationStore.applicationTrackers[0].jobListing.company).toBeNull()
        expect(journalStore.workExperiences[0].company).toBeNull()
        expect(journalStore.workExperiences[0].references[0].contact.company).toBeNull()
        expect(journalStore.contacts[0].company).toBeNull()
    })
})

describe('company logo actions', () => {
    it('resolveCompanyLogo swaps in the returned row', async () => {
        const company = buildCompany()
        const resolved = logoed(company)
        api.resolveCompanyLogo.mockResolvedValue(resolved)
        const companyStore = useCompanyStore()
        companyStore.companies = [company]

        await companyStore.resolveCompanyLogo(company.id)

        expect(api.resolveCompanyLogo).toHaveBeenCalledExactlyOnceWith(company.id)
        expect(companyStore.companies[0].logoFileName).toBe('logo.png')
    })

    it('resolveCompanyLogo joins a lookup already running for that company', async () => {
        const [acme, globex] = [buildCompany(), buildCompany()]
        api.resolveCompanyLogo.mockImplementation((id: string) =>
            Promise.resolve(logoed(id === acme.id ? acme : globex)),
        )
        const companyStore = useCompanyStore()
        companyStore.companies = [acme, globex]

        await Promise.all([
            companyStore.resolveCompanyLogo(acme.id),
            companyStore.resolveCompanyLogo(acme.id),
            companyStore.resolveCompanyLogo(globex.id),
        ])
        await companyStore.resolveCompanyLogo(acme.id)

        expect(api.resolveCompanyLogo.mock.calls).toEqual([[acme.id], [globex.id], [acme.id]])
    })

    it('resolveCompanyLogo leaves the row alone and rejects when the lookup fails', async () => {
        const company = buildCompany()
        api.resolveCompanyLogo.mockRejectedValue(new Error('offline'))
        const companyStore = useCompanyStore()
        companyStore.companies = [company]

        await expect(companyStore.resolveCompanyLogo(company.id)).rejects.toThrow('offline')

        expect(companyStore.companies[0].logoFileName).toBeNull()
    })

    it('pickCompanyLogo returns the draft and leaves the row until saveCompanyLogo', async () => {
        const company = buildCompany()
        const draft = { token: 't', src: 'data:image/png;base64,AA', source: 'user' as const }
        const saved = { ...logoed(company), logoSource: 'user' as const }
        api.pickCompanyLogo.mockResolvedValue(draft)
        api.saveCompanyLogo.mockResolvedValue(saved)
        const companyStore = useCompanyStore()
        companyStore.companies = [company]

        await expect(companyStore.pickCompanyLogo(company.id)).resolves.toEqual(draft)
        expect(companyStore.companies).toEqual([company])

        await companyStore.saveCompanyLogo(company.id, draft.token)
        expect(api.saveCompanyLogo).toHaveBeenCalledWith(company.id, 't')
        expect(companyStore.companies[0].logoSource).toBe('user')
    })

    it('clearCompanyLogo swaps in the cleared row', async () => {
        const company = withLogo()
        const cleared = { ...company, logoFileName: null, logoSource: null, logoFetchedAt: null }
        api.clearCompanyLogo.mockResolvedValue(cleared)
        const companyStore = useCompanyStore()
        companyStore.companies = [company]

        await companyStore.clearCompanyLogo(company.id)

        expect(api.clearCompanyLogo).toHaveBeenCalledExactlyOnceWith(company.id)
        expect(companyStore.companies[0].logoFileName).toBeNull()
    })
})

describe('resolveStaleCompanyLogos', () => {
    function resolveToItself() {
        api.resolveCompanyLogo.mockImplementation((id) => {
            const company = useCompanyStore().companies.find((c) => c.id === id)
            return Promise.resolve(logoed(company!))
        })
    }

    it('asks only for companies with no logo yet or a logo past the refresh window', async () => {
        const never = buildCompany({ name: 'never' })
        const stale = withLogo({ name: 'stale', logoFetchedAt: daysAgo(LOGO_REFRESH_DAYS + 1) })
        const fresh = withLogo({ name: 'fresh' })
        const picked = buildCompany({ name: 'picked', logoSource: 'user' })
        const failed = buildCompany({ name: 'failed', logoLookupFailed: true })
        const noUrl = buildCompany({ name: 'noUrl', url: null })
        resolveToItself()
        const companyStore = useCompanyStore()
        companyStore.companies = [never, fresh, stale, picked, failed, noUrl]

        await companyStore.resolveStaleCompanyLogos()

        expect(api.resolveCompanyLogo.mock.calls.map(([id]) => id)).toEqual([never.id, stale.id])
    })

    it('makes no calls when nothing needs a lookup', async () => {
        const companyStore = useCompanyStore()
        companyStore.companies = [withLogo(), buildCompany({ url: null })]

        await companyStore.resolveStaleCompanyLogos()

        expect(api.resolveCompanyLogo).not.toHaveBeenCalled()
    })

    it('puts each result into the list at the same position', async () => {
        const a = buildCompany({ name: 'A' })
        const b = withLogo({ name: 'B' })
        const c = buildCompany({ name: 'C' })
        resolveToItself()
        const companyStore = useCompanyStore()
        companyStore.companies = [a, b, c]

        await companyStore.resolveStaleCompanyLogos()

        expect(names(companyStore.companies)).toEqual(['A', 'B', 'C'])
        expect(companyStore.companies.map((x) => x.logoFileName)).toEqual([
            'logo.png',
            'logo.png',
            'logo.png',
        ])
    })

    it('records a miss from the handler so the next sweep skips that company', async () => {
        const company = buildCompany()
        api.resolveCompanyLogo.mockResolvedValue({ ...company, logoLookupFailed: true })
        const companyStore = useCompanyStore()
        companyStore.companies = [company]

        await companyStore.resolveStaleCompanyLogos()
        await companyStore.resolveStaleCompanyLogos()

        expect(api.resolveCompanyLogo).toHaveBeenCalledOnce()
    })

    it('asks about each company once even when the answer still needs a lookup', async () => {
        const companies = [buildCompany({ name: 'A' }), buildCompany({ name: 'B' })]
        api.resolveCompanyLogo.mockImplementation((id) =>
            Promise.resolve(companies.find((c) => c.id === id)!),
        )
        const companyStore = useCompanyStore()
        companyStore.companies = companies

        await companyStore.resolveStaleCompanyLogos()

        expect(api.resolveCompanyLogo).toHaveBeenCalledTimes(2)
    })

    it('waits for one lookup to finish before starting the next', async () => {
        const [a, b] = [buildCompany({ name: 'A' }), buildCompany({ name: 'B' })]
        let finishA!: (company: Company) => void
        api.resolveCompanyLogo.mockImplementation((id) =>
            id === a.id
                ? new Promise<Company>((resolve) => {
                      finishA = resolve
                  })
                : Promise.resolve({ ...b, logoLookupFailed: true }),
        )
        const companyStore = useCompanyStore()
        companyStore.companies = [a, b]

        const sweep = companyStore.resolveStaleCompanyLogos()
        expect(api.resolveCompanyLogo).toHaveBeenCalledTimes(1)

        finishA({ ...a, logoLookupFailed: true })
        await sweep

        expect(api.resolveCompanyLogo).toHaveBeenCalledTimes(2)
    })

    it('carries on with the other companies when one lookup fails', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        const [a, b, c] = ['A', 'B', 'C'].map((name) => buildCompany({ name }))
        api.resolveCompanyLogo.mockImplementation((id) =>
            id === b.id
                ? Promise.reject(new Error('timeout'))
                : Promise.resolve(logoed(id === a.id ? a : c)),
        )
        const companyStore = useCompanyStore()
        companyStore.companies = [a, b, c]

        await expect(companyStore.resolveStaleCompanyLogos()).resolves.toBeUndefined()

        expect(companyStore.companies.map((x) => x.logoFileName)).toEqual([
            'logo.png',
            null,
            'logo.png',
        ])
        expect(error).toHaveBeenCalledOnce()
        expect(error).toHaveBeenCalledWith('[logo] lookup failed:', expect.any(Error))
    })

    it('ignores a result for a company that has left the list in the meantime', async () => {
        const [a, b] = [buildCompany({ name: 'A' }), buildCompany({ name: 'B' })]
        const companyStore = useCompanyStore()
        companyStore.companies = [a, b]
        api.resolveCompanyLogo.mockImplementation((id) => {
            if (id === a.id) companyStore.companies = [b]
            return Promise.resolve(logoed(id === a.id ? a : b))
        })

        await companyStore.resolveStaleCompanyLogos()

        expect(names(companyStore.companies)).toEqual(['B'])
        expect(companyStore.companies[0].logoFileName).toBe('logo.png')
    })
})

describe('companyLinkFor (an AI-filled job)', () => {
    const acme = buildCompany({ name: 'Acme' })
    const initech = buildCompany({ name: 'Initech' })
    const kept = (companyId: string | null) => ({ companyId, newCompany: null })

    function storeWith(companies: Company[]) {
        const companyStore = useCompanyStore()
        companyStore.companies = companies
        return companyStore
    }

    it('keeps the current company when the AI names none', () => {
        expect(storeWith([acme]).companyLinkFor(null, acme)).toEqual(kept(acme.id))
        expect(storeWith([acme]).companyLinkFor(null, null)).toEqual(kept(null))
    })

    it('keeps the current company when the AI names it, ignoring case and suffix', () => {
        expect(storeWith([acme]).companyLinkFor('acme, inc.', acme)).toEqual(kept(acme.id))
    })

    it('switches to an existing company the AI names instead', () => {
        expect(storeWith([acme, initech]).companyLinkFor('Initech LLC', acme)).toEqual(
            kept(initech.id),
        )
    })

    it('leaves a company nothing matches for the save to make, creating none itself', () => {
        const link = storeWith([acme]).companyLinkFor('Globex', acme)
        expect(link.companyId).toBeNull()
        expect(link.newCompany?.name).toBe('Globex')
        expect(api.createCompany).not.toHaveBeenCalled()
    })
})

describe('pickedCompanyLink (a form with a company picker)', () => {
    const acme = buildCompany({ name: 'Acme' })

    function storeWith(companies: Company[]) {
        const companyStore = useCompanyStore()
        companyStore.companies = companies
        return companyStore
    }

    it('keeps the pick over a typed name', () => {
        expect(storeWith([acme]).pickedCompanyLink(acme.id, 'Globex')).toEqual({
            companyId: acme.id,
            newCompany: null,
        })
    })

    it('matches a typed name with no pick, or leaves it for the save to make', () => {
        expect(storeWith([acme]).pickedCompanyLink(null, ' acme, inc. ')).toEqual({
            companyId: acme.id,
            newCompany: null,
        })
        expect(storeWith([acme]).pickedCompanyLink(null, 'Globex').newCompany?.name).toBe('Globex')
        expect(storeWith([acme]).pickedCompanyLink(null, '  ')).toEqual({
            companyId: null,
            newCompany: null,
        })
    })
})

describe("nameOf (a listing's company, as tab titles show it)", () => {
    const company = buildCompany({ name: 'Old name' })

    it("is the store's row, so a rename shows before the listing reloads", () => {
        const companyStore = useCompanyStore()
        companyStore.companies = [{ ...company, name: ' Acme ' }]
        expect(companyStore.nameOf(company)).toBe('Acme')
    })

    it("falls back to the listing's copy, and is undefined with no company", () => {
        const companyStore = useCompanyStore()
        expect(companyStore.nameOf(company)).toBe('Old name')
        expect(companyStore.nameOf(null)).toBeUndefined()
    })
})
