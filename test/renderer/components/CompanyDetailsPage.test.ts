// The company page: its Applications section as a heading list (sc-691), its form under a change from
// outside the window (sc-454), and the logo's edit modal.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import CompanyDetailsPage from '../../../src/pages/CompanyDetailsPage.vue'
import type { Company } from '../../../src/models'
import { fakeApi } from '../helpers/api'
import { seedApplicationTrackers } from '../helpers/applications'
import { buildApplicationTracker, buildCompany, buildJobListing } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { useCompanyStore } from '../../../src/store/companies'

const route = vi.hoisted(() => ({ params: { id: '' } }))
vi.mock('vue-router', () => ({
    useRoute: () => route,
    useRouter: () => ({ push: vi.fn() }),
    onBeforeRouteLeave: vi.fn(),
    onBeforeRouteUpdate: vi.fn(),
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

// Only the Applications section is under test; the rest of the page has its own suites.
const STUBS = {
    CompanyLocations: true,
    CompanyContacts: true,
    CompanyProfile: true,
    CompanyResearchStatus: true,
    DeleteCompanyDialog: true,
    ResearchReviewModal: true,
    MarkdownField: true,
    CompanyLogo: true,
}

let company: Company
let wrapper: VueWrapper

beforeEach(() => {
    fakeApi()
    company = buildCompany({ name: 'Acme' })
    route.params.id = company.id
})

afterEach(() => wrapper.unmount())

async function mountWith(searchIds: string[]) {
    seedApplicationTrackers(
        searchIds.map((jobSearchId, i) =>
            buildApplicationTracker({
                jobSearchId,
                jobListing: buildJobListing({ jobTitle: `Job ${i}`, company }),
            }),
        ),
    )
    wrapper = mount(CompanyDetailsPage, { global: { stubs: STUBS } })
    await flushPromises()
}

/** Each heading's tag and text, in page order, from the Applications section. */
const headings = () =>
    wrapper
        .find('section')
        .findAll('h2, h3, h4')
        .map((h) => `${h.element.tagName} ${h.text()}`)

describe('the Applications section', () => {
    // covers A11Y-28
    it("nests each search's cards under its search name when there are two or more", async () => {
        await mountWith(['search-a', 'search-b'])
        const list = headings()
        expect(list.filter((h) => h.startsWith('H3'))).toHaveLength(2)
        expect(list.filter((h) => h.startsWith('H4')).map((h) => h.slice(3))).toEqual(
            expect.arrayContaining(['Job 0', 'Job 1']),
        )
        // Each search's h3 comes straight before its own card.
        expect(list.map((h) => h.slice(0, 2))).toEqual(['H2', 'H3', 'H4', 'H3', 'H4'])
    })

    // covers A11Y-28
    it('keeps card titles at h3 with one search, which gets no heading', async () => {
        await mountWith(['search-a', 'search-a'])
        expect(headings().map((h) => h.slice(0, 2))).toEqual(['H2', 'H3', 'H3'])
        expect(wrapper.find('section').findAll('h4')).toHaveLength(0)
    })
})

describe('the form under a change from outside the window', () => {
    /** The company as the store holds it after the CLI changed it and the window re-read it. */
    async function changeOutside(fields: Partial<Company>) {
        const store = useCompanyStore()
        const current = store.companies.find((c) => c.id === company.id)!
        store.replaceCompany({ ...current, ...fields })
        await flushPromises()
    }

    const bar = () => wrapper.find('[role="status"]')
    const field = (id: string) => wrapper.find<HTMLInputElement>(`#${id}`)

    beforeEach(() => mountWith(['search-a']))

    it('follows into an untouched form', async () => {
        await changeOutside({ name: 'Acme Corp' })
        expect(field('company-name').element.value).toBe('Acme Corp')
        expect(bar().exists()).toBe(false)
    })

    it('keeps edits and shows the bar, whose Reload drops them', async () => {
        await field('company-url').setValue('mine.example')
        await changeOutside({ name: 'Acme Corp' })
        expect(field('company-name').element.value).toBe('Acme')
        expect(bar().text()).toContain(
            'Changed outside the app. Save keeps your edits on top of it; Reload drops them.',
        )

        await bar().find('button').trigger('click')
        expect(field('company-name').element.value).toBe('Acme Corp')
        expect(field('company-url').element.value).toBe(company.url ?? '')
        expect(bar().exists()).toBe(false)
    })

    // covers CO-42. Enter submits without leaving the field, so the save formats too.
    it('saves the phone formatted, and a cleared one as none', async () => {
        const update = vi.mocked(window.api.updateCompany)
        update.mockImplementation((input) => Promise.resolve({ ...company, ...input }))
        for (const [typed, phone] of [
            ['3035550100', '(303) 555-0100'],
            ['', null],
        ] as const) {
            await field('company-phone').setValue(typed)
            await wrapper.find('#company-form').trigger('submit')
            await flushPromises()
            expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ phone }))
        }
    })

    it('saves the edits on top of the outside change', async () => {
        const update = vi.mocked(window.api.updateCompany)
        update.mockImplementation((input) => Promise.resolve({ ...company, ...input }))
        await field('company-url').setValue('mine.example')
        await changeOutside({ name: 'Acme Corp' })
        await wrapper.find('#company-form').trigger('submit')
        await flushPromises()
        expect(update).toHaveBeenCalledWith(
            expect.objectContaining({ name: 'Acme Corp', url: 'mine.example' }),
        )
    })
})

describe('the logo', () => {
    const editButton = () => wrapper.find('button[aria-label="Edit logo"]')
    const dialog = () => wrapper.find<HTMLDialogElement>('dialog[aria-label="Logo"]')
    const button = (name: string) =>
        dialog()
            .findAll('button')
            .find((b) => b.text() === name || b.attributes('aria-label') === name)!
    const shownSrc = () => dialog().find('img').attributes('src')
    const DRAFT = { token: 'token-1', src: 'data:image/png;base64,AAAA', source: 'user' as const }

    async function open() {
        await editButton().trigger('click')
        await flushPromises()
    }

    async function select() {
        vi.mocked(window.api.pickCompanyLogo).mockResolvedValue(DRAFT)
        await button('Select').trigger('click')
        await flushPromises()
    }

    beforeEach(() => mountWith(['search-a']))

    // covers CO-39
    it('opens from the pencil with its controls, and Done with no change writes nothing', async () => {
        expect(dialog().element.open).toBe(false)
        await open()
        expect(dialog().element.open).toBe(true)
        // Its discard prompt has the only heading inside it.
        expect(
            dialog()
                .findAll('h2')
                .map((h) => h.text()),
        ).not.toContain('Logo')
        expect(button('Find logo')).toBeDefined()
        expect(button('Select')).toBeDefined()
        expect(dialog().text()).toContain('Drop an image here')

        await button('Done').trigger('click')
        expect(dialog().element.open).toBe(false)
        expect(window.api.saveCompanyLogo).not.toHaveBeenCalled()
        expect(window.api.clearCompanyLogo).not.toHaveBeenCalled()
    })

    // covers CO-40
    it('shows a selected image, and Cancel closes without saving it', async () => {
        await open()
        await select()
        expect(shownSrc()).toBe(DRAFT.src)
        expect(dialog().text()).toContain('Using an image you chose.')

        await button('Cancel').trigger('click')
        expect(dialog().element.open).toBe(false)
        expect(window.api.saveCompanyLogo).not.toHaveBeenCalled()

        await open()
        expect(dialog().find('img').exists()).toBe(false)
    })

    // covers CO-40
    it('saves the shown image on Done', async () => {
        vi.mocked(window.api.saveCompanyLogo).mockResolvedValue({
            ...company,
            logoFileName: 'saved.png',
        })
        await open()
        await select()
        await button('Done').trigger('click')
        await flushPromises()

        expect(window.api.saveCompanyLogo).toHaveBeenCalledWith(company.id, DRAFT.token)
        expect(dialog().element.open).toBe(false)
    })

    // covers CO-40
    it('removes the saved logo only on Done', async () => {
        const store = useCompanyStore()
        store.replaceCompany({ ...company, logoFileName: 'saved.png', logoSource: 'user' })
        vi.mocked(window.api.clearCompanyLogo).mockResolvedValue(company)
        await flushPromises()
        await open()

        await button('Remove').trigger('click')
        expect(dialog().find('img').exists()).toBe(false)
        expect(window.api.clearCompanyLogo).not.toHaveBeenCalled()

        await button('Done').trigger('click')
        await flushPromises()
        expect(window.api.clearCompanyLogo).toHaveBeenCalledWith(company.id)
    })

    // covers CO-41
    it('holds an image dropped on the drop zone', async () => {
        vi.mocked(window.api.dropCompanyLogo).mockResolvedValue(DRAFT)
        await open()
        const file = new File([new Uint8Array([1, 2, 3])], 'logo.png', { type: 'image/png' })
        const drop = new Event('drop', { bubbles: true, cancelable: true })
        Object.defineProperty(drop, 'dataTransfer', { value: { files: [file] } })
        wrapper.find('[data-testid="logo-drop-zone"]').element.dispatchEvent(drop)
        await flushPromises()

        expect(window.api.dropCompanyLogo).toHaveBeenCalledWith(
            company.id,
            new Uint8Array([1, 2, 3]),
        )
        expect(shownSrc()).toBe(DRAFT.src)
    })

    // covers CO-39, CO-7
    it('marks the logo busy while a new website is looked up, without opening the modal', async () => {
        let finish!: (c: Company) => void
        vi.mocked(window.api.updateCompany).mockImplementation((input) =>
            Promise.resolve({ ...company, ...input }),
        )
        vi.mocked(window.api.resolveCompanyLogo).mockImplementation(
            () => new Promise((resolve) => (finish = resolve)),
        )
        await wrapper.find('#company-url').setValue('new.example')
        await wrapper.find('#company-form').trigger('submit')
        await flushPromises()

        expect(window.api.resolveCompanyLogo).toHaveBeenCalledWith(company.id)
        expect(editButton().attributes('aria-busy')).toBe('true')
        expect(dialog().element.open).toBe(false)

        finish({ ...company, url: 'new.example' })
        await flushPromises()
        expect(editButton().attributes('aria-busy')).toBeUndefined()
    })
})
