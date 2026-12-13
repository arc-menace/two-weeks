// The resume editor's skeleton draws the tabs the page will restore, read from storage before
// the page has loaded, or the empty state when none will come back.
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import EditorSkeleton from '../../../src/components/layout/EditorSkeleton.vue'
import { storedDocumentTabCount } from '../../../src/composables/documentTabsHint'

const storeTabs = (panes: unknown) =>
    localStorage.setItem('documentTabs', JSON.stringify({ panes, recent: [], preview: null }))

beforeEach(() => localStorage.clear())

describe('storedDocumentTabCount', () => {
    it('counts every stored tab across panes and groups, once each', () => {
        storeTabs([[['markdown:A', 'pdf:A']], [['markdown:B', 'markdown:A']]])
        expect(storedDocumentTabCount()).toBe(3)
    })

    it('is 0 for nothing stored, or storage that is not a layout', () => {
        expect(storedDocumentTabCount()).toBe(0)
        localStorage.setItem('documentTabs', '{not json')
        expect(storedDocumentTabCount()).toBe(0)
        localStorage.setItem('documentTabs', JSON.stringify(['markdown:A']))
        expect(storedDocumentTabCount()).toBe(0)
    })
})

describe('EditorSkeleton', () => {
    const tabPlaceholders = (wrapper: ReturnType<typeof mount>) =>
        wrapper.findAll('.flex.gap-2 > .tw-skeleton')

    it('draws a placeholder per tab to restore, up to five', () => {
        storeTabs([[['markdown:A', 'pdf:A', 'markdown:B']]])
        expect(tabPlaceholders(mount(EditorSkeleton))).toHaveLength(3)

        storeTabs([[['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((p) => `markdown:${p}`)]])
        expect(tabPlaceholders(mount(EditorSkeleton))).toHaveLength(5)
    })

    it('shows the empty state, not a loading status, when no tabs will come back', () => {
        const wrapper = mount(EditorSkeleton)
        expect(wrapper.text()).toContain('No documents open')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })
})
