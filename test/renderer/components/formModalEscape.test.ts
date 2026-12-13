// Escape on a form modal (A11Y-31, sc-659): an unchanged form closes at once, a changed one asks
// "Discard changes?", and a save in flight keeps it open. Run against every form modal.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Component } from 'vue'
import NewApplicationModal from '../../../src/components/application/NewApplicationModal.vue'
import CompanyLocationModal from '../../../src/components/company/CompanyLocationModal.vue'
import ContactModal from '../../../src/components/company/ContactModal.vue'
import NewCompanyModal from '../../../src/components/company/NewCompanyModal.vue'
import JobSearchActivityDialog from '../../../src/components/home/JobSearchActivityDialog.vue'
import { useJournalStore } from '../../../src/store/journal'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildContact } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeAll(() => {
    // jsdom has no modal dialogs.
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

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
})

afterEach(() => wrapper.unmount())

type Modal = {
    name: string
    open: () => Promise<VueWrapper>
    /** A field to type into. */
    field: string
}

const byModel =
    (component: Component, props: Record<string, unknown> = {}) =>
    async () => {
        const w = mount(component, { props: { modelValue: false, ...props } }) as VueWrapper
        await w.setProps({ modelValue: true })
        return w
    }

const MODALS: Modal[] = [
    {
        name: 'Add an application',
        open: byModel(NewApplicationModal),
        field: '#new-application-title',
    },
    { name: 'Add company', open: byModel(NewCompanyModal), field: '#new-company-name' },
    {
        name: 'new contact',
        open: byModel(ContactModal, { contactId: null }),
        field: '#contact-first',
    },
    {
        name: 'new location',
        open: byModel(CompanyLocationModal, { companyId: 'acme', locationId: null }),
        field: '#company-location-address',
    },
    {
        name: 'activity',
        open: async () => {
            const w = mount(JobSearchActivityDialog, {
                props: { jobSearchId: 'search', now: new Date(2026, 0, 5) },
            })
            ;(w.vm as unknown as { open: () => void }).open()
            await flushPromises()
            return w
        },
        field: '#job-search-activity-name',
    },
]

const outer = () => wrapper.findAll('dialog')[0]
// ConfirmDialog sits last inside the modal, after any select's own.
const confirmDialog = () => wrapper.findAll('dialog').at(-1)!
const confirmButton = (label: string) =>
    confirmDialog()
        .findAll('button')
        .find((b) => b.text() === label)!

/** Escape from a field; true when nothing held the dialog's own close back. */
async function pressEscape(from: string) {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    wrapper.find(from).element.dispatchEvent(event)
    await flushPromises()
    return !event.defaultPrevented
}

describe.each(MODALS)('$name', ({ open, field }) => {
    beforeEach(async () => {
        wrapper = await open()
    })

    it('closes an unchanged form without asking', async () => {
        expect(await pressEscape(field)).toBe(true)
        expect(confirmDialog().attributes('open')).toBeUndefined()
    })

    it('asks before dropping a change; Keep editing keeps it, Discard closes', async () => {
        await wrapper.find(field).setValue('Typed')
        expect(await pressEscape(field)).toBe(false)
        expect(confirmDialog().attributes('open')).toBeDefined()

        await confirmButton('Keep editing').trigger('click')
        await flushPromises()
        expect(outer().attributes('open')).toBeDefined()
        expect((wrapper.find(field).element as HTMLInputElement).value).toBe('Typed')

        // Asks again: a second round can't close it either.
        expect(await pressEscape(field)).toBe(false)
        await confirmButton('Discard').trigger('click')
        await flushPromises()
        expect(outer().attributes('open')).toBeUndefined()
    })
})

describe('an edit', () => {
    it("isn't a change when only the row changed from outside", async () => {
        const contact = buildContact({ id: 'jane' })
        useJournalStore().contacts = [contact]
        wrapper = await byModel(ContactModal, { contactId: 'jane' })()

        useJournalStore().contacts = [{ ...contact, jobTitle: 'Recruiter' }]
        await flushPromises()
        expect(await pressEscape('#contact-first')).toBe(true)
    })
})

describe('Escape meant for something inside', () => {
    beforeEach(async () => {
        wrapper = await byModel(NewCompanyModal)()
        await wrapper.find('#new-company-name').setValue('Hooli')
    })

    it('is left to the nested confirm dialog', async () => {
        await pressEscape('#new-company-name')
        const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        })
        confirmDialog().find('button').element.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(false)
    })

    it('is left to a picker that already handled it', async () => {
        const event = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        })
        event.preventDefault()
        wrapper.find('#new-company-name').element.dispatchEvent(event)
        await flushPromises()
        expect(confirmDialog().attributes('open')).toBeUndefined()
    })
})

describe('a save in flight', () => {
    it('keeps the modal open without asking', async () => {
        api.createCompany.mockImplementation(() => new Promise(() => {}))
        wrapper = await byModel(NewCompanyModal)()
        await wrapper.find('#new-company-name').setValue('Hooli')
        await wrapper.find('form').trigger('submit')
        await flushPromises()

        expect(await pressEscape('#new-company-name')).toBe(false)
        expect(confirmDialog().attributes('open')).toBeUndefined()
    })
})
