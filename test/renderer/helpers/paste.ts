import { nextTick } from 'vue'
import type { DOMWrapper } from '@vue/test-utils'

/** The browser's order for a paste: the text is in the field when `input` fires. */
export async function pasteInto(input: DOMWrapper<Element>, text: string) {
    const element = input.element as HTMLInputElement
    element.value = text
    element.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
    await nextTick()
}
