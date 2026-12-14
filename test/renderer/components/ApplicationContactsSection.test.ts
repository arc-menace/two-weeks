// The add flow tells main whether it made the person it links, for usage (sc-750).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { computed, defineComponent, h } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ApplicationContactsSection from '../../../src/components/application/ApplicationContactsSection.vue'
import { useApplicationStore } from '../../../src/store/applications'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildApplicationTracker, buildContact } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

usePiniaPerTest()

// The picker's own search isn't under test: these buttons stand in for typing a new name or picking one.
const SearchPicker = defineComponent({
    emits: ['update:modelValue', 'create'],
    setup(_, { emit }) {
        return () =>
            h('div', [
                h('button', { class: 'create', onClick: () => emit('create', 'Ada Lovelace') }),
                h('button', { class: 'pick', onClick: () => emit('update:modelValue', 'old') }),
            ])
    },
})

const STUBS = {
    PaneSection: { template: '<section><slot /><slot name="actions" /></section>' },
    SearchPicker,
    RelationshipField: true,
    ContactModal: true,
}

const Host = defineComponent(() => {
    const tracker = computed(() => useApplicationStore().trackerById.get('tracker')!)
    return () => h(ApplicationContactsSection, { tracker: tracker.value })
})

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    const tracker = buildApplicationTracker({ id: 'tracker' })
    seedApplicationTrackers([tracker])
    api.createContact.mockResolvedValue('new')
    api.getAllContacts.mockResolvedValue([buildContact({ id: 'new' }), buildContact({ id: 'old' })])
    api.createApplicationContact.mockResolvedValue('link')
    api.getApplicationTracker.mockResolvedValue(tracker)
    wrapper = mount(Host, { global: { stubs: STUBS } })
})

afterEach(() => wrapper.unmount())

const clickAdd = () =>
    wrapper
        .findAll('button')
        .find((b) => b.text() === 'Add')!
        .trigger('click')

async function addWith(...steps: ('create' | 'pick')[]) {
    await clickAdd()
    for (const step of steps) {
        await wrapper.find(`button.${step}`).trigger('click')
        await flushPromises()
    }
    await clickAdd()
    await flushPromises()
}

const sentCreated = () => api.createApplicationContact.mock.calls[0][0].createdContact

describe('adding a person to an application', () => {
    it('says it made the contact when the name typed made one', async () => {
        await addWith('create')
        expect(sentCreated()).toBe(true)
    })

    it('says it made none for someone picked from the journal', async () => {
        await addWith('pick')
        expect(sentCreated()).toBe(false)
    })

    it('says it made none when someone else is picked after making a person', async () => {
        await addWith('create', 'pick')
        expect(sentCreated()).toBe(false)
    })
})
