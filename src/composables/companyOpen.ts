// What clicking a company does on the companies page: its page, or its website with Ctrl/Cmd held.
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import type { Company } from '../models'
import { toSiteUrl } from '../shared/externalLink'
import { t } from '../i18n'
import { isMac } from './macFullScreen'

const OPEN_HINT = isMac ? 'composables.companyOpen.openHintMac' : 'composables.companyOpen.openHint'

/** Call during setup. `hint` is the tooltip: the name, and the website with how to open it. */
export function useCompanyOpen(company: () => Company) {
    const router = useRouter()

    // "acme.com" on its own would be relative to the app; null for what isn't a web address.
    const siteHref = computed(() => toSiteUrl(company().url)?.href)

    const hint = computed(() =>
        siteHref.value ? `${company().name}\n${company().url}\n${t(OPEN_HINT)}` : company().name,
    )

    function open(event: MouseEvent | KeyboardEvent) {
        // Main's window-open handler hands the url to the default browser.
        if (siteHref.value && (isMac ? event.metaKey : event.ctrlKey))
            window.open(siteHref.value, '_blank')
        else void router.push(`/companies/${company().id}`)
    }

    return { open, hint }
}
