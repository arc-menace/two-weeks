// The journal's notes form (sc-652): Save on an untouched draft writes nothing, so
// notes an undo changed while it was open aren't put back. Main is faked through window.api.
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import NotesSection from '../../../src/components/journal/NotesSection.vue'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, savedUserPatch, type FakeApi } from '../helpers/api'
import { buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi

beforeEach(() => {
    api = fakeApi()
    api.updateUser.mockImplementation(savedUserPatch)
})

async function openNotes() {
    useUserStore().user = buildUser({ journalNotes: 'Imported.' })
    const wrapper = mount(NotesSection)
    const edit = wrapper.findAll('button').find((b) => b.attributes('aria-label') === 'Edit notes')
    await edit?.trigger('click')
    // An undo lands while the form is open.
    useUserStore().user = buildUser({ journalNotes: 'Mine.' })
    return wrapper
}

describe('saving the notes', () => {
    it('writes nothing when the draft is untouched', async () => {
        const wrapper = await openNotes()
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(api.updateUser).not.toHaveBeenCalled()
        expect(useUserStore().user?.journalNotes).toBe('Mine.')
        expect(wrapper.find('form').exists()).toBe(false)
    })

    it('writes an edited draft', async () => {
        const wrapper = await openNotes()
        await wrapper.get('textarea').setValue('Edited.')
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(useUserStore().user?.journalNotes).toBe('Edited.')
    })
})
