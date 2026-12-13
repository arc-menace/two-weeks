// The resume chat's edits are the model's output landing in the user's document,
// so each one is checked: a find that isn't in the text exactly once, a block
// that isn't the format, or an edit that touches the id must change nothing.
import { describe, expect, it } from 'vitest'
import {
    applyEditBlock,
    applyStyleEditBlock,
    closestLines,
} from '../../../src/main/ai/resumeChatEdits'

const DOC = `---
id: 11111111-1111-4111-8111-111111111111
name: Ann Lee
---

## Experience

- Built internal tools
- Led a team of four
`

const block = (find: string, replace: string) =>
    `\n<find>\n${find}\n</find>\n<replace>\n${replace}\n</replace>\n`

const textOf = (result: ReturnType<typeof applyEditBlock>) => {
    if ('error' in result) throw new Error(result.error)
    return result.text
}

const errorOf = (result: ReturnType<typeof applyEditBlock>) =>
    'error' in result ? result.error : null

const hintOf = (result: ReturnType<typeof applyEditBlock>) =>
    'error' in result ? (result.hint ?? null) : null

const section = (heading: string, replace: string) =>
    `\n<section>\n${heading}\n</section>\n<replace>\n${replace}\n</replace>\n`

// The `# Experience` in the settings block is a YAML comment, not a heading.
const JOBS = `---
id: 11111111-1111-4111-8111-111111111111
# Experience
name: Ann Lee
---

# Ann Lee

## Experience

### Engineer | Acme | 2021 - 2024

- Built internal tools
- Led a team of four

### Analyst | Globex | 2018 - 2021

- Wrote reports

## Education

### BSc | State University
`

describe('applyEditBlock', () => {
    it('replaces text that is in the document once', () => {
        const next = textOf(
            applyEditBlock(DOC, block('- Built internal tools', '- Built a triage tool')),
        )
        expect(next).toBe(DOC.replace('- Built internal tools', '- Built a triage tool'))
    })

    it('keeps the line breaks inside a multi-line find and replace', () => {
        const next = textOf(
            applyEditBlock(
                DOC,
                block('- Built internal tools\n- Led a team of four', '- One\n\n- Two'),
            ),
        )
        expect(next).toContain('## Experience\n\n- One\n\n- Two\n')
    })

    it('removes the text when the replacement is empty', () => {
        const next = textOf(
            applyEditBlock(DOC, '<find>\n- Led a team of four\n</find><replace></replace>'),
        )
        expect(next).not.toContain('Led a team')
        expect(next).toContain('- Built internal tools')
    })

    it('reads a block with Windows line ends', () => {
        const body = block('- Built internal tools', '- Built a triage tool').replace(/\n/g, '\r\n')
        expect(textOf(applyEditBlock(DOC, body))).toContain('- Built a triage tool\n')
    })

    it('refuses a find that is not in the document', () => {
        const result = applyEditBlock(DOC, block('- Built external tools', 'x'))
        expect(errorOf(result)).toContain('"- Built external tools" is not in the document')
    })

    it('finds text whose curly quotes, dashes and non-breaking spaces the model straightened (sc-231)', () => {
        const doc = DOC.replace('- Built internal tools', '- Built “Shelf” tools — for Ann’s team')
        const result = textOf(
            applyEditBlock(doc, block(`- Built "Shelf" tools - for Ann's team`, '- Built tools')),
        )
        expect(result).toBe(DOC.replace('- Built internal tools', '- Built tools'))
    })

    it('prefers an exact match over a straightened one', () => {
        const doc = DOC.replace('- Led a team of four', "- Built it's\n- Built it’s")
        expect(textOf(applyEditBlock(doc, block('- Built it’s', '- x')))).toContain(
            "- Built it's\n- x",
        )
    })

    it('refuses a straightened find that matches more than once', () => {
        const doc = DOC.replace('- Led a team of four', '- Built it’s\n- Built it‘s')
        expect(errorOf(applyEditBlock(doc, block("- Built it's", '- x')))).toMatch(/more than once/)
    })

    it('finds text whose line-ending spaces the model dropped (sc-645)', () => {
        const doc = DOC.replace('- Built internal tools\n', '- Built internal tools \t\n')
        const next = textOf(
            applyEditBlock(doc, block('- Built internal tools\n- Led a team of four', '- One')),
        )
        expect(next).toBe(DOC.replace('- Built internal tools\n- Led a team of four', '- One'))
    })

    it('finds text when the model added spaces at the ends of lines', () => {
        const next = textOf(
            applyEditBlock(DOC, block('- Built internal tools  \n- Led a team of four ', '- One')),
        )
        expect(next).toBe(DOC.replace('- Built internal tools\n- Led a team of four', '- One'))
    })

    it('leaves the spaces ending the last line found, which are a markdown line break', () => {
        const doc = DOC.replace('- Built internal tools\n', '- Built internal tools  \n')
        const next = textOf(applyEditBlock(doc, block('- Built internal tools', '- One')))
        expect(next).toContain('- One  \n- Led a team of four')
    })

    it('finds multi-line text in a document with Windows line ends', () => {
        const doc = DOC.replace(/\n/g, '\r\n')
        const next = textOf(
            applyEditBlock(doc, block('- Built internal tools\n- Led a team of four', '- One')),
        )
        expect(next).toBe(doc.replace('- Built internal tools\r\n- Led a team of four', '- One'))
    })

    it('prefers an exact match over one that ignores line-ending spaces', () => {
        const doc = DOC.replace('- Led a team of four', '- Same \n- Other\n- Same\n- Other')
        expect(textOf(applyEditBlock(doc, block('- Same\n- Other', '- x')))).toContain(
            '- Same \n- Other\n- x\n',
        )
    })

    it('refuses a find that only matches more than once ignoring line-ending spaces', () => {
        const doc = DOC.replace('- Led a team of four', '- Same \n- Other\n- Same  \n- Other')
        expect(errorOf(applyEditBlock(doc, block('- Same\n- Other', '- x')))).toMatch(
            /more than once/,
        )
    })

    it('does not ignore spaces that start a line, which nest a markdown list', () => {
        const doc = DOC.replace('- Led a team of four', '  - Led a team of four')
        const result = applyEditBlock(
            doc,
            block('- Built internal tools\n- Led a team of four', 'x'),
        )
        expect(errorOf(result)).toContain('is not in the document')
    })

    it('shows the model the closest lines when the find is not in the document', () => {
        const result = applyEditBlock(
            DOC,
            block('- Built external tools\n- Led a team of five', 'x'),
        )
        expect(hintOf(result)).toBe(
            'The closest text in the document is:\n\n<closest>\n- Built internal tools\n- Led a team of four\n</closest>',
        )
        // The reason the user may see holds none of the document.
        expect(errorOf(result)).not.toContain('internal')
    })

    it('gives no closest lines when nothing in the document is like the find', () => {
        const result = applyEditBlock(DOC, block('Zebra quartz xylophone', 'x'))
        expect(errorOf(result)).toContain('is not in the document')
        expect(hintOf(result)).toBeNull()
    })

    it('refuses a find that is in the document more than once', () => {
        const result = applyEditBlock(
            `${DOC}- Built internal tools\n`,
            block('internal tools', 'x'),
        )
        expect(errorOf(result)).toContain('more than once')
    })

    it('names a long find by the start of its first line', () => {
        const find = `${'a'.repeat(100)}\nsecond line`
        expect(errorOf(applyEditBlock(DOC, block(find, 'x')))).toContain(`"${'a'.repeat(80)}…"`)
    })

    it('refuses an empty find on a document that has text', () => {
        expect(errorOf(applyEditBlock(DOC, block('', 'x')))).toBe(
            'An <edit> block has an empty <find>.',
        )
    })

    it('takes an empty find as the first text of an empty document', () => {
        expect(textOf(applyEditBlock(' \n', block('', '# Ann Lee')))).toBe('# Ann Lee')
    })

    it.each([
        ['no tags', 'just some text'],
        ['no replace part', '<find>\n- Built internal tools\n</find>'],
        [
            'the parts out of order',
            '<replace>\nx\n</replace><find>\n- Built internal tools\n</find>',
        ],
        ['text between the parts', '<find>\na\n</find> and <replace>\nb\n</replace>'],
    ])('refuses a block with %s', (_name, body) => {
        expect(errorOf(applyEditBlock(DOC, body))).toBe(
            'An <edit> block needs a <find> or a <section> part followed by a <replace> part.',
        )
    })

    it("refuses an edit that changes the settings block's id", () => {
        const result = applyEditBlock(
            DOC,
            block('id: 11111111-1111-4111-8111-111111111111', 'id: other'),
        )
        expect(errorOf(result)).toContain("changes the settings block's id")
    })

    it('refuses an edit that breaks the front matter, which loses the id', () => {
        const result = applyEditBlock(DOC, block('name: Ann Lee', 'name: [Ann'))
        expect(errorOf(result)).toContain("changes the settings block's id")
    })

    it('allows other front matter edits', () => {
        const next = textOf(applyEditBlock(DOC, block('name: Ann Lee', 'name: Anna Lee')))
        expect(next).toContain('name: Anna Lee')
    })
})

describe('closestLines', () => {
    it('returns as many lines as the find has, from the best place', () => {
        expect(closestLines(JOBS, '- Built internal tool\n- Led a team of 4')).toBe(
            '- Built internal tools\n- Led a team of four',
        )
    })

    it('finds a line that differs only in its quotes and spacing', () => {
        expect(closestLines('a\n- Ann’s   team \nb', "- Ann's team")).toBe('- Ann’s   team')
    })

    it('is null for an empty document', () => {
        expect(closestLines('', '- Built internal tools')).toBeNull()
    })

    it('still lines up when the find dropped a line', () => {
        const doc = '- Alpha one\n- Bravo two\n- Charlie three\n- Delta four\n- Echo five'
        expect(closestLines(doc, '- Alpha one\n- Charlie three\n- Delta four\n- Echo five')).toBe(
            doc,
        )
    })

    it('does not count blank lines as a likeness', () => {
        const doc = '- Alpha one\n\n\n\n- Bravo two\n'
        expect(closestLines(doc, 'Zebra quartz\n\n\n\nXylophone')).toBeNull()
    })

    it('spans the blank lines between the lines it found', () => {
        expect(closestLines('x\n- Alpha one\n\n- Bravo two\ny', '- Alpha 1\n- Bravo 2')).toBe(
            '- Alpha one\n\n- Bravo two',
        )
    })
})

describe('line ends', () => {
    const CRLF = JOBS.replace(/\n/g, '\r\n')

    it('writes a find edit into a Windows document with its line ends', () => {
        const next = textOf(applyEditBlock(CRLF, block('- Wrote reports', '- One\n- Two')))
        expect(next).toBe(CRLF.replace('- Wrote reports', '- One\r\n- Two'))
    })

    it('writes a section edit into a Windows document with its line ends', () => {
        const next = textOf(applyEditBlock(CRLF, section('## Education', '## Education\n\nNone.')))
        expect(next).toBe(CRLF.replace('### BSc | State University', 'None.'))
    })
})

describe('where a section ends', () => {
    const edit = (doc: string) => textOf(applyEditBlock(doc, section('## One', '## One\n\nNew.')))

    it.each([
        ['a page break', '\\newpage'],
        ['a page break by its other name', '\\pagebreak'],
        ['a rule', '---'],
    ])('keeps %s before the next section', (_name, divider) => {
        const next = edit(`## One\n\nOld.\n\n${divider}\n\n## Two\n`)
        expect(next).toBe(`## One\n\nNew.\n\n${divider}\n\n## Two\n`)
    })

    it.each([
        ['a longer fence that holds a shorter one', '````\n```\n## Two\n```\n````'],
        ['a tilde fence', '~~~\n## Two\n~~~'],
        ['code indented four spaces', '    ## Two'],
    ])('reads no heading in %s', (_name, code) => {
        expect(edit(`## One\n\n${code}\n\n## Three\n`)).toBe('## One\n\nNew.\n\n## Three\n')
    })
})

describe('a section edit (sc-645)', () => {
    const NEW_JOB = '### Engineer | Acme | 2021 - 2024\n\n- Built a triage tool'

    it('replaces the heading and everything under it, up to the next heading of its level', () => {
        const next = textOf(
            applyEditBlock(JOBS, section('### Engineer | Acme | 2021 - 2024', NEW_JOB)),
        )
        expect(next).toBe(
            JOBS.replace('- Built internal tools\n- Led a team of four', '- Built a triage tool'),
        )
    })

    it('takes the smaller headings under a section with it', () => {
        const next = textOf(
            applyEditBlock(JOBS, section('## Experience', '## Experience\n\nNone.')),
        )
        expect(next).toContain('# Ann Lee\n\n## Experience\n\nNone.\n\n## Education\n')
        expect(next).not.toContain('Acme')
    })

    it('replaces through the end of the document for the last section', () => {
        const next = textOf(
            applyEditBlock(
                JOBS,
                section('### BSc | State University', '### MSc | State University'),
            ),
        )
        expect(next.endsWith('## Education\n\n### MSc | State University\n')).toBe(true)
    })

    it('removes the section, and the gap under it, when the replacement is empty', () => {
        const next = textOf(applyEditBlock(JOBS, section('### Engineer | Acme | 2021 - 2024', '')))
        expect(next).toContain('## Experience\n\n### Analyst | Globex | 2018 - 2021\n')
    })

    it('matches a heading whose quotes, dashes and spacing differ', () => {
        const doc = JOBS.replace('2021 - 2024', '2021 – 2024')
        const next = textOf(
            applyEditBlock(doc, section('###  Engineer | Acme | 2021 - 2024 ', NEW_JOB)),
        )
        expect(next).toContain('- Built a triage tool\n\n### Analyst')
    })

    it('reads no heading in the settings block or in fenced typst', () => {
        const doc = JOBS.replace('- Wrote reports', '```{=typst}\n## Experience\n```')
        const next = textOf(applyEditBlock(doc, section('## Experience', '## Experience\n\nNone.')))
        expect(next).toContain('# Experience\nname: Ann Lee')
        expect(next).toContain('## Experience\n\nNone.\n\n## Education')
    })

    it('refuses a heading that is not in the document, and lists the ones that are', () => {
        const result = applyEditBlock(JOBS, section('### Engineer | Initech', NEW_JOB))
        expect(errorOf(result)).toBe(
            'The <section> heading "### Engineer | Initech" is not in the document. It must match a heading line exactly.',
        )
        expect(hintOf(result)).toContain(
            '<headings>\n# Ann Lee\n## Experience\n### Engineer | Acme | 2021 - 2024\n',
        )
    })

    it('refuses a heading that is in the document more than once', () => {
        const result = applyEditBlock(`${JOBS}\n## Experience\n`, section('## Experience', 'x'))
        expect(errorOf(result)).toContain('more than once. Use a <find>')
    })

    it.each([
        ['text that is not a heading', '- Built internal tools'],
        ['more than one line', '## Experience\n### Engineer | Acme | 2021 - 2024'],
        ['nothing', ''],
    ])('refuses a section naming %s', (_name, heading) => {
        expect(errorOf(applyEditBlock(JOBS, section(heading, 'x')))).toBe(
            'A <section> must hold one heading line of the document, such as "### Title | Company".',
        )
    })

    it("refuses a section edit that changes the settings block's id", () => {
        const result = applyEditBlock('# Ann\n', section('# Ann', '---\nid: other\n---\n'))
        expect(errorOf(result)).toContain("changes the settings block's id")
    })

    it('is not read in a style edit, which has no headings', () => {
        expect(errorOf(applyStyleEditBlock('= Title\n', section('# Title', 'x')))).toBe(
            'An <style-edit> block needs a <find> part followed by a <replace> part.',
        )
    })
})

describe('a find of only a heading (sc-530)', () => {
    const HEADING = '### Engineer | Acme | 2021 - 2024'

    it('refuses one whose replacement writes lines under the heading, pointing at <section>', () => {
        const result = applyEditBlock(JOBS, block(HEADING, `${HEADING}\n\n- Built a triage tool`))
        expect(errorOf(result)).toBe(
            'The <find> text "### Engineer | Acme | 2021 - 2024" is only a heading, so the lines under it would stay below your replacement. ' +
                'To rewrite or remove the whole section, name the heading in a <section> instead of a <find>. ' +
                'To add a line under the heading, include the line below it in <find>.',
        )
    })

    it('refuses one whose replacement is a new heading with lines under it', () => {
        const result = applyEditBlock(JOBS, block(HEADING, '### Lead | Acme\n\n- Ran the team'))
        expect(errorOf(result)).toContain('is only a heading')
    })

    it.each([
        ['renames the heading', '### Lead Engineer | Acme | 2021 - 2024'],
        ['turns the heading into text', '**Engineer, Acme**'],
        ['puts an entry above it', `### Lead | Initech\n\n- Ran the team\n\n${HEADING}`],
        ['removes the heading', ''],
    ])('applies one that %s, which the old lines rightly follow', (_name, replace) => {
        const next = textOf(applyEditBlock(JOBS, block(HEADING, replace)))
        expect(next).toBe(JOBS.replace(HEADING, replace))
    })

    it('applies a find that holds the heading and the line below it', () => {
        const find = `${HEADING}\n\n- Built internal tools`
        const replace = `${HEADING}\n\n- Ran support\n- Built internal tools`
        expect(textOf(applyEditBlock(JOBS, block(find, replace)))).toBe(JOBS.replace(find, replace))
    })

    it('leaves a heading-like line in fenced typst to the usual find', () => {
        const doc = JOBS.replace('- Wrote reports', '```{=typst}\n## Notes\n```')
        const next = textOf(applyEditBlock(doc, block('## Notes', '## Notes\nmore')))
        expect(next).toContain('## Notes\nmore\n```')
    })

    it('leaves a section edit of the same heading alone', () => {
        const next = textOf(
            applyEditBlock(JOBS, section(HEADING, `${HEADING}\n\n- Built a triage tool`)),
        )
        expect(next).toContain(`${HEADING}\n\n- Built a triage tool\n\n### Analyst`)
        expect(next).not.toContain('Led a team')
    })
})

describe('applyStyleEditBlock', () => {
    const STYLE = '#set page(margin: 1in)\n#set text(size: 11pt)\n'

    it('makes the change on the style', () => {
        const result = applyStyleEditBlock(
            STYLE,
            block('#set text(size: 11pt)', '#set text(size: 10pt)'),
        )
        expect(result).toEqual({ text: '#set page(margin: 1in)\n#set text(size: 10pt)\n' })
    })

    it('names the style, not the document, when the find text is missing', () => {
        const result = applyStyleEditBlock(STYLE, block('#set par(leading: 1em)', 'x'))
        expect(errorOf(result)).toContain('is not in the style. It must match the style exactly.')
    })

    it('refuses an edit that makes the style larger than a save allows', () => {
        const result = applyStyleEditBlock(
            STYLE,
            block('#set page(margin: 1in)', 'x'.repeat(256 * 1024)),
        )
        expect(errorOf(result)).toBe('The edit makes the style too long.')
    })
})
