// Naming an exported PDF and showing when a document was sent (sc-259).
import { formatDate, t } from '../i18n'
import type { DocumentKind } from './documents'

/** Characters no file system takes, and control characters. */
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\\/:*?"<>|\u0000-\u001f]/g
const MAX_PART = 80

function namePart(value: unknown) {
    if (typeof value !== 'string') return ''
    return value
        .replace(UNSAFE, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^\.+/, '')
        .slice(0, MAX_PART)
        .trim()
}

/** "Jane Doe - Acme - Resume.pdf", leaving out what is unknown. English, as the file is a document. */
export function exportFileName(parts: { name?: unknown; company?: unknown; kind: DocumentKind }) {
    const kind = parts.kind === 'cover-letter' ? 'Cover Letter' : 'Resume'
    return `${[namePart(parts.name), namePart(parts.company), kind].filter(Boolean).join(' - ')}.pdf`
}

/** "Sent Nov 2, 2026". */
export function sentLabel(date: Date) {
    return t('shared.documentExport.sent', { date: formatDate(date) })
}
