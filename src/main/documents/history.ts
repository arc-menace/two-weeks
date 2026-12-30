/**
 * Automatic version history of the resume folder (sc-155): one linear git
 * history per folder, kept with isomorphic-git. The gitdir lives under
 * userData, keyed by folder, so the folder holds only documents. Git only
 * reads the folder: no checkout, merge or push, and one branch.
 *
 * The store notes each change; they are committed after a quiet spell, when a
 * file closes, on quit and when a folder is opened. A commit snapshots whatever
 * the folder holds, so this knows nothing of its layout.
 *
 * Documents are read through documentVersions.ts, which looks up the folder;
 * this stays keyed by folder because the store imports it (sc-409).
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { readFile, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import * as git from 'isomorphic-git'
import type { Message } from '../../i18n'
import {
    DOCUMENT_FILE,
    DOCUMENT_FILES,
    parseFrontMatter,
    type DeletedDocument,
    type DocumentChange,
    type DocumentVersion,
} from '../../shared/documents'

/** Quiet time after the last noted change before committing. */
export const HISTORY_QUIET_MS = 2 * 60_000

export const HISTORY_RESET_NOTICE: Message = { key: 'main.documents.history.resetNotice' }

const AUTHOR = { name: 'two weeks', email: 'history@two-weeks.net' }
const BRANCH = 'main'
const JUNK = new Set(['.ds_store', 'desktop.ini', 'thumbs.db'])
const OUTSIDE = ' (outside edit)'

type HistoryOptions = {
    /** Holds one gitdir per resume folder. */
    root: string
    /** The first time this run a history had to start over; read the text with TakeHistoryNotice. */
    onReset?: () => void
}

type Note = { paths: string[]; text?: string; outside?: boolean }

/** What a diff can't tell about a noted change: a rename (git sees a delete and an add), or any other line. */
export type HistoryChange = { moved: { from: string; to: string } } | { text: string }

type Repo = {
    folder: string
    gitdir: string
    notes: Note[]
    timer: NodeJS.Timeout | null
    /** Commits take turns. */
    turn: Promise<unknown>
    /** Had a valid gitdir this run, so a missing one later was lost, not new. */
    seen: boolean
}

export type HistoryEntry = { oid: string; message: string; date: Date }

/** History's state, built by createServices. One holder, so installing a new one replaces all of it. */
export type History = {
    options: HistoryOptions
    repos: Map<string, Repo>
    /** The folders in use, so closing one twice commits once. */
    active: Set<string>
    notice: Message | null
    told: boolean
    /** Set by stopHistory: nothing more is noted, but what was pending can still be closed or flushed. */
    stopped: boolean
}

let current: History | null = null

export function createHistory(options: HistoryOptions): History {
    return {
        options,
        repos: new Map(),
        active: new Set(),
        notice: null,
        told: false,
        stopped: false,
    }
}

/** Makes `history` the one in use, stopping the last. */
export function installHistory(history: History) {
    // Not awaited: a caller that needs the old commits finished awaits stopHistory() first
    void stopHistory()
    current = history
}

/** Builds and installs a history; for tests. */
export function initHistory(options: HistoryOptions) {
    installHistory(createHistory(options))
}

/**
 * Drops timers without committing; flushHistory first to keep pending changes.
 * Resolves once commits already running finish, so a test's cleanup can't delete files under one (sc-449).
 */
export async function stopHistory() {
    if (!current) return
    const repos = [...current.repos.values()]
    for (const repo of repos) if (repo.timer) clearTimeout(repo.timer)
    current.stopped = true
    await Promise.all(repos.map((repo) => repo.turn))
}

/** The repos of the history in use, stopped or not. */
function allRepos() {
    return current ? [...current.repos.values()] : []
}

/** The gitdir for `folder`; switching back to a folder finds its old history. */
export function historyGitdir(root: string, folder: string) {
    const key = createHash('sha256').update(path.resolve(folder)).digest('hex').slice(0, 16)
    return path.join(root, `${key}.git`)
}

function repoFor(folder: string): Repo | null {
    if (!current || current.stopped) return null
    const { options, repos } = current
    const key = path.resolve(folder)
    let repo = repos.get(key)
    if (!repo) {
        repo = {
            folder: key,
            gitdir: historyGitdir(options.root, key),
            notes: [],
            timer: null,
            turn: Promise.resolve(),
            seen: false,
        }
        repos.set(key, repo)
    }
    return repo
}

function historyRepo(folder: string) {
    const repo = repoFor(folder)
    if (!repo) throw new Error('no history running (stopped, or never installed by createServices)')
    return repo
}

function exclusive<T>(repo: Repo, fn: () => Promise<T>): Promise<T> {
    const run = repo.turn.then(fn, fn)
    repo.turn = run.catch(() => undefined)
    return run
}

/** Rendered PDFs, OS junk and the store's temp files stay out. */
function isTracked(filepath: string) {
    const name = filepath.slice(filepath.lastIndexOf('/') + 1).toLowerCase()
    if (JUNK.has(name) || name.endsWith('.pdf')) return false
    return !(name.startsWith('.') && name.endsWith('.tmp'))
}

const exists = (target: string) =>
    stat(target).then(
        () => true,
        () => false,
    )

/** Whether the gitdir's branch, head commit and tree read. An unborn branch is fine. */
async function healthy(gitdir: string) {
    try {
        const head = (await readFile(path.join(gitdir, 'HEAD'), 'utf8')).trim()
        if (head !== `ref: refs/heads/${BRANCH}`) return false
        if (!(await exists(path.join(gitdir, 'objects')))) return false
        let oid: string
        try {
            oid = await git.resolveRef({ fs, gitdir, ref: BRANCH })
        } catch (err) {
            return (err as { code?: string }).code === 'NotFoundError'
        }
        const { commit } = await git.readCommit({ fs, gitdir, oid })
        await git.readTree({ fs, gitdir, oid: commit.tree })
        return true
    } catch {
        return false
    }
}

function tellOnce(reason: string, repo: Repo) {
    console.warn(`[history] ${reason}; starting a new history:`, repo.folder, repo.gitdir)
    if (!current || current.told) return
    current.told = true
    current.notice = HISTORY_RESET_NOTICE
    if (!current.stopped) current.options.onReset?.()
}

/** Makes sure the gitdir is usable; a missing or broken one starts over, never touching the folder. */
async function ensureRepo(repo: Repo) {
    if (await exists(repo.gitdir)) {
        if (await healthy(repo.gitdir)) {
            repo.seen = true
            return
        }
        // One broken copy is kept beside it, for recovery by hand.
        const aside = repo.gitdir.replace(/\.git$/, '.broken.git')
        await rm(aside, { recursive: true, force: true })
        await rename(repo.gitdir, aside)
        tellOnce('history is unreadable', repo)
    } else if (repo.seen) {
        tellOnce('history is missing', repo)
    }
    await git.init({ fs, dir: repo.folder, gitdir: repo.gitdir, defaultBranch: BRANCH })
    repo.seen = true
}

const covers = (note: Note, filepath: string) =>
    note.paths.some((p) => filepath === p || filepath.startsWith(`${p}/`))

/** Noted texts first, then a line for each change no text explains. */
function commitMessage(
    notes: Note[],
    changes: { path: string; verb: 'Created' | 'Edited' | 'Deleted' }[],
) {
    const lines = [...new Set(notes.flatMap((n) => (n.text ? [n.text] : [])))]
    // In the order they were noted; unnoted ones last.
    const order = (p: string) => {
        const i = notes.findIndex((n) => covers(n, p))
        return i === -1 ? notes.length : i
    }
    // A change is named by the path that was noted for it (a document's folder), once.
    const notedAs = (p: string) =>
        notes
            .flatMap((n) => n.paths)
            .filter((n) => p === n || p.startsWith(`${n}/`))
            .sort((a, b) => b.length - a.length)[0] ?? p
    for (const change of [...changes].sort((a, b) => order(a.path) - order(b.path))) {
        if (notes.some((n) => n.text && covers(n, change.path))) continue
        const outside = notes.some((n) => n.outside && covers(n, change.path))
        const line = `${change.verb} ${notedAs(change.path)}${outside ? OUTSIDE : ''}`
        if (!lines.includes(line)) lines.push(line)
    }
    if (lines.length <= 1) return lines[0] ?? 'Updated documents'
    return `${lines[0]} and ${lines.length - 1} more\n\n${lines.join('\n')}`
}

/** The line a rename or move is recorded as; `renamedFrom` and `renamedTo` read it back. */
function renameLine(from: string, to: string, outside = false) {
    const verb = path.posix.dirname(from) === path.posix.dirname(to) ? 'Renamed' : 'Moved'
    return `${verb} ${from} to ${to}${outside ? OUTSIDE : ''}`
}

/** Each rename or move line in `message`, as the "<from> to <to>" after its verb. */
function renameBodies(message: string) {
    return message.split('\n').flatMap((line) => {
        const found = /^(?:Renamed|Moved) (.+)$/.exec(
            line.endsWith(OUTSIDE) ? line.slice(0, -OUTSIDE.length) : line,
        )
        return found ? [found[1]!] : []
    })
}

/** The old paths rename lines in `message` could give `to`; a name holding " to " splits more than one way, so callers check the tree. */
function renamedFrom(message: string, to: string) {
    const tail = ` to ${to}`
    return renameBodies(message)
        .filter((b) => b.endsWith(tail))
        .map((b) => b.slice(0, -tail.length))
}

/** The new paths rename lines in `message` could give `from`. */
function renamedTo(message: string, from: string) {
    const head = `${from} to `
    return renameBodies(message)
        .filter((b) => b.startsWith(head))
        .map((b) => b.slice(head.length))
}

/** Commits whatever differs from the last commit; resolves to the head oid, null when there is none. */
async function commit(repo: Repo): Promise<string | null> {
    if (repo.timer) clearTimeout(repo.timer)
    repo.timer = null
    return exclusive(repo, async () => {
        const notes = repo.notes.splice(0)
        try {
            await ensureRepo(repo)
            const dir = repo.folder
            const { gitdir } = repo
            const rows = await git.statusMatrix({ fs, dir, gitdir, filter: isTracked })
            const removed: string[] = []
            const added: string[] = []
            const changes: Parameters<typeof commitMessage>[1] = []
            for (const [filepath, inHead, workdir, stage] of rows) {
                if (workdir === 0 && stage !== 0) removed.push(filepath)
                else if (workdir !== 0 && workdir !== stage) added.push(filepath)
                if (inHead === workdir) continue
                const verb = inHead === 0 ? 'Created' : workdir === 0 ? 'Deleted' : 'Edited'
                changes.push({ path: filepath, verb })
            }
            if (removed.length) await git.remove({ fs, dir, gitdir, filepath: removed })
            if (added.length) await git.add({ fs, dir, gitdir, filepath: added })
            const head = await git.resolveRef({ fs, gitdir, ref: BRANCH }).catch(() => null)
            if (!changes.length) return head
            const message = head
                ? commitMessage(notes, changes)
                : `Started history with ${changes.length} file${changes.length === 1 ? '' : 's'}`
            return await git.commit({ fs, dir, gitdir, message, author: AUTHOR })
        } catch (err) {
            // Kept for the next try.
            repo.notes.unshift(...notes)
            throw err
        }
    })
}

function commitQuietly(repo: Repo) {
    return commit(repo).catch((err: unknown) =>
        console.warn('[history] commit failed:', err, repo.folder),
    )
}

function schedule(repo: Repo) {
    if (repo.timer) clearTimeout(repo.timer)
    repo.timer = setTimeout(() => {
        repo.timer = null
        void commitQuietly(repo)
    }, HISTORY_QUIET_MS)
}

/** A folder now in use: commits what changed since last time (or its starting files), noted or not. */
export function openHistory(folder: string) {
    const repo = repoFor(folder)
    if (!repo) return
    current!.active.add(repo.folder)
    void commitQuietly(repo)
}

/** A folder no longer in use (sc-372): what it has pending is committed now. */
export function closeHistory(folder: string) {
    const key = path.resolve(folder)
    if (!current?.active.delete(key)) return
    const repo = current.repos.get(key)
    if (!repo) return
    if (repo.timer) clearTimeout(repo.timer)
    repo.timer = null
    void commitQuietly(repo)
}

/** Drops `folder`'s history, gitdir and all, for a folder that goes away unrecorded (the tour's example). */
export async function forgetHistory(folder: string) {
    if (!current) return
    const key = path.resolve(folder)
    const repo = current.repos.get(key)
    current.active.delete(key)
    current.repos.delete(key)
    if (repo?.timer) clearTimeout(repo.timer)
    // A commit already running would write the gitdir back after the rm.
    await repo?.turn.catch(() => undefined)
    await rm(historyGitdir(current.options.root, key), { recursive: true, force: true })
}

/** The app changed `paths` (files or folders); `change` says what a diff can't, like a rename. */
export function noteHistory(folder: string, paths: string[], change?: HistoryChange) {
    const repo = repoFor(folder)
    if (!repo) return
    const text = !change
        ? undefined
        : 'moved' in change
          ? renameLine(change.moved.from, change.moved.to)
          : change.text
    repo.notes.push({ paths, text })
    schedule(repo)
}

/** Changes the watcher saw other programs make. */
export function noteOutsideEdits(folder: string, changes: DocumentChange[]) {
    const repo = repoFor(folder)
    if (!repo || !changes.length) return
    for (const change of changes) {
        if (change.type === 'renamed')
            repo.notes.push({
                paths: [change.from, change.to],
                text: renameLine(change.from, change.to, true),
            })
        else repo.notes.push({ paths: [change.path], outside: true })
    }
    schedule(repo)
}

/** Commits now without waiting for the quiet spell, e.g. when a file closes. Never rejects. */
export async function commitHistorySoon(folder: string) {
    const repo = repoFor(folder)
    if (repo) await commitQuietly(repo)
}

/** Commits now; resolves to the head oid (null for an empty folder). Rejects when the commit fails. */
export async function CommitHistoryNow(folder: string) {
    return commit(historyRepo(folder))
}

/** Commits now for a caller that can do without the commit: null, quietly with no history and with a warning on failure. */
export async function TrySnapshot(folder: string) {
    const repo = repoFor(folder)
    if (!repo) return null
    return commit(repo).catch((err: unknown) => {
        console.warn('[history] commit failed:', err, repo.folder)
        return null
    })
}

export function hasPendingHistory() {
    return allRepos().some((r) => r.notes.length > 0 || r.timer !== null)
}

/** Commits every folder with noted changes. Never rejects; for quit. */
export async function flushHistory() {
    await Promise.all(
        allRepos()
            .filter((r) => r.notes.length > 0 || r.timer !== null)
            .map(commitQuietly),
    )
}

/** Every commit, newest first. For this engine's tests; documents are read through documentVersions.ts. */
export async function HistoryLog(folder: string): Promise<HistoryEntry[]> {
    const repo = historyRepo(folder)
    return exclusive(repo, async () =>
        (await commits(repo)).map(({ oid, message, date }) => ({ oid, message, date })),
    )
}

/** A file's bytes as of commit `oid`. */
export async function ReadHistoryFile(folder: string, oid: string, filepath: string) {
    const { blob } = await git.readBlob({ fs, gitdir: historyRepo(folder).gitdir, oid, filepath })
    return blob
}

type Tree = git.TreeEntry[]

/** Reads trees by oid; unchanged subtrees share an oid, so walking many commits stays cheap. */
function treeReader(gitdir: string) {
    const cache = new Map<string, Promise<Tree>>()
    const ids = new Map<string, Promise<string | null>>()
    const read = (oid: string) => {
        let tree = cache.get(oid)
        if (!tree) {
            tree = git.readTree({ fs, gitdir, oid }).then((t) => t.tree)
            cache.set(oid, tree)
        }
        return tree
    }
    /** The oid at `filepath` in commit or tree `oid`, null when nothing is there. */
    async function at(oid: string, filepath: string) {
        let current = oid
        const names = filepath.split('/')
        for (const [i, name] of names.entries()) {
            const entry: git.TreeEntry | undefined = (await read(current)).find(
                (e) => e.path === name,
            )
            if (!entry) return null
            if (i < names.length - 1 && entry.type !== 'tree') return null
            current = entry.oid
        }
        return current
    }
    /** Every blob under the tree `oid`, by path relative to it. */
    async function files(oid: string, prefix = ''): Promise<{ path: string; oid: string }[]> {
        const out: { path: string; oid: string }[] = []
        for (const e of await read(oid)) {
            if (e.type === 'tree') out.push(...(await files(e.oid, `${prefix}${e.path}/`)))
            else if (e.type === 'blob') out.push({ path: prefix + e.path, oid: e.oid })
        }
        return out
    }
    /** Document folders in tree `before` that tree `after` no longer has. */
    async function removed(before: string, after: string | null, prefix = ''): Promise<string[]> {
        if (before === after) return []
        const old = await read(before)
        const next = after ? await read(after) : []
        const isDoc = (t: Tree) => t.some((e) => e.path === DOCUMENT_FILE && e.type === 'blob')
        if (prefix && isDoc(old)) return isDoc(next) ? [] : [prefix.slice(0, -1)]
        const out: string[] = []
        for (const e of old) {
            if (e.type !== 'tree') continue
            const match = next.find((n) => n.path === e.path && n.type === 'tree')
            out.push(...(await removed(e.oid, match?.oid ?? null, `${prefix}${e.path}/`)))
        }
        return out
    }
    /** The front matter id of the `document.md` blob `oid`, null when it has none. */
    function id(oid: string) {
        let found = ids.get(oid)
        if (!found) {
            found = git
                .readBlob({ fs, gitdir, oid })
                .then(({ blob }) => parseFrontMatter(Buffer.from(blob).toString('utf8')).id ?? null)
                .catch(() => null)
            ids.set(oid, found)
        }
        return found
    }
    /** Of `candidates` in `commit`, the document whose markdown is `blob`: same bytes, else same id, so a rename plus an edit still matches (sc-525). */
    async function sameDocument(blob: string, commit: string, candidates: string[]) {
        const blobs = await Promise.all(candidates.map((c) => at(commit, `${c}/${DOCUMENT_FILE}`)))
        const same = blobs.indexOf(blob)
        if (same !== -1) return candidates[same]!
        const want = await id(blob)
        if (!want) return null
        for (const [i, other] of blobs.entries())
            if (other && (await id(other)) === want) return candidates[i]!
        return null
    }
    return { at, files, removed, sameDocument }
}

type Commit = { oid: string; message: string; date: Date; parent: string | null }

async function commits(repo: Repo, depth?: number): Promise<Commit[]> {
    if (!(await exists(repo.gitdir))) return []
    try {
        const log = await git.log({ fs, gitdir: repo.gitdir, ref: BRANCH, depth })
        return log.map((c) => ({
            oid: c.oid,
            message: c.commit.message.trimEnd(),
            date: new Date(c.commit.author.timestamp * 1000),
            parent: c.commit.parent[0] ?? null,
        }))
    } catch (err) {
        if ((err as { code?: string }).code === 'NotFoundError') return []
        throw err
    }
}

/** How far back `OldestInHistory` looks; a copy older than this many commits isn't told apart by history. */
const OLDEST_DEPTH = 500

/** Of `documents`, those committed first (sc-521); no commit first, so a copy made while the app was closed still reads as new. Empty without a history. */
export async function OldestInHistory(folder: string, documents: string[]) {
    const repo = repoFor(folder)
    if (!repo) return []
    const trees = treeReader(repo.gitdir)
    let oldest: string[] = []
    for (const c of await commits(repo, OLDEST_DEPTH)) {
        const present: string[] = []
        for (const d of documents)
            if (await trees.at(c.oid, `${d}/${DOCUMENT_FILE}`)) present.push(d)
        if (!present.length) break
        oldest = present
        if (present.length === 1) break
    }
    return oldest
}

/**
 * The commits that changed the document folder `document`'s app files, newest first, through renames
 * and deletes it came back from (docs/documents.md), and the folder it had at the last; stops before `until`, null when `until` isn't there.
 */
export function DocumentWalk(
    folder: string,
    document: string,
    until?: string,
): Promise<{ versions: DocumentVersion[]; path: string } | null> {
    const repo = historyRepo(folder)
    return exclusive(repo, async () => {
        const all = await commits(repo)
        const trees = treeReader(repo.gitdir)
        const files = async (oid: string | null, doc: string) =>
            oid
                ? Promise.all(DOCUMENT_FILES.map((f) => trees.at(oid, `${doc}/${f}`)))
                : DOCUMENT_FILES.map(() => null)
        const out: DocumentVersion[] = []
        let current = document
        // Set while going back over the commits between a delete and the restore: the restored `document.md`.
        let restored: string | null = null
        for (const c of all) {
            if (c.oid === until && !restored) return { versions: out, path: current }
            const now = await files(c.oid, current)
            // Not there yet at this path, or deleted.
            if (!now[0]) continue
            if (restored) {
                // Another document that had this path isn't this one's past.
                if (!(await trees.sameDocument(restored, c.oid, [current]))) break
                out.at(-1)!.edited = now[0] !== restored
                restored = null
                if (c.oid === until) return { versions: out, path: current }
            }
            let before: string | null = null
            if (c.parent)
                for (const from of renamedFrom(c.message, current))
                    if (await trees.at(c.parent, `${from}/${DOCUMENT_FILE}`)) {
                        before = from
                        break
                    }
            let was = await files(c.parent, before ?? current)
            if (!was[0] && c.parent) {
                // Renamed while the app was closed: git saw a delete and an add.
                const gone = await trees.removed(c.parent, c.oid)
                const match = await trees.sameDocument(now[0], c.parent, gone)
                if (match) {
                    before = match
                    was = await files(c.parent, match)
                }
            }
            const edited = now[0] !== was[0]
            if (before || edited || now.some((oid, i) => oid !== was[i]))
                out.push({
                    oid: c.oid,
                    message: c.message.split('\n')[0]!,
                    date: c.date,
                    path: current,
                    edited,
                })
            if (!was[0]) restored = now[0]
            current = before ?? current
        }
        return until ? null : { versions: out, path: current }
    })
}

/** How far back the deleted documents list looks. */
const DELETED_DEPTH = 500

/** Documents deleted in recent history that aren't back at their path, newest first. Renames, by line or by document, aren't deletes. */
export async function DeletedDocuments(folder: string): Promise<DeletedDocument[]> {
    const repo = historyRepo(folder)
    return exclusive(repo, async () => {
        const trees = treeReader(repo.gitdir)
        const head = (await commits(repo, 1))[0]
        const out = new Map<string, DeletedDocument>()
        for (const c of await commits(repo, DELETED_DEPTH)) {
            if (!c.parent) break
            const parent = c.parent
            let added: Promise<string[]> | null = null
            const renamed = async (gone: string) => {
                for (const to of renamedTo(c.message, gone))
                    if (await trees.at(c.oid, `${to}/${DOCUMENT_FILE}`)) return true
                const blob = await trees.at(parent, `${gone}/${DOCUMENT_FILE}`)
                // Removed going backwards: the folders this commit added.
                added ??= trees.removed(c.oid, parent)
                return !!blob && !!(await trees.sameDocument(blob, c.oid, await added))
            }
            for (const gone of await trees.removed(parent, c.oid)) {
                if (out.has(gone)) continue
                if (head && (await trees.at(head.oid, `${gone}/${DOCUMENT_FILE}`))) continue
                if (await renamed(gone)) continue
                out.set(gone, { path: gone, oid: parent, deleted: c.date })
            }
        }
        return [...out.values()]
    })
}

/** Every file in the folder `document` as of commit `oid`, by path relative to it. */
export async function ReadHistoryFolder(folder: string, oid: string, document: string) {
    const repo = historyRepo(folder)
    return exclusive(repo, async () => {
        const trees = treeReader(repo.gitdir)
        const tree = await trees.at(oid, document)
        if (!tree) return new Map<string, Uint8Array>()
        const out = new Map<string, Uint8Array>()
        for (const file of await trees.files(tree)) {
            const { blob } = await git.readBlob({ fs, gitdir: repo.gitdir, oid: file.oid })
            out.set(file.path, blob)
        }
        return out
    })
}

/** When commit `oid` was made. */
export async function HistoryCommitDate(folder: string, oid: string) {
    const { commit } = await git.readCommit({ fs, gitdir: historyRepo(folder).gitdir, oid })
    return new Date(commit.author.timestamp * 1000)
}

/** The head commit, null before the first. */
export async function HistoryHead(folder: string) {
    const repo = historyRepo(folder)
    return exclusive(repo, async () => (await commits(repo, 1))[0]?.oid ?? null)
}

/** The reset notice, once; null after it was read or when nothing was reset. */
export function TakeHistoryNotice(): Message | null {
    if (!current) return null
    const taken = current.notice
    current.notice = null
    return taken
}
