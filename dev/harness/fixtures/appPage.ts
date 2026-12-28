// A whole page in the app's layout, on the tour's example search and two example documents, for
// checking a page at a window size. ?page=/resumes picks another page (default /applications), and
// ?tour=1 runs the tour. Saves do nothing here.
import { defineComponent, getCurrentInstance, h, onMounted } from 'vue'
import { RouterView } from 'vue-router'

import { router } from '../../../src/router'
import { useAppTour } from '../../../src/composables/tour/appTour'
import { buildDemoData } from '../../../src/composables/tour/demoData'
import { DEFAULT_STATUS_OPTIONS } from '../../../src/shared/applicationStatus'
import type { DocumentEntry, DocumentKind } from '../../../src/shared/documents'
import { useCompanyStore } from '../../../src/store/companies'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useSettingsStore } from '../../../src/store/settings'
import { useTabStore } from '../../../src/store/tabs'
import { seedApplicationTrackers } from '../../../test/renderer/helpers/applications'
import { keyAt } from '../../../test/renderer/helpers/models'
import pdfUrl from '../../../test/main/render/fixtures/three-pages.pdf?url'
import coverLetter from '../../../test/main/render/fixtures/sample-cover-letter.md?raw'
import resume from '../../../test/main/render/fixtures/sample-resume.md?raw'

const now = new Date()

const entry = (path: string, kind: DocumentKind): DocumentEntry => ({
    path,
    name: path,
    type: 'document',
    id: path,
    kind,
    template: 'default',
    templateName: null,
    modified: now,
})
const content = (path: string) => (path === 'Resume' ? resume : coverLetter)

const ANSWERS: Record<string, (...args: string[]) => unknown> = {
    getRenderToolsStatus: () => ({
        pandoc: { ok: true, version: '3' },
        typst: { ok: true, version: '0.14' },
    }),
    // The first opens with its PDF beside it, as on a fresh install.
    createStarterDocuments: () => ['Resume'],
    indexDocuments: () => [entry('Resume', 'resume'), entry('Cover Letter', 'cover-letter')],
    readDocument: (path) => ({
        path,
        content: content(path),
        id: path,
        kind: path === 'Resume' ? 'resume' : 'cover-letter',
        modified: now,
    }),
    renderDocument: () => ({
        ok: true,
        pdfPath: pdfUrl,
        pages: 3,
        renderedAt: now,
        durationMs: 420,
    }),
    readRenderedPdf: async (path) => new Uint8Array(await (await fetch(path)).arrayBuffer()),
}

;(window as unknown as { api: unknown }).api = new Proxy(
    {},
    {
        get: (_, name: string) =>
            // Subscriptions return their unsubscribe.
            name.startsWith('on')
                ? () => () => {}
                : async (...args: string[]) => ANSWERS[name]?.(...args) ?? null,
    },
)

export default defineComponent(() => {
    getCurrentInstance()!.appContext.app.use(router)
    const params = new URLSearchParams(location.search)
    const demo = buildDemoData()
    useJobSearchStore().jobSearches = [demo.jobSearch]
    useCompanyStore().companies = demo.companies
    seedApplicationTrackers(demo.trackers)
    useSettingsStore().applicationStatusOptions = DEFAULT_STATUS_OPTIONS.map((o, i) => ({
        id: `o${i}`,
        objectCreated: now,
        objectUpdated: null,
        objectDeleted: null,
        ...o,
        sortOrder: keyAt(i),
    }))
    useTabStore().ensureTabLayout()
    void router.push(params.get('page') ?? '/applications')
    if (params.has('tour')) onMounted(() => void useAppTour(router).start())

    // -m-6 undoes the harness's padding; the strip stands in for the app's title bar.
    return () =>
        h('div', { class: '-m-6 flex h-dvh flex-col' }, [
            h('div', { class: 'h-8 flex-none' }),
            h('div', { class: 'flex min-h-0 flex-1' }, h(RouterView)),
        ])
})
