// Settings → Resume checks (sc-368): a switch per check and the two limits, each
// written straight through, with an invalid limit left unsaved.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ResumeValidationSettings from '../../../src/components/settings/ResumeValidationSettings.vue'
import {
    VALIDATION_CHECKS,
    type ResumeValidationSettings as Settings,
} from '../../../src/shared/resumeValidation'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, type FakeApi, savedUserPatch } from '../helpers/api'
import { buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.updateUser.mockImplementation(savedUserPatch)
})

afterEach(() => wrapper.unmount())

async function mountSettings(resumeValidation?: Partial<Settings>) {
    const user = buildUser()
    useUserStore().user = {
        ...user,
        resumeValidation: { ...user.resumeValidation, ...resumeValidation },
    }
    wrapper = mount(ResumeValidationSettings)
    await flushPromises()
}

const toggle = (label: string) => wrapper.find(`[role="switch"][aria-label="${label}"]`)
const pagesField = () => wrapper.find('#settings-resume-max-pages')
const sizeField = () => wrapper.find('#settings-resume-max-size')
/** The patch of the last save. */
const saved = () => api.updateUser.mock.calls.at(-1)![0].resumeValidation!
const shown = () => useUserStore().loadedUser.resumeValidation

describe('the switches', () => {
    it('lists every check with its description, all on by default', async () => {
        await mountSettings()
        expect(wrapper.findAll('h3').map((h) => h.text())).toEqual(
            VALIDATION_CHECKS.map((c) => c.label),
        )
        for (const check of VALIDATION_CHECKS) {
            if (check.description) expect(wrapper.text()).toContain(check.description)
            expect(toggle(check.label).attributes('aria-checked')).toBe('true')
        }
    })

    it('shows a check that is off as off', async () => {
        await mountSettings({ disabled: ['order'] })
        expect(toggle('Date order').attributes('aria-checked')).toBe('false')
        expect(toggle('Entry dates').attributes('aria-checked')).toBe('true')
    })

    it('turns a check off, keeping the others and the limits', async () => {
        await mountSettings({ disabled: ['order'], maxPages: 2 })
        await toggle('Listing skills').trigger('click')
        await flushPromises()
        expect(saved()).toEqual({ checks: { keywords: false } })
        expect(shown()).toEqual({
            disabled: ['order', 'keywords'],
            maxPages: 2,
            maxFileSizeKb: 1024,
        })
        expect(toggle('Listing skills').attributes('aria-checked')).toBe('false')
    })

    it('turns a check back on', async () => {
        await mountSettings({ disabled: ['order', 'hidden'] })
        await toggle('Date order').trigger('click')
        await flushPromises()
        expect(saved()).toEqual({ checks: { order: true } })
        expect(shown().disabled).toEqual(['hidden'])
    })
})

describe('the limits', () => {
    it('shows the saved limits', async () => {
        await mountSettings({ maxPages: 2, maxFileSizeKb: 500 })
        expect((pagesField().element as HTMLInputElement).value).toBe('2')
        expect((sizeField().element as HTMLInputElement).value).toBe('500')
    })

    it('saves a new page limit as a number', async () => {
        await mountSettings()
        await pagesField().setValue('3')
        await flushPromises()
        expect(saved()).toEqual({ maxPages: 3 })
        expect(shown()).toEqual({ disabled: [], maxPages: 3, maxFileSizeKb: 1024 })
    })

    it('saves a new size limit', async () => {
        await mountSettings()
        await sizeField().setValue('2048')
        await flushPromises()
        expect(saved().maxFileSizeKb).toBe(2048)
    })

    it.each(['0', '21', '1.5', ''])('does not save a page limit of %j', async (value) => {
        await mountSettings()
        await pagesField().setValue(value)
        await flushPromises()
        expect(wrapper.text()).toContain('Enter a whole number, 1 to 20')
        expect(api.updateUser).not.toHaveBeenCalled()
    })

    it.each(['0', '51201', ''])('does not save a size limit of %j', async (value) => {
        await mountSettings()
        await sizeField().setValue(value)
        await flushPromises()
        expect(wrapper.text()).toContain('Enter a whole number of KB, 1 to 51200')
        expect(api.updateUser).not.toHaveBeenCalled()
    })

    it('saves neither limit while the other is invalid', async () => {
        await mountSettings()
        await pagesField().setValue('0')
        await sizeField().setValue('2048')
        await flushPromises()
        expect(api.updateUser).not.toHaveBeenCalled()
    })

    it('hides a limit while its check is off', async () => {
        await mountSettings({ disabled: ['pages'] })
        expect(pagesField().exists()).toBe(false)
        expect(sizeField().exists()).toBe(true)
        await toggle('File size').trigger('click')
        await flushPromises()
        expect(sizeField().exists()).toBe(false)
    })

    it('keeps the limits when a check is toggled', async () => {
        await mountSettings()
        await pagesField().setValue('4')
        await flushPromises()
        await toggle('Sections').trigger('click')
        await flushPromises()
        expect(saved()).toEqual({ checks: { sections: false } })
        expect(shown()).toEqual({ disabled: ['sections'], maxPages: 4, maxFileSizeKb: 1024 })
    })
})
