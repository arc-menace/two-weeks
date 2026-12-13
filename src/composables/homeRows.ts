// What Home's list widgets share: how a row names its application, and where clicking it goes.
import { useRouter } from 'vue-router'

import type { ApplicationTracker } from '../models'
import { useTabStore } from '../store/tabs'
import { t } from '../i18n'

/** The job title, or a stand-in for a listing that has none. */
export function applicationTitle(tracker: ApplicationTracker): string {
    return tracker.jobListing.jobTitle.trim() || t('composables.homeRows.untitledApplication')
}

/** "<title> · <company>", or the title alone. */
export function applicationLabel(tracker: ApplicationTracker): string {
    const title = applicationTitle(tracker)
    const company = tracker.jobListing.company?.name.trim()
    return company ? `${title} · ${company}` : title
}

/** Opens the application's tab on the Applications page. Call during setup. */
export function useOpenApplication() {
    const tabStore = useTabStore()
    const router = useRouter()
    return (trackerId: string) => {
        tabStore.openApplicationTracker(trackerId)
        void router.push('/applications')
    }
}
