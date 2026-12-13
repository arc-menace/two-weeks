// Snippets for the resume editor's Insert menu and completions, in the
// conventions the templates read (docs/rendering.md, "Resume markdown"). Shared so the AI
// tools can write the same structure. Labels are the app's; bodies are document text, so English.
import { t } from '../i18n'
import type { DocumentKind } from './documents'

export type ResumeSnippet = {
    id: string
    label: string
    /** What to type for the completion. */
    prefix: string
    kinds: readonly DocumentKind[]
    /** VS Code snippet syntax: `${1:default}` tab stops, `$0` the final cursor. */
    body: string
}

export const RESUME_SNIPPETS: readonly ResumeSnippet[] = [
    {
        id: 'section',
        get label() {
            return t('shared.resumeSnippets.section')
        },
        prefix: 'section',
        kinds: ['resume'],
        body: '## ${1:Section}\n\n$0',
    },
    {
        id: 'job',
        get label() {
            return t('shared.resumeSnippets.job')
        },
        prefix: 'job',
        kinds: ['resume'],
        body:
            '### ${1:Job Title} | ${2:Company} | ${3:City, ST} | ${4:Jan 2022} – ${5:Present}\n\n' +
            '- ${0:What you did and what changed because of it}',
    },
    {
        id: 'project',
        get label() {
            return t('shared.resumeSnippets.project')
        },
        prefix: 'project',
        kinds: ['resume'],
        body:
            '### ${1:Project Name} | ${2:[example.com](https://example.com)} | ${3:2024}\n\n' +
            '- ${0:What it does and who uses it}',
    },
    {
        id: 'skills',
        get label() {
            return t('shared.resumeSnippets.skills')
        },
        prefix: 'skills',
        kinds: ['resume'],
        body: '**${1:Category}:** ${0:Skill One, Skill Two}',
    },
    {
        id: 'pageBreak',
        get label() {
            return t('shared.resumeSnippets.pageBreak')
        },
        prefix: 'pagebreak',
        kinds: ['resume', 'cover-letter'],
        body: '\\\\newpage\n$0',
    },
    {
        id: 'greeting',
        get label() {
            return t('shared.resumeSnippets.greeting')
        },
        prefix: 'greeting',
        kinds: ['cover-letter'],
        body: 'Dear ${1:Hiring Manager},\n\n$0',
    },
    {
        id: 'closing',
        get label() {
            return t('shared.resumeSnippets.closing')
        },
        prefix: 'closing',
        kinds: ['cover-letter'],
        body: '${1:Sincerely},\n\n${0:Your Name}',
    },
]

export function snippetsFor(kind: DocumentKind) {
    return RESUME_SNIPPETS.filter((s) => s.kinds.includes(kind))
}

/** The text a snippet inserts with every tab stop left at its default. */
export function snippetText(body: string): string {
    let out = ''
    for (let i = 0; i < body.length; i++) {
        const c = body[i]!
        if (c === '\\' && i + 1 < body.length && '$}\\'.includes(body[i + 1]!)) {
            out += body[++i]
        } else if (c === '$' && body[i + 1] === '{') {
            const colon = body.slice(i + 2).match(/^\d+:/)
            if (colon) i += 1 + colon[0].length
            else out += c
        } else if (c === '$' && /\d/.test(body[i + 1] ?? '')) {
            while (/\d/.test(body[i + 1] ?? '')) i++
        } else if (c === '}') {
            // Closes a `${n:` opened above; snippet bodies escape a literal `}`.
        } else {
            out += c
        }
    }
    return out
}
