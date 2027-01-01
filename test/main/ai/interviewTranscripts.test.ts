// The open interview of a target comes from an index of the open transcripts, not a read of
// the folder per lookup. These guard that the index says what the folder does.
import { randomUUID } from 'node:crypto'
import { mkdtemp, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { beforeEach, describe, expect, inject, it, vi } from 'vitest'
import {
    deleteTranscript,
    initTranscripts,
    openTranscriptFor,
    purgeTranscripts,
    writeTranscript,
    type InterviewTranscript,
} from '../../../src/main/ai/interviewTranscripts'
import { TranscriptFolder } from '../../../src/main/ai/transcriptFolder'
import type { InterviewTarget } from '../../../src/shared/ai'

// The real calls, which a test can make fail once.
const disk = vi.hoisted(() => ({ readFile: vi.fn(), readdir: vi.fn() }))
vi.mock('node:fs/promises', async (importOriginal) => {
    const real = await importOriginal<typeof import('node:fs/promises')>()
    disk.readFile.mockImplementation(real.readFile)
    disk.readdir.mockImplementation(real.readdir)
    return { ...real, ...disk }
})

const JOB: InterviewTarget = { kind: 'job', id: randomUUID() }
const SCHOOL: InterviewTarget = { kind: 'education', id: randomUUID() }
const NEW_JOB: InterviewTarget = { kind: 'job', id: null }

const transcript = (
    target: InterviewTarget,
    state: InterviewTranscript['state'] = 'open',
): InterviewTranscript => ({
    version: 3,
    id: randomUUID(),
    target,
    state,
    draft: null,
    messages: [],
    workingCopy: null,
    startCopy: null,
    usage: null,
    startedAt: '',
    updatedAt: '',
    userEdits: [],
})

const openId = async (target: InterviewTarget) => (await openTranscriptFor(target))?.id ?? null

async function newFolder() {
    const dir = await mkdtemp(path.join(inject('testRunDir'), 'transcripts-'))
    initTranscripts(dir)
    return dir
}

beforeEach(async () => void (await newFolder()))

describe('the open interview of a target', () => {
    it('reads the folder once for any number of targets, asked together or later', async () => {
        const job = transcript(JOB)
        await writeTranscript(job)
        await writeTranscript(transcript(JOB, 'done'))
        const readFolder = vi.spyOn(TranscriptFolder.prototype, 'scan')

        expect(await Promise.all([JOB, SCHOOL, NEW_JOB].map(openId))).toEqual([job.id, null, null])
        expect(await Promise.all([SCHOOL, JOB].map(openId))).toEqual([null, job.id])
        expect(readFolder).toHaveBeenCalledTimes(1)
    })

    it.each(['readFile', 'readdir'] as const)(
        'is found again once the disk gives what it refused the first time (%s)',
        async (call) => {
            const job = transcript(JOB)
            await writeTranscript(job)
            disk[call].mockRejectedValueOnce(Object.assign(new Error('locked'), { code: 'EBUSY' }))

            expect(await openId(JOB)).toBeNull()
            expect(await openId(JOB)).toBe(job.id)
        },
    )

    it('reads the folder once when a file in it can never be used', async () => {
        const dir = await newFolder()
        await writeFile(path.join(dir, `${randomUUID()}.json`), 'not json')
        const readFolder = vi.spyOn(TranscriptFolder.prototype, 'scan')

        await openId(JOB)
        await openId(JOB)
        expect(readFolder).toHaveBeenCalledTimes(1)
    })

    it('is one written after the folder was read', async () => {
        expect(await openId(SCHOOL)).toBeNull()
        const school = transcript(SCHOOL)
        void writeTranscript(school)

        expect(await openId(SCHOOL)).toBe(school.id)
        expect(await openId(JOB)).toBeNull()
    })

    it('is one written while the folder was being read', async () => {
        const reading = openId(JOB)
        const job = transcript(JOB)
        void writeTranscript(job)
        await reading

        expect(await openId(JOB)).toBe(job.id)
    })

    it('is no longer one that was finished, here or under the item it was saved as', async () => {
        const job = transcript(NEW_JOB)
        await writeTranscript(job)
        expect(await openId(NEW_JOB)).toBe(job.id)
        void writeTranscript({ ...job, state: 'done', target: JOB })

        expect(await openId(NEW_JOB)).toBeNull()
        expect(await openId(JOB)).toBeNull()
    })

    it('is no longer one that was deleted, and falls back to another open one', async () => {
        const ids = [transcript(JOB), transcript(JOB)].map((t) => (void writeTranscript(t), t.id))
        const first = await openId(JOB)
        expect(ids).toContain(first)
        void deleteTranscript(first!)

        expect(await openId(JOB)).toBe(ids.find((id) => id !== first))
        void deleteTranscript(ids.find((id) => id !== first)!)
        expect(await openId(JOB)).toBeNull()
    })

    it('is no longer one the purge deleted, and still one it kept', async () => {
        const job = transcript(JOB)
        const school = transcript(SCHOOL)
        await Promise.all([job, school].map(writeTranscript))
        expect(await openId(JOB)).toBe(job.id)
        const afterEverything = Date.now() + 24 * 60 * 60 * 1000

        expect(await purgeTranscripts(0, new Set([school.id]), afterEverything)).toBe(1)
        expect(await Promise.all([JOB, SCHOOL].map(openId))).toEqual([null, school.id])
    })

    it.each([
        [
            'finish',
            (job: InterviewTranscript) => writeTranscript({ ...job, state: 'done' }),
            'write',
        ],
        ['delete', (job: InterviewTranscript) => deleteTranscript(job.id), 'delete'],
    ] as const)('is still one whose %s failed', async (_, change, method) => {
        const job = transcript(JOB)
        await writeTranscript(job)
        expect(await openId(JOB)).toBe(job.id)
        vi.spyOn(TranscriptFolder.prototype, method).mockRejectedValueOnce(new Error('disk full'))

        await expect(change(job)).rejects.toThrow('disk full')
        expect(await openId(JOB)).toBe(job.id)
    })

    it('is read from the folder the store was last pointed at', async () => {
        const job = transcript(JOB)
        await writeTranscript(job)
        expect(await openId(JOB)).toBe(job.id)
        await newFolder()

        expect(await openId(JOB)).toBeNull()
    })
})
