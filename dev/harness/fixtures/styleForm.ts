// The Style tab's Form view with the built-in settings declared and a few set.
// Its models are stand-ins with just the calls the form makes; edits change the
// text and re-render.
import { defineComponent, h } from 'vue'

import StyleForm from '../../../src/components/resume/StyleForm.vue'
import { STYLE_SETTINGS } from '../../../src/shared/styleSettings'

function model(initial: string) {
    let text = initial
    const listeners = new Set<() => void>()
    return {
        getValue: () => text,
        set(next: string) {
            text = next
            listeners.forEach((l) => l())
        },
        onDidChangeContent(listener: () => void) {
            listeners.add(listener)
            return { dispose: () => listeners.delete(listener) }
        },
    }
}

const doc = model(
    '---\nkind: resume\npaper: a4\nfont-size: 11pt\naccent: "#1f4e79"\n---\n\n# Jane\n',
)
const look = model('#let resume(body) = body\n')

/** The Classic starter's defaults the built-in list lacks, as that style declares them. */
const CLASSIC: Record<string, string> = {
    font: 'Libertinus Serif',
    'line-spacing': 'normal',
    'heading-case': 'upper',
    'heading-rule': 'true',
    'name-align': 'center',
    'contact-separator': '|',
}

const api = {
    styleSchema: async () => ({
        kind: 'declared',
        settings: STYLE_SETTINGS.map((s) => ({ ...s, default: s.default ?? CLASSIC[s.key] })),
        skipped: [],
    }),
    styleOptions: async () => ({
        fonts: ['Libertinus Serif', 'Source Sans 3', 'Inter'],
        systemFonts: ['Georgia'],
        installedFonts: [],
    }),
    fontPreview: async () => null,
    addSystemFont: async () => [],
    addFont: async () => null,
}

const width = Number(new URLSearchParams(location.search).get('width')) || 640

export default defineComponent(
    () => () =>
        h(
            'div',
            {
                class: 'border-line h-[900px] border-[1px] border-solid',
                style: { width: `${width}px` },
            },
            [
                h(StyleForm, {
                    doc: { path: 'Classic Resume', model: doc, replace: (t: string) => doc.set(t) },
                    look: { name: 'style.typ', model: look, dirty: false },
                    api,
                    pageLimit: 1,
                } as never),
            ],
        ),
)
