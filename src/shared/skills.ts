// Skills: the ones a listing asks for, and the user's years with each. A skill
// is matched by name, ignoring case, so "TypeScript" on a listing matches a
// "typescript" tag anywhere in the journal and shares one years figure with it.
//
// Same import rules as ipcContract.ts: no electron, no node, no drizzle.
import { compareText, formatNumber, t } from '../i18n'
import type {
    Award,
    Certification,
    Education,
    JobListingSkill,
    JournalEntry,
    Skill,
    WorkExperience,
} from '../models'

export const MAX_SKILL_YEARS = 50

export const MAX_SKILL_NOTE_LENGTH = 500

export function isValidSkillYears(value: number): boolean {
    return Number.isInteger(value) && value >= 0 && value <= MAX_SKILL_YEARS
}

export const skillKey = (name: string) => name.trim().toLowerCase()

/** Names trimmed, blanks dropped, de-duplicated by name (first wins), 0 years
 *  read as none. Null when `value` is not a list of `{ name: string, years: valid years | null }`. */
export function normalizeListingSkills(value: unknown): JobListingSkill[] | null {
    if (!Array.isArray(value)) return null
    const seen = new Set<string>()
    const skills: JobListingSkill[] = []
    for (const item of value as unknown[]) {
        if (typeof item !== 'object' || item === null) return null
        const { name, years } = item as Record<string, unknown>
        if (typeof name !== 'string') return null
        if (years !== null && (typeof years !== 'number' || !isValidSkillYears(years))) return null
        const key = skillKey(name)
        if (!key || seen.has(key)) continue
        seen.add(key)
        // No listing asks for 0 years of a skill, so a 0 is a figure nobody stated.
        skills.push({ name: name.trim(), years: years === 0 ? null : years })
    }
    return skills
}

/** Skill names, de-duplicated by `skillKey` (first wins) and sorted as `journalSkills` sorts them. */
export function uniqueSkillNames(names: string[]): string[] {
    const byKey = new Map<string, string>()
    for (const name of names) {
        const key = skillKey(name)
        if (key && !byKey.has(key)) byKey.set(key, name.trim())
    }
    return [...byKey.values()].sort(compareText({ sensitivity: 'base' }))
}

/** What the journal holds that can name a skill. */
export type JournalSkillSources = {
    workExperiences: WorkExperience[]
    standaloneEntries: JournalEntry[]
    education: Education[]
    certifications: Certification[]
    awards: Award[]
    skills: Skill[]
}

export type JournalSkillUse = {
    kind: 'experience' | 'entry' | 'education' | 'certification' | 'award'
    id: string
    title: string
}

/** One skill as the Skills section lists it: a skill row, tags, or both. */
export type JournalSkill = {
    /** The row's spelling, else the first tag's. */
    name: string
    skill: Skill | null
    uses: JournalSkillUse[]
}

/** Every skill row and journal tag, merged by `skillKey`, sorted by name. */
export function journalSkills(sources: JournalSkillSources): JournalSkill[] {
    const byKey = new Map<string, JournalSkill>()
    for (const skill of sources.skills) {
        byKey.set(skillKey(skill.name), { name: skill.name, skill, uses: [] })
    }
    const add = (tags: string[], use: JournalSkillUse) => {
        for (const tag of tags) {
            const key = skillKey(tag)
            const found = byKey.get(key)
            if (found) found.uses.push(use)
            else byKey.set(key, { name: tag, skill: null, uses: [use] })
        }
    }
    for (const e of sources.workExperiences) {
        add(e.tags, { kind: 'experience', id: e.id, title: e.title })
        for (const n of e.entries) add(n.tags, { kind: 'entry', id: n.id, title: n.title })
    }
    for (const n of sources.standaloneEntries) {
        add(n.tags, { kind: 'entry', id: n.id, title: n.title })
    }
    for (const e of sources.education) {
        add(e.tags, { kind: 'education', id: e.id, title: e.school })
    }
    for (const c of sources.certifications) {
        add(c.tags, { kind: 'certification', id: c.id, title: c.name })
    }
    for (const a of sources.awards) {
        add(a.tags, { kind: 'award', id: a.id, title: a.name })
    }
    const byName = compareText({ sensitivity: 'base' })
    return [...byKey.values()].sort((a, b) => byName(a.name, b.name))
}

/** The user's years with each skill, by `skillKey`. */
export function skillYearsByKey(skills: Skill[]): Map<string, number> {
    return new Map(
        skills
            .filter((s) => s.yearsOfExperience !== null)
            .map((s) => [skillKey(s.name), s.yearsOfExperience!]),
    )
}

export type SkillMatch = 'match' | 'short' | null

/** How a chip shows: 'brand' for journal tags, 'neutral' read-only, the rest a listing's skills. */
export type SkillTone = 'brand' | 'neutral' | 'unmatched' | 'match' | 'short'

/**
 * 'match' when the journal has the skill, 'short' when it does but the user's
 * years fall below what the listing asks. Unknown years on either side are a
 * match: nothing says the user falls short.
 */
export function matchSkill(
    skill: JobListingSkill,
    journalKeys: Set<string>,
    years: Map<string, number>,
): SkillMatch {
    const key = skillKey(skill.name)
    if (!journalKeys.has(key)) return null
    const have = years.get(key)
    return skill.years !== null && have !== undefined && have < skill.years ? 'short' : 'match'
}

/** '5+ yrs' for a requirement, '5 yrs' for the user's own, '' for none. */
export function formatSkillYears(years: number | null, atLeast = false): string {
    if (years === null) return ''
    const params = { years: formatNumber(years) }
    return t(atLeast ? 'shared.skills.yearsAtLeast' : 'shared.skills.years', params, years)
}
