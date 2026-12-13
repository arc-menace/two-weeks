// Puts trackers in the application store the way a load would, with the searches
// and companies they name added to their own stores: the store joins those by id
// (sc-357), so a tracker whose search isn't held is left out.
import type { ApplicationTracker, Company, CompanyRef, JobSearch } from '../../../src/models'
import { useApplicationStore } from '../../../src/store/applications'
import { useCompanyStore } from '../../../src/store/companies'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { buildCompany, buildJobSearch } from './models'

/** A search a tracker names that the store doesn't hold gets a built stand-in; set real ones first. */
export function seedApplicationTrackers(trackers: ApplicationTracker[]) {
    const searches = useJobSearchStore()
    const companies = useCompanyStore()
    for (const t of trackers) {
        addSearch(buildJobSearch({ id: t.jobSearchId }))
        for (const c of [t.jobListing.company, t.jobListing.hirer]) addCompany(c)
    }
    useApplicationStore().setApplicationTrackers(trackers)

    function addSearch(search: JobSearch) {
        if (!searches.jobSearches.some((s) => s.id === search.id)) searches.jobSearches.push(search)
    }

    function addCompany(company: CompanyRef | null) {
        if (!company || companies.companies.some((c) => c.id === company.id)) return
        // Tests mostly hand a built Company as the ref; keep it so identity checks hold.
        companies.companies.push('url' in company ? (company as Company) : buildCompany(company))
    }
}
