// The resume page's frame. ?tools=ok|pandoc|both picks which render tools fail.
import { defineComponent, h, ref } from 'vue'

import ResumeEmptyState from '../../../src/components/resume/ResumeEmptyState.vue'
import ResumeWorkspace from '../../../src/components/resume/ResumeWorkspace.vue'
import type { RenderToolsStatus } from '../../../src/shared/render'

const ok = { ok: true as const, version: '1.0.0' }
const missing = { ok: false as const, error: 'Not found at /app/vendor/pandoc' }
const broken = { ok: false as const, error: 'Exited with code 137' }

const STATES: Record<string, RenderToolsStatus> = {
    ok: { pandoc: ok, typst: ok },
    pandoc: { pandoc: missing, typst: ok },
    both: { pandoc: missing, typst: broken },
}

export default defineComponent(() => {
    const tools = ref(STATES[new URLSearchParams(location.search).get('tools') ?? 'both'])
    const checking = ref(false)
    function recheck() {
        checking.value = true
        setTimeout(() => {
            checking.value = false
            tools.value = STATES.ok
        }, 600)
    }
    return () =>
        h(
            'div',
            { style: 'height: calc(100vh - 3rem)' },
            h(
                ResumeWorkspace,
                { tools: tools.value, checking: checking.value, onRecheck: recheck },
                {
                    navigator: () =>
                        h('p', { class: 'text-ink-faint m-0 text-sm' }, 'Navigator goes here.'),
                    default: () => h(ResumeEmptyState),
                },
            ),
        )
})
