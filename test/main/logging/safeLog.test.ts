// What may reach the log (sc-139): the app's own text and an error's type, code and frames, never user data.
import { readFileSync, renameSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { DrizzleQueryError } from 'drizzle-orm/errors'
import { describe, expect, it } from 'vitest'
import { AppError } from '../../../src/main/handlers/shared'
import {
    WITHHELD,
    describeError,
    safeMainMessage,
    safeRendererMessage,
} from '../../../src/main/logging/safeLog'

const PRIVATE = [
    'Jane Doe',
    'jane@acme.com',
    '555 010 7788',
    'Acme Robotics',
    'Led the rewrite of billing',
    'C:\\Users\\jane\\resume.md',
]
// Unquoted, which a pattern-based scrubber can't recognize.
const LEAKY = PRIVATE.join(' ')

const expectNothingPrivate = (text: string) => {
    for (const item of [...PRIVATE, 'Acme', 'jane', 'Jane']) expect(text).not.toContain(item)
}

const APP_FRAME = '    at save (/opt/two weeks/resources/app.asar/.vite/build/main.js:2:3)'

function errorWith(message: string, extra: object = {}, cause?: unknown) {
    const error = Object.assign(new Error(message, { cause }), extra)
    error.stack = `Error: ${message}\n${APP_FRAME}\n    at x (C:\\Users\\jane\\plugin.js:1:1)`
    return error
}

describe('an error in the log', () => {
    it('names its type, code and app frames, and withholds its message', () => {
        const text = describeError(errorWith(LEAKY, { code: 'ERR_OTHER' }))
        expect(text).toBe(
            'Error ERR_OTHER: (message withheld)\n    at save (app.asar/.vite/build/main.js:2:3)',
        )
    })

    // The shape of a failed query: Drizzle's message lists the row, libsql's cause says why.
    it('shows the original cause of a failed query without the row', () => {
        const cause = errorWith(
            'SQLITE_CONSTRAINT: SQLite error: UNIQUE constraint failed: company.id',
            { code: 'SQLITE_CONSTRAINT' },
        )
        const text = describeError(errorWith(`Failed query: insert\nparams: ${LEAKY}`, {}, cause))
        expectNothingPrivate(text)
        expect(text).toContain('caused by Error SQLITE_CONSTRAINT')
        expect(text).toContain('UNIQUE constraint failed: company.id')
    })

    it.each([
        `Cannot use 'in' operator to search for 'x' in ${LEAKY}`,
        `Unexpected token 'J', "${LEAKY}" is not valid JSON ${LEAKY}`,
        `UNIQUE constraint failed: company.id ${LEAKY}`,
        `CHECK constraint failed: ${LEAKY}`,
        `company ${LEAKY} not found after update`,
        `Jane is not a constructor`,
        `getaddrinfo ENOTFOUND jobs.Acme.com`,
        `Cannot read properties of undefined (reading 'Acme')`,
        `Cannot create property 'x' on string '${LEAKY}'`,
        `spawn C:\\Users\\jane\\claude.exe ENOENT`,
        `first line\n    at Acme (app.asar/x.js:1:1)`,
        `fetch failed ${LEAKY}`,
    ])('keeps user data out of %j', (message) => {
        expectNothingPrivate(describeError(errorWith(message)))
    })

    it("leaves out fields that hold more than a code, such as a failed spawn's path", () => {
        const text = describeError(
            errorWith('x', {
                code: LEAKY,
                syscall: 'spawn C:\\Users\\jane\\claude.exe',
                key: LEAKY,
            }),
        )
        expectNothingPrivate(text)
    })

    it("names an AppError by its key, since its message can carry the user's text", () => {
        const text = describeError(new AppError('errors.app.bugReport.saveFailed', { file: LEAKY }))
        expect(text).toContain('errors.app.bugReport.saveFailed')
        expectNothingPrivate(text)
    })

    /** What the log keeps of the error `run` really throws. */
    function thrown(run: () => unknown): string {
        try {
            run()
        } catch (err) {
            return describeError(err as Error).split('\n')[0]!
        }
        throw new Error('nothing was thrown')
    }

    // Thrown by the runtime itself, so an upgrade that rewords one shows here.
    it('keeps the fixed wording of a known error and redacts the value in it', () => {
        const row = JSON.parse('{}') as Record<string, Record<string, unknown>>
        expect(thrown(() => row.x!['Acme Robotics'])).toBe(
            'TypeError: Cannot read properties of undefined (reading <redacted>)',
        )
        expect(thrown(() => JSON.parse('Acme Robotics'))).toBe(
            'SyntaxError: Unexpected token <redacted> is not valid JSON',
        )
        expect(thrown(() => JSON.parse('{"a":"Jane Doe" 1}'))).toMatch(
            /^SyntaxError: Expected ',' or '}' after property value in JSON at position \d+/,
        )
        expect(thrown(() => readFileSync('/no such folder/Acme.md'))).toBe(
            'Error: ENOENT: no such file or directory, open <path>',
        )
        expect(thrown(() => renameSync('/no such folder/Acme', '/no such folder/Jane'))).toBe(
            'Error: ENOENT: no such file or directory, rename <path> -> <path>',
        )
        const { error } = spawnSync('/no such folder/jane/claude')
        expect(describeError(error!).split('\n')[0]).toBe(
            'Error: ENOENT: no such file or directory, spawnSync <path>',
        )
    })

    it('shows which query failed without its values', () => {
        const error = new DrizzleQueryError(
            `insert into "company" ("id", "name") values (?, 'O''Acme')`,
            [LEAKY],
        )
        expect(describeError(error).split('\n')[0]).toBe(
            'DrizzleQueryError: Failed query: insert into "company" ("id", "name") values (?, <redacted>) params: <redacted>',
        )
    })

    it.each([
        ['company insert returned no row', 'company insert returned no row'],
        ['insert of 3f2a-jane returned no row', 'insert of <redacted> returned no row'],
        [
            "SQLITE_CONSTRAINT: SQLite error: UNIQUE constraint failed: index 'skill_name_unq'",
            "UNIQUE constraint failed: index 'skill_name_unq'",
        ],
        ['CHECK constraint failed: company_kind', 'CHECK constraint failed: company_kind'],
        ['getaddrinfo ENOTFOUND jobs.acme.com', 'getaddrinfo ENOTFOUND <redacted>'],
        ['contact 3f2a-jane not found after update', 'contact <redacted> not found after update'],
        [
            'image store not initialized — call initImageStore(dir) first',
            'image store not initialized — call initImageStore(dir) first',
        ],
    ])('keeps what is fixed in %j', (message, kept) => {
        expect(describeError(errorWith(message)).split('\n')[0]).toBe(`Error: ${kept}`)
    })

    it('ends on a cause that loops back', () => {
        const error = errorWith('x')
        error.cause = error
        expect(describeError(error).split('caused by').length).toBeLessThan(10)
    })
})

describe('a main console call', () => {
    it("keeps the app's tagged text, numbers and flags", () => {
        expect(safeMainMessage(['[db] rows:', 3, true, null])).toBe('[db] rows: 3 true null')
    })

    it('withholds every other value', () => {
        const text = safeMainMessage([
            '[x] failed:',
            LEAKY,
            { name: LEAKY },
            [LEAKY],
            errorWith(LEAKY),
        ])
        expectNothingPrivate(text)
        expect(text).toContain(`[x] failed: ${WITHHELD} ${WITHHELD} ${WITHHELD} Error`)
    })

    it("withholds text with no tag, which isn't the app's", () => {
        expect(safeMainMessage([LEAKY])).toBe(WITHHELD)
    })
})

describe('a renderer console message', () => {
    it("keeps the app's tagged text and the error's type", () => {
        expect(
            safeRendererMessage(
                `[logo] lookup failed: Error: ${LEAKY}`,
                'http://localhost:5173/src/store/companies.ts',
                12,
            ),
        ).toBe('[logo] lookup failed Error: (message withheld) (/src/store/companies.ts:12)')
    })

    it.each([
        LEAKY,
        `[image] failed to load: ${LEAKY}`,
        `Uncaught (in promise) TypeError: ${LEAKY}`,
        `[Vue warn]: Invalid prop "name", got ${LEAKY}`,
        `Error: ${LEAKY}\n    at Acme (C:\\Users\\jane\\x.js:1:1)`,
        `Error: x\n    at node:Jane Doe 555 010 7788:1:1`,
        `Error: x\n    at a (http://localhost:5173/@fs/C:/Users/jane/x.js:1:1)`,
        `Error: x\n    at a (http://localhost:1/Acme Robotics:1:1)`,
    ])('keeps user data out of %j', (message) => {
        expectNothingPrivate(safeRendererMessage(message, 'file:///C:/Users/jane/x.js', 1))
    })

    it('keeps the type and app frames of an uncaught error', () => {
        const text = safeRendererMessage(`Uncaught TypeError: x is not a function\n${APP_FRAME}`)
        expect(text).toBe(
            'Uncaught TypeError: x is not a function\n    at save (app.asar/.vite/build/main.js:2:3)',
        )
    })
})
