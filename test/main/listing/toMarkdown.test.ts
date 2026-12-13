// Descriptions are stored as this output, and shown and sent to the AI as it.
// Input goes through cleanHtml first, as it does in readListing, so these are
// the shapes the converter really sees.
import { describe, expect, it } from 'vitest'
import { htmlToMarkdown } from '../../../src/main/listing/toMarkdown'
import { cleanHtml, parseHtml } from '../../../src/main/listing/trimListingHtml'

const BASE = 'https://jobs.example.com/acme/1'
const md = (html: string) => htmlToMarkdown(cleanHtml(parseHtml(html), BASE))

describe('headings', () => {
    it.each([1, 2, 3, 4, 5, 6])('h%i takes that many #', (level) => {
        expect(md(`<h${level}>About</h${level}>`)).toBe(`${'#'.repeat(level)} About`)
    })

    it('drops emphasis inside, since the heading already sets it apart', () => {
        expect(md('<h1><strong>About</strong> <em>Ramp</em></h1>')).toBe('# About Ramp')
    })

    it('escapes a trailing # that would read as a closing sequence', () => {
        expect(md('<h2>Learn C #</h2>')).toBe('## Learn C \\#')
        expect(md('<h2>#1 team</h2>')).toBe('## #1 team')
    })
})

describe('paragraphs and breaks', () => {
    it('separates paragraphs with a blank line', () => {
        expect(md('<p>One</p><p>Two</p>')).toBe('One\n\nTwo')
    })

    it('turns a <br> into a newline and two into a new paragraph', () => {
        expect(md('<p>One<br>Two<br><br>Three</p>')).toBe('One\nTwo\n\nThree')
    })

    it('keeps text from separate divs on separate lines', () => {
        expect(md('<div>Requirements:</div><div>5 years</div>')).toBe('Requirements:\n5 years')
    })

    it('makes a paragraph of loose text between blocks', () => {
        expect(md('Intro<ul><li>Item</li></ul>Outro')).toBe('Intro\n\n- Item\n\nOutro')
    })

    it('reads <pre> as prose, its whitespace already collapsed', () => {
        expect(md('<pre>wrapped    text\n  here</pre>')).toBe('wrapped text here')
    })
})

describe('blockquote', () => {
    it('prefixes every line, with a bare > between paragraphs', () => {
        expect(md('<blockquote><p>One</p><p>Two</p></blockquote>')).toBe('> One\n>\n> Two')
    })
})

describe('lists', () => {
    it('marks unordered and ordered items', () => {
        expect(md('<ul><li>A</li><li>B</li></ul>')).toBe('- A\n- B')
        expect(md('<ol><li>A</li><li>B</li></ol>')).toBe('1. A\n2. B')
    })

    it('keeps a nested list tight under its item text', () => {
        expect(md('<ul><li>A<ul><li>A1</li><li>A2</li></ul></li><li>B</li></ul>')).toBe(
            '- A\n  - A1\n  - A2\n- B',
        )
    })

    it('attaches a list written straight inside a list to the item before it', () => {
        expect(md('<ul><li>A</li><ul><li>A1</li></ul><li>B</li></ul>')).toBe('- A\n  - A1\n- B')
    })

    it('indents continuation lines to the marker width', () => {
        expect(md('<ol><li>First<br>more</li></ol>')).toBe('1. First\n   more')
        expect(md('<ul><li><p>One</p><p>Two</p></li></ul>')).toBe('- One\n\n  Two')
    })
})

describe('emphasis', () => {
    it('marks bold and italic', () => {
        expect(md('<p><strong>a</strong> <b>b</b> <em>c</em> <i>d</i></p>')).toBe(
            '**a** **b** *c* *d*',
        )
    })

    it('moves whitespace outside the markers', () => {
        expect(md('<p>Pay: <strong>$100k </strong>and<em> bonus</em></p>')).toBe(
            'Pay: **$100k** and *bonus*',
        )
    })

    // Straight to the converter: cleanHtml drops an empty tag before it gets here.
    it('drops emphasis around nothing', () => {
        expect(htmlToMarkdown('<p>a<strong> </strong>b</p>')).toBe('a b')
    })
})

describe('links', () => {
    it('writes text and href, escaping parentheses in the href', () => {
        expect(md('<p><a href="/apply">Apply</a></p>')).toBe(
            '[Apply](https://jobs.example.com/apply)',
        )
        expect(md('<a href="https://x.com/a_(b)">Wiki</a>')).toBe('[Wiki](https://x.com/a_\\(b\\))')
    })

    it('moves whitespace outside the brackets', () => {
        expect(md('<p>Click<a href="https://x.com/"> here </a>now</p>')).toBe(
            'Click [here](https://x.com/) now',
        )
    })

    it('autolinks text that is the address itself', () => {
        expect(md('<a href="https://x.com/jobs">https://x.com/jobs</a>')).toBe(
            '<https://x.com/jobs>',
        )
        expect(md('<a href="mailto:jobs@x.com">jobs@x.com</a>')).toBe('<jobs@x.com>')
    })
})

describe('tables', () => {
    it('writes a table with a header row as GFM', () => {
        expect(
            md(
                '<table><thead><tr><th>Level</th><th>Pay</th></tr></thead>' +
                    '<tbody><tr><td>L3</td><td>$92k</td></tr></tbody></table>',
            ),
        ).toBe('| Level | Pay |\n| --- | --- |\n| L3 | $92k |')
    })

    it('pads short rows, keeps empty cells, escapes pipes and breaks cells with <br>', () => {
        expect(
            md(
                '<table><tr><th>A</th><th>B</th><th>C</th></tr>' +
                    '<tr><td>x | y</td><td></td></tr><tr><td>one<br>two</td><td>z</td><td>w</td></tr></table>',
            ),
        ).toBe('| A | B | C |\n| --- | --- | --- |\n| x \\| y |  |  |\n| one<br>two | z | w |')
    })

    it('drops emphasis in header cells, which render bold already', () => {
        expect(
            md(
                '<table><tr><th><b>A</b></th><th>B</th></tr><tr><td><b>1</b></td><td>2</td></tr></table>',
            ),
        ).toBe('| A | B |\n| --- | --- |\n| **1** | 2 |')
    })

    it('unwraps a single-column table as layout', () => {
        expect(md('<table><tr><td>One</td></tr><tr><td>Two</td></tr></table>')).toBe('One\n\nTwo')
    })

    it('unwraps a table with blocks in a cell as layout', () => {
        expect(
            md('<table><tr><td><p>Side</p></td><td><ul><li>Main</li></ul></td></tr></table>'),
        ).toBe('Side\n\n- Main')
    })
})

describe('definition lists', () => {
    it('bolds the term and puts the definition on the next line', () => {
        expect(md('<dl><dt>Location</dt><dd>NYC</dd><dt>Team</dt><dd>Infra</dd></dl>')).toBe(
            '**Location**\nNYC\n\n**Team**\nInfra',
        )
    })

    it('keeps a definition with a list together under its term', () => {
        expect(md('<dl><dt>Stack</dt><dd>Mostly<ul><li>Go</li></ul></dd></dl>')).toBe(
            '**Stack**\nMostly\n- Go',
        )
    })

    it('gives a second definition of a term its own paragraph', () => {
        expect(md('<dl><dt>Hours</dt><dd>Flexible</dd><dd>Core 10-3</dd></dl>')).toBe(
            '**Hours**\nFlexible\n\nCore 10-3',
        )
    })
})

describe('escaping', () => {
    it('escapes inline markdown characters anywhere in the text', () => {
        expect(md('<p>snake_case *star* `tick` [x] 1 &lt; 2 ~5 yrs back\\slash</p>')).toBe(
            'snake\\_case \\*star\\* \\`tick\\` \\[x\\] 1 \\< 2 \\~5 yrs back\\\\slash',
        )
    })

    it('keeps literal entity text from being decoded again', () => {
        expect(md('<p>&amp;copy; &amp; more</p>')).toBe('\\&copy; & more')
    })

    it.each(['# hash', '> quote', '- dash', '+ plus', '=== rule', '1. one', '2024) two'])(
        'escapes %j at the start of a line',
        (line) => {
            const out = md(`<p>Intro<br>${line}</p>`)!
            expect(out.split('\n')[1]).toMatch(/^\d*\\/)
        },
    )

    it('leaves the same characters alone mid-line', () => {
        expect(md('<p>C# - 1. a + b > c = d</p>')).toBe('C# - 1. a + b > c = d')
    })
})

describe('empty input', () => {
    it.each([null, '', '   ', '<p> </p>'])('reads %j as null', (html) => {
        expect(htmlToMarkdown(html)).toBeNull()
    })
})
