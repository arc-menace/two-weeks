// Lets the page on screen hold back a change made from outside it, like the
// sidebar switching job searches under an application with unsaved edits.
// Route changes go through onBeforeRouteLeave instead.

type Guard = () => Promise<boolean>

let current: Guard | null = null

/** Returns the release, for onBeforeUnmount. */
export function setLeaveGuard(guard: Guard): () => void {
    current = guard
    return () => {
        if (current === guard) current = null
    }
}

/** False when the page asked the user and they chose to stay. */
export async function confirmLeave(): Promise<boolean> {
    return current ? current() : true
}
