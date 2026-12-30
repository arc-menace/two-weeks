// `docs` documents: listing, reading and writing them, and moving them about the folder.
import {
    withSettingsOf,
    type DocumentEntry,
    type DocumentFile,
    type TemplateRole,
} from '../../../shared/documents'
import { CliError, type Connection } from '../../connection'
import { day, table } from '../../format'
import { readText, usageError, type Command, type Output, type Values } from '../../spec'
import { folderPath, kindValue, KIND_HELP } from './shared'

const roleText = (role: TemplateRole) =>
    role === 'default' ? 'default template' : role === 'template' ? 'template' : ''

export async function listDocuments(app: Connection, values: Values): Promise<Output> {
    const kind = kindValue(values)
    const entries = (await app.call('documents:index')).filter(
        (e) => (!kind || e.kind === kind) && (!values.templates || e.template),
    )
    const rows = entries.map((e: DocumentEntry) => [
        e.path,
        e.type === 'document' ? (e.kind ?? '') : e.type,
        roleText(e.template),
        day(e.modified),
    ])
    return {
        data: entries,
        text: entries.length
            ? table(['PATH', 'KIND', 'TEMPLATE', 'MODIFIED'], rows, [0])
            : 'No documents.',
    }
}

export async function showDocument(app: Connection, path: string): Promise<Output> {
    const file = await app.call('documents:read', folderPath(path))
    return { data: file, text: file.content }
}

const written = (verb: string, file: DocumentFile): Output => ({
    data: file,
    text: `${verb} ${file.kind} ${file.path}`,
})

/** Splits a new document's path into the folder it goes in and its name. */
function placeOf(path: string) {
    const parts = folderPath(path).split('/')
    const name = parts.pop()!
    if (!name) usageError('Give the new document a name')
    return { toFolder: parts.join('/'), name }
}

export async function newDocument(app: Connection, path: string, values: Values) {
    const from = values.from
    if (from !== undefined) {
        if (typeof from !== 'string' || !from.trim()) usageError('--from takes a template path')
        if (values.kind !== undefined)
            usageError("Give --kind or --from, not both: a copy is its template's kind")
        const { toFolder, name } = placeOf(path)
        const file = await app.call('documents:newFromTemplate', folderPath(from), toFolder, name)
        return written('Created', file)
    }
    placeOf(path)
    return written(
        'Created',
        await app.call('documents:create', folderPath(path), kindValue(values) ?? 'resume'),
    )
}

export async function newStarter(app: Connection, values: Values) {
    return written(
        'Created',
        await app.call('documents:createStarter', kindValue(values) ?? 'resume'),
    )
}

export async function writeDocument(app: Connection, path: string, source: string) {
    const content = await readText(source)
    // Read first: the channel recreates a missing document, for the window's open tabs, so a typo would make one.
    const current = await app.call('documents:read', folderPath(path))
    const next = withSettingsOf(current.content, content)
    return written('Saved', await app.call('documents:write', current.path, next))
}

export async function saveDocumentAs(app: Connection, path: string, source: string) {
    const content = await readText(source)
    return written('Created', await app.call('documents:saveAs', folderPath(path), content))
}

export async function renameDocument(app: Connection, path: string, name: string) {
    const to = await app.call('documents:rename', folderPath(path), name.trim())
    return { data: { path: to }, text: `Renamed to ${to}` }
}

export async function moveDocument(app: Connection, path: string, folder: string) {
    // '.' and '/' are the primary folder itself, which the channel names ''.
    const to = await app.call(
        'documents:move',
        folderPath(path),
        folderPath(folder) === '.' ? '' : folderPath(folder),
    )
    return { data: { path: to }, text: `Moved to ${to}` }
}

/** The command that brings a deleted document back from its folder's history. */
const restoreArgv = (path: string) => ['docs', 'restore', path]

export async function deleteDocument(app: Connection, given: string): Promise<Output> {
    const path = folderPath(given)
    await app.call('applicationDocument:deleteDocument', path)
    const restore = restoreArgv(path)
    return {
        data: { path, restore },
        text: `Moved ${path} to the trash and unlinked it from its applications.\nRestore its last saved version with: two-weeks ${restore.map(quote).join(' ')}`,
    }
}

const quote = (arg: string) => (/^[\w./:-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`)

export async function listDeleted(app: Connection): Promise<Output> {
    const gone = await app.call('documents:deleted')
    const rows = gone.map((d) => [d.path, day(d.deleted)])
    return {
        data: gone,
        text: gone.length ? table(['PATH', 'DELETED'], rows, [0]) : 'No deleted documents.',
    }
}

export async function restoreDocument(app: Connection, given: string): Promise<Output> {
    const path = folderPath(given)
    // Newest first, so a path deleted more than once comes back as it was last.
    const gone = (await app.call('documents:deleted')).find((d) => d.path === path)
    if (!gone) throw new CliError(`No deleted document at ${path}. \`docs deleted\` lists them.`)
    return written('Restored', await app.call('documents:restoreDeleted', path, gone.oid))
}

export const commands: Command[] = [
    {
        usage: 'docs list',
        summary: 'Documents, loose markdown and PDFs in every resume folder',
        help: `${KIND_HELP}  --templates (templates only)`,
        options: { kind: { type: 'string' }, templates: { type: 'boolean' } },
        run: (app, _args, v) => listDocuments(app, v),
    },
    {
        usage: 'docs show <path>',
        summary: "Print a document's markdown",
        run: (app, [path]) => showDocument(app, path!),
    },
    {
        usage: 'docs new <path>',
        summary: 'Make a document with the default look, or a copy of a template',
        help: `${KIND_HELP} (default resume)  --from <template path>`,
        options: { kind: { type: 'string' }, from: { type: 'string' } },
        run: (app, [path], v) => newDocument(app, path!, v),
    },
    {
        usage: 'docs starter',
        summary: 'Write a starter template at the top of the primary folder',
        help: `${KIND_HELP} (default resume)`,
        options: { kind: { type: 'string' } },
        run: (app, _args, v) => newStarter(app, v),
    },
    {
        usage: 'docs write <path> <file>',
        summary: "Replace a document's markdown from a file, or - for stdin",
        run: (app, [path, file]) => writeDocument(app, path!, file!),
    },
    {
        usage: 'docs save-as <path> <file>',
        summary: 'Make a document from markdown in a file or stdin, keeping its id',
        run: (app, [path, file]) => saveDocumentAs(app, path!, file!),
    },
    {
        usage: 'docs rename <path> <name>',
        summary: 'Rename a document or folder in place',
        run: (app, [path, name]) => renameDocument(app, path!, name!),
    },
    {
        usage: 'docs move <path> <folder>',
        summary: 'Move a document into a folder in its resume folder (. for the top)',
        run: (app, [path, folder]) => moveDocument(app, path!, folder!),
    },
    {
        usage: 'docs delete <path>',
        summary: 'Move a document to the trash and unlink it from applications',
        run: (app, [path]) => deleteDocument(app, path!),
    },
    {
        usage: 'docs deleted',
        summary: "Documents deleted in recent history that haven't come back",
        run: (app) => listDeleted(app),
    },
    {
        usage: 'docs restore <path>',
        summary: 'Bring a deleted document back from history',
        run: (app, [path]) => restoreDocument(app, path!),
    },
]
