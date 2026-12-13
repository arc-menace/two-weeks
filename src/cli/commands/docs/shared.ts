// What the `docs` commands share: the two kinds of path they take.
import path from 'node:path'
import { DOCUMENT_KINDS } from '../../../shared/documents'
import { choiceValue, type Values } from '../../spec'

/** A resume-folder path, as the app names it: `/`-separated on every platform, no trailing slash. */
export const folderPath = (given: string) =>
    given.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '')

/** A path on this machine, absolute against the CLI's folder, since the app's working folder isn't the user's. */
export const localPath = (given: string) => path.resolve(given.trim())

export const kindValue = (values: Values) =>
    choiceValue(values, 'kind', DOCUMENT_KINDS) ?? undefined

export const KIND_HELP = `--kind ${DOCUMENT_KINDS.join('|')}`
