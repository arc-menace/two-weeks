// Shared by the renderDocument*.test.ts files: the render service against a fake
// pandoc and typst (fixtures/fakeRender.mjs).
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach } from 'vitest'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import {
    initRenderService,
    renderCacheKey,
    stopAllRenders,
} from '../../../src/main/render/renderDocument'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser } from '../helpers/factories'

export const FAKE = fileURLToPath(new URL('./fixtures/fakeRender.mjs', import.meta.url))
export let TEMPLATES: string
export const THREE_PAGES = fileURLToPath(new URL('./fixtures/three-pages.pdf', import.meta.url))

export type Step = {
    stdout?: string
    stderr?: string
    exit?: number
    pauseMs?: number
    pages?: number
}

export let folder: string
export let cache: string
export let scenarioFile: string
export let recordFile: string

export async function scenario(steps: { pandoc?: Step; typst?: Step; eval?: Step } = {}) {
    await writeFile(scenarioFile, JSON.stringify({ record: recordFile, ...steps }))
}

export async function runs() {
    const text = existsSync(recordFile) ? await readFile(recordFile, 'utf8') : ''
    return text
        .split('\n')
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { tool: string; args: string[]; stdin: string })
}

export const doc = (id: string, body = '# Jane') => `---\nid: ${id}\nkind: resume\n---\n\n${body}\n`
export const pdfName = (relative: string) => `${renderCacheKey(relative)}.pdf`
export const pdfFor = (relative: string) => path.join(cache, pdfName(relative))
export const stampName = (relative: string) => `${renderCacheKey(relative)}.json`

/** Writes `files` (path → text) under `root`. */
export async function tree(root: string, files: Record<string, string>) {
    for (const [relative, text] of Object.entries(files)) {
        await mkdir(path.dirname(path.join(root, relative)), { recursive: true })
        await writeFile(path.join(root, relative), text)
    }
}

/** Document folders the tests render, each with its own template. */
export const DOCUMENTS = ['r', 'a', 'b', 'c', 'Resume', 'Jobs/Acme', 'Plain']

export async function documentFolder(relative: string, markdown = doc('x'), template = '$body$') {
    await tree(folder, {
        [`${relative}/document.md`]: markdown,
        [`${relative}/pandoc-template.typ`]: template,
    })
}

/** One line per file: a test db, the document folders and the fake tools. */
export function setupRenderTests() {
    setupTestDb()
    beforeEach(async () => {
        TEMPLATES = path.join(testDir(), 'templates')
        await rm(TEMPLATES, { recursive: true, force: true })
        await tree(TEMPLATES, {
            'fonts/SourceSans3-Regular.ttf': '',
            'two-weeks.lua': '',
            'markdown-lines.lua': '',
            'glue/resume.typ': '',
            'glue/cover-letter.typ': '',
        })
        folder = path.join(testDir(), 'resumes')
        await rm(folder, { recursive: true, force: true })
        for (const relative of DOCUMENTS) await documentFolder(relative)
        cache = path.join(testDir(), 'render-cache')
        scenarioFile = path.join(testDir(), 'scenario.json')
        recordFile = path.join(testDir(), 'record.jsonl')
        await rm(cache, { recursive: true, force: true })
        await rm(recordFile, { force: true })
        await mkdir(folder, { recursive: true })
        process.env.FAKE_RENDER_SCENARIO = scenarioFile
        initDocumentStore({
            defaultFolder: folder,
            startersFolder: path.resolve('typst-templates/starters'),
            trash: () => Promise.resolve(),
        })
        initRenderService({
            cacheFolder: cache,
            templateFolder: TEMPLATES,
            debounceMs: 20,
            tool: (tool) => ({ command: process.execPath, prefixArgs: [FAKE, tool] }),
        })
        await makeUser()
        await scenario()
    })

    afterEach(() => stopAllRenders())
}
