// The AI chat's edits waiting for review, to check that Accept and Reject take a real click:
// a test's click goes straight to the button, even under another of Monaco's layers. The line
// on top says what the last click handed back.
import { defineComponent, h, markRaw, ref } from 'vue'

import ProposalDiff from '../../../src/components/resume/ProposalDiff.vue'
import { monaco } from '../../../src/composables/monaco'

const BUFFER = `${Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of the letter`).join('\n')}\n`
const PROPOSAL = BUFFER.replace('Line 3 of', 'Line three of')
    .replace('Line 15 of the letter\n', '')
    .replace('Line 30 of', 'Line thirty of')

export default defineComponent(() => {
    const model = markRaw(monaco.editor.createModel(BUFFER, 'markdown'))
    const last = ref('nothing yet')
    const sideBySide = ref(false)
    return () =>
        h('div', [
            h('p', { id: 'last' }, last.value),
            h('button', { onClick: () => (sideBySide.value = !sideBySide.value) }, 'Side by side'),
            h(ProposalDiff, {
                style: 'height: 500px',
                model,
                proposed: { base: BUFFER, text: PROPOSAL, stale: [] },
                sideBySide: sideBySide.value,
                onAccept: (hunk) => (last.value = `accept ${JSON.stringify(hunk)}`),
                onReject: (hunk) => (last.value = `reject ${JSON.stringify(hunk)}`),
            }),
        ])
})
