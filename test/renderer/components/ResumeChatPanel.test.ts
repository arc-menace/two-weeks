// The AI chat panel under the editor: what the keys and buttons do with the
// chat's state. Guards that a refused message comes back to the box rather than
// vanishing, that Stop replaces Send only while the model has the turn, and that
// "Undo changes" is only live while it can still put the document back.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { computed } from 'vue'
import { clearAiTrace, recordAiTrace, showFullAiMessages } from '../../../src/composables/aiTrace'
import { resumeRunLabel } from '../../../src/composables/aiUsage'
import { devFeaturesEnabled } from '../../../src/composables/devFeatures'
import SelectField from '../../../src/components/ui/SelectField.vue'
import ResumeChatPanel from '../../../src/components/resume/ResumeChatPanel.vue'
import { createResumeChat, type ResumeChat } from '../../../src/composables/resumeChat'
import { createResumeTailor, type ResumeTailor } from '../../../src/composables/resumeTailor'
import {
    CHAT_DEFAULT_HEIGHT,
    CHAT_MAX_HEIGHT,
    CHAT_MIN_HEIGHT,
    useResumeLayout,
} from '../../../src/composables/resumeLayout'
import type { ResumeChatEventBody } from '../../../src/shared/resumeChat'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi, savedDevicePatch } from '../helpers/api'
import { buildAiProvider, buildDeviceSettings } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeAll(() => {
    // jsdom has no element scrolling.
    HTMLElement.prototype.scrollTo = () => {}
    // jsdom has no modal dialogs.
    Object.assign(HTMLDialogElement.prototype, {
        showModal(this: HTMLDialogElement) {
            this.setAttribute('open', '')
        },
        close(this: HTMLDialogElement) {
            this.removeAttribute('open')
        },
    })
})

const DOC = '- Built internal tools\n'
const EDITED = '- Built a triage tool\n'

let api: FakeApi
let chat: ResumeChat
let wrapper: VueWrapper
let buffer: string

beforeEach(() => {
    api = fakeApi()
    api.startResumeChat.mockResolvedValue({ liveChats: 1 })
    api.sendResumeChatMessage.mockResolvedValue(undefined)
    api.stopResumeChat.mockResolvedValue(undefined)
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.updateDeviceSettings.mockImplementation(savedDevicePatch)
    useDeviceSettingsStore().settings = buildDeviceSettings({
        aiFeaturesEnabled: true,
        resumeAiEffort: 'medium',
    })
    useResumeLayout().chatHeight = CHAT_DEFAULT_HEIGHT
    buffer = DOC
    chat = createResumeChat({
        read: () => ({ path: 'Resume', text: buffer, trackerId: null }),
        write: (text) => type(text),
        focused: () => true,
        runLabel: () => resumeRunLabel(useDeviceSettingsStore()),
    })
})

afterEach(() => {
    wrapper.unmount()
    chat.dispose()
})

function type(text: string) {
    buffer = text
    chat.bufferChanged()
}

/** The claim check "Tailor Resume" ends with, finished by the test (sc-293). */
let claimsChecked: () => void
let tailor: ResumeTailor

/** A linked document gets "Tailor Resume" over the chat, as the tabs give it, within its page limit. */
async function mountPanel(
    props: { linked?: boolean; shortenTo?: number | null; reviewable?: boolean } = {},
) {
    tailor = createResumeTailor({
        chat,
        claimCheck: {
            error: computed(() => null),
            run: () => new Promise<void>((resolve) => (claimsChecked = resolve)),
            stop: () => claimsChecked(),
            clear: () => {},
        },
        overLimit: () => Promise.resolve(null),
    })
    wrapper = mount(ResumeChatPanel, {
        attachTo: document.body,
        props: { chat, ...props, ...(props.linked && { tailor }) },
    })
    await flushPromises()
}

const emit = (body: ResumeChatEventBody) =>
    api.emit('onResumeChatEvent', {
        ...body,
        sessionId: api.startResumeChat.mock.calls.at(-1)![0],
    })

const box = () => wrapper.get('textarea')
const summary = () => wrapper.get('header > span').text()
const gear = () => wrapper.get('[aria-label="AI chat settings"]')
const selects = () => wrapper.findAllComponents(SelectField)
const button = (label: string) => wrapper.findAll('button').find((b) => b.text() === label) ?? null
const disabled = (label: string) => button(label)!.attributes('disabled') !== undefined

async function say(text: string) {
    await box().setValue(text)
    await box().trigger('keydown.enter')
    await flushPromises()
}

/** A message answered with an edit, leaving the user the turn. */
async function editedExchange() {
    await say('Tighten it.')
    emit({ type: 'text', text: 'Done.' })
    emit({ type: 'document', text: EDITED })
    emit({ type: 'turnEnd', usage: { inputTokens: 1500, outputTokens: 40 } })
    await flushPromises()
}

describe('an empty chat', () => {
    it('explains itself and names the provider', async () => {
        await mountPanel()
        expect(wrapper.text()).toContain('Ask for a change to this document')
        expect(wrapper.text()).toContain('It runs through Claude Code on this computer')
    })

    it('says it can read the resume folder only when the provider can (sc-290)', async () => {
        await mountPanel()
        expect(wrapper.text()).toContain(
            'It can also read the other documents in your resume folder',
        )
        wrapper.unmount()
        api.listAiProviders.mockResolvedValue([
            buildAiProvider({
                capabilities: { ...buildAiProvider().capabilities, folderTools: false },
            }),
        ])
        await useDeviceSettingsStore().loadAiProviders()
        await mountPanel()
        expect(wrapper.text()).not.toContain('resume folder')
    })

    it("shows the model and thinking level from the user's settings as text", async () => {
        await mountPanel()
        expect(summary()).toBe('Sonnet · Medium thinking')
        expect(selects().map((s) => s.props('modelValue'))).toEqual(['sonnet', 'medium'])
    })

    it("defaults to the provider's writing model at medium, not the interview's model", async () => {
        api.listAiProviders.mockResolvedValue([
            buildAiProvider({
                models: [
                    { id: 'sonnet', label: 'Sonnet', supportsEffort: true },
                    { id: 'opus', label: 'Opus', supportsEffort: true },
                ],
                writingModel: 'opus',
            }),
        ])
        useDeviceSettingsStore().settings = buildDeviceSettings({
            aiFeaturesEnabled: true,
            aiModel: 'sonnet',
            aiEffort: 'low',
        })
        await mountPanel()
        expect(summary()).toBe('Opus · Medium thinking')
    })

    it('has no thinking picker for a model without a thinking level', async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({
            aiFeaturesEnabled: true,
            resumeAiModel: 'haiku',
        })
        await mountPanel()
        expect(summary()).toBe('Haiku')
        expect(selects()).toHaveLength(1)
    })

    it('has Send and New chat disabled', async () => {
        await mountPanel()
        expect(disabled('Send')).toBe(true)
        expect(disabled('New chat')).toBe(true)
    })

    it('caps the message at the limit main enforces', async () => {
        await mountPanel()
        expect(box().attributes('maxlength')).toBe('20000')
    })
})

describe('sending', () => {
    it('sends on Enter and empties the box', async () => {
        await mountPanel()
        await say('Tighten it.')
        expect(api.startResumeChat.mock.calls[0][1]).toMatchObject({ message: 'Tighten it.' })
        expect((box().element as HTMLTextAreaElement).value).toBe('')
        expect(wrapper.text()).toContain('Tighten it.')
    })

    it('leaves Shift+Enter to make a new line', async () => {
        await mountPanel()
        await box().setValue('First line')
        await box().trigger('keydown.enter', { shiftKey: true })
        await flushPromises()
        expect(api.startResumeChat).not.toHaveBeenCalled()
    })

    it('sends from the Send button', async () => {
        await mountPanel()
        await box().setValue('Tighten it.')
        expect(disabled('Send')).toBe(false)
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(api.startResumeChat).toHaveBeenCalledTimes(1)
    })

    it('puts a refused message back in the box and shows why', async () => {
        api.startResumeChat.mockRejectedValue(new Error('Fake AI is not installed'))
        await mountPanel()
        await say('Tighten it.')
        expect((box().element as HTMLTextAreaElement).value).toBe('Tighten it.')
        expect(wrapper.get('[role="alert"]').text()).toBe('Fake AI is not installed')
    })
})

describe('the live chat warning (sc-290)', () => {
    it('warns without blocking when this chat makes four live ones', async () => {
        api.startResumeChat.mockResolvedValue({ liveChats: 4 })
        await mountPanel()
        await say('Tighten it.')
        expect(wrapper.get('[role="status"].text-warning').text()).toContain(
            'You have 4 AI chats running. More than 3 at once',
        )
        expect(box().attributes('disabled')).toBeUndefined()
    })

    it('stays quiet at three', async () => {
        api.startResumeChat.mockResolvedValue({ liveChats: 3 })
        await mountPanel()
        await say('Tighten it.')
        expect(wrapper.find('.text-warning').exists()).toBe(false)
    })
})

describe('while the AI replies', () => {
    it('shows Stop in place of Send, and a spinner with the time', async () => {
        await mountPanel()
        await say('Tighten it.')
        expect(button('Send')).toBeNull()
        expect(button('Stop')).not.toBeNull()
        expect(wrapper.get('[role="status"]').text()).toBe('Thinking… 0s')
    })

    it('says when it is editing the document', async () => {
        await mountPanel()
        await say('Tighten it.')
        emit({ type: 'editing' })
        await flushPromises()
        expect(wrapper.get('[role="status"]').text()).toContain('Editing the document…')
    })

    it("says when the app is checking the reply's edits, until the model goes on", async () => {
        await mountPanel()
        await say('Tighten it.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'checking' })
        await flushPromises()
        expect(wrapper.get('[role="status"]').text()).toContain('Checking the result…')
        emit({ type: 'editing' })
        await flushPromises()
        expect(wrapper.get('[role="status"]').text()).toContain('Editing the document…')
    })

    it('does not send a second message on Enter', async () => {
        await mountPanel()
        await say('One.')
        await say('Two.')
        expect(api.startResumeChat).toHaveBeenCalledTimes(1)
        expect(api.sendResumeChatMessage).not.toHaveBeenCalled()
        expect((box().element as HTMLTextAreaElement).value).toBe('Two.')
    })

    it('stops the session from Stop and brings Send back', async () => {
        await mountPanel()
        await say('Tighten it.')
        await button('Stop')!.trigger('click')
        await flushPromises()
        expect(api.stopResumeChat).toHaveBeenCalledTimes(1)
        expect(button('Stop')).toBeNull()
        expect(button('Send')).not.toBeNull()
    })
})

describe('a finished reply', () => {
    it('shows its text, time and tokens', async () => {
        await mountPanel()
        await editedExchange()
        expect(wrapper.text()).toContain('Done.')
        expect(wrapper.text()).toContain('0s · 1.5K in, 40 out tokens')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })

    it('offers Undo changes on a reply that edited, which puts the document back', async () => {
        await mountPanel()
        await editedExchange()
        expect(wrapper.text()).toContain('Edited the document')
        await button('Undo changes')!.trigger('click')
        await flushPromises()
        expect(buffer).toBe(DOC)
        expect(wrapper.text()).toContain('Edits undone')
        expect(wrapper.text()).toContain("You undid the AI's edits")
        expect(button('Undo changes')).toBeNull()
    })

    it('disables Undo changes once the document has changed since', async () => {
        await mountPanel()
        await editedExchange()
        type(`${EDITED}- Typed after\n`)
        await flushPromises()
        expect(disabled('Undo changes')).toBe(true)
        expect(button('Undo changes')!.attributes('title')).toBe(
            'The document has changed since this reply',
        )
    })

    it('says which files a reply edited', async () => {
        chat.dispose()
        let style = '#set page(margin: 1in)\n'
        chat = createResumeChat({
            read: () => ({ path: 'Resume', text: buffer, trackerId: null }),
            write: (text) => type(text),
            focused: () => true,
            style: {
                prepare: () => Promise.resolve({ name: 'style.typ', text: style }),
                read: () => style,
                write: (text) => {
                    style = text
                    chat.bufferChanged()
                },
            },
        })
        await mountPanel()
        await say('Narrower margins.')
        emit({ type: 'style', text: '#set page(margin: 0.5in)\n' })
        emit({ type: 'turnEnd' })
        await flushPromises()
        expect(wrapper.text()).toContain('Edited the style')

        await say('And the first bullet.')
        emit({ type: 'document', text: EDITED })
        emit({ type: 'style', text: '#set page(margin: 0.4in)\n' })
        emit({ type: 'turnEnd' })
        await flushPromises()
        expect(wrapper.text()).toContain('Edited the document and its style')
    })

    it('has no Undo changes on a reply that only talked', async () => {
        await mountPanel()
        await say('Which is weakest?')
        emit({ type: 'text', text: 'The second.' })
        emit({ type: 'turnEnd' })
        await flushPromises()
        expect(button('Undo changes')).toBeNull()
    })

    it('clears the conversation with New chat', async () => {
        await mountPanel()
        await editedExchange()
        await button('New chat')!.trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('Ask for a change to this document')
        expect(wrapper.text()).not.toContain('Done.')
    })
})

describe('Tailor Resume', () => {
    it('shows only on a document tied to an application', async () => {
        await mountPanel()
        expect(button('Tailor Resume')).toBeNull()
        wrapper.unmount()
        await mountPanel({ linked: true })
        expect(button('Tailor Resume')).not.toBeNull()
    })

    it('asks for tailoring in a new session, dropping the conversation so far', async () => {
        await mountPanel({ linked: true })
        await editedExchange()
        await button('Tailor Resume')!.trigger('click')
        await flushPromises()
        expect(api.stopResumeChat).toHaveBeenCalledTimes(1)
        expect(api.startResumeChat).toHaveBeenCalledTimes(2)
        expect(api.startResumeChat.mock.calls[1][1]).toMatchObject({
            message: 'Tailor my resume to this job',
            history: [],
        })
        expect(wrapper.text()).not.toContain('Done.')
        expect(wrapper.text()).toContain('Tailor my resume to this job')
    })

    it('is disabled while the AI replies', async () => {
        await mountPanel({ linked: true })
        await say('Tighten it.')
        expect(disabled('Tailor Resume')).toBe(true)
    })
})

// covers RES-361, RES-362
describe('Tailor Resume runs the steps (sc-293)', () => {
    const steps = () => wrapper.find('[aria-label="Tailoring steps"]')
    const current = () => steps().find('[aria-current="step"]').text()

    async function tailorAndAnswer() {
        await mountPanel({ linked: true })
        await button('Tailor Resume')!.trigger('click')
        await flushPromises()
        emit({ type: 'text', text: 'Tailored.' })
        emit({ type: 'turnEnd' })
        await flushPromises()
    }

    it('shows the step running until the claim check ends the run', async () => {
        await mountPanel({ linked: true })
        expect(steps().exists()).toBe(false)
        await button('Tailor Resume')!.trigger('click')
        await flushPromises()
        expect(steps().text()).toContain('Tailoring')
        expect(steps().text()).toContain('Checking length')
        expect(current()).toBe('Tailoring')
        emit({ type: 'turnEnd' })
        await flushPromises()
        expect(current()).toBe('Checking claims')
        claimsChecked()
        await flushPromises()
        expect(steps().exists()).toBe(false)
    })

    it('keeps the user from sending or starting over between its turns', async () => {
        await tailorAndAnswer()
        expect(button('Send')).toBeNull()
        expect(disabled('Tailor Resume')).toBe(true)
        expect(disabled('New chat')).toBe(true)
    })

    it('ends with Stop at any step, leaving the chat usable', async () => {
        await tailorAndAnswer()
        await button('Stop')!.trigger('click')
        await flushPromises()
        expect(steps().exists()).toBe(false)
        expect(tailor.running.value).toBe(false)
        expect(wrapper.text()).toContain('Tailored.')
        await say('Make it shorter.')
        expect(api.sendResumeChatMessage.mock.calls.at(-1)![1]).toMatchObject({
            message: 'Make it shorter.',
        })
    })
})

describe('Shorten to N pages (sc-294)', () => {
    it('shows only while the document is over its limit, naming the limit', async () => {
        await mountPanel({ shortenTo: null })
        expect(wrapper.findAll('button').some((b) => b.text().startsWith('Shorten'))).toBe(false)
        wrapper.unmount()
        await mountPanel({ shortenTo: 1 })
        expect(button('Shorten to 1 page')).not.toBeNull()
        await wrapper.setProps({ shortenTo: 2 })
        expect(button('Shorten to 2 pages')).not.toBeNull()
    })

    it('asks main to shorten, in the same conversation', async () => {
        await mountPanel({ shortenTo: 2 })
        await editedExchange()
        await button('Shorten to 2 pages')!.trigger('click')
        await flushPromises()
        expect(api.stopResumeChat).not.toHaveBeenCalled()
        expect(api.sendResumeChatMessage.mock.calls.at(-1)![1]).toMatchObject({
            message: 'Shorten to 2 pages',
            shorten: true,
        })
        expect(wrapper.text()).toContain('Done.')
    })

    it('is disabled while the AI replies', async () => {
        await mountPanel({ shortenTo: 1 })
        await say('Tighten it.')
        expect(disabled('Shorten to 1 page')).toBe(true)
    })
})

describe('the panel itself', () => {
    it('asks to be hidden from its Hide button', async () => {
        await mountPanel()
        await wrapper.get('[aria-label="Hide the AI chat"]').trigger('click')
        expect(wrapper.emitted('hide')).toHaveLength(1)
    })

    it('takes its height from the per-machine layout', async () => {
        useResumeLayout().chatHeight = 420
        await mountPanel()
        expect(wrapper.get('section').attributes('style')).toContain('height: 420px')
    })

    it('resizes from the keyboard, within the limits, and resets on a double-click', async () => {
        await mountPanel()
        const handle = wrapper.get('[role="separator"]')
        const layout = useResumeLayout()
        await handle.trigger('keydown', { key: 'ArrowUp' })
        expect(layout.chatHeight).toBe(CHAT_DEFAULT_HEIGHT + 16)
        await handle.trigger('keydown', { key: 'ArrowDown' })
        expect(layout.chatHeight).toBe(CHAT_DEFAULT_HEIGHT)
        await handle.trigger('keydown', { key: 'End' })
        expect(layout.chatHeight).toBe(CHAT_MAX_HEIGHT)
        await handle.trigger('keydown', { key: 'ArrowUp' })
        expect(layout.chatHeight).toBe(CHAT_MAX_HEIGHT)
        await handle.trigger('keydown', { key: 'Home' })
        expect(layout.chatHeight).toBe(CHAT_MIN_HEIGHT)
        await handle.trigger('dblclick')
        expect(layout.chatHeight).toBe(CHAT_DEFAULT_HEIGHT)
    })
})

describe('the settings dialog', () => {
    it('opens from the gear and closes with Done', async () => {
        await mountPanel()
        const dialog = wrapper.get('dialog')
        expect(dialog.attributes('open')).toBeUndefined()
        await gear().trigger('click')
        expect(dialog.attributes('open')).toBeDefined()
        expect(dialog.text()).toContain('AI chat settings')
        expect(dialog.find('form').attributes('method')).toBe('dialog')
        expect(button('Done')!.attributes('type')).toBe('submit')
    })

    it("saves a picked model and thinking level to this machine's settings", async () => {
        await mountPanel()
        selects()[0].vm.$emit('update:modelValue', 'haiku')
        await flushPromises()
        expect(api.updateDeviceSettings.mock.calls.at(-1)![0]).toMatchObject({
            resumeAiModel: 'haiku',
        })

        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
        await flushPromises()
        selects()[1].vm.$emit('update:modelValue', 'high')
        await flushPromises()
        expect(api.updateDeviceSettings.mock.calls.at(-1)![0]).toMatchObject({
            resumeAiEffort: 'high',
        })
    })

    it('ignores a value that is not one of the options', async () => {
        await mountPanel()
        selects()[0].vm.$emit('update:modelValue', 'made-up')
        selects()[1].vm.$emit('update:modelValue', 'extreme')
        await flushPromises()
        expect(api.updateDeviceSettings).not.toHaveBeenCalled()
    })

    it('saves the pick before the next message goes, since main reads it at the start', async () => {
        const order: string[] = []
        api.updateDeviceSettings.mockImplementation(async (patch) => {
            await Promise.resolve()
            order.push('saved')
            return savedDevicePatch(patch)
        })
        api.startResumeChat.mockImplementation(() => {
            order.push('started')
            return Promise.resolve({ liveChats: 1 })
        })
        await mountPanel()
        selects()[0].vm.$emit('update:modelValue', 'haiku')
        await say('Tighten it.')
        expect(order).toEqual(['saved', 'started'])
    })

    it('starts a new session for the next message after a pick', async () => {
        await mountPanel()
        await say('One.')
        emit({ type: 'text', text: 'Reply.' })
        emit({ type: 'turnEnd' })
        selects()[0].vm.$emit('update:modelValue', 'haiku')
        await say('Two.')
        expect(api.stopResumeChat).toHaveBeenCalledTimes(1)
        expect(api.startResumeChat).toHaveBeenCalledTimes(2)
        expect(api.startResumeChat.mock.calls[1][1].history).toHaveLength(2)
    })

    it('cannot be opened while the AI replies', async () => {
        await mountPanel()
        await say('Tighten it.')
        expect(gear().attributes('disabled')).toBeDefined()
    })
})

// covers RES-211
describe("a provider that can't list its models", () => {
    const FAILED = "Couldn't list Antigravity's models."

    it('says so, sends nothing, and sends again once Try again lists them', async () => {
        api.listAiProviders.mockResolvedValue([
            buildAiProvider({
                models: [],
                modelsError: { key: 'errors.ai.antigravity.modelsFailed' },
            }),
        ])
        await mountPanel({ linked: true })
        expect(wrapper.find('[aria-label="Conversation"] [role="alert"]').text()).toBe(FAILED)
        expect(selects()).toHaveLength(0)
        expect(disabled('Tailor Resume')).toBe(true)
        await say('Tighten it.')
        expect(api.startResumeChat).not.toHaveBeenCalled()
        expect(box().element.value).toBe('Tighten it.')

        api.listAiProviders.mockResolvedValue([buildAiProvider()])
        await button('Try again')!.trigger('click')
        await flushPromises()
        expect(wrapper.text()).not.toContain(FAILED)
        await box().trigger('keydown.enter')
        await flushPromises()
        expect(api.startResumeChat).toHaveBeenCalledTimes(1)
    })
})

describe('full AI messages', () => {
    afterEach(() => {
        devFeaturesEnabled.value = import.meta.env.DEV
        showFullAiMessages.value = false
        clearAiTrace()
    })

    const toggle = () => wrapper.find('button[aria-label="Full AI messages"]')
    const bubble = () => wrapper.find('[aria-label="Conversation"] .bg-ai-50')
    const blocks = () => wrapper.findAll('h3').map((h) => h.text())

    /** A message answered with a reply, as main would trace the session. */
    async function tracedExchange() {
        await say('Tighten it.')
        const sessionId = api.startResumeChat.mock.calls.at(-1)![0]
        recordAiTrace({
            sessionId,
            type: 'start',
            systemPrompt: 'Be brief.',
            model: 'Sonnet',
        })
        recordAiTrace({ sessionId, type: 'input', spans: [{ kind: 'shown', text: 'Tighten it.' }] })
        recordAiTrace({
            sessionId,
            type: 'output',
            spans: [
                { kind: 'hidden', text: '🐤\n' },
                { kind: 'shown', text: 'Done. ' },
                { kind: 'hidden', text: '<edit>x</edit>' },
            ],
        })
        emit({ type: 'text', text: 'Done.' })
        emit({ type: 'turnEnd' })
        await flushPromises()
    }

    // covers DEV-16
    it('has no button with developer features off, and shows the chat as usual', async () => {
        devFeaturesEnabled.value = false
        showFullAiMessages.value = true
        await mountPanel()
        await tracedExchange()
        expect(toggle().exists()).toBe(false)
        expect(bubble().text()).toBe('Tighten it.')
        expect(blocks()).toEqual([])
    })

    // covers DEV-16
    it('flips the switch from its button, pressed while on', async () => {
        devFeaturesEnabled.value = true
        await mountPanel()
        expect(toggle().attributes('aria-pressed')).toBe('false')
        await toggle().trigger('click')
        expect(showFullAiMessages.value).toBe(true)
        expect(toggle().attributes('aria-pressed')).toBe('true')
    })

    // covers DEV-17
    it('shows the full exchange in place of the bubbles, and the bubbles again when off', async () => {
        devFeaturesEnabled.value = true
        await mountPanel()
        await tracedExchange()
        expect(bubble().exists()).toBe(true)

        await toggle().trigger('click')
        expect(bubble().exists()).toBe(false)
        expect(blocks()).toEqual(['System prompt', 'To the model', 'From the model'])
        expect(wrapper.text()).toContain('<edit>x</edit>')
        expect(wrapper.find('textarea').exists()).toBe(true)

        await toggle().trigger('click')
        expect(bubble().text()).toBe('Tighten it.')
        expect(blocks()).toEqual([])
    })

    // covers DEV-17, DEV-20
    it('has nothing to show again after New chat', async () => {
        devFeaturesEnabled.value = true
        showFullAiMessages.value = true
        await mountPanel()
        await tracedExchange()
        await button('New chat')!.trigger('click')
        await flushPromises()
        expect(blocks()).toEqual([])
        expect(wrapper.text()).toContain('No full messages for this chat yet.')
    })
})

describe('edits held for review (sc-291)', () => {
    beforeEach(() => {
        chat.dispose()
        chat = createResumeChat({
            read: () => ({ path: 'Resume', text: buffer, trackerId: null }),
            write: (text) => type(text),
            focused: () => true,
            review: () => true,
        })
    })

    it('offers Accept all and Reject all in place of Undo changes', async () => {
        await mountPanel({ reviewable: true })
        await editedExchange()
        expect(wrapper.text()).toContain('Edited the document')
        expect(button('Undo changes')).toBeNull()
        expect(button('Accept all')).not.toBeNull()
        expect(button('Reject all')).not.toBeNull()
    })

    it('Accept all puts the edits in and the reply then reads "Edits accepted"', async () => {
        await mountPanel({ reviewable: true })
        await editedExchange()
        await button('Accept all')!.trigger('click')
        expect(buffer).toBe(EDITED)
        expect(wrapper.text()).toContain('Edits accepted')
        expect(button('Accept all')).toBeNull()
    })

    it('Reject all leaves the document and the reply then reads "Edits rejected"', async () => {
        await mountPanel({ reviewable: true })
        await editedExchange()
        await button('Reject all')!.trigger('click')
        expect(buffer).toBe(DOC)
        expect(wrapper.text()).toContain('Edits rejected')
        expect(wrapper.text()).toContain("You rejected the AI's edits")
    })

    it('keeps the buttons on the latest reply when a message refines the edits', async () => {
        await mountPanel({ reviewable: true })
        await editedExchange()
        await say('More.')
        emit({ type: 'document', text: `${EDITED}- More\n` })
        await flushPromises()
        expect(disabled('Accept all')).toBe(true)
        emit({ type: 'turnEnd' })
        await flushPromises()
        expect(wrapper.findAll('button').filter((b) => b.text() === 'Accept all')).toHaveLength(1)
        expect(disabled('Accept all')).toBe(false)
    })
})

describe('the review setting (sc-291)', () => {
    const reviewSwitch = () => wrapper.find('dialog [role="switch"]')

    it("is on by default and saves a change to this machine's settings", async () => {
        await mountPanel({ reviewable: true })
        expect(wrapper.get('dialog').text()).toContain(
            "Review the AI's edits before they change the document",
        )
        expect(reviewSwitch().attributes('aria-checked')).toBe('true')
        await reviewSwitch().trigger('click')
        await flushPromises()
        expect(api.updateDeviceSettings.mock.calls.at(-1)![0]).toMatchObject({
            resumeAiReview: false,
        })
    })

    it('is not offered on a chat that writes straight in, like the question chat', async () => {
        await mountPanel()
        expect(reviewSwitch().exists()).toBe(false)
    })
})
