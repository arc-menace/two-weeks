// With no job search at all: Add's "No job search yet" dialog and the empty
// list's "Start a job search" button.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import ApplicationSummaryCardList from '../../../src/components/application/ApplicationSummaryCardList.vue'
import FinishedSearchDialog from '../../../src/components/application/FinishedSearchDialog.vue'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi, savedDevicePatch } from '../helpers/api'
import { buildJobSearch, buildDeviceSettings } from '../helpers/models'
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

const NEW_ID = 'new-search'

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    useDeviceSettingsStore().settings = buildDeviceSettings()
    api.updateDeviceSettings.mockImplementation(savedDevicePatch)
    api.createJobSearch.mockResolvedValue(NEW_ID)
    api.getAllJobSearches.mockResolvedValue([buildJobSearch({ id: NEW_ID })])
})

afterEach(() => {
    wrapper.unmount()
})

const button = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)

describe('FinishedSearchDialog with no job search', () => {
    function mountDialog() {
        wrapper = mount(FinishedSearchDialog)
        return wrapper.vm as unknown as { ask(): Promise<boolean> }
    }

    // covers APPS-ADD-22
    it('asks "No job search yet" and Cancel opens nothing', async () => {
        const asked = mountDialog().ask()
        await flushPromises()
        expect(wrapper.find('dialog').attributes('open')).toBeDefined()
        expect(wrapper.find('h2').text()).toBe('No job search yet')

        await button('Cancel')!.trigger('click')
        await expect(asked).resolves.toBe(false)
        expect(api.createJobSearch).not.toHaveBeenCalled()
    })

    // covers APPS-ADD-22
    it('"Start a job search" makes one search current and opens Add', async () => {
        const asked = mountDialog().ask()
        await flushPromises()

        await button('Start a job search')!.trigger('click')
        await expect(asked).resolves.toBe(true)
        expect(api.createJobSearch).toHaveBeenCalledTimes(1)
        expect(api.updateDeviceSettings).toHaveBeenCalledWith(
            expect.objectContaining({ activeJobSearchId: NEW_ID }),
        )
        expect(useJobSearchStore().activeJobSearchId).toBe(NEW_ID)
    })

    // covers APPS-ADD-21
    it('opens Add straight away when the current search is open', async () => {
        useJobSearchStore().jobSearches = [buildJobSearch()]
        await expect(mountDialog().ask()).resolves.toBe(true)
        expect(wrapper.find('dialog').attributes('open')).toBeUndefined()
    })
})

describe('ApplicationSummaryCardList with no job search', () => {
    function mountList() {
        wrapper = mount(ApplicationSummaryCardList)
    }

    // covers APPS-CARD-13
    it('offers "Start a job search" in place of the import link', () => {
        mountList()
        expect(wrapper.text()).toContain('No job search yet.')
        expect(button('Start a job search')).toBeDefined()
        expect(button('Import from a spreadsheet')).toBeUndefined()
    })

    // covers APPS-CARD-13
    it('starts a search and makes it current', async () => {
        mountList()
        await button('Start a job search')!.trigger('click')
        await flushPromises()
        expect(api.createJobSearch).toHaveBeenCalledTimes(1)
        expect(useJobSearchStore().activeJobSearchId).toBe(NEW_ID)
        expect(wrapper.text()).toContain('No applications yet.')
    })

    // covers APPS-CARD-13
    it('shows the error when starting fails', async () => {
        api.createJobSearch.mockRejectedValue(new Error('disk full'))
        mountList()
        await button('Start a job search')!.trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('No job search yet.')
        expect(wrapper.find('.text-danger').exists()).toBe(true)
    })
})
