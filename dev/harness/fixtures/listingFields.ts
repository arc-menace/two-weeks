// The listing form as the details pane shows it, with a parsed description:
// rendered first, Edit switches to the textarea and Preview back. Clearing the
// text leaves the textarea, with no toggle.
import { defineComponent, h, ref } from 'vue'

import JobListingFields from '../../../src/components/application/JobListingFields.vue'
import { jobListingDraftOf } from '../../../src/drafts/jobListingDraft'

const DESCRIPTION = [
    '## About the role',
    'You will own a book of **AI-native** accounts. See [our blog](https://example.com/blog).',
    '- Close deals\n  - Mid-market\n  - Enterprise\n- Run the playbook',
    '| Level | Pay |\n| --- | --- |\n| L3 | $92k - $143k |\n| L4 | $128k - $195k |',
    '**Location**\nNew York City, NY',
    'Literal \\*stars\\* and snake\\_case stay as typed.',
].join('\n\n')

export default defineComponent(() => {
    const draft = ref({
        ...jobListingDraftOf(null),
        jobTitle: 'Account Executive',
        description: DESCRIPTION,
    })
    return () =>
        h('div', { class: 'max-w-4xl p-4' }, [
            h(JobListingFields, {
                id: 'job',
                modelValue: draft.value,
                'onUpdate:modelValue': (v: typeof draft.value) => (draft.value = v),
            }),
        ])
})
