// A role in the journal with references, for its rows' and forms' motion. Saves call window.api, so they fail here.
import { defineComponent, h } from 'vue'

import WorkExperienceRole from '../../../src/components/journal/WorkExperienceRole.vue'
import {
    buildContact,
    buildJournalEntry,
    buildWorkExperience,
    buildWorkExperienceReference,
} from '../../../test/renderer/helpers/models'

const experience = buildWorkExperience({
    title: 'Senior Engineer',
    entries: [buildJournalEntry({ title: 'Cut build times' })],
    references: [
        buildWorkExperienceReference({
            contact: buildContact({
                firstName: 'Priya',
                lastName: 'Raman',
                jobTitle: 'Director of Engineering',
                agreedToBeReference: true,
            }),
            relationship: 'manager',
        }),
        buildWorkExperienceReference({
            contact: buildContact({ firstName: 'Sam', lastName: 'Ortiz' }),
            relationship: 'peer',
        }),
    ],
})

export default defineComponent(
    () => () =>
        h(
            'div',
            { class: 'bg-card rounded-card shadow-card w-[56rem] p-5' },
            h(WorkExperienceRole, { experience }),
        ),
)
