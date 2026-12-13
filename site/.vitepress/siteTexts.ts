import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { GUIDE_GROUPS } from './theme/guide/nav'

interface SiteInfo {
    origin: string
    description: string
    email: string
}

// Built from the guide's own list, so a page added there shows up here without a second edit.
export function llmsTxt({ origin, description }: SiteInfo): string {
    const sections = GUIDE_GROUPS.map((group) =>
        [
            `## ${group.text}`,
            '',
            ...group.pages.map(
                (page) => `- [${page.text}](${origin}${page.link}): ${page.summary}`,
            ),
        ].join('\n'),
    )
    return [
        '# two weeks',
        '',
        `> ${description}`,
        '',
        'two weeks runs on macOS, Windows and Linux and keeps its data on your computer. The optional AI features run an AI tool installed on your computer and signed in with your own account (Claude Code, Codex, GitHub Copilot or Antigravity), or local models through Ollama.',
        '',
        ...sections.flatMap((section) => [section, '']),
        '## Optional',
        '',
        `- [Download](${origin}/download): Installers for macOS, Windows and Linux.`,
        `- [Privacy](${origin}/privacy): What two weeks stores, where, and every time it connects to the internet.`,
        `- [License](${origin}/license): GNU Affero General Public License, version 3 or later.`,
        '',
    ].join('\n')
}

// RFC 9116 requires Expires; a year from each build keeps it valid while the daily build runs.
export function securityTxt({ origin, email }: SiteInfo, now = new Date()): string {
    const expires = new Date(now)
    expires.setUTCFullYear(expires.getUTCFullYear() + 1)
    return [
        `Contact: mailto:${email}`,
        `Expires: ${expires.toISOString().replace(/\.\d{3}Z$/, 'Z')}`,
        'Preferred-Languages: en',
        `Canonical: ${origin}/.well-known/security.txt`,
        '',
    ].join('\n')
}

export async function writeSiteTexts(outDir: string, site: SiteInfo) {
    const wellKnown = path.join(outDir, '.well-known')
    await mkdir(wellKnown, { recursive: true })
    await writeFile(path.join(outDir, 'llms.txt'), llmsTxt(site))
    await writeFile(path.join(wellKnown, 'security.txt'), securityTxt(site))
}
