// The new-experience card's interview controls: a hidden interview can be
// discarded without reopening it, which must stop the CLI in main, clear the
// conversation and leave the form alone. Main is faked through window.api.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import WorkExperienceSection from '../../../src/components/journal/WorkExperienceSection.vue'
import WorkExperienceForm from '../../../src/components/journal/WorkExperienceForm.vue'
import type {
    InterviewEventBody,
    InterviewWorkingCopy,
    SavedInterview,
} from '../../../src/shared/ai'
import { useCompanyStore } from '../../../src/store/companies'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJournalStore } from '../../../src/store/journal'
import { fakeApi, type FakeApi, savedUserPatch } from '../helpers/api'
import {
    buildAiProvider,
    buildCompany,
    buildDeviceSettings,
    buildJournalEntry,
    buildWorkExperience,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { openConfirms } from '../helpers/popover'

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

function mountSection(aiFeaturesEnabled = true) {
    useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled })
    wrapper = mount(WorkExperienceSection, {
        attachTo: document.body,
        global: {
            stubs: {
                RouterLink: { template: '<a><slot /></a>' },
            },
        },
    })
}

beforeEach(() => {
    api = fakeApi()
    api.startInterview.mockResolvedValue(undefined)
    api.sendInterviewMessage.mockResolvedValue(undefined)
    api.stopInterview.mockResolvedValue(undefined)
    api.getOpenInterview.mockResolvedValue(null)
    api.deleteInterview.mockResolvedValue(undefined)
    api.finishInterview.mockResolvedValue(undefined)
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.updateUser.mockImplementation(savedUserPatch)
})

afterEach(() => {
    wrapper.unmount()
})

const buttons = (text: string) =>
    wrapper
        .findAll('button')
        .filter((b) => b.text().trim() === text || b.attributes('aria-label') === text)

function button(text: string) {
    const found = buttons(text)
    expect(found, text).toHaveLength(1)
    return found[0]
}

const dialog = () => wrapper.find<HTMLDialogElement>('dialog[aria-labelledby="interview-title"]')
const confirmDialog = () => wrapper.find('[role="alertdialog"]')
const sessionId = () => api.startInterview.mock.calls.at(-1)![0]
const emit = (body: InterviewEventBody) =>
    api.emit('onInterviewEvent', { ...body, sessionId: sessionId() })

/** Opens a draft, starts an interview, lets Claude ask once, and hides the dialog. */
async function startAndHide({ answer }: { answer: boolean }) {
    await button('Add experience').trigger('click')
    await button('Interview me').trigger('click')
    await flushPromises()
    await button('Start interview').trigger('click')
    await flushPromises()
    emit({ type: 'text', text: 'What did you work on?' })
    emit({ type: 'turnEnd' })
    await flushPromises()
    if (answer) {
        await wrapper.find('#interview-reply').setValue('Payments')
        await wrapper.find('form:has(#interview-reply)').trigger('submit')
        await flushPromises()
    }
    await wrapper.find('[aria-label="Hide interview"]').trigger('click')
    await flushPromises()
    expect(dialog().element.open).toBe(false)
}

describe("a saved role's interview dialog", () => {
    it('is not built until it first opens, and opens as it is built', async () => {
        useJournalStore().workExperiences = [buildWorkExperience({ id: 'job', title: 'Engineer' })]
        mountSection()
        await flushPromises()
        expect(dialog().exists()).toBe(false)

        await button('Interview me').trigger('click')
        await flushPromises()
        expect(dialog().element.open).toBe(true)
    })
})

describe('discarding a hidden interview', () => {
    it('stops the session and the button goes back to "Interview me"', async () => {
        mountSection()
        await startAndHide({ answer: false })
        expect(button('Continue interview').exists()).toBe(true)

        await button('Discard interview').trigger('click')
        await flushPromises()

        expect(api.stopInterview).toHaveBeenCalledExactlyOnceWith(sessionId())
        expect(button('Interview me').exists()).toBe(true)
        expect(buttons('Continue interview')).toHaveLength(0)
        expect(buttons('Discard interview')).toHaveLength(0)
        expect(dialog().element.open).toBe(false)
    })

    it('is offered when hidden before Claude says anything', async () => {
        mountSection()
        await button('Add experience').trigger('click')
        await button('Interview me').trigger('click')
        await flushPromises()
        await button('Start interview').trigger('click')
        await flushPromises()
        await wrapper.find('[aria-label="Hide interview"]').trigger('click')

        expect(button('Continue interview').exists()).toBe(true)
        await button('Discard interview').trigger('click')
        await flushPromises()

        expect(api.stopInterview).toHaveBeenCalledExactlyOnceWith(sessionId())
        expect(button('Interview me').exists()).toBe(true)
    })

    it('does not ask first when nothing was answered', async () => {
        mountSection()
        await startAndHide({ answer: false })
        expect(confirmDialog().exists()).toBe(false)
        expect(button('Discard interview').attributes('popovertarget')).toBeUndefined()
    })

    it('asks first once there is an answer, and Cancel keeps it running', async () => {
        mountSection()
        await startAndHide({ answer: true })

        const trigger = button('Discard interview')
        await trigger.trigger('click')
        await flushPromises()
        await openConfirms(wrapper)
        expect(api.stopInterview).not.toHaveBeenCalled()
        expect(confirmDialog().text()).toContain(
            'Discard this interview? The conversation will be lost.',
        )
        expect(trigger.attributes('popovertarget')).toBe(confirmDialog().attributes('id'))

        await confirmDialog()
            .findAll('button')
            .find((b) => b.text().trim() === 'Cancel')!
            .trigger('click')
        await flushPromises()
        expect(api.stopInterview).not.toHaveBeenCalled()
        expect(button('Continue interview').exists()).toBe(true)
    })

    it('stops it when the discard is confirmed', async () => {
        mountSection()
        await startAndHide({ answer: true })

        await openConfirms(wrapper)
        await button('Discard').trigger('click')
        await flushPromises()

        expect(api.stopInterview).toHaveBeenCalledExactlyOnceWith(sessionId())
        expect(button('Interview me').exists()).toBe(true)
    })

    it('keeps what was typed into the form', async () => {
        mountSection()
        await button('Add experience').trigger('click')
        await wrapper.find('#experience-new-title').setValue('Staff Engineer')
        await button('Interview me').trigger('click')
        await flushPromises()
        await button('Start interview').trigger('click')
        await flushPromises()
        emit({ type: 'text', text: 'What did you work on?' })
        emit({ type: 'turnEnd' })
        await wrapper.find('[aria-label="Hide interview"]').trigger('click')

        await button('Discard interview').trigger('click')
        await flushPromises()

        expect(wrapper.find<HTMLInputElement>('#experience-new-title').element.value).toBe(
            'Staff Engineer',
        )
    })
})

describe('when discard is not offered', () => {
    it('is not shown before an interview starts', async () => {
        mountSection()
        await button('Add experience').trigger('click')
        expect(button('Interview me').exists()).toBe(true)
        expect(buttons('Discard interview')).toHaveLength(0)
    })

    it('is not shown with AI features off', async () => {
        mountSection(false)
        await button('Add experience').trigger('click')
        expect(buttons('Interview me')).toHaveLength(0)
        expect(buttons('Discard interview')).toHaveLength(0)
    })
})

// Save changes ended the first interview; a new one fills the form again.
describe('applying the interview while a highlight is open (sc-511)', () => {
    const COPY: InterviewWorkingCopy = {
        subject: {
            title: 'Engineer',
            companyName: null,
            startMonth: null,
            endMonth: null,
            current: false,
            description: null,
            tags: [],
        },
        entries: [
            {
                ref: 'new-1',
                type: 'project',
                title: 'Billing',
                startMonth: null,
                endMonth: null,
                description: null,
                keyMetrics: [],
                tags: [],
            },
        ],
    }

    // The dialog's draft panel has Edit buttons of its own.
    const pendingEdit = () =>
        wrapper
            .find('div:has(> h4)')
            .findAll('button')
            .find((b) => b.attributes('aria-label') === 'Edit')!

    async function interviewOnce() {
        await button('Interview me').trigger('click')
        await flushPromises()
        await button('Start interview').trigger('click')
        await flushPromises()
        emit({ type: 'workingCopy', workingCopy: COPY, changed: [] })
        emit({ type: 'text', text: 'What did you build?' })
        emit({ type: 'turnEnd' })
        await flushPromises()
    }

    async function fillFormFromInterview() {
        await button('Add experience').trigger('click')
        await interviewOnce()
        await button('Save changes').trigger('click')
        await flushPromises()
    }

    it('waits for the edit, and keeps it open', async () => {
        mountSection()
        await fillFormFromInterview()
        await pendingEdit().trigger('click')
        await interviewOnce()

        expect(button('Save changes').attributes('disabled')).toBeDefined()
        expect(dialog().text()).toContain('Finish editing the highlight first.')
        expect(button('Done').exists()).toBe(true)
    })

    it('can be used again once the edit is done', async () => {
        mountSection()
        await fillFormFromInterview()
        await pendingEdit().trigger('click')
        await button('Done').trigger('click')
        await interviewOnce()

        expect(button('Save changes').attributes('disabled')).toBeUndefined()
    })
})

describe('collapsing a company card (sc-515)', () => {
    const company = buildCompany()
    const toggle = () => wrapper.find('button[aria-controls^="experience-group-"]')
    const collapsed = () =>
        (wrapper.find('[id^="experience-group-"]').attributes('style') ?? '').includes(
            'display: none',
        )

    function mountWithRoles() {
        const newer = buildWorkExperience({
            company,
            title: 'Lead',
            startMonth: '2022-01',
            endMonth: '2023-01',
        })
        const older = buildWorkExperience({
            company,
            title: 'Engineer',
            startMonth: '2020-01',
            endMonth: '2021-12',
        })
        useJournalStore().workExperiences = [newer, older]
        mountSection(false)
        return { newer, older }
    }

    it('stays shut when its first role is deleted', async () => {
        const { older } = mountWithRoles()
        await toggle().trigger('click')
        expect(collapsed()).toBe(true)

        useJournalStore().workExperiences = [older]
        await flushPromises()

        expect(collapsed()).toBe(true)
    })

    it('stays shut when its first role is re-dated below another', async () => {
        const { newer, older } = mountWithRoles()
        await toggle().trigger('click')

        useJournalStore().workExperiences = [
            { ...newer, startMonth: '2018-01', endMonth: '2019-01' },
            older,
        ]
        await flushPromises()

        expect(collapsed()).toBe(true)
    })

    it('keeps its state, and the new card opens, when a newer stint there is added', async () => {
        const { newer, older } = mountWithRoles()
        await toggle().trigger('click')

        const elsewhere = buildWorkExperience({ startMonth: '2023-02', endMonth: '2024-01' })
        const returned = buildWorkExperience({
            company,
            startMonth: '2024-02',
            endMonth: '2025-01',
        })
        useJournalStore().workExperiences = [returned, elsewhere, newer, older]
        await flushPromises()

        const shut = wrapper
            .findAll('[id^="experience-group-"]')
            .map((g) => (g.attributes('style') ?? '').includes('display: none'))
        expect(shut).toEqual([false, false, true])
    })
})

describe('filling the form again with another company (sc-445)', () => {
    const copyAt = (companyName: string): InterviewWorkingCopy => ({
        subject: {
            title: 'Engineer',
            companyName,
            startMonth: null,
            endMonth: null,
            current: false,
            description: null,
            tags: [],
        },
        entries: [],
    })

    async function fill(companyName: string) {
        await button('Interview me').trigger('click')
        await flushPromises()
        await button('Start interview').trigger('click')
        await flushPromises()
        emit({ type: 'workingCopy', workingCopy: copyAt(companyName), changed: [] })
        emit({ type: 'turnEnd' })
        await flushPromises()
        await button('Save changes').trigger('click')
        await flushPromises()
    }

    it('switches the picked company to the one the interview now names', async () => {
        const acme = buildCompany({ name: 'Acme' })
        const initech = buildCompany({ name: 'Initech' })
        useCompanyStore().companies = [acme, initech]
        mountSection()
        await button('Add experience').trigger('click')

        await fill('Acme')
        await button('Interview me').trigger('click')
        expect(wrapper.find('#interview-title').text()).toBe('Interview: Engineer at Acme')
        await fill('Initech')
        await button('Interview me').trigger('click')

        expect(wrapper.find('#interview-title').text()).toBe('Interview: Engineer at Initech')
        expect(api.createCompany).not.toHaveBeenCalled()
    })

    // covers JRN-AI-6, JRN-WE-13
    it('leaves a company the interview names for Save to make, so Cancel leaves none (sc-536)', async () => {
        useCompanyStore().companies = [buildCompany({ name: 'Acme' })]
        api.createWorkExperienceWithEntries.mockResolvedValue(buildWorkExperience())
        mountSection()
        await button('Add experience').trigger('click')

        await fill('Globex')
        expect(api.createCompany).not.toHaveBeenCalled()

        wrapper.findComponent(WorkExperienceForm).vm.$emit('save')
        await flushPromises()
        expect(api.createWorkExperienceWithEntries).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                companyId: null,
                newCompany: expect.objectContaining({ name: 'Globex' }) as unknown,
            }),
        )
        expect(api.createCompany).not.toHaveBeenCalled()
    })

    // covers JRN-AI-36
    it('keeps a company the user picked on the form after a fill (sc-651)', async () => {
        const acme = buildCompany({ name: 'Acme' })
        const initech = buildCompany({ name: 'Initech' })
        useCompanyStore().companies = [acme, initech]
        // The first sync is the AI naming Acme on an empty form: main makes no edit.
        api.syncInterviewForm.mockResolvedValueOnce(null).mockResolvedValueOnce({
            workingCopy: copyAt('Initech'),
            note: 'You changed the company on the form to “Initech”',
        })
        mountSection()
        await button('Add experience').trigger('click')
        await button('Interview me').trigger('click')
        await flushPromises()
        await button('Start interview').trigger('click')
        await flushPromises()
        emit({ type: 'workingCopy', workingCopy: copyAt('Acme'), changed: [] })
        emit({ type: 'turnEnd' })
        await flushPromises()
        await wrapper.find('[aria-label="Hide interview"]').trigger('click')

        const form = wrapper.findComponent(WorkExperienceForm)
        form.vm.$emit('update:modelValue', { ...form.props('modelValue'), companyId: initech.id })
        await button('Continue interview').trigger('click')
        await flushPromises()
        expect(api.syncInterviewForm).toHaveBeenLastCalledWith(
            expect.any(String),
            expect.objectContaining({ companyName: 'Initech' }),
        )
        await button('Save changes').trigger('click')
        await flushPromises()

        await button('Interview me').trigger('click')
        expect(wrapper.find('#interview-title').text()).toBe('Interview: Engineer at Initech')
        expect(api.createCompany).not.toHaveBeenCalled()
    })
})

// covers JRN-AI-42
describe("a saved job's interview open across an undo (sc-742)", () => {
    const entry = (id: string, description: string) => ({
        id,
        type: 'project',
        title: id,
        startMonth: null,
        endMonth: null,
        description,
        keyMetrics: [],
        tags: [],
    })
    /** The job with what a resume import wrote, or as its undo leaves it. */
    const jobWith = (text: string) =>
        buildWorkExperience({
            id: 'job',
            title: 'Engineer',
            company: null,
            startMonth: '2020-01',
            endMonth: '2022-01',
            description: text,
            tags: [],
            entries: ['billing', 'search'].map((id) => buildJournalEntry(entry(id, text))),
        })
    const copyWith = (
        title: string,
        entries: InterviewWorkingCopy['entries'],
    ): InterviewWorkingCopy => ({
        subject: {
            title,
            companyName: null,
            startMonth: '2020-01',
            endMonth: '2022-01',
            current: false,
            description: 'imported',
            tags: [],
        },
        entries,
    })
    const billing = { ref: 'entry-1', ...entry('billing', 'imported') }
    const search = { ref: 'entry-2', ...entry('search', 'imported') }
    const START = copyWith('Engineer', [billing, search])
    const DONE = copyWith('Lead', [{ ...billing, title: 'Billing v2', updated: true }, search])

    async function undoThenSave() {
        useJournalStore().workExperiences = [jobWith('before')]
        await flushPromises()
        await button('Save changes').trigger('click')
        await flushPromises()

        const input = api.saveWorkExperienceWithEntries.mock.calls[0][0]
        expect(input.experience).toMatchObject({ id: 'job', title: 'Lead', description: 'before' })
        // The entry the interview left alone isn't written at all.
        expect(input.updated).toEqual([
            expect.objectContaining({
                id: 'billing',
                title: 'Billing v2',
                description: 'before',
            }),
        ])
    }

    beforeEach(() => {
        api.saveWorkExperienceWithEntries.mockResolvedValue({
            experience: jobWith('before'),
            createdIds: [],
            removedIds: [],
        })
        useJournalStore().workExperiences = [jobWith('imported')]
    })

    it('writes only what it changed, on top of the job as the undo left it', async () => {
        mountSection()
        await button('Interview me').trigger('click')
        await flushPromises()
        await button('Start interview').trigger('click')
        await flushPromises()
        emit({ type: 'workingCopy', workingCopy: START, changed: [] })
        emit({ type: 'workingCopy', workingCopy: DONE, changed: ['subject', 'entry-1'] })
        emit({ type: 'text', text: 'Anything else?' })
        emit({ type: 'turnEnd' })
        await flushPromises()
        await undoThenSave()
    })

    it('does so after coming back from disk too', async () => {
        const saved = {
            id: 'transcript',
            draft: null,
            messages: [{ role: 'assistant', text: 'Hi' }],
            workingCopy: DONE,
            startCopy: START,
            usage: null,
        } satisfies SavedInterview
        api.getOpenInterview.mockImplementation((target) =>
            Promise.resolve(target.id === 'job' ? saved : null),
        )
        mountSection()
        await flushPromises()
        await button('Continue interview').trigger('click')
        await undoThenSave()
    })
})
