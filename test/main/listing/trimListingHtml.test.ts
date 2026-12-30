// The trim decides what a parser (or a model) ever sees of a listing page, so a
// rule that drops too much loses the listing and one that drops too little
// buries it in site chrome. Pure: html in, ListingPage out.
import { describe, expect, it } from 'vitest'
import { htmlToMarkdown } from '../../../src/main/listing/toMarkdown'
import { trimListingHtml } from '../../../src/main/listing/trimListingHtml'

const URL_ = 'https://jobs.example.com/acme/123'

const trim = (body: string, head = '') =>
    trimListingHtml(`<!doctype html><html><head>${head}</head><body>${body}</body></html>`, URL_)
const html = (body: string) => trim(body).html

describe('what is dropped', () => {
    it.each([
        ['script', '<script>var secret = 1</script>'],
        ['style', '<style>.x { color: red }</style>'],
        ['noscript', '<noscript>Enable JavaScript</noscript>'],
        ['template', '<template><p>Later</p></template>'],
        ['svg', '<svg><text>Logo</text></svg>'],
        ['iframe', '<iframe>Frame</iframe>'],
        ['nav', '<nav><a href="/">Home</a></nav>'],
        ['button', '<button>Apply now</button>'],
        ['select', '<select><option>Pick one</option></select>'],
        ['textarea', '<textarea>Cover letter</textarea>'],
        ['canvas', '<canvas>Chart</canvas>'],
        ['object', '<object>Plugin</object>'],
        ['video', '<video>No video support</video>'],
        ['audio', '<audio>No audio support</audio>'],
        ['picture', '<picture>Photo</picture>'],
        ['map', '<map>Areas</map>'],
        ['datalist', '<datalist><option>Pick one</option></datalist>'],
    ])('drops a %s and its text', (_tag, junk) => {
        expect(html(`<p>Keep</p>${junk}`)).toBe('<p>Keep</p>')
    })

    it('drops comments', () => {
        expect(html('<p>Keep<!-- hidden --></p>')).toBe('<p>Keep</p>')
    })

    it.each(['header', 'footer', 'aside'])('drops a page-level %s', (tag) => {
        expect(html(`<${tag}><p>Chrome</p></${tag}><p>Keep</p>`)).toBe('<p>Keep</p>')
    })

    it.each(['banner', 'navigation', 'contentinfo'])('drops anything with role=%s', (role) => {
        expect(html(`<div role="${role}"><p>Chrome</p></div><p>Keep</p>`)).toBe('<p>Keep</p>')
    })

    it('drops an application form when the heading is outside it', () => {
        const out = html('<h1>Engineer</h1><form><label>Veteran status</label></form>')
        expect(out).toBe('<h1>Engineer</h1>')
    })
})

describe('what is kept', () => {
    it.each(['article', 'section', 'main'])('keeps a header inside a %s', (tag) => {
        const out = html(`<${tag}><header><h1>Engineer</h1></header><p>Body</p></${tag}>`)
        expect(out).toContain('<h1>Engineer</h1>')
    })

    it('keeps a form that wraps the page heading', () => {
        expect(html('<form><h1>Engineer</h1><p>Body</p></form>')).toBe(
            '<h1>Engineer</h1><p>Body</p>',
        )
    })

    it('keeps forms on a page with no h1', () => {
        expect(html('<form><p>Body</p></form>')).toBe('<p>Body</p>')
    })

    it.each(['h1', 'h3', 'h4', 'h5', 'h6', 'b', 'i', 'blockquote', 'pre'])('keeps a %s', (tag) => {
        expect(html(`<${tag}>Text</${tag}>`)).toBe(`<${tag}>Text</${tag}>`)
    })

    it('keeps an ordered list', () => {
        expect(html('<ol><li>One</li></ol>')).toBe('<ol><li>One</li></ol>')
    })

    it('keeps the structural tags', () => {
        const body =
            '<h2>Pay</h2><ul><li><strong>Base</strong> <em>only</em></li></ul>' +
            '<table><tr><th>Level</th><td>L4</td></tr></table><dl><dt>Team</dt><dd>Core</dd></dl>'
        expect(html(body)).toBe(body)
    })
})

describe('tags and attributes', () => {
    it('strips every attribute off a kept tag', () => {
        expect(html('<p class="x" style="color:red" onclick="steal()" data-id="1">Hi</p>')).toBe(
            '<p>Hi</p>',
        )
    })

    it('unwraps inline wrappers to their text', () => {
        expect(html('<p><span class="a">Senior</span> <font>Engineer</font></p>')).toBe(
            '<p>Senior Engineer</p>',
        )
    })

    it.each([
        'div',
        'section',
        'article',
        'main',
        'form',
        'fieldset',
        'figure',
        'figcaption',
        'details',
        'summary',
        'address',
        'center',
        'label',
    ])('puts unwrapped %s blocks on their own lines', (tag) => {
        expect(html(`<${tag}>Remote</${tag}><${tag}>Full-time</${tag}>`)).toBe('Remote\nFull-time')
    })

    it.each(['header', 'footer', 'aside'])('puts a %s inside an article on its own line', (tag) => {
        expect(html(`<article><${tag}>Remote</${tag}><${tag}>Full-time</${tag}></article>`)).toBe(
            'Remote\nFull-time',
        )
    })

    it('runs an inline wrapper into its neighbour', () => {
        expect(html('<span>Remote</span><span>Full-time</span>')).toBe('RemoteFull-time')
    })

    it('collapses whitespace', () => {
        expect(html('<p>  Senior \n\t Engineer  </p>')).toBe('<p> Senior Engineer </p>')
    })

    it('reads the markup inside a <pre> as markup', () => {
        expect(html('<pre><b>Requirements</b> <a href="/apply">Apply</a></pre>')).toBe(
            '<pre><b>Requirements</b> <a href="https://jobs.example.com/apply">Apply</a></pre>',
        )
    })

    it('drops a kept tag left with no text', () => {
        expect(html('<p> </p><p><br></p><ul><li></li></ul><p>Keep</p>')).toBe('<p>Keep</p>')
    })

    it('keeps an empty table cell so the columns line up', () => {
        expect(html('<table><tr><td></td><td>L4</td></tr></table>')).toBe(
            '<table><tr><td></td><td>L4</td></tr></table>',
        )
    })

    it('re-escapes text, so an escaped tag in the page stays text', () => {
        expect(html('<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; more</p>')).toBe(
            '<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; more</p>',
        )
    })
})

describe('links', () => {
    it('resolves a relative href against the page url', () => {
        expect(html('<a href="apply">Apply</a>')).toBe(
            '<a href="https://jobs.example.com/acme/apply">Apply</a>',
        )
    })

    it('keeps mailto links', () => {
        expect(html('<a href="mailto:jobs@acme.com">Email</a>')).toBe(
            '<a href="mailto:jobs@acme.com">Email</a>',
        )
    })

    it.each([
        ['javascript', 'javascript:alert(1)'],
        ['fragment', '#apply'],
        ['missing', undefined],
    ])('unwraps a link with a %s href to its text', (_kind, href) => {
        const attr = href === undefined ? '' : ` href="${href}"`
        expect(html(`<p><a${attr}>Apply</a></p>`)).toBe('<p>Apply</p>')
    })

    it('drops a link with no text', () => {
        expect(html('<p>Keep<a href="/x"><img src="/logo.png"></a></p>')).toBe('<p>Keep</p>')
    })

    it('escapes the href', () => {
        expect(html('<a href="/search?a=1&amp;b=&quot;x&quot;">Go</a>')).toBe(
            '<a href="https://jobs.example.com/search?a=1&amp;b=%22x%22">Go</a>',
        )
    })
})

describe('metadata', () => {
    it('prefers og:title over <title>', () => {
        const page = trim(
            '',
            '<title>Jobs | Acme</title><meta property="og:title" content="Engineer">',
        )
        expect(page.title).toBe('Engineer')
    })

    it('falls back to <title>', () => {
        expect(trim('', '<title> Engineer </title>').title).toBe('Engineer')
    })

    it('prefers og:description over the meta description', () => {
        const head =
            '<meta name="description" content="Plain"><meta property="og:description" content="Og">'
        expect(trim('', head).description).toBe('Og')
    })

    it('falls back to the meta description', () => {
        expect(trim('', '<meta name="description" content="Plain">').description).toBe('Plain')
    })

    it('reads the site name', () => {
        expect(trim('', '<meta property="og:site_name" content="Acme">').siteName).toBe('Acme')
    })

    it('reads null for everything missing', () => {
        expect(trim('<p>Body</p>')).toMatchObject({
            url: URL_,
            title: null,
            siteName: null,
            description: null,
            structuredData: [],
        })
    })
})

describe('structured data', () => {
    const ld = (json: string) => `<script type="application/ld+json">${json}</script>`

    it('parses a JSON-LD block from the head or the body', () => {
        const page = trim(ld('{"@type":"JobPosting"}'), ld('{"@type":"Organization"}'))
        expect(page.structuredData).toEqual([
            { '@type': 'Organization' },
            { '@type': 'JobPosting' },
        ])
    })

    it('spreads a block that is an array', () => {
        expect(trim(ld('[{"@type":"A"},{"@type":"B"}]')).structuredData).toEqual([
            { '@type': 'A' },
            { '@type': 'B' },
        ])
    })

    it('skips a block that does not parse', () => {
        expect(trim(ld('{oops') + ld('{"@type":"A"}')).structuredData).toEqual([{ '@type': 'A' }])
    })

    it('ignores other scripts', () => {
        expect(trim('<script type="application/json">{"a":1}</script>').structuredData).toEqual([])
    })

    it('keeps the JSON-LD out of the html', () => {
        expect(trim(ld('{"@type":"A"}') + '<p>Body</p>').html).toBe('<p>Body</p>')
    })
})

it('trims a page cut off mid-tag', () => {
    const page = trimListingHtml(
        '<html><body><nav>Home</nav><main><h1>Engineer</h1><div><p>Pay is gr',
        URL_,
    )
    expect(page.html).toBe('<h1>Engineer</h1>\n<p>Pay is gr</p>')
})

it('reads a fragment with no <body>', () => {
    expect(trimListingHtml('<h1>Engineer</h1><p>Body</p>', URL_).html).toBe(
        '<h1>Engineer</h1><p>Body</p>',
    )
})

describe('omitted end tags', () => {
    it('reads rows written without </td> and </tr> as rows, ending at </table>', () => {
        expect(html('<table><tr><td>a<td>b<tr><td>c<td>d</table><ul><li>x</ul><p>y')).toBe(
            '<table><tr><td>a</td><td>b</td></tr><tr><td>c</td><td>d</td></tr></table><ul><li>x</li></ul><p>y</p>',
        )
    })

    it('closes an open section at the next one', () => {
        expect(html('<table><thead><tr><th>h<tbody><tr><td>v</table>')).toBe(
            '<table><thead><tr><th>h</th></tr></thead><tbody><tr><td>v</td></tr></tbody></table>',
        )
    })

    it('keeps a table inside a cell apart from its own', () => {
        expect(html('<table><tr><td><table><tr><td>in</table><td>out</table>')).toBe(
            '<table><tr><td><table><tr><td>in</td></tr></table></td><td>out</td></tr></table>',
        )
    })

    it('reads a tag whose name only starts like a table tag as no table tag', () => {
        expect(html('<table><tr><td>a<track>b</td></tr></table>')).toBe(
            '<table><tr><td>ab</td></tr></table>',
        )
    })

    it('leaves table markup inside a script alone', () => {
        const page = trim(
            '<p>Job</p>',
            '<script type="application/ld+json">{"d":"<tr><td>x"}</script>',
        )
        expect(page.structuredData).toEqual([{ d: '<tr><td>x' }])
    })
})

describe('markup too deep to walk', () => {
    it.each([
        ['5000 unclosed <span>', '<span>x'.repeat(5000)],
        ['5000 unclosed <b>', '<b>x'.repeat(5000)],
        ['5000 unclosed <font>', '<font>x'.repeat(5000)],
        ['1500 rows with omitted end tags', '<table>' + '<tr><td>a<td>b'.repeat(1500) + '</table>'],
        ['<div>s nested 20000 deep', '<div>'.repeat(20000) + 'deep' + '</div>'.repeat(20000)],
    ])('reads %s without overflowing the stack', (_case, body) => {
        const page = trim(`<h1>Engineer</h1>${body}`)
        expect(page.html.startsWith('<h1>Engineer</h1>')).toBe(true)
        expect(htmlToMarkdown(page.html)?.startsWith('# Engineer')).toBe(true)
    })

    it('keeps the text past the depth limit', () => {
        const body = '<div>'.repeat(300) + 'deep &amp; down' + '</div>'.repeat(300)
        expect(html(body)).toContain('deep &amp; down')
    })
})

describe('markup that never closes', () => {
    // Rescanning to the end from every opener took seconds at this size, minutes at the 2 MB cap
    it.each(['<script>', '<!--', '<td '])('reads 300 KB of %s without stalling', (opener) => {
        const start = performance.now()
        const page = trim(`<h1>Engineer</h1>${opener.repeat(300_000 / opener.length)}`)
        expect(performance.now() - start).toBeLessThan(1000)
        expect(page.html.startsWith('<h1>Engineer</h1>')).toBe(true)
    })

    it.each(['<!--', '<script>', '<style>', '<noscript>'])(
        'drops everything after an unclosed %s, as a browser does',
        (opener) => {
            expect(html(`<p>Job</p>${opener}<table><tr><td>a<td>b</table>`)).toBe('<p>Job</p>')
        },
    )
})
