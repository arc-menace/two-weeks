// `apps docs`: resumes and cover letters linked to an application.
import type { ApplicationDocument, ApplicationDocumentTarget } from '../../../models'
import { sentLabel } from '../../../shared/documentExport'
import { DOCUMENT_KINDS } from '../../../shared/documents'
import type { Connection } from '../../connection'
import { resolveId, shortId } from '../../format'
import { describeTracker, resolveTracker } from '../../lookup'
import { folderPath, kindValue, localPath } from '../docs/shared'
import { textValue, undoLine, type Command, type Output, type Values } from '../../spec'

/** Where each document link points; empty when the resume folder can't be read. */
export async function documentTargets(app: Connection, trackerId: string) {
    try {
        return new Map(
            (await app.call('applicationDocument:resolve', trackerId)).map((t) => [t.id, t]),
        )
    } catch {
        return new Map<string, ApplicationDocumentTarget>()
    }
}

export function documentName(
    link: ApplicationDocument,
    target: ApplicationDocumentTarget | undefined,
) {
    if (target?.name) return target.name
    if (link.fileName) return link.fileName
    return 'Missing document'
}

export async function linkDocument(
    app: Connection,
    id: string,
    pathGiven: string,
    values: Values,
): Promise<Output> {
    const path = folderPath(pathGiven)
    const tracker = await resolveTracker(app, id)
    // The document says what it is; the pane's per-kind menus are what --kind stands in for.
    const kind =
        kindValue(values) ??
        (await app.call('documents:index')).find((e) => e.path === path)?.kind ??
        'resume'
    const linkId = await app.call('applicationDocument:link', {
        applicationTrackerId: tracker.id,
        kind,
        path,
    })
    return {
        data: { id: linkId, applicationTrackerId: tracker.id, kind, path },
        text: `Linked ${shortId(linkId)}  ${kind} ${path} to ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

export async function newDocument(
    app: Connection,
    id: string,
    name: string,
    values: Values,
): Promise<Output> {
    const kind = kindValue(values) ?? 'resume'
    const from = textValue(values, 'from')
    const tracker = await resolveTracker(app, id)
    const file = await app.call('applicationDocument:create', {
        applicationTrackerId: tracker.id,
        kind,
        name: name.trim(),
        sourcePath: from ? folderPath(from) : null,
    })
    return {
        data: file,
        text: `Created ${kind} ${file.path} for ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

/** Attaches a copy of any file, as the pane's "Attach a file…" does (sc-335). */
export async function attachFile(
    app: Connection,
    id: string,
    fileGiven: string,
    values: Values,
): Promise<Output> {
    const file = localPath(fileGiven)
    const tracker = await resolveTracker(app, id)
    const kind = kindValue(values) ?? 'resume'
    const linkId = await app.call('applicationDocument:linkPath', tracker.id, kind, file)
    return {
        data: { id: linkId, applicationTrackerId: tracker.id, kind, file },
        text: `Attached ${shortId(linkId)}  ${kind} ${file} to ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

async function resolveDocument(app: Connection, id: string, given: string) {
    const tracker = await resolveTracker(app, id)
    const targets = await documentTargets(app, tracker.id)
    const link = resolveId(tracker.documents, given, 'linked document', (d) =>
        documentName(d, targets.get(d.id)),
    )
    return { tracker, link, name: documentName(link, targets.get(link.id)) }
}

export async function unlinkDocument(app: Connection, id: string, given: string): Promise<Output> {
    const { tracker, link, name } = await resolveDocument(app, id, given)
    const deleted = await app.call('applicationDocument:delete', link.id)
    const undo = undoLine('document', link.id)
    return {
        data: { id: link.id, deleted, restore: undo.restore },
        text: `Unlinked ${shortId(link.id)}  ${name} from ${shortId(tracker.id)}  ${describeTracker(tracker)}. The file stays where it is.\n${undo.text}`,
    }
}

export async function setDocumentSent(
    app: Connection,
    id: string,
    given: string,
    sent: boolean,
): Promise<Output> {
    const { link, name } = await resolveDocument(app, id, given)
    const updated = await app.call('applicationDocument:setSent', link.id, sent)
    return {
        data: updated,
        text: updated.sentAt
            ? `${sentLabel(updated.sentAt)}: ${shortId(link.id)}  ${name}`
            : `Not sent: ${shortId(link.id)}  ${name}`,
    }
}

export const commands: Command[] = [
    {
        usage: 'apps docs link <id> <path>',
        summary: 'Link a resume-folder document (its path in the folder)',
        help: `--kind ${DOCUMENT_KINDS.join('|')} (default: the document's own)`,
        options: { kind: { type: 'string' } },
        run: (app, [id, path], v) => linkDocument(app, id!, path!, v),
    },
    {
        usage: 'apps docs new <id> <name>',
        summary: "Make a document in the application's folder from a template, and link it",
        help: `--kind ${DOCUMENT_KINDS.join('|')} (default resume)  --from <path> (default: the default template)`,
        options: { kind: { type: 'string' }, from: { type: 'string' } },
        run: (app, [id, name], v) => newDocument(app, id!, name!, v),
    },
    {
        usage: 'apps docs attach <id> <file>',
        summary: 'Attach a copy of any file on this machine',
        help: `--kind ${DOCUMENT_KINDS.join('|')} (default resume)`,
        options: { kind: { type: 'string' } },
        run: (app, [id, file], v) => attachFile(app, id!, file!, v),
    },
    {
        usage: 'apps docs unlink <id> <docId>',
        summary: 'Unlink a document (the file stays)',
        run: (app, [id, doc]) => unlinkDocument(app, id!, doc!),
    },
    {
        usage: 'apps docs sent <id> <docId>',
        summary: 'Mark a linked document sent now; --off clears it',
        options: { off: { type: 'boolean' } },
        run: (app, [id, doc], v) => setDocumentSent(app, id!, doc!, !v.off),
    },
]
