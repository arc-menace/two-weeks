// The startup purge as main runs it (sc-195): rows, then the files only they named.
import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { PURGE_AFTER_DAYS } from '../../../src/db/purge'
import {
    readTranscript,
    writeTranscript,
    type InterviewTranscript,
} from '../../../src/main/ai/interviewTranscripts'
import { purgeAndSweep } from '../../../src/main/app/background'
import { getImageDir } from '../../../src/main/images/imageStore'
import { setupTestDb } from '../helpers/db'
import {
    isoDaysFromNow,
    makeCompany,
    makeContact,
    makeWorkExperience,
    PNG_BYTES,
} from '../helpers/factories'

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
