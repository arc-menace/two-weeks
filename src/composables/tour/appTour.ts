// The app's one tour, wired to the router, stores and DOM. Created on first use
// rather than at import, since the router module imports the layout that shows it.
import { ref } from 'vue'
import type { Router } from 'vue-router'
import { useApplicationStore } from '../../store/applications'
import { useCompanyStore } from '../../store/companies'
import { useDeviceSettingsStore } from '../../store/deviceSettings'
import { useResearchStore } from '../../store/research'
import { useTabStore } from '../../store/tabs'
import { demoView, hideDemo, showDemo } from './demoMode'
import { createTour, type Tour } from './runner'
import { tourSelector, tourStepsFor, type TourStep } from './steps'

/** Lazy pages load on their first visit, so a stop gets this long to appear. */
const REVEAL_TIMEOUT_MS = 3000

/** Set by Finish in onboarding; the layout shows the offer and clears it. */
export const tourOffered = ref(false)

let tour: Tour | null = null

export function useAppTour(router: Router): Tour {
    tour ??= createTour({
        steps: () =>
            tourStepsFor({
                aiEnabled: useDeviceSettingsStore().aiEnabled,
                researchAvailable: useResearchStore().available,
            }),
        reveal: (step) => reveal(router, step),
        // The example search, so every stop has something to point at on a fresh install.
        begin: () => showDemo(),
        finish: () => {
            leaveForm()
            void hideDemo()
        },
        waitFor: async (next, signal) =>
            (await waitForElement(tourSelector(next.target), Infinity, signal)) !== null,
    })
    return tour
}

/** The form a `leaveWithEscape` stop showed, backed out of once the tour moves off it. */
let formShown: HTMLElement | null = null

function leaveForm() {
    const form = formShown
    formShown = null
    if (!form?.isConnected) return
    ;(form.querySelector('form') ?? form).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    )
}

async function reveal(router: Router, step: TourStep): Promise<HTMLElement | null> {
    const selector = tourSelector(step.target)
    leaveForm()
    // Back out of the new application dialog, say, leaves it.
    if (step.opens !== 'newApplication') closeTourDialogs()
    // After the form above is left, since the list's details go with it. Only while the example is up.
    if (demoView.value) demoView.value = step.opens === 'board' ? 'board' : 'list'
    const route = step.opens === 'company' ? companyRoute(router) : step.route
    if (route && router.currentRoute.value.path !== route) {
        // A leave guard the user answered with Cancel keeps them here; the stop then never shows.
        await router.push(route)
    }
    if (step.opens === 'newApplication' && !findVisible(selector)) {
        useApplicationStore().addRequested = true
    }
    if (step.opens === 'savedApplication' || step.opens === 'newEvent') openSavedApplication()
    if (step.opens === 'newEvent' && !findVisible(selector)) {
        // Reached by Back or Next rather than the user's click on "Add event", so the tour clicks it.
        const add = tourSelector('timeline-add')
        ;(await waitForElement(add, REVEAL_TIMEOUT_MS))?.click()
    }
    const tab = step.underTab && tourSelector(step.underTab)
    let el = await waitForElement(tab ? `${selector}, ${tab}` : selector, REVEAL_TIMEOUT_MS)
    // The tabs only show in a window too narrow for both columns.
    if (tab && el?.matches(tab)) {
        el.click()
        el = await waitForElement(selector, REVEAL_TIMEOUT_MS)
    }
    const scroll = step.scrollTo
        ? await waitForElement(tourSelector(step.scrollTo.anchor), REVEAL_TIMEOUT_MS)
        : el
    // The sidebar scrolls in a short window. Before the target, whose own scroll wins.
    for (const anchor of step.also ?? [])
        findVisible(tourSelector(anchor))?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    scroll?.scrollIntoView({ block: step.scrollTo?.block ?? 'center', inline: 'nearest' })
    if (el && step.leaveWithEscape) formShown = el
    return el
}

/** Focuses the example's application that is only saved, whose new event starts as Applied. */
function openSavedApplication() {
    const saved = useApplicationStore().activeApplicationTrackers.find((t) =>
        t.statuses.every((s) => s.kind === 'saved'),
    )
    const tabs = useTabStore()
    if (saved && tabs.focusedApplicationTrackerId !== saved.id)
        tabs.openApplicationTracker(saved.id)
}

/** The company the user picked, else the first one. */
function companyRoute(router: Router): string | undefined {
    const path = router.currentRoute.value.path
    if (path.startsWith('/companies/')) return path
    const first = useCompanyStore().companies[0]
    return first && `/companies/${first.id}`
}

/** Dialogs holding a stop are opened by the tour or the user's click on it, never mid-edit. */
function closeTourDialogs() {
    for (const dialog of document.querySelectorAll('dialog[open]'))
        if (dialog.querySelector('[data-tour]')) (dialog as HTMLDialogElement).close()
}

function visible(el: Element): el is HTMLElement {
    if (!(el instanceof HTMLElement)) return false
    // checkVisibility also catches visibility:hidden and closed <details>; jsdom lacks it.
    return typeof el.checkVisibility === 'function'
        ? el.checkVisibility({ visibilityProperty: true })
        : el.getClientRects().length > 0
}

/** The first match on screen: a page can hold others hidden, in a tab not in front. */
export function findVisible(selector: string): HTMLElement | null {
    for (const el of document.querySelectorAll(selector)) if (visible(el)) return el
    return null
}

/** Null after `timeoutMs` (Infinity waits for good) or once `signal` aborts. */
export function waitForElement(
    selector: string,
    timeoutMs: number,
    signal?: AbortSignal,
): Promise<HTMLElement | null> {
    const found = findVisible(selector)
    if (found || signal?.aborted) return Promise.resolve(found)
    return new Promise((resolve) => {
        const done = (el: HTMLElement | null) => {
            observer.disconnect()
            clearTimeout(timer)
            signal?.removeEventListener('abort', abort)
            resolve(el)
        }
        const abort = () => done(null)
        const observer = new MutationObserver(() => {
            const el = findVisible(selector)
            if (el) done(el)
        })
        observer.observe(document.body, { childList: true, subtree: true, attributes: true })
        const timer = Number.isFinite(timeoutMs)
            ? setTimeout(() => done(null), timeoutMs)
            : undefined
        signal?.addEventListener('abort', abort)
    })
}
