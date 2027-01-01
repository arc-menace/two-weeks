// renderMarkdown turns user text, and later model output, into HTML that is
// bound into a renderer which has window.api. These cases hold the line
// between ordinary markdown, which must survive, and anything that can run
// script or navigate the app window, which must not. Assertions parse the
// output and inspect the DOM rather than comparing strings, so harmless
// serialisation changes in marked or DOMPurify do not break them.
import { marked } from 'marked'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MEMO_ENTRIES, MEMO_SOURCE_LENGTH, renderMarkdown } from '../../../src/composables/markdown'

function render(source: string): HTMLDivElement {
    const root = document.createElement('div')
    root.innerHTML = renderMarkdown(source)
    return root
}

const ACTIVE_TAGS = [
    'script',
    'iframe',
    'frame',
    'frameset',
    'object',
    'embed',
    'applet',
    'style',
    'link',
    'meta',
    'base',
]
const URL_ATTRS = ['href', 'src', 'xlink:href', 'action', 'formaction', 'data', 'poster']
const DANGEROUS_SCHEME = /^(javascript|vbscript|data):/i

// Browsers drop tabs, newlines and other control characters, and leading
// spaces, inside a scheme, so compare the way a browser would.
const normalised = (value: string) => [...value].filter((ch) => ch.charCodeAt(0) > 32).join('')

/** Everything that could run script or navigate away, as a list of findings. */
function findings(root: Element): string[] {
    const found: string[] = []
    for (const el of root.querySelectorAll('*')) {
        const tag = el.tagName.toLowerCase()
        if (ACTIVE_TAGS.includes(tag)) found.push(`<${tag}>`)
        for (const attr of el.attributes) {
            const name = attr.name.toLowerCase()
            if (name.startsWith('on')) found.push(`${tag} ${name}`)
            if (name === 'srcdoc') found.push(`${tag} srcdoc`)
            if (URL_ATTRS.includes(name) && DANGEROUS_SCHEME.test(normalised(attr.value))) {
                found.push(`${tag} ${name}=${attr.value}`)
            }
        }
    }
    return found
}

describe('script execution', () => {
    it.each([
        ['a script tag', '<script>alert(1)</script>hello'],
        ['a script tag with a src', '<script src="https://evil.example/x.js"></script>'],
        ['an upper-case script tag', '<SCRIPT>alert(1)</SCRIPT>'],
        ['a script tag split by a null-ish comment', '<scr<!-- -->ipt>alert(1)</scr<!-- -->ipt>'],
        ['an img onerror', '<img src=x onerror=alert(1)>'],
        ['an img onerror in mixed case', '<IMG SRC=x OnErRoR=alert(1)>'],
        ['an onclick on a div', '<div onclick="alert(1)">click</div>'],
        ['an onclick on a link', '<a href="https://e.example" onclick="alert(1)">x</a>'],
        ['an onmouseover on a paragraph', '<p onmouseover=alert(1)>hover</p>'],
        ['an onload on an svg', '<svg onload=alert(1)><circle/></svg>'],
        ['a script inside an svg', '<svg><script>alert(1)</script></svg>'],
        [
            'an animate element setting an href',
            '<svg><a><animate attributeName=href values=javascript:alert(1) /><text>x</text></a></svg>',
        ],
        ['an ontoggle on details', '<details open ontoggle=alert(1)>x</details>'],
        ['an onerror on a video source', '<video><source onerror=alert(1)></video>'],
        ['an onfocus with autofocus', '<input autofocus onfocus=alert(1)>'],
        [
            'an onerror inside a link',
            '<a href="https://e.example"><img src=x onerror=alert(1)></a>',
        ],
        ['a style tag', '<style>body{display:none}</style>x'],
        [
            'a mutation-XSS math/style sequence',
            '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;/mglyph&gt;&lt;img&Tab;src=1&Tab;onerror=alert(1)&gt;">',
        ],
        [
            'a noscript carrying a payload',
            '<noscript><p title="</noscript><img src=x onerror=alert(1)>">',
        ],
        ['an xmp carrying a payload', '<xmp><img src=x onerror=alert(1)></xmp>'],
        ['an iframe', '<iframe src="https://e.example"></iframe>'],
        ['an iframe with srcdoc', '<iframe srcdoc="<script>alert(1)</script>"></iframe>'],
        ['an iframe with a javascript src', '<iframe src="javascript:alert(1)"></iframe>'],
        ['an object', '<object data="https://e.example/x.swf"></object>'],
        [
            'an object with a data URL',
            '<object data="data:text/html,<script>alert(1)</script>"></object>',
        ],
        ['an embed', '<embed src="https://e.example/x.swf">'],
        ['a meta refresh', '<meta http-equiv="refresh" content="0;url=https://e.example">'],
        ['a link stylesheet', '<link rel="stylesheet" href="https://e.example/x.css">'],
        ['a base tag', '<base href="https://e.example/">'],
        ['a button with formaction', '<button formaction="javascript:alert(1)">x</button>'],
    ])('removes %s', (_, source) => {
        expect(findings(render(source))).toEqual([])
    })

    it('does not let an svg style smuggle an event handler out as markup', () => {
        const root = render('<svg><style><img src=x onerror=alert(1)></style></svg>')
        expect(root.querySelector('[onerror]')).toBeNull()
    })

    it('keeps the harmless text around a stripped script', () => {
        const text = render('before <script>alert(1)</script> after').textContent
        expect(text).toContain('before')
        expect(text).toContain('after')
    })

    it('drops the body of a script rather than showing it as text', () => {
        expect(render('<script>alert(1)</script>hi').textContent?.trim()).toBe('hi')
    })

    it('shows markup written inside code as inert text', () => {
        const root = render('`<script>alert(1)</script>`')
        expect(root.querySelector('code')?.textContent).toBe('<script>alert(1)</script>')
        expect(findings(root)).toEqual([])
    })

    it('shows markup inside a fenced block as inert text', () => {
        const root = render('```html\n<img src=x onerror=alert(1)>\n```')
        expect(root.querySelector('pre code')?.textContent).toContain(
            '<img src=x onerror=alert(1)>',
        )
        expect(root.querySelector('img')).toBeNull()
    })

    it('escapes an event handler written in a markdown link title', () => {
        const root = render('[x](https://e.example "a\\" onmouseover=\\"alert(1)")')
        expect(findings(root)).toEqual([])
    })

    it('removes the handler but keeps the element and its safe attributes', () => {
        const img = render('<img src="x.png" alt="a" onerror="alert(1)">').querySelector('img')
        expect(img?.getAttribute('src')).toBe('x.png')
        expect(img?.getAttribute('alt')).toBe('a')
        expect(img?.hasAttribute('onerror')).toBe(false)
    })
})

describe('dangerous link and image targets', () => {
    it.each([
        ['javascript:', '[x](javascript:alert(1))'],
        ['JavaScript: in mixed case', '[x](JaVaScRiPt:alert(1))'],
        ['javascript: after a space', '[x](  javascript:alert(1))'],
        ['javascript: with a tab inside', '<a href="java\tscript:alert(1)">x</a>'],
        ['javascript: with an entity-encoded tab', '[x](java&#x09;script:alert(1))'],
        ['javascript: with an entity-encoded newline', '<a href="jav&#x0A;ascript:alert(1)">x</a>'],
        [
            'javascript: with an entity-encoded first letter',
            '<a href="&#106;avascript:alert(1)">x</a>',
        ],
        [
            'javascript: fully entity-encoded',
            '<a href="&#x6A;&#x61;&#x76;&#x61;&#x73;&#x63;&#x72;&#x69;&#x70;&#x74;&#x3A;alert(1)">x</a>',
        ],
        [
            'javascript: with leading control characters',
            '<a href="&#1;&#2;javascript:alert(1)">x</a>',
        ],
        ['vbscript:', '[x](vbscript:msgbox(1))'],
        ['VBScript: in mixed case', '<a href="VbScRiPt:msgbox(1)">x</a>'],
        ['data: html', '[x](data:text/html,<script>alert(1)</script>)'],
        [
            'data: html base64',
            '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>',
        ],
        ['DATA: in upper case', '<a href="DATA:text/html,x">x</a>'],
    ])('does not leave a %s link live', (_, source) => {
        const root = render(source)
        const a = root.querySelector('a')
        expect(a).not.toBeNull()
        expect(a?.textContent).toBe('x')
        expect(findings(root)).toEqual([])
        expect(normalised(a?.getAttribute('href') ?? '')).not.toMatch(DANGEROUS_SCHEME)
    })

    it('does not leave a javascript: image source', () => {
        const root = render('![x](javascript:alert(1))')
        expect(root.querySelector('img')?.hasAttribute('src') ?? false).toBe(false)
        expect(findings(root)).toEqual([])
    })

    it('does not leave a javascript: xlink:href inside an svg', () => {
        const root = render('<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>')
        expect(findings(root)).toEqual([])
    })

    it('does not leave a javascript: form action', () => {
        expect(findings(render('<form action="javascript:alert(1)"><input></form>'))).toEqual([])
    })
})

describe('links', () => {
    it('opens a markdown link outside the app window, without an opener', () => {
        const a = render('[docs](https://example.com/docs)').querySelector('a')
        expect(a?.getAttribute('href')).toBe('https://example.com/docs')
        expect(a?.getAttribute('target')).toBe('_blank')
        expect(a?.getAttribute('rel')).toBe('noopener noreferrer')
    })

    it('does the same for a link written as raw html', () => {
        const a = render('<a href="https://example.com">x</a>').querySelector('a')
        expect(a?.getAttribute('target')).toBe('_blank')
        expect(a?.getAttribute('rel')).toBe('noopener noreferrer')
    })

    it('overrides a target and rel the source asked for', () => {
        const a = render(
            '<a href="https://example.com" target="_self" rel="opener">x</a>',
        ).querySelector('a')
        expect(a?.getAttribute('target')).toBe('_blank')
        expect(a?.getAttribute('rel')).toBe('noopener noreferrer')
    })

    it('does so for a link that has lost its href', () => {
        const a = render('[x](javascript:alert(1))').querySelector('a')
        expect(a?.getAttribute('target')).toBe('_blank')
        expect(a?.getAttribute('rel')).toBe('noopener noreferrer')
    })

    it('does so for every link in a document, and on every call', () => {
        renderMarkdown('[a](https://a.example)')
        const links = render('[a](https://a.example) and [b](https://b.example)').querySelectorAll(
            'a',
        )
        expect(links).toHaveLength(2)
        for (const a of links) {
            expect(a.getAttribute('target')).toBe('_blank')
            expect(a.getAttribute('rel')).toBe('noopener noreferrer')
        }
    })

    it('keeps the title of a link', () => {
        const a = render('[a](https://a.example "A title")').querySelector('a')
        expect(a?.getAttribute('title')).toBe('A title')
    })

    it.each(['mailto:a@b.example', 'tel:+15555550100', '/relative/path', '#section'])(
        'keeps a %s link',
        (href) => {
            expect(render(`[x](${href})`).querySelector('a')?.getAttribute('href')).toBe(href)
        },
    )

    it('turns a bare url into a link', () => {
        const a = render('see https://example.com/path now').querySelector('a')
        expect(a?.getAttribute('href')).toBe('https://example.com/path')
    })

    it('leaves other elements without a target', () => {
        const root = render('# h\n\ntext **bold**')
        expect(root.querySelector('[target]')).toBeNull()
    })
})

describe('look-alike app UI', () => {
    it('does not render a form that posts to another site', () => {
        const root = render(
            '<form action="https://evil.example"><input name="pw"><button>Sign in</button></form>',
        )
        expect(root.querySelector('form')).toBeNull()
        expect(root.querySelector('button')).toBeNull()
    })

    it.each(['textarea', 'select'])('does not render a %s', (tag) => {
        expect(render(`<${tag}></${tag}>`).querySelector(tag)).toBeNull()
    })

    it.each(['<input>', '<input type="password">', '<input type="submit" value="Pay">'])(
        'turns %s into a disabled checkbox',
        (source) => {
            const input = render(source).querySelector('input')
            expect(input?.type).toBe('checkbox')
            expect(input?.disabled).toBe(true)
        },
    )

    it('does not keep a style attribute that can cover the app', () => {
        const root = render('<div style="position:fixed;inset:0;background:white">pay here</div>')
        expect(root.querySelector('[style]')).toBeNull()
    })

    it("does not keep a class or id that picks up the app's own CSS", () => {
        const root = render('<div class="fixed inset-0 z-50 bg-white" id="app">pay here</div>')
        expect(root.querySelector('[class], [id]')).toBeNull()
    })

    it('does not keep a style element inside an svg, which styles the whole page', () => {
        expect(
            render('<svg><style>body{display:none}</style></svg>').querySelector('style'),
        ).toBeNull()
    })
})

describe('ordinary markdown', () => {
    it('keeps GFM task lists as disabled checkboxes', () => {
        const boxes = [...render('- [ ] todo\n- [x] done').querySelectorAll('input')]
        expect(boxes.map((b) => [b.type, b.disabled, b.checked])).toEqual([
            ['checkbox', true, false],
            ['checkbox', true, true],
        ])
    })

    it('renders headings', () => {
        const root = render('# One\n\n## Two\n\n### Three')
        expect(root.querySelector('h1')?.textContent).toBe('One')
        expect(root.querySelector('h2')?.textContent).toBe('Two')
        expect(root.querySelector('h3')?.textContent).toBe('Three')
    })

    it('renders emphasis, strong and strikethrough', () => {
        const root = render('*em* **strong** ~~gone~~')
        expect(root.querySelector('em')?.textContent).toBe('em')
        expect(root.querySelector('strong')?.textContent).toBe('strong')
        expect(root.querySelector('del')?.textContent).toBe('gone')
    })

    it('renders bulleted and numbered lists', () => {
        const root = render('- a\n- b\n\n1. c\n2. d')
        expect([...root.querySelectorAll('ul > li')].map((li) => li.textContent)).toEqual([
            'a',
            'b',
        ])
        expect([...root.querySelectorAll('ol > li')].map((li) => li.textContent)).toEqual([
            'c',
            'd',
        ])
    })

    it('renders inline code and fenced blocks', () => {
        const root = render('use `npm test`\n\n```\nline 1\nline 2\n```')
        expect(root.querySelector('p code')?.textContent).toBe('npm test')
        expect(root.querySelector('pre code')?.textContent).toBe('line 1\nline 2\n')
    })

    it('renders a gfm table', () => {
        const root = render('| a | b |\n|---|---|\n| 1 | 2 |')
        expect([...root.querySelectorAll('th')].map((c) => c.textContent)).toEqual(['a', 'b'])
        expect([...root.querySelectorAll('td')].map((c) => c.textContent)).toEqual(['1', '2'])
    })

    it('renders blockquotes and rules', () => {
        const root = render('> quoted\n\n---')
        expect(root.querySelector('blockquote')?.textContent?.trim()).toBe('quoted')
        expect(root.querySelector('hr')).not.toBeNull()
    })

    it('turns a single newline into a line break', () => {
        const root = render('one\ntwo')
        expect(root.querySelectorAll('p br')).toHaveLength(1)
        expect(root.querySelector('p')?.textContent).toBe('onetwo')
    })

    it('renders an image', () => {
        const img = render('![a logo](logo.png)').querySelector('img')
        expect(img?.getAttribute('src')).toBe('logo.png')
        expect(img?.getAttribute('alt')).toBe('a logo')
    })

    it('keeps safe inline html', () => {
        const root = render('<details><summary>More</summary>hidden</details> and <kbd>Ctrl</kbd>')
        expect(root.querySelector('details summary')?.textContent).toBe('More')
        expect(root.querySelector('kbd')?.textContent).toBe('Ctrl')
    })

    it('escapes text that only looks like markup', () => {
        expect(render('1 < 2 & 3 > 2').textContent?.trim()).toBe('1 < 2 & 3 > 2')
    })

    it('returns an empty string for empty input', () => {
        expect(renderMarkdown('')).toBe('')
    })

    it('returns a string, never a promise', () => {
        expect(typeof renderMarkdown('x')).toBe('string')
    })

    it('copes with unclosed and malformed markup', () => {
        const root = render('<div><p>open <b>bold <a href="https://e.example">link')
        expect(root.querySelector('a')?.textContent).toBe('link')
        expect(findings(root)).toEqual([])
    })
})

describe('lists', () => {
    it.each([
        ['dashes', '- one\n- two'],
        ['a list straight after a line of text', 'Intro\n- one\n- two'],
        ['typographic bullets', '• one\n•two'],
    ])('renders %s as a list', (_label, source) => {
        expect(renderMarkdown(source)).toMatch(/<ul>\s*<li>one<\/li>\s*<li>two<\/li>\s*<\/ul>/)
    })

    it('leaves a bullet inside a line alone', () => {
        expect(renderMarkdown('one • two')).not.toContain('<li>')
    })
})

// A page visit renders the same text again, so results are remembered, within a bound.
describe('remembered results', () => {
    const parse = () => vi.spyOn(marked, 'parse')
    afterEach(() => vi.restoreAllMocks())

    it('returns the same html for the same source without parsing it again', () => {
        const first = renderMarkdown('memo **same**')
        const spy = parse()
        expect(renderMarkdown('memo **same**')).toBe(first)
        expect(spy).not.toHaveBeenCalled()
        expect(first).toContain('<strong>same</strong>')
    })

    it('keeps sources that differ only in whitespace apart', () => {
        expect(renderMarkdown('memo one\ntwo')).not.toBe(renderMarkdown('memo one\n\ntwo'))
    })

    it('forgets the oldest once it holds its limit', () => {
        renderMarkdown('memo oldest')
        for (let i = 0; i < MEMO_ENTRIES; i++) renderMarkdown(`memo filler ${i}`)
        const spy = parse()
        renderMarkdown(`memo filler ${MEMO_ENTRIES - 1}`)
        expect(spy).not.toHaveBeenCalled()
        renderMarkdown('memo oldest')
        expect(spy).toHaveBeenCalledOnce()
    })

    it('does not remember a source over the length limit', () => {
        const long = 'memo ' + 'x'.repeat(MEMO_SOURCE_LENGTH)
        renderMarkdown(long)
        const spy = parse()
        renderMarkdown(long)
        expect(spy).toHaveBeenCalledOnce()
    })

    it('does not remember text it is told is still changing, but still reads what it has', () => {
        renderMarkdown('memo streaming', false)
        const spy = parse()
        renderMarkdown('memo streaming', false)
        expect(spy).toHaveBeenCalledOnce()
        renderMarkdown('memo kept')
        renderMarkdown('memo kept', false)
        expect(spy).toHaveBeenCalledTimes(2)
    })
})
