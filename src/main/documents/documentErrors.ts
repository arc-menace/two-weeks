/**
 * The errors a user can act on from a failed file operation in a resume folder,
 * and a look that can't be used, as `AppError`s.
 */
import { AppError } from '../handlers/shared'
import type { MessageKey } from '../../i18n'
import type { TemplateError } from '../render/documentTemplate'

type FsAction =
    | 'openFolder'
    | 'open'
    | 'save'
    | 'create'
    | 'move'
    | 'delete'
    | 'find'
    | 'change'
    | 'restore'
    | 'makeDocument'
    | 'replaceStyle'

const FS_REASONS: Record<string, 'gone' | 'exists' | 'locked' | 'diskFull' | 'notFolder'> = {
    ENOENT: 'gone',
    EEXIST: 'exists',
    ENOTEMPTY: 'exists',
    EACCES: 'locked',
    EPERM: 'locked',
    EBUSY: 'locked',
    ENOSPC: 'diskFull',
    ENOTDIR: 'notFolder',
}

/** A readable message for the errors a user can act on; anything else stays generic. */
export function fsError(err: unknown, action: FsAction, name: string) {
    if (err instanceof AppError) return err
    const reason = FS_REASONS[(err as NodeJS.ErrnoException).code ?? '']
    if (!reason) return err
    // One whole sentence per action and reason, since languages join the two differently
    const key: MessageKey = `errors.documents.documentStore.fs.${action}.${reason}`
    return new AppError(key, { name })
}

/** The AppError for a look that can't be used, in the words a render shows. */
export function templateError(err: TemplateError) {
    const key: MessageKey = `errors.render.documentTemplate.${err.problem}`
    return new AppError(key, err.params)
}
