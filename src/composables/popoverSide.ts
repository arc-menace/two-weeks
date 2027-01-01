// Tells `.tw-pop` (index.css) that a popover flipped above its anchor, so it slides up rather than down.
// CSS places it and can't say which side it chose.

/** For `@beforetoggle` on a popover whose gap from its anchor is a top margin, which `flip-block` swaps to the bottom. */
export function markPopoverSide(event: Event) {
    const popover = event.currentTarget as HTMLElement
    const mark = () =>
        popover.toggleAttribute(
            'data-above',
            parseFloat(getComputedStyle(popover).marginBottom) > 0,
        )
    // Not placed until it shows, which is before the next frame; a list can flip again while open.
    if ((event as ToggleEvent).newState === 'open') requestAnimationFrame(mark)
    else mark()
}
