// An open question's "Answer with AI" follows the AI features switch (APPS-Q-4, sc-718).
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { computed, defineComponent, h } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ApplicationQuestionsSection from '../../../src/components/application/ApplicationQuestionsSection.vue'
import QuestionEditor from '../../../src/components/application/QuestionEditor.vue'
import { failureNotice } from '../../../src/composables/failureNotice'
import type { QuestionDraft } from '../../../src/composables/questionDraft'
import { useApplicationStore } from '../../../src/store/applications'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationQuestion,
    buildApplicationTracker,
    buildDeviceSettings,
} from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'
import { seedApplicationTrackers } from '../helpers/applications'

vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

usePiniaPerTest()

const STUBS = {
    PaneSection: { template: '<section><slot /><slot name="actions" /></section>' },
    QuestionEditor: true,
}

const Host = defineComponent(() => {
    const tracker = computed(() => useApplicationStore().trackerById.get('tracker')!)
    return () => h(ApplicationQuestionsSection, { tracker: tracker.value })
})

let wrapper: VueWrapper
let api: FakeApi

beforeEach(() => {
    failureNotice.value = null
    api = fakeApi()
    seedApplicationTrackers([
        buildApplicationTracker({
            id: 'tracker',
            questions: [buildApplicationQuestion({ id: 'q1', question: 'Why us?' })],
        }),
    ])
})

afterEach(() => wrapper.unmount())

async function openQuestion(aiFeaturesEnabled: boolean) {
    useDeviceSettingsStore().settings = buildDeviceSettings({ aiFeaturesEnabled })
    wrapper = mount(Host, { global: { stubs: STUBS } })
    await wrapper.find('button[aria-expanded]').trigger('click')
    await flushPromises()
}

const answerWithAi = () => wrapper.findAll('button').filter((b) => b.text() === 'Answer with AI')

describe('"Answer with AI" on an open question', () => {
    // covers APPS-Q-4
    it('shows with AI features on', async () => {
        await openQuestion(true)
        expect(answerWithAi()).toHaveLength(1)
    })

    // covers APPS-Q-4
    it('is hidden with AI features off', async () => {
        await openQuestion(false)
        expect(answerWithAi()).toHaveLength(0)
        expect(wrapper.find('[aria-label="Delete question"]').exists()).toBe(true)
    })
})

// covers APP-29
describe('deleting an open question', () => {
    async function emptyAndDelete() {
        await openQuestion(true)
        const draft = wrapper.findComponent(QuestionEditor).props('draft') as QuestionDraft
        draft.fields.value!.question = ''
        await flushPromises()
        await wrapper.find('[aria-label="Delete question"]').trigger('click')
        await flushPromises()
    }

    it('says nothing of an emptied one that could not be saved', async () => {
        api.deleteApplicationQuestion.mockResolvedValue(true)
        await emptyAndDelete()
        expect(wrapper.findComponent(QuestionEditor).exists()).toBe(false)
        expect(failureNotice.value).toBeNull()
    })

    it('keeps its editor open when the delete fails', async () => {
        api.deleteApplicationQuestion.mockRejectedValue(new Error('The disk is full.'))
        await emptyAndDelete()
        expect(wrapper.findComponent(QuestionEditor).exists()).toBe(true)
        expect(wrapper.text()).toContain('The disk is full.')
    })
})
