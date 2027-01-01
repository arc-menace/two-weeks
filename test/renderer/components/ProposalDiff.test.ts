// The diff of a file's proposed edits (sc-291), on real Monaco: Accept and Reject under
// each hunk hand that hunk back, and a stale hunk can't be accepted.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { markRaw } from 'vue'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import type { CheckedClaims } from '../../../src/composables/claimCheck'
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

async function mountDiff(
    stale: { start: number; end: number }[] = [],
    claims: CheckedClaims | null = null,
) {
    model = markRaw(monaco.editor.createModel(BUFFER, 'markdown'))
    wrapper = mount(ProposalDiff, {
        attachTo: document.body,
        props: {
            model,
            proposed: { base: BUFFER, text: PROPOSAL, stale },
            sideBySide: false,
            claims,
        },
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

    describe('with flagged claims', () => {
        const flag = (quote: string, line: number): CheckedClaims['claims'][number] => ({
            quote,
            line,
            verdict: 'unsupported',
            reason: 'Not in the journal.',
            question: null,
        })
        const checked = { text: PROPOSAL, claims: [flag('TWO', 2), flag('NINE', 9)] }
        const marked = () => {
            const scratch = monaco.editor.getModels().find((m) => m !== model)!
            return monaco.editor
                .getModelMarkers({ resource: scratch.uri, owner: 'claim-check' })
                .map((m) => scratch.getValueInRange(m))
        }

        it('marks them on the proposed text, drawn though it is read-only', async () => {
            await mountDiff([], checked)
            await vi.waitFor(() => expect(marked()).toEqual(['TWO', 'NINE']))
            // What the editor draws: the squiggles Monaco leaves out of a read-only editor by default.
            const side = monaco.editor.getDiffEditors()[0].getModifiedEditor()
            expect(side.getOption(monaco.editor.EditorOption.renderValidationDecorations)).toBe(
                'on',
            )
        })

        it('marks a check that ends while the diff shows, and clears with it', async () => {
            await mountDiff()
            await wrapper.setProps({ claims: checked })
            await vi.waitFor(() => expect(marked()).toEqual(['TWO', 'NINE']))
            await wrapper.setProps({ claims: null })
            await vi.waitFor(() => expect(marked()).toEqual([]))
        })

        it("drops a rejected edit's mark and keeps the others on their text", async () => {
            await mountDiff([], checked)
            await vi.waitFor(() => expect(marked()).toEqual(['TWO', 'NINE']))
            const text = PROPOSAL.replace('TWO', 'two')
            await wrapper.setProps({ proposed: { base: BUFFER, text, stale: [] } })
            await vi.waitFor(() => expect(marked()).toEqual(['NINE']))
        })
    })
})
