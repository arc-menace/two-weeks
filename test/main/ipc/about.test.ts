// The About section's data: the version main hands over, the license and the notices files.
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { GetAppVersion, GetLicense, GetThirdPartyNotices, initAbout } from '../../../src/main/about'
import { AppError } from '../../../src/main/handlers/shared'

let dir: string
let file: (name: string) => string

beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'two-weeks-about-'))
    file = (name) => path.join(dir, name)
    initAbout({
        version: '1.2.3',
        licenseFile: file('LICENSE'),
        noticesFiles: [file('NOTICES.txt'), file('npm-notices.txt')],
    })
})

afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
})

it('returns the version it was given', async () => {
    expect(await GetAppVersion()).toBe('1.2.3')
})

it('reads the license file', async () => {
    await writeFile(file('LICENSE'), 'GNU AFFERO GENERAL PUBLIC LICENSE\n')
    expect(await GetLicense()).toBe('GNU AFFERO GENERAL PUBLIC LICENSE\n')
})

it('names a missing license file in an AppError', async () => {
    const err = await GetLicense().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AppError)
    expect((err as AppError).message).toBe(`Missing license: ${file('LICENSE')}`)
})

it('joins the notices files in order', async () => {
    await writeFile(file('NOTICES.txt'), 'pandoc 3.12.1\nGPL-2.0-or-later\n')
    await writeFile(file('npm-notices.txt'), 'vue 3.5.41 (MIT)\n')
    expect(await GetThirdPartyNotices()).toBe(
        'pandoc 3.12.1\nGPL-2.0-or-later\n\n\nvue 3.5.41 (MIT)\n',
    )
})

it('names a missing notices file in an AppError', async () => {
    await writeFile(file('NOTICES.txt'), 'pandoc 3.12.1\n')
    const err = await GetThirdPartyNotices().catch((e: unknown) => e)
    expect(err).toBeInstanceOf(AppError)
    expect((err as AppError).message).toBe(
        `Missing third-party notices: ${file('npm-notices.txt')}`,
    )
})
