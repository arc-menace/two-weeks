// One async read as a single state: only the latest run may write it, and every
// way of abandoning a run reports its id. A missed check lets a slow, superseded
// result land over the one the user asked for last.
import { effectScope, type EffectScope } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    requestError,
    requestValue,
    useRequest,
    type Request,
} from '../../../src/composables/request'

type Deferred = { id: string; resolve: (value: string) => void; reject: (err: Error) => void }

let scope: EffectScope
let request: Request<string, 'plain' | 'ai'>
let onCancel: ReturnType<typeof vi.fn<(id: string) => void>>
let calls: Deferred[]

const read = (id: string) =>
    new Promise<string>((resolve, reject) => calls.push({ id, resolve, reject }))

beforeEach(() => {
    calls = []
    onCancel = vi.fn<(id: string) => void>()
    scope = effectScope()
    request = scope.run(() => useRequest<string, 'plain' | 'ai'>({ onCancel }))!
})

afterEach(() => scope.stop())

describe('a single run', () => {
    it('starts idle', () => {
        expect(request.state.value).toEqual({ status: 'idle' })
    })

    it('is loading with its tag, then done with the value', async () => {
        const pending = request.run('ai', read)
        expect(request.state.value).toEqual({ status: 'loading', tag: 'ai' })
        calls[0].resolve('page')
        await pending
        expect(request.state.value).toEqual({ status: 'done', tag: 'ai', value: 'page' })
        expect(requestValue(request.state.value)).toBe('page')
        expect(requestError(request.state.value)).toBeNull()
    })

    it("fails with the AppError's text, without electron's prefix", async () => {
        const pending = request.run('plain', read)
        calls[0].reject(
            new Error("Error invoking remote method 'x:y': AppError: The site answered 404"),
        )
        await pending
        expect(request.state.value).toEqual({
            status: 'failed',
            tag: 'plain',
            error: 'The site answered 404',
        })
        expect(requestValue(request.state.value)).toBeNull()
    })

    it('gives each run its own id', () => {
        void request.run('plain', read)
        void request.run('plain', read)
        expect(calls[1].id).not.toBe(calls[0].id)
    })

    it('clears the last value and error when the next one starts', async () => {
        const first = request.run('plain', read)
        calls[0].resolve('page')
        await first
        void request.run('plain', read)
        expect(requestValue(request.state.value)).toBeNull()

        const third = request.run('plain', read)
        calls[2].reject(new Error('Busy'))
        await third
        void request.run('ai', read)
        expect(requestError(request.state.value)).toBeNull()
    })
})

describe('only the latest run counts', () => {
    it('reports the one in flight as cancelled when another starts', () => {
        void request.run('plain', read)
        void request.run('plain', read)
        expect(onCancel).toHaveBeenCalledExactlyOnceWith(calls[0].id)
    })

    it('ignores a superseded value that arrives late', async () => {
        const first = request.run('plain', read)
        const second = request.run('ai', read)
        calls[1].resolve('second')
        await second
        calls[0].resolve('first')
        await first
        expect(request.state.value).toEqual({ status: 'done', tag: 'ai', value: 'second' })
    })

    it('ignores a superseded failure, and stays loading for the live one', async () => {
        const first = request.run('plain', read)
        void request.run('ai', read)
        calls[0].reject(new Error('Busy'))
        await first
        expect(request.state.value).toEqual({ status: 'loading', tag: 'ai' })
    })

    it('does not report a finished run as cancelled when another starts', async () => {
        const first = request.run('plain', read)
        calls[0].resolve('first')
        await first
        void request.run('plain', read)
        expect(onCancel).not.toHaveBeenCalled()
    })
})

describe('cancel', () => {
    it('reports the run, goes idle and drops the late value', async () => {
        const pending = request.run('plain', read)
        request.cancel()
        expect(onCancel).toHaveBeenCalledWith(calls[0].id)
        expect(request.state.value).toEqual({ status: 'idle' })
        calls[0].resolve('late')
        await pending
        expect(request.state.value).toEqual({ status: 'idle' })
    })

    it('keeps a finished result and reports nothing', async () => {
        const pending = request.run('plain', read)
        calls[0].resolve('page')
        await pending
        request.cancel()
        expect(onCancel).not.toHaveBeenCalled()
        expect(requestValue(request.state.value)).toBe('page')
    })

    it('runs when the scope is disposed', () => {
        void request.run('plain', read)
        scope.stop()
        expect(onCancel).toHaveBeenCalledWith(calls[0].id)
    })
})

describe('reset', () => {
    it('clears a finished result', async () => {
        const pending = request.run('plain', read)
        calls[0].reject(new Error('Busy'))
        await pending
        request.reset()
        expect(request.state.value).toEqual({ status: 'idle' })
        expect(onCancel).not.toHaveBeenCalled()
    })

    it('reports and drops a run in flight', async () => {
        const pending = request.run('plain', read)
        request.reset()
        expect(onCancel).toHaveBeenCalledWith(calls[0].id)
        calls[0].resolve('late')
        await pending
        expect(request.state.value).toEqual({ status: 'idle' })
    })
})
