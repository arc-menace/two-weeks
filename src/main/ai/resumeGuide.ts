// The resume guide (sc-299) is the one description of the markdown and the style contract, so the AI
// tasks get its sections rather than a copy in their prompts that drifts from it (sc-326).
import RESUME_GUIDE from '../../assets/resume-guide.md?raw'
import type { AiPromptTaskId } from '../../shared/aiPrompts'
import { headings } from './resumeChatEdits'

/** The guide's sections each task gets, by heading. UI-only ones (Insert menu, Style form, sharing) stay out. */
export const TASK_GUIDE_SECTIONS: Partial<Record<AiPromptTaskId, readonly string[]>> = {
    'resume-chat': [
        // Writing in markdown, for content edits.
        'Front matter',
        'Headings and entries',
        'Text',
        'Page breaks',
        'Raw typst',
        // Changing the look, for look edits.
        'Style settings',
        'The style contract',
        'Declaring settings',
        'Advanced styles',
        // So a look edit names a bundled font and imports no package, which the locked-down render refuses.
        'Fonts',
        'Limits',
    ],
}

/** The section under heading `title`, heading included, through the line before the next of its level or above. */
export function guideSection(guide: string, title: string): string {
    const lines = guide.split(/\r?\n/)
    const all = headings(lines, guide)
    const start = all.find((h) => h.title.replace(/^#+ /, '') === title)
    if (!start) throw new Error(`The resume guide has no section "${title}".`)
    const next = all.find((h) => h.line > start.line && h.level <= start.level)
    return lines
        .slice(start.line, next?.line ?? lines.length)
        .join('\n')
        .trim()
}

/** The guide sections for a task's system prompt, under their own heading, or '' for a task that gets none. */
export function taskGuide(id: AiPromptTaskId, guide = RESUME_GUIDE): string {
    const titles = TASK_GUIDE_SECTIONS[id]
    if (!titles?.length) return ''
    return [
        '## The resume guide',
        "These are sections of the app's Resume guide, which the user can open beside the document.",
        ...titles.map((title) => guideSection(guide, title)),
    ].join('\n\n')
}
