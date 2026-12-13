// "Copy style from…" thumbnails (sc-413): the saved document rendered with a
// template's look in a scratch folder, against the fake tools (renderHarness.ts).
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { StylePreview } from '../../../src/main/render/stylePreview'
import { folder, scenario, runs, doc, tree, setupRenderTests } from './renderHarness'

setupRenderTests()

const PARTIAL = '$other()$'

describe('StylePreview', () => {
    it("renders the document's saved text, leaving both folders as they were", async () => {
        await tree(folder, {
            'Mine/document.md': doc('m', 'My own words'),
            'Mine/pandoc-template.typ': PARTIAL,
            'Mine/photo.png': 'png',
            'Theirs/document.md': doc('t', 'Placeholder text'),
            'Theirs/pandoc-template.typ': '$body$',
        })
        await scenario({ typst: { pages: 2 } })
        const result = await StylePreview('Mine', 'Theirs')
        expect(result).toMatchObject({ pages: 2 })
        const pandoc = (await runs()).find((r) => r.tool === 'pandoc')!
        expect(pandoc.stdin).toContain('My own words')
        expect(pandoc.stdin).not.toContain('Placeholder text')
        expect(await readFile(path.join(folder, 'Mine', 'pandoc-template.typ'), 'utf8')).toBe(
            PARTIAL,
        )
        expect((await readdir(path.join(folder, 'Mine'))).sort()).toEqual([
            'document.md',
            'pandoc-template.typ',
            'photo.png',
        ])
    })

    it("uses the template's look in place of the document's", async () => {
        // A partial is refused, so only the look file that was used decides the outcome.
        await tree(folder, {
            'Mine/document.md': doc('m'),
            'Mine/pandoc-template.typ': '$body$',
            'Theirs/document.md': doc('t'),
            'Theirs/pandoc-template.typ': PARTIAL,
        })
        expect(await StylePreview('Mine', 'Theirs')).toBeNull()
    })

    it("swaps the document's style.typ for the template's full template", async () => {
        await tree(folder, {
            'Mine/document.md': doc('m'),
            'Mine/style.typ': '#let resume(body) = body',
            'Theirs/document.md': doc('t'),
            'Theirs/pandoc-template.typ': '$body$',
        })
        // With both look files the render would fail, so this passing means the style went.
        expect(await StylePreview('Mine', 'Theirs')).not.toBeNull()
    })

    it('is null for a path that is not a document', async () => {
        expect(await StylePreview('Nowhere', 'Theirs')).toBeNull()
    })
})
