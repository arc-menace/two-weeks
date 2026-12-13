// The conflict bar's two forms: an ordinary outside change, and a style file
// replaced by the other kind, which can only be taken (sc-388).
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import DocumentDiskNotice from '../../../src/components/resume/DocumentDiskNotice.vue'

const doc = { path: 'Resume', conflict: '$body$\n', missing: false }

const buttons = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findAll('button').map((b) => b.text())

describe('DocumentDiskNotice', () => {
    it('offers Compare, Take theirs and Keep mine for an ordinary conflict', () => {
        const wrapper = mount(DocumentDiskNotice, { props: { doc, comparing: false } })

        expect(wrapper.text()).toContain(
            'This file was changed outside the app while you had unsaved edits.',
        )
        expect(buttons(wrapper)).toEqual(['Compare', 'Take theirs', 'Keep mine'])
    })

    it('offers only Take theirs when the file was replaced by the other kind', async () => {
        const wrapper = mount(DocumentDiskNotice, {
            props: { doc, comparing: false, replacedBy: 'pandoc-template.typ' },
        })

        expect(wrapper.text()).toContain(
            "This file was replaced outside the app by a pandoc-template.typ while you had unsaved edits. Your edits can't be saved to it.",
        )
        expect(buttons(wrapper)).toEqual(['Take theirs'])
        await wrapper.find('button').trigger('click')
        expect(wrapper.emitted('takeTheirs')).toHaveLength(1)
    })
})
