// The interview dialog's draft panel: the working copy beside the chat. Guards
// what keeps the AI and the user from writing over each other (the panel locks
// while the AI replies, and the next message waits for an open edit), that an
// edit reaches main whole, and that the hand-off to the form is the working copy.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { effectScope, type EffectScope } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import InterviewDialog from '../../../src/components/journal/InterviewDialog.vue'
import { clearAiTrace, recordAiTrace, showFullAiMessages } from '../../../src/composables/aiTrace'
import { devFeaturesEnabled } from '../../../src/composables/devFeatures'
import { useInterview } from '../../../src/composables/interview'
import {
    type InterviewEventBody,
    type InterviewExperienceFields,
    type InterviewWorkingCopy,
    type InterviewWorkingEntry,
} from '../../../src/shared/ai'
import { useJournalStore } from '../../../src/store/journal'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi, savedDevicePatch } from '../helpers/api'
import {
    buildAiProvider,
    buildCompany,
    buildDeviceSettings,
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

const entry = (ref: string, extra: Partial<InterviewWorkingEntry> = {}): InterviewWorkingEntry => ({
    ref,
    type: 'project',
    title: `Entry ${ref}`,
    startMonth: null,
    endMonth: null,
    description: null,
    keyMetrics: [],
    tags: [],
    ...extra,
})

/** These dialogs are on jobs, so their copies have a job's fields. */
type JobCopy = InterviewWorkingCopy<InterviewExperienceFields>

const COPY: JobCopy = {
    subject: {
        title: 'Engineer',
        companyName: 'Acme',
        startMonth: '2021-03',
        endMonth: null,
        current: true,
        description: null,
        tags: ['Go'],
    },
    entries: [entry('new-1', { title: 'Billing' })],
}

let api: FakeApi
let scope: EffectScope
let interview: ReturnType<typeof useInterview>
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.startInterview.mockResolvedValue(undefined)
    api.sendInterviewMessage.mockResolvedValue(undefined)
    api.stopInterview.mockResolvedValue(undefined)
    api.editInterview.mockResolvedValue({ workingCopy: COPY, note: 'You edited the job' })
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.updateDeviceSettings.mockImplementation(savedDevicePatch)
    useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
    scope = effectScope()
    interview = scope.run(() => useInterview())!
})

afterEach(() => {
    wrapper.unmount()
    scope.stop()
})

function mountDialog(experienceId?: string) {
    wrapper = mount(InterviewDialog, {
        attachTo: document.body,
        props: {
            modelValue: true,
            interview,
            target: { kind: 'job', id: experienceId ?? null },
            ...(!experienceId && { draft: COPY.subject }),
        },
    })
}

/** A new interview and dialog, as when the next one starts. */
function remount() {
    wrapper.unmount()
    scope.stop()
    scope = effectScope()
    interview = scope.run(() => useInterview())!
}

const sessionId = () => api.startInterview.mock.calls.at(-1)![0]
const emit = async (body: InterviewEventBody) => {
    api.emit('onInterviewEvent', { ...body, sessionId: sessionId() })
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
const panel = () => wrapper.find('section[aria-labelledby="interview-draft-title"]')
const item = (key: string) => wrapper.find(`[data-draft-item="${key}"]`)
const itemButton = (key: string, text: string) =>
    item(key)
        .findAll('button')
        .find((b) => b.text().trim() === text || b.attributes('aria-label') === text)!
const sendButton = () => wrapper.find('form:has(#interview-reply) button[type="submit"]')

/** Starts, gets the working copy and the first question: the user's turn. */
async function startWaiting(copy: InterviewWorkingCopy = COPY, experienceId?: string) {
    mountDialog(experienceId)
    await flushPromises()
    await button('Start interview').trigger('click')
    await flushPromises()
    await emit({ type: 'workingCopy', workingCopy: copy, changed: [] })
    await emit({ type: 'text', text: 'What did you build?' })
    await emit({ type: 'turnEnd' })
}

describe('the title', () => {
    const title = () => wrapper.find('#interview-title').text()

    it("names a new job from the form's title and company", async () => {
        mountDialog()
        await flushPromises()
        expect(title()).toBe('Interview: Engineer at Acme')
    })

    it('reads "Interview me" while the form has no title', async () => {
        wrapper = mount(InterviewDialog, {
            props: {
                modelValue: true,
                interview,
                target: { kind: 'job', id: null },
                draft: { ...COPY.subject, title: ' ' },
            },
        })
        await flushPromises()
        expect(title()).toBe('Interview me')
    })

    it('names a saved job', async () => {
        const saved = buildWorkExperience({
            title: 'Lead',
            company: buildCompany({ name: 'Initech' }),
        })
        useJournalStore().workExperiences = [saved]
        mountDialog(saved.id)
        await flushPromises()
        expect(title()).toBe('Interview: Lead at Initech')
    })
})

describe('the draft panel', () => {
    it('is not there before the interview starts', async () => {
        mountDialog()
        await flushPromises()
        expect(panel().exists()).toBe(false)
    })

    it('shows the job and its entries once the working copy arrives', async () => {
        await startWaiting()
        expect(panel().exists()).toBe(true)
        expect(item('experience').text()).toContain('Engineer')
        expect(item('experience').text()).toContain('Acme')
        expect(item('new-1').text()).toContain('Billing')
    })

    it('says so when there are no entries yet, and when there is no title', async () => {
        await startWaiting({ subject: { ...COPY.subject, title: '' }, entries: [] })
        expect(panel().text()).toContain('No highlights yet.')
        expect(item('experience').text()).toContain('No title yet')
    })

    it('highlights what the AI just changed until the user sends something', async () => {
        await startWaiting()
        await wrapper.find('#interview-reply').setValue('More')
        await wrapper.find('form:has(#interview-reply)').trigger('submit')
        await flushPromises()
        await emit({ type: 'workingCopy', workingCopy: COPY, changed: ['new-1'] })
        expect(item('new-1').classes()).toContain('bg-ai-50')
        expect(item('experience').classes()).not.toContain('bg-ai-50')
        await emit({ type: 'turnEnd' })
        await wrapper.find('#interview-reply').setValue('Next')
        await wrapper.find('form:has(#interview-reply)').trigger('submit')
        await flushPromises()
        expect(item('new-1').classes()).not.toContain('bg-ai-50')
    })
})

describe('locking', () => {
    it('locks the panel while the AI replies, and unlocks on its turn end', async () => {
        await startWaiting()
        await wrapper.find('#interview-reply').setValue('More')
        await wrapper.find('form:has(#interview-reply)').trigger('submit')
        await flushPromises()
        expect(panel().text()).toContain('Locked while the AI replies')
        expect(itemButton('experience', 'Edit').attributes('disabled')).toBeDefined()
        expect(itemButton('new-1', 'Edit').attributes('disabled')).toBeDefined()

        await emit({ type: 'turnEnd' })
        expect(panel().text()).not.toContain('Locked while the AI replies')
        expect(itemButton('experience', 'Edit').attributes('disabled')).toBeUndefined()
    })

    it('holds the next message and Save changes back while an edit is open', async () => {
        await startWaiting()
        await wrapper.find('#interview-reply').setValue('More')
        await itemButton('new-1', 'Edit').trigger('click')
        expect(wrapper.text()).toContain('Save or cancel your edit to the draft first.')
        expect(sendButton().attributes('disabled')).toBeDefined()
        expect(button('Save changes').attributes('disabled')).toBeDefined()

        await wrapper.find('#interview-reply').trigger('keydown', { key: 'Enter' })
        await flushPromises()
        expect(api.sendInterviewMessage).not.toHaveBeenCalled()

        await itemButton('new-1', 'Cancel').trigger('click')
        expect(wrapper.text()).not.toContain('Save or cancel your edit to the draft first.')
        expect(sendButton().attributes('disabled')).toBeUndefined()
    })

    it('opens one edit at a time', async () => {
        await startWaiting()
        await itemButton('experience', 'Edit').trigger('click')
        expect(itemButton('new-1', 'Edit').attributes('disabled')).toBeDefined()
    })
})

describe('editing', () => {
    it('sends the whole job and closes the form', async () => {
        await startWaiting()
        await itemButton('experience', 'Edit').trigger('click')
        await wrapper.find('#interview-job-title').setValue('Lead Engineer')
        await item('experience').find('form').trigger('submit')
        await flushPromises()
        expect(api.editInterview).toHaveBeenCalledExactlyOnceWith(expect.any(String), {
            op: 'set',
            fields: { ...COPY.subject, title: 'Lead Engineer' },
        })
        expect(item('experience').find('form').exists()).toBe(false)
        expect(wrapper.text()).toContain('You edited the job')
    })

    it('sends the whole entry by its ref', async () => {
        await startWaiting()
        await itemButton('new-1', 'Edit').trigger('click')
        await wrapper.find('#interview-entry-new-1-title').setValue('Billing v2')
        await item('new-1').find('form').trigger('submit')
        await flushPromises()
        expect(api.editInterview).toHaveBeenCalledExactlyOnceWith(expect.any(String), {
            op: 'update',
            ref: 'new-1',
            fields: {
                type: 'project',
                title: 'Billing v2',
                startMonth: null,
                endMonth: null,
                description: null,
                keyMetrics: [],
                tags: [],
            },
        })
    })

    it('keeps the form open when main refuses the edit, and says why', async () => {
        await startWaiting()
        api.editInterview.mockRejectedValueOnce(
            new Error('Wait for the reply before editing the draft.'),
        )
        await itemButton('experience', 'Edit').trigger('click')
        await item('experience').find('form').trigger('submit')
        await flushPromises()
        expect(item('experience').find('form').exists()).toBe(true)
        expect(wrapper.text()).toContain('Wait for the reply before editing the draft.')
    })

    it('will not save a job without a title', async () => {
        await startWaiting()
        await itemButton('experience', 'Edit').trigger('click')
        await wrapper.find('#interview-job-title').setValue('  ')
        await item('experience').find('form').trigger('submit')
        expect(api.editInterview).not.toHaveBeenCalled()
        expect(item('experience').text()).toContain('Add a title.')
    })

    it('asks before removing an entry added in the interview', async () => {
        await startWaiting()
        await item('new-1').find('[aria-label="Remove highlight"]').trigger('click')
        expect(api.editInterview).not.toHaveBeenCalled()
        await openConfirms(wrapper)
        await wrapper
            .find('[role="alertdialog"]')
            .findAll('button')
            .find((b) => b.text().trim() === 'Remove')!
            .trigger('click')
        await flushPromises()
        expect(api.editInterview).toHaveBeenCalledWith(expect.any(String), {
            op: 'remove',
            ref: 'new-1',
        })
    })
})

describe('a saved job', () => {
    const SAVED: JobCopy = {
        subject: COPY.subject,
        entries: [
            entry('entry-1', { id: 'id-1', title: 'Billing', updated: true }),
            entry('entry-2', { id: 'id-2', title: 'Hiring', removal: { reason: 'Duplicate' } }),
            entry('entry-3', { id: 'id-3', title: 'Untouched' }),
            entry('new-1', { title: 'On-call' }),
        ],
    }

    it('marks entries New, Updated or Remove, with the reason, and leaves the rest plain', async () => {
        await startWaiting(SAVED, 'job-1')
        expect(item('entry-1').text()).toContain('Updated')
        expect(item('entry-2').text()).toContain('Remove')
        expect(item('entry-2').text()).toContain('Duplicate')
        expect(item('new-1').text()).toContain('New')
        expect(item('entry-3').text()).not.toMatch(/New|Updated|Remove/)
    })

    it('takes a suggested removal back with "Keep highlight"', async () => {
        await startWaiting(SAVED, 'job-1')
        await itemButton('entry-2', 'Keep highlight').trigger('click')
        await flushPromises()
        expect(api.editInterview).toHaveBeenCalledWith(expect.any(String), {
            op: 'keep',
            ref: 'entry-2',
        })
    })

    it('removes a saved entry without asking, since it can be kept again', async () => {
        await startWaiting(SAVED, 'job-1')
        await item('entry-1').find('[aria-label="Remove highlight"]').trigger('click')
        await flushPromises()
        expect(api.editInterview).toHaveBeenCalledWith(expect.any(String), {
            op: 'remove',
            ref: 'entry-1',
        })
    })

    it('hands the working copy to "Save changes"', async () => {
        await startWaiting(SAVED, 'job-1')
        await button('Save changes').trigger('click')
        expect(wrapper.emitted('apply')).toEqual([[SAVED]])
    })

    it('offers "Save changes" on a paused interview too', async () => {
        await startWaiting(SAVED, 'job-1')
        await emit({ type: 'ended' })
        expect(button('Start over').exists()).toBe(true)
        await button('Save changes').trigger('click')
        expect(wrapper.emitted('apply')).toEqual([[SAVED]])
    })
})

describe('copying the transcript', () => {
    const copyButton = () => wrapper.find('button[aria-label="Copy transcript"]')

    it('is not offered before there is a conversation', async () => {
        mountDialog()
        await flushPromises()
        expect(copyButton().exists()).toBe(false)
    })

    it('copies the whole conversation as text and says so', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined)
        Object.assign(navigator, { clipboard: { writeText } })
        await startWaiting()
        await copyButton().trigger('click')
        await flushPromises()
        expect(writeText).toHaveBeenCalledWith('Interviewer: What did you build?')
        expect(wrapper.find('button[aria-label="Copied"]').exists()).toBe(true)
    })

    it("says when it couldn't copy", async () => {
        Object.assign(navigator, {
            clipboard: { writeText: vi.fn().mockRejectedValue(new Error()) },
        })
        await startWaiting()
        await copyButton().trigger('click')
        await flushPromises()
        expect(wrapper.find(`button[aria-label="Couldn't copy"]`).exists()).toBe(true)
    })
})

describe('full AI messages', () => {
    afterEach(() => {
        devFeaturesEnabled.value = import.meta.env.DEV
        showFullAiMessages.value = false
        clearAiTrace()
    })

    const toggle = () => wrapper.find('button[aria-label="Full AI messages"]')
    // Inside the chat only: the draft panel has headings of its own.
    const blocks = () => wrapper.findAll('[aria-label="Conversation"] h3').map((h) => h.text())

    /** The opening turn as main would trace it. */
    function traceOpening() {
        const id = sessionId()
        recordAiTrace({
            sessionId: id,
            type: 'start',
            systemPrompt: 'Interview the user.',
            model: 'Sonnet',
        })
        recordAiTrace({
            sessionId: id,
            type: 'input',
            spans: [{ kind: 'system', text: 'The draft so far. Greet the user.' }],
        })
        recordAiTrace({
            sessionId: id,
            type: 'output',
            spans: [
                { kind: 'hidden', text: '🐤\n' },
                { kind: 'shown', text: 'What did you build?' },
            ],
        })
    }

    // covers DEV-16
    it('has no button with developer features off, and shows the chat as usual', async () => {
        devFeaturesEnabled.value = false
        showFullAiMessages.value = true
        await startWaiting()
        traceOpening()
        await flushPromises()
        expect(toggle().exists()).toBe(false)
        expect(blocks()).toEqual([])
        expect(wrapper.text()).toContain('What did you build?')
    })

    // covers DEV-16, DEV-17
    it('swaps the bubbles for the full exchange from its button', async () => {
        devFeaturesEnabled.value = true
        await startWaiting()
        traceOpening()
        expect(toggle().attributes('aria-pressed')).toBe('false')

        await toggle().trigger('click')
        expect(toggle().attributes('aria-pressed')).toBe('true')
        expect(blocks()).toEqual(['System prompt', 'To the model', 'From the model'])
        expect(wrapper.text()).toContain('The draft so far. Greet the user.')
        expect(wrapper.find('#interview-reply').exists()).toBe(true)

        await toggle().trigger('click')
        expect(blocks()).toEqual([])
    })
})

describe('filling in the form', () => {
    it('hands the working copy over at any point the user has the turn', async () => {
        await startWaiting()
        await button('Save changes').trigger('click')
        expect(wrapper.emitted('apply')).toEqual([[COPY]])
    })

    it('waits for a title, the reply, and an open edit', async () => {
        await startWaiting({ ...COPY, subject: { ...COPY.subject, title: '' } })
        expect(button('Save changes').attributes('disabled')).toBeDefined()
        expect(wrapper.text()).toContain('The job needs a title first.')

        remount()
        await startWaiting()
        await itemButton('new-1', 'Edit').trigger('click')
        expect(button('Save changes').attributes('disabled')).toBeDefined()
    })
})

// covers JRN-AI-36
describe('a company changed on the form (sc-651)', () => {
    const INITECH = { ...COPY, subject: { ...COPY.subject, companyName: 'Initech' } }
    const NOTE = 'You changed the company on the form to “Initech”'

    it('goes to main when the dialog is shown again, which may make it the draft', async () => {
        api.syncInterviewForm.mockResolvedValue({ workingCopy: INITECH, note: NOTE })
        await startWaiting()
        expect(api.syncInterviewForm).not.toHaveBeenCalled()
        await wrapper.setProps({ modelValue: false })
        await wrapper.setProps({ draft: INITECH.subject })
        await wrapper.setProps({ modelValue: true })
        await flushPromises()
        expect(api.syncInterviewForm).toHaveBeenCalledExactlyOnceWith(
            expect.any(String),
            INITECH.subject,
        )
        expect(panel().text()).toContain('Initech')
        expect(wrapper.text()).toContain(NOTE)
    })

    it('holds Save changes back until main has answered', async () => {
        let answer!: (v: null) => void
        api.syncInterviewForm.mockReturnValue(new Promise((resolve) => (answer = resolve)))
        await startWaiting(INITECH)
        expect(api.syncInterviewForm).toHaveBeenCalledOnce()
        expect(button('Save changes').attributes('disabled')).toBeDefined()
        answer(null)
        await flushPromises()
        expect(button('Save changes').attributes('disabled')).toBeUndefined()
    })

    it('waits for the reply it was shown during', async () => {
        api.syncInterviewForm.mockResolvedValue(null)
        mountDialog()
        await flushPromises()
        await button('Start interview').trigger('click')
        await flushPromises()
        await emit({ type: 'workingCopy', workingCopy: INITECH, changed: [] })
        expect(api.syncInterviewForm).not.toHaveBeenCalled()
        await emit({ type: 'turnEnd' })
        expect(api.syncInterviewForm).toHaveBeenCalledOnce()
    })

    it('is not sent on a saved job', async () => {
        await startWaiting(INITECH, buildWorkExperience().id)
        expect(api.syncInterviewForm).not.toHaveBeenCalled()
    })
})

// covers JRN-AI-34
describe("a provider that can't list its models", () => {
    const FAILED = "Couldn't list Antigravity's models."

    it('says so in place of Model, holds Start back, and brings the choice back on Try again', async () => {
        api.listAiProviders.mockResolvedValue([
            buildAiProvider({
                models: [],
                modelsError: { key: 'errors.ai.antigravity.modelsFailed' },
            }),
        ])
        mountDialog()
        await flushPromises()
        expect(wrapper.find('[role="alert"]').text()).toBe(FAILED)
        expect(wrapper.find('#interview-model').exists()).toBe(false)
        expect(button('Start interview').attributes('disabled')).toBeDefined()

        api.listAiProviders.mockResolvedValue([buildAiProvider()])
        await button('Try again').trigger('click')
        await flushPromises()
        expect(wrapper.text()).not.toContain(FAILED)
        expect(wrapper.find('#interview-model').exists()).toBe(true)
        expect(button('Start interview').attributes('disabled')).toBeUndefined()
    })
})
