// Tags on journal rows (jobs, entries, education, certifications, awards). They have no
// channels of their own: each owner's handler writes them with its row, as the `tags` array.
import { and, eq, inArray } from 'drizzle-orm'
import { notDeleted } from '../../db/filters'
import { journalTagId } from '../../db/naturalIds'
import * as schema from '../../db/schema'
import { normalizeTags } from '../../shared/journal'
import { keysInOrder } from '../../shared/orderKey'
import { AppError, insertOrRevive, type Tx } from './shared'
import { nowIso } from '../../db/clock'

/** The column on `journalTag_table` naming each kind of owner. */
export type TagOwner =
    'workExperienceId' | 'journalEntryId' | 'educationId' | 'certificationId' | 'awardId'

/** Trimmed and de-duplicated ignoring case, first spelling wins. Run before the owner's write. */
export function requireTags(value: unknown): string[] {
    const tags = normalizeTags(value)
    if (!tags) throw new AppError('errors.data.journalTags.tagsInvalid')
    return tags
}

/**
 * Makes the owner's live tags exactly `tags`, in that order. Rows are keyed by name, so only
 * the tags that changed are written: another device's additions survive a sync.
 */
export async function writeTags(tx: Tx, owner: TagOwner, ownerId: string, tags: string[]) {
    const t = schema.journalTagTable
    const live = await tx
        .select({ id: t.id, name: t.name, sortOrder: t.sortOrder })
        .from(t)
        .where(and(eq(t[owner], ownerId), notDeleted(t)))
    const byId = new Map(live.map((row) => [row.id, row]))
    const ids = tags.map((name) => journalTagId(ownerId, name))
    // Tags still in order keep their keys, so adding one rewrites no other.
    const keys = keysInOrder(ids.map((id) => byId.get(id)?.sortOrder ?? null))
    const now = nowIso()

    for (const [i, name] of tags.entries()) {
        const id = ids[i]!
        const sortOrder = keys[i]!
        const row = byId.get(id)
        if (!row) {
            const ownerValue: Partial<Record<TagOwner, string>> = { [owner]: ownerId }
            await insertOrRevive(
                tx,
                t,
                id,
                { ...ownerValue, name, sortOrder },
                { key: 'errors.data.journalTags.tagTaken', params: { name } },
            )

            continue
        }
        // A respelling ("react" to "React") keeps the row, since the id ignores case.
        if (row.name !== name || row.sortOrder !== sortOrder) {
            await tx.update(t).set({ name, sortOrder, objectUpdated: now }).where(eq(t.id, id))
        }
    }

    const kept = new Set(ids)
    const removed = live.filter((row) => !kept.has(row.id)).map((row) => row.id)
    if (removed.length) {
        await tx.update(t).set({ objectDeleted: now }).where(inArray(t.id, removed))
    }
}

/** An owner re-read in the transaction that just wrote it, so a miss is a bug, not a user error. */
export function afterWrite<T>(row: T | null, label: string, id: string): T {
    if (!row) throw new Error(`${label} ${id} not found after write`)
    return row
}
