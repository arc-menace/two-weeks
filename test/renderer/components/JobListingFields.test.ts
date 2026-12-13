// The listing form's description: rendered markdown until the user asks to
// edit it, and the textarea whenever there is nothing to render.
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import JobListingFields from '../../../src/components/application/JobListingFields.vue'
import { jobListingDraftOf, type JobListingDraft } from '../../../src/drafts/jobListingDraft'
import { fakeApi } from '../helpers/api'
import { buildJobListing } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let wrapper: VueWrapper

const draftWith = (description: string | null): JobListingDraft =>
    reactive(jobListingDraftOf(buildJobListing(), description))

function mountWith(draft: JobListingDraft) {
    wrapper = mount(JobListingFields, {
        props: { id: 'job', modelValue: draft },
    })
}

beforeEach(() => {
    fakeApi()
})

afterEach(() => {
    wrapper.unmount()
})

const textarea = () => wrapper.find('#job-description')
const rendered = () => wrapper.find('.markdown')
const toggle = () => wrapper.findAll('button').find((b) => ['Edit', 'Preview'].includes(b.text()))

describe('a description', () => {
    beforeEach(() => mountWith(draftWith('## About\n\nBuild **things**.')))

    it('shows rendered at first', () => {
        expect(rendered().find('h2').text()).toBe('About')
        expect(rendered().find('strong').text()).toBe('things')
        expect(textarea().exists()).toBe(false)
        expect(toggle()?.text()).toBe('Edit')
    })

    it('switches to the textarea on Edit and back on Preview', async () => {
        await toggle()!.trigger('click')
        expect((textarea().element as HTMLTextAreaElement).value).toBe(
            '## About\n\nBuild **things**.',
        )
        expect(rendered().exists()).toBe(false)
        expect(toggle()?.text()).toBe('Preview')

        await toggle()!.trigger('click')
        expect(rendered().exists()).toBe(true)
        expect(textarea().exists()).toBe(false)
    })

    it('stays the textarea when cleared while editing', async () => {
        await toggle()!.trigger('click')
        await textarea().setValue('')
        expect(textarea().exists()).toBe(true)
        expect(toggle()?.attributes('disabled')).toBeDefined()

        await textarea().setValue('New text')
        expect(textarea().exists()).toBe(true)
        expect(toggle()?.text()).toBe('Preview')
        expect(toggle()?.attributes('disabled')).toBeUndefined()
    })

    it('shows rendered again for a new draft', async () => {
        await toggle()!.trigger('click')
        await wrapper.setProps({ modelValue: draftWith('Another listing') })
        expect(rendered().text()).toBe('Another listing')
        expect(textarea().exists()).toBe(false)
    })
})

describe('an empty description', () => {
    it.each([null, '', '  \n '])('%j shows the textarea with a disabled toggle', (description) => {
        mountWith(draftWith(description))
        expect(textarea().exists()).toBe(true)
        expect(rendered().exists()).toBe(false)
        // Always present so the first typed character doesn't shift the field (LIST-7).
        expect(toggle()?.attributes('disabled')).toBeDefined()
    })
})
