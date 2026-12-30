// Swaps the tour's example search into the stores and back (sc-124), and its example documents
// folder into main; why only the stores: docs/renderer.md.
import { ref } from 'vue'
import type { ApplicationsView } from '../applicationsView'
import { DOCUMENT_TABS_KEY } from '../documentTabsHint'
import { readStored, writeStored } from '../persisted'
import { useAppStore } from '../../store/app'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useDocumentStore } from '../../store/documents'
import { useJobSearchStore } from '../../store/jobSearches'
import { useJournalStore } from '../../store/journal'
import { useTabStore } from '../../store/tabs'
import { buildDemoData } from './demoData'

/** What the example replaces, kept only for a reload that fails. */
interface RealRows {
    jobSearches: ReturnType<typeof useJobSearchStore>['jobSearches']
    companies: ReturnType<typeof useCompanyStore>['companies']
    locations: ReturnType<typeof useCompanyStore>['locations']
    trackers: ReturnType<typeof useApplicationStore>['applicationTrackers']
    journal: Pick<
        ReturnType<typeof useJournalStore>,
        | 'workExperiences'
        | 'standaloneEntries'
        | 'contacts'
        | 'skills'
        | 'education'
        | 'certifications'
        | 'awards'
    >
    tabs: Record<string, unknown>
    /** The Documents page's stored tabs, which opening the example's documents rewrites. */
    documentTabs: unknown
}

let real: RealRows | null = null

/**
 * The applications view the tour is on while the example is up, null otherwise: its stops need
 * the list, and one shows the board, whatever the user's own choice.
 */
export const demoView = ref<ApplicationsView | null>(null)

export async function showDemo(now: Date = new Date()) {
    if (real) return
    const jobSearches = useJobSearchStore()
    const companies = useCompanyStore()
    const applications = useApplicationStore()
    const journal = useJournalStore()
    const tabs = useTabStore()
    const rows: RealRows = {
        jobSearches: jobSearches.jobSearches,
        companies: companies.companies,
        locations: companies.locations,
        trackers: applications.applicationTrackers,
        journal: {
            workExperiences: journal.workExperiences,
            standaloneEntries: journal.standaloneEntries,
            contacts: journal.contacts,
            skills: journal.skills,
            education: journal.education,
            certifications: journal.certifications,
            awards: journal.awards,
        },
        tabs: tabs.snapshotStoredLayouts(),
        documentTabs: readStored(DOCUMENT_TABS_KEY, (stored) => stored),
    }
    real = rows
    demoView.value = 'list'
    await useAppStore().holdChanges()
    // Hidden while a running re-read landed: the reload already put the real rows back.
    if (real !== rows) return

    const demo = buildDemoData(now)
    // Alone in the store, the example is the active search without touching the saved pick.
    jobSearches.jobSearches = [demo.jobSearch]
    companies.companies = demo.companies
    companies.locations = []
    applications.setApplicationTrackers(demo.trackers)
    journal.$patch({
        workExperiences: demo.workExperiences,
        standaloneEntries: [],
        contacts: [],
        skills: [],
        education: [],
        certifications: [],
        awards: [],
    })
    tabs.ensureTabLayout()
    try {
        await useDocumentStore().showExample(true)
    } catch (err) {
        // The Documents page then shows the user's own folder, which the click blocker keeps them from editing.
        console.error('[tour] example documents not shown:', err)
    }
}

export async function hideDemo() {
    if (!real) return
    const rows = real
    real = null
    demoView.value = null
    useTabStore().restoreStoredLayouts(rows.tabs)
    try {
        await useDocumentStore().showExample(false)
    } catch (err) {
        console.error('[tour] example documents not hidden:', err)
    }
    // After the swap, which remounts an open Documents page; it reads these once its folder is listed.
    writeStored(DOCUMENT_TABS_KEY, rows.documentTabs)
    const app = useAppStore()
    try {
        await app.reload()
    } catch (err) {
        // A failed reload would leave the example up and every push held, so the copy goes back.
        console.error('[tour] reload after the tour failed; showing the rows from before it:', err)
        useJobSearchStore().jobSearches = rows.jobSearches
        const companies = useCompanyStore()
        companies.companies = rows.companies
        companies.locations = rows.locations
        useApplicationStore().setApplicationTrackers(rows.trackers)
        useJournalStore().$patch(rows.journal)
        useTabStore().loadTabLayouts()
        app.resumeChanges()
    }
}
