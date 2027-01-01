// Whether a top folder's rows may show a scrollbar while it slides open. jsdom has no layout or
// animations, so the heights are set by hand and `animate` only records.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import { useSectionFold } from '../../../src/composables/sectionFold'

let animated: { el: Element; frames: Keyframe[] }[] = []

beforeEach(() => {
    animated = []
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    Object.assign(HTMLElement.prototype, {
        getAnimations: () => [],
        animate(this: HTMLElement, frames: Keyframe[]) {
            animated.push({ el: this, frames })
            return { cancel() {} }
        },
    })
})

afterEach(() => {
    vi.unstubAllGlobals()
    delete (HTMLElement.prototype as Partial<HTMLElement>).animate
    delete (HTMLElement.prototype as Partial<HTMLElement>).getAnimations
})

/** Opens a folder whose rows need `needed` px and end up with `given`. */
async function open(needed: number, given: number) {
    const panel = document.createElement('div')
    const section = document.createElement('section')
    section.dataset.navSection = 'shut'
    panel.append(section)
    document.body.append(panel)

    const rows = document.createElement('div')
    rows.dataset.navRows = ''
    Object.defineProperty(rows, 'scrollHeight', { value: needed })
    Object.defineProperty(rows, 'clientHeight', { value: given })
    await useSectionFold(ref(panel)).fold(() => {
        section.dataset.navSection = 'open'
        section.append(rows)
    })
    panel.remove()
    return { section, rows }
}

// covers RES-401
describe('the scrollbar of a folder sliding open', () => {
    it('is held back when the rows all fit in the end', async () => {
        const { section, rows } = await open(80, 80)
        expect(animated.map((a) => a.el)).toEqual([rows, section])
        expect(animated[0].frames.every((f) => f.overflowY === 'hidden')).toBe(true)
    })

    it('shows from the start when they will need it', async () => {
        const { section } = await open(300, 80)
        expect(animated.map((a) => a.el)).toEqual([section])
    })
})
