// The bar for a template that changed since the document was copied (sc-157):
// copying a change edits the buffer, and "Mark as up to date" rewrites forkedFrom.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { markRaw } from 'vue'
import type { OpenDocument } from '../../../src/composables/openDocuments'
import type { TemplateChanges } from '../../../src/shared/templateChanges'
import { fakeApi, type FakeApi } from '../helpers/api'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { replaceChanged } = await import('../../../src/composables/fileBuffer')
const { default: TemplateChangesBanner } =
    await import('../../../src/components/resume/TemplateChangesBanner.vue')

beforeAll(() => {
    Object.assign(HTMLDialogElement.prototype, {
        showModal(this: HTMLDialogElement) {
            this.setAttribute('open', '')
        },
        close(this: HTMLDialogElement) {
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
        },
    })
})

const FORKED = `forkedFrom: tpl-1@${'a'.repeat(40)}`
const UP_TO_DATE = `tpl-1@${'b'.repeat(40)}`
const CONTENT = `---\nkind: resume\n# from Classic\n${FORKED}\n---\n\n# Jane\n\n## Skills\n\nVue\n`

function changes(overrides: Partial<TemplateChanges> = {}): TemplateChanges {
    return {
        templatePath: 'Classic',
        templateName: 'Classic',
        text: true,
        style: false,
        styleEdited: false,
        hunks: [
            {
                oldStart: 9,
                oldLines: 1,
                newStart: 9,
                newLines: 1,
                lines: ['-## Skills', '+## Tools'],
            },
            {
                oldStart: 9,
                oldLines: 1,
                newStart: 3,
                newLines: 2,
                lines: ['-## Gone', '+## Added'],
            },
        ],
        ...overrides,
    }
}

let api: FakeApi
let model: Monaco.editor.ITextModel
let wrapper: VueWrapper

async function mountBanner(found: TemplateChanges | null = changes(), dirty = false) {
    api.templateChanges.mockResolvedValue(found)
    const doc = {
        path: 'jobs/Acme/Resume',
        name: 'Resume',
        model,
        dirty,
        replace: (text: string) => replaceChanged(model, text),
    } as OpenDocument
    wrapper = mount(TemplateChangesBanner, {
        props: { doc, api },
    })
    await flushPromises()
}

beforeEach(() => {
    api = fakeApi()
    api.templateUpToDate.mockResolvedValue(UP_TO_DATE)
    // Raw, as openDocuments keeps it: a reactive Monaco model hangs the renderer.
    model = markRaw(monaco.editor.createModel(CONTENT, 'markdown'))
})

afterEach(() => {
    wrapper.unmount()
    model.dispose()
})

const bar = () => wrapper.find('[role="status"]')
const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!
const copyButtons = () => wrapper.findAll('li button')
const notes = () => wrapper.findAll('li span.flex-1').map((s) => s.text())

describe('the bar', () => {
    it('is hidden when the template has no changes', async () => {
        await mountBanner(null)
        expect(api.templateChanges).toHaveBeenCalledWith('jobs/Acme/Resume')
        expect(bar().exists()).toBe(false)
    })

    it('says the text has changed, with Review changes, and no count (sc-415)', async () => {
        await mountBanner()
        expect(bar().text()).toContain('The template “Classic” has changed since you made this.')
        expect(bar().text()).toContain('Its text has changed.')
        expect(bar().text()).not.toContain('Its style has changed.')
        expect(button('Review changes')).toBeDefined()
        expect(wrapper.findAll('button').some((b) => b.text() === 'Update style')).toBe(false)
    })
})

describe('a changed style (sc-415)', () => {
    async function mountStyle(props: Record<string, unknown> = {}, edited = false) {
        api.templateChanges.mockResolvedValue(
            changes({ text: false, style: true, styleEdited: edited, hunks: [] }),
        )
        const doc = { path: 'jobs/Acme/Resume', model, dirty: false } as OpenDocument
        wrapper = mount(TemplateChangesBanner, { props: { doc, api, ...props } })
        await flushPromises()
    }

    it('says so with Update style and no Review changes', async () => {
        await mountStyle()
        expect(bar().text()).toContain('Its style has changed.')
        expect(bar().text()).not.toContain('Its text has changed.')
        expect(wrapper.findAll('button').some((b) => b.text() === 'Review changes')).toBe(false)
        expect(button('Mark as up to date')).toBeDefined()
    })

    it('Update style asks the tabs to update, saying whether the copy edited its style', async () => {
        await mountStyle({}, true)
        await button('Update style').trigger('click')
        expect(wrapper.emitted('updateStyle')).toEqual([
            [{ templatePath: 'Classic', templateName: 'Classic', edited: true }],
        ])
    })

    it('is disabled with "Save your edits first" while the style has unsaved edits', async () => {
        await mountStyle({ styleDirty: true })
        expect(button('Update style').attributes('disabled')).toBeDefined()
        expect(button('Update style').attributes('title')).toBe('Save your edits first')
    })
})

describe('Review changes', () => {
    it('opens the list with a copy button per change', async () => {
        await mountBanner()
        await button('Review changes').trigger('click')
        expect(wrapper.find('dialog').attributes('open')).toBeDefined()
        expect(wrapper.find('h2').text()).toBe('Changes to “Classic”')
        expect(copyButtons().map((b) => b.text())).toEqual([
            'Copy to this resume',
            'Copy to this resume',
        ])
    })

    it('says "cover letter" for a cover letter', async () => {
        model.setValue(CONTENT.replace('kind: resume', 'kind: cover-letter'))
        await mountBanner()
        expect(copyButtons()[0].text()).toBe('Copy to this cover letter')
    })
})

describe('copying a change', () => {
    it('replaces the matched lines and says where', async () => {
        await mountBanner()
        await copyButtons()[0].trigger('click')
        expect(model.getValue()).toBe(CONTENT.replace('## Skills', '## Tools'))
        expect(notes()[0]).toBe('Copied at line 9.')
        expect(api.writeDocument).not.toHaveBeenCalled()
        expect(wrapper.emitted('save')).toBeUndefined()
    })

    it('adds the new lines below the settings block when the old ones are gone', async () => {
        await mountBanner()
        await copyButtons()[1].trigger('click')
        expect(model.getValue().split('\n')[5]).toBe('## Added')
        expect(notes()[1]).toBe(
            "These lines weren't found, so the new text was added at line 6. Move it where it belongs.",
        )
    })

    it('is one undoable edit', async () => {
        await mountBanner()
        await copyButtons()[0].trigger('click')
        void model.undo()
        expect(model.getValue()).toBe(CONTENT)
    })
})

describe('Mark as up to date', () => {
    it('rewrites forkedFrom, keeps the rest, saves and hides the bar', async () => {
        await mountBanner()
        await button('Mark as up to date').trigger('click')
        await flushPromises()
        expect(api.templateUpToDate).toHaveBeenCalledWith('jobs/Acme/Resume')
        expect(model.getValue()).toBe(CONTENT.replace(FORKED, `forkedFrom: ${UP_TO_DATE}`))
        expect(wrapper.emitted('save')).toEqual([[]])
        expect(bar().exists()).toBe(false)
    })

    it("doesn't save over unsaved edits", async () => {
        await mountBanner(changes(), true)
        await button('Mark as up to date').trigger('click')
        await flushPromises()
        expect(model.getValue()).toContain(`forkedFrom: ${UP_TO_DATE}`)
        expect(wrapper.emitted('save')).toBeUndefined()
        expect(bar().exists()).toBe(false)
    })

    it('says "Fix the settings block at the top of the document first." when forkedFrom can\'t be written', async () => {
        const broken = '---\nkind: [resume\n---\n\n# Jane\n'
        model.setValue(broken)
        await mountBanner()
        await button('Mark as up to date').trigger('click')
        await flushPromises()
        expect(bar().text()).toContain('Fix the settings block at the top of the document first.')
        expect(model.getValue()).toBe(broken)
        expect(wrapper.emitted('save')).toBeUndefined()
    })

    it('shows why the template could not be read', async () => {
        api.templateUpToDate.mockRejectedValue(
            new Error(
                "Error invoking remote method 'documents:templateUpToDate': Error: The template is gone.",
            ),
        )
        await mountBanner()
        await button('Mark as up to date').trigger('click')
        await flushPromises()
        expect(bar().text()).toContain('The template is gone.')
        expect(model.getValue()).toBe(CONTENT)
    })
})
