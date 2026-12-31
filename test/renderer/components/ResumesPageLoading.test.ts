// The resume page before its tab area has loaded. A file of its own because an async
// component loads once per module, so only the first mount sees the loading state.
import { defineComponent, h } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import EditorSkeleton from '../../../src/components/layout/EditorSkeleton.vue'
import ResumeBuildDialog from '../../../src/components/resume/ResumeBuildDialog.vue'
import type { DocumentFile } from '../../../src/shared/documents'
import { fakeApi } from '../helpers/api'
import { usePiniaPerTest } from '../helpers/pinia'

vi.mock('vue-router', () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useRoute: () => ({ query: { tailor: 'jobs/Acme/Resume' } }),
    onBeforeRouteLeave: vi.fn(),
}))

const tabArea = vi.hoisted(() => {
    let load = () => {}
    const loaded = new Promise<void>((resolve) => (load = resolve))
    return { loaded, load, started: [] as string[] }
})
vi.mock('../../../src/components/resume/DocumentTabs.vue', async () => {
    await tabArea.loaded
    return {
        __esModule: true,
        default: defineComponent({
            setup(_, { expose }) {
                expose({
                    startTailor: (path: string) => void tabArea.started.push(`tailor ${path}`),
                    startBuild: (path: string) => void tabArea.started.push(`build ${path}`),
                })
                return () => h('div')
            },
        }),
    }
})

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
// Loaded up front, since opening the first document waits for it.
await import('../../../src/composables/monaco')
const { default: ResumesPage } = await import('../../../src/pages/ResumesPage.vue')

usePiniaPerTest()

const file = (path: string): DocumentFile => ({
    path,
    content: '---\nid: abc\nkind: resume\n---\n# Me\n',
    id: 'abc',
    kind: 'resume',
    modified: new Date(),
})

let wrapper: VueWrapper
afterEach(() => wrapper.unmount())

// covers RES-363
it('AI runs asked for while the tabs load start once they have', async () => {
    const api = fakeApi()
    api.getRenderToolsStatus.mockResolvedValue({
        pandoc: { ok: true },
        typst: { ok: true },
    } as never)
    api.takeHistoryNotice.mockResolvedValue(null)
    api.createStarterDocuments.mockResolvedValue([])
    api.indexDocuments.mockResolvedValue([])
    api.readDocument.mockImplementation((path) => Promise.resolve(file(path)))
    api.renderDocument.mockResolvedValue(null)
    api.documentClosed.mockResolvedValue(undefined)

    const showDocument = vi.fn()
    wrapper = mount(ResumesPage, {
        global: {
            stubs: {
                ResumeWorkspace: defineComponent({
                    setup(_, { slots, expose }) {
                        expose({ showDocument })
                        return () => h('div', slots.default?.())
                    },
                }),
                UnsavedChangesDialog: true,
                UnsavedDocumentsDialog: true,
                ConfirmDialog: true,
                NewDefaultDialog: true,
                NewQuestionDialog: true,
                ImportTemplateDialog: true,
                ExportFontsDialog: true,
                RestoreDeletedDialog: true,
                NewFromTemplateDialog: true,
                NewApplicationDocumentDialog: true,
                ResumeBuildDialog: true,
            },
        },
    })
    wrapper
        .findComponent(ResumeBuildDialog)
        .vm.$emit('created', { file: file('Built'), message: 'Build it' })
    // The built resume is open, so its run is next.
    await vi.waitFor(() => expect(showDocument).toHaveBeenCalled())
    await flushPromises()
    expect(wrapper.findComponent(EditorSkeleton).exists()).toBe(true)
    expect(tabArea.started).toEqual([])

    tabArea.load()
    await vi.waitFor(() =>
        expect([...tabArea.started].sort()).toEqual(['build Built', 'tailor jobs/Acme/Resume']),
    )
})
