// After a delete from a list, focus lands on the item that took its place, else the one before,
// else the list's add button (A11Y-29), list by list. The rule itself is deleteFocus.test.ts.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, h, ref } from 'vue'
import ApplicationDocumentsSection from '../../../src/components/application/ApplicationDocumentsSection.vue'
import ApplicationTrackerDetails from '../../../src/components/application/ApplicationTrackerDetails.vue'
import ApplicationTimelineDetails from '../../../src/components/application/ApplicationTimelineDetails.vue'
import ProsConsSection from '../../../src/components/application/ProsConsSection.vue'
import CompanyContacts from '../../../src/components/company/CompanyContacts.vue'
import AwardSection from '../../../src/components/journal/AwardSection.vue'
import CertificationSection from '../../../src/components/journal/CertificationSection.vue'
import PendingEntryList from '../../../src/components/journal/PendingEntryList.vue'
import SkillsSection from '../../../src/components/journal/SkillsSection.vue'
import StandaloneEntriesSection from '../../../src/components/journal/StandaloneEntriesSection.vue'
import ApplicationContactsSection from '../../../src/components/application/ApplicationContactsSection.vue'
import EducationSection from '../../../src/components/journal/EducationSection.vue'
import WorkExperienceSection from '../../../src/components/journal/WorkExperienceSection.vue'
import JobSearchSettings from '../../../src/components/settings/JobSearchSettings.vue'
import ProConRulesSettings from '../../../src/components/settings/ProConRulesSettings.vue'
import StatusOptionsSettings from '../../../src/components/settings/StatusOptionsSettings.vue'
import ConfirmButton from '../../../src/components/ui/ConfirmButton.vue'
import { entryDraftOf, type EntryDraft } from '../../../src/drafts/journalDraft'
import type { ProConRule } from '../../../src/models'
import { useApplicationStore } from '../../../src/store/applications'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useJournalStore } from '../../../src/store/journal'
import { useSettingsStore } from '../../../src/store/settings'
import { fakeApi, type FakeApi } from '../helpers/api'
import { seedApplicationTrackers } from '../helpers/applications'
import {
    buildApplicationContact,
    buildApplicationDocument,
    buildAward,
    buildCertification,
    buildApplicationProCon,
    buildApplicationStatusOption,
    buildApplicationTracker,
    buildApplicationTrackerStatus,
    buildCompany,
    buildContact,
    buildDeviceSettings,
    buildEducation,
    buildJobSearch,
    buildJournalEntry,
    buildSkill,
    buildWorkExperience,
    buildWorkExperienceReference,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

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
    useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled: false })
})

afterEach(() => wrapper.unmount())

function mountIn(component: Parameters<typeof mount>[0]) {
    wrapper = mount(component, {
        attachTo: document.body,
        global: { stubs: { RouterLink: { template: '<a><slot /></a>' }, TimelineMarker: true } },
    })
}

const row = (id: string) => wrapper.find(`[data-focus-row="${id}"]`)
const focused = () => document.activeElement
/** The button in `scope` whose text or label is `name`. */
function named(name: string, scope: Element = wrapper.element as Element) {
    const found = [...scope.querySelectorAll('button')].filter(
        (b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name,
    )
    expect(found, name).toHaveLength(1)
    return found[0]
}
/** Answers the ConfirmButton in `id`'s row (or the only one). */
async function confirmIn(id?: string) {
    const button = wrapper
        .findAllComponents(ConfirmButton)
        .find((c) => !id || (c.element as Element).closest(`[data-focus-row="${id}"]`))!
    button.vm.$emit('confirm')
    await flushPromises()
}

// covers A11Y-29
/** Opens the contact modal from the name `opener`, as a click focuses it first, and deletes. */
async function deleteFromModal(opener: string) {
    const name = named(opener)
    name.focus()
    name.click()
    await flushPromises()
    const modal = wrapper.find('dialog[open]')
    const button = wrapper
        .findAllComponents(ConfirmButton)
        .find((c) => modal.element.contains(c.element as Element))!
    button.vm.$emit('confirm')
    await flushPromises()
}

describe.each([
    {
        list: 'education',
        section: EducationSection,
        add: 'Add education',
        seed: () => {
            useJournalStore().education = [
                buildEducation({ id: 'a', school: 'A', endMonth: '2020-05' }),
                buildEducation({ id: 'b', school: 'B', endMonth: '2018-05' }),
                buildEducation({ id: 'c', school: 'C', endMonth: '2016-05' }),
            ]
            api.deleteEducation.mockResolvedValue(true)
        },
    },
    {
        list: 'certifications',
        section: CertificationSection,
        add: 'Add certification',
        seed: () => {
            useJournalStore().certifications = [
                buildCertification({ id: 'a', name: 'A', issuedMonth: '2020-05' }),
                buildCertification({ id: 'b', name: 'B', issuedMonth: '2018-05' }),
                buildCertification({ id: 'c', name: 'C', issuedMonth: '2016-05' }),
            ]
            api.deleteCertification.mockResolvedValue(true)
        },
    },
    {
        list: 'awards',
        section: AwardSection,
        add: 'Add award',
        seed: () => {
            useJournalStore().awards = [
                buildAward({ id: 'a', name: 'A', receivedMonth: '2020-05' }),
                buildAward({ id: 'b', name: 'B', receivedMonth: '2018-05' }),
                buildAward({ id: 'c', name: 'C', receivedMonth: '2016-05' }),
            ]
            api.deleteAward.mockResolvedValue(true)
        },
    },
    {
        list: 'outside work highlights',
        section: StandaloneEntriesSection,
        add: 'Add highlight',
        seed: () => {
            useJournalStore().standaloneEntries = ['a', 'b', 'c'].map((id) =>
                buildJournalEntry({ id, title: id.toUpperCase() }),
            )
            api.deleteJournalEntry.mockResolvedValue(true)
            api.getJournalEntryTypes.mockResolvedValue([])
        },
    },
])('$list', ({ section, add, seed }) => {
    beforeEach(() => {
        seed()
        mountIn(section)
    })

    it('focuses the next item, then the one before, then its add button', async () => {
        await confirmIn('b')
        expect(focused()).toBe(named('Edit', row('c').element))
        await confirmIn('c')
        expect(focused()).toBe(named('Edit', row('a').element))
        await confirmIn('a')
        expect(focused()).toBe(named(add))
    })
})

// covers A11Y-29
describe('work experience', () => {
    const highlights = [
        buildJournalEntry({ id: 'h1', title: 'One', workExperienceId: 'new' }),
        buildJournalEntry({ id: 'h2', title: 'Two', workExperienceId: 'new' }),
    ]
    const ann = buildContact({ id: 'ann', firstName: 'Ann', lastName: 'A' })
    const bob = buildContact({ id: 'bob', firstName: 'Bob', lastName: 'B' })
    const references = [
        buildWorkExperienceReference({ id: 'r1', workExperienceId: 'new', contact: ann }),
        buildWorkExperienceReference({ id: 'r2', workExperienceId: 'new', contact: bob }),
    ]

    beforeEach(() => {
        useJournalStore().workExperiences = [
            buildWorkExperience({
                id: 'new',
                title: 'Lead',
                startMonth: '2022-01',
                endMonth: '2023-01',
                entries: [...highlights],
                references: [...references],
            }),
            buildWorkExperience({
                id: 'old',
                title: 'Engineer',
                startMonth: '2020-01',
                endMonth: '2021-12',
            }),
        ]
        api.deleteJournalEntry.mockResolvedValue(true)
        api.getJournalEntryTypes.mockResolvedValue([])
        api.deleteWorkExperienceReference.mockResolvedValue(true)
        api.deleteWorkExperience.mockResolvedValue(true)
        api.deleteContact.mockResolvedValue(true)
        useJournalStore().contacts = [ann, bob]
        mountIn(WorkExperienceSection)
    })

    it('focuses the next highlight after one is deleted', async () => {
        await confirmIn('h1')
        expect(focused()).toBe(named('Edit', row('h2').element))
    })

    it('focuses the role\'s "Add highlight" when its last highlight goes', async () => {
        await confirmIn('h1')
        await confirmIn('h2')
        expect(focused()).toBe(named('Add highlight', row('new').element))
    })

    it('focuses the next reference, then the role\'s "Add reference"', async () => {
        await confirmIn('ann')
        expect(focused()).toBe(named('Bob B'))
        await confirmIn('bob')
        expect(focused()).toBe(named('Add reference', row('new').element))
    })

    // covers A11Y-30
    it('focuses the next reference after the contact is deleted from its modal', async () => {
        await deleteFromModal('Ann A')
        expect(focused()).toBe(named('Bob B'))
    })

    it('focuses the next role after one is deleted', async () => {
        const roleDelete = wrapper
            .findAllComponents(ConfirmButton)
            .find((c) => String(c.props('prompt')).startsWith('Delete this job'))!
        roleDelete.vm.$emit('confirm')
        await flushPromises()
        expect(focused()).toBe(named('Edit', row('old').element.querySelector('header')!))
    })
})

// covers A11Y-29
describe('status options', () => {
    const options = [
        buildApplicationStatusOption({ id: 'o1', status: 'Applied' }),
        buildApplicationStatusOption({ id: 'o2', status: 'Interview' }),
    ]

    beforeEach(() => {
        useSettingsStore().applicationStatusOptions = [...options]
        api.deleteApplicationStatusOption.mockImplementation((id) => {
            options.splice(
                options.findIndex((o) => o.id === id),
                1,
            )
            return Promise.resolve(true)
        })
        api.getAllApplicationStatusOptions.mockImplementation(() => Promise.resolve([...options]))
        mountIn(StatusOptionsSettings)
    })

    it('focuses the next status, then "Add status"', async () => {
        named('Remove', row('o1').element).click()
        await flushPromises()
        expect(focused()).toBe(named('Edit', row('o2').element))
        named('Remove', row('o2').element).click()
        await flushPromises()
        expect(focused()).toBe(named('Add status'))
    })
})

// covers A11Y-29
describe('skills', () => {
    beforeEach(() => {
        useJournalStore().skills = [
            buildSkill({ id: 's1', name: 'Go' }),
            buildSkill({ id: 's2', name: 'Rust' }),
        ]
        api.deleteSkill.mockResolvedValue(true)
        mountIn(SkillsSection)
    })

    it('focuses the next skill, then "Add skill"', async () => {
        await confirmIn('go')
        expect(row('go').exists()).toBe(false)
        expect(row('rust').element.contains(focused())).toBe(true)
        await confirmIn('rust')
        expect(focused()).toBe(named('Add skill'))
    })

    it('leaves focus alone when the delete fails', async () => {
        api.deleteSkill.mockRejectedValue(new Error('locked'))
        const before = named('Add skill')
        before.focus()
        await confirmIn('go')
        expect(focused()).toBe(before)
    })
})

// covers A11Y-29
describe('pro/con rules', () => {
    const rule = (id: string): ProConRule => ({
        id,
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        side: 'pro',
        title: id,
        weight: 1,
        condition: null,
    })

    beforeEach(() => {
        useSettingsStore().proConRules = [rule('r1'), rule('r2')]
        api.deleteProConRule.mockResolvedValue(true)
        mountIn(ProConRulesSettings)
    })

    it('focuses the next rule, then "Add rule"', async () => {
        named('Remove', row('r1').element).click()
        await flushPromises()
        expect(focused()).toBe(named('Edit', row('r2').element))
        named('Remove', row('r2').element).click()
        await flushPromises()
        expect(focused()).toBe(named('Add rule'))
    })
})

// covers A11Y-29
describe('job searches', () => {
    let searches = ['j1', 'j2', 'j3'].map((id, i) =>
        buildJobSearch({ id, name: id, startDate: new Date(2026, 5 - i, 1) }),
    )

    beforeEach(() => {
        useJobSearchStore().jobSearches = [...searches]
        api.deleteJobSearch.mockImplementation((id) => {
            searches = searches.filter((s) => s.id !== id)
            return Promise.resolve(true)
        })
        api.getAllJobSearches.mockImplementation(() => Promise.resolve([...searches]))
        mountIn(JobSearchSettings)
    })

    it('focuses the next job search, else the one before', async () => {
        await confirmIn('j2')
        expect(row('j2').exists()).toBe(false)
        expect(row('j3').element.contains(focused())).toBe(true)
        await confirmIn('j3')
        expect(row('j1').element.contains(focused())).toBe(true)
    })
})

// covers A11Y-29
describe("a new experience's unsaved highlights", () => {
    beforeEach(() => {
        const entries = ref(['One', 'Two'].map((title) => ({ ...entryDraftOf(null), title })))
        mountIn(
            defineComponent(
                () => () =>
                    h('div', [
                        h('input', { id: 'tags' }),
                        entries.value.length
                            ? h(PendingEntryList, {
                                  modelValue: entries.value,
                                  'onUpdate:modelValue': (next: EntryDraft[]) =>
                                      (entries.value = next),
                                  emptyFocusId: 'tags',
                              })
                            : null,
                    ]),
            ),
        )
    })

    const items = () => wrapper.findAll('article')

    it('focuses the next highlight, then the field it was given', async () => {
        named('Remove', items()[0].element).click()
        await flushPromises()
        expect(items()).toHaveLength(1)
        expect(items()[0].text()).toContain('Two')
        expect(focused()).toBe(named('Edit', items()[0].element))
        named('Remove', items()[0].element).click()
        await flushPromises()
        expect((focused() as HTMLElement).id).toBe('tags')
    })
})

// The application's sections read the tracker from the store, as the page does.
function hostOf(render: (tracker: ReturnType<typeof trackerOf>) => ReturnType<typeof h>) {
    return defineComponent(() => {
        const tracker = computed(() => trackerOf())
        return () => render(tracker.value)
    })
}
const trackerOf = () => useApplicationStore().trackerById.get('tracker')!

// covers A11Y-29
describe('pros and cons', () => {
    beforeEach(() => {
        seedApplicationTrackers([
            buildApplicationTracker({
                id: 'tracker',
                prosCons: [
                    buildApplicationProCon({ id: 'p1', side: 'pro', title: 'Remote' }),
                    buildApplicationProCon({ id: 'c1', side: 'con', title: 'Commute' }),
                ],
            }),
        ])
        api.deleteApplicationProCon.mockResolvedValue(true)
        mountIn(hostOf((tracker) => h(ProsConsSection, { tracker, now: new Date() })))
    })

    async function deleteEntry(id: string) {
        named('Edit', row(id).element).click()
        await flushPromises()
        named('Delete', row(id).element).click()
        await flushPromises()
    }

    it('focuses the side\'s "Add pro" when its last entry goes, there or in the header', async () => {
        await deleteEntry('p1')
        expect(focused()).toBe(named('Add pro'))
        await deleteEntry('c1')
        expect(focused()).toBe(named('Add con'))
        expect(row('c1').exists()).toBe(false)
    })
})

// covers A11Y-29, A11Y-30
describe('people', () => {
    const ann = buildContact({ id: 'ann', firstName: 'Ann', lastName: 'A' })
    const bob = buildContact({ id: 'bob', firstName: 'Bob', lastName: 'B' })

    beforeEach(() => {
        useJournalStore().contacts = [ann, bob]
        seedApplicationTrackers([
            buildApplicationTracker({
                id: 'tracker',
                contacts: [
                    buildApplicationContact({
                        id: 'l1',
                        applicationTrackerId: 'tracker',
                        contactId: 'ann',
                    }),
                    buildApplicationContact({
                        id: 'l2',
                        applicationTrackerId: 'tracker',
                        contactId: 'bob',
                    }),
                ],
            }),
        ])
        api.deleteApplicationContact.mockResolvedValue(true)
        api.deleteContact.mockResolvedValue(true)
        mountIn(hostOf((tracker) => h(ApplicationContactsSection, { tracker })))
    })

    it('focuses the next person, then "Add"', async () => {
        await confirmIn('ann')
        expect(focused()).toBe(named('Bob B'))
        await confirmIn('bob')
        expect(focused()).toBe(named('Add'))
    })

    it('focuses the next person after the contact is deleted from its modal', async () => {
        await deleteFromModal('Ann A')
        expect(focused()).toBe(named('Bob B'))
    })
})

// covers A11Y-29
describe('documents', () => {
    beforeEach(() => {
        const links = [
            buildApplicationDocument({ id: 'l1', kind: 'resume', fileName: 'one.pdf' }),
            buildApplicationDocument({ id: 'l2', kind: 'resume', fileName: 'two.pdf' }),
        ]
        seedApplicationTrackers([buildApplicationTracker({ id: 'tracker', documents: links })])
        api.resolveApplicationDocuments.mockResolvedValue(
            links.map((l) => ({ id: l.id, name: l.fileName, path: `/${l.fileName}` })),
        )
        api.deleteApplicationDocument.mockResolvedValue(true)
        mountIn(hostOf((tracker) => h(ApplicationDocumentsSection, { tracker })))
    })

    it('focuses the next link, then the kind\'s "Add" menu', async () => {
        await flushPromises()
        named('Unlink', row('l1').element).click()
        await flushPromises()
        expect(focused()).toBe(named('two.pdf', row('l2').element))
        named('Unlink', row('l2').element).click()
        await flushPromises()
        expect(focused()).toBe(named('Add resume'))
    })
})

// covers A11Y-29
describe('timeline events', () => {
    beforeEach(() => {
        const steps = [
            buildApplicationTrackerStatus({ id: 's1', status: 'Applied', position: 'a0' }),
            buildApplicationTrackerStatus({ id: 's2', status: 'Interview', position: 'a1' }),
        ]
        const tracker = buildApplicationTracker({ id: 'tracker', statuses: steps })
        seedApplicationTrackers([tracker])
        api.deleteApplicationTrackerStatus.mockResolvedValue(true)
        api.getApplicationTracker.mockResolvedValue({ ...tracker, statuses: [steps[1]] })
        mountIn(
            hostOf((tracker) =>
                h(ApplicationTimelineDetails, {
                    trackerId: 'tracker',
                    statuses: tracker.statuses,
                    now: new Date(),
                }),
            ),
        )
    })

    it('focuses the next step on the rail', async () => {
        await wrapper.find('[data-focus-row="s1"]').trigger('click')
        await confirmIn()
        expect(focused()).toBe(row('s2').element)
    })
})

// covers A11Y-29, A11Y-30
describe('contacts', () => {
    const company = buildCompany({ id: 'acme' })

    beforeEach(() => {
        useJournalStore().contacts = [
            buildContact({ id: 'k1', firstName: 'Ann', lastName: 'A', company }),
            buildContact({ id: 'k2', firstName: 'Bob', lastName: 'B', company }),
        ]
        api.deleteContact.mockResolvedValue(true)
        mountIn(hostOf(() => h(CompanyContacts, { company })))
    })

    it('focuses the next contact after one is deleted from its modal', async () => {
        await deleteFromModal('Ann A')
        expect(focused()).toBe(named('Bob B'))
    })

    it("leaves focus alone when the modal opened with focus outside the contact's row", async () => {
        const bobName = named('Bob B')
        bobName.focus()
        named('Ann A').click()
        await flushPromises()
        const modal = wrapper.find('dialog[open]')
        wrapper
            .findAllComponents(ConfirmButton)
            .find((c) => modal.element.contains(c.element as Element))!
            .vm.$emit('confirm')
        await flushPromises()
        expect(focused()).toBe(bobName)
    })
})

// covers A11Y-30
describe('applications', () => {
    const DETAIL_STUBS = {
        ApplicationTimelineDetails: true,
        PayComparison: true,
        ProsConsSection: true,
        ApplicationDocumentsSection: true,
        ApplicationContactsSection: true,
        ApplicationQuestionsSection: true,
        JobListingFields: true,
        CompensationEditor: true,
        CompanyLogo: true,
        CompanyPicker: true,
        FavoriteToggle: true,
    }

    // The page's card list in brief, beside the details pane whose Delete closes it.
    const Page = defineComponent(() => {
        const store = useApplicationStore()
        return () =>
            h('div', [
                h('div', { 'data-focus-list': 'applications' }, [
                    ...[...store.trackerById.keys()].map((id) =>
                        h('div', { key: id, 'data-focus-row': id }, [h('button', `Card ${id}`)]),
                    ),
                    h('button', { 'data-focus-fallback': '' }, 'Add'),
                ]),
                store.trackerById.has('t1')
                    ? h(ApplicationTrackerDetails, { trackerId: 't1' })
                    : null,
            ])
    })

    beforeEach(() => {
        seedApplicationTrackers([
            buildApplicationTracker({ id: 't1' }),
            buildApplicationTracker({ id: 't2' }),
        ])
        api.deleteApplicationTracker.mockResolvedValue(true)
        wrapper = mount(Page, { attachTo: document.body, global: { stubs: DETAIL_STUBS } })
    })

    it('focuses the next card after Delete in the details pane', async () => {
        await confirmIn()
        expect(focused()).toBe(named('Card t2'))
    })
})
