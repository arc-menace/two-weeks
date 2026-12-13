// "Import from resume" (sc-327): the dialog's steps from file to summary, Stop,
// errors, an empty pick, and the page button hidden with AI off. What starts
// checked and what gets written are covered in composables/resumeImport.test.ts.
import { flushPromises, mount, shallowMount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import ResumeImportDialog from '../../../src/components/journal/ResumeImportDialog.vue'
import { trackOpenEdit } from '../../../src/composables/openEdits'
import JournalPage from '../../../src/pages/JournalPage.vue'
import type { ResumeImportProposal } from '../../../src/shared/resumeImport'
import { useUserStore } from '../../../src/store/user'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi, savedUserPatch, savedDevicePatch } from '../helpers/api'
import { buildAiProvider, buildDeviceSettings, buildUser } from '../helpers/models'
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

const FILE = { fileName: 'Jane Doe.pdf', text: 'Jane Doe\nEngineer at Acme' }

const PROPOSAL: ResumeImportProposal = {
    profile: {
        firstName: null,
        lastName: null,
        email: null,
        phone: null,
        location: null,
        links: [],
    },
    experiences: [
        {
            title: 'Engineer',
            companyName: 'Acme',
            startMonth: '2021-03',
            endMonth: null,
            current: true,
            description: null,
            tags: [],
            highlights: [
                {
                    type: 'project',
                    title: 'Billing',
                    startMonth: null,
                    endMonth: null,
                    description: null,
                    keyMetrics: [],
                    tags: [],
                },
            ],
        },
    ],
    experienceUpdates: [],
    highlights: [],
    highlightUpdates: [],
    education: [],
    educationUpdates: [],
    certifications: [],
    certificationUpdates: [],
    awards: [],
    awardUpdates: [],
    skills: [{ name: 'Go', years: 4 }],
    notes: null,
    dropped: 2,
    usage: { inputTokens: 14_000, outputTokens: 3_200 },
}

const EMPTY: ResumeImportProposal = {
    ...PROPOSAL,
    experiences: [],
    skills: [],
    dropped: 0,
    usage: null,
}

let api: FakeApi
let wrapper: VueWrapper

beforeEach(() => {
    api = fakeApi()
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.openResumeFile.mockResolvedValue(FILE)
    api.readResumeWithAi.mockResolvedValue(PROPOSAL)
    api.stopResumeRead.mockResolvedValue(undefined)
    api.updateUser.mockImplementation(savedUserPatch)
    api.updateDeviceSettings.mockImplementation(savedDevicePatch)
    api.getAllCompanies.mockResolvedValue([])
    api.createCompany.mockResolvedValue('company-1')
    api.createWorkExperience.mockResolvedValue('job-1')
    api.getWorkExperience.mockResolvedValue(null)
    api.createJournalEntry.mockResolvedValue('entry-1')
    api.getJournalEntryTypes.mockResolvedValue([])
    api.createSkill.mockResolvedValue('skill-1')
    api.getAllSkills.mockResolvedValue([])
    useUserStore().user = buildUser()
    useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
})

afterEach(() => wrapper.unmount())

async function openDialog() {
    wrapper = mount(ResumeImportDialog, {
        attachTo: document.body,
        props: {
            modelValue: false,
            'onUpdate:modelValue': (value: boolean) => wrapper.setProps({ modelValue: value }),
        },
    })
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
}

const buttons = (text: string) => wrapper.findAll('button').filter((b) => b.text().trim() === text)
function button(text: string) {
    const found = buttons(text)
    expect(found, text).toHaveLength(1)
    return found[0]
}
const text = () => wrapper.text().replace(/\s+/g, ' ')
const isOpen = () => wrapper.find('dialog').attributes('open') !== undefined

async function click(label: string) {
    await button(label).trigger('click')
    await flushPromises()
}

async function toReview() {
    await openDialog()
    await click('Choose file…')
    await click('Read resume')
}

describe('the file step', () => {
    it('names the provider and the formats, and holds Read until a file is read', async () => {
        await openDialog()
        expect(text()).toContain('A .pdf, .docx, .txt or .md resume.')
        expect(text()).toContain('From Pages or another app, export it as PDF or Word first.')
        expect(button('Read resume').attributes('disabled')).toBeDefined()
        await click('Choose file…')
        expect(text()).toContain('Jane Doe.pdf · 25 characters')
        expect(buttons('Choose another file…')).toHaveLength(1)
        expect(button('Read resume').attributes('disabled')).toBeUndefined()
    })

    it('keeps the step as it was when the pick is cancelled', async () => {
        api.openResumeFile.mockResolvedValue(null)
        await openDialog()
        await click('Choose file…')
        expect(button('Read resume').attributes('disabled')).toBeDefined()
    })

    it("shows a file that can't be read", async () => {
        api.openResumeFile.mockRejectedValue(
            new Error(
                "Error invoking remote method 'resumeImport:openFile': AppError: That file is empty.",
            ),
        )
        await openDialog()
        await click('Choose file…')
        expect(wrapper.find('[role="alert"]').text()).toBe('That file is empty.')
    })

    // covers JRN-IMP-21
    it("says the provider can't list its models before Read, and holds Read until Try again lists them", async () => {
        const failed = "Couldn't list Antigravity's models."
        api.listAiProviders.mockResolvedValue([
            buildAiProvider({
                models: [],
                modelsError: { key: 'errors.ai.antigravity.modelsFailed' },
            }),
        ])
        await openDialog()
        await click('Choose file…')
        expect(wrapper.find('[role="alert"]').text()).toBe(failed)
        expect(wrapper.find('#resume-import-model').exists()).toBe(false)
        expect(button('Read resume').attributes('disabled')).toBeDefined()

        api.listAiProviders.mockResolvedValue([buildAiProvider()])
        await click('Try again')
        expect(text()).not.toContain(failed)
        expect(wrapper.find('#resume-import-model').exists()).toBe(true)
        expect(button('Read resume').attributes('disabled')).toBeUndefined()
    })

    // covers JRN-IMP-24
    it('says no AI tool is installed and holds Read until Check again finds one', async () => {
        const missing = 'No supported AI tools found. Install one of these, then check again.'
        api.listAiProviders.mockResolvedValue([buildAiProvider({ installed: false, models: [] })])
        await openDialog()
        await click('Choose file…')
        expect(text()).toContain(missing)
        expect(wrapper.find('#resume-import-model').exists()).toBe(false)
        expect(button('Read resume').attributes('disabled')).toBeDefined()

        api.listAiProviders.mockResolvedValue([buildAiProvider()])
        await click('Check again')
        expect(text()).not.toContain(missing)
        expect(button('Read resume').attributes('disabled')).toBeUndefined()
    })

    // covers JRN-IMP-24
    it('says the saved provider is missing when another is installed, and holds Read', async () => {
        api.listAiProviders.mockResolvedValue([
            buildAiProvider({ installed: false, models: [] }),
            buildAiProvider({ id: 'antigravity', label: 'Antigravity' }),
        ])
        useDeviceSettingsStore().settings = buildDeviceSettings({
            aiFeaturesEnabled: true,
            aiProvider: 'claude',
        })
        await openDialog()
        await click('Choose file…')
        expect(wrapper.find('[role="alert"]').text()).toBe(
            "Claude Code isn't installed on this computer. Pick another AI provider in Settings, then come back.",
        )
        expect(wrapper.find('#resume-import-model').exists()).toBe(false)
        expect(button('Read resume').attributes('disabled')).toBeDefined()
    })
})

describe('reading', () => {
    it("sends the file's text and shows a spinner with Stop", async () => {
        api.readResumeWithAi.mockReturnValue(new Promise(() => {}))
        await openDialog()
        await click('Choose file…')
        await click('Read resume')
        expect(api.readResumeWithAi).toHaveBeenCalledWith(expect.any(String), FILE.text)
        expect(text()).toContain('Reading your resume… A long one can take a few minutes.')
        expect(buttons('Stop')).toHaveLength(1)
    })

    it('Stop stops that read and returns to the file step, ignoring a late answer', async () => {
        let answer!: (p: ResumeImportProposal) => void
        api.readResumeWithAi.mockReturnValue(new Promise((resolve) => (answer = resolve)))
        await openDialog()
        await click('Choose file…')
        await click('Read resume')
        await click('Stop')
        const id = api.readResumeWithAi.mock.calls[0][0]
        expect(api.stopResumeRead).toHaveBeenCalledWith(id)
        expect(buttons('Read resume')).toHaveLength(1)
        answer(PROPOSAL)
        await flushPromises()
        expect(buttons('Read resume')).toHaveLength(1)
    })

    it('shows a failed read on the file step', async () => {
        api.readResumeWithAi.mockRejectedValue(
            new Error(
                "Error invoking remote method 'resumeImport:read': AppError: The AI took too long to answer.",
            ),
        )
        await toReview()
        expect(wrapper.find('[role="alert"]').text()).toBe('The AI took too long to answer.')
        expect(buttons('Read resume')).toHaveLength(1)
    })

    it('stops a running read when the dialog closes', async () => {
        api.readResumeWithAi.mockReturnValue(new Promise(() => {}))
        await toReview()
        wrapper.find('dialog').element.close()
        await flushPromises()
        expect(api.stopResumeRead).toHaveBeenCalled()
        expect(isOpen()).toBe(false)
    })
})

describe('review', () => {
    it('lists what was found, the dropped count and the tokens', async () => {
        await toReview()
        expect(text()).toContain('Work experience')
        expect(text()).toContain('Engineer at Acme')
        expect(text()).toContain('Mar 2021 – Present')
        expect(text()).toContain('project Billing')
        expect(text()).toContain('Go · 4 years')
        expect(text()).toContain("2 items in the AI's reply couldn't be read and were left out.")
        expect(text()).toContain('14K in, 3.2K out tokens')
        expect(text()).not.toContain('Education')
        expect(buttons('Save 3 changes')).toHaveLength(1)
    })

    it('disables the highlights of an unchecked job', async () => {
        await toReview()
        const [jobBox, highlightBox] = wrapper.findAll('input[type="checkbox"]')
        await jobBox.setValue(false)
        expect(highlightBox.attributes('disabled')).toBeDefined()
        expect(buttons('Save 1 change')).toHaveLength(1)
    })

    it('leaves out a certification once unchecked', async () => {
        api.readResumeWithAi.mockResolvedValue({
            ...EMPTY,
            certifications: [
                {
                    name: 'CKA',
                    issuer: 'CNCF',
                    credentialId: null,
                    url: null,
                    issuedMonth: '2024-02',
                    expiresMonth: null,
                    description: null,
                    tags: [],
                },
            ],
        })
        api.createCertification.mockResolvedValue('cert-1')
        api.getAllCertifications.mockResolvedValue([])
        await toReview()
        expect(text()).toContain('CKA · CNCF, Feb 2024')
        await wrapper.find('input[type="checkbox"]').setValue(false)
        expect(button('Save 0 changes').attributes('disabled')).toBeDefined()
        await wrapper.find('input[type="checkbox"]').setValue(true)
        await click('Save 1 change')
        expect(api.createCertification).toHaveBeenCalledTimes(1)
    })

    it('holds Save with nothing checked', async () => {
        await toReview()
        for (const box of wrapper.findAll('input[type="checkbox"]')) await box.setValue(false)
        expect(text()).toContain('Nothing to save.')
        expect(button('Save 0 changes').attributes('disabled')).toBeDefined()
    })

    it('says so when nothing new was found', async () => {
        api.readResumeWithAi.mockResolvedValue(EMPTY)
        await toReview()
        expect(text()).toContain('The AI found nothing new to add from this resume.')
    })

    it('Back returns to the file step with the file kept', async () => {
        await toReview()
        await click('Back')
        expect(text()).toContain('Jane Doe.pdf')
        expect(button('Read resume').attributes('disabled')).toBeUndefined()
    })

    it('shows a change to a saved job as what it replaces, and a description as a diff', async () => {
        api.readResumeWithAi.mockResolvedValue({
            ...EMPTY,
            experienceUpdates: [
                {
                    id: 'saved',
                    label: 'Engineer at Acme',
                    current: {
                        startMonth: '2020-01',
                        endMonth: null,
                        current: true,
                        description: 'Ran billing.',
                        tags: ['Go'],
                    },
                    changes: {
                        endMonth: '2022-12',
                        current: false,
                        description: 'Ran billing and payouts.',
                        tags: ['Go', 'Kafka'],
                    },
                    highlights: [],
                    highlightUpdates: [],
                },
            ],
        })
        await toReview()
        // test-utils joins inline elements without spaces.
        expect(text()).toContain('Engineer at AcmeUpdate')
        expect(text()).toContain('Dates:Jan 2020 – Present → Jan 2020 – Dec 2022')
        expect(text()).toContain('New tags: Kafka')
        expect(wrapper.find('ins').text()).toBe('and payouts')
        expect(wrapper.find('del').exists()).toBe(false)
        expect(buttons('Save 3 changes')).toHaveLength(1)
    })

    it('shows merged notes as a diff of the saved ones', async () => {
        useUserStore().user = buildUser({ journalNotes: 'Mine.' })
        api.readResumeWithAi.mockResolvedValue({ ...EMPTY, notes: 'Mine.\n\nMore.' })
        await toReview()
        expect(text()).toContain('Update your notes')
        expect(wrapper.find('ins').text()).toBe('More.')
        expect(wrapper.find('del').exists()).toBe(false)
    })

    it('flags and unchecks merged notes that drop some of the saved ones', async () => {
        useUserStore().user = buildUser({ journalNotes: 'Mine. Old.' })
        api.readResumeWithAi.mockResolvedValue({ ...EMPTY, notes: 'Mine.' })
        await toReview()
        expect(text()).toContain('Update your notes · removes some of your text')
        expect(wrapper.find('del').text()).toBe('Old.')
        expect(buttons('Save 0 changes')).toHaveLength(1)
    })

    it('Cancel closes it and writes nothing', async () => {
        await toReview()
        await click('Cancel')
        expect(isOpen()).toBe(false)
        expect(api.createWorkExperience).not.toHaveBeenCalled()
    })
})

describe('save', () => {
    it('saves and shows the summary, then Done closes it', async () => {
        await toReview()
        await click('Save 3 changes')
        expect(api.createWorkExperience).toHaveBeenCalledTimes(1)
        expect(api.createJournalEntry).toHaveBeenCalledTimes(1)
        expect(api.createSkill).toHaveBeenCalledTimes(1)
        expect(text()).toContain('Saved 3 changes.')
        expect(text()).toContain('Undo puts the journal, profile and notes back as they were.')
        await click('Done')
        expect(isOpen()).toBe(false)
    })

    it('lists what failed', async () => {
        api.createSkill.mockRejectedValue(new Error('name is taken'))
        await toReview()
        await click('Save 3 changes')
        expect(text()).toContain('Saved 2 changes.')
        expect(text()).toContain('"Go": name is taken')
    })

    it('ignores Escape while saving', async () => {
        let finish!: (id: string) => void
        api.createWorkExperience.mockReturnValue(new Promise((resolve) => (finish = resolve)))
        await toReview()
        await button('Save 3 changes').trigger('click')
        const escape = new Event('cancel', { cancelable: true })
        wrapper.find('dialog').element.dispatchEvent(escape)
        expect(escape.defaultPrevented).toBe(true)
        finish('job-1')
        await flushPromises()
        expect(text()).toContain('Saved 3 changes.')
    })
})

// covers JRN-IMP-22
describe('with a journal edit open', () => {
    const BLOCKED =
        "Save or cancel the journal edits you have open first, so they don't overwrite the import."
    const draft = ref<string | null>(null)
    effectScope().run(() => trackOpenEdit(draft))
    afterEach(() => (draft.value = null))

    it('holds Read and says why until the edit closes', async () => {
        draft.value = 'Old notes'
        await openDialog()
        await click('Choose file…')
        expect(text()).toContain(BLOCKED)
        expect(button('Read resume').attributes('disabled')).toBeDefined()
        draft.value = null
        await nextTick()
        expect(text()).not.toContain(BLOCKED)
        expect(button('Read resume').attributes('disabled')).toBeUndefined()
    })

    it('holds Save while an edit is open', async () => {
        await toReview()
        draft.value = 'Old notes'
        await nextTick()
        expect(text()).toContain(BLOCKED)
        expect(button('Save 3 changes').attributes('disabled')).toBeDefined()
        await button('Save 3 changes').trigger('click')
        await flushPromises()
        expect(api.createWorkExperience).not.toHaveBeenCalled()
    })

    it('stops holding once the editor unmounts', async () => {
        const editor = effectScope()
        editor.run(() => trackOpenEdit(ref('Old notes')))
        await openDialog()
        await click('Choose file…')
        expect(button('Read resume').attributes('disabled')).toBeDefined()
        editor.stop()
        await nextTick()
        expect(button('Read resume').attributes('disabled')).toBeUndefined()
    })
})

describe('the Journal page button', () => {
    function mountPage() {
        wrapper = shallowMount(JournalPage, {
            // The real button, which a shallow mount would stub away.
            global: { stubs: { AppButton: false } },
        })
    }

    it('shows with AI features on', () => {
        mountPage()
        expect(buttons('Import from resume')).toHaveLength(1)
    })

    it('is hidden with AI features off', () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: false })
        mountPage()
        expect(buttons('Import from resume')).toHaveLength(0)
    })
})
