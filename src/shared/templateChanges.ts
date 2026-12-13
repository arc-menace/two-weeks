// A copy of a template records where it came from as `forkedFrom: <template
// id>@<history commit>` (sc-157), so the template's later changes can be shown
// and pulled into the copy.
import { frontMatterLines, parseFrontMatter, withFrontMatterKey } from './documents'

/** One change to the template, as a unified diff hunk: lines start with ' ', '-' or '+'. */
export type TemplateHunk = {
    oldStart: number
    oldLines: number
    newStart: number
    newLines: number
    lines: string[]
}

export type TemplateChanges = {
    templatePath: string
    /** `template-name`, else the folder name. */
    templateName: string
    /** The template's `document.md` changed since the fork, saved edits not in the history yet
     *  included. A yes or no: commits batch every two minutes, so a count meant nothing (sc-415). */
    text: boolean
    /** Its look file changed since the fork, and the copy's isn't the new one (sc-415). */
    style: boolean
    /** The copy's own look isn't the one it was copied with, so updating it loses edits. */
    styleEdited: boolean
    hunks: TemplateHunk[]
}

/** What the bar's "Update style" asks for (sc-415). */
export type StyleUpdate = { templatePath: string; templateName: string; edited: boolean }

/** `forkedFrom`'s template id and commit; the commit is null for a value with none. */
export function parseForkedFrom(value: unknown): { id: string; commit: string | null } | null {
    if (typeof value !== 'string' || !value.trim()) return null
    const [id, commit] = value.trim().split('@')
    if (!id) return null
    return { id, commit: commit && /^[0-9a-f]{40}$/.test(commit) ? commit : null }
}

export const forkedFromValue = (id: string, commit: string | null) =>
    commit ? `${id}@${commit}` : id

/**
 * Settings a template and its copy hold differently by design: the copy has its own id and
 * `forkedFrom`, and drops the template's keys. Left out of the diff and of matching, else a
 * change near the top never matches and lands above the settings block, breaking it.
 */
const OWN_KEYS = ['id', 'template', 'template-name', 'forkedFrom'] as const

/** The template's text as the diff sees it: no OWN_KEYS. */
export function comparableText(text: string) {
    const data = parseFrontMatter(text).data
    let rest: string | null = text
    for (const key of OWN_KEYS)
        if (data && key in data && rest !== null) rest = withFrontMatterKey(rest, key, null)
    return rest ?? text
}

const OWN_LINE = new RegExp(`^(?:${OWN_KEYS.join('|')})[ \\t]*:`)

/** Line indexes of the settings block that hold an OWN_KEYS key, which matching skips. */
function ownLines(lines: readonly string[], text: string) {
    const block = frontMatterLines(text)
    const own = new Set<number>()
    // The block's first and last lines are its fences.
    if (block) for (let i = 1; i < block.end - 1; i++) if (OWN_LINE.test(lines[i]!)) own.add(i)
    return own
}

/**
 * `text` with the hunk applied. Where its old lines are still there (the match
 * nearest the hunk's line), only those lines change; the copy's own settings
 * lines among them stay. Otherwise its added lines are inserted near where they
 * were, below the settings block, for the user to place, and `matched` is false.
 * `line` is the 1-based first line written.
 */
export function applyHunk(text: string, hunk: TemplateHunk) {
    const newline = text.includes('\r\n') ? '\r\n' : '\n'
    const lines = text.split(/\r?\n/)
    const own = ownLines(lines, text)
    // The lines the template's diff can see, by their index in `lines`.
    const view = lines.flatMap((_, i) => (own.has(i) ? [] : [i]))
    const before = hunk.lines.filter((l) => !l.startsWith('+')).map((l) => l.slice(1))
    const after = hunk.lines.filter((l) => !l.startsWith('-')).map((l) => l.slice(1))
    const near = hunk.oldStart - 1
    let best = -1
    for (let i = 0; i + before.length <= view.length; i++) {
        if (!before.every((l, j) => lines[view[i + j]!] === l)) continue
        if (best === -1 || Math.abs(i - near) < Math.abs(best - near)) best = i
    }
    if (before.length && best !== -1) {
        const start = view[best]!
        const end = view[best + before.length - 1]!
        // Each own line goes back at its offset, so one under the opening fence stays under it.
        const written = [...after]
        for (let i = start; i <= end; i++)
            if (own.has(i)) written.splice(Math.min(i - start, written.length), 0, lines[i]!)
        lines.splice(start, end - start + 1, ...written)
        return { text: lines.join(newline), matched: true, line: start + 1 }
    }
    const added = hunk.lines.filter((l) => l.startsWith('+')).map((l) => l.slice(1))
    const below = frontMatterLines(text)?.end ?? 0
    const at = Math.min(Math.max(hunk.newStart - 1, below), lines.length)
    lines.splice(at, 0, ...added)
    return { text: lines.join(newline), matched: false, line: at + 1 }
}
