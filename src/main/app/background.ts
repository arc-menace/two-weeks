// Work main runs on its own once the database is ready: ghosting sweeps, cache
// cleanup, and the dev tools check.
import { GhostQuietApplications } from '../handlers/applicationTrackerStatusHandler'
import { SweepImages } from '../images/imageSweep'
import { SweepAttachments } from '../handlers/applicationDocumentHandler'
import { GetRenderToolsStatus } from '../render/tools'
import { SweepRenderCache } from '../render/renderDocument'
import { SweepPdfExports } from '../documents/pdfExport'
import { RENDER_TOOLS } from '../../shared/render'
import { vacuum } from '../../db'
import { purgeDeleted, PURGE_AFTER_DAYS } from '../../db/purge'
import { ExpireBackups } from '../backup/backupState'
import { awardTable, educationTable, workExperienceTable } from '../../db/schema'
import { deleteTranscriptsFor } from '../ai/interviewTranscripts'
import { bucket, USAGE_EVENTS } from '../telemetry/events'
import { trackOnce } from '../telemetry/telemetry'

/** Hourly, so an application ghosts within an hour of midnight on its day. */
const GHOST_SWEEP_MS = 60 * 60 * 1000

/** Writes ghosted steps, which the write announces. A failure only logs:
 *  ghosting is a convenience, and the next sweep retries. */
async function sweepGhosts() {
    try {
        const ghosted = await GhostQuietApplications()
        const count = bucket(ghosted.length, USAGE_EVENTS['ghosted by sweep'].count)
        if (!count) return
        console.log(`[ghosting] marked ${ghosted.length} application(s) ghosted`)
        // Once a launch, so an app left open doesn't send one per hourly sweep.
        trackOnce('ghost sweep', 'ghosted by sweep', { count })
    } catch (err) {
        console.error('[ghosting] sweep failed:', err)
    }
}

/** Resolves after the first sweep, so the first load already shows the result. */
export async function startGhostSweeps() {
    await sweepGhosts()
    setInterval(() => void sweepGhosts(), GHOST_SWEEP_MS)
}

/** Each step in its own try, so a failed transcript cleanup still compacts and a failed purge still sweeps. */
export async function purgeAndSweep() {
    const run = async <T>(what: string, step: () => Promise<T>) => {
        try {
            return await step()
        } catch (err) {
            console.error(`[startup] ${what} failed:`, err)
            return null
        }
    }
    const started = performance.now()
    const result = await run('purge of deleted rows', () => purgeDeleted())
    if (result && result.count > 0) {
        const ids = (table: Parameters<typeof result.purged.get>[0]) =>
            new Set(result.purged.get(table) ?? [])
        const transcripts = await run('transcript cleanup', async () => {
            const counts = await Promise.all([
                deleteTranscriptsFor('job', ids(workExperienceTable)),
                deleteTranscriptsFor('education', ids(educationTable)),
                deleteTranscriptsFor('award', ids(awardTable)),
            ])
            return counts.reduce((a, b) => a + b, 0)
        })
        // Freed pages still hold the purged bytes until the file is rewritten.
        await run('vacuum', vacuum)
        console.log(
            `[startup] purged ${result.count} row(s) deleted over ${PURGE_AFTER_DAYS} days ago` +
                ` and ${transcripts ?? 0} interview transcript(s) in ${Math.round(performance.now() - started)}ms`,
        )
    }
    // After the purge, so a purged contact's photo goes the same launch.
    const removed = await run('image sweep', SweepImages)
    if (removed) console.log(`[startup] removed ${removed} orphaned image file(s)`)
    const attachments = await run('attachment sweep', SweepAttachments)
    if (attachments) console.log(`[startup] removed ${attachments} orphaned attached file(s)`)
}

/** Not awaited: an orphaned file or an unpurged row costs disk, not correctness,
 *  and no part of startup is waiting on the answer. */
export function sweepCaches() {
    void purgeAndSweep()
    void SweepRenderCache()
        .then((removed) => {
            if (removed > 0) console.log(`[startup] removed ${removed} unused rendered PDF(s)`)
        })
        .catch((err: unknown) => console.error('[startup] render cache sweep failed:', err))
    void ExpireBackups()
        .then((removed) => {
            if (removed > 0) console.log(`[startup] removed ${removed} old automatic backup(s)`)
        })
        .catch((err: unknown) => console.error('[startup] old backups not removed:', err))
    void SweepPdfExports()
        .then((removed) => {
            if (removed > 0) console.log(`[startup] removed ${removed} old exported PDF(s)`)
        })
        .catch((err: unknown) => console.error('[startup] PDF export sweep failed:', err))
}

/** Dev only: logs whether the fetched tools run, as a reminder to run tools:fetch.
 *  Packaged builds leave the check to Settings rather than spawn pandoc every launch. */
export async function checkRenderTools() {
    const status = await GetRenderToolsStatus()
    for (const tool of RENDER_TOOLS) {
        const result = status[tool]
        if (result.ok) {
            console.log(`[tools] ${tool} runs:`, result.version)
        } else {
            console.error(`[tools] ${tool} unavailable (run npm run tools:fetch):`, result.error)
        }
    }
}
