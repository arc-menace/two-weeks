// The read-only work journal tab on the resume page. It reads the journal store,
// so an edit made on the Journal page shows while it is open.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import JournalView from '../../../src/components/resume/JournalView.vue'
import { useJournalStore } from '../../../src/store/journal'
import {
    buildCompany,
    buildEducation,
    buildJournalEntry,
    buildWorkExperience,
} from '../helpers/models'
import { RouterLink } from '../helpers/home'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let wrapper: VueWrapper

function mountView() {
    wrapper = mount(JournalView, { global: { stubs: { RouterLink } } })
}

afterEach(() => {
    wrapper.unmount()
})

const text = () => wrapper.text().replace(/\s+/g, ' ')

describe('JournalView', () => {
    // covers RES-370
    it('shows the journal with no edit controls, and links to the Journal page', () => {
        useJournalStore().$patch({
            workExperiences: [
                buildWorkExperience({
                    title: 'Engineer',
                    company: buildCompany({ name: 'Acme' }),
                    startMonth: '2022-03',
                    endMonth: null,
                    entries: [buildJournalEntry({ title: 'Cut CI time in half' })],
                }),
            ],
            education: [buildEducation({ school: 'State University' })],
        })
        mountView()

        expect(text()).toContain('Read-only')
        expect(wrapper.findAll('h3').map((h) => h.text())).toEqual([
            'Engineer at Acme',
            'State University',
        ])
        expect(text()).toContain('Cut CI time in half')
        expect(wrapper.find('button').exists()).toBe(false)
        const link = wrapper.find('a')
        expect(link.text()).toBe('Edit in Journal')
        expect(link.attributes('href')).toBe('/journal')
    })

    // covers RES-370
    it('follows edits made elsewhere', async () => {
        const journal = useJournalStore()
        journal.$patch({ workExperiences: [buildWorkExperience({ title: 'Engineer' })] })
        mountView()

        journal.workExperiences[0].title = 'Staff Engineer'
        await nextTick()

        expect(wrapper.find('h3').text()).toBe('Staff Engineer')
    })

    // covers RES-370
    it('says so when the journal is empty', () => {
        mountView()
        expect(text()).toContain(
            'Your journal is empty. Add your jobs and highlights on the Journal page.',
        )
    })
})
