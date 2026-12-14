import { and, asc, eq, isNull, or } from 'drizzle-orm'
import { getDb, writeTransaction } from '../../db'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core'
import { mapSkill } from '../../db/mappers'
import { skillId } from '../../db/naturalIds'
import type { NewSkill, SkillUpdate } from '../../models'
import {
    isValidSkillYears,
    MAX_SKILL_NOTE_LENGTH,
    skillKey,
    uniqueSkillNames,
} from '../../shared/skills'
import {
    AppError,
    deleteOwned,
    insertOrRevive,
    notFound,
    optionalText,
    restoreOwned,
    softDelete,
    updateNotDeletedOrThrow,
    type Tx,
} from './shared'
import { nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'

const table = schema.skillTable

function columns(input: NewSkill) {
    if (typeof input.name !== 'string' || !input.name.trim()) {
        throw new AppError('errors.data.skillHandler.nameRequired')
    }
    const years = input.yearsOfExperience
    if (years !== null && !isValidSkillYears(years)) {
        throw new AppError('errors.data.skillHandler.yearsOutOfRange', { years })
    }
    const note = optionalText(input.note, 'note')
    if (note !== null && note.length > MAX_SKILL_NOTE_LENGTH) {
        throw new AppError('errors.data.skillHandler.noteTooLong', { max: MAX_SKILL_NOTE_LENGTH })
    }
    return {
        name: input.name.trim(),
        yearsOfExperience: years,
        note,
    }
}

export async function GetAllSkills() {
    const rows = await getDb()
        .select()
        .from(table)
        .where(notDeleted(table))
        .orderBy(asc(table.name))
    return rows.map(mapSkill)
}

/** Every name `journalSkills` would list, without loading the rows around the tags. */
export async function GetJournalSkillNames(): Promise<string[]> {
    const db = getDb()
    const tag = schema.journalTagTable
    const exp = schema.workExperienceTable
    const entry = schema.journalEntryTable
    // Live tags on a live owner, as the owners' own reads would show them.
    const tagsOn = (
        owner:
            | typeof schema.educationTable
            | typeof schema.certificationTable
            | typeof schema.awardTable
            | typeof schema.workExperienceTable,
        fk: SQLiteColumn,
    ) =>
        db
            .select({ name: tag.name })
            .from(tag)
            .innerJoin(owner, and(eq(fk, owner.id), notDeleted(owner)))
            .where(notDeleted(tag))
    const [skills, experiences, entries, education, certifications, awards] = await Promise.all([
        db.select({ name: table.name }).from(table).where(notDeleted(table)),
        tagsOn(exp, tag.workExperienceId),
        // Standalone entries, or ones under a work experience that still exists.
        db
            .select({ name: tag.name })
            .from(tag)
            .innerJoin(entry, and(eq(tag.journalEntryId, entry.id), notDeleted(entry)))
            .leftJoin(exp, eq(entry.workExperienceId, exp.id))
            .where(and(notDeleted(tag), or(isNull(entry.workExperienceId), notDeleted(exp)))),
        tagsOn(schema.educationTable, tag.educationId),
        tagsOn(schema.certificationTable, tag.certificationId),
        tagsOn(schema.awardTable, tag.awardId),
    ])
    const tags = [experiences, entries, education, certifications, awards].flatMap((rows) =>
        rows.map((r) => r.name),
    )
    // Skill rows first, so their spelling wins over a tag's, as in journalSkills.
    return uniqueSkillNames([...skills.map((s) => s.name), ...tags])
}

export async function GetSkill(id: string) {
    const [row] = await getDb()
        .select()
        .from(table)
        .where(and(eq(table.id, id), notDeleted(table)))
    return row ? mapSkill(row) : null
}

export async function CreateSkill(input: NewSkill, imported?: true) {
    const values = columns(input)
    const id = await writeTransaction(async (tx) => {
        return (await writeSkillRow(tx, values)).id
    })
    if (!imported) track('journal item added', { section: 'skill' })
    return id
}

function writeSkillRow(tx: Tx, values: ReturnType<typeof columns>) {
    return insertOrRevive(tx, table, skillId(values.name), values, {
        key: 'errors.data.skillHandler.alreadyASkill',
        params: { name: values.name },
    })
}

/** A new name is a new key, so a rename writes the row at the new id and deletes this one. */
export async function UpdateSkill(input: SkillUpdate) {
    const values = columns(input)
    return writeTransaction(async (tx) => {
        const [current] = await tx
            .select({ name: table.name })
            .from(table)
            .where(and(eq(table.id, input.id), notDeleted(table)))
        if (!current) throw notFound('skill', input.id)
        if (skillKey(current.name) === skillKey(values.name)) {
            return updateNotDeletedOrThrow(
                tx,
                table,
                input.id,
                { ...values, objectUpdated: nowIso() },
                'skill',
                mapSkill,
            )
        }
        const row = await writeSkillRow(tx, values)
        // Tags name skills as text, so nothing points at the old id to repoint.
        await softDelete(tx, table, input.id)
        return mapSkill(row)
    })
}

// Tags name skills as text, so deleting one only forgets its years.
export async function DeleteSkill(id: string) {
    return deleteOwned(table, id)
}

// A live skill with this name would be this row, so a restore has nothing to collide with.
export async function RestoreSkill(id: string) {
    return restoreOwned(table, id, 'skill')
}
