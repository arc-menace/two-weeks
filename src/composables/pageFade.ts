// A page's arrival: it fades in where it is. From script, since pages have several roots or none of
// their own to put a <Transition> on, and nothing may wait on it.

/** `el` holds the new page and nothing of the old one. */
export function fadePageIn(el: Element | null | undefined) {
    // jsdom has no animate.
    el?.animate?.([{ opacity: 0 }, {}], { duration: 160, easing: 'ease-out' })
}
