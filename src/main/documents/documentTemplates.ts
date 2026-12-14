/**
 * Templates and the documents made from them (sc-269): copies, the starters,
 * shared templates' installs, and a style taken from a template.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
    DOCUMENT_FILE,
    DOCUMENT_KINDS,
    STYLE_FILE,
    TEMPLATE_FILE,
    TEMPLATE_SETTINGS_FILE,
    parseFrontMatter,
    templatesOf,
    withFrontMatterKey,
    type DocumentKind,
    type TemplateRole,
} from '../../shared/documents'
import {
    DEFAULT_LOOK,
    STARTER_LOOKS,
    starterContent,
    starterFolderName,
    starterProfile,
    type StarterLook,
} from '../../shared/documentStarters'
import { forkedFromValue } from '../../shared/templateChanges'
import { GetUser } from '../handlers/userHandler'
import { writeAtomic } from '../atomicWrite'
import { AppError } from '../handlers/shared'
import type { MessageKey } from '../../i18n'
import { copyFolderFiles, entryAt } from './documentFolder'
import { checkName, pathSegments, toRelative } from './documentPaths'
import { noteHistory, TrySnapshot } from './history'
import {
    checkKind,
    createDocument,
    createDocumentAt,
    freeName,
    readDocument,
    starterTemplate,
    type NewFolder,
} from './documentDisk'
import { fsError } from './documentErrors'
import {
    DocumentFolderPath,
    EnsureDocumentId,
    ReadDocument,
    ReadDocumentStyle,
    editFrontMatter,
    lookOf,
} from './documentFiles'
import { IndexDocuments, listRoots } from './documentListing'
import { track } from '../telemetry/telemetry'
import { DocumentRoot, GetResumeFolder, resolveRelative } from './documentRoots'
import { documentStore, own } from './documentStoreState'

/** "<path> is a resume, not a cover letter", by the kind the document is; there are only two. */
const WRONG_KIND: Record<DocumentKind, MessageKey> = {
    resume: 'errors.documents.documentStore.wrongKind.resume',
    'cover-letter': 'errors.documents.documentStore.wrongKind.coverLetter',
}

/** The default template of `kind`; errors when there is no template of that kind. */
export async function DefaultTemplatePath(kind: DocumentKind) {
    checkKind(kind)
    const template = templatesOf(await IndexDocuments(), kind)[0]
    if (!template)
        throw new AppError(
            kind === 'resume'
                ? 'errors.documents.documentStore.noTemplate.resume'
                : 'errors.documents.documentStore.noTemplate.coverLetter',
        )
    return template.path
}

/** Commits the template's folder so the template as copied is in history; null when there is no history. */
async function forkCommit(template: string) {
    return TrySnapshot((await DocumentRoot(template)).folder)
}

/**
 * A copy's text: no template keys, and `forkedFrom: <template id>@<commit>` (sc-157) when the
 * source is a template. A copy of any other document keeps the source's
 * `forkedFrom`, since its text came from the same template. The id is set per write.
 */
async function copyText(relative: string) {
    let source = await ReadDocument(relative)
    const front = parseFrontMatter(source.content)
    let fork: string | null = null
    if (front.template) {
        source = await EnsureDocumentId(source.path)
        fork = forkedFromValue(source.id!, await forkCommit(source.path))
    }
    let copy = withFrontMatterKey(source.content, 'template', null)
    if (copy !== null) copy = withFrontMatterKey(copy, 'template-name', null)
    if (copy !== null && fork) copy = withFrontMatterKey(copy, 'forkedFrom', fork)
    if (copy === null)
        throw new AppError('errors.documents.documentStore.settingsBlockLocked', {
            path: source.path,
        })
    return { source, copy }
}

/** The whole source folder (its look, images) with `text` as the copy's `document.md`. */
async function copyFrom(source: string, text: string): Promise<NewFolder> {
    const from = await DocumentFolderPath(source)
    return {
        markdown: (id) => withFrontMatterKey(text, 'id', id) ?? text,
        fill: (into) => copyFolderFiles(from, into, [DOCUMENT_FILE]),
    }
}

/** Copies the document `source` (usually a template) to `toFolder/name` with a new id and without the template keys. */
export async function NewFromTemplate(source: string, toFolder: string, name: string) {
    const { source: doc, copy } = await copyText(source)
    const file = await createDocument(
        toRelative([...pathSegments(toFolder), checkName(name)]),
        await copyFrom(source, copy),
    )
    const { folder, inside } = await DocumentRoot(file.path)
    noteHistory(folder, [inside], { text: `Created ${inside} from ${doc.path}` }) // sc-155
    const fromTemplate = !!parseFrontMatter(doc.content).template
    track('document created', { kind: file.kind, source: fromTemplate ? 'template' : 'copy' })
    return file
}

const MAX_NAME_TRIES = 1000

/**
 * Copies the document `source` (of `kind`) into `toFolder` as `name`, or
 * `name 2` and so on when that is taken, with a new id. `edit` changes the
 * copy's text; when it returns null the text stays as copied.
 */
export async function CopyDocumentInto(
    source: string,
    kind: DocumentKind,
    toFolder: string,
    name: string,
    edit?: (content: string) => string | null,
) {
    const { source: doc, copy } = await copyText(source)
    if (doc.kind !== kind) throw new AppError(WRONG_KIND[doc.kind], { path: doc.path })
    const how = await copyFrom(source, edit?.(copy) ?? copy)
    const folderSegments = pathSegments(toFolder)
    const stem = checkName(name)
    const tries = documentStore().options.maxNameTries ?? MAX_NAME_TRIES
    for (let n = 1; n <= tries; n++) {
        const at = await resolveRelative(
            toRelative([...folderSegments, n === 1 ? stem : `${stem} ${n}`]),
            {
                names: true,
            },
        )
        try {
            await createDocumentAt(at, how)
            const to = toRelative(at.segments)
            noteHistory(at.folder, [to], { text: `Created ${to} from ${doc.path}` }) // sc-155
            return await readDocument(at.full, at.absolute)
        } catch (err) {
            if ((err as NodeJS.ErrnoException).code === 'EEXIST') continue
            throw fsError(err, 'create', at.label)
        }
    }
    throw new AppError('errors.documents.documentStore.tooManyCopies', { name: stem })
}

/**
 * Makes the document a template, its kind's default (any other default becomes
 * a plain template), or, with null, an ordinary document again.
 */
export async function SetTemplate(relative: string, role: TemplateRole) {
    if (role !== null && role !== 'default' && role !== 'template')
        throw new AppError('errors.documents.documentStore.unknownTemplateRole', {
            role: String(role),
        })
    const doc = await ReadDocument(relative)
    if (role === null) {
        await editFrontMatter(doc.path, [
            ['template', null],
            ['template-name', null],
        ])
        track('template changed', { action: 'remove', kind: doc.kind })
        return
    }
    await editFrontMatter(doc.path, [['template', role === 'default' ? 'default' : 'true']])
    if (role === 'default')
        for (const other of templatesOf(await IndexDocuments(), doc.kind))
            if (other.path !== doc.path && other.template === 'default')
                await editFrontMatter(other.path, [['template', 'true']])
    track('template changed', {
        action: role === 'default' ? 'make-default' : 'make',
        kind: doc.kind,
    })
}

/** A new document at the top of the folder, under `name` or the next free one. */
async function createAtTop(name: string, how: NewFolder) {
    return createDocument(await freeName(await GetResumeFolder(), name), how)
}

async function writeStarter(kind: DocumentKind, role: TemplateRole, look: StarterLook) {
    const profile = starterProfile(await GetUser())
    const template = await starterTemplate(look, kind)
    return createAtTop(starterFolderName(look, kind), {
        markdown: (id) => starterContent(kind, id, profile, role),
        fill: (into) => writeFile(path.join(into, STYLE_FILE), template, { flag: 'wx' }),
    })
}

/** A fresh starter template at the top of the folder; the default when its kind has none. */
export async function CreateStarter(kind: DocumentKind) {
    checkKind(kind)
    const first = !templatesOf(await IndexDocuments(), kind).length
    const doc = await writeStarter(kind, first ? 'default' : 'template', DEFAULT_LOOK)
    track('document created', { kind, source: 'starter' })
    return doc
}

/**
 * A new template at the top of the folder from a shared package: `markdown`
 * gets a new id and its template flag, the default when its kind has none.
 * `files` (relative path → bytes) go beside it.
 */
export async function CreateTemplateDocument(
    name: string,
    markdown: string,
    files: ReadonlyMap<string, Uint8Array>,
) {
    const front = parseFrontMatter(markdown)
    if (front.error)
        throw new AppError('errors.documents.documentStore.brokenSettings', { error: front.error })
    const first = !templatesOf(await IndexDocuments(), front.kind).length
    const doc = await createAtTop(checkName(name), {
        markdown: (id) => {
            const withId = withFrontMatterKey(markdown, 'id', id) ?? markdown
            return withFrontMatterKey(withId, 'template', first ? 'default' : 'true') ?? withId
        },
        fill: async (into) => {
            for (const [relative, bytes] of files) {
                const target = path.join(into, ...relative.split('/'))
                await mkdir(path.dirname(target), { recursive: true })
                await writeFile(target, bytes, { flag: 'wx' })
            }
        },
    })
    // A shared package installs as a template, so it counts with those made from one.
    track('document created', { kind: doc.kind, source: 'template' })
    return doc
}

/**
 * Writes the starters into an empty primary folder, one per built-in look and
 * kind, the first look's as the defaults. Resolves to the defaults' paths, or []
 * when the primary wasn't empty or another folder already has templates
 * (sc-372), since a second set would bring a second default of each kind.
 */
export async function CreateStartersIfEmpty() {
    const [primary] = await listRoots()
    if (primary!.nodes.length) return []
    const index = await IndexDocuments()
    if (DOCUMENT_KINDS.some((kind) => templatesOf(index, kind).length)) return []
    const defaults: string[] = []
    for (const { id } of STARTER_LOOKS)
        for (const kind of DOCUMENT_KINDS) {
            const role = id === DEFAULT_LOOK ? 'default' : 'template'
            const doc = await writeStarter(kind, role, id)
            if (role === 'default') defaults.push(doc.path)
        }
    return defaults
}

/**
 * Copies the look file of `source` (a template of the same kind) over the
 * document's, removing the other kind of look file if it had one (sc-318).
 * `document.md` is untouched.
 */
export async function ReplaceDocumentStyle(relative: string, source: string) {
    const doc = await ReadDocument(relative)
    const from = await ReadDocument(source)
    if (from.path === doc.path)
        throw new AppError('errors.documents.documentStore.ownStyle', { path: doc.path })
    if (from.kind !== doc.kind) throw new AppError(WRONG_KIND[from.kind], { path: from.path })
    const { look, absolute: fromFolder } = await lookOf(from.path)
    const { folder, segments, absolute } = await resolveRelative(doc.path)
    try {
        const bytes = await readFile(look.file)
        // A full template's saved settings (sc-324) go with it; a style declares its own.
        const fromSettings = path.join(fromFolder, TEMPLATE_SETTINGS_FILE)
        const settings =
            !look.style && (await entryAt(fromSettings))?.isFile()
                ? await readFile(fromSettings)
                : null
        await own(folder, [segments], async () => {
            await writeAtomic(path.join(absolute, look.name), bytes)
            for (const name of [STYLE_FILE, TEMPLATE_FILE])
                if (name !== look.name) await rm(path.join(absolute, name), { force: true })
            const saved = path.join(absolute, TEMPLATE_SETTINGS_FILE)
            if (settings) await writeAtomic(saved, settings)
            else await rm(saved, { force: true })
        })
        const inside = toRelative(segments)
        noteHistory(folder, [inside], { text: `Replaced the style of ${inside} from ${from.path}` }) // sc-155
        track('style replaced', { kind: doc.kind })
        return await ReadDocumentStyle(doc.path)
    } catch (err) {
        throw fsError(err, 'replaceStyle', doc.path)
    }
}
