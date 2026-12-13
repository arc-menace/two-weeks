import { REPO_URL } from '../github'
import type { Platform } from './platform'

export interface Installer {
    platform: Exclude<Platform, 'unknown'>
    // The stable name each release also uploads under (docs/build.md, "Site"). Renaming one breaks
    // every download link to it.
    file: string
    label: string
    detail: string
    nextStep: string
    command?: string
}

export const INSTALLERS: Installer[] = [
    {
        platform: 'mac',
        file: 'two-weeks-mac-universal.dmg',
        label: 'macOS',
        detail: 'Apple silicon and Intel',
        nextStep: 'Open the downloaded .dmg and drag two weeks into Applications.',
    },
    {
        platform: 'windows',
        file: 'two-weeks-win-x64-Setup.exe',
        label: 'Windows',
        detail: 'Windows 10 and later',
        nextStep:
            'Run the installer. If Windows SmartScreen stops it, choose "More info", then "Run anyway".',
    },
    {
        platform: 'linux',
        file: 'two-weeks-linux-amd64.deb',
        label: 'Linux (.deb)',
        detail: 'Debian, Ubuntu and similar',
        nextStep: 'Install it from the folder you saved it to:',
        command: 'sudo apt install ./two-weeks-linux-amd64.deb',
    },
    {
        platform: 'linux',
        file: 'two-weeks-linux-x86_64.rpm',
        label: 'Linux (.rpm)',
        detail: 'Fedora, RHEL and similar',
        nextStep: 'Install it from the folder you saved it to:',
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
