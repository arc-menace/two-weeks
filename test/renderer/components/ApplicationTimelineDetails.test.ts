// The timeline's selected-step panel and editor: which steps may carry pay
// (TL-24, TL-25) and an applied step's "Resume sent" (TL-26, TL-27), which is
// saved as the document link's sent mark rather than on the step.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, type PropType } from 'vue'
import ApplicationTimelineDetails from '../../../src/components/application/ApplicationTimelineDetails.vue'
import TimelineRail from '../../../src/components/application/TimelineRail.vue'
import StatusPayForm from '../../../src/components/application/StatusPayForm.vue'
import StatusEventEditor from '../../../src/components/application/StatusEventEditor.vue'
import type { StatusDraft } from '../../../src/drafts/statusDraft'
import { useApplicationStore } from '../../../src/store/applications'
import type {
    ApplicationDocument,
    ApplicationTracker,
    ApplicationTrackerStatus,
} from '../../../src/models'
import type { DocumentEntry } from '../../../src/shared/documents'
import { currentStatus, type StatusKind } from '../../../src/shared/applicationStatus'
import { useSettingsStore } from '../../../src/store/settings'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationDocument,
    buildApplicationStatusOption,
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildUser,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

usePiniaPerTest()

const STUBS = {
    TimelineRail: true,
    TimelineMarker: true,
    EarlierEventsPopover: true,
    ConfirmDialog: true,
    ConfirmButton: true,
    CompensationEditor: true,
    IconPicker: true,
    ColorSwatches: true,
}

function entry(overrides: Partial<DocumentEntry>): DocumentEntry {
    return {
        path: 'Resume',
        name: 'Resume',
        type: 'document',
        id: null,
        kind: 'resume',
        template: null,
        templateName: null,
        modified: new Date(2026, 0, 1),
        ...overrides,
    }
}

let api: FakeApi
let wrapper: VueWrapper
let tracker: ApplicationTracker

/** Mounts with the step selected, as nothing is on open (TL-2). */
async function mountTimeline(
    kind: StatusKind | null,
    documents: ApplicationDocument[] = [],
    eventDate: Date | null = null,
) {
    const step = buildApplicationTrackerStatus({ id: 'step', kind, completed: false, eventDate })
    tracker = buildApplicationTracker({ id: 'tracker', statuses: [step], documents })
    seedApplicationTrackers([tracker])
    api.updateApplicationTrackerStatus.mockImplementation((u) =>
        Promise.resolve({ ...step, ...u, compensation: null } as ApplicationTrackerStatus),
    )
    wrapper = mount(ApplicationTimelineDetails, {
        props: { trackerId: 'tracker', statuses: [step], now: new Date() },
        global: { stubs: STUBS },
    })
    wrapper.findComponent(TimelineRail).vm.$emit('select', 'step')
    await flushPromises()
}

beforeEach(() => {
    api = fakeApi()
    api.resolveApplicationDocuments.mockResolvedValue([])
    api.indexDocuments.mockResolvedValue([])
    api.getApplicationTracker.mockImplementation(() => Promise.resolve(tracker))
    api.setApplicationDocumentSent.mockImplementation((id, sent) =>
        Promise.resolve(buildApplicationDocument({ id, sentAt: sent ? new Date() : null })),
    )
})

afterEach(() => {
    wrapper.unmount()
})

const button = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)

async function openEditor() {
    await button('Edit')!.trigger('click')
    await flushPromises()
}

/** The resume field's options, in order. */
async function resumeOptions() {
    await wrapper.find('#status-event-resume').trigger('focus')
    return wrapper.findAll('#status-event-resume-list [role="option"]')
}

async function pickResume(label: string) {
    const option = (await resumeOptions()).find((o) => o.text().startsWith(label))
    if (!option) throw new Error(`no ${label} resume`)
    await option.trigger('mousedown')
}

async function save() {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
}

describe('selection', () => {
    it('starts with no step selected', () => {
        const step = buildApplicationTrackerStatus({ id: 'step', completed: false })
        seedApplicationTrackers([buildApplicationTracker({ id: 'tracker', statuses: [step] })])
        wrapper = mount(ApplicationTimelineDetails, {
            props: { trackerId: 'tracker', statuses: [step], now: new Date() },
            global: { stubs: STUBS },
        })

        expect(wrapper.findComponent(TimelineRail).props('selectedId')).toBeNull()
        expect(wrapper.find('.tw-panel').exists()).toBe(false)
        expect(wrapper.text()).not.toContain('No events yet.')
    })
})

describe('the editor (TL-47)', () => {
    it('puts the heading and buttons above the fields, then Status, then Date beside Time', async () => {
        await mountTimeline(null)
        await openEditor()

        const [header, grid] = [...wrapper.find('form').element.children]
        expect(header.querySelector('h3')!.textContent).toBe('Edit event')
        expect(header.contains(button('Save')!.element)).toBe(true)
        expect(header.contains(button('Cancel')!.element)).toBe(true)

        const cells = [...grid.children]
        expect(cells[0].querySelector('#status-event-status')).not.toBeNull()
        expect(cells[1].querySelector('#status-event-date')).not.toBeNull()
        expect(cells[2].querySelector('#status-event-time')).not.toBeNull()
    })
})

describe('Escape in the editor (TL-13)', () => {
    it('closes an open list first, then the editor', async () => {
        await mountTimeline('interview')
        await openEditor()
        const method = wrapper.find('#status-event-contact-method')
        await method.trigger('click')
        await method.trigger('keydown', { key: 'Escape' })
        expect(wrapper.find('form').exists()).toBe(true)
        await method.trigger('keydown', { key: 'Escape' })
        expect(wrapper.find('form').exists()).toBe(false)
    })
})

describe('a Saved step (TL-44)', () => {
    it('has no happened toggle or calendar button', async () => {
        await mountTimeline('saved', [], new Date(2026, 0, 1))
        expect(button('Mark as not happened')).toBeUndefined()
        expect(button('Mark as happened')).toBeUndefined()
        expect(wrapper.findComponent({ name: 'AddToCalendarButton' }).exists()).toBe(false)
        expect(button('Edit')).toBeDefined()
    })

    it('keeps both on other steps', async () => {
        await mountTimeline('applied', [], new Date(2026, 0, 1))
        expect(button('Mark as happened')).toBeDefined()
        expect(wrapper.findComponent({ name: 'AddToCalendarButton' }).exists()).toBe(true)
    })
})

describe('a new event after Saved (TL-45)', () => {
    const APPLIED = {
        status: 'Sent it',
        kind: 'applied',
        icon: 'paper-plane',
        color: '#00883a',
    } as const

    async function openAdd(kind: StatusKind | null, steps = 1) {
        useSettingsStore().applicationStatusOptions = [
            buildApplicationStatusOption({ status: 'Interview', kind: 'interview' }),
            buildApplicationStatusOption(APPLIED),
        ]
        const statuses = Array.from({ length: steps }, (_, i) =>
            buildApplicationTrackerStatus({ id: `s${i}`, kind, completed: true }),
        )
        tracker = buildApplicationTracker({ id: 'tracker', statuses })
        seedApplicationTrackers([tracker])
        wrapper = mount(ApplicationTimelineDetails, {
            props: { trackerId: 'tracker', statuses, now: new Date() },
            global: { stubs: STUBS },
        })
        wrapper.findComponent(TimelineRail).vm.$emit('add')
        await flushPromises()
    }

    const draft = () => wrapper.findComponent(StatusEventEditor).props('modelValue') as StatusDraft
    const dirty = () => (wrapper.vm as unknown as { dirty: boolean }).dirty

    it('starts on the first Applied status, untouched', async () => {
        await openAdd('saved')
        expect(draft()).toMatchObject(APPLIED)
        expect(dirty()).toBe(false)
    })

    it.each([
        ['an only step of another kind', 'interview', 1],
        ['Saved with another step', 'saved', 2],
    ] as const)('starts blank after %s', async (_, kind, steps) => {
        await openAdd(kind, steps)
        expect(draft().status).toBe('')
    })
})

describe('next-event pills (TL-49, TL-51)', () => {
    it('opens the new event form on the picked status, untouched, and hides while it is open', async () => {
        const interview = {
            status: 'Phone chat',
            kind: 'interview',
            icon: 'phone',
            color: '#2b72e5',
        } as const
        useSettingsStore().applicationStatusOptions = [buildApplicationStatusOption(interview)]
        await mountTimeline(null)
        await wrapper.setProps({
            statuses: [
                buildApplicationTrackerStatus({ id: 'step', kind: 'applied', completed: true }),
            ],
        })

        await button('Phone chat')!.trigger('click')

        const editor = wrapper.findComponent(StatusEventEditor)
        expect(editor.props('isNew')).toBe(true)
        expect(editor.props('modelValue')).toMatchObject(interview)
        expect((wrapper.vm as unknown as { dirty: boolean }).dirty).toBe(false)
        expect(wrapper.find('[aria-label="Suggested next events"]').exists()).toBe(false)
        expect(api.createApplicationTrackerStatus).not.toHaveBeenCalled()
    })

    it.each(['Edit', 'Attach pay'])('hide while the form "%s" opens is up', async (label) => {
        useSettingsStore().applicationStatusOptions = [
            buildApplicationStatusOption({ status: 'Sent it', kind: 'applied' }),
        ]
        await mountTimeline('offer')
        expect(button('Sent it')).toBeDefined()
        await button(label)!.trigger('click')
        expect(button('Sent it')).toBeUndefined()
        await button('Cancel')!.trigger('click')
        expect(button('Sent it')).toBeDefined()
    })

    const NOW = new Date(2026, 5, 15, 12)
    const APPLIED = { kind: 'applied', eventDate: new Date(2026, 5, 1), position: 'a1' } as const
    const COMING = { kind: 'interview', eventDate: new Date(2026, 5, 20), position: 'a2' } as const
    const OFFER = { kind: 'offer', eventDate: new Date(2026, 5, 10), position: 'a2' } as const

    /** Picks the pill of this kind and saves the form as it opened: the new step, and the kind then current. */
    async function addFromPill(
        kind: StatusKind,
        steps: readonly Partial<ApplicationTrackerStatus>[],
        autoCompleteStatuses: boolean,
    ) {
        useUserStore().user = buildUser({ autoCompleteStatuses })
        useSettingsStore().applicationStatusOptions = [
            buildApplicationStatusOption({ status: 'Picked', kind }),
        ]
        api.createApplicationTrackerStatus.mockResolvedValue('new')
        await mountTimeline(null)
        const statuses = steps.map((s, i) =>
            buildApplicationTrackerStatus({ id: `s${i}`, completed: null, ...s }),
        )
        await wrapper.setProps({ statuses, now: NOW })
        await button('Picked')!.trigger('click')
        await save()

        const input = api.createApplicationTrackerStatus.mock.calls[0][0]
        const added = buildApplicationTrackerStatus({
            id: 'new',
            kind: input.kind,
            completed: input.completed,
            eventDate: input.eventDate,
            position: 'a3',
        })
        const current = currentStatus([...statuses, added], autoCompleteStatuses, NOW)
        return { input, current: current?.kind }
    }

    it('makes a rejection current with an interview still to come', async () => {
        const { input, current } = await addFromPill('rejected', [APPLIED, COMING], true)
        expect(input.eventDate).toBeNull()
        expect(current).toBe('rejected')
    })

    it.each([
        ['accepted', [APPLIED, OFFER]],
        ['rejected', [APPLIED]],
        ['withdrawn', [APPLIED, OFFER]],
    ] as const)('makes %s current with auto-complete off', async (kind, steps) => {
        expect((await addFromPill(kind, steps, false)).current).toBe(kind)
    })

    it.each([
        ['interview', [APPLIED]],
        ['offer', [APPLIED, COMING]],
        ['counter', [APPLIED, OFFER]],
    ] as const)('leaves whether %s happened to its date', async (kind, steps) => {
        expect((await addFromPill(kind, steps, true)).input.completed).toBeNull()
    })
})

describe('pay on a step', () => {
    it.each(['offer', 'counter', 'accepted'] as const)(
        'can be attached to a %s step',
        async (kind) => {
            await mountTimeline(kind)
            expect(button('Attach pay')).toBeDefined()
        },
    )

    it.each(['applied', 'interview', null] as const)(
        'is not offered on a %s step',
        async (kind) => {
            await mountTimeline(kind)
            expect(button('Attach pay')).toBeUndefined()
        },
    )

    it('starts a counter step with "This is my counter" on, and an offer with it off', async () => {
        await mountTimeline('counter')
        await button('Attach pay')!.trigger('click')
        expect(wrapper.find('[role="switch"]').attributes('aria-checked')).toBe('true')
        wrapper.unmount()

        await mountTimeline('offer')
        await button('Attach pay')!.trigger('click')
        expect(wrapper.find('[role="switch"]').attributes('aria-checked')).toBe('false')
    })
})

describe('resume sent', () => {
    it('shows only while the step counts as applied', async () => {
        await mountTimeline('interview')
        await openEditor()
        expect(wrapper.find('#status-event-resume').exists()).toBe(false)
        wrapper.unmount()

        await mountTimeline('applied')
        await openEditor()
        expect(wrapper.find('#status-event-resume').exists()).toBe(true)
    })

    it('lists linked resumes first, then folder resumes newest first, leaving out templates and linked ones', async () => {
        const linked = buildApplicationDocument({ id: 'link', documentId: 'linked-doc' })
        const letter = buildApplicationDocument({ kind: 'cover-letter', fileName: 'letter.pdf' })
        api.resolveApplicationDocuments.mockResolvedValue([
            { id: 'link', name: 'Tailored', path: 'jobs/Acme/Resume' },
        ])
        api.indexDocuments.mockResolvedValue([
            entry({ path: 'Old', modified: new Date(2025, 0, 1) }),
            entry({ path: 'New', modified: new Date(2026, 5, 1) }),
            entry({ path: 'jobs/Acme/Resume', id: 'linked-doc' }),
            entry({ path: 'Classic Resume', template: 'default' }),
            entry({ path: 'Letter', kind: 'cover-letter' }),
        ])
        await mountTimeline('applied', [linked, letter])
        await openEditor()

        const labels = (await resumeOptions()).map((o) => o.text())
        expect(labels).toEqual(['TailoredLinked', 'New', 'Old'])
    })

    it('shows when same-named files were attached, in the list and once picked (sc-821)', async () => {
        const file = (id: string, day: number) =>
            buildApplicationDocument({ id, objectCreated: new Date(2026, 9, day) })
        await mountTimeline('applied', [file('old', 5), file('new', 6)])
        await openEditor()

        const options = await resumeOptions()
        expect(options.map((o) => o.text())).toEqual([
            'resume.pdfAttached Oct 5, 2026Linked',
            'resume.pdfAttached Oct 6, 2026Linked',
        ])
        await options[1].trigger('mousedown')
        expect(wrapper.find('#status-event-resume').text()).toBe('resume.pdfAttached Oct 6, 2026')
    })

    it('links a folder resume and marks it sent on save, as the Applied step', async () => {
        api.indexDocuments.mockResolvedValue([entry({ path: 'General' })])
        api.linkApplicationDocument.mockResolvedValue('new-link')
        await mountTimeline('applied')
        await openEditor()
        await pickResume('General')
        await save()

        expect(api.linkApplicationDocument).toHaveBeenCalledWith({
            applicationTrackerId: 'tracker',
            kind: 'resume',
            path: 'General',
        })
        expect(api.setApplicationDocumentSent).toHaveBeenCalledWith(
            'new-link',
            true,
            'applied_step',
        )
    })

    it('opens on the resume last marked sent and unmarks it when another is picked', async () => {
        const sent = buildApplicationDocument({ id: 'sent', sentAt: new Date(2026, 1, 1) })
        const other = buildApplicationDocument({ id: 'other', fileName: 'other.pdf' })
        api.resolveApplicationDocuments.mockResolvedValue([
            { id: 'sent', name: 'resume.pdf', path: 'resume.pdf' },
            { id: 'other', name: 'other.pdf', path: 'other.pdf' },
        ])
        await mountTimeline('applied', [sent, other])
        await openEditor()
        expect(wrapper.find('#status-event-resume').text()).toBe('resume.pdf')

        await wrapper.find('#status-event-resume').trigger('click')
        await pickResume('other.pdf')
        await save()

        expect(api.setApplicationDocumentSent.mock.calls).toEqual([
            ['other', true, 'applied_step'],
            ['sent', false, undefined],
        ])
    })

    it('leaves the sent marks alone when the field is untouched', async () => {
        const sent = buildApplicationDocument({ id: 'sent', sentAt: new Date(2026, 1, 1) })
        await mountTimeline('applied', [sent])
        await openEditor()
        await save()

        expect(api.updateApplicationTrackerStatus).toHaveBeenCalled()
        expect(api.setApplicationDocumentSent).not.toHaveBeenCalled()
    })
})

describe('resume sent on a new step', () => {
    const sent = () => buildApplicationDocument({ id: 'sent', sentAt: new Date(2026, 1, 1) })

    async function addAppliedStep() {
        useSettingsStore().applicationStatusOptions = [
            buildApplicationStatusOption({ status: 'Applied', kind: 'applied' }),
        ]
        api.createApplicationTrackerStatus.mockResolvedValue('new')
        wrapper.findComponent(TimelineRail).vm.$emit('add')
        await flushPromises()
        await wrapper.find('#status-event-status').trigger('focus')
        const option = wrapper
            .findAll('#status-event-status-list [role="option"]')
            .find((o) => o.text() === 'Applied')
        await option!.trigger('mousedown')
    }

    it('opens on the resume already sent and leaves its mark alone when untouched', async () => {
        api.resolveApplicationDocuments.mockResolvedValue([
            { id: 'sent', name: 'resume.pdf', path: 'resume.pdf' },
        ])
        await mountTimeline('interview', [sent()])
        await addAppliedStep()
        await flushPromises()
        expect(wrapper.find('#status-event-resume').text()).toBe('resume.pdf')
        await save()

        expect(api.createApplicationTrackerStatus).toHaveBeenCalled()
        expect(api.setApplicationDocumentSent).not.toHaveBeenCalled()
    })

    it('only unmarks when the field is cleared', async () => {
        api.resolveApplicationDocuments.mockResolvedValue([
            { id: 'sent', name: 'resume.pdf', path: 'resume.pdf' },
        ])
        await mountTimeline('interview', [sent()])
        await addAppliedStep()
        await flushPromises()
        await wrapper.find('[aria-label="Clear Resume sent (optional)"]').trigger('click')
        await save()

        expect(api.setApplicationDocumentSent.mock.calls).toEqual([['sent', false, undefined]])
        expect(api.linkApplicationDocument).not.toHaveBeenCalled()
    })
})

describe('losing the open step', () => {
    const LOST = 'This event was removed, so your changes to it were not saved.'

    it.each([
        ['pay form', 'Attach pay'],
        ['event form', 'Edit'],
    ])('closes the %s, shows why and unlocks the rail', async (_, open) => {
        await mountTimeline('offer')
        await button(open)!.trigger('click')
        await flushPromises()
        expect(wrapper.findComponent(TimelineRail).props('locked')).toBe(true)

        await wrapper.setProps({ statuses: [] })
        await flushPromises()

        expect(wrapper.findComponent(TimelineRail).props('locked')).toBe(false)
        expect(wrapper.find('form').exists()).toBe(false)
        expect(wrapper.text()).toContain(LOST)
    })

    it('leaves no step selected when others remain', async () => {
        await mountTimeline('offer')
        await button('Attach pay')!.trigger('click')
        const other = buildApplicationTrackerStatus({ id: 'other', completed: false })

        await wrapper.setProps({ statuses: [other] })
        await flushPromises()

        expect(wrapper.findComponent(TimelineRail).props('selectedId')).toBeNull()
        expect(wrapper.text()).toContain(LOST)
    })

    it('keeps the message when a pay save finishes after the step is lost', async () => {
        await mountTimeline('offer')
        let finish!: () => void
        vi.spyOn(useApplicationStore(), 'setApplicationTrackerStatusPay').mockReturnValue(
            new Promise((r) => (finish = () => r(undefined))),
        )
        await button('Attach pay')!.trigger('click')
        wrapper.findComponent(StatusPayForm).vm.$emit('save', null, true)
        await wrapper.setProps({ statuses: [] })
        await flushPromises()
        finish()
        await flushPromises()

        expect(wrapper.text()).toContain(LOST)
    })
})

describe('offering the earlier steps (sc-555)', () => {
    const shown = vi.fn()
    // Exposes show() as the real popover does.
    const EarlierStub = defineComponent({
        props: { earlier: { type: Array as PropType<ApplicationTrackerStatus[]>, required: true } },
        setup(_props, { expose }) {
            expose({ show: shown, hide: () => undefined })
            return () => null
        },
    })
    const offered = () =>
        wrapper
            .findComponent(EarlierStub)
            .props('earlier')
            .map((s: ApplicationTrackerStatus) => s.id)

    async function mountTwo(firstDone: boolean) {
        const first = buildApplicationTrackerStatus({
            id: 'first',
            completed: firstDone,
            eventDate: new Date(2026, 0, 1),
        })
        const step = buildApplicationTrackerStatus({
            id: 'step',
            completed: false,
            eventDate: new Date(2026, 0, 5),
        })
        tracker = buildApplicationTracker({ id: 'tracker', statuses: [first, step] })
        seedApplicationTrackers([tracker])
        api.updateApplicationTrackerStatus.mockImplementation((u) =>
            Promise.resolve({ ...step, ...u, compensation: null } as ApplicationTrackerStatus),
        )
        wrapper = mount(ApplicationTimelineDetails, {
            props: { trackerId: 'tracker', statuses: [first, step], now: new Date(2026, 0, 3) },
            global: { stubs: { ...STUBS, EarlierEventsPopover: EarlierStub } },
        })
        wrapper.findComponent(TimelineRail).vm.$emit('select', 'step')
        await flushPromises()
    }

    beforeEach(() => shown.mockClear())

    it('opens the popup with the earlier steps not yet done once a step is marked happened', async () => {
        await mountTwo(false)
        await button('Mark as happened')!.trigger('click')
        await flushPromises()
        expect(shown).toHaveBeenCalledOnce()
        expect(offered()).toEqual(['first'])
    })

    it('stays shut when every earlier step is done', async () => {
        await mountTwo(true)
        await button('Mark as happened')!.trigger('click')
        await flushPromises()
        expect(shown).not.toHaveBeenCalled()
    })
})

// covers TL-52, TL-53
describe('moving a step from the keyboard', () => {
    const ask = vi.fn<() => Promise<boolean>>()

    function mountSteps(dates: Record<string, Date | null>) {
        vi.stubGlobal('CSS', { escape: (value: string) => value })
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                disconnect() {}
            },
        )
        // jsdom has no popover API.
        HTMLElement.prototype.showPopover = () => {}
        HTMLElement.prototype.hidePopover = () => {}
        const statuses = Object.entries(dates).map(([id, eventDate], i) =>
            buildApplicationTrackerStatus({ id, status: id, eventDate, position: `a${i}` }),
        )
        tracker = buildApplicationTracker({ id: 'tracker', statuses })
        seedApplicationTrackers([tracker])
        wrapper = mount(ApplicationTimelineDetails, {
            props: { trackerId: 'tracker', statuses, now: new Date() },
            global: {
                stubs: {
                    ...STUBS,
                    TimelineRail: false,
                    ConfirmDialog: defineComponent({
                        setup: (_, { expose }) => (expose({ ask }), () => null),
                    }),
                },
            },
            attachTo: document.body,
        })
    }

    const move = vi.fn(() => Promise.resolve())
    beforeEach(() => {
        ask.mockReset()
        move.mockClear()
        vi.spyOn(useApplicationStore(), 'moveApplicationTrackerStatus').mockImplementation(move)
    })
    afterEach(() => vi.unstubAllGlobals())

    const step = (id: string) => wrapper.get<HTMLElement>(`[data-step-id="${id}"]`)

    async function arrow(
        id: string,
        key: 'ArrowLeft' | 'ArrowRight',
        init: KeyboardEventInit = {},
    ) {
        step(id).element.focus()
        const event = new KeyboardEvent('keydown', {
            key,
            code: key,
            ctrlKey: true,
            shiftKey: true,
            bubbles: true,
            cancelable: true,
            ...init,
        })
        step(id).element.dispatchEvent(event)
        await flushPromises()
        return event.defaultPrevented
    }

    it('takes it one place each way, keeping the focus', async () => {
        mountSteps({ a: null, b: null, c: null })

        expect(await arrow('b', 'ArrowLeft')).toBe(true)
        expect(move).toHaveBeenLastCalledWith('tracker', 'b', 'a', false)
        await arrow('b', 'ArrowRight')
        expect(move).toHaveBeenLastCalledWith('tracker', 'b', null, false)
        expect(document.activeElement).toBe(step('b').element)
    })

    it('leaves the ends, and Alt with an arrow, alone', async () => {
        mountSteps({ a: null, b: null })

        await arrow('a', 'ArrowLeft')
        await arrow('b', 'ArrowRight')
        expect(
            await arrow('a', 'ArrowRight', { ctrlKey: false, shiftKey: false, altKey: true }),
        ).toBe(false)

        expect(move).not.toHaveBeenCalled()
    })

    it('asks before clearing a date it would put out of order, as a drag does', async () => {
        mountSteps({ a: new Date(2026, 0, 1), b: new Date(2026, 0, 2) })

        ask.mockResolvedValueOnce(false)
        await arrow('b', 'ArrowLeft')
        expect(move).not.toHaveBeenCalled()

        ask.mockResolvedValueOnce(true)
        await arrow('b', 'ArrowLeft')
        expect(move).toHaveBeenCalledWith('tracker', 'b', 'a', true)
    })

    it('is off while the editor is open', async () => {
        mountSteps({ a: null, b: null })
        await step('a').trigger('click')
        await openEditor()

        await arrow('a', 'ArrowRight')
        await step('a').trigger('contextmenu')

        expect(move).not.toHaveBeenCalled()
        expect(wrapper.findAll('[role="menuitem"]')).toHaveLength(0)
    })

    it("offers the same moves in a step's menu", async () => {
        mountSteps({ a: null, b: null })

        await step('a').trigger('contextmenu')
        await flushPromises()
        const items = wrapper.findAll<HTMLButtonElement>('[role="menuitem"]')
        expect(items.map((b) => [b.text(), b.element.disabled])).toEqual([
            ['Move earlier', true],
            ['Move later', false],
        ])
        await items[1].trigger('click')
        await flushPromises()

        expect(move).toHaveBeenCalledWith('tracker', 'a', null, false)
    })
})
