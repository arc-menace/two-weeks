// The sidebar's "Report a bug" dialog (sc-86): the issue link, the copy and the zip save.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import BugReportDialog from '../../../src/components/support/BugReportDialog.vue'
import { encodeWireMessage } from '../../../src/i18n/wire'
import { fakeApi, type FakeApi } from '../helpers/api'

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

const DETAILS = { diagnostics: 'App version: 1.2.3 (packaged)', recentLog: 'a log line' }

let api: FakeApi
let wrapper: VueWrapper
let writeText: ReturnType<typeof vi.fn>

beforeEach(() => {
    api = fakeApi()
    api.getBugReportDetails.mockResolvedValue(DETAILS)
    writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    wrapper = mount(BugReportDialog, { attachTo: document.body })
})
afterEach(() => wrapper.unmount())

async function open() {
    ;(wrapper.vm as unknown as { open: () => void }).open()
    await flushPromises()
}
const button = (text: string) => wrapper.findAll('a, button').find((b) => b.text() === text)!
const status = () => wrapper.find('[role="status"]')

describe('BugReportDialog', () => {
    // covers NAV-16
    it('links to the bug report form with the diagnostics, and no log lines', async () => {
        await open()
        const url = new URL(button('Open a GitHub issue').attributes('href')!)
        expect(url.searchParams.get('diagnostics')).toBe(DETAILS.diagnostics)
        expect(url.toString()).not.toContain('a+log+line')
    })

    // covers NAV-17
    it('copies the diagnostics with the recent log', async () => {
        await open()
        await button('Copy diagnostics').trigger('click')
        await flushPromises()
        expect(writeText).toHaveBeenCalledWith(
            'App version: 1.2.3 (packaged)\n\nRecent log:\na log line',
        )
        expect(status().text()).toBe('Diagnostics copied.')
    })

    // covers NAV-17
    it('says to save the zip when the clipboard refuses', async () => {
        writeText.mockRejectedValue(new Error('denied'))
        await open()
        await button('Copy diagnostics').trigger('click')
        await flushPromises()
        expect(status().text()).toBe("Couldn't copy. Save as zip instead.")
    })

    // covers NAV-18
    it('says the zip was saved, and nothing when the save is cancelled', async () => {
        await open()
        api.saveBugReport.mockResolvedValue(false)
        await button('Save as zip').trigger('click')
        await flushPromises()
        expect(status().exists()).toBe(false)

        api.saveBugReport.mockResolvedValue(true)
        await button('Save as zip').trigger('click')
        await flushPromises()
        expect(status().text()).toBe('Bug report saved.')
    })

    // covers NAV-18
    it("shows a failed save's message", async () => {
        await open()
        api.saveBugReport.mockRejectedValue(
            new Error(
                encodeWireMessage({
                    key: 'errors.app.bugReport.saveFailed',
                    params: { file: 'report.zip' },
                }),
            ),
        )
        await button('Save as zip').trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toBe(
            "Couldn't save the bug report to report.zip.",
        )
    })

    // covers NAV-15
    it("can't link or copy while the details fail to load", async () => {
        api.getBugReportDetails.mockRejectedValue(new Error('boom'))
        await open()
        expect(wrapper.find('[role="alert"]').exists()).toBe(true)
        expect(button('Open a GitHub issue').attributes('href')).toBeUndefined()
        expect(button('Copy diagnostics').attributes('disabled')).toBeDefined()
    })
})
