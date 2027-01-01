// Front matter: what a document's id and kind read as, and adding an id
// without disturbing a block the user wrote.
import { describe, expect, it } from 'vitest'
import {
    documentsById,
    frontMatterLines,
    isMarkdownName,
    newDocumentContent,
    parseFrontMatter,
    templateName,
    templatesOf,
    withoutMarkdownExtension,
    withDocumentId,
    withFrontMatterEntries,
    withFrontMatterKey,
    withMarkdownExtension,
    type DocumentEntry,
    type DocumentKind,
    type TemplateRole,
} from '../../src/shared/documents'

const ID = '11111111-2222-3333-4444-555555555555'

describe('parseFrontMatter', () => {
    it('reads id and kind from a block', () => {
        const front = parseFrontMatter('---\nid: abc\nkind: cover-letter\n---\n\n# Hi')
        expect(front).toMatchObject({ present: true, error: null, id: 'abc', kind: 'cover-letter' })
    })

    it('reads a file without a block as a resume with no id', () => {
        expect(parseFrontMatter('# Jane Doe\n\n---\n')).toMatchObject({
            present: false,
            id: null,
            kind: 'resume',
        })
    })

    it('gives the same object for the same block, so an edit below it changes nothing downstream', () => {
        const block = '---\nid: abc\nlinks:\n  - a.example\n---\n'
        const front = parseFrontMatter(`${block}\n# Hi`)
        expect(parseFrontMatter(`${block}\n# Hi there`)).toBe(front)
        expect(parseFrontMatter(`${block}\n# Hi`)).toBe(front)
        expect(parseFrontMatter('# Hi')).toBe(parseFrontMatter('# Hi there'))
    })

    it('refuses a write to what it hands back, since every caller shares it', () => {
        const front = parseFrontMatter('---\nid: abc\nlinks:\n  - b.example\n  - a.example\n---\n')
        const data = front.data as { id: string; links: string[] }
        expect(() => (data.id = 'other')).toThrow(TypeError)
        expect(() => data.links.sort()).toThrow(TypeError)
        expect(() => Object.assign(front, { id: 'other' })).toThrow(TypeError)
        expect(() => Object.assign(parseFrontMatter('# Hi'), { id: 'other' })).toThrow(TypeError)
        expect(
            parseFrontMatter('---\nid: abc\nlinks:\n  - b.example\n  - a.example\n---\n'),
        ).toEqual({ ...front, id: 'abc', data: { id: 'abc', links: ['b.example', 'a.example'] } })
    })

    it('reads a block holding a `!!binary` value, whose bytes cannot be frozen', () => {
        const front = parseFrontMatter('---\nid: abc\nphoto: !!binary aGVsbG8=\n---\n')
        expect(front).toMatchObject({ id: 'abc', error: null })
        expect(() => Object.assign(front.data!, { id: 'other' })).toThrow(TypeError)
    })

    it('reads a changed block again', () => {
        const front = parseFrontMatter('---\nid: abc\n---\n# Hi')
        const next = parseFrontMatter('---\nid: abd\n---\n# Hi')
        expect(next).not.toBe(front)
        expect([front.id, next.id]).toEqual(['abc', 'abd'])
    })

    it('still reads a block right after many others were read', () => {
        const first = parseFrontMatter('---\nid: first\n---\n')
        for (let i = 0; i < 40; i++) parseFrontMatter(`---\nid: other-${i}\n---\n`)
        expect(parseFrontMatter('---\nid: first\n---\n')).toEqual(first)
    })

    it('reads an unknown kind as a resume', () => {
        expect(parseFrontMatter('---\nkind: poem\n---\n').kind).toBe('resume')
    })

    it('reads an empty block, CRLF line ends and a BOM', () => {
        expect(parseFrontMatter('---\n---\n').present).toBe(true)
        expect(parseFrontMatter('\uFEFF---\r\nid: x\r\n---\r\nbody').id).toBe('x')
    })

    it('reports invalid YAML instead of throwing', () => {
        const front = parseFrontMatter('---\nid: [unclosed\n---\n')
        expect(front.present).toBe(true)
        expect(front.error).toEqual(expect.any(String))
        expect(front.error).not.toContain('\n')
        expect(front.id).toBeNull()
    })

    it("gives a YAML error's line in the file", () => {
        expect(parseFrontMatter('---\nid: a\nkind: : x\n---\n').errorLine).toBe(3)
        expect(parseFrontMatter('---\ntitle: [bad\n---\nbody').errorLine).toBe(2)
    })

    it('ignores an id that is not text', () => {
        expect(parseFrontMatter('---\nid: 12\n---\n').id).toBeNull()
    })
})

describe('frontMatterLines', () => {
    it('spans the opening and closing fences', () => {
        expect(frontMatterLines('---\nid: a\nkind: resume\n---\n\n# Jane\n')).toEqual({
            start: 1,
            end: 4,
        })
    })

    it('handles CRLF and an empty block', () => {
        expect(frontMatterLines('---\r\n---\r\nbody')).toEqual({ start: 1, end: 2 })
    })

    it('is null without a block', () => {
        expect(frontMatterLines('# Jane\n---\nx: 1\n---\n')).toBeNull()
    })
})

describe('withDocumentId', () => {
    it('adds a block with id and kind to a file without one', () => {
        const out = withDocumentId('# Jane', ID)
        expect(out).toBe(newDocumentContent(ID, 'resume') + '# Jane')
        expect(parseFrontMatter(out)).toMatchObject({ id: ID, kind: 'resume' })
    })

    it('adds the id to a block that lacks one and keeps the rest as written', () => {
        const content = '---\n# my note\nkind: cover-letter\n---\nbody'
        const out = withDocumentId(content, ID)
        expect(out).toBe(`---\nid: ${ID}\n# my note\nkind: cover-letter\n---\nbody`)
    })

    it('keeps CRLF line ends', () => {
        expect(withDocumentId('---\r\nkind: resume\r\n---\r\n', ID)).toBe(
            `---\r\nid: ${ID}\r\nkind: resume\r\n---\r\n`,
        )
    })

    it('leaves a file that already has an id alone', () => {
        const content = '---\nid: keep\n---\n'
        expect(withDocumentId(content, ID)).toBe(content)
    })

    it('leaves invalid YAML, a non-mapping block and an unusable id alone', () => {
        for (const content of ['---\nid: [x\n---\n', '---\n- a\n- b\n---\n', '---\nid: 12\n---\n'])
            expect(withDocumentId(content, ID)).toBe(content)
    })
})

describe('template role', () => {
    it('is `template: default` or `template: true`', () => {
        expect(parseFrontMatter('---\ntemplate: default\n---\n').template).toBe('default')
        expect(parseFrontMatter('---\ntemplate: true\n---\n').template).toBe('template')
        expect(parseFrontMatter('---\ntemplate: "true"\n---\n').template).toBe(null)
        expect(parseFrontMatter('---\nmaster: true\n---\n').template).toBe(null)
        expect(parseFrontMatter('no block').template).toBe(null)
    })

    it('reads `template-name`, trimmed, ignoring blanks and non-strings', () => {
        expect(parseFrontMatter('---\ntemplate-name: " Backend "\n---\n').templateName).toBe(
            'Backend',
        )
        expect(parseFrontMatter('---\ntemplate-name: ""\n---\n').templateName).toBe(null)
        expect(parseFrontMatter('---\ntemplate-name: 3\n---\n').templateName).toBe(null)
    })
})

describe('templatesOf', () => {
    const entry = (
        path: string,
        template: TemplateRole,
        kind: DocumentKind = 'resume',
        type: DocumentEntry['type'] = 'document',
    ): DocumentEntry => ({
        path,
        name: path,
        type,
        id: path,
        kind,
        template,
        templateName: null,
        modified: new Date(0),
    })
    const paths = (list: DocumentEntry[]) => list.map((e) => e.path)

    it('puts the default first and keeps the rest in list order', () => {
        const entries = [
            entry('a.md', 'template'),
            entry('b.md', null),
            entry('c.md', 'default'),
            entry('d.md', 'template'),
            entry('e.md', 'default', 'cover-letter'),
        ]
        expect(paths(templatesOf(entries, 'resume'))).toEqual(['c.md', 'a.md', 'd.md'])
        expect(paths(templatesOf(entries, 'cover-letter'))).toEqual(['e.md'])
    })

    it('treats the first template as the default when none is flagged', () => {
        const entries = [entry('a.md', 'template'), entry('b.md', 'template')]
        expect(paths(templatesOf(entries, 'resume'))).toEqual(['a.md', 'b.md'])
    })

    it('takes the first of several defaults', () => {
        const entries = [
            entry('a.md', 'template'),
            entry('b.md', 'default'),
            entry('c.md', 'default'),
        ]
        expect(paths(templatesOf(entries, 'resume'))).toEqual(['b.md', 'a.md', 'c.md'])
    })

    it('is empty with no templates of the kind', () => {
        expect(templatesOf([entry('a.md', null)], 'resume')).toEqual([])
    })

    it('never counts a loose markdown file, whatever its front matter says', () => {
        expect(templatesOf([entry('a.md', 'default', 'resume', 'markdown')], 'resume')).toEqual([])
    })
})

describe('documentsById', () => {
    const entry = (path: string, id: string | null, type = 'document') => ({ path, id, type })

    it('gives a shared id to the first document in list order', () => {
        const first = entry('b', 'doc-1')
        const byId = documentsById([
            first,
            entry('a', 'doc-1'),
            entry('c', 'doc-2'),
            entry('d', null),
        ])
        expect([...byId.entries()]).toEqual([
            ['doc-1', first],
            ['doc-2', entry('c', 'doc-2')],
        ])
    })

    it('leaves out a loose markdown file with an id, even listed first', () => {
        const doc = entry('Resume', 'doc-1')
        expect(documentsById([entry('loose.md', 'doc-1', 'markdown'), doc]).get('doc-1')).toBe(doc)
    })
})

describe('templateName', () => {
    it("is `template-name`, else the document folder's name", () => {
        expect(templateName({ name: 'Backend', templateName: 'Backend IC' })).toBe('Backend IC')
        expect(templateName({ name: 'Classic Resume', templateName: null })).toBe('Classic Resume')
    })
})

describe('withFrontMatterKey', () => {
    const doc = '---\nid: a # mine\ntemplate: true\nname: Jane\n---\n\nBody\n'

    it("replaces only the key's line", () => {
        expect(withFrontMatterKey(doc, 'id', 'b')).toBe(
            '---\nid: b\ntemplate: true\nname: Jane\n---\n\nBody\n',
        )
    })

    it("removes the key's line", () => {
        expect(withFrontMatterKey(doc, 'template', null)).toBe(
            '---\nid: a # mine\nname: Jane\n---\n\nBody\n',
        )
    })

    it('adds a missing key after the opening fence, or a block without one', () => {
        expect(withFrontMatterKey('---\r\nid: a\r\n---\r\n', 'template', 'true')).toBe(
            '---\r\ntemplate: true\r\nid: a\r\n---\r\n',
        )
        expect(withFrontMatterKey('Body', 'template', 'true')).toBe(
            '---\ntemplate: true\n---\n\nBody',
        )
    })

    it('leaves content alone when removing a key that is not there', () => {
        expect(withFrontMatterKey('---\nid: a\n---\n', 'template', null)).toBe('---\nid: a\n---\n')
        expect(withFrontMatterKey('Body', 'template', null)).toBe('Body')
    })

    it('ignores the key in the body and in nested mappings', () => {
        const nested = '---\nmeta:\n  template: true\n---\ntemplate: x\n'
        expect(withFrontMatterKey(nested, 'template', 'true')).toBe(
            '---\ntemplate: true\nmeta:\n  template: true\n---\ntemplate: x\n',
        )
    })

    it('refuses invalid YAML, a non-mapping block and a value over several lines', () => {
        expect(withFrontMatterKey('---\n: : :\n---\n', 'id', 'b')).toBeNull()
        expect(withFrontMatterKey('---\n- a\n---\n', 'id', 'b')).toBeNull()
        expect(withFrontMatterKey('---\nid: |\n  a\n---\n', 'id', 'b')).toBeNull()
        expect(withFrontMatterKey('---\nid:\n  - a\n---\n', 'id', 'b')).toBeNull()
    })

    it("replaces a quoted key's line, keeping its quotes", () => {
        expect(withFrontMatterKey('---\n"name": Jane\nid: a\n---\n', 'name', 'Joe')).toBe(
            '---\n"name": Joe\nid: a\n---\n',
        )
        expect(withFrontMatterKey("---\n'name' : Jane\n---\n", 'name', 'Joe')).toBe(
            "---\n'name' : Joe\n---\n",
        )
    })

    it('matches a quoted key that needs its quotes', () => {
        expect(withFrontMatterKey('---\n"a: b": 1\n---\n', 'a: b', '2')).toBe(
            '---\n"a: b": 2\n---\n',
        )
        expect(withFrontMatterKey("---\n'it''s': 1\n---\n", "it's", '2')).toBe(
            "---\n'it''s': 2\n---\n",
        )
        expect(withFrontMatterKey('---\n"say \\"hi\\"": 1\n---\n', 'say "hi"', '2')).toBe(
            '---\n"say \\"hi\\"": 2\n---\n',
        )
    })

    it('matches a plain key starting with -, ? or :', () => {
        for (const key of ['-foo', '?foo', ':foo'])
            expect(withFrontMatterKey(`---\n${key}: 1\n---\n`, key, '2')).toBe(
                `---\n${key}: 2\n---\n`,
            )
    })

    it("removes a quoted key's line", () => {
        expect(withFrontMatterKey("---\nid: a\n'template': true\n---\n", 'template', null)).toBe(
            '---\nid: a\n---\n',
        )
    })
})

describe('withFrontMatterEntries', () => {
    const links: [string, string[]] = ['links', ['links:', '  - https://a.dev']]

    it("replaces a key's whole entry, including its list, and keeps the rest", () => {
        const doc = '---\nid: a\nlinks:\n- old\n- also old\n# note\nname: Old\n---\n\nBody\n'
        expect(withFrontMatterEntries(doc, [['name', ['name: Jane']], links])).toBe(
            '---\nid: a\nlinks:\n  - https://a.dev\n# note\nname: Jane\n---\n\nBody\n',
        )
    })

    it('adds missing keys at the end of the block, or a block without one', () => {
        expect(withFrontMatterEntries('---\r\nid: a\r\n---\r\n', [links])).toBe(
            '---\r\nid: a\r\nlinks:\r\n  - https://a.dev\r\n---\r\n',
        )
        expect(withFrontMatterEntries('---\n---\nBody', [['name', ['name: Jane']]])).toBe(
            '---\nname: Jane\n---\nBody',
        )
        expect(withFrontMatterEntries('Body', [['name', ['name: Jane']]])).toBe(
            '---\nname: Jane\n---\n\nBody',
        )
    })

    it('refuses invalid YAML and a non-mapping block', () => {
        expect(withFrontMatterEntries('---\n: : :\n---\n', [links])).toBeNull()
        expect(withFrontMatterEntries('---\n- a\n---\n', [links])).toBeNull()
    })

    it("replaces a quoted key's entry, keeping its quotes", () => {
        const doc = '---\n"name": Old\n\'links\':\n  - old\nid: a\n---\n'
        expect(withFrontMatterEntries(doc, [['name', ['name: Jane']], links])).toBe(
            '---\n"name": Jane\n\'links\':\n  - https://a.dev\nid: a\n---\n',
        )
        expect(withFrontMatterEntries('---\n"a: b": 1\n---\n', [['a: b', ['"a: b": 2']]])).toBe(
            '---\n"a: b": 2\n---\n',
        )
    })

    it("removes a quoted key's entry", () => {
        const doc = '---\nid: a\n\'links\':\n  - old\n"name": Jane\n---\n'
        expect(
            withFrontMatterEntries(doc, [
                ['links', []],
                ['name', []],
            ]),
        ).toBe('---\nid: a\n---\n')
    })
})

describe('markdown names', () => {
    it('knows .md and .markdown in any case', () => {
        expect(isMarkdownName('a.MD')).toBe(true)
        expect(isMarkdownName('a.markdown')).toBe(true)
        expect(isMarkdownName('.md')).toBe(false)
        expect(isMarkdownName('a.pdf')).toBe(false)
    })

    it('adds .md only when missing', () => {
        expect(withMarkdownExtension('resume')).toBe('resume.md')
        expect(withMarkdownExtension('resume.md')).toBe('resume.md')
        expect(withMarkdownExtension('v1.2')).toBe('v1.2.md')
    })

    it('takes a markdown extension off, in any case', () => {
        expect(withoutMarkdownExtension('old idea.md')).toBe('old idea')
        expect(withoutMarkdownExtension('Lead.MARKDOWN')).toBe('Lead')
        expect(withoutMarkdownExtension('v1.2')).toBe('v1.2')
    })
})
