import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, expect, inject, it, vi } from 'vitest'
import {
    activeMonthSettled,
    initActiveMonth,
    noteActive,
    RETRY_AFTER_MS,
} from '../../../src/main/telemetry/activeMonth'
import { setTelemetryConsent, track } from '../../../src/main/telemetry/telemetry'
import { recordUsage } from '../helpers/usage'

let file: string
let usage: ReturnType<typeof recordUsage>
const sentCount = () => usage.named('active-this-month').length

beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-30T12:00:00Z'))
    file = path.join(await mkdtemp(path.join(inject('testRunDir'), 'month-')), 'active-month.json')
    usage = recordUsage()
    initActiveMonth(file)
})

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

it('sends once a month with only its origin, and again when the month changes', async () => {
    await noteActive()
    await noteActive()
    expect(usage.sent()).toEqual([{ name: 'active-this-month', props: { origin: 'app' } }])
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'))
    await noteActive()
    expect(sentCount()).toBe(2)
})

it('sends once for uses that overlap', async () => {
    await Promise.all([noteActive(), noteActive()])
    expect(sentCount()).toBe(1)
})

it('remembers the month across restarts', async () => {
    await noteActive()
    initActiveMonth(file)
    await noteActive()
    expect(sentCount()).toBe(1)
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ month: '2026-12' })
})

it('lets a quit wait until the month of a send under way is saved', async () => {
    let answer!: () => void
    usage.send.mockReturnValueOnce(new Promise<void>((resolve) => (answer = resolve)))
    void noteActive()
    const settled = activeMonthSettled()
    answer()
    await settled
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ month: '2026-12' })
})

it('does not count a send that failed, and tries again after a pause', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    usage.send.mockRejectedValueOnce(new Error('offline'))
    await noteActive()
    await noteActive()
    expect(sentCount()).toBe(1)
    vi.setSystemTime(Date.now() + RETRY_AFTER_MS)
    await noteActive()
    await noteActive()
    expect(sentCount()).toBe(2)
})

it('sends nothing without consent, and sends once it is given', async () => {
    setTelemetryConsent(false)
    await noteActive()
    expect(sentCount()).toBe(0)
    setTelemetryConsent(true)
    await noteActive()
    expect(sentCount()).toBe(1)
})

it.each(['{ "month": ', 'null', '{}'])('sends again when the file holds %s', async (text) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await writeFile(file, text)
    initActiveMonth(file)
    await noteActive()
    expect(sentCount()).toBe(1)
})

it('still sends once other events have used up the launch cap', async () => {
    for (let i = 0; i < 600; i++) track('pro or con added', { side: 'pro' })
    await noteActive()
    expect(sentCount()).toBe(1)
})
