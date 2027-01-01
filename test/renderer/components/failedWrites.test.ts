// A control that writes as it changes says so when the write fails, and shows what is saved again (sc-184).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, type Component } from 'vue'

import FailureNotice from '../../../src/components/layout/FailureNotice.vue'
import JobSearchMenu from '../../../src/components/layout/JobSearchMenu.vue'
import JournalTagInput from '../../../src/components/journal/JournalTagInput.vue'
import CalendarSettings from '../../../src/components/settings/CalendarSettings.vue'
import LanguageSetting from '../../../src/components/settings/LanguageSetting.vue'
import LocalAiSettings from '../../../src/components/settings/LocalAiSettings.vue'
import PayTargetSettings from '../../../src/components/settings/PayTargetSettings.vue'
import ThemeSetting from '../../../src/components/settings/ThemeSetting.vue'
import SelectField from '../../../src/components/ui/SelectField.vue'
import TagInput from '../../../src/components/ui/TagInput.vue'
import { failureNotice, showIfFailed } from '../../../src/composables/failureNotice'
import { reloadPage } from '../../../src/composables/reloadPage'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useJournalStore } from '../../../src/store/journal'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildAiProvider, buildDeviceSettings, buildJobSearch, buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

vi.mock('../../../src/composables/reloadPage', () => ({ reloadPage: vi.fn() }))

usePiniaPerTest()

const SAID = "Your change wasn't saved: The disk is full."

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    failureNotice.value = null
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api = fakeApi()
    const full = () => Promise.reject(new Error('The disk is full.'))
    api.updateDeviceSettings.mockImplementation(full)
    api.updateUser.mockImplementation(full)
    useDeviceSettingsStore().settings = buildDeviceSettings({ theme: 'light' })
    useUserStore().user = buildUser()
})

afterEach(() => {
    wrapper.unmount()
    vi.restoreAllMocks()
})

/** The control beside the notice, as App.vue has them. */
function mountWithNotice(control: Component) {
    wrapper = mount(defineComponent({ render: () => [h(control), h(FailureNotice)] }), {
        global: { stubs: { RouterLink: true } },
    })
}

const notice = () => wrapper.findComponent(FailureNotice)

// covers APP-29
describe('a write that fails', () => {
    it('is said for the theme, which goes back to the saved one', async () => {
        mountWithNotice(ThemeSetting)
        const radios = wrapper.findAll('[role="radio"]')
        await radios.find((r) => r.text() === 'Dark')!.trigger('click')
        await flushPromises()
        expect(notice().text()).toBe(SAID)
        const checked = radios.find((r) => r.attributes('aria-checked') === 'true')
        expect(checked?.text()).toBe('Light')
    })

    it('is said for the language, without reloading', async () => {
        mountWithNotice(LanguageSetting)
        wrapper.getComponent(SelectField).vm.$emit('update:modelValue', 'fr')
        await flushPromises()
        expect(notice().text()).toBe(SAID)
        expect(reloadPage).not.toHaveBeenCalled()
    })

    it('is said for a setting on the user', async () => {
        mountWithNotice(CalendarSettings)
        wrapper.getComponent(SelectField).vm.$emit('update:modelValue', 'google')
        await flushPromises()
        expect(api.updateUser.mock.calls.map(([patch]) => patch)).toEqual([
            { calendarTarget: 'google' },
        ])
        expect(notice().text()).toBe(SAID)
    })

    it('is said for a field that saves as it is typed in', async () => {
        mountWithNotice(PayTargetSettings)
        await wrapper.find('input').setValue('120000')
        await flushPromises()
        expect(api.updateUser).toHaveBeenCalled()
        expect(notice().text()).toBe(SAID)
    })

    it('is said for the local AI address, whose field goes back to the saved one', async () => {
        useDeviceSettingsStore().aiProviders = [buildAiProvider({ id: 'local' })]
        mountWithNotice(LocalAiSettings)
        await wrapper.find('form input').setValue('http://localhost:9999')
        await wrapper.find('form').trigger('submit')
        await flushPromises()
        expect(api.updateDeviceSettings).toHaveBeenCalledOnce()
        expect(notice().text()).toBe(SAID)
        expect(wrapper.find<HTMLInputElement>('form input').element.value).toBe('')
    })

    it("is said for a skill's years, set on a form's tag", async () => {
        vi.spyOn(useJournalStore(), 'setSkillYears').mockRejectedValue(
            new Error('The disk is full.'),
        )
        mountWithNotice({
            render: () => h(JournalTagInput, { id: 't', label: 'Tags', modelValue: ['Go'] }),
        })
        wrapper.getComponent(TagInput).vm.$emit('setYears', 'Go', 3)
        await flushPromises()
        expect(notice().text()).toBe(SAID)
    })

    it('is said for switching the job search, which stays', async () => {
        const [fall, spring] = [
            buildJobSearch({ name: 'Fall' }),
            buildJobSearch({ name: 'Spring' }),
        ]
        const store = useJobSearchStore()
        store.jobSearches = [fall, spring]
        useDeviceSettingsStore().settings = buildDeviceSettings({ activeJobSearchId: fall.id })
        mountWithNotice(JobSearchMenu)
        await wrapper
            .findAll('button')
            .find((b) => b.text().includes('Spring'))!
            .trigger('click')
        await flushPromises()
        expect(notice().text()).toBe(SAID)
        expect(store.activeJobSearchId).toBe(fall.id)
    })
})

// covers APP-29
it('stays until closed', async () => {
    mountWithNotice({ render: () => null })
    expect(notice().text()).toBe('')
    expect(notice().get('[role="alert"]').element).toBeTruthy()
    showIfFailed(Promise.reject(new Error('The disk is full.')))
    await flushPromises()
    expect(notice().text()).toBe(SAID)
    await notice().get('[aria-label="Close"]').trigger('click')
    expect(notice().text()).toBe('')
})
