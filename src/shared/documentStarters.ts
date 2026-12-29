// The starter resume and cover letter templates (sc-149). Placeholder text that
// shows every convention the templates read; see docs/rendering.md, "Resume markdown".
import { stringify } from 'yaml'
import { DOCUMENT_LOCALE } from '../i18n'
import type { ProfileLink, User } from '../models/userModels'
import type { DocumentKind, TemplateRole } from './documents'
import { labelMap } from './labels'

/** The built-in looks a starter is copied with (sc-316): `typst-templates/starters/<id>/<kind>.typ`. */
export const STARTER_LOOKS = [
    { id: 'classic', name: 'Classic' },
    { id: 'sans', name: 'Sans' },
] as const
export type StarterLook = (typeof STARTER_LOOKS)[number]['id']
/** The look a new starter, or a file made a document, gets. */
export const DEFAULT_LOOK: StarterLook = 'classic'

// Starter templates' folders: seeded files, so English like their content
const KIND_NAMES: Record<DocumentKind, string> = {
    resume: 'Resume',
    'cover-letter': 'Cover Letter',
}

/** "Classic Resume": a starter template's folder name. */
export function starterFolderName(look: StarterLook, kind: DocumentKind) {
    return `${STARTER_LOOKS.find((l) => l.id === look)!.name} ${KIND_NAMES[kind]}`
}

/** Where "New from template" puts copies unless the user picks another folder. */
export const DEFAULT_COPY_FOLDER = 'jobs'

/** The folder name a new application document starts with, before any number added. The user's
 *  own name once saved, so it is translated where the dialog offers it. */
export const APPLICATION_DOCUMENT_NAMES = labelMap<DocumentKind>({
    resume: 'shared.documentStarters.resume',
    'cover-letter': 'shared.documentStarters.coverLetter',
})

const UNTITLED_FOLDER = 'Untitled application'
const MAX_FOLDER_NAME = 120

/** "Company - Job title", as one name that is valid on every platform; see checkName in documentPaths.ts. */
function applicationName(company: string | null | undefined, jobTitle: string, max: number) {
    const name = [company, jobTitle]
        .map((p) => p?.trim())
        .filter(Boolean)
        .join(' - ')
    return (
        name
            // eslint-disable-next-line no-control-regex
            .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ')
            .replace(/\s+/g, ' ')
            .slice(0, max)
            .replace(/^[.\s]+|[.\s]+$/g, '')
    )
}

/** "<Company> - <Job title> - Resume", or the kind's name alone without an application (sc-257). */
export function applicationDocumentName(
    kind: DocumentKind,
    listing: { company?: { name: string } | null; jobTitle: string } | null | undefined,
) {
    const base = APPLICATION_DOCUMENT_NAMES[kind]
    const app = listing
        ? applicationName(listing.company?.name, listing.jobTitle, MAX_FOLDER_NAME)
        : ''
    return app ? `${app} - ${base}` : base
}

/** `jobs/<Company> - <Job title>`, the app's folder for an application's documents (sc-257). */
export function applicationFolder(company: string | null | undefined, jobTitle: string) {
    return `${DEFAULT_COPY_FOLDER}/${applicationName(company, jobTitle, MAX_FOLDER_NAME) || UNTITLED_FOLDER}`
}

/** Front matter a new cover letter takes from its application. */
export function coverLetterDetails(
    company: string | null | undefined,
    jobTitle: string,
    date: Date,
): [string, string[]][] {
    const entries: [string, string[]][] = []
    if (company?.trim()) entries.push(['company', [`company: ${scalar(company.trim())}`]])
    if (jobTitle.trim()) entries.push(['job-title', [`job-title: ${scalar(jobTitle.trim())}`]])
    const day = date.toLocaleDateString(DOCUMENT_LOCALE, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    })
    entries.push(['date', [`date: ${scalar(day)}`]])
    return entries
}

export type StarterProfile = {
    name: string | null
    email: string | null
    phone: string | null
    location: string | null
    links: ProfileLink[]
}

export function starterProfile(user: User | null): StarterProfile {
    return {
        name: [user?.firstName, user?.lastName].filter((p) => p?.trim()).join(' ') || null,
        email: user?.email ?? null,
        phone: user?.phone ?? null,
        location: user?.location ?? null,
        links: user?.links ?? [],
    }
}

/** A YAML scalar, quoted only when needed, on one line since front matter edits replace lines. */
export const scalar = (value: string) => stringify(value, { lineWidth: 0 }).trimEnd()

/** A `links` item: the bare url, or a `text:`/`url:` pair when the link has a label. */
export const linkLines = (l: ProfileLink) =>
    l.label.trim()
        ? [`  - text: ${scalar(l.label.trim())}`, `    url: ${scalar(l.url)}`]
        : [`  - ${scalar(l.url)}`]

/** Header front matter for the details the user has filled in ("Fill details from Journal"). */
export function profileEntries(profile: StarterProfile): [string, string[]][] {
    const entries: [string, string[]][] = []
    for (const key of ['name', 'email', 'phone', 'location'] as const) {
        const value = profile[key]?.trim()
        if (value) entries.push([key, [`${key}: ${scalar(value)}`]])
    }
    if (profile.links.length)
        entries.push(['links', ['links:', ...profile.links.flatMap(linkLines)]])
    return entries
}

function header(profile: StarterProfile) {
    const links = profile.links.length
        ? profile.links
        : [
              { label: '', url: 'https://www.linkedin.com/in/your-name' },
              { label: 'Portfolio', url: 'https://example.com' },
          ]
    return [
        `name: ${scalar(profile.name || 'Your Name')}`,
        `email: ${scalar(profile.email || 'you@example.com')}`,
        `phone: ${scalar(profile.phone || '(555) 555-0100')}`,
        `location: ${scalar(profile.location || 'City, ST')}`,
        'links:',
        ...links.flatMap(linkLines),
    ]
}

/** The header placeholders, as `withFrontMatterEntries` entries: what a shared starter carries (sc-302). */
export function placeholderEntries(): [string, string[]][] {
    const lines = header(starterProfile(null))
    const keys = ['name', 'email', 'phone', 'location'] as const
    return [
        ...keys.map((key, i): [string, string[]] => [key, [lines[i]!]]),
        ['links', lines.slice(4)],
    ]
}

/**
 * Starter text as a render prints it, which the "Placeholder text" check warns about (sc-411).
 * Entry headings print `|` as `·`, so a heading's parts are listed one by one.
 */
export const STARTER_PLACEHOLDERS = [
    'Your Name',
    'you@example.com',
    '(555) 555-0100',
    'City, ST',
    'linkedin.com/in/your-name',
    'example.com',
    'Company Name',
    '100 Main Street',
    'Job Title',
    'Earlier Company',
    'Project Name',
    'Your Major',
    'University Name',
    'Language One',
    'Tool One',
    'Two or three sentences on what you do',
    'Start each bullet with a verb',
    'What you built, led or improved',
    'What it does and who uses it',
    'Open with the role you are applying for',
    'connect what you have done to what the listing asks for',
    'Close with why this company',
] as const

const RESUME_BODY = `## Summary

Two or three sentences on what you do, what you are best at and the kind of role you want next.

## Experience

### Job Title | Company | City, ST | Jan 2022 – Present

- Start each bullet with a verb and end it with a result, with a number when you have one
- Keep bullets to one or two lines, most relevant to the jobs you want first
- Tailored copies made with "New from template" start from this document

### Earlier Job Title | Earlier Company | Remote | Jun 2019 – Dec 2021

- What you built, led or improved, and what changed because of it

## Projects

### Project Name | [example.com](https://example.com) | 2023

- What it does and who uses it

## Skills

**Languages:** Language One, Language Two \\
**Tools:** Tool One, Tool Two, Tool Three

## Education

### B.S. Your Major | University Name | 2019
`

const COVER_LETTER_BODY = `Dear Hiring Manager,

Open with the role you are applying for and one line on why you fit it.

In a paragraph or two, connect what you have done to what the listing asks for. Pick one or two results
and say what changed because of them.

Close with why this company, and that you would welcome a conversation.

Sincerely,

{{name}}
`

export function starterContent(
    kind: DocumentKind,
    id: string,
    profile: StarterProfile,
    role: TemplateRole = 'default',
) {
    // No commented settings block (sc-416): the Style form writes real keys beside it.
    const front =
        kind === 'resume'
            ? header(profile)
            : [
                  ...header(profile),
                  '# date: defaults to today',
                  // Commented so a letter can't go out with a made-up title or street (sc-411), or
                  // "Hiring Manager" over a greeting that says it again.
                  '# recipient: Jordan Lee',
                  '# recipient-title: Engineering Manager',
                  'company: Company Name',
                  '# address:',
                  '#   - 100 Main Street',
                  '#   - City, ST 00000',
              ]
    const body =
        kind === 'resume'
            ? RESUME_BODY
            : COVER_LETTER_BODY.replace('{{name}}', profile.name || 'Your Name')
    return [
        '---',
        `id: ${id}`,
        `kind: ${kind}`,
        `template: ${role === 'template' ? 'true' : 'default'}`,
        ...front,
        '---',
        '',
        body,
    ].join('\n')
}
