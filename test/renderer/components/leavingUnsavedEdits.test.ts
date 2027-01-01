// Leaving the Journal, a company or Settings with an open form changed asks first (sc-185). The real
// router runs, since what matters is whether the page is left.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter, RouterView, type Router } from 'vue-router'

import InterviewButtons from '../../../src/components/journal/InterviewButtons.vue'
import InterviewDialog from '../../../src/components/journal/InterviewDialog.vue'
import WorkExperienceForm from '../../../src/components/journal/WorkExperienceForm.vue'
import FailureNotice from '../../../src/components/layout/FailureNotice.vue'
import JobSearchSettings from '../../../src/components/settings/JobSearchSettings.vue'
import SelectField from '../../../src/components/ui/SelectField.vue'
import { failureNotice } from '../../../src/composables/failureNotice'
import CompanyDetailsPage from '../../../src/pages/CompanyDetailsPage.vue'
import JournalPage from '../../../src/pages/JournalPage.vue'
import SettingsPage from '../../../src/pages/SettingsPage.vue'
import type {
    InterviewEventBody,
    InterviewTarget,
    InterviewWorkingCopy,
} from '../../../src/shared/ai'
import { useCompanyStore } from '../../../src/store/companies'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useJournalStore } from '../../../src/store/journal'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, savedDevicePatch, savedUserPatch, type FakeApi } from '../helpers/api'
import {
    buildAiProvider,
    buildAward,
    buildCompany,
    buildDeviceSettings,
    buildEducation,
    buildJobSearch,
    buildWorkExperience,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

const reload = vi.hoisted(() => vi.fn())
vi.mock('../../../src/composables/reloadPage', () => ({ reloadPage: reload }))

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
    for (const call of [
        'startInterview',
        'stopInterview',
        'finishInterview',
        'deleteInterview',
    ] as const)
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

    describe('an interview with something typed in its dialog', () => {
        const dates = { startMonth: null, endMonth: null }
        const text = { description: null, tags: [] }
        const SUBJECTS = {
            job: { title: 'Engineer', companyName: null, ...dates, current: false, ...text },
            education: {
                school: 'MIT',
                degree: null,
                fieldOfStudy: null,
                gpa: null,
                ...dates,
                graduated: true,
                ...text,
            },
            award: { name: 'Prize', issuer: null, receivedMonth: null, ...text },
            outsideWork: null,
        }
        const JOB: InterviewTarget = { kind: 'job', id: 'job' }
        const NEW_JOB: InterviewTarget = { kind: 'job', id: null }
        const EDUCATION: InterviewTarget = { kind: 'education', id: 'edu' }
        const AWARD: InterviewTarget = { kind: 'award', id: 'prize' }
        const OUTSIDE_WORK: InterviewTarget = { kind: 'outsideWork', id: null }

        const copyOf = ({ kind }: InterviewTarget): InterviewWorkingCopy => ({
            subject: SUBJECTS[kind],
            entries:
                kind === 'job' || kind === 'outsideWork'
                    ? [
                          {
                              ref: 'new-1',
                              type: 'project',
                              title: 'Billing',
                              ...dates,
                              keyMetrics: [],
                              ...text,
                          },
                      ]
                    : [],
        })

        /** The dialog is built when it is first opened. */
        async function openInterview(label: string, within = '') {
            await wrapper
                .findAll(`${within} button`)
                .find((b) => b.text() === label)!
                .trigger('click')
            await flushPromises()
        }

        /** The Journal with `target`'s interview kept from before, opened. */
        async function visitWith(target: InterviewTarget) {
            useJournalStore().awards = [buildAward({ id: 'prize', name: 'Prize' })]
            const workingCopy = copyOf(target)
            api.getOpenInterview.mockImplementation(({ kind, id }) =>
                Promise.resolve(
                    kind === target.kind && id === target.id
                        ? {
                              id: 'transcript',
                              draft: id === null ? workingCopy.subject : null,
                              messages: [{ role: 'assistant', text: 'What did you build?' }],
                              workingCopy,
                              startCopy: workingCopy,
                              usage: null,
                          }
                        : null,
                ),
            )
            api.editInterview.mockResolvedValue({ workingCopy, note: 'You edited it' })
            await visit('/journal')
            await openInterview('Continue interview')
            const dialog = wrapper.findAllComponents(InterviewDialog).find((d) => {
                const { kind, id } = d.props('target')
                return kind === target.kind && id === target.id
            })!
            return {
                reply: dialog.get<HTMLTextAreaElement>('#interview-reply'),
                async edit(item: string) {
                    await dialog
                        .get(`[data-draft-item="${item}"]`)
                        .findAll('button')
                        .find((b) => [b.text(), b.attributes('aria-label')].includes('Edit'))!
                        .trigger('click')
                },
                field: (id: string) => dialog.get<HTMLInputElement>(`#${id}`),
            }
        }

        // covers JRN-AI-43
        it.each([
            JOB,
            NEW_JOB,
            EDUCATION,
            { kind: 'education', id: null },
            AWARD,
            { kind: 'award', id: null },
            OUTSIDE_WORK,
        ] satisfies InterviewTarget[])(
            'asks once about an unsent answer, and never sends it ($kind $id)',
            async (target) => {
                const { reply } = await visitWith(target)
                await reply.setValue('A billing system')
                await leave()
                expect(prompt()!.text()).not.toContain('Saving ends the interview')
                await answer('Save')
                expect(at()).toBe('/journal')
                expect(prompt()).toBeUndefined()
                expect(notice()).toContain(
                    "has an answer you haven't sent. Send it or clear it first.",
                )
                expect(reply.element.value).toBe('A billing system')

                await leave()
                await answer('Discard')
                expect(at()).toBe('/home')
                expect(api.startInterview).not.toHaveBeenCalled()
                expect(api.deleteInterview).not.toHaveBeenCalled()
            },
        )

        // covers JRN-AI-43
        it('asks about an unsent answer even when told to save without asking', async () => {
            useUserStore().user!.saveEditsWithoutAsking = true
            const { reply } = await visitWith(JOB)
            await reply.setValue('A billing system')
            await leave()
            expect(prompt()).toBeDefined()
            await answer('Cancel')
            expect(at()).toBe('/journal')
            expect(reply.element.value).toBe('A billing system')
        })

        // covers JRN-AI-43
        it('lets an answer typed before the first reply failed be cleared', async () => {
            await visit('/journal')
            await openInterview('Interview me', '[data-focus-row="job"]')
            const dialog = wrapper
                .findAllComponents(InterviewDialog)
                .find((d) => d.props('target').id === 'job')!
            let fail = (_: Error) => {}
            api.startInterview.mockReturnValue(new Promise((_, reject) => (fail = reject)))
            await dialog
                .findAll('button')
                .find((b) => b.text() === 'Start interview')!
                .trigger('click')
            await flushPromises()
            const reply = dialog.get<HTMLTextAreaElement>('#interview-reply')
            await reply.setValue('A billing system')
            fail(new Error('No CLI.'))
            await flushPromises()
            expect(reply.element.disabled).toBe(false)
            await reply.setValue('')
            await leave()
            expect(at()).toBe('/home')
        })

        // covers JRN-AI-43
        it('saves no other form while an answer is unsent', async () => {
            const { reply } = await visitWith(JOB)
            await reply.setValue('A billing system')
            await wrapper.find('[data-focus-row="edu"] [aria-label="Edit"]').trigger('click')
            await field('education-edu-school').setValue('Caltech')
            await leave()
            await answer('Save')
            expect(at()).toBe('/journal')
            expect(api.updateEducation).not.toHaveBeenCalled()
        })

        // covers JRN-AI-43
        it('does not ask about a blank answer and a draft edit that changed nothing', async () => {
            const dialog = await visitWith(JOB)
            await dialog.reply.setValue('  \n')
            await dialog.edit('experience')
            await leave()
            expect(at()).toBe('/home')
        })

        // covers JRN-AI-43
        it('does not ask about an answer left from a discarded interview', async () => {
            const { reply } = await visitWith(JOB)
            await reply.setValue('A billing system')
            wrapper
                .findAllComponents(InterviewButtons)
                .find((b) => b.text().includes('Continue interview'))!
                .vm.$emit('discard')
            await flushPromises()
            await leave()
            expect(at()).toBe('/home')
        })

        // covers JRN-AI-43
        it.each([
            { target: JOB, item: 'experience', form: 'interview-job', name: 'title' },
            { target: EDUCATION, item: 'education', form: 'interview-education', name: 'school' },
            { target: AWARD, item: 'award', form: 'interview-award', name: 'name' },
            {
                target: OUTSIDE_WORK,
                item: 'new-1',
                form: 'interview-entry-new-1',
                name: 'title',
            },
        ])('Save keeps a changed draft edit in the interview ($target.kind)', async (row) => {
            const dialog = await visitWith(row.target)
            await dialog.edit(row.item)
            await dialog.field(`${row.form}-${row.name}`).setValue('Renamed')
            await leave()
            await answer('Save')
            expect(api.editInterview).toHaveBeenCalledExactlyOnceWith(
                'transcript',
                expect.objectContaining({
                    fields: expect.objectContaining({ [row.name]: 'Renamed' }) as unknown,
                }),
            )
            expect(api.startInterview).not.toHaveBeenCalled()
            expect(at()).toBe('/home')
        })

        // covers JRN-AI-43
        it('saves a changed draft edit without asking when told to', async () => {
            useUserStore().user!.saveEditsWithoutAsking = true
            const dialog = await visitWith(JOB)
            await dialog.edit('experience')
            await dialog.field('interview-job-title').setValue('Lead')
            await leave()
            expect(prompt()).toBeUndefined()
            expect(api.editInterview).toHaveBeenCalledOnce()
            expect(at()).toBe('/home')
        })

        // covers JRN-AI-43
        it('stays and says why when a draft edit is not ready or is refused', async () => {
            const dialog = await visitWith(JOB)
            await dialog.edit('experience')
            await dialog.field('interview-job-title').setValue('')
            await leave()
            await answer('Save')
            expect(at()).toBe('/journal')
            expect(notice()).toContain('Add a title.')
            expect(api.editInterview).not.toHaveBeenCalled()

            await dialog.field('interview-job-title').setValue('Lead')
            api.editInterview.mockRejectedValueOnce(new Error('The disk is full.'))
            await leave()
            await answer('Save')
            expect(at()).toBe('/journal')
            expect(notice()).toContain('The disk is full.')
            expect(dialog.field('interview-job-title').element.value).toBe('Lead')
        })

        // covers JRN-AI-43
        it('saves a draft edit before the card whose Save ends the interview', async () => {
            api.createWorkExperienceWithEntries.mockResolvedValue(job)
            const dialog = await visitWith(NEW_JOB)
            await dialog.edit('new-1')
            await dialog.field('interview-entry-new-1-title').setValue('Invoicing')
            await field('experience-new-title').setValue('Lead')
            await leave()
            await answer('Save')
            expect(at()).toBe('/home')
            expect(api.editInterview).toHaveBeenCalledOnce()
            const [edited] = api.editInterview.mock.invocationCallOrder
            const [created] = api.createWorkExperienceWithEntries.mock.invocationCallOrder
            expect(edited).toBeLessThan(created)
        })

        // covers JRN-7
        it('keeps an unsent answer when its job moves to another company', async () => {
            const { reply } = await visitWith(JOB)
            await reply.setValue('A billing system')
            const globex = buildCompany({ id: 'globex', name: 'Globex' })
            useJournalStore().workExperiences = [{ ...job, company: globex }]
            await flushPromises()
            expect(wrapper.text()).toContain('Globex')
            expect(reply.element.isConnected).toBe(true)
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

    // covers SET-138
    it('saves a job search being added or edited', async () => {
        const search = buildJobSearch({ id: 'search', name: 'Spring' })
        useJobSearchStore().jobSearches = [search]
        api.getAllJobSearches.mockResolvedValue([search])
        api.createJobSearch.mockResolvedValue('new')
        api.updateJobSearch.mockImplementation((input) => Promise.resolve(input))
        api.updateDeviceSettings.mockImplementation(savedDevicePatch)
        useDeviceSettingsStore().settings = buildDeviceSettings({ activeJobSearchId: 'search' })
        await visit('/settings', { AboutSettings: true, DataSettings: true })

        await button('New job search').trigger('click')
        await field('job-search-name-new').setValue('Autumn')
        await leave()
        await answer('Save')
        expect(api.createJobSearch).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ name: 'Autumn' }),
        )
        expect(at()).toBe('/home')

        await router.push('/settings')
        await flushPromises()
        await wrapper
            .findComponent(JobSearchSettings)
            .findAll('button')
            .find((b) => b.text() === 'Edit')!
            .trigger('click')
        await field('job-search-name-search').setValue('Summer')
        await leave()
        await answer('Save')
        expect(api.updateJobSearch).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ id: 'search', name: 'Summer' }),
        )
        expect(at()).toBe('/home')
    })

    describe('picking a language, which reloads the window', () => {
        const language = () =>
            wrapper
                .findAllComponents(SelectField)
                .find((s) => s.props('id') === 'settings-language')!

        async function pickWithStatusTyped() {
            reload.mockReset()
            api.updateDeviceSettings.mockImplementation(savedDevicePatch)
            api.createApplicationStatusOption.mockResolvedValue('new')
            api.getAllApplicationStatusOptions.mockResolvedValue([])
            useDeviceSettingsStore().settings = buildDeviceSettings()
            await visit('/settings', { AboutSettings: true, DataSettings: true })
            await button('Add status').trigger('click')
            await field('new-status-option').setValue('Panel')
            await language().get('[data-value="fr"]').trigger('mousedown')
            await flushPromises()
        }

        // covers SET-139
        it('asks about a changed form first, and Cancel keeps both as they were', async () => {
            await pickWithStatusTyped()
            expect(prompt()).toBeDefined()
            expect(api.updateDeviceSettings).not.toHaveBeenCalled()
            await answer('Cancel')
            expect(api.updateDeviceSettings).not.toHaveBeenCalled()
            expect(reload).not.toHaveBeenCalled()
            expect(language().get('[role="combobox"]').text()).toBe('English')
            expect(field('new-status-option').element.value).toBe('Panel')
        })

        // covers SET-139
        it.each([
            ['Save', 1],
            ['Discard', 0],
        ] as const)('%s settles the form, then reloads in the language', async (choice, saves) => {
            await pickWithStatusTyped()
            await answer(choice)
            expect(api.createApplicationStatusOption).toHaveBeenCalledTimes(saves)
            expect(api.updateDeviceSettings).toHaveBeenCalledExactlyOnceWith({ language: 'fr' })
            expect(reload).toHaveBeenCalledOnce()
        })
    })
})
