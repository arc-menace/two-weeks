// Restoring a document deleted in the history (sc-156): lists them, restores one
// and closes, or keeps the error in view.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import RestoreDeletedDialog from '../../../src/components/resume/RestoreDeletedDialog.vue'
import type { DeletedDocument, DocumentFile } from '../../../src/shared/documents'
import { fakeApi, type FakeApi } from '../helpers/api'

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

const DELETED: DeletedDocument[] = [
    { path: 'jobs/Acme/Resume', oid: 'a'.repeat(40), deleted: new Date('2026-10-02T15:30:00') },
    { path: 'Old cover letter', oid: 'b'.repeat(40), deleted: new Date('2026-10-01T09:05:00') },
]

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    wrapper = mount(RestoreDeletedDialog, {
        props: { api },
    })
})

afterEach(() => wrapper.unmount())

async function open(found: DeletedDocument[] = DELETED) {
    api.deletedDocuments.mockResolvedValue(found)
    await (wrapper.vm as unknown as { open: () => Promise<void> }).open()
    await flushPromises()
}

const isOpen = () => wrapper.find('dialog').attributes('open') !== undefined
const restoreButtons = () => wrapper.findAll('li button')
const alerts = () => wrapper.findAll('[role="alert"]').map((a) => a.text())

describe('opening', () => {
    it('lists each deleted document with when it was deleted', async () => {
        await open()
        expect(isOpen()).toBe(true)
        expect(wrapper.find('h2').text()).toBe('Restore a deleted document')
        const rows = wrapper.findAll('li')
        expect(rows.map((r) => r.find('[title]').text())).toEqual([
            'jobs/Acme/Resume',
            'Old cover letter',
        ])
        expect(rows[0].text()).toContain('Deleted ')
    })

    it('says so when nothing was deleted', async () => {
        await open([])
        expect(wrapper.text()).toContain('No deleted documents in the history.')
        expect(wrapper.findAll('li')).toHaveLength(0)
    })

    it('shows why the history could not be read', async () => {
        api.deletedDocuments.mockRejectedValue(new Error('not a git repository'))
        await (wrapper.vm as unknown as { open: () => Promise<void> }).open()
        await flushPromises()
        expect(alerts()).toEqual(['not a git repository'])
    })
})

describe('Restore', () => {
    const FILE = { path: 'Old cover letter' } as DocumentFile

    it('restores that document, emits it and closes', async () => {
        api.restoreDeletedDocument.mockResolvedValue(FILE)
        await open()
        await restoreButtons()[1].trigger('click')
        await flushPromises()
        expect(api.restoreDeletedDocument).toHaveBeenCalledWith('Old cover letter', 'b'.repeat(40))
        expect(wrapper.emitted('restored')).toEqual([[FILE]])
        expect(isOpen()).toBe(false)
    })

    it('keeps the error in view and stays open', async () => {
        api.restoreDeletedDocument.mockRejectedValue(
            new Error(
                "Error invoking remote method 'documents:restoreDeleted': Error: Couldn't restore jobs/Acme/Resume: something with that name is already there",
            ),
        )
        await open()
        await restoreButtons()[0].trigger('click')
        await flushPromises()
        expect(alerts()).toEqual([
            "Couldn't restore jobs/Acme/Resume: something with that name is already there",
        ])
        expect(isOpen()).toBe(true)
        expect(wrapper.emitted('restored')).toBeUndefined()
        expect(restoreButtons()[0].attributes('disabled')).toBeUndefined()
    })
})
