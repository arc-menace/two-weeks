// src/api.ts: every argument leaves the page clone-safe, so no caller copies a store row by hand.
import { describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { cloneSafe, cloneSafeApi } from '../../src/api'
import type { TwoWeeksApi } from '../../src/shared/ipcContract'
import { buildUser } from './helpers/models'

describe('cloneSafe', () => {
    it('unwraps a reactive object at every depth, so structured clone takes it', () => {
        const row = reactive({ name: 'Ann', profile: { links: [{ url: 'a.example' }] } })
        expect(() => structuredClone(row)).toThrow()
        const safe = cloneSafe(row)
        expect(() => structuredClone(safe)).not.toThrow()
        expect(safe).toEqual({ name: 'Ann', profile: { links: [{ url: 'a.example' }] } })
    })

    // A spread of a store row is plain on top and still a proxy underneath.
    it('unwraps proxies held inside a plain object or array', () => {
        const held = reactive({ tags: ['a', 'b'], when: { day: 1 } })
        const payload = { ...held, list: [held.when, reactive({ x: 1 })] }
        expect(() => structuredClone(payload)).toThrow()
        expect(structuredClone(cloneSafe(payload))).toEqual({
            tags: ['a', 'b'],
            when: { day: 1 },
            list: [{ day: 1 }, { x: 1 }],
        })
    })

    it('passes Dates, null, undefined and primitives through as they are', () => {
        const when = new Date('2026-01-02T03:04:05Z')
        const row = reactive({ when, gone: null, missing: undefined, count: 3, on: true })
        const safe = cloneSafe(row)
        expect(safe.when).toBe(when)
        expect(safe).toEqual({ when, gone: null, missing: undefined, count: 3, on: true })
        expect(cloneSafe(null)).toBeNull()
        expect(cloneSafe('text')).toBe('text')
    })

    it('copies a reactive array and leaves the original alone', () => {
        const list = reactive([{ id: 'a' }, { id: 'b' }])
        const safe = cloneSafe(list)
        expect(() => structuredClone(safe)).not.toThrow()
        safe[0].id = 'changed'
        expect(list[0].id).toBe('a')
    })

    it('sends a ref as its value, unwrapped', () => {
        const held = ref({ nested: { n: 1 } })
        expect(structuredClone(cloneSafe(held))).toEqual({ nested: { n: 1 } })
        expect(structuredClone(cloneSafe({ held }))).toEqual({ held: { nested: { n: 1 } } })
    })

    it('sends a store user as structured clone needs it', () => {
        const plain = buildUser({ links: [{ label: 'Site', url: 'ann.example' }] })
        expect(structuredClone(cloneSafe(reactive(plain)))).toEqual(plain)
    })
})

describe('cloneSafeApi', () => {
    it('hands each call clone-safe arguments and passes listeners through untouched', async () => {
        const updateUser = vi.fn((input: unknown) => {
            structuredClone(input)
            return Promise.resolve(input)
        })
        const onWindowWillMove = vi.fn()
        const api = cloneSafeApi({ updateUser, onWindowWillMove } as unknown as TwoWeeksApi)
        const plain = { firstName: 'Ann', links: [{ label: 'Site', url: 'ann.example' }] }

        await expect(api.updateUser(reactive(plain))).resolves.toEqual(plain)
        expect(api.onWindowWillMove).toBe(onWindowWillMove)
    })
})
