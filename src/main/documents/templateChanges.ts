/**
 * What changed in a document's template since it was copied (sc-157). The copy's
 * `forkedFrom` names the template by front matter id, so renames and moves don't
 * lose it, and the history commit it was copied at.
 */
import { structuredPatch } from 'diff'
import {
    DOCUMENT_FILE,
    STYLE_FILE,
    TEMPLATE_FILE,
    parseFrontMatter,
    templateName,
} from '../../shared/documents'
import {
    comparableText,
    forkedFromValue,
    parseForkedFrom,
    type TemplateChanges,
} from '../../shared/templateChanges'
import { AppError } from '../handlers/shared'
import { ReadDocument, ReadDocumentStyle } from './documentFiles'
import { FindDocumentPaths } from './documentListing'
import { HeadText, SnapshotVersion, VersionFiles, VersionsSince } from './documentVersions'

const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('utf8')

/** The template the document at `relative` was copied from, and where it is now. */
async function forkOf(relative: string) {
    const doc = await ReadDocument(relative)
    const fork = parseForkedFrom(parseFrontMatter(doc.content).data?.forkedFrom)
    if (!fork) return null
    const templatePath = (await FindDocumentPaths([fork.id])).get(fork.id)
    return templatePath ? { ...fork, templatePath } : null
}

type Look = { name: string; content: string }

/** The look file of the document at `path` as of `commit`; null when it had none there. */
async function lookAt(commit: string, path: string): Promise<Look | null> {
    const files = await VersionFiles(commit, path).catch(() => null)
    for (const name of [STYLE_FILE, TEMPLATE_FILE]) {
        const bytes = files?.get(name)
        if (bytes) return { name, content: text(bytes) }
    }
    return null
}

const sameLook = (a: Look | null, b: Look | null) =>
    !!a && !!b && a.name === b.name && a.content === b.content

/**
 * The template's look at the fork against now, and the copy's own (sc-415), apart
 * from the text. `points` are the fork commit then the template's versions since,
 * each at the path it had then.
 * The copy counts as edited when its look is none the template had since the fork,
 * since "Update style" gives it a later one without moving `forkedFrom`.
 */
export async function lookChanges(
    points: readonly { commit: string; path: string }[],
    templatePath: string,
    copyPath: string,
): Promise<{ style: boolean; styleEdited: boolean }> {
    const [atFork, ...later] = await Promise.all(points.map((p) => lookAt(p.commit, p.path)))
    const [now, copy] = await Promise.all([
        ReadDocumentStyle(templatePath).catch(() => null),
        ReadDocumentStyle(copyPath).catch(() => null),
    ])
    if (!atFork || !now) return { style: false, styleEdited: false }
    return {
        style: !sameLook(atFork, now) && !sameLook(copy, now),
        styleEdited: ![atFork, ...later, now].some((look) => sameLook(copy, look)),
    }
}

/**
 * The template's changes since the document was copied from it; null when it
 * wasn't, the template is gone, the fork commit isn't in the history (it
 * started over) or neither its text nor its style changed. Saved template edits
 * not committed yet count.
 */
export async function GetTemplateChanges(relative: string): Promise<TemplateChanges | null> {
    const fork = await forkOf(relative)
    if (!fork?.commit) return null
    // The fork commit is in the template's folder's history (sc-372), wherever the copy is.
    const since = await VersionsSince(fork.templatePath, fork.commit).catch(() => null)
    if (!since) return null
    const old = await VersionFiles(fork.commit, since.path)
        .then((files) => text(files.get(DOCUMENT_FILE)!))
        .catch(() => null)
    if (old === null) return null
    const template = await ReadDocument(fork.templatePath)
    const committed = since.versions.filter((v) => v.edited)
    const atHead = await HeadText(fork.templatePath)
    const textChanged = committed.length > 0 || atHead !== template.content
    const points = [
        { commit: fork.commit, path: since.path },
        ...since.versions.map((v) => ({ commit: v.oid, path: v.path })),
    ]
    const look = await lookChanges(points, fork.templatePath, relative)
    if (!textChanged && !look.style) return null
    const patch = textChanged
        ? structuredPatch('', '', comparableText(old), comparableText(template.content), '', '', {
              context: 2,
          })
        : { hunks: [] }
    return {
        templatePath: fork.templatePath,
        templateName: templateName({
            name: fork.templatePath.split('/').pop()!,
            templateName: parseFrontMatter(template.content).templateName,
        }),
        text: textChanged,
        style: look.style,
        styleEdited: look.styleEdited,
        hunks: patch.hunks.map((h) => ({
            oldStart: h.oldStart,
            oldLines: h.oldLines,
            newStart: h.newStart,
            newLines: h.newLines,
            lines: h.lines.filter((l) => !l.startsWith('\\')),
        })),
    }
}

/** The `forkedFrom` that marks the document as up to date with its template's current version. */
export async function TemplateUpToDate(relative: string) {
    const fork = await forkOf(relative)
    if (!fork) throw new AppError('errors.documents.templateChanges.templateNotFound')
    return forkedFromValue(fork.id, await SnapshotVersion(fork.templatePath))
}
