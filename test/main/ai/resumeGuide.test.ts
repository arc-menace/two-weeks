// The resume guide's sections the AI tasks get (sc-326): read by heading from the shipped guide,
// so a renamed or removed section fails here rather than quietly leaving a prompt without it.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TASK_GUIDE_SECTIONS, guideSection, taskGuide } from '../../../src/main/ai/resumeGuide'
import { AI_PROMPT_TASKS } from '../../../src/shared/aiPrompts'

const GUIDE = readFileSync(new URL('../../../src/assets/resume-guide.md', import.meta.url), 'utf8')

describe('guideSection', () => {
    const guide = [
        '# Guide',
        '## Writing',
        '### Front matter',
        'Keys.',
        '```markdown',
        '## Not a heading',
        '```',
        '### Text',
        'Words.',
        '## Look',
        'Styles.',
    ].join('\n')

    it('runs from its heading to the next of its level or above, skipping fenced lines', () => {
        expect(guideSection(guide, 'Front matter')).toBe(
            '### Front matter\nKeys.\n```markdown\n## Not a heading\n```',
        )
        expect(guideSection(guide, 'Text')).toBe('### Text\nWords.')
        expect(guideSection(guide, 'Writing')).toContain('### Text\nWords.')
    })

    it('throws for a heading the guide lacks', () => {
        expect(() => guideSection(guide, 'Not a heading')).toThrow('no section "Not a heading"')
    })
})

describe('the shipped guide', () => {
    it.each(Object.entries(TASK_GUIDE_SECTIONS))('has every section %s gets', (_id, titles) => {
        for (const title of titles) expect(guideSection(GUIDE, title)).not.toBe('')
    })

    it('gives the resume chat the markdown, the style contract, fonts and limits, not the UI-only sections', () => {
        const text = taskGuide('resume-chat')
        expect(text).toMatch(/^## The resume guide\n/)
        for (const heading of [
            '### Front matter',
            '### Raw typst',
            '### Style settings',
            '### The style contract',
            '## Fonts',
            '## Limits',
        ])
            expect(text).toContain(heading)
        for (const heading of [
            '### Insert menu and completions',
            '### The Style form',
            '## Templates and sharing',
        ])
            expect(text).not.toContain(heading)
    })

    it('gives the other tasks nothing', () => {
        for (const task of AI_PROMPT_TASKS.filter((t) => !TASK_GUIDE_SECTIONS[t.id]))
            expect(taskGuide(task.id)).toBe('')
    })
})
