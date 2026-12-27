// The claim check's view in the AI chat (sc-295): what it says about the flagged
// claims, that "Send answers" waits for an answer, and that Save writes only the
// changes left ticked.
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ClaimCheckView from '../../../src/components/resume/ClaimCheckView.vue'
import {
    createClaimCheck,
    type ClaimCheck,
    type ClaimCheckJournal,
} from '../../../src/composables/claimCheck'
import type { ClaimJournalChange, FlaggedClaim } from '../../../src/shared/claimCheck'
import { fakeApi, type FakeApi } from '../helpers/api'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

const CLAIM: FlaggedClaim = {
    quote: 'Led a team of 12',
    line: 3,
    verdict: 'overstated',
    reason: 'The journal says you mentored two.',
    question: 'How many did you lead?',
}

const ADDED: ClaimJournalChange = {
    kind: 'new',
    workExperienceId: 'job-id',
    owner: 'Engineer at Acme',
    entry: {
        type: 'project',
        title: 'Led the billing team',
        startMonth: null,
        endMonth: null,
        description: 'Five engineers.',
        keyMetrics: [],
        tags: [],
    },
}

let api: FakeApi
let check: ClaimCheck
let createEntry: ReturnType<typeof vi.fn>

beforeEach(() => {
    api = fakeApi()
    createEntry = vi.fn().mockResolvedValue('id')
    check = createClaimCheck({
        api,
        read: () => ({ path: 'Resume', text: '# Jane\n\n- Led a team of 12\n' }),
        journal: () => ({ createEntry, updateEntry: vi.fn() }) as unknown as ClaimCheckJournal,
    })
})

async function shown(claims: FlaggedClaim[]) {
    api.checkClaims.mockResolvedValueOnce({ claims, checked: 7, usage: null })
    await check.run()
    const wrapper = mount(ClaimCheckView, { props: { check } })
    await flushPromises()
    return wrapper
}

const button = (wrapper: Awaited<ReturnType<typeof shown>>, text: string) =>
    wrapper.findAll('button').find((b) => b.text() === text)!

describe('ClaimCheckView', () => {
    it('says when every claim is backed', async () => {
        const wrapper = await shown([])
        expect(wrapper.text()).toContain(
            'Every claim checked (7) is backed by your journal or master resume.',
        )
    })

    it('counts several flagged claims in the plural', async () => {
        const wrapper = await shown([CLAIM, CLAIM])
        expect(wrapper.text()).toContain(
            "2 of 7 claims aren't backed by your journal or master resume.",
        )
    })

    it('lists each flagged claim with its line, reason and question', async () => {
        const wrapper = await shown([CLAIM])
        expect(wrapper.text()).toContain(
            "1 of 7 claims isn't backed by your journal or master resume.",
        )
        expect(wrapper.text()).toContain('Says more than your journal')
        expect(wrapper.text()).toContain('Line 3')
        expect(wrapper.text()).toContain('The journal says you mentored two.')
        expect(wrapper.find('label').text()).toBe('How many did you lead?')
    })

    it('sends answers only once one is typed', async () => {
        const wrapper = await shown([CLAIM])
        expect(button(wrapper, 'Send answers').attributes('disabled')).toBeDefined()
        await wrapper.find('textarea').setValue('Five.')
        api.answerClaimQuestions.mockResolvedValueOnce({ changes: [ADDED], usage: null })
        await button(wrapper, 'Send answers').trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('Proposed journal changes')
        expect(wrapper.text()).toContain('New entry under Engineer at Acme')
        expect(wrapper.text()).toContain('Led the billing team')
    })

    it('saves the ticked changes, and none once unticked', async () => {
        const wrapper = await shown([CLAIM])
        await wrapper.find('textarea').setValue('Five.')
        api.answerClaimQuestions.mockResolvedValueOnce({ changes: [ADDED], usage: null })
        await check.sendAnswers()
        await flushPromises()
        await wrapper.find('input[type="checkbox"]').setValue(false)
        expect(button(wrapper, 'Save to journal').attributes('disabled')).toBeDefined()
        await wrapper.find('input[type="checkbox"]').setValue(true)
        await button(wrapper, 'Save to journal').trigger('click')
        await flushPromises()
        expect(createEntry).toHaveBeenCalledOnce()
        expect(wrapper.text()).toContain('Saved 1 change to your journal.')
    })
})
