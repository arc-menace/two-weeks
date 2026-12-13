// One async request as a single state, so loading, error and value can't disagree.
// Only the latest run counts: starting another, cancel() and reset() drop
// whatever is in flight, and onCancel lets main stop it too.
import { onScopeDispose, shallowRef, type ShallowRef } from 'vue'
import { ipcErrorMessage } from './ipcError'

export type RequestState<T, Tag = undefined> =
    | { status: 'idle' }
    | { status: 'loading'; tag: Tag }
    | { status: 'done'; tag: Tag; value: T }
    | { status: 'failed'; tag: Tag; error: string }

export type Request<T, Tag = undefined> = {
    state: Readonly<ShallowRef<RequestState<T, Tag>>>
    /** Starts `read` under a fresh id, dropping the run before it. */
    run: (tag: Tag, read: (id: string) => Promise<T>) => Promise<void>
    /** Drops the run in flight, if any, and goes idle. A finished run's result stays. */
    cancel: () => void
    /** Drops the run in flight and any result. */
    reset: () => void
}

export function useRequest<T, Tag = undefined>({
    onCancel,
}: { onCancel?: (id: string) => void } = {}): Request<T, Tag> {
    // Shallow: a result is replaced whole, never edited in place.
    const state = shallowRef<RequestState<T, Tag>>({ status: 'idle' })
    let current: string | null = null

    function drop() {
        if (!current) return
        onCancel?.(current)
        current = null
    }

    async function run(tag: Tag, read: (id: string) => Promise<T>) {
        drop()
        const id = crypto.randomUUID()
        current = id
        state.value = { status: 'loading', tag }
        try {
            const value = await read(id)
            if (current === id) state.value = { status: 'done', tag, value }
        } catch (err) {
            if (current === id) state.value = { status: 'failed', tag, error: ipcErrorMessage(err) }
        } finally {
            if (current === id) current = null
        }
    }

    function cancel() {
        if (!current) return
        drop()
        state.value = { status: 'idle' }
    }

    function reset() {
        drop()
        state.value = { status: 'idle' }
    }

    onScopeDispose(drop)

    return { state, run, cancel, reset }
}

/** The value of a finished run, else null. */
export const requestValue = <T, Tag>(state: RequestState<T, Tag>): T | null =>
    state.status === 'done' ? state.value : null

/** The error of a failed run, else null. */
export const requestError = <T, Tag>(state: RequestState<T, Tag>): string | null =>
    state.status === 'failed' ? state.error : null
