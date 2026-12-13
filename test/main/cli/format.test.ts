// Git-style id prefixes and the date flags. A prefix that matches two rows has
// to stop rather than pick one, since a write would land on the wrong application.
import { describe, expect, it } from 'vitest'
import { CliError } from '../../../src/cli/connection'
import { day, parseDay, resolveId, table } from '../../../src/cli/format'

const rows = [
    { id: '3f2a9c1e-0000-4000-8000-000000000001', name: 'Stripe' },
    { id: '3f2b0000-0000-4000-8000-000000000002', name: 'Datadog' },
    { id: '7c431681-0000-4000-8000-000000000003', name: 'Zillow' },
]
const resolve = (given: string) => resolveId(rows, given, 'application', (r) => r.name)

function failure(run: () => unknown): CliError {
    try {
        run()
    } catch (err) {
        if (err instanceof CliError) return err
        throw err
    }
    throw new Error('expected a CliError')
}

describe('id prefixes', () => {
    it('takes a whole id', () => {
        expect(resolve(rows[0]!.id).name).toBe('Stripe')
    })

    it('takes a unique prefix, in any case', () => {
        expect(resolve('7C43').name).toBe('Zillow')
        expect(resolve('3f2a').name).toBe('Stripe')
    })

    it('lists every match when a prefix is ambiguous, and picks none', () => {
        const withTwin = [...rows, { id: '3f2a9999-0000-4000-8000-000000000004', name: 'Ramp' }]
        const err = failure(() => resolveId(withTwin, '3f2a', 'application', (r) => r.name))
        expect(err.exitCode).toBe(1)
        expect(err.message).toContain('3f2a matches more than one application')
        expect(err.message).toContain('Stripe')
        expect(err.message).toContain('Ramp')
        expect(err.message).not.toContain('Datadog')
    })

    it('is a usage error under 4 characters', () => {
        const err = failure(() => resolve('3f2'))
        expect(err.exitCode).toBe(2)
        expect(err.kind).toBe('usage')
    })

    it('says so when nothing matches', () => {
        const err = failure(() => resolve('abcd'))
        expect(err.exitCode).toBe(1)
        expect(err.message).toBe('No application with id abcd')
    })
})

describe('dates', () => {
    it('reads yyyy-mm-dd as local midnight', () => {
        expect(parseDay('2026-11-03')).toEqual(new Date(2026, 10, 3))
    })

    it('rejects a day that does not exist rather than rolling over', () => {
        expect(failure(() => parseDay('2026-02-30')).exitCode).toBe(2)
    })

    it('rejects other spellings', () => {
        for (const value of ['2026-2-3', '11/03/2026', 'tomorrow', '']) {
            expect(failure(() => parseDay(value)).kind).toBe('usage')
        }
    })

    it('writes a Date as its local day', () => {
        expect(day(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
        expect(day(null)).toBe('')
    })
})

describe('tables', () => {
    const long = 'x'.repeat(50)

    it('cuts a cell past 40 characters with an ellipsis', () => {
        expect(table(['A'], [[long]]).split('\n')[1]).toBe(`${'x'.repeat(39)}…`)
    })

    it('keeps a whole column whole, for a path the user types back', () => {
        expect(table(['PATH', 'B'], [[long, long]], [0]).split('\n')[1]).toBe(
            `${long}  ${'x'.repeat(39)}…`,
        )
    })
})
