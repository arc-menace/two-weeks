// The tab area's AI chats and Save buttons over real Monaco models and the real tab rules, with its children stubbed.
import { flushPromises, shallowMount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { OpenFolder } from '../../../src/composables/openFolder'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { useOpenFolder } = await import('../../../src/composables/openFolder')
const { default: DocumentTabs } = await import('../../../src/components/resume/DocumentTabs.vue')

usePiniaPerTest()

const PATH = 'Resume'
let api: FakeApi
let folder: OpenFolder
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.readDocument.mockImplementation((path) =>
        Promise.resolve({
            path,
            content: '# Me\n',
            id: null,
            kind: 'resume',
            modified: new Date(),
        }),
    )
    api.renderDocument.mockResolvedValue(null)
    api.documentClosed.mockResolvedValue(undefined)
    api.readDocumentStyle.mockImplementation((path) =>
        Promise.resolve({ path, name: 'style.typ', content: '#set text(size: 11pt)\n' }),
    )
    useDeviceSettingsStore().settings = buildDeviceSettings()
    folder = useOpenFolder(api, {
        autoRender: () => false,
        ask: () => Promise.resolve('discard'),
        pickSuccessor: () => Promise.resolve(null),
        confirmRemove: () => Promise.resolve(true),
        confirmSave: () => Promise.resolve(true),
    })
    wrapper = shallowMount(DocumentTabs, { props: { folder } })
})

afterEach(() => {
    wrapper.unmount()
    folder.dispose()
})

describe('closing a document along with its Style tab', () => {
    // A chat reading the closed document throws in a microtask, which fails the run, not the test,
    // so the error is caught here.
    it.each([
        ['the Style tab is its last', () => folder.tabs.close(`style:${PATH}`)],
        ['the document was deleted', () => Promise.resolve(folder.tabs.forget(PATH))],
    ])("doesn't make its chat read the closed text when %s", async (_, close) => {
        const thrown: unknown[] = []
        const run = globalThis.queueMicrotask
        vi.stubGlobal('queueMicrotask', (task: () => void) =>
            run(() => {
                try {
                    task()
                } catch (err) {
                    thrown.push(err)
                }
            }),
        )
        await folder.tabs.openStyle(PATH)
        await flushPromises()
        // An edit makes the chat read both buffers, which is when it starts watching the style's.
        folder.documents.find(PATH)!.replace('# Me again\n')

        await close()
        await flushPromises()
        vi.stubGlobal('queueMicrotask', run)

        expect(monaco.editor.getModels()).toEqual([])
        expect(thrown).toEqual([])
    })
})

describe('Save in a tab’s header', () => {
    /** The tab's own, though its area and header are stubbed. */
    const mountTab = (id: string) => {
        wrapper.unmount()
        wrapper = shallowMount(DocumentTabs, {
            props: { folder },
            global: {
                stubs: {
                    TabArea: { setup: () => ({ id }), template: '<slot name="body" :id="id" />' },
                    DocumentHeader: { template: '<slot name="save" />' },
                    StyleHeader: { template: '<slot name="save" />' },
                    RenderPreview: {
                        props: ['saveError'],
                        template: '<p>{{ saveError }}</p><slot name="save" />',
                    },
                    DocumentDetailsPanel: false,
                    StyleForm: false,
                    TextField: false,
                    DocumentSaveButton: false,
                    AppButton: false,
                },
            },
        })
    }
    const saveButton = () => wrapper.findAll('button').find((b) => b.text() === 'Save')!

    beforeEach(async () => {
        api.writeDocument.mockImplementation((path, content) =>
            Promise.resolve({ path, content, id: null, kind: 'resume', modified: new Date() }),
        )
        api.writeDocumentStyle.mockImplementation((path, content) =>
            Promise.resolve({ path, name: 'style.typ', content }),
        )
        await folder.tabs.open('markdown', PATH)
        await folder.tabs.openPdf(PATH)
        await folder.tabs.openStyle(PATH)
        await flushPromises()
    })

    it.each(['markdown', 'pdf', 'style'])(
        'saves the markdown and the style from the %s tab',
        async (kind) => {
            mountTab(`${kind}:${PATH}`)
            expect(saveButton().attributes('aria-disabled')).toBe('true')
            await saveButton().trigger('click')
            expect(api.writeDocument).not.toHaveBeenCalled()

            folder.documents.find(PATH)!.replace('# Me again\n')
            folder.styles.find(PATH)!.replace('#set text(size: 12pt)\n')
            await flushPromises()
            await saveButton().trigger('click')
            await flushPromises()

            expect(api.writeDocument).toHaveBeenCalledOnce()
            expect(api.writeDocumentStyle).toHaveBeenCalledOnce()
        },
    )

    it('says on the PDF tab when the style could not be saved', async () => {
        api.writeDocumentStyle.mockRejectedValue(new Error('disk full'))
        mountTab(`pdf:${PATH}`)
        folder.styles.find(PATH)!.replace('#set text(size: 12pt)\n')
        await flushPromises()

        await saveButton().trigger('click')
        await flushPromises()

        expect(wrapper.text()).toContain("Couldn't save: disk full")
        expect(saveButton().attributes('aria-disabled')).toBeUndefined()
    })

    describe('with text typed in a field that still has the focus', () => {
        beforeEach(() => {
            api.styleSchema.mockResolvedValue({ kind: 'fixed' })
            api.styleOptions.mockResolvedValue({ fonts: [], systemFonts: [], installedFonts: [] })
        })

        const field = (label: string) => {
            const { htmlFor } = wrapper.findAll('label').find((l) => l.text() === label)!
                .element as HTMLLabelElement
            return wrapper.find<HTMLInputElement>(`[id="${htmlFor}"]`)
        }

        /** As a browser does it: the press moves the focus first, and a button disabled at the press gets no click. */
        async function typeThenSave(label: string, value: string) {
            await field(label).trigger('focusin')
            await field(label).setValue(value)
            const button = saveButton()
            const pressable = !(button.element as HTMLButtonElement).disabled
            await button.trigger('mousedown')
            await field(label).trigger('focusout')
            await flushPromises()
            if (pressable) await button.trigger('click')
            await flushPromises()
        }

        it.each([
            ['markdown', 'Name', 'Jane Doe', 'name: Jane Doe'],
            ['style', 'Font size', '12pt', 'font-size: 12pt'],
        ])('saves it from the %s tab in one click', async (kind, label, value, line) => {
            mountTab(`${kind}:${PATH}`)
            await flushPromises()

            await typeThenSave(label, value)

            expect(api.writeDocument).toHaveBeenCalledOnce()
            expect(api.writeDocument.mock.calls[0][1]).toContain(line)
        })

        it('saves nothing when the value is invalid', async () => {
            mountTab(`style:${PATH}`)
            await flushPromises()

            await typeThenSave('Font size', 'huge')

            expect(api.writeDocument).not.toHaveBeenCalled()
        })
    })
})
