// The journal's Profile form. Save writes only the fields edited since the form opened, so an
// undo that lands while it is open isn't written back over (sc-652). Its link rows keep their
// own inputs when one goes, and focus lands on a neighbour rather than dropping to the page
// (sc-705). Main is faked through window.api.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import ProfileSection from '../../../src/components/journal/ProfileSection.vue'
import { useUserStore } from '../../../src/store/user'
import { fakeApi, savedUserPatch, type FakeApi } from '../helpers/api'
import { buildUser } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi

beforeEach(() => {
    api = fakeApi()
    api.updateUser.mockImplementation(savedUserPatch)
})

async function openEdit(wrapper: VueWrapper) {
    const edit = wrapper
        .findAll('button')
        .find((b) => b.attributes('aria-label') === 'Edit profile')
    await edit?.trigger('click')
}

describe('saving the profile', () => {
    async function openProfile() {
        useUserStore().user = buildUser({
            firstName: 'Jane',
            email: 'jane@old.dev',
            links: [{ label: 'Site', url: 'jane.dev' }],
        })
        const wrapper = mount(ProfileSection)
        await openEdit(wrapper)
        // An undo of the import lands while the form is open.
        useUserStore().user = buildUser({ firstName: null, email: 'jane@old.dev', links: [] })
        return wrapper
    }

    it('writes nothing when the form is untouched', async () => {
        const wrapper = await openProfile()
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(api.updateUser).not.toHaveBeenCalled()
        expect(wrapper.find('form').exists()).toBe(false)
    })

    it('writes only the edited fields, keeping what the undo put back', async () => {
        const wrapper = await openProfile()
        await wrapper.get('#profile-email').setValue('jane@new.dev')
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(useUserStore().user).toMatchObject({
            firstName: null,
            email: 'jane@new.dev',
            links: [],
        })
    })
})

describe('focus after removing a link (JRN-PR-8)', () => {
    let wrapper: VueWrapper

    beforeEach(async () => {
        useUserStore().user = buildUser({
            links: [
                { label: 'GitHub', url: 'https://github.com/test' },
                { label: '', url: 'https://test.dev' },
                { label: 'Blog', url: 'https://blog.test.dev' },
            ],
        })
        wrapper = mount(ProfileSection, { attachTo: document.body })
        await openEdit(wrapper)
    })

    afterEach(() => {
        wrapper.unmount()
    })

    const byLabel = (label: string) => wrapper.find<HTMLInputElement>(`[aria-label="${label}"]`)
    const focused = () => document.activeElement?.getAttribute('aria-label')

    async function remove(n: number) {
        const target = byLabel(`Remove link ${n}`)
        target.element.focus()
        await target.trigger('click')
        await flushPromises()
    }

    it('goes to the link that took its place, keeping each row its own text', async () => {
        await remove(1)

        expect(byLabel('Link 1 url').element.value).toBe('https://test.dev')
        expect(byLabel('Link 2 label').element.value).toBe('Blog')
        expect(focused()).toBe('Remove link 1')
    })

    it('goes to the link before when the last is removed, and to "Add link" when none is left', async () => {
        await remove(3)
        expect(focused()).toBe('Remove link 2')

        await remove(2)
        await remove(1)
        expect(document.activeElement?.textContent?.trim()).toBe('Add link')
    })
})

describe('link icons', () => {
    const ICON = 'data:image/png;base64,AAAA'

    function mountWith(urls: string[]) {
        useUserStore().user = buildUser({ links: urls.map((url) => ({ label: '', url })) })
        return mount(ProfileSection)
    }

    it("shows the site's icon in place of the link icon once it is found", async () => {
        api.getLinkIcon.mockResolvedValue(ICON)
        const wrapper = mountWith(['github.com/jane'])
        await flushPromises()
        expect(wrapper.find('li img').attributes('src')).toBe(ICON)
    })

    it('keeps the link icon when the site has none or cannot be reached', async () => {
        api.getLinkIcon.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('offline'))
        const wrapper = mountWith(['jane.dev', 'blog.example.com'])
        await flushPromises()
        expect(wrapper.find('li img').exists()).toBe(false)
    })

    it('asks once per site, for its home', async () => {
        api.getLinkIcon.mockResolvedValue(ICON)
        mountWith(['github.com/jane', 'https://github.com/jane/dotfiles'])
        await flushPromises()
        expect(api.getLinkIcon).toHaveBeenCalledTimes(1)
        expect(api.getLinkIcon).toHaveBeenCalledWith('https://github.com')
    })
})
