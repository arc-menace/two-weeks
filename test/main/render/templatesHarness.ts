// Shared by the templates*.test.ts files: the starter styles, glue templates and Lua
// filter against the real bundled pandoc and typst, each starter copied into a document
// folder as its style.typ. Skipped when vendor/ has no binaries (run `npm run tools:fetch`), except in CI.
import { closeSync, existsSync, openSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, inject } from 'vitest'
import { initDocumentStore } from '../../../src/main/documents/documentStoreState'
import {
    initRenderService,
    RenderDocument,
    stopAllRenders,
} from '../../../src/main/render/renderDocument'
import { parseFrontMatter } from '../../../src/shared/documents'
import { STARTER_LOOKS, type StarterLook } from '../../../src/shared/documentStarters'
import type { RenderResult } from '../../../src/shared/render'
import { setupTestDb, testDir } from '../helpers/db'
import { makeUser } from '../helpers/factories'

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
export const TOOLS = path.join(ROOT, 'vendor', `${process.platform}-${process.arch}`)
export const TEMPLATES = path.join(ROOT, 'typst-templates')
export const exe = (tool: string) =>
    path.join(TOOLS, process.platform === 'win32' ? `${tool}.exe` : tool)
export const haveTools = existsSync(exe('pandoc')) && existsSync(exe('typst'))
// CI fetches the tools, so a missing one there is a broken fetch, not a reason to skip the render suites
if (!haveTools && process.env.CI)
    throw new Error(`No pandoc or typst in ${TOOLS}; CI runs \`npm run tools:fetch\` first`)
// Locally a skip is fine but must not be silent; the marker file keeps it to one warning per run
if (!haveTools && !process.env.CI) {
    try {
        closeSync(openSync(path.join(inject('testRunDir'), 'render-skip-warned'), 'wx'))
        console.warn(
            `\n!!! No pandoc or typst in ${TOOLS}: the render suites are SKIPPED. Run \`npm run tools:fetch\`.\n`,
        )
    } catch {
        // Another suite this run already warned
    }
}

export const fixture = (name: string) =>
    readFile(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), 'utf8')

/** Adds `key: value` to the front matter, after its first line. */
export const withSetting = (content: string, key: string, value: string) =>
    content.replace(/^---\n/, `---\n${key}: ${value}\n`)

export let folder: string
export const DOC = 'Doc'

/** The document folder's look: a full pandoc template, or with `file` style.typ. */
export async function useTemplate(typst: string, file = 'pandoc-template.typ') {
    await mkdir(path.join(folder, DOC), { recursive: true })
    for (const name of ['style.typ', 'pandoc-template.typ'])
        await rm(path.join(folder, DOC, name), { force: true })
    await writeFile(path.join(folder, DOC, file), typst)
}

/** Renders with a starter's style for the content's kind. */
export async function render(content: string, look: StarterLook = 'classic') {
    const kind = parseFrontMatter(content).kind
    const style = await readFile(path.join(TEMPLATES, 'starters', look, `${kind}.typ`), 'utf8')
    await useTemplate(style, 'style.typ')
    return renderAsIs(content)
}

export async function renderAsIs(content: string) {
    return (await RenderDocument(DOC, content)) as RenderResult
}

export const LOOKS = STARTER_LOOKS.map((l) => l.id)
export const SAMPLES = LOOKS.flatMap((look) =>
    ['sample-resume.md', 'sample-cover-letter.md'].map((n) => [look, n] as const),
)

/** A rendered PDF's bytes, less what typst stamps per run: the time and an instance id. */
export async function pdfText(result: RenderResult) {
    if (!result.ok) throw new Error(result.message)
    return (await readFile(result.pdfPath, 'latin1'))
        .replace(/\(D:[^)]*\)/g, '')
        .replace(/\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-][\d:]+)?/g, '')
        .replace(/<xmpMM:InstanceID>[^<]*/g, '')
        .replace(/\/ID\[[^\]]*\]/g, '')
}

export const withSettings = (content: string, settings: string[]) =>
    content.replace(/^---\n/, `---\n${settings.join('\n')}\n`)

/** One line per file: a test db and a document folder rendered with the real tools. */
export function setupTemplateTests() {
    setupTestDb()
    beforeEach(async () => {
        folder = path.join(testDir(), 'resumes')
        await rm(folder, { recursive: true, force: true })
        await mkdir(path.join(folder, DOC), { recursive: true })
        await writeFile(path.join(folder, DOC, 'document.md'), '')
        initDocumentStore({
            defaultFolder: folder,
            startersFolder: path.join(TEMPLATES, 'starters'),
            trash: () => Promise.resolve(),
        })
        initRenderService({
            cacheFolder: path.join(testDir(), 'render-cache'),
            templateFolder: TEMPLATES,
            debounceMs: 0,
            tool: (tool) => ({ command: exe(tool), prefixArgs: [] }),
        })
        await makeUser()
    })

    afterEach(() => stopAllRenders())
}
