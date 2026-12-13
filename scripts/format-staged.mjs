// pre-commit: formats the staged blobs, not the working tree, so a partial stage commits only its hunks.
import { Buffer } from 'node:buffer'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

const git = (args, input) => execFileSync('git', args, { input, maxBuffer: 1 << 30 })
const note = (text) => process.stderr.write(`pre-commit: ${text}\n`)
const firstLine = (e) => String(e?.message ?? e).split('\n')[0]

let prettier
try {
    prettier = await import('prettier')
} catch (e) {
    // A checkout without node_modules still commits; CI's format check is the backstop
    note(`skipped formatting, prettier did not load (${firstLine(e)})`)
    process.exit(0)
}

const root = git(['rev-parse', '--show-toplevel']).toString().trim()

// --raw gives the staged blob's id and mode; --no-renames keeps one path per entry
const diffFields = git([
    'diff',
    '--cached',
    '--raw',
    '-z',
    '--no-abbrev',
    '--no-renames',
    '--diff-filter=AM',
])
    .toString()
    .split('\0')
const staged = []
for (let i = 0; i + 1 < diffFields.length; i += 2) {
    const [, mode, , sha] = diffFields[i].split(' ')
    // Regular files only: no symlinks or submodules; an intent-to-add entry has no blob yet
    if ((mode === '100644' || mode === '100755') && !/^0+$/.test(sha))
        staged.push({ mode, sha, file: diffFields[i + 1] })
}

const blobs = readBlobs(staged.map((s) => s.sha))
const updates = []
const formatted = []
const workingCopyLeft = []
const skipped = []
for (const { mode, sha, file } of staged) {
    const blob = blobs.get(sha)
    const source = blob.toString('utf8')
    // Decoding replaces bad bytes, and writing that back would corrupt the file
    if (!Buffer.from(source).equals(blob)) {
        skipped.push(`${file}: not UTF-8`)
        continue
    }
    let text
    try {
        text = await formatText(root, file, source)
    } catch (e) {
        // A WIP commit of half-written code must still go through; lint and CI report the error
        skipped.push(`${file}: ${firstLine(e)}`)
        continue
    }
    if (text === null || text === source) continue
    const newSha = git(['hash-object', '-w', '--stdin'], text).toString().trim()
    updates.push(`${mode} ${newSha}\t${file}\0`)
    formatted.push(file)
    const abs = path.join(root, file)
    // Only a fully staged file gets the formatting in the working tree; unstaged edits stay untouched
    if (readWorkingCopy(abs)?.equals(blob)) writeFileSync(abs, text)
    else workingCopyLeft.push(file)
}

if (updates.length) git(['update-index', '-z', '--index-info'], updates.join(''))
if (formatted.length) note(`formatted ${formatted.join(', ')}`)
if (workingCopyLeft.length)
    note(
        `left the working copy of ${workingCopyLeft.join(', ')} as it was (unstaged changes); only the commit is formatted`,
    )
if (skipped.length) note(`not formatted, committed as staged:\n  ${skipped.join('\n  ')}`)

// Returns the formatted text, or null when prettier ignores the file or has no parser for it.
async function formatText(root, file, text) {
    const abs = path.resolve(root, file)
    // The CLI's default ignore files, so the hook skips what `prettier --check .` skips
    const ignorePath = [path.join(root, '.gitignore'), path.join(root, '.prettierignore')]
    // resolveConfig: a parser set in the config's overrides counts, as it does for the CLI
    const info = await prettier.getFileInfo(abs, { ignorePath, resolveConfig: true })
    if (info.ignored || !info.inferredParser) return null
    const options = await prettier.resolveConfig(abs, { editorconfig: true })
    return prettier.format(text, { ...options, filepath: abs })
}

function readBlobs(shas) {
    const out = new Map()
    if (!shas.length) return out
    // One cat-file for every blob instead of a process per file
    const buf = git(['cat-file', '--batch'], shas.join('\n') + '\n')
    let at = 0
    while (at < buf.length) {
        const eol = buf.indexOf(10, at)
        const [sha, , size] = buf.subarray(at, eol).toString().split(' ')
        const start = eol + 1
        out.set(sha, buf.subarray(start, start + Number(size)))
        at = start + Number(size) + 1
    }
    return out
}

function readWorkingCopy(abs) {
    try {
        return readFileSync(abs)
    } catch {
        return null
    }
}
