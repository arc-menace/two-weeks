// The Skills section's rows: what each shows for a note and for where it is tagged, and
// that typing in the add form, which renders the section per keystroke, renders no row.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import SkillsSection from '../../../src/components/journal/SkillsSection.vue'
import { useJournalStore } from '../../../src/store/journal'
import { fakeApi, type FakeApi } from '../helpers/api'
import { buildSkill, buildWorkExperience } from '../helpers/models'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

let api: FakeApi
let wrapper: VueWrapper
/** The rows rendered again since mounting, by skill name. */
let rendered: string[]

beforeEach(() => {
    api = fakeApi()
    rendered = []
    const journal = useJournalStore()
    journal.skills = [
        buildSkill({ id: 'go', name: 'Go', note: 'Daily since 2019' }),
        buildSkill({ id: 'rust', name: 'Rust' }),
    ]
    journal.workExperiences = [
        buildWorkExperience({ title: 'Engineer', company: null, tags: ['Go', 'SQL'] }),
        buildWorkExperience({ title: 'Engineer', company: null, tags: ['go'] }),
        buildWorkExperience({ title: 'Lead', company: null, tags: ['Go'] }),
    ]
    wrapper = mount(SkillsSection, {
        attachTo: document.body,
        global: {
            mixins: [
                {
                    updated(this: { $options: { __name?: string }; item?: { name: string } }) {
                        if (this.$options.__name === 'SkillRow') rendered.push(this.item!.name)
                    },
                },
            ],
        },
    })
})

afterEach(() => {
    wrapper.unmount()
})

const row = (key: string) => wrapper.get(`[data-focus-row="${key}"]`)
const button = (label: string) =>
    wrapper.findAll('button').find((b) => b.attributes('aria-label') === label)!

describe('a skill row', () => {
    it('shows its note, with where it is tagged, each title once, as the tooltip', () => {
        const note = row('go').get('span.truncate')
        expect(note.text()).toBe('Daily since 2019')
        expect(note.attributes('title')).toBe('Tagged on Engineer, Lead')
    })

    it('shows where it is tagged when it has no note', () => {
        const uses = row('sql').get('span.truncate')
        expect(uses.text()).toBe('Engineer')
        expect(uses.attributes('title')).toBe('Engineer')
    })

    it('says so when it is tagged nowhere, and only then can be deleted', () => {
        const uses = row('rust').get('span.truncate')
        expect(uses.text()).toBe('Not tagged anywhere')
        expect(uses.attributes('title')).toBeUndefined()
        expect(button('Delete Rust')).toBeDefined()
        expect(button('Delete Go')).toBeUndefined()
    })

    it('saves the note typed in it', async () => {
        const noted = buildSkill({ id: 'rust', name: 'Rust', note: 'Hobby' })
        api.updateSkill.mockResolvedValue(noted)
        api.getAllSkills.mockResolvedValue([noted])
        await button('Edit note on Rust').trigger('click')
        await flushPromises()
        expect(document.activeElement?.id).toBe('skill-note-rust')

        await wrapper.get('#skill-note-rust').setValue('Hobby')
        await row('rust').get('form').trigger('submit')
        await flushPromises()
        expect(api.updateSkill).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({ id: 'rust', note: 'Hobby' }),
        )
        expect(row('rust').get('span.truncate').text()).toBe('Hobby')
    })
})

describe('typing', () => {
    it('in the add form renders no row', async () => {
        await wrapper.get('button[data-focus-fallback]').trigger('click')
        await wrapper.get('#skill-new-name').setValue('Kotlin')
        await wrapper.get('#skill-new-years').setValue('3')
        await wrapper.get('#skill-new-note').setValue('Android')
        await flushPromises()
        expect(rendered).toEqual([])
    })

    it("in a row's note, and saving it, renders that row alone", async () => {
        api.updateSkill.mockReturnValue(new Promise(() => {}))
        await button('Edit note on Rust').trigger('click')
        await flushPromises()
        rendered = []

        await wrapper.get('#skill-note-rust').setValue('Hobby')
        await flushPromises()
        expect(rendered).toEqual(['Rust'])

        // The save is still out, so this is the busy state alone, before the list changes.
        await row('rust').get('form').trigger('submit')
        await flushPromises()
        expect(row('rust').get('button[type="submit"]').attributes('aria-busy')).toBe('true')
        expect(new Set(rendered)).toEqual(new Set(['Rust']))
    })
})
