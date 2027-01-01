// The interviews on Outside work, Education and Awards, as their sections host them: what
// each starts on, and what "Save changes" writes. Outside work saves every change in one
// call; a saved education or award is updated whole; a new one's card is filled and saved
// by its own Save. Each Save keeps the transcript as history. Main is faked through window.api.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import AwardSection from '../../../src/components/journal/AwardSection.vue'
import EducationForm from '../../../src/components/journal/EducationForm.vue'
import EducationSection from '../../../src/components/journal/EducationSection.vue'
import StandaloneEntriesSection from '../../../src/components/journal/StandaloneEntriesSection.vue'
import type {
    InterviewEventBody,
    InterviewWorkingCopy,
    SavedInterview,
} from '../../../src/shared/ai'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJournalStore } from '../../../src/store/journal'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildAiProvider,
    buildAward,
    buildDeviceSettings,
    buildEducation,
    buildJournalEntry,
    buildWorkExperience,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeAll(() => {
    // jsdom has no modal dialogs or element scrolling.
    HTMLElement.prototype.scrollTo = () => {}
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

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.startInterview.mockResolvedValue(undefined)
    api.sendInterviewMessage.mockResolvedValue(undefined)
    api.stopInterview.mockResolvedValue(undefined)
    api.getOpenInterview.mockResolvedValue(null)
    api.deleteInterview.mockResolvedValue(undefined)
    api.finishInterview.mockResolvedValue(undefined)
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.getJournalEntryTypes.mockResolvedValue([])
    useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
})

afterEach(() => {
    wrapper.unmount()
})

// The sections take no props, so they share one component type.
async function mountSection(section: typeof EducationSection) {
    wrapper = mount(section, { attachTo: document.body })
    await flushPromises()
}

const buttons = (text: string) =>
    wrapper
        .findAll('button')
        .filter((b) => b.text().trim() === text || b.attributes('aria-label') === text)

function button(text: string) {
    const found = buttons(text)
    expect(found, text).toHaveLength(1)
    return found[0]
}

const startOptions = () => api.startInterview.mock.calls.at(-1)![1]
const emit = (body: InterviewEventBody) =>
    api.emit('onInterviewEvent', {
        ...body,
        sessionId: api.startInterview.mock.calls.at(-1)![0],
    })
const transcriptId = () => startOptions().transcriptId

/** Opens the dialog, starts on `start`, and has the AI hand over `copy` and the turn. */
async function interview(
    copy: InterviewWorkingCopy,
    { opener = 'Interview me', start = copy } = {},
) {
    await button(opener).trigger('click')
    await flushPromises()
    await button('Start interview').trigger('click')
    await flushPromises()
    emit({ type: 'workingCopy', workingCopy: start, changed: [] })
    emit({ type: 'workingCopy', workingCopy: copy, changed: [] })
    emit({ type: 'text', text: 'Anything else?' })
    emit({ type: 'turnEnd' })
    await flushPromises()
}

const heading = () => wrapper.find('#interview-title').text()

describe('Outside work', () => {
    const reader = buildJournalEntry({ id: 'reader', title: 'Feed reader' })
    const meetup = buildJournalEntry({ id: 'meetup', title: 'Meetup' })
    const entry = (ref: string, fields: Partial<InterviewWorkingCopy['entries'][number]>) => ({
        ref,
        type: 'project',
        title: ref,
        startMonth: null,
        endMonth: null,
        description: null,
        keyMetrics: [],
        tags: [],
        ...fields,
    })

    beforeEach(() => {
        useJournalStore().standaloneEntries = [reader, meetup]
    })

    it('starts on the whole section, with no form', async () => {
        await mountSection(StandaloneEntriesSection)
        await interview({ subject: null, entries: [] })
        expect(startOptions()).toMatchObject({ target: { kind: 'outsideWork', id: null } })
        expect(startOptions()).not.toHaveProperty('draft')
        expect(heading()).toBe('Interview: Outside work')
        expect(wrapper.find('#interview-draft-title').text()).toBe('Outside work')
    })

    it('saves every change in one call, then keeps the conversation as history', async () => {
        api.saveStandaloneJournalEntries.mockResolvedValue({
            entries: [],
            createdIds: ['new'],
            removedIds: ['meetup'],
        })
        await mountSection(StandaloneEntriesSection)
        await interview(
            {
                subject: null,
                entries: [
                    entry('entry-1', { id: 'reader', title: 'Feed reader v2', updated: true }),
                    entry('entry-2', { id: 'meetup', title: 'Meetup', removal: { reason: 'Dup' } }),
                    entry('new-1', { title: 'Chess engine' }),
                ],
            },
            {
                start: {
                    subject: null,
                    entries: [
                        entry('entry-1', { id: 'reader', title: 'Feed reader' }),
                        entry('entry-2', { id: 'meetup', title: 'Meetup' }),
                    ],
                },
            },
        )
        await button('Save changes').trigger('click')
        await flushPromises()

        expect(api.saveStandaloneJournalEntries).toHaveBeenCalledExactlyOnceWith({
            created: [expect.objectContaining({ title: 'Chess engine' })],
            updated: [expect.objectContaining({ id: 'reader', title: 'Feed reader v2' })],
            removed: ['meetup'],
        })
        expect(api.finishInterview).toHaveBeenCalledExactlyOnceWith(transcriptId(), null)
    })

    it('shows a refused save and keeps the interview', async () => {
        api.saveStandaloneJournalEntries.mockRejectedValue(new Error('Highlight "x": no'))
        await mountSection(StandaloneEntriesSection)
        await interview({ subject: null, entries: [entry('new-1', { title: 'x' })] })
        await button('Save changes').trigger('click')
        await flushPromises()

        expect(wrapper.find('[role="alert"]').text()).toContain('no')
        expect(api.finishInterview).not.toHaveBeenCalled()
        expect(button('Continue interview').exists()).toBe(true)
    })

    it('has no interview with AI features off', async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: false })
        await mountSection(StandaloneEntriesSection)
        expect(buttons('Interview me')).toHaveLength(0)
    })
})

describe('Education', () => {
    const FIELDS = {
        school: 'MIT',
        degree: 'BSc',
        fieldOfStudy: 'Physics',
        gpa: null,
        startMonth: '2014-09',
        endMonth: '2018-05',
        graduated: true,
        description: 'Thesis on lasers.',
        tags: ['Optics'],
    }

    it("starts a new one's interview from the card's form", async () => {
        await mountSection(EducationSection)
        await button('Add education').trigger('click')
        await wrapper.find('#education-new-school').setValue('MIT')
        await interview({ subject: { ...FIELDS, school: '' }, entries: [] })

        expect(startOptions()).toMatchObject({ target: { kind: 'education', id: null } })
        expect(startOptions().draft).toMatchObject({ school: 'MIT' })
        expect(heading()).toBe('Interview: MIT')
        expect(button('Save changes').attributes('disabled')).toBeDefined()
        expect(wrapper.text()).toContain('The education needs a school first.')
    })

    it("fills the card from the draft, and the card's Save writes it and keeps the history", async () => {
        api.createEducation.mockResolvedValue('edu-new')
        api.getAllEducation.mockResolvedValue([])
        await mountSection(EducationSection)
        await button('Add education').trigger('click')
        await interview({ subject: FIELDS, entries: [] })
        await button('Save changes').trigger('click')
        await flushPromises()

        expect((wrapper.find('#education-new-school').element as HTMLInputElement).value).toBe(
            'MIT',
        )
        expect(api.createEducation).not.toHaveBeenCalled()
        // Save changes ends the interview: no Continue or Discard is left on the card.
        expect(api.stopInterview).toHaveBeenCalled()
        expect(button('Interview me').exists()).toBe(true)
        expect(buttons('Discard interview')).toHaveLength(0)
        await wrapper.find('#education-new-form').trigger('submit')
        await flushPromises()
        expect(api.createEducation).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ school: 'MIT', fieldOfStudy: 'Physics' }),
            undefined,
        )
        expect(api.finishInterview).toHaveBeenCalledExactlyOnceWith(transcriptId(), 'edu-new')
    })

    it("deletes the conversation Save changes ended when the card's Cancel drops it", async () => {
        await mountSection(EducationSection)
        await button('Add education').trigger('click')
        await interview({ subject: FIELDS, entries: [] })
        const id = transcriptId()
        await button('Save changes').trigger('click')
        await flushPromises()
        wrapper.findComponent(EducationForm).vm.$emit('cancel')
        await flushPromises()

        expect(api.deleteInterview).toHaveBeenCalledWith(id)
        expect(api.finishInterview).not.toHaveBeenCalled()
    })

    it('reopens the card with the form as last sent when an unfinished one is found', async () => {
        const saved: SavedInterview = {
            id: 'transcript',
            draft: { ...FIELDS, school: 'Caltech' },
            messages: [{ role: 'assistant', text: 'Hi' }],
            workingCopy: { subject: FIELDS, entries: [] },
            startCopy: null,
            usage: null,
        }
        api.getOpenInterview.mockImplementation((target) =>
            Promise.resolve(target.kind === 'education' && target.id === null ? saved : null),
        )
        await mountSection(EducationSection)

        expect((wrapper.find('#education-new-school').element as HTMLInputElement).value).toBe(
            'Caltech',
        )
        expect(button('Continue interview').exists()).toBe(true)
    })

    it('saves a saved one whole from its interview, and keeps the history', async () => {
        useJournalStore().education = [buildEducation({ id: 'edu', ...FIELDS })]
        api.updateEducation.mockImplementation((input) => Promise.resolve(input as never))
        await mountSection(EducationSection)
        await interview(
            { subject: { ...FIELDS, fieldOfStudy: 'Optics' }, entries: [] },
            { start: { subject: FIELDS, entries: [] } },
        )

        expect(startOptions()).toMatchObject({ target: { kind: 'education', id: 'edu' } })
        expect(startOptions()).not.toHaveProperty('draft')
        await button('Save changes').trigger('click')
        await flushPromises()
        expect(api.updateEducation).toHaveBeenCalledExactlyOnceWith({
            id: 'edu',
            ...FIELDS,
            fieldOfStudy: 'Optics',
        })
        expect(api.finishInterview).toHaveBeenCalledExactlyOnceWith(transcriptId(), 'edu')
    })
})

// covers JRN-AI-42
it("leaves an education's fields as an undo put them while its interview was open", async () => {
    const fields = {
        school: 'MIT',
        degree: 'Imported degree',
        fieldOfStudy: null,
        gpa: null,
        startMonth: null,
        endMonth: null,
        graduated: true,
        description: null,
        tags: [],
    }
    const journal = useJournalStore()
    journal.education = [buildEducation({ id: 'edu', ...fields })]
    api.updateEducation.mockImplementation((input) => Promise.resolve(input as never))
    await mountSection(EducationSection)
    await interview(
        { subject: { ...fields, fieldOfStudy: 'Optics' }, entries: [] },
        { start: { subject: fields, entries: [] } },
    )
    journal.education = [buildEducation({ id: 'edu', ...fields, degree: 'BSc' })]
    await flushPromises()
    await button('Save changes').trigger('click')
    await flushPromises()
    expect(api.updateEducation).toHaveBeenCalledExactlyOnceWith({
        id: 'edu',
        ...fields,
        degree: 'BSc',
        fieldOfStudy: 'Optics',
    })
})

it("edits an education's fields in the draft panel, which has no highlights", async () => {
    useJournalStore().education = [buildEducation({ id: 'edu', school: 'MIT' })]
    const fields = {
        school: 'MIT',
        degree: null,
        fieldOfStudy: null,
        gpa: null,
        startMonth: null,
        endMonth: null,
        graduated: true,
        description: null,
        tags: [],
    }
    api.editInterview.mockResolvedValue({
        workingCopy: { subject: { ...fields, school: 'Caltech' }, entries: [] },
        note: 'You edited the education',
    })
    await mountSection(EducationSection)
    await interview({ subject: fields, entries: [] })
    expect(wrapper.find('#interview-draft-title').text()).toBe('Education')
    expect(wrapper.text()).not.toContain('Highlights')

    await wrapper.find('[data-draft-item="education"] button').trigger('click')
    await wrapper.find('#interview-education-school').setValue('Caltech')
    await wrapper.find('#interview-education-form').trigger('submit')
    await flushPromises()
    expect(api.editInterview).toHaveBeenCalledExactlyOnceWith(transcriptId(), {
        op: 'set',
        fields: { ...fields, school: 'Caltech' },
    })
})

describe('Awards', () => {
    const FIELDS = {
        name: 'Best paper',
        issuer: 'IEEE',
        receivedMonth: '2023-05',
        description: null,
        tags: [],
    }

    beforeEach(() => {
        useJournalStore().workExperiences = [buildWorkExperience({ id: 'job', title: 'Engineer' })]
    })

    it('fills the new card from the draft, keeping the job picked there', async () => {
        await mountSection(AwardSection)
        await button('Add award').trigger('click')
        await wrapper.find('#award-new-experience').trigger('click')
        await wrapper
            .findAll('#award-new-experience-list [role="option"]')
            .find((o) => o.text() === 'Engineer')!
            .trigger('mousedown')
        await interview({ subject: FIELDS, entries: [] })

        expect(startOptions().draft).not.toHaveProperty('workExperienceId')
        await button('Save changes').trigger('click')
        await flushPromises()
        expect((wrapper.find('#award-new-name').element as HTMLInputElement).value).toBe(
            'Best paper',
        )
        expect(wrapper.find('#award-new-experience').text()).toBe('Engineer')
    })

    it('saves a saved one, keeping the job it came from', async () => {
        useJournalStore().awards = [buildAward({ id: 'aw', name: 'Old', workExperienceId: 'job' })]
        api.updateAward.mockImplementation((input) => Promise.resolve(input as never))
        await mountSection(AwardSection)
        await interview(
            { subject: FIELDS, entries: [] },
            {
                start: {
                    subject: { ...FIELDS, name: 'Old', issuer: null, receivedMonth: null },
                    entries: [],
                },
            },
        )

        expect(heading()).toBe('Interview: Old')
        await button('Save changes').trigger('click')
        await flushPromises()
        expect(api.updateAward).toHaveBeenCalledExactlyOnceWith({
            id: 'aw',
            ...FIELDS,
            workExperienceId: 'job',
        })
        expect(api.finishInterview).toHaveBeenCalledExactlyOnceWith(transcriptId(), 'aw')
    })

    it('holds Save changes while the award has no name', async () => {
        useJournalStore().awards = [buildAward({ id: 'aw', name: 'Old' })]
        await mountSection(AwardSection)
        await interview({ subject: { ...FIELDS, name: '' }, entries: [] })
        expect(button('Save changes').attributes('disabled')).toBeDefined()
        expect(wrapper.text()).toContain('The award needs a name first.')
    })
})

// A journal has one of these per saved item and section, and most visits open none.
describe("A saved item's dialog", () => {
    const saved: SavedInterview = {
        id: 'transcript',
        draft: null,
        messages: [{ role: 'assistant', text: 'Where did you study?' }],
        workingCopy: null,
        startCopy: null,
        usage: null,
    }
    const dialog = () => wrapper.find('dialog')

    beforeEach(() => {
        useJournalStore().education = [buildEducation({ id: 'edu', school: 'MIT' })]
        useJournalStore().awards = [buildAward({ id: 'aw', name: 'Best paper' })]
    })

    it.each([
        ['Outside work', StandaloneEntriesSection],
        ['an education', EducationSection],
        ['an award', AwardSection],
    ])('is not built for %s until it first opens, and opens as it is built', async (_, section) => {
        await mountSection(section)
        expect(dialog().exists()).toBe(false)

        await button('Interview me').trigger('click')
        await flushPromises()
        expect(dialog().attributes('open')).toBeDefined()
    })

    it('stays built once hidden, and opens again with what was typed', async () => {
        await mountSection(EducationSection)
        await button('Interview me').trigger('click')
        await flushPromises()
        await wrapper.find('#interview-reply').setValue('half an answer')
        await button('Hide interview').trigger('click')
        await flushPromises()
        expect(dialog().attributes('open')).toBeUndefined()

        await button('Interview me').trigger('click')
        await flushPromises()
        expect(dialog().attributes('open')).toBeDefined()
        expect((wrapper.find('#interview-reply').element as HTMLTextAreaElement).value).toBe(
            'half an answer',
        )
    })

    it('is gone with AI turned off, and not back until asked for with AI on again', async () => {
        const device = useDeviceSettingsStore()
        await mountSection(EducationSection)
        await button('Interview me').trigger('click')
        await flushPromises()

        device.settings = buildDeviceSettings({ aiFeaturesEnabled: false })
        await flushPromises()
        expect(dialog().exists()).toBe(false)
        device.settings = buildDeviceSettings({ aiFeaturesEnabled: true })
        await flushPromises()
        expect(dialog().exists()).toBe(false)

        await button('Interview me').trigger('click')
        await flushPromises()
        expect(dialog().attributes('open')).toBeDefined()
    })

    it('shows an unfinished interview found on the page, built only when continued', async () => {
        api.getOpenInterview.mockImplementation((target) =>
            Promise.resolve(target.id === 'edu' ? saved : null),
        )
        await mountSection(EducationSection)
        expect(dialog().exists()).toBe(false)

        await button('Continue interview').trigger('click')
        await flushPromises()
        expect(dialog().attributes('open')).toBeDefined()
        expect(dialog().text()).toContain('Where did you study?')
    })
})
