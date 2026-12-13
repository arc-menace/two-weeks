import { isNotNull } from 'drizzle-orm'
import { getDb } from '../../db'
import * as schema from '../../db/schema'
import { sweepOrphanImages } from './imageStore'

/**
 * Deletes cached images no row points at. Runs at startup; catches files left
 * by a replaced image that failed to unlink, and by rows removed outside the
 * app in db:studio.
 *
 * Every column that names a file has to be read here — a column left out has
 * its images deleted on the next launch. Reads soft-deleted rows too: a deleted
 * row can still be restored by clearing objectDeleted, and it should come back
 * with its image. Once `purgeDeleted` removes the row for good, its file goes on
 * the sweep that follows (`purgeAndSweep`).
 */
export async function SweepImages() {
    const db = getDb()
    const logos = await db
        .select({ fileName: schema.companyTable.logoFileName })
        .from(schema.companyTable)
        .where(isNotNull(schema.companyTable.logoFileName))
    const photos = await db
        .select({ fileName: schema.contactTable.photoFileName })
        .from(schema.contactTable)
        .where(isNotNull(schema.contactTable.photoFileName))
    return sweepOrphanImages([...logos, ...photos].map((row) => row.fileName!))
}
