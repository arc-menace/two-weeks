import { describe, expect, it } from 'vitest'
import {
    appRelativeFile,
    crashReportOf,
    parseStack,
    scrubText,
} from '../../../src/main/telemetry/scrub'
import { errorParts } from '../../../src/shared/telemetry'

describe('scrubText', () => {
    it.each([
        ["Unexpected token 'Acme Rockets'", 'Unexpected token <quoted>'],
        ['Cannot read "Senior Engineer at Acme"', 'Cannot read <quoted>'],
        ['bad value `Called the recruiter`.', 'bad value <quoted>.'],
        ['company “Acme” is gone', 'company <quoted> is gone'],
        ['fetch https://boards.greenhouse.io/acme/jobs/1?gh_src=x failed', 'fetch <url> failed'],
        ['see www.acme.com/careers now', 'see <url> now'],
        ['mail jane.doe+jobs@example.co.uk bounced', 'mail <email> bounced'],
        ['ENOENT /Users/jane/Documents/two-weeks/Acme.md', 'ENOENT <path>'],
        ['ENOENT /home/jane/resumes/acme.md', 'ENOENT <path>'],
        ['EPERM C:\\Users\\Jane\\Documents\\Acme.md', 'EPERM <path>'],
        ['EPERM c:/users/jane/acme', 'EPERM <path>'],
        ['EPERM D:\\Job hunt\\Acme Rockets\\offer.pdf', 'EPERM <path>'],
        ['open /Volumes/Backup/Acme Rockets/offer.pdf', 'open <path>'],
        ['open \\\\nas\\jobs\\Acme.md', 'open <path>'],
        ['expected 3/4 items', 'expected 3/4 items'],
        ['a / b', 'a / b'],
        ['tracker 3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b not found', 'tracker <id> not found'],
    ])('scrubs %j', (input, expected) => {
        expect(scrubText(input)).toBe(expected)
    })

    it("leaves an apostrophe that isn't a quote", () => {
        expect(scrubText("can't read property of undefined")).toBe(
            "can't read property of undefined",
        )
    })

    it('caps the length', () => {
        expect(scrubText('x'.repeat(1000))).toHaveLength(301)
    })
})

describe('appRelativeFile', () => {
    it.each([
        [
            '/Applications/two weeks.app/Contents/Resources/app.asar/.vite/build/main.js',
            'app.asar/.vite/build/main.js',
        ],
        [
            'C:\\Users\\jane\\AppData\\Local\\two_weeks\\app-1.0.0\\resources\\app.asar\\.vite\\build\\main.js',
            'app.asar/.vite/build/main.js',
        ],
        ['/Users/jane/git/two-weeks/.vite/build/main.js', '.vite/build/main.js'],
        ['http://localhost:5173/src/pages/HomePage.vue', '/src/pages/HomePage.vue'],
        ['node:internal/process/task_queues', 'node:internal/process/task_queues'],
        ['/Users/jane/Documents/Acme notes.js', null],
        ['https://acme.com/script.js', null],
    ])('%s is %s', (file, expected) => {
        expect(appRelativeFile(file)).toBe(expected)
    })
})

describe('parseStack', () => {
    it('reads named, anonymous and async frames, keeping only app files', () => {
        const stack = [
            'TypeError: x is not a function',
            '    at Object.saveListing (/Applications/two weeks.app/Contents/Resources/app.asar/.vite/build/main.js:10:5)',
            '    at async Promise.all (index 0)',
            '    at /Users/jane/Documents/Acme/plugin.js:3:1',
            '    at new Foo (node:internal/modules/cjs/loader:1:2)',
        ].join('\n')
        expect(parseStack(stack)).toEqual([
            {
                function: 'Object.saveListing',
                file: 'app.asar/.vite/build/main.js',
                line: 10,
                column: 5,
            },
            { function: 'Promise.all', file: null, line: null, column: null },
            { function: null, file: null, line: 3, column: 1 },
            {
                function: 'new Foo',
                file: 'node:internal/modules/cjs/loader',
                line: 1,
                column: 2,
            },
        ])
    })

    it('drops a frame name that is free text', () => {
        const [frame] = parseStack('    at Call the recruiter back (app.asar/main.js:1:1)')
        expect(frame?.function).toBeNull()
    })
})

describe('crashReportOf', () => {
    // The listing, company and note text the user typed, and where they keep their resumes.
    const PRIVATE = [
        'Acme Rockets',
        'Senior Rocket Engineer',
        'Called Jane about the offer',
        'jane@acme.com',
        'jane',
        'Documents/two weeks',
    ]

    it('keeps job-search text, emails and home paths out of the report', () => {
        const error = new Error(
            `Cannot save "Senior Rocket Engineer" at 'Acme Rockets': note "Called Jane about the offer" ` +
                `for jane@acme.com in /Users/jane/Documents/two weeks/Acme Rockets.md`,
        )
        error.stack = `${error.name}: ${error.message}\n    at at Acme Rockets (/Users/jane/Documents/two weeks/x.js:1:1)\n    at save (/Applications/two weeks.app/Contents/Resources/app.asar/.vite/build/main.js:2:3)`
        const report = JSON.stringify(crashReportOf(errorParts(error), 'main'))
        for (const text of PRIVATE) expect(report).not.toContain(text)
        expect(report).toContain('app.asar/.vite/build/main.js')
    })

    it('ignores a message line in the stack that looks like a frame', () => {
        const error = new Error('first line\n    at Acme Rockets (/Users/jane/x.js:1:1)')
        const report = crashReportOf(errorParts(error), 'main')
        expect(JSON.stringify(report.frames)).not.toContain('Acme')
    })

    it('ignores such a line when the class set its name after the stack was made', () => {
        const error = new Error('first line\n    at Acme (app.asar/x.js:1:1)')
        error.name = 'LateNameError'
        const report = crashReportOf(errorParts(error), 'main')
        expect(JSON.stringify(report.frames)).not.toContain('Acme')
    })

    it('reports a thrown non-error by its text, scrubbed', () => {
        expect(crashReportOf(errorParts("lost 'Acme'"), 'renderer')).toEqual({
            type: 'NonError',
            message: 'lost <quoted>',
            frames: [],
            origin: 'renderer',
        })
    })

    it('replaces a type name that is not an identifier', () => {
        const report = crashReportOf(
            { name: 'Acme Rockets error', message: '', stack: null },
            'main',
        )
        expect(report.type).toBe('Error')
    })
})
