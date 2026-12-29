// The diff of a file's proposed edits (sc-291), on real Monaco: Accept and Reject under
// each hunk hand that hunk back, and a stale hunk can't be accepted.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markRaw } from 'vue'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { default: ProposalDiff } = await import('../../../src/components/resume/ProposalDiff.vue')

const BUFFER = 'one\ntwo\nthree\nfour\nfive\nsix\nseven\neight\nnine\nten\n'
const PROPOSAL = BUFFER.replace('two', 'TWO').replace('nine', 'NINE')

let wrapper: VueWrapper
let model: Monaco.editor.ITextModel

afterEach(() => {
    wrapper.unmount()
    model.dispose()
})

async function mountDiff(stale: { start: number; end: number }[] = []) {
    model = markRaw(monaco.editor.createModel(BUFFER, 'markdown'))
    wrapper = mount(ProposalDiff, {
        attachTo: document.body,
        props: { model, proposed: { base: BUFFER, text: PROPOSAL, stale }, sideBySide: false },
    })
    await vi.waitFor(
        () => {
            if (!wrapper.findAll('button').length) throw new Error('no hunks yet')
        },
        { timeout: 4000 },
    )
    await flushPromises()
}

const buttons = (label: string) => wrapper.findAll('button').filter((b) => b.text() === label)

describe('ProposalDiff', () => {
    it('puts Accept and Reject under each hunk, handing the hunk back', async () => {
        await mountDiff()
        expect(buttons('Accept')).toHaveLength(2)
        await buttons('Accept')[0].trigger('click')
        await buttons('Reject')[1].trigger('click')
        expect(wrapper.emitted('accept')).toEqual([
            [{ from: { start: 1, end: 2 }, to: { start: 1, end: 2 } }],
        ])
        expect(wrapper.emitted('reject')).toEqual([
            [{ from: { start: 8, end: 9 }, to: { start: 8, end: 9 } }],
        ])
    })

    // jsdom has no hit testing, so only that they are raised; dev/harness/?fixture=proposalDiff clicks them.
    it("lifts the buttons over Monaco's text layer, which would take the clicks", async () => {
        await mountDiff()
        const zone = buttons('Accept')[0].element.closest<HTMLElement>('[monaco-view-zone]')
        expect(zone?.style.zIndex).toBe('1')
    })

    it("disables a stale hunk's Accept and says why", async () => {
        await mountDiff([{ start: 8, end: 9 }])
        expect(buttons('Accept').map((b) => b.attributes('disabled') !== undefined)).toEqual([
            false,
            true,
        ])
        expect(wrapper.text()).toContain('You changed this text since')
    })
})
