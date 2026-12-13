// The building blocks of params.ts (see its header). Each check carries the type it admits.

export interface Check<T> {
    /** Null when `value` is a T, else what is wrong with it, starting with `path`. */
    (value: unknown, path: string): string | null
    // Invariant in T, so a check admitting less (or more) than the contract's type won't compile.
    readonly _admits?: (value: T) => T
}

/** The type a check admits. */
export type Admitted<C> = C extends Check<infer T> ? T : never

// Every Check<T> is one of these; Check<unknown> isn't, as Check is invariant.
type AnyCheck = (value: unknown, path: string) => string | null

const check = <T>(test: (value: unknown, path: string) => string | null) => test as Check<T>

function describe(value: unknown) {
    if (value === null) return 'null'
    if (Array.isArray(value)) return 'a list'
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? 'an invalid date' : 'a date'
    if (typeof value === 'number' && !Number.isFinite(value)) return String(value)
    if (value instanceof Uint8Array) return 'bytes'
    if (typeof value === 'string') return 'text'
    if (typeof value === 'object') return 'an object'
    return typeof value
}

const fail = (path: string, expected: string, value: unknown) =>
    `${path} must be ${expected}, not ${describe(value)}`

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date) &&
    !(value instanceof Uint8Array)

export const str = check<string>((v, p) => (typeof v === 'string' ? null : fail(p, 'text', v)))

// JSON can't carry NaN or Infinity, so IPC shouldn't either.
export const num = check<number>((v, p) =>
    typeof v === 'number' && Number.isFinite(v) ? null : fail(p, 'a number', v),
)

export const bool = check<boolean>((v, p) =>
    typeof v === 'boolean' ? null : fail(p, 'true or false', v),
)

export const date = check<Date>((v, p) =>
    v instanceof Date && !Number.isNaN(v.getTime()) ? null : fail(p, 'a date', v),
)

export const bytes = check<Uint8Array>((v, p) =>
    v instanceof Uint8Array ? null : fail(p, 'bytes', v),
)

/** For a union member's `key?: undefined`. */
export const absent = check<undefined>((v, p) => (v === undefined ? null : fail(p, 'absent', v)))

export function nullable<T>(inner: Check<T>) {
    return check<T | null>((v, p) => (v === null ? null : inner(v, p)))
}

export function optional<T>(inner: Check<T>) {
    return check<T | undefined>((v, p) => (v === undefined ? null : inner(v, p)))
}

export function oneOf<const T extends readonly (string | number | boolean | null)[]>(...values: T) {
    const shown = values.map((v) => JSON.stringify(v)).join(', ')
    return check<T[number]>((v, p) =>
        values.includes(v as T[number]) ? null : fail(p, `one of ${shown}`, v),
    )
}

export function array<T>(item: Check<T>) {
    return check<T[]>((v, p) => {
        if (!Array.isArray(v)) return fail(p, 'a list', v)
        for (const [i, entry] of v.entries()) {
            const problem = item(entry, `${p}[${i}]`)
            if (problem) return problem
        }
        return null
    })
}

export function record<T>(value: Check<T>) {
    return check<Record<string, T>>((v, p) => {
        if (!isPlainObject(v)) return fail(p, 'an object', v)
        for (const [key, entry] of Object.entries(v)) {
            const problem = value(entry, `${p}.${key}`)
            if (problem) return problem
        }
        return null
    })
}

/** Every key of `T`, optional ones included, mapped to its check. Pass `T` explicitly. */
export type Fields<T> = { [K in keyof Required<T>]: Check<T[K]> }

/** Checks the listed fields; extra keys pass, since handlers read only the ones they write. */
export function object<T>(fields: Fields<T>) {
    const entries = Object.entries(fields) as [string, Check<unknown>][]
    return check<T>((v, p) => {
        if (!isPlainObject(v)) return fail(p, 'an object', v)
        for (const [key, field] of entries) {
            const problem = field(v[key], `${p}.${key}`)
            if (problem) return problem
        }
        return null
    })
}

/** As `object`, but each field may be left out: for a patch, whose handler writes only the fields given. */
export function patchOf<T>(fields: Fields<T>) {
    const optionals = Object.fromEntries(
        Object.entries(fields).map(([key, field]) => [key, optional(field as Check<unknown>)]),
    )
    return object<Partial<T>>(optionals as Fields<Partial<T>>)
}

/** Admits a value any of `options` admits. */
export function union<const C extends readonly AnyCheck[]>(...options: C) {
    return check<Admitted<C[number]>>((v, p) => {
        const problems = new Set<string>()
        for (const option of options) {
            const problem = option(v, p)
            if (!problem) return null
            problems.add(problem)
        }
        return [...problems].join('; or ')
    })
}

/** Any object or any list, for a value its handler normalizes field by field from `unknown`. */
export const anyObject = check<Record<string, unknown>>((v, p) =>
    isPlainObject(v) ? null : fail(p, 'an object', v),
)
export const anyArray = check<unknown[]>((v, p) => (Array.isArray(v) ? null : fail(p, 'a list', v)))

/** Admits what `base` admits as a `T`: only for a value whose handler already normalizes the rest
 *  (a rule's condition, the user's settings blobs), so the check doesn't repeat that. */
export function handlerChecked<T>(base: AnyCheck) {
    return base as Check<T>
}
