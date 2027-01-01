import { defineStore } from 'pinia'
import type {
    Company,
    CompanyDeletion,
    CompanyLocation,
    CompanyLocationUpdate,
    CompanyRef,
    CompanyUpdate,
    NewCompany,
    NewCompanyLocation,
} from '../models'
import { locationName } from '../drafts/companyLocationDraft'
import { compareText } from '../i18n'
import { defaultCompanyListView } from '../shared/companyList'
import { companyLogoNeedsLookup } from '../shared/companyLogo'
import { companyProfileNeedsLookup } from '../shared/companyProfile'
import { findCompanyByName, newCompanyNamed } from '../shared/companyName'
import type { DataChanges } from '../shared/dataChanges'
import { noUndo, recordUndo } from '../composables/undo'
import { MAX_SINGLE_READS, placeRow, reconcile } from './reconcile'
import { recordCreate, recordDelete } from './undoable'

const logoLookups = new Map<string, Promise<void>>()
const profileLookups = new Map<string, Promise<void>>()

/** Joins a lookup already running for this company, so the startup pass and an open
 *  details page don't both fetch it. */
function joined(running: Map<string, Promise<void>>, id: string, start: () => Promise<void>) {
    const existing = running.get(id)
    if (existing) return existing
    const lookup = start().finally(() => running.delete(id))
    running.set(id, lookup)
    return lookup
}

export const useCompanyStore = defineStore('companies', {
    state: () => ({
        companies: [] as Company[],
        /** Every live office, at every company. Listings name one by id. */
        locations: [] as CompanyLocation[],
        /** The companies page's filter and sort, held here so they outlast a visit. */
        listView: defaultCompanyListView(),
    }),
    getters: {
        companyById(state): Map<string, Company> {
            return new Map(state.companies.map((c) => [c.id, c]))
        },

        /** The whole row a listing's `CompanyRef` names, for its logo, profile or rating. */
        companyOf(): (ref: CompanyRef | null | undefined) => Company | null {
            return (ref) => (ref && this.companyById.get(ref.id)) || null
        },

        /** A company's name from the store's row, so a rename on the company page shows at once. */
        nameOf(): (ref: CompanyRef | null | undefined) => string | undefined {
            return (ref) => (this.companyOf(ref) ?? ref)?.name.trim()
        },

        locationsOf(state) {
            return (companyId: string | null) =>
                companyId
                    ? state.locations
                          .filter((l) => l.companyId === companyId)
                          .sort((a, b) => compareText()(locationName(a), locationName(b)))
                    : []
        },
    },
    actions: {
        async loadCompanies() {
            this.companies = reconcile(this.companies, await window.api.getAllCompanies())
        },

        /** Re-reads one company and swaps it in, so the rest keep their identity
         *  and the trackers joined to them aren't rebuilt. */
        async refreshCompany(id: string) {
            placeRow(this.companies, id, await window.api.getCompany(id))
        },

        async applyChanges(changes: DataChanges) {
            const ids = changes.company ?? []
            // A company delete's cascade announces its offices too, so this covers it.
            const reloadLocations = !!changes.companyLocation?.length
            const [companies] = await Promise.all([
                ids.length > MAX_SINGLE_READS
                    ? this.loadCompanies()
                    : Promise.all(ids.map((id) => window.api.getCompany(id))),
                reloadLocations ? this.loadLocations() : null,
            ])
            if (companies) ids.forEach((id, i) => placeRow(this.companies, id, companies[i]))
        },

        async loadLocations() {
            this.locations = reconcile(this.locations, await window.api.getAllCompanyLocations())
        },

        async createLocation(input: NewCompanyLocation, record = recordUndo) {
            const id = await window.api.createCompanyLocation(input)
            await this.loadLocations()
            recordCreate(
                record,
                (r) => this.deleteLocation(id, r),
                () => this.restoreLocation(id),
            )
            return id
        },

        async updateLocation(input: CompanyLocationUpdate) {
            const updated = await window.api.updateCompanyLocation(input)
            placeRow(this.locations, updated.id, updated)
            return updated
        },

        async deleteLocation(id: string, record = recordUndo) {
            const deleted = await window.api.deleteCompanyLocation(id)
            this.locations = this.locations.filter((l) => l.id !== id)
            recordDelete(
                record,
                deleted,
                () => this.restoreLocation(id),
                (r) => this.deleteLocation(id, r),
            )
            return deleted
        },

        async restoreLocation(id: string) {
            if (!(await window.api.restoreCompanyLocation(id))) return false
            await this.loadLocations()
            return true
        },

        /** Pass `noUndo` from inside a form, whose draft would be left pointing at a
         *  deleted company. */
        async createCompany(input: NewCompany, record = recordUndo, imported?: true) {
            const id = await window.api.createCompany(input, imported)
            await this.refreshCompany(id)
            recordCreate(
                record,
                () => this.replayCompanyDelete(id),
                () => this.restoreCompany(id),
            )
            return id
        },

        /** For a save that takes `newCompany`: the company `name` matches, else the one to
         *  make in that save's own write. */
        companyLinkFor(
            name: string | null,
            current: Company | null,
        ): { companyId: string | null; newCompany: NewCompany | null } {
            if (!name || (current && findCompanyByName([current], name)))
                return { companyId: current?.id ?? null, newCompany: null }
            const match = findCompanyByName(this.companies, name)
            if (match) return { companyId: match.id, newCompany: null }
            return { companyId: null, newCompany: newCompanyNamed(name) }
        },

        /** For a form with a company picker: its pick, else the company its typed name
         *  matches or the one to make in the save's own write. */
        pickedCompanyLink(companyId: string | null, typed: string) {
            if (companyId) return { companyId, newCompany: null }
            return this.companyLinkFor(typed.trim() || null, null)
        },

        /** With `moveTo`, its applications go to that company first. Recorded only
         *  when given a recorder: undo calls it too. */
        async deleteCompany(
            id: string,
            moveTo: string | null = null,
            record = noUndo,
            replay?: true,
        ) {
            // Listings, contacts and jobs that show it catch up from the push.
            const remove = async (again = replay) => {
                const deletion = await window.api.deleteCompany(id, moveTo, again)
                this.companies = this.companies.filter((c) => c.id !== id)
                return deletion
            }
            // Each redo moves its own set of listings, which the next undo moves back.
            let deletion = await remove()
            recordDelete(
                record,
                !!deletion,
                () => this.restoreCompany(id, deletion),
                async () => !!(deletion = await remove(true)),
            )
            return !!deletion
        },

        /** The undo of a create. */
        replayCompanyDelete(id: string) {
            return this.deleteCompany(id, null, noUndo, true)
        },

        async restoreCompany(id: string, deletion: CompanyDeletion | null = null) {
            if (!(await window.api.restoreCompany(id, deletion))) return false
            await this.refreshCompany(id)
            return true
        },

        async updateCompany(input: CompanyUpdate) {
            this.replaceCompany(await window.api.updateCompany(input))
        },

        /** Swaps one company in place. The logo channels return the whole
         *  updated row, so nothing here needs a refetch of the list. */
        replaceCompany(company: Company) {
            const index = this.companies.findIndex((c) => c.id === company.id)
            if (index !== -1) this.companies[index] = company
        },

        resolveCompanyLogo(id: string): Promise<void> {
            return joined(logoLookups, id, async () =>
                this.replaceCompany(await window.api.resolveCompanyLogo(id)),
            )
        },

        // The Logo modal's drafts change nothing here until saveCompanyLogo.
        draftCompanyLogoFromSite(id: string) {
            return window.api.draftCompanyLogoFromSite(id)
        },

        pickCompanyLogo(id: string) {
            return window.api.pickCompanyLogo(id)
        },

        dropCompanyLogo(id: string, bytes: Uint8Array) {
            return window.api.dropCompanyLogo(id, bytes)
        },

        async saveCompanyLogo(id: string, token: string) {
            this.replaceCompany(await window.api.saveCompanyLogo(id, token))
        },

        async clearCompanyLogo(id: string) {
            this.replaceCompany(await window.api.clearCompanyLogo(id))
        },

        /**
         * Fills in logos for companies that have never been looked up, or whose
         * cached one has gone stale. One at a time on purpose: this is a
         * background nicety running against a handful of strangers' web servers,
         * and there is nothing waiting on it finishing sooner.
         *
         * A lookup that comes back empty is recorded by the handler, so a
         * company with no findable logo is tried once, not once per launch.
         */
        async resolveStaleCompanyLogos() {
            for (const company of this.companies.filter((c) => companyLogoNeedsLookup(c))) {
                try {
                    await this.resolveCompanyLogo(company.id)
                } catch (err) {
                    console.error('[logo] lookup failed:', err)
                }
            }
        },

        resolveCompanyProfile(id: string): Promise<void> {
            return joined(profileLookups, id, async () =>
                this.replaceCompany(await window.api.resolveCompanyProfile(id)),
            )
        },

        /** Same pacing and reasons as resolveStaleCompanyLogos. */
        async resolveStaleCompanyProfiles() {
            for (const company of this.companies.filter((c) => companyProfileNeedsLookup(c))) {
                try {
                    await this.resolveCompanyProfile(company.id)
                } catch (err) {
                    console.error('[profile] lookup failed:', err)
                }
            }
        },
    },
})
