// The resume page's wiring, with its children stubbed: the folder's events reach
// openFolder, the save shortcut saves the focused tab and rereads the index
// (sc-401), and leaving disposes the models. The rules themselves are openFolder's.
import { defineComponent, h, shallowRef } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import DocumentNavigator from '../../../src/components/resume/DocumentNavigator.vue'
import type { OpenFolder } from '../../../src/composables/openFolder'
import type { DocumentEntry, DocumentFile } from '../../../src/shared/documents'
import { fakeApi, type FakeApi } from '../helpers/api'
import { usePiniaPerTest } from '../helpers/pinia'

/** The page's route query, set before a test mounts it again. */
const routeQuery = vi.hoisted((): { value: Record<string, string> } => ({ value: {} }))
vi.mock('vue-router', () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    useRoute: () => ({ query: routeQuery.value }),
    onBeforeRouteLeave: vi.fn(),
}))

/** The folder the page hands its (stubbed) tab area. */
const folderProp = shallowRef<OpenFolder | null>(null)
/** The paths "Tailor with AI" was started on (sc-293). */
const tailored = vi.hoisted(() => [] as string[])
vi.mock('../../../src/components/resume/DocumentTabs.vue', () => ({
    __esModule: true,
    default: defineComponent({
        props: { folder: { type: Object, required: true } },
        setup(props, { expose }) {
            folderProp.value = props.folder as OpenFolder
            expose({ startTailor: (path: string) => Promise.resolve(void tailored.push(path)) })
            return () => h('div')
        },
    }),
}))

/** The close prompt's answer. */
const answer = vi.hoisted(() => ({ value: 'save' }))
vi.mock('../../../src/components/ui/UnsavedChangesDialog.vue', async () => {
    const { defineComponent, h } = await import('vue')
    return {
        default: defineComponent({
            setup(_, { expose }) {
                expose({ ask: () => Promise.resolve(answer.value) })
                return () => h('div')
            },
        }),
    }
})

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { dispatchShortcut } = await import('../../../src/composables/shortcuts')
const { default: ResumesPage } = await import('../../../src/pages/ResumesPage.vue')

usePiniaPerTest()

const PATH = 'Resume'
const CONTENT = '---\nid: abc\nkind: resume\n---\n# Me\n'

const file = (path: string, content: string): DocumentFile => ({
    path,
    content,
    id: 'abc',
    kind: 'resume',
    modified: new Date(),
})

const entry: DocumentEntry = {
    path: PATH,
    name: PATH,
    type: 'document',
    id: 'abc',
    kind: 'resume',
    template: null,
    templateName: null,
    modified: new Date(2026, 0, 1),
}

let api: FakeApi
let wrapper: VueWrapper

beforeEach(async () => {
    answer.value = 'save'
    api = fakeApi()
    api.getRenderToolsStatus.mockResolvedValue({
        pandoc: { ok: true },
        typst: { ok: true },
    } as never)
    api.takeHistoryNotice.mockResolvedValue(null)
    // An empty folder's starter opens in front, so its markdown tab is focused.
    api.createStarterDocuments.mockResolvedValue([PATH])
    api.indexDocuments.mockResolvedValue([entry])
    api.readDocument.mockImplementation((path) => Promise.resolve(file(path, CONTENT)))
    api.writeDocument.mockImplementation((path, content) => Promise.resolve(file(path, content)))
    api.renderDocument.mockResolvedValue(null)
    api.documentClosed.mockResolvedValue(undefined)
    api.readDocumentStyle.mockImplementation((path) =>
        Promise.resolve({
            path,
            name: 'style.typ',
            content: '#set text(size: 11pt)\n',
        }),
    )
    api.writeDocumentStyle.mockImplementation((path, content) =>
        Promise.resolve({ path, name: 'style.typ', content }),
    )
    routeQuery.value = {}
    tailored.length = 0
    await mountPage()
})

async function mountPage() {
    wrapper = mount(ResumesPage, {
        global: {
            stubs: {
                ResumeWorkspace: defineComponent({
                    setup:
                        (_, { slots }) =>
                        () =>
                            h('div', [slots.navigator?.(), slots.default?.()]),
                }),
                DocumentNavigator: true,
                UnsavedDocumentsDialog: true,
                ConfirmDialog: true,
                NewDefaultDialog: true,
                NewQuestionDialog: true,
                ImportTemplateDialog: true,
                ExportFontsDialog: true,
                RestoreDeletedDialog: true,
                NewFromTemplateDialog: true,
                NewApplicationDocumentDialog: true,
            },
        },
    })
    await settle()
    api.indexDocuments.mockClear()
}

let mounted = true
afterEach(() => {
    if (mounted) wrapper.unmount()
    mounted = true
})

/** The async tab area and Monaco's import take a few turns to land. */
async function settle() {
    for (let i = 0; i < 5; i++) {
        await flushPromises()
        await new Promise((resolve) => setTimeout(resolve, 0))
    }
}

const modelOf = (scheme: string) =>
    monaco.editor.getModels().find((m) => m.uri.scheme === scheme && m.uri.path === `/${PATH}`)!

function type(model: Monaco.editor.ITextModel, text: string) {
    const line = model.getLineCount()
    const column = model.getLineMaxColumn(line)
    model.pushEditOperations(
        [],
        [{ range: new monaco.Range(line, column, line, column), text }],
        () => null,
    )
}

async function pressSave() {
    const event = new KeyboardEvent('keydown', { key: 's', code: 'KeyS', ctrlKey: true })
    dispatchShortcut(event, { 'documents.save': 'Mod+S' }, false)
    await settle()
}

describe('rereading the index after a save (sc-401)', () => {
    it('the save shortcut on a markdown tab rereads it', async () => {
        type(modelOf('two-weeks-document'), 'more')

        await pressSave()

        expect(api.writeDocument).toHaveBeenCalledTimes(1)
        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it('the save shortcut on a Style tab rereads it once', async () => {
        await folderProp.value!.tabs.openStyle(PATH)
        await settle()
        type(modelOf('two-weeks-style'), '// more')

        await pressSave()

        expect(api.writeDocumentStyle).toHaveBeenCalledTimes(1)
        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it('Save in the close prompt rereads it', async () => {
        type(modelOf('two-weeks-document'), 'more')

        // The starter opens with its PDF, which would keep the edits; only the last tab asks.
        await folderProp.value!.tabs.close(`pdf:${PATH}`)
        await folderProp.value!.tabs.close(`markdown:${PATH}`)
        await settle()

        expect(api.writeDocument).toHaveBeenCalledTimes(1)
        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
    })

    it("a failed save doesn't reread it", async () => {
        api.writeDocument.mockRejectedValue(new Error('disk full'))
        type(modelOf('two-weeks-document'), 'more')

        await pressSave()

        expect(api.writeDocument).toHaveBeenCalledTimes(1)
        expect(api.indexDocuments).not.toHaveBeenCalled()
    })

    it("the save shortcut on a clean tab writes nothing and doesn't reread it", async () => {
        await pressSave()

        expect(api.writeDocument).not.toHaveBeenCalled()
        expect(api.indexDocuments).not.toHaveBeenCalled()
    })
})

describe("the folder's events", () => {
    it('a change from another program reaches the open document and rereads the index', async () => {
        api.readDocument.mockResolvedValue(file(PATH, '# Theirs\n'))

        api.emit('onDataChanged', { documents: [{ type: 'changed', path: PATH }] } as never)
        await settle()

        expect(api.indexDocuments).toHaveBeenCalledTimes(1)
        expect(modelOf('two-weeks-document').getValue()).toBe('# Theirs\n')
    })

    it('a change with no documents in it is left alone', async () => {
        api.emit('onDataChanged', {})
        await settle()

        expect(api.indexDocuments).not.toHaveBeenCalled()
    })
})

describe('leaving the page', () => {
    it('disposes every model', async () => {
        await folderProp.value!.tabs.openStyle(PATH)
        await settle()

        wrapper.unmount()
        mounted = false

        expect(monaco.editor.getModels().filter((m) => m.uri.path === `/${PATH}`)).toEqual([])
    })
})

// covers APPS-DOC-17, RES-363
describe('"Tailor with AI" (sc-293)', () => {
    it("starts on the route's document once the tabs have loaded", async () => {
        wrapper.unmount()
        routeQuery.value = { tailor: 'jobs/Acme/Resume' }
        await mountPage()
        expect(tailored).toEqual(['jobs/Acme/Resume'])
    })

    it('starts on the document picked in the navigator', async () => {
        wrapper.findComponent(DocumentNavigator).vm.$emit('tailor', entry)
        await settle()
        expect(tailored).toEqual([PATH])
    })
})
