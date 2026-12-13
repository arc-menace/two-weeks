// Deep equality for row and draft values, shared so the stores and the drafts agree on "unchanged".

// By tag, not instanceof: under the vmForks test pool structuredClone's objects come from another realm
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    Object.prototype.toString.call(value) === '[object Object]'

const isDate = (value: unknown): value is Date =>
    Object.prototype.toString.call(value) === '[object Date]'

export function sameValue(a: unknown, b: unknown): boolean {
    if (a === b) return true
    if (isDate(a) && isDate(b)) return a.getTime() === b.getTime()
    if (Array.isArray(a) && Array.isArray(b))
        return a.length === b.length && a.every((v, i) => sameValue(v, b[i]))
    if (isPlainObject(a) && isPlainObject(b)) {
        const keys = Object.keys(a)
        return (
            keys.length === Object.keys(b).length &&
            keys.every((k) => Object.hasOwn(b, k) && sameValue(a[k], b[k]))
        )
    }
    return false
}

/** `to`'s value for each field `row` still holds as `from`; one changed since is left alone, so an
 *  undo or redo doesn't replay over a later edit (sc-652, sc-724). */
export function unmovedFields<P extends object>(row: object, from: P, to: P): P {
    const now = row as Record<string, unknown>
    const was = from as Record<string, unknown>
    return Object.fromEntries(
        Object.entries(to).filter(([key]) => sameValue(now[key], was[key])),
    ) as P
}
