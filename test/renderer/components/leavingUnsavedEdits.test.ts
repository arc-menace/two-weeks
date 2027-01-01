// Leaving the Journal, a company or Settings with an open form changed asks first (sc-185). The real
// router runs, since what matters is whether the page is left.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'

import InterviewButtons from '../../../src/components/journal/InterviewButtons.vue'
import WorkExperienceForm from '../../../src/components/journal/WorkExperienceForm.vue'
import FailureNotice from '../../../src/components/layout/FailureNotice.vue'
import { failureNotice } from '../../../src/composables/failureNotice'
import CompanyDetailsPage from '../../../src/pages/CompanyDetailsPage.vue'
import JournalPage from '../../../src/pages/JournalPage.vue'
import SettingsPage from '../../../src/pages/SettingsPage.vue'
import type { InterviewEventBody } from '../../../src/shared/ai'
import { useCompanyStore } from '../../../src/store/companies'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJournalStore } from '../../../src/store/journal'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, savedUserPatch, type FakeApi } from '../helpers/api'
import {
    buildAiProvider,
    buildCompany,
    buildDeviceSettings,
    buildEducation,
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
let router: Router
let wrapper: VueWrapper

beforeEach(() => {
    localStorage.clear()
    failureNotice.value = null
    api = fakeApi()
    api.updateUser.mockImplementation(savedUserPatch)
    api.getOpenInterview.mockResolvedValue(null)
    api.listAiProviders.mockResolvedValue([buildAiProvider()])
    api.getCommandLine.mockResolvedValue({ kind: 'unsupported' })
    api.getJournalEntryTypes.mockResolvedValue([])
    for (const call of ['startInterview', 'stopInterview', 'deleteInterview'] as const)
        api[call].mockResolvedValue(undefined)
})

afterEach(() => wrapper.unmount())

async function visit(path: string, stubs: Record<string, boolean> = {}) {
    router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/journal', component: JournalPage },
            { path: '/companies', component: { template: '<p>Companies</p>' } },
            { path: '/companies/:id', component: CompanyDetailsPage },
            { path: '/settings', component: SettingsPage },
            { path: '/home', component: { template: '<p>Home</p>' } },
        ],
    })
    await router.push(path)
    wrapper = mount(
        { components: { RouterView, FailureNotice }, template: '<RouterView /><FailureNotice />' },
        { attachTo: document.body, global: { plugins: [router], stubs } },
    )
    await flushPromises()
}

/** Starts leaving, as a sidebar click does. The prompt, if any, is up once it resolves. */
async function leave(path = '/home') {
    void router.push(path)
    await flushPromises()
}

const at = () => router.currentRoute.value.path
const prompt = () =>
    wrapper.findAll('dialog[open]').find((d) => d.find('h2').text() === 'Save your changes?')

async function answer(text: 'Cancel' | 'Discard' | 'Save') {
    await prompt()!
        .findAll('button')
        .find((b) => b.text() === text)!
        .trigger('click')
    await flushPromises()
}

const button = (text: string) =>
    wrapper
        .findAll('button')
        .find((b) => b.text().trim() === text || b.attributes('aria-label') === text)!
const field = (id: string) => wrapper.find<HTMLInputElement>(`#${id}`)
const notice = () => wrapper.findComponent(FailureNotice).text()

describe('a company', () => {
    const acme = buildCompany({ id: 'acme', name: 'Acme' })
    const globex = buildCompany({ id: 'globex', name: 'Globex' })
    const STUBS = {
        CompanyLocations: true,
        CompanyContacts: true,
        CompanyProfile: true,
        CompanyResearchStatus: true,
    }

    beforeEach(async () => {
        useCompanyStore().companies = [acme, globex]
        api.updateCompany.mockImplementation((patch) =>
            Promise.resolve({ ...acme, ...patch } as never),
        )
        await visit('/companies/acme', STUBS)
    })

    // covers CO-45
    it('is left without asking when nothing changed', async () => {
        await leave()
        expect(prompt()).toBeUndefined()
        expect(at()).toBe('/home')
    })

    // covers CO-45
    it('asks about changes by name, and Cancel stays with them', async () => {
        await field('company-phone').setValue('555-0100')
        await leave()
        expect(prompt()!.text()).toContain('“Acme” has edits that have not been saved.')
        await answer('Cancel')
        expect(at()).toBe('/companies/acme')
        expect(field('company-phone').element.value).toBe('555-0100')
    })

    // covers CO-45
    it('Save writes them and leaves; Discard leaves without', async () => {
        await field('company-url').setValue('https://acme.test')
        await leave()
        await answer('Save')
        expect(api.updateCompany).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ id: 'acme', url: 'https://acme.test' }),
        )
        expect(at()).toBe('/home')

        await router.push('/companies/acme')
        await flushPromises()
        await field('company-name').setValue('Acme Ltd')
        await leave()
        await answer('Discard')
        expect(api.updateCompany).toHaveBeenCalledOnce()
        expect(at()).toBe('/home')
    })

    // covers CO-45
    it('asks when going to another company, which keeps the page mounted', async () => {
        await field('company-name').setValue('Acme Ltd')
        await leave('/companies/globex')
        await answer('Cancel')
        expect(at()).toBe('/companies/acme')
    })

    // covers CO-45
    it('stays and says why when the save fails', async () => {
        api.updateCompany.mockRejectedValue(new Error('disk full'))
        await field('company-name').setValue('Acme Ltd')
        await leave()
        await answer('Save')
        expect(at()).toBe('/companies/acme')
        expect(notice()).toContain('disk full')
    })

    // covers SET-5
    it('saves without asking when told to, and asks if that fails', async () => {
        useUserStore().user!.saveEditsWithoutAsking = true
        await field('company-name').setValue('Acme Ltd')
        await leave()
        expect(prompt()).toBeUndefined()
        expect(api.updateCompany).toHaveBeenCalledOnce()
        expect(at()).toBe('/home')

        await router.push('/companies/acme')
        await flushPromises()
        await field('company-name').setValue('')
        await leave()
        expect(prompt()).toBeDefined()
        await answer('Cancel')
        expect(notice()).toContain('Add a name.')
    })
})

describe('the Journal', () => {
    const job = buildWorkExperience({ id: 'job', title: 'Engineer' })

    beforeEach(() => {
        useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: true })
        const journal = useJournalStore()
        journal.workExperiences = [job]
        journal.education = [buildEducation({ id: 'edu', school: 'MIT' })]
        api.updateWorkExperience.mockImplementation((patch) =>
            Promise.resolve({ ...job, ...patch } as never),
        )
    })

    // covers JRN-6
    it('leaves an open form that was not changed without asking', async () => {
        await visit('/journal')
        await button('Add experience').trigger('click')
        await button('Edit profile').trigger('click')
        await leave()
        expect(at()).toBe('/home')
    })

    // covers JRN-6
    it('asks once about every changed form, and Save writes each', async () => {
        api.updateEducation.mockImplementation((patch) => Promise.resolve(patch as never))
        await visit('/journal')
        await wrapper.find('[data-focus-row="job"] [aria-label="Edit"]').trigger('click')
        await field('experience-job-title').setValue('Lead')
        await wrapper.find('[data-focus-row="edu"] [aria-label="Edit"]').trigger('click')
        await field('education-edu-school').setValue('Caltech')
        await leave()
        expect(prompt()!.text()).toContain('This page has edits that have not been saved.')
        await answer('Save')
        expect(api.updateWorkExperience).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ title: 'Lead' }),
        )
        expect(api.updateEducation).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ school: 'Caltech' }),
        )
        expect(at()).toBe('/home')
    })

    // covers JRN-6
    it('stays on a form that can not be saved yet, writing nothing of it', async () => {
        await visit('/journal')
        await wrapper.find('[data-focus-row="job"] [aria-label="Edit"]').trigger('click')
        await field('experience-job-title').setValue('')
        await leave()
        await answer('Save')
        expect(at()).toBe('/journal')
        expect(api.updateWorkExperience).not.toHaveBeenCalled()
        expect(notice()).toContain('Add a title.')
    })

    describe('a job moved to another company beside a changed highlight', () => {
        const globex = buildCompany({ id: 'globex', name: 'Globex' })

        // A new company is a new card, which mounts the job's forms again.
        async function moveJobAndAddHighlight() {
            useCompanyStore().companies = [globex]
            api.updateWorkExperience.mockImplementation((patch) =>
                Promise.resolve({ ...job, ...patch, company: globex } as never),
            )
            await visit('/journal')
            await wrapper.find('[data-focus-row="job"] [aria-label="Edit"]').trigger('click')
            const form = wrapper.findComponent(WorkExperienceForm)
            form.vm.$emit('update:modelValue', {
                ...form.props('modelValue'),
                companyId: globex.id,
            })
            await button('Add highlight').trigger('click')
            await field('experience-job-new-entry-description').setValue('Half typed')
        }
        const highlight = () => field('experience-job-new-entry-description')

        // covers JRN-6
        it('writes nothing while the highlight has no title, and keeps it', async () => {
            await moveJobAndAddHighlight()
            await leave()
            await answer('Save')
            expect(at()).toBe('/journal')
            expect(notice()).toContain('Add a title.')
            expect(api.updateWorkExperience).not.toHaveBeenCalled()
            expect(highlight().element.value).toBe('Half typed')
        })

        // covers JRN-7
        it("keeps a half-typed highlight when the job's own Save moves it", async () => {
            await moveJobAndAddHighlight()
            wrapper.findComponent(WorkExperienceForm).vm.$emit('save')
            await flushPromises()
            expect(api.updateWorkExperience).toHaveBeenCalledOnce()
            expect(wrapper.text()).toContain('Globex')
            expect(highlight().element.value).toBe('Half typed')

            // Emptied to start over, the form is still open.
            await highlight().setValue('')
            await flushPromises()
            expect(highlight().exists()).toBe(true)
        })

        // covers JRN-7
        it('names the new company of a job held on a shared card', async () => {
            const acme = buildCompany({ id: 'acme', name: 'Acme' })
            await visit('/journal')
            useJournalStore().workExperiences = ['2022-01', '2020-01'].map((startMonth, i) =>
                buildWorkExperience({
                    id: `job-${i}`,
                    company: acme,
                    startMonth,
                    endMonth: startMonth,
                }),
            )
            await flushPromises()
            await button('Add highlight').trigger('click')
            const journal = useJournalStore()
            journal.workExperiences = journal.workExperiences.map((e) =>
                e.id === 'job-0' ? { ...e, company: globex } : e,
            )
            await flushPromises()
            const headers = wrapper.findAll('article > header').map((h) => h.text())
            expect(headers).toEqual([expect.stringContaining('Acme')])
            expect(
                wrapper.find('[data-focus-row="job-0"]').element.parentElement!.textContent,
            ).toContain('Globex')
        })

        // covers JRN-7
        it('keeps a changed job when a new one splits its card and its own save is refused', async () => {
            const acme = buildCompany({ id: 'acme', name: 'Acme' })
            const at2 = (id: string, company: typeof acme, startMonth: string, endMonth: string) =>
                buildWorkExperience({
                    id,
                    title: id,
                    company,
                    startMonth,
                    endMonth,
                })
            useCompanyStore().companies = [acme, globex]
            useJournalStore().workExperiences = [
                at2('job', acme, '2022-01', '2023-01'),
                at2('older', acme, '2018-01', '2019-01'),
            ]
            api.createWorkExperienceWithEntries.mockResolvedValue(
                at2('between', globex, '2020-01', '2021-01'),
            )
            api.updateWorkExperience.mockRejectedValueOnce(new Error('The disk is full.'))
            await visit('/journal')
            await wrapper.find('[data-focus-row="job"] [aria-label="Edit"]').trigger('click')
            await field('experience-job-title').setValue('Lead')
            await button('Add experience').trigger('click')
            await field('experience-new-title').setValue('between')
            await leave()
            await answer('Save')
            expect(at()).toBe('/journal')
            expect(notice()).toContain('The disk is full.')
            expect(wrapper.find('[data-focus-row="between"]').exists()).toBe(true)
            expect(field('experience-job-title').element.value).toBe('Lead')

            // With no form open the cards are the real ones again: three, with two for Acme.
            wrapper.findAllComponents(WorkExperienceForm).at(-1)!.vm.$emit('cancel')
            await flushPromises()
            const order = wrapper
                .findAll('[data-focus-row]')
                .map((r) => r.attributes('data-focus-row'))
            expect(order.filter((id) => id !== 'edu')).toEqual(['job', 'between', 'older'])
        })

        // covers JRN-6
        it('keeps a highlight that is refused, and can save both after', async () => {
            await moveJobAndAddHighlight()
            await field('experience-job-new-entry-title').setValue('Billing')
            api.createJournalEntry.mockRejectedValueOnce(new Error('The disk is full.'))
            await leave()
            await answer('Save')
            expect(at()).toBe('/journal')
            expect(notice()).toContain('The disk is full.')
            expect(highlight().element.value).toBe('Half typed')

            api.createJournalEntry.mockResolvedValue({} as never)
            await leave()
            await answer('Save')
            expect(api.createJournalEntry).toHaveBeenCalledTimes(2)
            expect(api.updateWorkExperience).toHaveBeenCalledOnce()
            expect(at()).toBe('/home')
        })
    })

    describe("a new experience's interview", () => {
        const emit = (body: InterviewEventBody) =>
            api.emit('onInterviewEvent', {
                ...body,
                sessionId: api.startInterview.mock.calls.at(-1)![0],
            })

        async function interview() {
            await visit('/journal')
            await button('Add experience').trigger('click')
            await field('experience-new-title').setValue('Lead')
            const card = wrapper.find('.shadow-card:has(#experience-new-title)')
            await card
                .findAll('button')
                .find((b) => b.text() === 'Interview me')!
                .trigger('click')
            await button('Start interview').trigger('click')
            await flushPromises()
            emit({
                type: 'workingCopy',
                workingCopy: {
                    subject: {
                        title: 'Lead',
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
                },
                changed: [],
            })
            emit({ type: 'text', text: 'What did you build?' })
            emit({ type: 'turnEnd' })
            await flushPromises()
        }

        // covers JRN-6
        it('counts as unsaved once it filled the form', async () => {
            await interview()
            await button('Save changes').trigger('click')
            await flushPromises()
            await leave()
            expect(prompt()).toBeDefined()
            await answer('Cancel')
            expect(wrapper.text()).toContain('Billing')
            expect(api.deleteInterview).not.toHaveBeenCalled()

            await leave()
            await answer('Discard')
            expect(at()).toBe('/home')
            expect(api.deleteInterview).toHaveBeenCalledOnce()
        })

        // covers JRN-6
        it('is left without asking while it can be continued', async () => {
            await interview()
            await leave()
            expect(at()).toBe('/home')
            expect(api.deleteInterview).not.toHaveBeenCalled()
        })

        // covers JRN-6
        it('asks about the text left in the card once the interview is discarded', async () => {
            await interview()
            await button('Hide interview').trigger('click')
            wrapper
                .findAllComponents(InterviewButtons)
                .find((b) => b.text().includes('Continue interview'))!
                .vm.$emit('discard')
            await flushPromises()
            expect(api.deleteInterview).toHaveBeenCalledOnce()
            await leave()
            expect(prompt()).toBeDefined()
        })

        // covers JRN-6
        it('asks about typing since its last message, and Discard keeps the interview', async () => {
            useUserStore().user!.saveEditsWithoutAsking = true
            await interview()
            await field('experience-new-title').setValue('Principal')
            await leave()
            // Saving at once would end the interview.
            expect(api.createWorkExperienceWithEntries).not.toHaveBeenCalled()
            expect(prompt()!.text()).toContain('Saving ends the interview')
            expect(prompt()!.find('input[type="checkbox"]').exists()).toBe(false)
            await answer('Discard')
            expect(at()).toBe('/home')
            expect(api.deleteInterview).not.toHaveBeenCalled()
        })
    })

    // covers JRN-6
    it('leaves a card reopened from disk without asking', async () => {
        api.getOpenInterview.mockImplementation((target) =>
            Promise.resolve(
                target.kind === 'education' && target.id === null
                    ? {
                          id: 'transcript',
                          draft: {
                              school: 'Caltech',
                              degree: null,
                              fieldOfStudy: null,
                              gpa: null,
                              startMonth: null,
                              endMonth: null,
                              graduated: true,
                              description: null,
                              tags: [],
                          },
                          messages: [{ role: 'assistant', text: 'Hi' }],
                          workingCopy: null,
                          startCopy: null,
                          usage: null,
                      }
                    : null,
            ),
        )
        await visit('/journal')
        expect(field('education-new-school').element.value).toBe('Caltech')
        await leave()
        expect(at()).toBe('/home')
    })
})

// covers JRN-6
it('says why a form can not be saved once another has been', async () => {
    const edu = buildEducation({ id: 'edu', school: 'MIT' })
    useJournalStore().education = [edu]
    api.updateEducation.mockImplementation((patch) =>
        Promise.resolve({ ...edu, ...patch, tags: ['Kafka'] } as never),
    )
    await visit('/journal')
    await wrapper.find('[data-focus-row="edu"] [aria-label="Edit"]').trigger('click')
    await field('education-edu-school').setValue('Caltech')
    await button('Add skill').trigger('click')
    await wrapper.find('input[id^="skill-"]').setValue('Kafka')
    await leave()
    await answer('Save')
    expect(at()).toBe('/journal')
    expect(notice()).toContain('Already in your skills.')
})

describe('Settings', () => {
    // covers SET-138
    it('asks about a changed list form, and Save writes it', async () => {
        api.createApplicationStatusOption.mockResolvedValue('new')
        api.getAllApplicationStatusOptions.mockResolvedValue([])
        await visit('/settings', { AboutSettings: true, DataSettings: true })
        await button('Add status').trigger('click')
        await leave()
        expect(at()).toBe('/home')

        await router.push('/settings')
        await flushPromises()
        await button('Add status').trigger('click')
        await field('new-status-option').setValue('Panel')
        await leave()
        await answer('Save')
        expect(api.createApplicationStatusOption).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ status: 'Panel' }),
        )
        expect(at()).toBe('/home')
    })
})
