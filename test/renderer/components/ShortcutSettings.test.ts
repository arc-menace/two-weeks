// Settings → Keyboard shortcuts: the editors' fixed tab focus row (sc-664).
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import ShortcutSettings from '../../../src/components/settings/ShortcutSettings.vue'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi } from '../helpers/api'
import { buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let wrapper: VueWrapper

afterEach(() => wrapper.unmount())

function mountSettings() {
    fakeApi()
    useDeviceSettingsStore().settings = buildDeviceSettings()
    wrapper = mount(ShortcutSettings, { global: { stubs: { ShortcutMapDialog: true } } })
}

const row = (label: string) => wrapper.findAll('li').find((li) => li.text().includes(label))

describe('ShortcutSettings', () => {
    // covers KEY-9
    it('lists the editors’ tab focus key under Resumes, fixed', () => {
        mountSettings()
        const fixed = row('Toggle Tab moving focus out of the editor')!
        expect(fixed.find('kbd').text()).toBe('Ctrl+M')
        expect(fixed.text()).toContain('Fixed')
        expect(fixed.findAll('button')).toHaveLength(0)
        const group = fixed.element.closest('ul')!.parentElement!
        expect(group.querySelector('h3')!.textContent.trim()).toBe('Documents')
    })
})
