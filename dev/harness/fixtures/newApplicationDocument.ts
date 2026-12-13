// An application's "New resume" dialog, open, with two templates and two other
// applications' resumes to start from. Create calls window.api, so it fails here.
// Backend's thumbnail fails, so it shows its name.
import { defineComponent, h, ref } from 'vue'
import samplePdf from '../../../test/main/render/fixtures/three-pages.pdf?url'

import NewApplicationDocumentDialog from '../../../src/components/resume/NewApplicationDocumentDialog.vue'
import type { DocumentEntry, TemplateRole } from '../../../src/shared/documents'
import {
    buildApplicationTracker,
    buildCompany,
    buildJobListing,
} from '../../../test/renderer/helpers/models'
import { seedApplicationTrackers } from '../../../test/renderer/helpers/applications'

const entry = (path: string, id: string, template: TemplateRole = null): DocumentEntry => ({
    path,
    name: path.split('/').pop()!,
    type: 'document',
    id,
    kind: 'resume',
    template,
    templateName: null,
    modified: new Date(),
})

Object.assign(window, {
    api: {
        indexDocuments: () =>
            Promise.resolve([
                entry('Backend', 'b', 'template'),
                entry('Classic Resume', 'm', 'default'),
                entry('jobs/Globex - Platform Engineer/Resume', 'g'),
                entry('jobs/Initech - Senior Backend Engineer, Payments/Resume short', 'i'),
            ]),
        templatePreview: async (path: string) => {
            await new Promise((r) => setTimeout(r, 600))
            return path === 'Backend'
                ? null
                : { pdfPath: '/cache/x.pdf', pages: 3, renderedAt: new Date(0) }
        },
        readRenderedPdf: async () => new Uint8Array(await (await fetch(samplePdf)).arrayBuffer()),
    },
})

const tracker = (id: string, company: string, jobTitle: string, documentId?: string) =>
    buildApplicationTracker({
        id,
        jobListing: buildJobListing({ jobTitle, company: buildCompany({ name: company }) }),
        documents: documentId
            ? [
                  {
                      id: `link-${id}`,
                      kind: 'resume',
                      documentId,
                      sentAt: null,
                      sentCommit: null,
                      fileName: null,
                      objectCreated: new Date(),
                      objectUpdated: null,
                      objectDeleted: null,
                  },
              ]
            : [],
    })

export default defineComponent(() => {
    const acme = tracker('a', 'Acme Corp', 'Backend Engineer')
    seedApplicationTrackers([
        acme,
        tracker('g', 'Globex', 'Platform Engineer', 'g'),
        tracker('i', 'Initech', 'Senior Backend Engineer, Payments', 'i'),
    ])
    const open = ref(false)
    setTimeout(() => (open.value = true))
    return () =>
        h('div', [
            h('button', { onClick: () => (open.value = true) }, 'Open'),
            h(NewApplicationDocumentDialog, {
                modelValue: open.value,
                'onUpdate:modelValue': (v: boolean) => (open.value = v),
                tracker: acme,
                kind: 'resume',
            }),
        ])
})
