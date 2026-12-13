// `docs render` and `docs check`: the saved file's PDF, and the resume checks on it.
import type { ValidationResult } from '../../../shared/resumeValidation'
import type { Connection } from '../../connection'
import { resolveTracker } from '../../lookup'
import { textValue, YES, type Command, type Output, type Values } from '../../spec'
import { folderPath, localPath } from './shared'

/** `--app`'s tracker id, which names the PDF for its company and feeds Listing skills. */
async function trackerValue(app: Connection, values: Values) {
    const given = textValue(values, 'app')
    return given ? (await resolveTracker(app, given)).id : null
}

export async function renderDocument(app: Connection, path: string, values: Values) {
    const out = localPath(textValue(values, 'out') ?? '.')
    const file = await app.call(
        'documents:writePdf',
        folderPath(path),
        await trackerValue(app, values),
        out,
        values.yes === true,
    )
    return { data: { file }, text: `Wrote ${file}` }
}

const STATUS = { pass: 'ok', warn: 'WARN', skipped: 'skip' } as const

export async function checkDocument(app: Connection, path: string, values: Values) {
    const results = await app.call(
        'documents:check',
        folderPath(path),
        await trackerValue(app, values),
    )
    const lines = results.flatMap((r: ValidationResult) => [
        `${STATUS[r.status].padEnd(4)}  ${r.label}: ${r.message}`,
        ...r.details.map((d) => `        ${d}`),
    ])
    const warnings = results.filter((r) => r.status === 'warn').length
    const summary = warnings ? `${warnings} to look at.` : 'All checks passed.'
    return { data: results, text: [...lines, '', summary].join('\n') } satisfies Output
}

export const commands: Command[] = [
    {
        usage: 'docs render <path>',
        summary: "Write the saved document's PDF",
        help: '--out <file.pdf|folder> (default: this folder, under the export name)  --app <id> (names it for that company)  --yes (replace a file)',
        options: { out: { type: 'string' }, app: { type: 'string' }, ...YES },
        run: (app, [path], v) => renderDocument(app, path!, v),
    },
    {
        usage: 'docs check <path>',
        summary: "Run the resume checks on the saved document's PDF",
        help: "--app <id> (checks the listing's skills)",
        options: { app: { type: 'string' } },
        run: (app, [path], v) => checkDocument(app, path!, v),
    },
]
