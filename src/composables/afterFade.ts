// A closing dialog or popover stays drawn while it fades (`dialog` and `.tw-pop` in index.css),
// so what it shows is cleared once that is over.

/** Runs `clear` when `el` has faded out: at once if nothing fades, and never if it opened again meanwhile. */
export function afterFade(el: HTMLElement | null | undefined, clear: () => void): void {
    // A dialog's `close` event comes a frame late, so it may have opened again by now.
    if (el instanceof HTMLDialogElement && el.open) return
    // jsdom has no getAnimations.
    const fades = el?.getAnimations?.() ?? []
    if (!fades.length) return clear()
    void Promise.allSettled(fades.map((fade) => fade.finished)).then(() => {
        if (!el?.matches('[open], :popover-open')) clear()
    })
}
