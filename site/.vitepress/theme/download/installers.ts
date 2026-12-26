import type { Catalog } from '../../i18n'
import { REPO_URL } from '../github'
import type { Platform } from './platform'

export interface Installer {
    /** Its text in each language's catalog: what it runs on and what to do once it downloads. */
    id: keyof Catalog['download']['installers']
    platform: Exclude<Platform, 'unknown'>
    // The stable name each release also uploads under (docs/build.md, "Site"). Renaming one breaks
    // every download link to it.
    file: string
    label: string
    command?: string
}

export const INSTALLERS: Installer[] = [
    {
        id: 'mac',
        platform: 'mac',
        file: 'two-weeks-mac-universal.dmg',
        label: 'macOS',
    },
    {
        id: 'windows',
        platform: 'windows',
        file: 'two-weeks-win-x64-Setup.exe',
        label: 'Windows',
    },
    {
        id: 'deb',
        platform: 'linux',
        file: 'two-weeks-linux-amd64.deb',
        label: 'Linux (.deb)',
        command: 'sudo apt install ./two-weeks-linux-amd64.deb',
    },
    {
        id: 'rpm',
        platform: 'linux',
        file: 'two-weeks-linux-x86_64.rpm',
        label: 'Linux (.rpm)',
        command: 'sudo dnf install ./two-weeks-linux-x86_64.rpm',
    },
]

export function installersFor(platform: Platform): Installer[] {
    return INSTALLERS.filter((installer) => installer.platform === platform)
}

// Always the newest release's file, so the link never goes stale.
export function downloadUrl(installer: Installer): string {
    return `${REPO_URL}/releases/latest/download/${installer.file}`
}

export const PLATFORM_NAMES: Record<Installer['platform'], string> = {
    mac: 'macOS',
    windows: 'Windows',
    linux: 'Linux',
}
