// "New resume" for an application (sc-257, sc-303): a template picked by its
// first page, or a copy of another application's document from the select.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import NewApplicationDocumentDialog from '../../../src/components/resume/NewApplicationDocumentDialog.vue'
import type { DocumentEntry } from '../../../src/shared/documents'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationDocument,
    buildApplicationTracker,
    buildCompany,
    buildJobListing,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

vi.mock('../../../src/composables/templateThumbnails', () => ({
    templateThumbnail: () => Promise.resolve(null),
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
        template: null,
        templateName: null,
        modified: new Date(),
        ...overrides,
    }
}

const CLASSIC = entry('Classic', { template: 'default' })
const SANS = entry('Sans', { template: 'template' })
const ACME_RESUME = entry('Acme/Resume', { name: 'Resume', id: 'acme-resume' })

const TRACKER = buildApplicationTracker({
    id: 'tracker',
    jobListing: buildJobListing({ jobTitle: 'Engineer', company: buildCompany({ name: 'Hooli' }) }),
})
const ACME = buildApplicationTracker({
    jobListing: buildJobListing({ jobTitle: 'Developer', company: buildCompany({ name: 'Acme' }) }),
    documents: [buildApplicationDocument({ fileName: null, documentId: 'acme-resume' })],
})

let api: FakeApi
let wrapper: VueWrapper

async function openDialog(entries: DocumentEntry[]) {
    api.indexDocuments.mockResolvedValue(entries)
    seedApplicationTrackers([TRACKER, ACME])
    wrapper = mount(NewApplicationDocumentDialog, {
        props: { tracker: TRACKER, kind: 'resume', modelValue: false },
    })
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
}

beforeEach(() => {
    api = fakeApi()
})

afterEach(() => wrapper.unmount())

const checked = () =>
    wrapper.findAll('[role="radio"]').map((r) => r.attributes('aria-checked') === 'true')
const select = () => wrapper.find('#new-application-document-copy')
const selectLabel = () => wrapper.find('#new-application-document-copy-label').text()

async function chooseCopy(label: string) {
    await select().trigger('click')
    const option = wrapper.findAll('[role="option"]').find((o) => o.text() === label)!
    await option.trigger('mousedown')
}

describe('with templates', () => {
    beforeEach(() => openDialog([SANS, CLASSIC, ACME_RESUME]))

    it('starts on the default template with the copy select at "None, use the template"', () => {
        expect(checked()).toEqual([true, false])
        expect(selectLabel()).toBe("Or copy another application's resume")
        expect(select().text()).toBe('None, use the template')
    })

    it('lists other applications\' documents after "None, use the template"', async () => {
        await select().trigger('click')
        expect(wrapper.findAll('[role="option"]').map((o) => o.text())).toEqual([
            'None, use the template',
            'Acme - Developer: Resume',
        ])
    })

    it('deselects the template when a copy is picked', async () => {
        await chooseCopy('Acme - Developer: Resume')
        expect(checked()).toEqual([false, false])
        expect(select().text()).toBe('Acme - Developer: Resume')
    })

    it('restores the default template on "None, use the template"', async () => {
        await wrapper.findAll('[role="radio"]')[1].trigger('click')
        await chooseCopy('Acme - Developer: Resume')
        await chooseCopy('None, use the template')
        expect(checked()).toEqual([true, false])
    })

    it('resets the select when a template is picked after a copy', async () => {
        await chooseCopy('Acme - Developer: Resume')
        await wrapper.findAll('[role="radio"]')[1].trigger('click')
        expect(checked()).toEqual([false, true])
        expect(select().text()).toBe('None, use the template')
    })
})

describe('with no templates', () => {
    beforeEach(() => openDialog([ACME_RESUME]))

    it('labels the select "Start from" and starts on the first copy', () => {
        expect(wrapper.find('[role="radiogroup"]').exists()).toBe(false)
        expect(selectLabel()).toBe('Start from')
        expect(select().text()).toBe('Acme - Developer: Resume')
    })

    it('offers no "None, use the template"', async () => {
        await select().trigger('click')
        expect(wrapper.findAll('[role="option"]').map((o) => o.text())).toEqual([
            'Acme - Developer: Resume',
        ])
    })

    it('says there is no resume template', () => {
        expect(wrapper.find('[role="alert"]').text()).toBe(
            'There is no resume template. Create one on the Documents page.',
        )
    })
})
