// A removed row stays in place while it slides out, so its x can be clicked again.
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { reactive } from 'vue'
import CompensationEditor from '../../../src/components/application/CompensationEditor.vue'
import { compensationDraftOf, newItemDraft } from '../../../src/drafts/compensationDraft'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

// covers COMP-9
describe('removing a row', () => {
    it('removes only that row when its x is clicked twice', async () => {
        const draft = reactive({
            ...compensationDraftOf(null, 'USD'),
            items: [
                newItemDraft('pay', 'base'),
                newItemDraft('pay', 'bonus'),
                newItemDraft('benefit', 'dental'),
            ],
        })
        const wrapper = mount(CompensationEditor, { props: { id: 'pay', modelValue: draft } })
        const remove = wrapper.find('button[aria-label^="Remove"]').element as HTMLButtonElement

        remove.click()
        await wrapper.vm.$nextTick()
        remove.click()

        expect(draft.items.map((item) => item.kind)).toEqual(['bonus', 'dental'])
        wrapper.unmount()
    })
})
