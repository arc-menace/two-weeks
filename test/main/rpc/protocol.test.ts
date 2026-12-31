// The CLI socket's wire format. Dates have to come back as Dates, since the
// shared rules the CLI runs compare them, and nothing else may turn into one.
import { describe, expect, it } from 'vitest'
import {
    CLI_START_FLAG,
    OLD_CLI_START_FLAG,
    decode,
    encode,
    lineSplitter,
    MAX_LINE_BYTES,
    startedByCli,
    withoutCliStart,
} from '../../../src/rpc/protocol'

const roundTrip = (value: unknown) => decode(encode(value).trimEnd())

describe('dates', () => {
    it('come back as Dates wherever they sit', () => {
        const at = new Date('2026-10-22T14:02:00.000Z')
        const back = roundTrip({ at, list: [at], nested: { at } }) as {
            at: Date
            list: Date[]
            nested: { at: Date }
        }
        expect(back.at).toBeInstanceOf(Date)
        expect(back.at.getTime()).toBe(at.getTime())
        expect(back.list[0]).toEqual(at)
        expect(back.nested.at).toEqual(at)
    })

    it('come back as a Date at the top level', () => {
        const at = new Date(2026, 9, 22)
        expect(roundTrip(at)).toEqual(at)
    })

    it('leave text that looks like a date as text', () => {
        expect(roundTrip({ month: '2026-10', at: '2026-10-22T14:02:00.000Z' })).toEqual({
            month: '2026-10',
            at: '2026-10-22T14:02:00.000Z',
        })
    })

    it('leave an object tagged with something other than a date as it is', () => {
        expect(roundTrip({ value: { $date: 'soon' } })).toEqual({ value: { $date: 'soon' } })
    })

    it('leave a tagged object with other keys as it is', () => {
        const tagged = { $date: '2026-10-22T00:00:00.000Z', note: 'x' }
        expect(roundTrip(tagged)).toEqual(tagged)
    })
})

describe('lines', () => {
    it('ends each message with one newline and has none inside', () => {
        const line = encode({ text: 'a\nb' })
        expect(line.endsWith('\n')).toBe(true)
        expect(line.slice(0, -1)).not.toContain('\n')
    })

    it('joins a message split across chunks', () => {
        const lines: string[] = []
        const split = lineSplitter((line) => lines.push(line))
        split('{"a":')
        split('1}\n')
        expect(lines).toEqual(['{"a":1}'])
    })

    it('splits several messages in one chunk and skips blank lines', () => {
        const lines: string[] = []
        const split = lineSplitter((line) => lines.push(line))
        split('{"a":1}\n\n{"b":2}\n{"c"')
        expect(lines).toEqual(['{"a":1}', '{"b":2}'])
    })

    it('keeps a character split across chunks whole', () => {
        const lines: string[] = []
        const split = lineSplitter((line) => lines.push(line))
        const bytes = Buffer.from('{"a":"★"}\n')
        const cut = bytes.indexOf(Buffer.from('★')) + 1
        split(bytes.subarray(0, cut))
        split(bytes.subarray(cut))
        expect(lines).toEqual(['{"a":"★"}'])
    })

    it('refuses a line past the cap instead of buffering it', () => {
        const split = lineSplitter(() => {})
        expect(() => split('x'.repeat(MAX_LINE_BYTES + 1))).toThrow('too large')
    })

    it('counts the cap in bytes, across chunks', () => {
        const split = lineSplitter(() => {})
        const star = '★'.repeat(Math.ceil(MAX_LINE_BYTES / 6) + 1)
        split(star)
        expect(() => split(star)).toThrow('too large')
    })

    it('measures only what follows the last newline', () => {
        const lines: string[] = []
        const split = lineSplitter((line) => lines.push(line))
        split('x'.repeat(MAX_LINE_BYTES - 1) + '\n' + 'y'.repeat(10))
        split('z\n')
        expect(lines.map((l) => l.length)).toEqual([MAX_LINE_BYTES - 1, 11])
    })
})

describe('the flag the CLI starts the app with', () => {
    it("is not Chromium's own, under which the window is hidden or drawn at 1x", () => {
        expect(CLI_START_FLAG).not.toBe('--headless')
    })

    it("marks a CLI start, and so does the old CLI's flag, but not a plain launch", () => {
        expect(startedByCli(['app', CLI_START_FLAG])).toBe(true)
        expect(startedByCli(['app', OLD_CLI_START_FLAG])).toBe(true)
        expect(startedByCli(['app', '--no-hmr'])).toBe(false)
    })

    it('is left out of a relaunch, old or new, with the other arguments kept', () => {
        expect(withoutCliStart([CLI_START_FLAG, OLD_CLI_START_FLAG, '--no-hmr'])).toEqual([
            '--no-hmr',
        ])
    })
})
