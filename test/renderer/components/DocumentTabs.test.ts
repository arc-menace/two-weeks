// The tab area's AI chats and Save buttons over real Monaco models and the real tab rules, with its children stubbed.
import { flushPromises, shallowMount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ClaimCheck } from '../../../src/composables/claimCheck'
import { lineHunks } from '../../../src/composables/editProposal'
import { disposeKeptChats } from '../../../src/composables/keptChats'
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
const { default: DocumentHeader } =
    await import('../../../src/components/resume/DocumentHeader.vue')
const { default: ProposalBar } = await import('../../../src/components/resume/ProposalBar.vue')
const { default: ProposalDiff } = await import('../../../src/components/resume/ProposalDiff.vue')
const { default: ResumeChatPanel } =
    await import('../../../src/components/resume/ResumeChatPanel.vue')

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

// Over the real chat and claim check, with a review the chat finds saved (sc-725).
describe('flagged claims while edits wait for review', () => {
    const BUFFER =
        '---\nid: 0b8a7c1e-3f52-4d6b-9a41-5c2e7d90f113\n---\n# Me\n\n- Wrote code\n\n## Work\n\n- Fixed bugs\n'
    const PROPOSAL = BUFFER.replace('Wrote code', 'Led a team of 12').replace(
        'Fixed bugs',
        'Intro\n- Cut costs by 40%',
    )
    const claim = (quote: string, line: number) => ({
        quote,
        line,
        verdict: 'unsupported' as const,
        reason: 'Not in the journal.',
        question: null,
    })

    beforeEach(async () => {
        // The last test's chat was parked as its page closed, and would come back without the review.
        disposeKeptChats()
        api.readDocument.mockImplementation((path) =>
            Promise.resolve({
                path,
                content: BUFFER,
                id: 'doc-1',
                kind: 'resume',
                modified: new Date(),
            }),
        )
        api.writeDocument.mockImplementation((path, content) =>
            Promise.resolve({ path, content, id: 'doc-1', kind: 'resume', modified: new Date() }),
        )
        api.getChatTranscript.mockResolvedValue([{ role: 'assistant', text: 'Done.' }])
        api.saveChatReview.mockResolvedValue(undefined)
        api.stopClaimCheck.mockResolvedValue(undefined)
        api.getChatReview.mockResolvedValue({
            files: { document: { base: BUFFER, text: PROPOSAL, stale: [] } },
            accepted: false,
            rejected: false,
            untold: false,
            pages: null,
        })
        api.checkClaims.mockResolvedValue({
            claims: [claim('Led a team of 12', 6), claim('Cut costs by 40%', 11)],
            checked: 2,
            usage: null,
        })
        wrapper.unmount()
        wrapper = shallowMount(DocumentTabs, {
            props: { folder },
            global: {
                stubs: {
                    TabArea: {
                        setup: () => ({ id: `markdown:${PATH}` }),
                        template: '<slot name="body" :id="id" />',
                    },
                },
            },
        })
        await folder.tabs.open('markdown', PATH)
        await flushPromises()
        await vi.waitFor(() => expect(diff().exists()).toBe(true))
    })

    const diff = () => wrapper.findComponent(ProposalDiff)
    const buffer = () => folder.documents.find(PATH)!.model
    const marked = () =>
        monaco.editor
            .getModelMarkers({ resource: buffer().uri, owner: 'claim-check' })
            .map((m) => buffer().getValueInRange(m))

    async function check() {
        const panel = () => wrapper.findComponent(ResumeChatPanel)
        // Whether the chat is open is remembered, so another test may have opened it.
        if (!panel().exists()) {
            wrapper.findComponent(DocumentHeader).vm.$emit('toggleChat')
            await flushPromises()
        }
        await (panel().props('claimCheck') as ClaimCheck).run()
        await flushPromises()
    }

    it('hands them to the diff, and marks each in the editor as its edit is accepted', async () => {
        await check()
        expect(api.checkClaims.mock.calls[0][1].text).toBe(PROPOSAL)
        expect(diff().props('claims')).toMatchObject({ text: PROPOSAL })
        expect(marked()).toEqual([])

        const [first, second] = lineHunks(BUFFER, PROPOSAL)
        diff().vm.$emit('accept', second)
        await vi.waitFor(() => expect(marked()).toEqual(['Cut costs by 40%']))
        diff().vm.$emit('reject', first)
        await flushPromises()
        expect(diff().exists()).toBe(false)
        expect(marked()).toEqual(['Cut costs by 40%'])

        // Mod+Z takes the accepted edit back, and its claim with it.
        await buffer().undo()
        await vi.waitFor(() => expect(marked()).toEqual([]))
    })

    it('marks nothing in the editor when every edit is rejected', async () => {
        await check()
        wrapper.findComponent(ProposalBar).vm.$emit('rejectAll')
        await flushPromises()
        expect(diff().exists()).toBe(false)
        expect(marked()).toEqual([])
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
