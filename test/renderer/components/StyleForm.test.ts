// The Style tab's form (sc-319, sc-320): it shows and writes front matter keys in
// the markdown, keeping every other line. Its controls are the settings the style
// declares, else the built-in list with a note.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as Monaco from 'monaco-editor/editor/editor.api'
import { markRaw, reactive } from 'vue'
import { STYLE_SETTINGS, type StyleSetting } from '../../../src/shared/styleSettings'
import { fakeApi, type FakeApi } from '../helpers/api'

// Monaco's theme service reads matchMedia when it starts.
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }))
const { monaco } = await import('../../../src/composables/monaco')
const { default: StyleForm } = await import('../../../src/components/resume/StyleForm.vue')
const { replaceChanged } = await import('../../../src/composables/fileBuffer')

const STARTER = '#let resume(body) = body\n'
const FONTS = ['Libertinus Serif', 'Source Sans 3']

const CONTENT = `---\nkind: resume\n# the paper I print on\npaper: a4\nfont-size: 11pt\n---\n\n# Jane\n`

let api: FakeApi
let doc: Monaco.editor.ITextModel
let style: Monaco.editor.ITextModel
let wrapper: VueWrapper
let look: {
    name: 'style.typ' | 'pandoc-template.typ'
    model: Monaco.editor.ITextModel
    dirty: boolean
}

async function mountForm(
    name: 'style.typ' | 'pandoc-template.typ' = 'style.typ',
    pageLimit?: number,
) {
    look = reactive({ name, model: style, dirty: false })
    wrapper = mount(StyleForm, {
        props: {
            doc: {
                path: 'jobs/Acme/Resume',
                model: doc,
                replace: (text: string) => replaceChanged(doc, text),
            },
            look,
            api,
            pageLimit,
        },
        attachTo: document.body,
    })
    await flushPromises()
}

/** The built-in list as a style declares it, as the starters do. */
const declaredBuiltIns = (...extra: StyleSetting[]) =>
    api.styleSchema.mockResolvedValue({
        kind: 'declared',
        settings: [...STYLE_SETTINGS, ...extra],
        skipped: [],
    })

beforeEach(() => {
    api = fakeApi()
    api.styleOptions.mockResolvedValue({ fonts: FONTS, systemFonts: [], installedFonts: [] })
    api.styleSchema.mockResolvedValue({ kind: 'fixed' })
    // Raw, as openDocuments keeps them: a reactive Monaco model hangs the renderer.
    doc = markRaw(monaco.editor.createModel(CONTENT, 'markdown'))
    style = markRaw(monaco.editor.createModel(STARTER, 'plaintext'))
})

afterEach(() => {
    wrapper.unmount()
    doc.dispose()
    style.dispose()
})

function fieldId(label: string) {
    const found = wrapper.findAll('label').find((l) => l.text() === label)
    if (!found) throw new Error(`No field "${label}"`)
    return found.attributes('for')!
}
const select = (label: string) => wrapper.find<HTMLButtonElement>(`[id="${fieldId(label)}"]`)
const input = (label: string) => wrapper.find<HTMLInputElement>(`[id="${fieldId(label)}"]`)
// The font picker is a search field, so its label is its value rather than its text.
const shown = (label: string) =>
    select(label).element instanceof HTMLInputElement
        ? select(label).element.value
        : select(label).text()
const optionLabels = (label: string) =>
    wrapper.findAll(`[id="${fieldId(label)}-list"] [role="option"]`).map((o) => o.text())

async function pick(label: string, value: string) {
    await wrapper.find(`[id="${fieldId(label)}-list"] [data-value="${value}"]`).trigger('mousedown')
    await flushPromises()
}

async function type(label: string, value: string) {
    const field = input(label)
    await field.trigger('focusin')
    await field.setValue(value)
    await field.trigger('focusout')
    await flushPromises()
}

const frontMatter = () => doc.getValue().split('\n---\n')[0]
const error = () => wrapper.find('[role="alert"]')
const note = () => wrapper.find('[role="note"]')
const hint = (label: string) => input(label).element.closest('.flex-col')!.querySelector('p')

describe('showing the settings', () => {
    it('shows the front matter values', async () => {
        await mountForm()
        expect(shown('Paper')).toBe('A4')
        expect(input('Font size').element.value).toBe('11pt')
    })

    it('shows the defaults for unset keys as values, and "Style default" where none is known', async () => {
        doc.setValue('---\nkind: resume\n---\n\n# Jane\n')
        await mountForm()
        expect(shown('Paper')).toBe('Letter')
        expect(optionLabels('Paper')).toEqual(['Letter', 'A4'])
        expect(shown('Line spacing')).toBe('Style default')
        expect(shown('Font')).toBe('Style default')
        expect(input('Margin').element.value).toBe('0.6in')
        expect(input('Margin').attributes('placeholder')).toBeUndefined()
        expect(input('Font size').element.value).toBe('10.5pt')
        expect(input('Accent color').element.value).toBe('#1f4e79')
    })

    it('writes nothing for a default left as it is or typed again', async () => {
        doc.setValue('---\nkind: resume\n---\n\n# Jane\n')
        await mountForm()
        await type('Margin', '0.6in')
        await pick('Paper', 'letter')
        expect(frontMatter()).toBe('---\nkind: resume')
    })

    it('shows the default again when a field is cleared', async () => {
        await mountForm()
        await type('Margin', '')
        expect(input('Margin').element.value).toBe('0.6in')
        await type('Font size', '')
        expect(frontMatter()).not.toContain('font-size')
        expect(input('Font size').element.value).toBe('10.5pt')
    })

    it("uses the cover letter's defaults for a cover letter", async () => {
        doc.setValue('---\nkind: cover-letter\n---\n\nDear team,\n')
        await mountForm()
        expect(input('Margin').element.value).toBe('1in')
        expect(input('Font size').element.value).toBe('11pt')
    })

    it('follows typing in the markdown', async () => {
        await mountForm()
        doc.setValue(CONTENT.replace('paper: a4', 'paper: letter').replace('11pt', '12pt'))
        await flushPromises()
        expect(shown('Paper')).toBe('Letter')
        expect(input('Font size').element.value).toBe('12pt')
    })
})

describe('picking a value', () => {
    it('writes the key and keeps the other lines and comments', async () => {
        await mountForm()
        await pick('Contact separator', '•')
        await pick('Heading rule', 'false')
        expect(frontMatter()).toBe(
            '---\nheading-rule: false\ncontact-separator: "•"\nkind: resume\n# the paper I print on\npaper: a4\nfont-size: 11pt',
        )
        expect(doc.getValue().endsWith('\n---\n\n# Jane\n')).toBe(true)
    })

    it('replaces a key in its place', async () => {
        await mountForm()
        await pick('Paper', 'letter')
        expect(frontMatter()).toBe(
            '---\nkind: resume\n# the paper I print on\npaper: letter\nfont-size: 11pt',
        )
    })

    it('writes the default value when another one was set', async () => {
        await mountForm()
        await pick('Paper', 'letter')
        expect(frontMatter()).toContain('paper: letter')
        expect(shown('Paper')).toBe('Letter')
    })

    it('writes a color from the picker, quoted', async () => {
        await mountForm()
        const picker = wrapper.find<HTMLInputElement>('input[aria-label="Pick the accent color"]')
        await picker.setValue('#336699')
        await picker.trigger('change')
        expect(frontMatter()).toContain('accent: "#336699"')
    })

    it("asks for the markdown when the key isn't on one line", async () => {
        doc.setValue('---\nkind: resume\nfont: >\n  Inter\n---\n\n# Jane\n')
        await mountForm()
        await pick('Font', 'Source Sans 3')
        expect(error().text()).toBe("Edit font in the markdown: it isn't on one line.")
        expect(doc.getValue()).toContain('font: >\n  Inter')
    })
})

describe('typing a value', () => {
    it('writes it when the field loses focus', async () => {
        await mountForm()
        await type('Margin', '0.75in')
        expect(frontMatter()).toContain('margin: 0.75in')
    })

    it('writes it on Enter', async () => {
        await mountForm()
        await input('Accent color').trigger('focusin')
        await input('Accent color').setValue('#336699')
        await input('Accent color').trigger('keydown', { key: 'Enter' })
        await flushPromises()
        expect(frontMatter()).toContain('accent: "#336699"')
    })

    it("shows the hint and doesn't write a value the render would refuse", async () => {
        await mountForm()
        await type('Margin', '3in')
        expect(hint('Margin')?.textContent).toBe('A length up to 2in, like 0.75in, 2cm or 15mm')
        expect(doc.getValue()).toBe(CONTENT)
    })

    it('removes the key when cleared', async () => {
        await mountForm()
        await type('Font size', '')
        expect(frontMatter()).not.toContain('font-size')
    })
})

describe('the page limit (sc-294)', () => {
    it("shows the user's limit until max-pages is set", async () => {
        await mountForm('style.typ', 2)
        expect(input('Page limit').element.value).toBe('2')
        expect(frontMatter()).not.toContain('max-pages')
    })

    it('writes max-pages as a number, and removes it when cleared', async () => {
        await mountForm()
        await type('Page limit', '2')
        expect(frontMatter()).toContain('max-pages: 2')
        expect(input('Page limit').element.value).toBe('2')
        await type('Page limit', '')
        expect(frontMatter()).not.toContain('max-pages')
    })

    it.each(['0', '1.5', '21'])("doesn't write %s", async (value) => {
        await mountForm()
        await type('Page limit', value)
        expect(hint('Page limit')?.textContent).toBe('A whole number from 1 to 20')
        expect(doc.getValue()).toBe(CONTENT)
    })
})

describe('broken front matter', () => {
    it('disables the pickers and says to fix it', async () => {
        doc.setValue('---\nkind: [resume\n---\n\n# Jane\n')
        await mountForm()
        expect(error().text()).toBe(
            'Fix the settings block at the top of the document to change these settings.',
        )
        expect(select('Paper').element.disabled).toBe(true)
        expect(select('Font').element.disabled).toBe(true)
        expect(
            wrapper.find<HTMLInputElement>('input[aria-label="Pick the accent color"]').element
                .disabled,
        ).toBe(true)
    })

    it("doesn't write a typed value", async () => {
        const broken = '---\nkind: [resume\n---\n\n# Jane\n'
        doc.setValue(broken)
        await mountForm()
        await type('Margin', '1in')
        expect(doc.getValue()).toBe(broken)
    })
})

describe('the note for a style without settings', () => {
    it('is hidden when the style declares its settings', async () => {
        declaredBuiltIns()
        await mountForm()
        expect(note().exists()).toBe(false)
        expect(api.styleSchema).toHaveBeenCalledWith('jobs/Acme/Resume')
    })

    it('shows for a style.typ without settings', async () => {
        await mountForm()
        expect(note().text()).toBe('Your style.typ may not use every setting here.')
        expect(shown('Paper')).toBe('A4')
    })

    it('shows for a pandoc-template.typ', async () => {
        style.setValue('$body$\n')
        await mountForm('pandoc-template.typ')
        expect(note().text()).toBe('Your pandoc-template.typ may not use every setting here.')
    })
})

describe('settings the style declares', () => {
    const GAP: StyleSetting = {
        key: 'gap',
        group: 'Spacing',
        label: 'Gap',
        type: 'length',
        range: { min: 0, max: 72 },
        bareUnit: 'in',
        default: '0.25in',
        hint: 'A length from 0in to 1in, like 0.25in',
    }
    const CASE: StyleSetting = {
        key: 'title-case',
        group: 'Spacing',
        label: 'Title case',
        type: 'choice',
        options: [
            { value: 'upper', label: 'upper' },
            { value: 'as written', label: 'as written' },
        ],
        default: 'upper',
        hint: 'upper or as written',
    }

    it('shows only the declared controls, in their groups, then the page limit', async () => {
        api.styleSchema.mockResolvedValue({ kind: 'declared', settings: [GAP, CASE], skipped: [] })
        await mountForm()
        expect(wrapper.findAll('h3').map((h) => h.text())).toEqual(['Spacing', 'Checks'])
        expect(wrapper.findAll('label').map((l) => l.text())).toEqual([
            'Gap',
            'Title case',
            'Page limit',
        ])
        expect(input('Gap').element.value).toBe('0.25in')
        expect(shown('Title case')).toBe('upper')
    })

    it('writes a declared choice as written', async () => {
        api.styleSchema.mockResolvedValue({ kind: 'declared', settings: [CASE], skipped: [] })
        await mountForm()
        await pick('Title case', 'as written')
        expect(frontMatter()).toContain('title-case: as written')
    })

    it("shows a choice option's label and writes its value (sc-650)", async () => {
        const labelled: StyleSetting = {
            ...CASE,
            options: [
                { value: 'upper', label: 'All caps' },
                { value: 'as written', label: 'As written' },
            ],
        }
        api.styleSchema.mockResolvedValue({ kind: 'declared', settings: [labelled], skipped: [] })
        await mountForm()
        expect(shown('Title case')).toBe('All caps')
        expect(optionLabels('Title case')).toEqual(['All caps', 'As written'])
        await pick('Title case', 'as written')
        expect(frontMatter()).toContain('title-case: as written')
        expect(shown('Title case')).toBe('As written')
    })

    it("checks a typed value against the style's range", async () => {
        api.styleSchema.mockResolvedValue({ kind: 'declared', settings: [GAP], skipped: [] })
        await mountForm()
        await type('Gap', '2in')
        expect(hint('Gap')?.textContent).toBe('A length from 0in to 1in, like 0.25in')
        expect(doc.getValue()).toBe(CONTENT)
        await type('Gap', '0.5')
        expect(frontMatter()).toContain('gap: 0.5')
    })

    it('uses the style default for a built-in key without one', async () => {
        const rule = STYLE_SETTINGS.find((s) => s.key === 'heading-rule')!
        api.styleSchema.mockResolvedValue({
            kind: 'declared',
            settings: [{ ...rule, default: 'false' }],
            skipped: [],
        })
        await mountForm()
        expect(shown('Heading rule')).toBe('Hidden')
    })

    it('notes the settings it skipped', async () => {
        api.styleSchema.mockResolvedValue({
            kind: 'declared',
            settings: [GAP],
            skipped: ['fill: type "gradient" isn\'t one the form knows', 'name: the app sets it'],
        })
        await mountForm()
        expect(note().text()).toBe(
            'These settings in style.typ aren\'t shown: fill: type "gradient" isn\'t one the form knows; name: the app sets it.',
        )
    })

    it("shows the style's typst error rather than a blank form", async () => {
        api.styleSchema.mockResolvedValue({
            kind: 'error',
            message: 'style.typ, line 2: unknown variable: bar',
        })
        await mountForm()
        expect(error().text()).toBe(
            "style.typ's settings didn't load: style.typ, line 2: unknown variable: bar",
        )
        // The page limit is the app's, so it stays.
        expect(wrapper.findAll('label').map((l) => l.text())).toEqual(['Page limit'])
    })

    it('falls back to the built-in list when the read fails', async () => {
        api.styleSchema.mockRejectedValue(new Error('gone'))
        await mountForm()
        expect(shown('Paper')).toBe('A4')
    })

    it('reads the saved style again after a save, not while it has edits', async () => {
        await mountForm()
        expect(api.styleSchema).toHaveBeenCalledTimes(1)
        look.dirty = true
        style.setValue(STARTER + '#let settings = (gap: (type: "length"))\n')
        await flushPromises()
        expect(api.styleSchema).toHaveBeenCalledTimes(1)
        api.styleSchema.mockResolvedValue({ kind: 'declared', settings: [GAP], skipped: [] })
        look.dirty = false
        await flushPromises()
        expect(api.styleSchema).toHaveBeenCalledTimes(2)
        expect(wrapper.findAll('label').map((l) => l.text())).toEqual(['Gap', 'Page limit'])
    })

    it('reads it again when the file changes on disk', async () => {
        await mountForm()
        style.setValue(STARTER + '// theirs\n')
        await flushPromises()
        expect(api.styleSchema).toHaveBeenCalledTimes(2)
    })
})

describe('the font list', () => {
    it('comes from styleOptions', async () => {
        await mountForm()
        expect(optionLabels('Font')).toEqual(['Style default', ...FONTS])
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })

    it('says so when it fails to load, and logs why (sc-508)', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        api.styleOptions.mockRejectedValue(new Error('fc-list failed'))
        await mountForm()
        expect(wrapper.get('[role="alert"]').text()).toBe(
            "The fonts on this computer didn't load, so the font lists leave them out: fc-list failed",
        )
        expect(logged).toHaveBeenCalledWith('[style form] font list failed:', expect.any(Error))
        expect(optionLabels('Font')).toEqual(['Style default'])
    })

    it('still shows a current font the list lacks', async () => {
        doc.setValue('---\nkind: resume\nfont: Inter\n---\n\n# Jane\n')
        await mountForm()
        expect(shown('Font')).toBe('Inter')
        expect(optionLabels('Font')).toEqual(['Style default', ...FONTS, 'Inter'])
    })

    it("lists this computer's fonts last", async () => {
        api.styleOptions.mockResolvedValue({
            fonts: FONTS,
            systemFonts: ['Arial'],
            installedFonts: ['Arial'],
        })
        await mountForm()
        expect(optionLabels('Font')).toEqual(['Style default', ...FONTS, 'Arial'])
    })

    it("draws each of this computer's fonts in itself, symbol fonts aside", async () => {
        api.styleOptions.mockResolvedValue({
            fonts: FONTS,
            systemFonts: ['Arial', 'Wingdings'],
            installedFonts: [FONTS[1], 'Arial', 'Wingdings'],
        })
        await mountForm()
        const family = (value: string) =>
            wrapper.find<HTMLElement>(`[id="${fieldId('Font')}-list"] [data-value="${value}"] span`)
                .element.style.fontFamily
        expect(family('Arial')).toBe('"Arial", var(--font-ui)')
        expect(family('Wingdings')).toBe('')
        expect(family(FONTS[0])).toBe('')
        // Copied in and installed here too.
        expect(family(FONTS[1])).toBe('"Source Sans 3", var(--font-ui)')
    })

    it("draws a render-only font from its file once it loads, and a built-in one in the app's font", async () => {
        vi.stubGlobal(
            'FontFace',
            class {
                constructor(readonly family: string) {}
                load = () => Promise.resolve(this)
            },
        )
        Object.defineProperty(document, 'fonts', { value: { add: vi.fn() }, configurable: true })
        api.fontPreview.mockImplementation((family) =>
            Promise.resolve(family === FONTS[1] ? new Uint8Array([1]) : null),
        )
        await mountForm()
        await flushPromises()
        const family = (value: string) =>
            wrapper.find<HTMLElement>(`[id="${fieldId('Font')}-list"] [data-value="${value}"] span`)
                .element.style.fontFamily
        expect(api.fontPreview).toHaveBeenCalledWith(FONTS[0])
        expect(family(FONTS[0])).toBe('')
        expect(family(FONTS[1])).toMatch(/^"tw-preview-\d+", var\(--font-ui\)$/)
    })

    it('draws the picked font in the field while the list is closed', async () => {
        api.styleOptions.mockResolvedValue({
            fonts: FONTS,
            systemFonts: [],
            installedFonts: [FONTS[1]],
        })
        doc.setValue('---\nkind: resume\nfont: Source Sans 3\n---\n\n# Jane\n')
        await mountForm()
        expect(select('Font').element.style.fontFamily).toBe('"Source Sans 3", var(--font-ui)')
        await select('Font').trigger('click')
        expect(select('Font').element.style.fontFamily).toBe('')
    })

    it('marks this computer\'s fonts with an icon titled "From this computer"', async () => {
        api.styleOptions.mockResolvedValue({
            fonts: FONTS,
            systemFonts: ['Arial'],
            installedFonts: ['Arial'],
        })
        await mountForm()
        const badge = (value: string) =>
            wrapper.find(`[id="${fieldId('Font')}-list"] [data-value="${value}"] [role="img"]`)
        expect(badge('Arial').attributes('aria-label')).toBe('From this computer')
        expect(badge(FONTS[0]).exists()).toBe(false)
    })

    it('copies a font from this computer in before writing it', async () => {
        api.styleOptions.mockResolvedValue({
            fonts: FONTS,
            systemFonts: ['Arial'],
            installedFonts: ['Arial'],
        })
        api.addSystemFont.mockImplementation(() => {
            api.styleOptions.mockResolvedValue({
                fonts: [...FONTS, 'Arial'],
                systemFonts: [],
                installedFonts: ['Arial'],
            })
            return Promise.resolve([])
        })
        await mountForm()
        await pick('Font', 'Arial')
        expect(api.addSystemFont).toHaveBeenCalledWith('Arial')
        expect(frontMatter()).toContain('font: Arial')
        expect(optionLabels('Font')).toContain('Arial')
        // Still installed once copied in, so the field keeps drawing it.
        expect(select('Font').element.style.fontFamily).toBe('"Arial", var(--font-ui)')
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })

    it('says which files went in under new names (sc-524)', async () => {
        api.styleOptions.mockResolvedValue({
            fonts: FONTS,
            systemFonts: ['Arial'],
            installedFonts: ['Arial'],
        })
        api.addSystemFont.mockResolvedValue([
            { from: 'Arial.ttf', to: 'Arial-2.ttf' },
            { from: 'Arial Bold.ttf', to: 'Arial Bold-2.ttf' },
        ])
        await mountForm()
        await pick('Font', 'Arial')
        expect(frontMatter()).toContain('font: Arial')
        expect(wrapper.find('[role="status"]').text()).toBe(
            '.fonts already has different fonts with these names, so these were added under new names: Arial.ttf as Arial-2.ttf, Arial Bold.ttf as Arial Bold-2.ttf.',
        )
    })

    it("says why and doesn't write when the copy fails", async () => {
        api.styleOptions.mockResolvedValue({
            fonts: FONTS,
            systemFonts: ['Arial'],
            installedFonts: ['Arial'],
        })
        api.addSystemFont.mockRejectedValue(new Error('Arial is too large'))
        await mountForm()
        await pick('Font', 'Arial')
        expect(error().text()).toBe("Couldn't add Arial: Arial is too large")
        expect(frontMatter()).not.toContain('font:')
    })

    it('filters the list by what is typed, by every word', async () => {
        api.styleOptions.mockResolvedValue({
            fonts: FONTS,
            systemFonts: ['Arial', 'Arial Black'],
            installedFonts: ['Arial', 'Arial Black'],
        })
        await mountForm()
        await select('Font').setValue('ari bla')
        expect(optionLabels('Font')).toEqual(['Arial Black'])
    })

    it('picks the first match with Enter', async () => {
        await mountForm()
        await select('Font').setValue('source')
        await select('Font').trigger('keydown', { key: 'Enter' })
        await flushPromises()
        expect(frontMatter()).toContain('font: Source Sans 3')
        expect(shown('Font')).toBe('Source Sans 3')
    })

    it('says when nothing matches and clears the search on Escape', async () => {
        await mountForm()
        await select('Font').setValue('zzz')
        expect(optionLabels('Font')).toEqual([])
        expect(wrapper.find(`[id="${fieldId('Font')}-list"]`).text()).toBe('No matches')
        await select('Font').trigger('keydown', { key: 'Escape' })
        expect(shown('Font')).toBe('Style default')
        await select('Font').trigger('click')
        expect(optionLabels('Font')).toEqual(['Style default', ...FONTS])
    })

    it('opens and closes from the caret', async () => {
        await mountForm()
        const caret = wrapper.find(`[id="${fieldId('Font')}"] + span`)
        await caret.trigger('mousedown', { button: 0 })
        expect(select('Font').attributes('aria-expanded')).toBe('true')
        await caret.trigger('mousedown', { button: 0 })
        expect(select('Font').attributes('aria-expanded')).toBe('false')
    })

    it("doesn't copy a font the list already has", async () => {
        await mountForm()
        await pick('Font', 'Source Sans 3')
        expect(api.addSystemFont).not.toHaveBeenCalled()
        expect(frontMatter()).toContain('font: Source Sans 3')
    })
})

describe('"Add font…"', () => {
    const addButton = () => wrapper.findAll('button').find((b) => b.text() === 'Add font…')!

    it('picks the family of the added file', async () => {
        api.addFont.mockResolvedValue({ name: 'Inter.ttf', families: ['Inter'], renamed: null })
        await mountForm()
        await addButton().trigger('click')
        await flushPromises()
        expect(api.styleOptions).toHaveBeenCalledTimes(2)
        expect(frontMatter()).toContain('font: Inter')
        // Asked even when the value was already Inter, so a missing-font notice clears.
        expect(wrapper.emitted('rerender')).toHaveLength(1)
        expect(wrapper.find('[role="status"]').exists()).toBe(false)
    })

    it('says when a different file by that name made it go in under a new name (sc-524)', async () => {
        api.addFont.mockResolvedValue({
            name: 'Inter-2.ttf',
            families: ['Inter'],
            renamed: { from: 'Inter.ttf', to: 'Inter-2.ttf' },
        })
        await mountForm()
        await addButton().trigger('click')
        await flushPromises()
        expect(frontMatter()).toContain('font: Inter')
        expect(wrapper.find('[role="status"]').text()).toBe(
            '.fonts already has a different font named Inter.ttf, so this one was added as Inter-2.ttf.',
        )
    })

    it("says when no font in the file could be read and doesn't write", async () => {
        api.addFont.mockResolvedValue({ name: 'Broken.ttf', families: [], renamed: null })
        await mountForm()
        await addButton().trigger('click')
        await flushPromises()
        expect(error().text()).toBe(
            'Broken.ttf was added to .fonts, but no font in it could be read',
        )
        expect(frontMatter()).not.toContain('font:')
    })

    it('does nothing when the dialog is cancelled', async () => {
        api.addFont.mockResolvedValue(null)
        await mountForm()
        await addButton().trigger('click')
        await flushPromises()
        expect(doc.getValue()).toBe(CONTENT)
        expect(api.styleOptions).toHaveBeenCalledTimes(1)
    })
})

describe('the font list when styleOptions fails', () => {
    it('is empty, with no note, when styleOptions fails', async () => {
        api.styleOptions.mockRejectedValue(new Error('no fonts'))
        declaredBuiltIns()
        await mountForm()
        expect(optionLabels('Font')).toEqual(['Style default'])
        expect(note().exists()).toBe(false)
    })
})

// The button is in the Style tab's header (StyleHeader.test.ts); the form exposes what it does.
describe('"Reset to style defaults" (sc-416)', () => {
    type Reset = { resettable: boolean; canReset: boolean; reset: () => void }
    const form = () => wrapper.vm as unknown as Reset

    it('removes every setting the form covers but the page limit, as one undo', async () => {
        doc.setValue(
            '---\nkind: resume\n# the paper I print on\npaper: a4\nfont-size: 11pt\nmax-pages: 2\nmine: 1\n---\n\n# Jane\n',
        )
        await mountForm()
        expect(form().resettable).toBe(true)
        form().reset()
        expect(frontMatter()).toBe(
            '---\nkind: resume\n# the paper I print on\nmax-pages: 2\nmine: 1',
        )
        void doc.undo()
        expect(frontMatter()).toContain('paper: a4\nfont-size: 11pt')
    })

    it('removes the declared settings of a style that declares its own', async () => {
        doc.setValue('---\nkind: resume\ngap: 0.5in\npaper: a4\n---\n\n# Jane\n')
        api.styleSchema.mockResolvedValue({
            kind: 'declared',
            settings: [{ key: 'gap', group: 'Spacing', label: 'Gap', type: 'length' }],
            skipped: [],
        })
        await mountForm()
        form().reset()
        expect(frontMatter()).toBe('---\nkind: resume\npaper: a4')
    })

    it('can’t reset with nothing to reset, or a block that does not parse', async () => {
        doc.setValue('---\nkind: resume\nmax-pages: 2\n---\n\n# Jane\n')
        await mountForm()
        expect(form().canReset).toBe(false)
        doc.setValue('---\nkind: resume\npaper: a4\n---\n')
        await flushPromises()
        expect(form().canReset).toBe(true)
        doc.setValue('---\nkind: [resume\npaper: a4\n---\n')
        await flushPromises()
        expect(form().canReset).toBe(false)
    })

    it('no longer says where the values are saved', async () => {
        await mountForm()
        expect(wrapper.text()).not.toContain('saved in this document')
    })
})
