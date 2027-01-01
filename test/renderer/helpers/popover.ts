// jsdom has no popover API, so a click on a `popovertarget` button opens nothing, and a popover
// that builds its content on open (ConfirmButton, SkillChip, IconPicker) stays empty.
import { nextTick } from 'vue'

const toggleEvent = (type: string, newState: 'open' | 'closed') =>
    Object.assign(new Event(type), { newState })

/** Sends a popover what a real open does, in its order: `beforetoggle`, then `toggle` as a later task. */
export async function openPopover(popover: Element) {
    // jsdom won't focus inside an element with a popover attribute, so it comes off while open.
    popover.removeAttribute('popover')
    popover.dispatchEvent(toggleEvent('beforetoggle', 'open'))
    await nextTick()
    popover.dispatchEvent(toggleEvent('toggle', 'open'))
    await nextTick()
}

/** Opens every ConfirmButton's question in a wrapper, so a test can read and answer it. */
export async function openConfirms(within: { element: Element }) {
    for (const popover of within.element.querySelectorAll('[role="alertdialog"]'))
        await openPopover(popover)
}
