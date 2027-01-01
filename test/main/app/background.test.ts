// The startup purge as main runs it (sc-195): rows, then the files only they named. And the ghost sweeps.
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PURGE_AFTER_DAYS } from '../../../src/db/purge'
import {
    readTranscript,
    writeTranscript,
    type InterviewTranscript,
} from '../../../src/main/ai/interviewTranscripts'
import { purgeAndSweep, startGhostSweeps } from '../../../src/main/app/background'
import { getImageDir } from '../../../src/main/images/imageStore'
import { initTelemetry } from '../../../src/main/telemetry/telemetry'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeApplicationTracker,
    makeApplicationTrackerStatus,
    makeCompany,
    makeContact,
    makeUser,
    makeWorkExperience,
    PNG_BYTES,
} from '../helpers/factories'
import { recordUsage } from '../helpers/usage'

setupTestDb()

beforeEach(async () => {
    await rm(getImageDir(), { recursive: true, force: true })
})

const OLD = isoDaysFromNow(-(PURGE_AFTER_DAYS + 1))
const RECENT = isoDaysFromNow(-1)

async function cached() {
    const fileName = `${randomUUID()}-ab12cd34.png`
    await mkdir(getImageDir(), { recursive: true })
    await writeFile(path.join(getImageDir(), fileName), PNG_BYTES)
    return fileName
}

async function transcriptOn(experienceId: string) {
    const transcript: InterviewTranscript = {
        version: 3,
        id: randomUUID(),
        target: { kind: 'job', id: experienceId },
        state: 'done',
        draft: null,
        messages: [],
        workingCopy: null,
        startCopy: null,
        usage: null,
        startedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        userEdits: [],
    }
    await writeTranscript(transcript)
    return transcript.id
}

describe('purgeAndSweep', () => {
    it('removes the logo and photo of purged rows, and keeps a recently deleted one', async () => {
        const goneLogo = await cached()
        const gonePhoto = await cached()
        const keptPhoto = await cached()
        await makeCompany({ logoFileName: goneLogo, objectDeleted: OLD })
        await makeContact({ photoFileName: gonePhoto, objectDeleted: OLD })
        await makeContact({ photoFileName: keptPhoto, objectDeleted: RECENT })

        await purgeAndSweep()

        expect(await readdir(getImageDir())).toEqual([keptPhoto])
    })

    it("deletes a purged job's interview transcripts and keeps other jobs'", async () => {
        const gone = await makeWorkExperience({ objectDeleted: OLD })
        const recent = await makeWorkExperience({ objectDeleted: RECENT })
        const goneTranscript = await transcriptOn(gone.id)
        const keptTranscript = await transcriptOn(recent.id)

        await purgeAndSweep()

        expect(await readTranscript(goneTranscript)).toBeNull()
        expect(await readTranscript(keptTranscript)).not.toBeNull()
    })
})

describe('ghost sweeps', () => {
    afterEach(() => {
        initTelemetry({ crash: null, usage: null })
        // Drops the hourly timers each start set, none of which ran.
        vi.useRealTimers()
    })

    /** An application applied to two months ago and quiet since. */
    async function quietApplication() {
        const tracker = await makeApplicationTracker()
        await makeApplicationTrackerStatus({
            applicationTrackerId: tracker.id,
            eventDate: isoDaysFromNow(-60),
            completed: true,
        })
    }

    it('reports the first sweep that ghosts, once a launch, while each step still counts', async () => {
        vi.useFakeTimers({ toFake: ['setInterval'] })
        const log = vi.spyOn(console, 'log').mockImplementation(() => {})
        await makeUser()
        const usage = recordUsage()
        await startGhostSweeps()
        expect(usage.sent()).toEqual([])

        await quietApplication()
        await quietApplication()
        await startGhostSweeps()
        await quietApplication()
        await startGhostSweeps()

        expect(usage.named('ghosted by sweep')).toEqual([{ count: '2-5', origin: 'app' }])
        expect(usage.named('step added')).toHaveLength(3)
        log.mockRestore()
    })
})
