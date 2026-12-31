// 'active-this-month', once a calendar month per install, so its count is the monthly users (docs/telemetry.md).
import { readFileSync } from 'node:fs'
import { writeAtomic } from '../atomicWrite'
import { trackConfirmed } from './telemetry'

type ActiveMonthFile = { month: string }

/** After a send that failed, so a busy agent doesn't retry on every request while offline. */
export const RETRY_AFTER_MS = 10 * 60 * 1000

let file: string | null = null
let sentMonth: string | null = null
let sending = false
let retryAt = 0

/** The last month sent, or null when the file is missing or damaged, which sends again. */
function readMonth(from: string): string | null {
    try {
        const saved = JSON.parse(readFileSync(from, 'utf8')) as Partial<ActiveMonthFile> | null
        return typeof saved?.month === 'string' ? saved.month : null
    } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT')
            console.warn('[telemetry] last active month not read:', err)
        return null
    }
}

export function initActiveMonth(path: string) {
    file = path
    sentMonth = readMonth(path)
    sending = false
    retryAt = 0
}

/** Call when someone uses the app. Never throws, and does nothing once this month's event has arrived. */
export async function noteActive() {
    // UTC, like the event's timestamp, so a send near midnight counts in the month it is saved as.
    const month = new Date().toISOString().slice(0, 7)
    if (!file || sending || month === sentMonth || Date.now() < retryAt) return
    sending = true
    try {
        const arrived = await trackConfirmed('active-this-month', {})
        if (arrived === false) retryAt = Date.now() + RETRY_AFTER_MS
        if (!arrived) return
        // Before the write, so a file that can't be written still sends only once a launch.
        sentMonth = month
        await writeAtomic(file, JSON.stringify({ month } satisfies ActiveMonthFile) + '\n')
    } catch (err) {
        console.warn('[telemetry] active month not saved:', err)
    } finally {
        sending = false
    }
}
