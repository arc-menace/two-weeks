// How many tabs the resume page will restore, read before the page or its editor has loaded, so
// its skeleton draws that many, or the empty state for none.
// A hint: restoring drops tabs whose file is gone. Kept apart from documentTabs.ts, which pulls in
// the page's code, so the startup bundle can read it.
import { readStored } from './persisted'
import { normalizeTabLayout } from './tabLayout'

export const DOCUMENT_TABS_KEY = 'documentTabs'

export function storedDocumentTabCount(): number {
    const stored = readStored(DOCUMENT_TABS_KEY, (value) => value)
    return normalizeTabLayout(stored, () => true).recent.length
}
