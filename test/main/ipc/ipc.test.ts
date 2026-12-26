// registerIpc() against a fake electron. Guards the wire between renderer and
// data layer: every contract channel is registered exactly once, an AppError
// is the only thing whose message reaches the renderer (a raw driver error
// carries SQL text and bound parameters), the image pick never takes a path
// from the renderer, and interview events go out as a push.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import type { CompanyLogoDraft } from '../../../src/shared/companyLogo'
import type { InterviewEvent, InterviewStartOptions } from '../../../src/shared/ai'
import { apiChannels, type IpcContract } from '../../../src/shared/ipcContract'
import { readImage } from '../../../src/main/images/imageStore'
import { AppError } from '../../../src/main/handlers/shared'
import { getDevThrottle, resetDevThrottle, setDevThrottle } from '../../../src/main/app/devThrottle'
import { getDb } from '../../../src/db'
import { setupTestDb, testDir } from '../helpers/db'
import { makeCompany, makeContact, PNG_BYTES } from '../helpers/factories'

type Handle = (event: unknown, ...args: unknown[]) => Promise<unknown>

const electron = vi.hoisted(() => ({
    registrations: [] as { channel: string; handler: Handle }[],
    showOpenDialog: vi.fn(),
}))

vi.mock('electron', () => ({
    ipcMain: {
        on: vi.fn(),
        handle: (channel: string, handler: Handle) => {
            electron.registrations.push({ channel, handler })
        },
    },
    dialog: { showOpenDialog: electron.showOpenDialog },
}))

// Its window.ts import reads Forge's build-time globals.
vi.mock('../../../src/main/app/restartWatch', () => ({
    IsRestartNeeded: () => Promise.resolve(false),
}))

// Reads Forge's build-time globals and nativeTheme at import. emit's window handling is window.test.ts's.
const emit = vi.hoisted(() => vi.fn())
vi.mock('../../../src/main/app/window', () => ({ openLogWindow: vi.fn(), emit }))

const interview = vi.hoisted(() => ({
    StartInterview: vi.fn(),
    SendInterviewMessage: vi.fn(),
    EditInterview: vi.fn(),
    SyncInterviewForm: vi.fn(),
    StopInterview: vi.fn(),
    GetOpenInterview: vi.fn(),
    FinishInterview: vi.fn(),
    DeleteInterview: vi.fn(),
    PurgeInterviews: vi.fn(),
}))

vi.mock('../../../src/main/ai/interview', () => interview)

import { registerIpc } from '../../../src/main/ipc/ipc'
import { setAiTraceSink, traceAi } from '../../../src/main/ai/aiTrace'
import { tm } from '../../../src/i18n'
import { decodeWireMessage } from '../../../src/i18n/wire'

setupTestDb()

type FakeWindow = {
    isDestroyed: () => boolean
    setTitleBarOverlay: ReturnType<typeof vi.fn>
    webContents: { send: ReturnType<typeof vi.fn> }
}

function fakeWindow(): FakeWindow {
    return {
        isDestroyed: () => false,
        setTitleBarOverlay: vi.fn(),
        webContents: { send: vi.fn() },
    }
}

let window: FakeWindow | null

/** Calls the registered handler the way ipcMain would: event first. */
function invoke<K extends keyof IpcContract>(channel: K, ...args: Parameters<IpcContract[K]>) {
    const found = electron.registrations.find((r) => r.channel === channel)
    if (!found) throw new Error(`no handler registered for ${channel}`)
    return found.handler({ sender: 'fake' }, ...args) as ReturnType<IpcContract[K]>
}

/** What the renderer would see: the error its invoke() rejects with, its message translated as ipcErrorMessage does. */
async function rejection(promise: Promise<unknown>) {
    try {
        await promise
    } catch (err) {
        const wire = decodeWireMessage((err as Error).message)
        if (wire) (err as Error).message = tm(wire)
        return err as Error
    }
    throw new Error('expected the handler to reject')
}

beforeEach(() => {
    window = fakeWindow()
    electron.showOpenDialog.mockReset()
    emit.mockReset()
    for (const fn of Object.values(interview)) fn.mockReset()
    electron.registrations.length = 0
    registerIpc(() => window as never)
})

afterEach(() => {
    vi.restoreAllMocks()
})

describe('channel registration', () => {
    it('registers every channel in apiChannels exactly once', () => {
        const registered = electron.registrations.map((r) => r.channel)
        const expected = Object.values(apiChannels)
        expect(new Set(expected).size).toBe(expected.length)
        expect([...registered].sort()).toEqual([...expected].sort())
    })

    it('registers nothing outside the contract', () => {
        const known = new Set<string>(Object.values(apiChannels))
        const stray = electron.registrations.map((r) => r.channel).filter((c) => !known.has(c))
        expect(stray).toEqual([])
    })

    it('has an apiChannels entry for every IpcContract key and no more', () => {
        expectTypeOf<(typeof apiChannels)[keyof typeof apiChannels]>().toEqualTypeOf<
            keyof IpcContract
        >()
    })
})

describe('error masking', () => {
    it('returns what the handler returns', async () => {
        const company = await makeCompany({ name: 'Initech' })
        await expect(invoke('company:get', company.id)).resolves.toMatchObject({
            id: company.id,
            name: 'Initech',
        })
    })

    it('passes an AppError from a real handler through with its message', async () => {
        const err = await rejection(invoke('company:clearLogo', 'missing-id'))
        expect(err.name).toBe('AppError')
        expect(err.message).toBe('company missing-id not found')
    })

    it('passes an AppError from the ai handlers through too', async () => {
        interview.StopInterview.mockRejectedValue(
            new AppError('errors.ai.provider.text', { text: 'Unknown interview.' }),
        )
        const err = await rejection(invoke('ai:stopInterview', 'id'))
        expect(err.message).toBe('Unknown interview.')
    })

    it('masks a plain Error as "<channel> failed"', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        interview.StopInterview.mockRejectedValue(new Error('secret path /home/me/key'))
        const err = await rejection(invoke('ai:stopInterview', 'id'))
        expect(err.message).toBe('ai:stopInterview failed')
        expect(err.message).not.toContain('secret')
    })

    it('masks a thrown string', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        interview.StopInterview.mockRejectedValue('password=hunter2')
        const err = await rejection(invoke('ai:stopInterview', 'id'))
        expect(err.message).toBe('ai:stopInterview failed')
        expect(err.message).not.toContain('hunter2')
    })

    it('masks a database error so no SQL text reaches the renderer', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        // A thrown driver error, since the param check now stops a payload that would provoke one.
        vi.spyOn(getDb(), 'select').mockImplementation(() => {
            throw new Error('SQLITE_ERROR: no such column: "secret" in SELECT * FROM company')
        })
        const err = await rejection(invoke('company:get', 'some-id'))
        expect(err.message).toBe('company:get failed')
        expect(err.cause).toBeInstanceOf(Error)
        expect((err.cause as Error).message).not.toBe(err.message)
        expect(logged).toHaveBeenCalledOnce()
    })

    it('refuses arguments that do not fit the signature, before the handler runs', async () => {
        const err = await rejection(invoke('ai:stopInterview', 42 as never))
        expect(err.name).toBe('AppError')
        expect(err.message).toBe('ai:stopInterview: sessionId must be text, not number')
        expect(interview.StopInterview).not.toHaveBeenCalled()
    })

    it('refuses more arguments than the signature takes', async () => {
        const err = await rejection(
            (invoke as (...args: unknown[]) => Promise<unknown>)('ai:stopInterview', 'id', 'extra'),
        )
        expect(err.message).toBe('ai:stopInterview takes at most 1, not 2')
        expect(interview.StopInterview).not.toHaveBeenCalled()
    })

    it('keeps the original error as the cause for anything in main that catches it', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined)
        const original = new Error('driver detail')
        interview.StopInterview.mockRejectedValue(original)
        const err = await rejection(invoke('ai:stopInterview', 'id'))
        expect(err.cause).toBe(original)
    })

    it('does not hand the electron event to the handler', async () => {
        interview.SendInterviewMessage.mockResolvedValue(undefined)
        await invoke('ai:sendInterviewMessage', 'session', 'hello')
        expect(interview.SendInterviewMessage).toHaveBeenCalledWith('session', 'hello')
    })
})

describe('image pick', () => {
    let imagePath: string

    beforeEach(async () => {
        imagePath = path.join(testDir(), 'picked.png')
        await writeFile(imagePath, PNG_BYTES)
    })

    it('returns null when the user cancels the dialog', async () => {
        const company = await makeCompany()
        electron.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [imagePath] })
        await expect(invoke('company:pickLogo', company.id)).resolves.toBeNull()
    })

    it('returns null when the dialog yields no path', async () => {
        const contact = await makeContact()
        electron.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [] })
        await expect(invoke('contact:pickPhoto', contact.id)).resolves.toBeNull()
    })

    it('holds the picked file as a logo draft that saving stores', async () => {
        const company = await makeCompany()
        electron.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [imagePath] })

        const draft = (await invoke('company:pickLogo', company.id)) as CompanyLogoDraft
        const updated = await invoke('company:saveLogo', company.id, draft.token)

        expect(updated.logoSource).toBe('user')
        expect(updated.logoFileName).toMatch(/\.png$/)
        const stored = await readImage(updated.logoFileName as string)
        expect(new Uint8Array(stored as Buffer)).toEqual(PNG_BYTES)
    })

    it('stores the picked file as the contact photo', async () => {
        const contact = await makeContact()
        electron.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [imagePath] })

        const updated = await invoke('contact:pickPhoto', contact.id)

        expect(updated?.photoFileName).toMatch(/\.png$/)
    })

    it('tells the renderer why a picked file was refused', async () => {
        const company = await makeCompany()
        const text = path.join(testDir(), 'notes.txt')
        await writeFile(text, 'not an image')
        electron.showOpenDialog.mockResolvedValue({ canceled: false, filePaths: [text] })

        const err = await rejection(invoke('company:pickLogo', company.id))

        expect(err.message).toMatch(/not an image/)
    })

    it('opens the dialog on the window when there is one', async () => {
        const company = await makeCompany()
        electron.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })
        await invoke('company:pickLogo', company.id)
        expect(electron.showOpenDialog).toHaveBeenCalledWith(window, expect.any(Object))
    })

    it('opens a free-floating dialog when there is no window', async () => {
        window = null
        const company = await makeCompany()
        electron.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })
        await invoke('company:pickLogo', company.id)
        expect(electron.showOpenDialog).toHaveBeenCalledOnce()
        expect(electron.showOpenDialog.mock.calls[0]).toHaveLength(1)
    })

    it('limits the dialog to one image file', async () => {
        const company = await makeCompany()
        electron.showOpenDialog.mockResolvedValue({ canceled: true, filePaths: [] })
        await invoke('company:pickLogo', company.id)
        const options = electron.showOpenDialog.mock.calls[0]?.[1] as {
            properties: string[]
            filters: { extensions: string[] }[]
        }
        expect(options.properties).toEqual(['openFile'])
        expect(options.filters[0]?.extensions).toContain('png')
    })
})

describe('interview events', () => {
    const options: InterviewStartOptions = {
        model: 'model',
        effort: 'low',
        target: { kind: 'job', id: 'job' },
    }
    const event: InterviewEvent = { sessionId: 'session', type: 'turnEnd' }

    async function start() {
        interview.StartInterview.mockResolvedValue(undefined)
        await invoke('ai:startInterview', 'session', options)
        return interview.StartInterview.mock.calls[0]?.[2] as (e: InterviewEvent) => void
    }

    it('starts the interview with the renderer arguments', async () => {
        await start()
        expect(interview.StartInterview).toHaveBeenCalledWith(
            'session',
            options,
            expect.any(Function),
        )
    })

    it('pushes each event on ai:interviewEvent', async () => {
        const onEvent = await start()
        expect(emit).not.toHaveBeenCalled()
        onEvent(event)
        expect(emit).toHaveBeenCalledWith('ai:interviewEvent', event)
    })
})

describe('the AI dev trace', () => {
    afterEach(() => setAiTraceSink(null))

    const trace = () =>
        traceAi('session', { type: 'output', spans: [{ kind: 'shown', text: 'Hello' }] })

    it('pushes nothing until the renderer asks', () => {
        trace()
        expect(emit).not.toHaveBeenCalled()
    })

    it('pushes each event on dev:aiTrace once asked, and stops when told to', async () => {
        await invoke('dev:setAiTrace', true)
        trace()
        expect(emit).toHaveBeenCalledWith('dev:aiTrace', {
            sessionId: 'session',
            type: 'output',
            spans: [{ kind: 'shown', text: 'Hello' }],
        })
        emit.mockClear()
        await invoke('dev:setAiTrace', false)
        trace()
        expect(emit).not.toHaveBeenCalled()
    })
})

describe('window title bar overlay', () => {
    const colors = { color: '#111111', symbolColor: '#eeeeee' }
    const realPlatform = Object.getOwnPropertyDescriptor(process, 'platform')!
    const onPlatform = (platform: NodeJS.Platform) =>
        Object.defineProperty(process, 'platform', { value: platform })

    beforeEach(() => onPlatform('win32'))
    afterEach(() => Object.defineProperty(process, 'platform', realPlatform))

    it('recolors the overlay on the current window', async () => {
        await invoke('window:setTitleBarOverlay', colors)
        expect(window?.setTitleBarOverlay).toHaveBeenCalledWith(colors)
    })

    it('does nothing when there is no window', async () => {
        window = null
        await expect(invoke('window:setTitleBarOverlay', colors)).resolves.toBeUndefined()
    })

    it('leaves the window alone on macOS', async () => {
        onPlatform('darwin')
        await invoke('window:setTitleBarOverlay', colors)
        expect(window?.setTitleBarOverlay).not.toHaveBeenCalled()
    })
})

describe('dev throttle', () => {
    afterEach(() => {
        resetDevThrottle()
        vi.useRealTimers()
    })

    it('runs the handler at once but holds the reply for slow data', async () => {
        vi.useFakeTimers()
        vi.spyOn(Math, 'random').mockReturnValue(0.5)
        setDevThrottle({ data: { on: true, level: '1 s' } })
        interview.StopInterview.mockResolvedValue(undefined)
        let settled = false
        const reply = invoke('ai:stopInterview', 'a').then(() => (settled = true))
        await vi.advanceTimersByTimeAsync(0)
        expect(interview.StopInterview).toHaveBeenCalledWith('a')
        expect(settled).toBe(false)
        await vi.advanceTimersByTimeAsync(1000)
        await reply
        expect(settled).toBe(true)
    })

    it('runs handlers in the order sent while their replies wait', async () => {
        vi.useFakeTimers()
        setDevThrottle({ data: { on: true, level: '3 s' } })
        interview.StopInterview.mockResolvedValue(undefined)
        const replies = [invoke('ai:stopInterview', 'first'), invoke('ai:stopInterview', 'second')]
        await vi.advanceTimersByTimeAsync(0)
        expect(interview.StopInterview.mock.calls).toEqual([['first'], ['second']])
        await vi.advanceTimersByTimeAsync(4500)
        await Promise.all(replies)
    })

    it('holds a failed reply too, still masked', async () => {
        vi.useFakeTimers()
        vi.spyOn(Math, 'random').mockReturnValue(0.5)
        setDevThrottle({ data: { on: true, level: '300 ms' } })
        interview.StopInterview.mockRejectedValue(
            new AppError('errors.ai.provider.text', { text: 'No interview' }),
        )
        let settled = false
        const failed = rejection(invoke('ai:stopInterview', 'a')).finally(() => (settled = true))
        await vi.advanceTimersByTimeAsync(299)
        expect(settled).toBe(false)
        await vi.advanceTimersByTimeAsync(1)
        expect((await failed).message).toBe('No interview')
    })

    function throttleWindow(sendCommand: () => Promise<unknown>) {
        let attached = false
        const debuggee = {
            isAttached: () => attached,
            attach: vi.fn(() => {
                attached = true
            }),
            detach: vi.fn(() => {
                attached = false
            }),
            sendCommand: vi.fn(sendCommand),
        }
        window = {
            ...fakeWindow(),
            webContents: { send: vi.fn(), debugger: debuggee, on: vi.fn() },
        } as FakeWindow
        return debuggee
    }

    it('throttles the current window when Slow CPU turns on', async () => {
        const debuggee = throttleWindow(() => Promise.resolve({}))
        const kept = await invoke('dev:setThrottle', {
            ...getDevThrottle(),
            cpu: { on: true, level: '4×' },
        })
        expect(kept.cpu).toEqual({ on: true, level: '4×' })
        expect(debuggee.sendCommand).toHaveBeenCalledWith('Emulation.setCPUThrottlingRate', {
            rate: 4,
        })
        await expect(invoke('dev:throttle')).resolves.toEqual(kept)
    })

    it('turns Slow CPU back off and says why when it cannot start', async () => {
        throttleWindow(() => Promise.reject(new Error('Target closed')))
        const err = await rejection(
            invoke('dev:setThrottle', { ...getDevThrottle(), cpu: { on: true, level: '6×' } }),
        )
        expect(err.message).toBe("Couldn't throttle the CPU: Target closed")
        expect(getDevThrottle().cpu.on).toBe(false)
    })

    it('keeps the setting with no window to throttle', async () => {
        window = null
        const kept = await invoke('dev:setThrottle', {
            ...getDevThrottle(),
            cpu: { on: true, level: '6×' },
        })
        expect(kept.cpu.on).toBe(true)
    })
})
