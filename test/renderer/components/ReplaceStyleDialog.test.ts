// "Copy style from…" (sc-318, sc-413): the other templates of the document's kind,
// resolving to the picked path or null.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import ReplaceStyleDialog from '../../../src/components/resume/ReplaceStyleDialog.vue'
import type { ReplaceStyleRequest } from '../../../src/components/resume/replaceStyleRequest'
import type { DocumentEntry } from '../../../src/shared/documents'
import { useDocumentStore } from '../../../src/store/documents'
import { usePiniaPerTest } from '../helpers/pinia'

const styleThumbnail = vi.hoisted(() =>
    vi.fn((_path: string, _template: string) => Promise.resolve<string | null>(null)),
)
vi.mock('../../../src/composables/templateThumbnails', () => ({
    templateThumbnail: () => Promise.resolve(null),
    styleThumbnail,
}))

usePiniaPerTest()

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

function entry(path: string, overrides: Partial<DocumentEntry> = {}): DocumentEntry {
    return {
        path,
        name: path,
        type: 'document',
        id: null,
        kind: 'resume',
        template: 'template',
        templateName: null,
        modified: new Date(),
        ...overrides,
    }
}

const ENTRIES = [
    entry('Classic', { template: 'default' }),
    entry('Sans'),
    entry('Letter', { kind: 'cover-letter' }),
    entry('jobs/Acme/Resume', { name: 'Resume', template: null }),
]

const RESUME: ReplaceStyleRequest = { path: 'Sans', kind: 'resume', styleName: 'style.typ' }

let wrapper: VueWrapper

beforeEach(() => {
    useDocumentStore().entries = ENTRIES
    wrapper = mount(ReplaceStyleDialog)
})

afterEach(() => wrapper.unmount())

/** Opens the dialog; `answer` is what `ask` resolves to. */
async function ask(request: ReplaceStyleRequest = RESUME) {
    const answer = (
        wrapper.vm as unknown as {
            ask: (r: ReplaceStyleRequest) => Promise<{ source: string; clear: boolean } | null>
        }
    ).ask(request)
    await flushPromises()
    return { answer }
}

const isOpen = () => wrapper.find('dialog').attributes('open') !== undefined
const options = () => wrapper.findAll('[role="radio"]').map((r) => r.attributes('title'))
const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!

describe('the picker', () => {
    it('lists only the other templates of the same kind', async () => {
        await ask()
        expect(isOpen()).toBe(true)
        expect(wrapper.find('#replace-style-title').text()).toBe('Copy style')
        expect(wrapper.text()).toContain('Copy the style of')
        expect(options()).toEqual(['Classic'])
        expect(wrapper.text()).toContain('“Sans” takes the style of Classic.')
        expect(wrapper.text()).toContain('Its style.typ is replaced')
    })

    it('says so when there is no other template', async () => {
        useDocumentStore().entries = [entry('Sans')]
        await ask()
        expect(options()).toEqual([])
        expect(wrapper.text()).toContain('There is no other resume template.')
        expect(button('Copy style').attributes('disabled')).toBeDefined()
    })

    it('names the cover letter kind when there is none', async () => {
        await ask({ path: 'Letter', kind: 'cover-letter', styleName: 'style.typ' })
        expect(wrapper.text()).toContain('There is no other cover letter template.')
    })
})

describe('answering', () => {
    beforeEach(() => {
        useDocumentStore().entries = [...ENTRIES, entry('Modern')]
    })

    it('Replace resolves to the picked template and closes', async () => {
        const { answer } = await ask()
        await wrapper.findAll('[role="radio"]')[1].trigger('click')
        await wrapper.find('form').trigger('submit')

        await expect(answer).resolves.toEqual({ source: 'Modern', clear: false })
        expect(isOpen()).toBe(false)
    })

    it('says the settings still apply, and resolves with clear when checked (sc-413)', async () => {
        const { answer } = await ask()
        expect(wrapper.text()).toContain('which still apply to the new style')
        const box = wrapper.find<HTMLInputElement>('input[type="checkbox"]')
        expect(box.element.checked).toBe(false)
        await box.setValue(true)
        await wrapper.find('form').trigger('submit')
        await expect(answer).resolves.toEqual({ source: 'Classic', clear: true })
    })

    it('starts unchecked on the next ask', async () => {
        await ask()
        await wrapper.find('input[type="checkbox"]').setValue(true)
        await ask()
        expect(wrapper.find<HTMLInputElement>('input[type="checkbox"]').element.checked).toBe(false)
    })

    it("renders the document in each style again on every ask, so it shows what's saved now", async () => {
        styleThumbnail.mockClear()
        await ask()
        await ask()
        expect(styleThumbnail.mock.calls.filter((c) => c[1] === 'Classic')).toHaveLength(2)
    })

    it('Cancel resolves null', async () => {
        const { answer } = await ask()
        await button('Cancel').trigger('click')

        await expect(answer).resolves.toBeNull()
        expect(isOpen()).toBe(false)
    })

    it('Escape resolves null', async () => {
        const { answer } = await ask()
        // Escape closes a modal dialog natively.
        ;(wrapper.find('dialog').element as HTMLDialogElement).close()

        await expect(answer).resolves.toBeNull()
    })

    it('a second ask resolves the first null', async () => {
        const { answer: first } = await ask()
        const { answer: second } = await ask()

        await expect(first).resolves.toBeNull()
        await wrapper.find('form').trigger('submit')
        await expect(second).resolves.toEqual({ source: 'Classic', clear: false })
    })
})
