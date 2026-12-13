// `journal skills`: named by any spelling, since a tag-only skill has no row or id.
import {
    formatSkillYears,
    journalSkills,
    skillKey,
    type JournalSkill,
} from '../../../shared/skills'
import { CliError, type Connection } from '../../connection'
import { resolveId, shortId, table } from '../../format'
import {
    intValue,
    textValue,
    undoLine,
    usageError,
    type Command,
    type Output,
    type Values,
} from '../../spec'
import { loadJournal } from './shared'

function findSkill(all: JournalSkill[], given: string): JournalSkill {
    const named = all.find((s) => skillKey(s.name) === skillKey(given))
    if (named) return named
    const rows = all.filter((s) => s.skill).map((s) => ({ id: s.skill!.id, item: s }))
    try {
        return resolveId(rows, given, 'skill', (r) => r.item.name).item
    } catch {
        throw new CliError(`No skill named "${given}"`)
    }
}

const usesText = (s: JournalSkill) =>
    s.uses.length ? s.uses.map((u) => u.title).join(', ') : 'Not tagged anywhere'

export async function listSkills(app: Connection): Promise<Output> {
    const all = journalSkills(await loadJournal(app))
    const text = all.length
        ? table(
              ['ID', 'SKILL', 'YEARS', 'NOTE OR TAGGED ON'],
              all.map((s) => [
                  s.skill ? shortId(s.skill.id) : '',
                  s.name,
                  formatSkillYears(s.skill?.yearsOfExperience ?? null),
                  s.skill?.note ?? usesText(s),
              ]),
          )
        : 'No skills.'
    return { data: all, text }
}

export async function addSkill(app: Connection, name: string, values: Values): Promise<Output> {
    const years = intValue(values, 'years')
    const note = textValue(values, 'note')
    const id = await app.call('skill:create', {
        name: name.trim(),
        yearsOfExperience: years ?? null,
        note: note ?? null,
    })
    const skill = await app.call('skill:get', id)
    return { data: skill, text: `Added ${shortId(id)}  ${skill?.name ?? name}` }
}

/** As the Skills section's pencils do: onto the row, a new row, or no row once a tagged one is empty. */
export async function editSkill(app: Connection, name: string, values: Values): Promise<Output> {
    const years = intValue(values, 'years')
    const note = textValue(values, 'note')
    if (years === undefined && note === undefined)
        usageError('Nothing to change. Give --years, --note')
    const item = findSkill(journalSkills(await loadJournal(app)), name)
    const patch = {
        ...(years !== undefined && { yearsOfExperience: years }),
        ...(note !== undefined && { note }),
    }
    const existing = item.skill
    let saved = null
    if (existing) {
        const next = {
            id: existing.id,
            name: existing.name,
            yearsOfExperience: existing.yearsOfExperience,
            note: existing.note,
            ...patch,
        }
        if (item.uses.length && next.yearsOfExperience === null && next.note === null)
            await app.call('skill:delete', existing.id)
        else saved = await app.call('skill:update', next)
    } else if (Object.values(patch).some((v) => v !== null)) {
        const id = await app.call('skill:create', {
            name: item.name.trim(),
            yearsOfExperience: null,
            note: null,
            ...patch,
        })
        saved = await app.call('skill:get', id)
    }
    const detail = [formatSkillYears(saved?.yearsOfExperience ?? null), saved?.note]
        .filter(Boolean)
        .join(' · ')
    return {
        data: saved,
        text: `Updated ${item.name}${detail ? `  ${detail}` : ''}`,
    }
}

export async function deleteSkill(app: Connection, name: string): Promise<Output> {
    const item = findSkill(journalSkills(await loadJournal(app)), name)
    // The window has no delete for a tagged skill: it goes when its tags do.
    if (item.uses.length)
        throw new CliError(
            `"${item.name}" is tagged on ${usesText(item)}, so it goes when its tags do. ` +
                'Clear its years and note with journal skills edit.',
        )
    const skill = item.skill!
    const deleted = await app.call('skill:delete', skill.id)
    const undo = undoLine('skill', skill.id)
    return {
        data: { id: skill.id, deleted, restore: undo.restore },
        text: `Deleted ${shortId(skill.id)}  ${skill.name}\n${undo.text}`,
    }
}

export const commands: Command[] = [
    {
        usage: 'journal skills list',
        summary: 'Every skill: tags and skills added here',
        run: (app) => listSkills(app),
    },
    {
        usage: 'journal skills add <name...>',
        summary: 'Add a skill',
        help: '--years <n>  --note <text>',
        options: { years: { type: 'string' }, note: { type: 'string' } },
        run: (app, words, v) => addSkill(app, words.join(' '), v),
    },
    {
        usage: 'journal skills edit <name...>',
        summary: "Set a skill's years or note, by name or id",
        help: '--years <n>  --note <text> ("" clears either)',
        options: { years: { type: 'string' }, note: { type: 'string' } },
        run: (app, words, v) => editSkill(app, words.join(' '), v),
    },
    {
        usage: 'journal skills delete <name...>',
        summary: 'Delete a skill tagged nowhere, by name or id',
        run: (app, words) => deleteSkill(app, words.join(' ')),
    },
]
