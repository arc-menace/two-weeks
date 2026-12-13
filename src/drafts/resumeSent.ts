// The resume an applied step went out with: a link the application has, or a resume folder document saving will link.
import type { ApplicationDocument } from '../models'
import type { StatusKind } from '../shared/applicationStatus'

export type ResumeSentPick = { type: 'link'; id: string } | { type: 'document'; path: string }

export const samePick = (a: ResumeSentPick | null, b: ResumeSentPick | null) =>
    a?.type === b?.type &&
    (a?.type === 'link' ? a.id : a?.path) === (b?.type === 'link' ? b.id : b?.path)

/** Only an applied step asks which resume went out. */
export const takesResumeSent = (kind: StatusKind | null) => kind === 'applied'

export const resumeLinks = (documents: readonly ApplicationDocument[]) =>
    documents.filter((d) => d.kind === 'resume')

/** The resume link most recently marked sent, which the field opens on. */
export function sentResumePick(documents: readonly ApplicationDocument[]): ResumeSentPick | null {
    const sent = resumeLinks(documents)
        .filter((d) => d.sentAt)
        .sort((a, b) => b.sentAt!.getTime() - a.sentAt!.getTime())
    return sent[0] ? { type: 'link', id: sent[0].id } : null
}
