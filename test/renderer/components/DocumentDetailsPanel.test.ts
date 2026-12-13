// The Details panel over a document's markdown (sc-412): its fields show and write
// the header and letter keys of the front matter, keeping every other line, and an
// edit undoes like typing.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { markRaw } from 'vue'
import { buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { default: DocumentDetailsPanel } =
    await import('../../../src/components/resume/DocumentDetailsPanel.vue')
const { replaceChanged } = await import('../../../src/composables/fileBuffer')
const { useUserStore } = await import('../../../src/store/user')

usePiniaPerTest()

const RESUME = [
    '---',
    'id: doc-1',
    'kind: resume',
    'name: Jane Doe',
    'email: jane@example.com',
    '# my look',
    'margin: 0.6in',
    'links:',
    '  - text: GitHub',
    '    url: https://github.com/jane',
    '  - https://jane.dev',
    '---',
    '',
    '# Jane',
    '',
].join('\n')

let doc: Monaco.editor.ITextModel
let wrapper: VueWrapper

async function mountPanel(content = RESUME, path = 'jobs/Acme/Resume') {
    doc.setValue(content)
    wrapper = mount(DocumentDetailsPanel, {
        props: { doc: { path, model: doc, replace: (text: string) => replaceChanged(doc, text) } },
        attachTo: document.body,
    })
    await flushPromises()
}

beforeEach(() => {
    // Raw, as openDocuments keeps them: a reactive Monaco model hangs the renderer.
    doc = markRaw(monaco.editor.createModel('', 'markdown'))
})

afterEach(() => {
    wrapper.unmount()
    doc.dispose()
})

const toggle = () => wrapper.find('button[aria-expanded]')
const isOpen = () => toggle().attributes('aria-expanded') === 'true'
async function openPanel() {
    if (!isOpen()) await toggle().trigger('click')
}
function field(label: string) {
    const found = wrapper.findAll('label').find((l) => l.text() === label)
    if (!found) throw new Error(`No field "${label}"`)
    return wrapper.find<HTMLInputElement>(`[id="${found.attributes('for')}"]`)
}
const byLabel = (label: string) => wrapper.find<HTMLInputElement>(`[aria-label="${label}"]`)
const button = (text: string) => {
    const found = wrapper.findAll('button').find((b) => b.text() === text)
    if (!found) throw new Error(`No button "${text}"`)
    return found
}

async function type(input: ReturnType<typeof field>, value: string) {
    await input.setValue(value)
    await input.trigger('focusout')
}

describe('open or shut (RES-321)', () => {
    it('starts shut on a document with its own name, showing the name and email', async () => {
        await mountPanel()

        expect(isOpen()).toBe(false)
        expect(wrapper.find('[data-test="summary"]').text()).toBe('Jane Doe · jane@example.com')
    })

    it('starts open with no name yet or a starter placeholder', async () => {
        await mountPanel('---\nkind: resume\nname: Your Name\n---\n')

        expect(isOpen()).toBe(true)
    })

    it("starts open on a cover letter still holding the starter's company", async () => {
        await mountPanel(
            '---\nkind: cover-letter\nname: Jane\nemail: jane@example.com\ncompany: Company Name\n---\n',
        )

        expect(isOpen()).toBe(true)
    })

    it('says so when shut with no name', async () => {
        await mountPanel('---\nkind: resume\n---\n')
        await toggle().trigger('click')

        expect(wrapper.find('[data-test="summary"]').text()).toBe('No name yet')
    })

    it("remembers the user's choice for the document by its id", async () => {
        await mountPanel()
        await toggle().trigger('click')
        wrapper.unmount()

        await mountPanel(RESUME, 'jobs/Acme/Renamed')

        expect(isOpen()).toBe(true)
    })

    it("stays open while the name typed in it fills the header's last gap", async () => {
        await mountPanel('---\nkind: resume\n---\n')
        await type(field('Name'), 'Jane')

        expect(isOpen()).toBe(true)
    })
})

describe('fields (RES-322, RES-323)', () => {
    beforeEach(async () => {
        await mountPanel()
        await openPanel()
    })

    it("shows the header's values", () => {
        expect(field('Name').element.value).toBe('Jane Doe')
        expect(field('Phone').element.value).toBe('')
        expect(byLabel('Link 1 label').element.value).toBe('GitHub')
        expect(byLabel('Link 2 url').element.value).toBe('https://jane.dev')
    })

    it('writes a value on leaving the field, keeping comments and other keys, and undoes in one step', async () => {
        await type(field('Phone'), '555-0100')

        expect(doc.getValue()).toContain('# my look\nmargin: 0.6in\n')
        expect(doc.getValue()).toContain('phone: 555-0100\n')
        void doc.undo()
        expect(doc.getValue()).toBe(RESUME)
    })

    it('quotes what YAML would misread and removes a key cleared', async () => {
        await type(field('Name'), 'Jane: Doe')
        await type(field('Email'), '')

        expect(doc.getValue()).toContain('name: "Jane: Doe"\n')
        expect(doc.getValue()).not.toContain('email:')
    })

    it('follows typing in the editor', async () => {
        doc.setValue(RESUME.replace('Jane Doe', 'Janet Doe'))
        await flushPromises()

        expect(field('Name').element.value).toBe('Janet Doe')
    })

    it('writes on Enter but keeps what is typed next when the file changes elsewhere', async () => {
        const name = field('Name')
        await name.trigger('focusin')
        await name.setValue('Jane Q')
        await name.trigger('keydown', { key: 'Enter' })
        expect(doc.getValue()).toContain('name: Jane Q\n')

        await name.setValue('Jane Q Doe')
        doc.setValue(doc.getValue().replace('margin: 0.6in', 'margin: 1in'))
        await flushPromises()

        expect(name.element.value).toBe('Jane Q Doe')
    })

    it('reorders and removes links', async () => {
        await wrapper.find('[aria-label="Move link 2 up"]').trigger('click')
        expect(doc.getValue()).toContain(
            'links:\n  - https://jane.dev\n  - text: GitHub\n    url: https://github.com/jane\n---',
        )

        await wrapper.find('[aria-label="Remove link 1"]').trigger('click')
        expect(doc.getValue()).toContain(
            'links:\n  - text: GitHub\n    url: https://github.com/jane\n---',
        )
        expect(wrapper.find('[aria-label="Move link 1 up"]').attributes('disabled')).toBeDefined()
    })

    it('keeps a new link out of the file until it has a url, saying so', async () => {
        await button('Add link').trigger('click')
        await type(byLabel('Link 3 label'), 'Blog')

        expect(doc.getValue()).toBe(RESUME)
        expect(wrapper.text()).toContain('Add a url, or this link is left out')

        await type(byLabel('Link 3 url'), 'https://blog.jane.dev')

        expect(doc.getValue()).toContain('  - text: Blog\n    url: https://blog.jane.dev\n---')
        expect(wrapper.text()).not.toContain('Add a url')
    })

    it('has no letter fields on a resume', () => {
        expect(wrapper.findAll('label').map((l) => l.text())).not.toContain('Recipient')
        expect(wrapper.text()).not.toContain('Address')
    })
})

describe('focus after a move or remove (RES-365)', () => {
    beforeEach(async () => {
        await mountPanel(RESUME.replace('---\n\n#', '  - https://blog.jane.dev\n---\n\n#'))
        await openPanel()
    })

    const focused = () => document.activeElement?.getAttribute('aria-label')
    async function press(label: string) {
        const target = byLabel(label)
        target.element.focus()
        await target.trigger('click')
        await flushPromises()
    }

    it('follows the moved link to the same button', async () => {
        await press('Move link 1 down')

        expect(byLabel('Link 2 url').element.value).toBe('https://github.com/jane')
        expect(focused()).toBe('Move link 2 down')
    })

    it('takes the other move button when the link reaches the end, where its own turns off', async () => {
        await press('Move link 2 up')
        expect(focused()).toBe('Move link 1 down')

        await press('Move link 2 down')
        expect(focused()).toBe('Move link 3 up')
    })

    it('goes to the link that took the place of the one removed', async () => {
        await press('Remove link 1')

        expect(byLabel('Link 1 url').element.value).toBe('https://jane.dev')
        expect(focused()).toBe('Remove link 1')
    })

    it('goes to the link before when the last is removed, and to "Add link" when none is left', async () => {
        await press('Remove link 3')
        expect(focused()).toBe('Remove link 2')

        await press('Remove link 2')
        await press('Remove link 1')
        expect(document.activeElement).toBe(button('Add link').element)
    })
})

describe('a cover letter (RES-324)', () => {
    const LETTER = '---\nkind: cover-letter\nname: Jane\nrecipient: Hiring Manager\n---\n\nDear\n'

    beforeEach(async () => {
        await mountPanel(LETTER, 'jobs/Acme/Cover Letter')
        await openPanel()
    })

    it('adds the date, recipient, title and company, the date empty meaning today', async () => {
        expect(field('Recipient').element.value).toBe('Hiring Manager')
        expect(field('Date').attributes('placeholder')).toBe("Today's date")

        await type(field('Recipient title'), 'Engineering Manager')
        await type(field('Company'), 'Acme')

        expect(doc.getValue()).toContain('recipient-title: Engineering Manager\ncompany: Acme\n')
    })

    it('writes address lines as a list', async () => {
        await button('Add address line').trigger('click')
        await type(byLabel('Address line 1'), '1 Main St')
        await button('Add address line').trigger('click')
        await type(byLabel('Address line 2'), 'Denver, CO')

        expect(doc.getValue()).toContain('address:\n  - 1 Main St\n  - Denver, CO\n---')

        await wrapper.find('[aria-label="Remove address line 1"]').trigger('click')
        expect(doc.getValue()).toContain('address:\n  - Denver, CO\n---')
    })
})

describe('focus after removing an address line (RES-366)', () => {
    const LETTER = [
        '---',
        'kind: cover-letter',
        'name: Jane',
        'address:',
        '  - 1 Main St',
        '  - Suite 2',
        '  - Denver, CO',
        '---',
        '',
    ].join('\n')

    beforeEach(async () => {
        await mountPanel(LETTER, 'jobs/Acme/Cover Letter')
        await openPanel()
    })

    const focused = () => document.activeElement?.getAttribute('aria-label')
    async function remove(n: number) {
        const target = byLabel(`Remove address line ${n}`)
        target.element.focus()
        await target.trigger('click')
        await flushPromises()
    }

    it('goes to the line that took its place, keeping each row its own input', async () => {
        const second = byLabel('Address line 2').element

        await remove(1)

        expect(byLabel('Address line 1').element).toBe(second)
        expect(second.value).toBe('Suite 2')
        expect(focused()).toBe('Remove address line 1')
    })

    it('goes to the line before when the last is removed, and to "Add address line" when none is left', async () => {
        await remove(3)
        expect(focused()).toBe('Remove address line 2')

        await remove(2)
        await remove(1)
        expect(document.activeElement).toBe(button('Add address line').element)
        expect(doc.getValue()).not.toContain('address:')
    })
})

describe('Fill details from Journal (RES-325)', () => {
    it('fills the header from the profile', async () => {
        useUserStore().user = buildUser({
            firstName: 'Jane',
            lastName: 'Roe',
            phone: '555-0199',
            links: [{ label: '', url: 'https://roe.dev' }],
        })
        await mountPanel()
        await openPanel()

        await button('Fill details from Journal').trigger('click')

        expect(doc.getValue()).toContain('name: Jane Roe\n')
        expect(doc.getValue()).toContain('phone: 555-0199\n')
        expect(doc.getValue()).toContain('links:\n  - https://roe.dev\n')
    })

    it('is disabled with an empty profile', async () => {
        useUserStore().user = buildUser({
            firstName: null,
            lastName: null,
            email: null,
            phone: null,
            location: null,
            links: [],
        })
        await mountPanel()
        await openPanel()

        expect(button('Fill details from Journal').attributes('disabled')).toBeDefined()
    })
})

describe('front matter that does not parse (RES-326)', () => {
    it('says what to fix and disables the fields', async () => {
        await mountPanel('---\nname: [oops\n---\n')
        await openPanel()

        expect(wrapper.find('[role="alert"]').text()).toBe(
            'Fix the settings block at the top of the document to edit its details.',
        )
        expect(field('Name').attributes('disabled')).toBeDefined()
    })
})
