// "New resume with AI"'s setup form (sc-297): what it starts on and what it sends main.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeBuildDialog from '../../../src/components/resume/ResumeBuildDialog.vue'
import type { DocumentEntry, DocumentFile } from '../../../src/shared/documents'
import { DEFAULT_VALIDATION_SETTINGS } from '../../../src/shared/resumeValidation'
import { useJournalStore } from '../../../src/store/journal'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationTracker,
    buildCompany,
    buildJobListing,
    buildUser,
    buildWorkExperience,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

vi.mock('../../../src/composables/templateThumbnails', () => ({
    templateThumbnail: () => Promise.resolve(null),
}))

usePiniaPerTest()

beforeAll(() => {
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

function entry(path: string, overrides: Partial<DocumentEntry> = {}): DocumentEntry {
    return {
        path,
        name: path,
        type: 'document',
        id: null,
        kind: 'resume',
        template: null,
        templateName: null,
        modified: new Date(),
        ...overrides,
    }
}

const CLASSIC = entry('Classic', { template: 'default' })
const TAILORED = entry('jobs/Acme/Resume')
const TRACKER = buildApplicationTracker({
    id: 'tracker',
    jobListing: buildJobListing({ jobTitle: 'SRE', company: buildCompany({ name: 'Globex' }) }),
})
const PLATFORM = buildWorkExperience({ id: 'job-1', title: 'Platform Engineer' })
const BARISTA = buildWorkExperience({ id: 'job-2', title: 'Barista' })
const FILE: DocumentFile = {
    path: 'jobs/Resume',
    content: '',
    id: 'doc',
    kind: 'resume',
    modified: new Date(),
}

let api: FakeApi
let wrapper: VueWrapper

async function openDialog(trackerId: string | null = null) {
    api.indexDocuments.mockResolvedValue([CLASSIC, TAILORED])
    api.createResumeBuild.mockResolvedValue({ file: FILE, message: 'Build it.' })
    api.getApplicationTracker.mockResolvedValue(TRACKER)
    seedApplicationTrackers([TRACKER])
    useJournalStore().workExperiences = [PLATFORM, BARISTA]
    useUserStore().user = buildUser({
        resumeValidation: { ...DEFAULT_VALIDATION_SETTINGS, maxPages: 2 },
    })
    wrapper = mount(ResumeBuildDialog, { props: { modelValue: false, trackerId } })
    await wrapper.setProps({ modelValue: true })
    await flushPromises()
}

beforeEach(() => {
    api = fakeApi()
})

afterEach(() => wrapper.unmount())

const listingShown = () => wrapper.find<HTMLInputElement>('#resume-build-listing').element.value
const sent = () => api.createResumeBuild.mock.calls[0][0]
const build = () => wrapper.find('button[type="submit"]')

async function choose(selectId: string, label: string) {
    await wrapper.find(`#${selectId}`).trigger('click')
    const option = wrapper.findAll('[role="option"]').find((o) => o.text() === label)!
    await option.trigger('mousedown')
}

async function submit() {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
}

describe('as it opens', () => {
    beforeEach(() => openDialog())

    it("starts on the default template, every job and the user's page limit", () => {
        expect(wrapper.find('[role="radio"]').attributes('aria-checked')).toBe('true')
        const boxes = wrapper.findAll<HTMLInputElement>('input[type="checkbox"]')
        expect(boxes.map((b) => b.element.checked)).toEqual([true, true])
        expect(wrapper.find<HTMLInputElement>('#resume-build-pages').element.value).toBe('2')
        expect(listingShown()).toBe('None')
    })

    it('sends every job as null, so main uses them all', async () => {
        await wrapper.find('#resume-build-role').setValue('Platform Engineer')
        await submit()
        expect(sent()).toEqual({
            sourcePath: 'Classic',
            name: 'Resume',
            targetRole: 'Platform Engineer',
            maxPages: 2,
            experienceIds: null,
            applicationTrackerId: null,
            jobDescription: null,
        })
        expect(wrapper.emitted('created')).toEqual([[{ file: FILE, message: 'Build it.' }]])
    })

    it('sends only the jobs left checked', async () => {
        await wrapper.findAll('input[type="checkbox"]')[1].setValue(false)
        await submit()
        expect(sent().experienceIds).toEqual(['job-1'])
    })

    it('copies another resume when one is picked', async () => {
        await choose('resume-build-other', 'jobs/Acme/Resume')
        await submit()
        expect(sent().sourcePath).toBe('jobs/Acme/Resume')
    })

    it('sends a pasted job description, and waits for one', async () => {
        await choose('resume-build-listing', 'Paste one')
        expect(build().attributes('disabled')).toBeDefined()
        await wrapper.find('#resume-build-description').setValue('Run the fleet.')
        await submit()
        expect(sent()).toMatchObject({
            jobDescription: 'Run the fleet.',
            applicationTrackerId: null,
        })
    })

    it('waits for a page limit it can use', async () => {
        await wrapper.find('#resume-build-pages').setValue('0')
        expect(wrapper.text()).toContain('Enter a whole number, 1 to 20')
        expect(build().attributes('disabled')).toBeDefined()
    })

    it("shows main's refusal and stays open", async () => {
        api.createResumeBuild.mockRejectedValue(new Error('There is no resume template'))
        await submit()
        expect(wrapper.find('[role="alert"]').text()).toContain('There is no resume template')
        expect(wrapper.emitted('created')).toBeUndefined()
    })
})

describe('from an application', () => {
    beforeEach(() => openDialog('tracker'))

    it("picks its listing and says it goes in the application's folder", async () => {
        expect(listingShown()).toBe('Globex - SRE')
        expect(wrapper.text()).toContain('Saved in jobs/Globex - SRE/.')
        await submit()
        expect(sent().applicationTrackerId).toBe('tracker')
        expect(api.getApplicationTracker).toHaveBeenCalledWith('tracker')
    })
})
