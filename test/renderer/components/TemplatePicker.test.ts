// Picking a template by its first page (sc-303): default first, a radio group,
// and the name in place of a thumbnail that is rendering or failed.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TemplatePicker from '../../../src/components/resume/TemplatePicker.vue'
import type { DocumentEntry } from '../../../src/shared/documents'

const thumbnails = vi.hoisted(() => ({
    resolve: new Map<string, (url: string | null) => void>(),
    styled: new Map<string, (url: string | null) => void>(),
}))
vi.mock('../../../src/composables/templateThumbnails', () => ({
    templateThumbnail: (path: string) =>
        new Promise<string | null>((resolve) => thumbnails.resolve.set(path, resolve)),
    styleThumbnail: (doc: string, path: string) =>
        new Promise<string | null>((resolve) => thumbnails.styled.set(`${doc}>${path}`, resolve)),
}))

function template(path: string, templateName: string | null = null): DocumentEntry {
    return {
        path,
        name: path,
        type: 'document',
        id: null,
        kind: 'resume',
        template: 'template',
        templateName,
        modified: new Date(),
    }
}

const TEMPLATES = [template('Classic', 'Classic serif'), template('Sans')]

let wrapper: VueWrapper

beforeEach(() => {
    thumbnails.resolve.clear()
    thumbnails.styled.clear()
    wrapper = mount(TemplatePicker, {
        props: {
            id: 'picker',
            label: 'Start from',
            templates: TEMPLATES,
            modelValue: 'Classic',
            'onUpdate:modelValue': (path: string) => wrapper.setProps({ modelValue: path }),
        },
    })
})

afterEach(() => wrapper.unmount())

const cards = () => wrapper.findAll('[role="radio"]')
const checked = () => cards().map((c) => c.attributes('aria-checked'))

describe('the cards', () => {
    it('are a radio group labelled by the label', () => {
        const group = wrapper.find('[role="radiogroup"]')
        expect(group.attributes('aria-labelledby')).toBe('picker-label')
        expect(wrapper.find('#picker-label').text()).toBe('Start from')
    })

    it('show the default first, marked "Default", each by its template name', () => {
        expect(cards().map((c) => c.find('.truncate').text())).toEqual(['Classic serif', 'Sans'])
        expect(cards()[0].text()).toContain('Default')
        expect(cards()[1].text()).not.toContain('Default')
    })

    it('check the picked template', () => {
        expect(checked()).toEqual(['true', 'false'])
    })
})

describe('clicking a card', () => {
    it('picks it and moves aria-checked', async () => {
        await cards()[1].trigger('click')
        expect(wrapper.emitted('update:modelValue')).toEqual([['Sans']])
        expect(checked()).toEqual(['false', 'true'])
    })
})

describe('the thumbnail', () => {
    it('says "Rendering…" while it renders, then the name when it fails', async () => {
        await flushPromises()
        expect(cards()[1].find('.aspect-\\[8\\.5\\/11\\]').text()).toBe('Rendering…')
        thumbnails.resolve.get('Sans')!(null)
        await flushPromises()
        expect(cards()[1].find('.aspect-\\[8\\.5\\/11\\]').text()).toBe('Sans')
        expect(cards()[1].find('img').exists()).toBe(false)
    })

    it('shows the first page once drawn', async () => {
        await flushPromises()
        thumbnails.resolve.get('Classic')!('blob:classic')
        await flushPromises()
        const img = cards()[0].find('img')
        expect(img.attributes('src')).toBe('blob:classic')
        expect(img.attributes('alt')).toBe('Classic serif, first page')
    })
})

describe('the thumbnail of a document in each style (sc-413)', () => {
    const img = (i: number) => cards()[i].find('img')

    beforeEach(async () => {
        await wrapper.setProps({ previewOf: 'jobs/Acme/Resume' })
        await flushPromises()
    })

    it("shows the template's page until the document's renders, then the document's", async () => {
        thumbnails.resolve.get('Classic')!('blob:classic')
        await flushPromises()
        expect(img(0).attributes('src')).toBe('blob:classic')
        thumbnails.styled.get('jobs/Acme/Resume>Classic')!('blob:mine')
        await flushPromises()
        expect(img(0).attributes('src')).toBe('blob:mine')
    })

    it("keeps the document's page when the template's arrives after it", async () => {
        thumbnails.styled.get('jobs/Acme/Resume>Classic')!('blob:mine')
        await flushPromises()
        thumbnails.resolve.get('Classic')!('blob:classic')
        await flushPromises()
        expect(img(0).attributes('src')).toBe('blob:mine')
    })

    it("keeps the template's page when the document's fails, and renders until both settle", async () => {
        thumbnails.resolve.get('Sans')!(null)
        await flushPromises()
        expect(cards()[1].find('.aspect-\\[8\\.5\\/11\\]').text()).toBe('Rendering…')
        thumbnails.styled.get('jobs/Acme/Resume>Sans')!(null)
        thumbnails.resolve.get('Classic')!('blob:classic')
        thumbnails.styled.get('jobs/Acme/Resume>Classic')!(null)
        await flushPromises()
        expect(cards()[1].find('.aspect-\\[8\\.5\\/11\\]').text()).toBe('Sans')
        expect(img(0).attributes('src')).toBe('blob:classic')
    })
})
