// Saves typed text after a pause, per key, and on leaving the page, so each
// keystroke isn't a write and a pause in progress is never lost.
import { onBeforeUnmount } from 'vue'

export function useDebouncedSave<K>(save: (key: K) => void, delayMs: number) {
    const timers = new Map<K, ReturnType<typeof setTimeout>>()

    /** Drops `key`'s waiting save, for a write that already carries its text. */
    function cancel(key: K) {
        clearTimeout(timers.get(key))
        timers.delete(key)
    }

    function schedule(key: K) {
        cancel(key)
        timers.set(
            key,
            setTimeout(() => {
                timers.delete(key)
                save(key)
            }, delayMs),
        )
    }

    function flush(key: K) {
        if (!timers.has(key)) return
        cancel(key)
        save(key)
    }

    const isPending = (key: K) => timers.has(key)

    onBeforeUnmount(() => {
        for (const key of [...timers.keys()]) flush(key)
    })

    return { schedule, cancel, flush, isPending }
}
