// The current page's text. A page loads only its own language's catalog, so nothing here or in a
// component may import one (types aside): that would put it in every page's script.
import { useData, type Router } from 'vitepress'
import { computed } from 'vue'
import type { Catalog } from './en'
import { localeOf, localizedLink, withoutLocale, type Locale } from './locales'

export type { Catalog }

const LOADERS: Record<Locale, () => Promise<{ default: Catalog }>> = {
    en: () => import('./en'),
    de: () => import('./de'),
    es: () => import('./es'),
    fr: () => import('./fr'),
}

const loaded: Partial<Record<Locale, Catalog>> = {}

/** Loads a page's catalog before the page, in the prerender as in the browser, so components can
 *  read it without waiting. */
export function loadTextBeforePages(router: Router) {
    let latest = 0
    let started = false
    router.onBeforePageLoad = async (href) => {
        const mine = ++latest
        const locale = localeOf(href)
        try {
            loaded[locale] ??= (await LOADERS[locale]()).default
        } catch (error) {
            // A deploy since this page opened renamed the file; the new page's HTML has its name.
            // Not on the page's own load, which would only fail again, and is readable as it is.
            if (!started) throw error
            location.reload()
            return false
        }
        started = true
        // A newer navigation has taken over while this one's catalog loaded.
        if (mine !== latest) return false
    }
}

/** 404.html is one English file for every address, so a missing page under /fr/ is drawn afresh in
 *  French rather than hydrated over the English. */
export function redrawMissingPage(router: Router) {
    let mounted = false
    router.onAfterRouteChange = () => {
        const { data } = router.route
        if (!mounted && data.isNotFound && localeOf(data.relativePath) !== 'en')
            document.getElementById('app')!.textContent = ''
        mounted = true
    }
}

/** The page's language, its text, and `href`, which turns an English address into the page's own
 *  language's. */
export function useText() {
    const { page } = useData()
    const locale = computed(() => localeOf(page.value.relativePath))
    return {
        locale,
        t: computed(() => loaded[locale.value]!),
        /** The page's path under site/ as its English version has it, to compare pages by. */
        englishPath: computed(() => withoutLocale(page.value.relativePath)),
        href: (link: string) => localizedLink(link, locale.value),
    }
}
