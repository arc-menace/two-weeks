// A journal item's edit form (sc-724): Save writes the row as it is now with only the fields
// edited since the form opened, so an undo of a resume import that lands while it is open isn't
// written back over. Education stands in for every item on useDraftEditor. Main is faked through window.api.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import EducationItem from '../../../src/components/journal/EducationItem.vue'
import { useJournalStore } from '../../../src/store/journal'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildEducation } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi

beforeEach(() => {
    api = fakeApi()
    api.updateEducation.mockImplementation((input) => Promise.resolve(input as never))
})

// The item as the section renders it: from the store, so an undo reaches its props.
const Host = defineComponent(
    () => () => h(EducationItem, { education: useJournalStore().education[0] }),
)

async function open() {
    useJournalStore().education = [
        buildEducation({ id: 'edu', school: 'CU', degree: 'BS', gpa: '3.7' }),
    ]
    const wrapper = mount(Host)
    const edit = wrapper.findAll('button').find((b) => b.attributes('aria-label') === 'Edit')
    await edit?.trigger('click')
    return wrapper
}

/** The import's undo lands while the form is open. */
async function undoImport() {
    const store = useJournalStore()
    store.education = [{ ...store.education[0], gpa: null }]
    await flushPromises()
}

async function submit(wrapper: VueWrapper) {
    await wrapper.get('form').trigger('submit')
    await flushPromises()
}

describe('saving a journal item open across an undo', () => {
    it("keeps the undo's value when the form is untouched", async () => {
        const wrapper = await open()
        await undoImport()
        await submit(wrapper)
        expect(useJournalStore().education[0]).toMatchObject({ degree: 'BS', gpa: null })
    })

    it("writes the fields edited before the undo and keeps the undo's value for the rest", async () => {
        const wrapper = await open()
        await wrapper.get('#education-edu-degree').setValue('MS')
        await undoImport()
        await submit(wrapper)
        expect(api.updateEducation).toHaveBeenCalledOnce()
        expect(useJournalStore().education[0]).toMatchObject({ degree: 'MS', gpa: null })
    })
})
