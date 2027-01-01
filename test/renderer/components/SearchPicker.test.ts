// The order a search lists its matches in: a same-named item, then names that start with the
// text, then the rest, each alphabetical unless the caller's order is kept. And what a screen
// reader is told is highlighted, and what Enter takes (A11Y-34).
import { mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SearchPicker from '../../../src/components/ui/SearchPicker.vue'

const item = (label: string) => ({ id: label, label })
const ITEMS = [
    'Zen Data',
    'data works',
    'Metadata Inc',
    'Acme',
    'Data',
    'Big Data Co',
    'Databox',
].map(item)

const scrolled = vi.fn()
Element.prototype.scrollIntoView = function (this: Element) {
    scrolled(this.id)
}

let wrapper: VueWrapper

afterEach(() => wrapper.unmount())

function mountPicker(props: Record<string, unknown> = {}) {
    wrapper = mount(SearchPicker, {
        props: { id: 'pick', modelValue: null, items: ITEMS, ...props },
        attachTo: document.body,
    })
}

const input = () => wrapper.get('input')
const listed = () => wrapper.findAll('[role="option"]').map((o) => o.text())
const highlighted = () => wrapper.find('[aria-selected="true"]').text()

async function search(text: string) {
    await input().trigger('focus')
    await input().setValue(text)
}

describe('the order of matches', () => {
    it('lists everything alphabetically before anything is typed', async () => {
        mountPicker()
        await input().trigger('focus')
        expect(listed()).toEqual([
            'Acme',
            'Big Data Co',
            'Data',
            'data works',
            'Databox',
            'Metadata Inc',
            'Zen Data',
        ])
    })

    it('puts the same name first, then names starting with the text, then the rest', async () => {
        mountPicker()
        await search('data')
        expect(listed()).toEqual([
            'Data',
            'data works',
            'Databox',
            'Big Data Co',
            'Metadata Inc',
            'Zen Data',
        ])
    })

    it("keeps the caller's order within each of those when asked to", async () => {
        mountPicker({ keepOrder: true })
        await search('data')
        expect(listed()).toEqual([
            'Data',
            'data works',
            'Databox',
            'Zen Data',
            'Metadata Inc',
            'Big Data Co',
        ])
    })

    it("ranks a caller's looser same-name match first, and lists it though the text isn't in it", async () => {
        mountPicker({
            sameName: (label: string, term: string) => label === 'Acme' && term === 'ACME Corp',
        })
        await search('ACME Corp')
        expect(listed()).toEqual(['Acme'])
    })

    it('cuts the list at the limit after ordering it', async () => {
        mountPicker({ limit: 2 })
        await search('data')
        expect(listed()).toEqual(['Data', 'data works'])
    })
})

describe('while closed', () => {
    it('ranks nothing when its items change, and each item once when it opens', async () => {
        const sameName = vi.fn(() => false)
        mountPicker({ term: 'dat', sameName })
        await wrapper.setProps({ items: [...ITEMS] })
        expect(sameName).not.toHaveBeenCalled()

        await input().trigger('focus')
        expect(listed()).toHaveLength(7)
        expect(sameName).toHaveBeenCalledTimes(ITEMS.length)
    })
})

describe('the Create option', () => {
    it('ends the list when no item has the name typed', async () => {
        mountPicker()
        await search('dat')
        expect(listed().at(-1)).toBe('Create “dat”')
    })

    it('is left out when an item has that name, whatever its case', async () => {
        mountPicker()
        await search('DATA')
        expect(listed()).not.toContain('Create “DATA”')
        expect(listed()[0]).toBe('Data')
    })
})

describe('the highlight', () => {
    const down = () => input().trigger('keydown', { key: 'ArrowDown' })

    it('starts over on the first match when the text changes', async () => {
        mountPicker()
        await search('data')
        await down()
        expect(highlighted()).toBe('data works')
        await input().setValue('dat')
        expect(highlighted()).toBe('Data')
    })

    it('starts over when the items change', async () => {
        mountPicker()
        await search('data')
        await down()
        await wrapper.setProps({ items: [...ITEMS, item('Data Two')] })
        expect(highlighted()).toBe('Data')
    })

    it('stays where it was through a close and reopen with the same list', async () => {
        mountPicker()
        await search('data')
        await down()
        await input().trigger('keydown', { key: 'Escape' })
        expect(listed()).toEqual([])
        await down()
        expect(highlighted()).toBe('Databox')
    })

    it.each([
        ['limit', { limit: 3 }],
        ['keepOrder', { keepOrder: true }],
        ['allowCreate', { allowCreate: false }],
        ['sameName', { sameName: () => false }],
    ])('starts over when %s changes', async (_name, props) => {
        mountPicker()
        await search('data')
        await down()
        await wrapper.setProps(props)
        expect(highlighted()).toBe('Data')
    })

    it('picks the highlighted match on Enter', async () => {
        mountPicker()
        await search('data')
        await down()
        await input().trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('update:modelValue')).toEqual([['data works']])
    })
})

it('points at the highlighted option as the arrows move it, and keeps it in view', async () => {
    mountPicker({ items: ['Acme', 'Globex'].map(item) })
    expect(input().attributes('aria-activedescendant')).toBeUndefined()

    await input().trigger('focus')
    const active = () =>
        wrapper.get(`[id="${input().attributes('aria-activedescendant')}"][aria-selected="true"]`)
    expect(active().text()).toBe('Acme')
    await input().trigger('keydown', { key: 'ArrowDown' })
    expect(active().text()).toBe('Globex')
    await vi.waitFor(() => expect(scrolled).toHaveBeenLastCalledWith(active().attributes('id')))

    await input().trigger('keydown', { key: 'Enter' })
    expect(wrapper.emitted('update:modelValue')).toEqual([['Globex']])
})
