// The Settings page's About section: the app version, the license and the third-party notices.
import { readFile } from 'node:fs/promises'
import { AppError } from './handlers/shared'
import type { MessageKey } from '../i18n'

type About = { version: string; licenseFile: string; noticesFiles: string[] }

let about: About | null = null

/** Called once by main.ts, which knows the version and where the files ship. */
export function initAbout(next: About) {
    about = next
}

function current() {
    if (!about) throw new Error('initAbout() has not been called')
    return about
}

async function read(file: string, missing: MessageKey) {
    try {
        return await readFile(file, 'utf8')
    } catch {
        throw new AppError(missing, { file })
    }
}

export function GetAppVersion(): Promise<string> {
    return Promise.resolve(current().version)
}

export function GetLicense(): Promise<string> {
    return read(current().licenseFile, 'errors.app.about.missingLicense')
}

export async function GetThirdPartyNotices(): Promise<string> {
    const texts = await Promise.all(
        current().noticesFiles.map((file) => read(file, 'errors.app.about.missingNotices')),
    )
    return texts.map((t) => t.trimEnd()).join('\n\n\n') + '\n'
}
