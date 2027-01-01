// An application's document links: their sent mark (APPS-DOC-12, APPS-DOC-14), marking, marking
// again and clearing, including on a link whose file is gone, the attached date of same-named files
// (APPS-DOC-19), and "Tailor with AI" (sc-293).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { computed, defineComponent, h } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ApplicationDocumentsSection from '../../../src/components/application/ApplicationDocumentsSection.vue'
import type { ConfirmRequest } from '../../../src/components/ui/confirmRequest'
import type { ApplicationDocument } from '../../../src/models'
import { useApplicationStore } from '../../../src/store/applications'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationDocument,
    buildApplicationTracker,
    buildDeviceSettings,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

const push = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

usePiniaPerTest()

// Stands in for the native dialog, which jsdom can't open; each test sets the answer.
const ask = vi.fn<(request: ConfirmRequest) => Promise<boolean>>()
const ConfirmStub = defineComponent({
    setup(_props, { expose }) {
        expose({ ask })
        return () => null
    },
})

// Renders the section's rows in its slot, so its render count is theirs.
let paneRenders = 0
const PaneStub = defineComponent((_props, { slots }) => () => {
    paneRenders++
    return h('section', slots.default?.())
})

const STUBS = {
    PaneSection: PaneStub,
    AnchoredPopover: true,
    NewApplicationDocumentDialog: true,
    ConfirmDialog: ConfirmStub,
}

// Reads the tracker from the store, as the page does, so a store update reaches the section.
const Host = defineComponent(() => {
    const tracker = computed(() => useApplicationStore().trackerById.get('tracker')!)
    return () => h(ApplicationDocumentsSection, { tracker: tracker.value })
})

let api: FakeApi
let wrapper: VueWrapper

const mountWith = (link: ApplicationDocument | null, found = true) =>
    mountLinks(link ? [link] : [], found)

async function mountLinks(links: ApplicationDocument[], found = true) {
    seedApplicationTrackers([buildApplicationTracker({ id: 'tracker', documents: links })])
    api.resolveApplicationDocuments.mockResolvedValue(
        links.map((l) => ({
            id: l.id,
            name: found ? (l.fileName ?? 'resume.pdf') : null,
            path: found ? (l.documentId ? 'jobs/Acme/Resume' : '/resume.pdf') : null,
        })),
    )
    wrapper = mount(Host, { global: { stubs: STUBS } })
    await flushPromises()
}

const SENT = { sentAt: new Date(2026, 10, 2), sentCommit: null }
const byLabel = (label: string) => wrapper.find(`[aria-label="${label}"]`)
const textButton = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)

beforeEach(() => {
    push.mockReset().mockResolvedValue(undefined)
    ask.mockReset().mockResolvedValue(true)
    api = fakeApi()
    api.setApplicationDocumentSent.mockImplementation((id, sent) =>
        Promise.resolve(buildApplicationDocument({ id, sentAt: sent ? new Date() : null })),
    )
})

afterEach(() => wrapper.unmount())

describe('the sent mark', () => {
    it('offers "Mark as sent" and no "Clear sent" on a link not marked', async () => {
        await mountWith(buildApplicationDocument({ id: 'link' }))
        expect(byLabel('Mark as sent').exists()).toBe(true)
        expect(textButton('Clear sent')).toBeUndefined()
    })

    it('marks a sent link again from "Mark as sent again"', async () => {
        await mountWith(buildApplicationDocument({ id: 'link', ...SENT }))
        await byLabel('Mark as sent again').trigger('click')
        await flushPromises()
        expect(api.setApplicationDocumentSent).toHaveBeenCalledWith('link', true, undefined)
    })

    it('clears the mark, leaving no date and "Mark as sent"', async () => {
        await mountWith(buildApplicationDocument({ id: 'link', ...SENT }))
        expect(wrapper.text()).toContain('Sent Nov 2, 2026')
        await textButton('Clear sent')!.trigger('click')
        await flushPromises()
        expect(api.setApplicationDocumentSent).toHaveBeenCalledWith('link', false, undefined)
        expect(wrapper.text()).not.toContain('Sent Nov 2, 2026')
        expect(byLabel('Mark as sent').exists()).toBe(true)
        expect(textButton('Clear sent')).toBeUndefined()
    })

    it('marks a link not yet sent without asking', async () => {
        await mountWith(buildApplicationDocument({ id: 'link' }))
        await byLabel('Mark as sent').trigger('click')
        await flushPromises()
        expect(ask).not.toHaveBeenCalled()
        expect(api.setApplicationDocumentSent).toHaveBeenCalledWith('link', true, undefined)
    })

    it.each([
        ['Mark as sent again', 'Mark as sent again?', undefined],
        ['Clear sent', 'Clear sent?', true],
    ])('asks before "%s" and keeps the mark on Cancel', async (action, title, danger) => {
        ask.mockResolvedValue(false)
        await mountWith(buildApplicationDocument({ id: 'link', ...SENT }))
        const button = action === 'Clear sent' ? textButton(action)! : byLabel(action)
        await button.trigger('click')
        await flushPromises()
        expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title, confirm: action }))
        expect(ask.mock.calls[0][0].danger).toBe(danger)
        expect(ask.mock.calls[0][0].message).toContain('“resume.pdf” shows “Sent Nov 2, 2026”.')
        expect(api.setApplicationDocumentSent).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('Sent Nov 2, 2026')
    })

    it('names the saved copy in the question when the link kept one', async () => {
        await mountWith(buildApplicationDocument({ id: 'link', ...SENT, sentCommit: 'abc123' }))
        await textButton('Clear sent')!.trigger('click')
        await flushPromises()
        expect(ask.mock.calls[0][0].message).toContain('the saved copy of what was sent')
    })

    it('offers only "Clear sent" on a sent link whose file is missing', async () => {
        await mountWith(buildApplicationDocument({ id: 'link', ...SENT }), false)
        expect(wrapper.text()).toContain('File not found')
        expect(textButton('Clear sent')).toBeDefined()
        expect(byLabel('Mark as sent again').exists()).toBe(false)
        expect(byLabel('Mark as sent').exists()).toBe(false)
        // An attached copy can't move, so there is nothing to relink (sc-335).
        expect(textButton('Relink')).toBeUndefined()
    })
})

// covers APPS-DOC-6
describe('where the links point is checked again on window focus', () => {
    const FOLDER_LINK = buildApplicationDocument({ id: 'link', fileName: null, documentId: 'doc' })

    async function focusWindow() {
        window.dispatchEvent(new Event('focus'))
        await flushPromises()
    }

    it('shows a document that went missing while the window was away', async () => {
        await mountWith(FOLDER_LINK)
        expect(wrapper.text()).not.toContain('Not in your resume folders')
        api.resolveApplicationDocuments.mockResolvedValue([{ id: 'link', name: null, path: null }])

        await focusWindow()

        expect(wrapper.text()).toContain('Not in your resume folders')
    })

    it('asks nothing of main for an application with no documents', async () => {
        await mountWith(null)
        await focusWindow()

        expect(api.resolveApplicationDocuments).not.toHaveBeenCalled()
    })

    it('renders nothing again when the answer is the same', async () => {
        await mountWith(FOLDER_LINK)
        const rendered = paneRenders

        await focusWindow()

        expect(api.resolveApplicationDocuments).toHaveBeenCalledTimes(2)
        expect(paneRenders).toBe(rendered)
    })

    const rowText = () => wrapper.find('[data-focus-row="link"]').text()

    async function unlinkIt() {
        api.deleteApplicationDocument.mockResolvedValue(true)
        await byLabel('Unlink').trigger('click')
        await flushPromises()
    }

    /** Undoes the unlink, with main yet to say where the link points. */
    async function relinkUnresolved() {
        api.resolveApplicationDocuments.mockReturnValue(new Promise(() => undefined))
        api.restoreApplicationDocument.mockResolvedValue(true)
        const tracker = useApplicationStore().trackerById.get('tracker')!
        api.getApplicationTracker.mockResolvedValue({ ...tracker, documents: [FOLDER_LINK] })
        await useApplicationStore().restoreApplicationDocument('tracker', 'link')
        await flushPromises()
    }

    it('forgets where the links pointed once the last one is unlinked', async () => {
        await mountWith(FOLDER_LINK)
        expect(rowText()).toContain('resume.pdf')

        await unlinkIt()
        await relinkUnresolved()

        expect(rowText()).not.toContain('resume.pdf')
    })

    it('ignores a reply that lands after the last link was unlinked', async () => {
        await mountWith(FOLDER_LINK)
        let reply!: (found: { id: string; name: string; path: string }[]) => void
        api.resolveApplicationDocuments.mockReturnValueOnce(
            new Promise((resolve) => (reply = resolve)),
        )
        await focusWindow()

        await unlinkIt()
        reply([{ id: 'link', name: 'resume.pdf', path: 'jobs/Acme/Resume' }])
        await flushPromises()
        await relinkUnresolved()

        expect(rowText()).not.toContain('resume.pdf')
    })
})

// covers APPS-DOC-19
describe('the attached date (sc-821)', () => {
    const file = (id: string, day: number, overrides: Partial<ApplicationDocument> = {}) =>
        buildApplicationDocument({ id, objectCreated: new Date(2026, 9, day), ...overrides })
    const row = (id: string) => wrapper.find(`[data-focus-row="${id}"]`).text()

    it('shows on same-named files, before the sent date, and not on a unique name', async () => {
        await mountLinks([
            file('old', 5, SENT),
            file('new', 6),
            file('other', 6, { fileName: 'other.pdf' }),
        ])
        expect(row('old')).toMatch(/File\s*· Attached Oct 5, 2026\s*· Sent Nov 2, 2026/)
        expect(row('new')).toContain('Attached Oct 6, 2026')
        expect(row('other')).not.toContain('Attached')
    })

    it('tells a resume from a cover letter with the same name', async () => {
        await mountLinks([file('resume', 5), file('letter', 6, { kind: 'cover-letter' })])
        expect(row('resume')).toContain('Attached Oct 5, 2026')
        expect(row('letter')).toContain('Attached Oct 6, 2026')
    })

    it('goes when the other file is unlinked, and undo brings both dates back', async () => {
        const links = [file('old', 5), file('new', 6)]
        await mountLinks(links)
        api.deleteApplicationDocument.mockResolvedValue(true)
        await wrapper.find('[data-focus-row="old"] [aria-label="Unlink"]').trigger('click')
        await flushPromises()
        expect(row('new')).not.toContain('Attached')

        api.restoreApplicationDocument.mockResolvedValue(true)
        const tracker = useApplicationStore().trackerById.get('tracker')!
        api.getApplicationTracker.mockResolvedValue({ ...tracker, documents: links })
        await useApplicationStore().restoreApplicationDocument('tracker', 'old')
        await flushPromises()
        expect(row('old')).toContain('Attached Oct 5, 2026')
        expect(row('new')).toContain('Attached Oct 6, 2026')
    })
})

// covers APPS-DOC-17, APPS-DOC-18
describe('Tailor with AI (sc-293)', () => {
    const FOLDER_RESUME = { id: 'link', fileName: null, documentId: 'doc-id' }

    beforeEach(() => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
    })

    it('copies the master for an application with no resume, says tailoring made it, then tailors the copy', async () => {
        api.createApplicationDocument.mockResolvedValue({
            path: 'jobs/Acme - Engineer/Resume',
            content: '',
            id: 'doc-id',
            kind: 'resume',
            modified: new Date(),
        })
        await mountWith(null)
        api.getApplicationTracker.mockResolvedValue(
            useApplicationStore().trackerById.get('tracker')!,
        )
        expect(textButton('Tailor with AI')!.attributes('title')).toBe(
            'Copy your master resume here and tailor it to this job with AI',
        )
        await textButton('Tailor with AI')!.trigger('click')
        await flushPromises()
        expect(api.createApplicationDocument).toHaveBeenCalledWith({
            applicationTrackerId: 'tracker',
            kind: 'resume',
            name: 'Resume',
            sourcePath: null,
            via: 'tailor',
        })
        expect(push).toHaveBeenCalledWith({
            path: '/resumes',
            query: { tailor: 'jobs/Acme - Engineer/Resume' },
        })
    })

    it('shows the copy failing where it was clicked, and goes nowhere', async () => {
        api.createApplicationDocument.mockRejectedValue(new Error('No default resume template.'))
        await mountWith(null)
        await textButton('Tailor with AI')!.trigger('click')
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toBe('No default resume template.')
        expect(push).not.toHaveBeenCalled()
    })

    it("tailors a linked resume from its row, and doesn't offer a copy", async () => {
        await mountWith(buildApplicationDocument(FOLDER_RESUME))
        expect(textButton('Tailor with AI')).toBeUndefined()
        await byLabel('Tailor with AI').trigger('click')
        await flushPromises()
        expect(api.createApplicationDocument).not.toHaveBeenCalled()
        expect(push).toHaveBeenCalledWith({
            path: '/resumes',
            query: { tailor: 'jobs/Acme/Resume' },
        })
    })

    it('offers a copy beside an attached file or a resume that is gone, which it cannot tailor', async () => {
        await mountWith(buildApplicationDocument({ id: 'link' }))
        expect(byLabel('Tailor with AI').exists()).toBe(false)
        expect(textButton('Tailor with AI')).toBeDefined()
        wrapper.unmount()
        await mountWith(buildApplicationDocument(FOLDER_RESUME), false)
        expect(byLabel('Tailor with AI').exists()).toBe(false)
        expect(textButton('Tailor with AI')).toBeDefined()
    })

    it('shows neither with AI features off', async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: false })
        await mountWith(buildApplicationDocument(FOLDER_RESUME))
        expect(byLabel('Tailor with AI').exists()).toBe(false)
        wrapper.unmount()
        await mountWith(null)
        expect(textButton('Tailor with AI')).toBeUndefined()
    })
})
