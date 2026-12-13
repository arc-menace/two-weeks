// Monaco ships no typst grammar, so the Style tab colors `.typ` files with this one (sc-540).
import type * as Monaco from 'monaco-editor/editor/editor.api'

export const TYPST_LANGUAGE = 'typst'

const KEYWORDS = [
    'let',
    'set',
    'show',
    'import',
    'include',
    'if',
    'else',
    'for',
    'in',
    'while',
    'break',
    'continue',
    'return',
    'context',
    'as',
    'and',
    'or',
    'not',
]

// Keywords that start a statement running to the end of its line.
const STATEMENTS = 'let|set|show|import|include|return|if|for|while|context|break|continue'

const IDENT = /[a-zA-Z_][\w-]*/

export const typstMonarch: Monaco.languages.IMonarchLanguage = {
    defaultToken: '',
    tokenPostfix: '.typst',
    // A `#let` statement ends at its line's end, which the tokenizer only sees as `\n`.
    includeLF: true,
    keywords: KEYWORDS,
    constants: ['none', 'auto', 'true', 'false'],
    tokenizer: {
        root: [{ include: '@markup' }],

        markup: [
            { include: '@comments' },
            [/\\(u\{[0-9a-fA-F]+\}|.)/, 'string.escape'],
            [/^\s*=+(?=\s)/, 'keyword'],
            [
                new RegExp(`(#)(${STATEMENTS})\\b`),
                ['keyword', { token: 'keyword', next: '@statement' }],
            ],
            [new RegExp(`#(none|auto|true|false)\\b`), 'constant'],
            [new RegExp(`#${IDENT.source}`), { token: 'variable', next: '@hashExpr' }],
            [/#(?=[({["])/, { token: 'keyword', next: '@hashExpr' }],
            [/\$/, { token: 'type.math', next: '@math' }],
            [/```/, { token: 'string', next: '@rawBlock' }],
            [/`[^`\n]*`/, 'string'],
            [/<[\w\-.:]+>/, 'tag'],
            [/@[\w\-.:]*\w/, 'tag'],
            [/[^\\#$`@</[\]\n]+/, ''],
            [/./, ''],
        ],

        // A `[...]` block of markup inside code.
        content: [
            [/\]/, { token: 'delimiter.bracket', next: '@pop' }],
            [/\[/, { token: 'delimiter.bracket', next: '@push' }],
            { include: '@markup' },
        ],

        // After `#name` or a bare `#`: fields, calls and trailing blocks, then back to markup.
        hashExpr: [
            [new RegExp(`\\.${IDENT.source}`), 'variable'],
            [/\(/, { token: 'delimiter.parenthesis', next: '@codeParen' }],
            [/\{/, { token: 'delimiter.curly', next: '@codeBrace' }],
            [/\[/, { token: 'delimiter.bracket', next: '@content' }],
            [/"/, { token: 'string', next: '@string' }],
            [/(?:)/, { token: '', next: '@pop' }],
        ],

        statement: [
            [/\n/, { token: '', next: '@pop' }],
            [/;/, { token: 'delimiter', next: '@pop' }],
            { include: '@code' },
        ],

        codeParen: [
            [/\)/, { token: 'delimiter.parenthesis', next: '@pop' }],
            [/\n/, ''],
            { include: '@code' },
        ],

        codeBrace: [
            [/\}/, { token: 'delimiter.curly', next: '@pop' }],
            [/\n/, ''],
            { include: '@code' },
        ],

        code: [
            [/[ \t\r]+/, ''],
            { include: '@comments' },
            [/"/, { token: 'string', next: '@string' }],
            [/\$/, { token: 'type.math', next: '@math' }],
            [/0x[0-9a-fA-F]+/, 'number.hex'],
            [/(\d+\.?\d*|\.\d+)(e[+-]?\d+)?(pt|mm|cm|in|em|fr|deg|rad|%)?/, 'number'],
            [
                new RegExp(`${IDENT.source}(?=\\s*[([])`),
                {
                    cases: {
                        '@keywords': 'keyword',
                        '@constants': 'constant',
                        '@default': 'variable',
                    },
                },
            ],
            [
                IDENT,
                { cases: { '@keywords': 'keyword', '@constants': 'constant', '@default': '' } },
            ],
            [/\(/, { token: 'delimiter.parenthesis', next: '@codeParen' }],
            [/\{/, { token: 'delimiter.curly', next: '@codeBrace' }],
            [/\[/, { token: 'delimiter.bracket', next: '@content' }],
            [/=>|==|!=|<=|>=|\+=|-=|\*=|\/=|\.\.|[=<>+\-*/:.,]/, 'delimiter'],
            [/./, ''],
        ],

        comments: [
            [/\/\/.*/, 'comment'],
            [/\/\*/, { token: 'comment', next: '@blockComment' }],
        ],

        blockComment: [
            [/\*\//, { token: 'comment', next: '@pop' }],
            [/\/\*/, { token: 'comment', next: '@push' }],
            [/[^*/\n]+|[*/\n]/, 'comment'],
        ],

        string: [
            [/\\(u\{[0-9a-fA-F]+\}|.)/, 'string.escape'],
            [/"/, { token: 'string', next: '@pop' }],
            [/[^\\"\n]+|\n/, 'string'],
        ],

        math: [
            [/\\./, 'string.escape'],
            [/\$/, { token: 'type.math', next: '@pop' }],
            [/"/, { token: 'string', next: '@string' }],
            [/[^\\$"]+/, 'type.math'],
        ],

        rawBlock: [
            [/```/, { token: 'string', next: '@pop' }],
            [/[^`]+|`/, 'string'],
        ],
    },
}

export const typstConfiguration: Monaco.languages.LanguageConfiguration = {
    comments: { lineComment: '//', blockComment: ['/*', '*/'] },
    brackets: [
        ['{', '}'],
        ['[', ']'],
        ['(', ')'],
    ],
    autoClosingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '"', close: '"', notIn: ['string', 'comment'] },
    ],
    surroundingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '"', close: '"' },
    ],
}

export function registerTypst(monaco: typeof Monaco) {
    monaco.languages.register({ id: TYPST_LANGUAGE, extensions: ['.typ'] })
    monaco.languages.setMonarchTokensProvider(TYPST_LANGUAGE, typstMonarch)
    monaco.languages.setLanguageConfiguration(TYPST_LANGUAGE, typstConfiguration)
}
