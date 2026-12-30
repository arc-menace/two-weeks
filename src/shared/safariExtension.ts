// The Safari extension the Mac app carries (sc-775, docs/extension.md).

/** Starts with the app's own id, as an extension's should. */
export const SAFARI_EXTENSION_ID = 'com.electron.two-weeks.safari'

/** The script the extension runs, in its Application Scripts folder. The Swift handler repeats this (a test pins it). */
export const SAFARI_HOST_SCRIPT = 'two-weeks-host'

/** The first Safari that takes an extension from an app outside the App Store. */
export const MIN_SAFARI = '18.4'

export type SafariExtensionState =
    /** A dev run, which carries no extension. */
    | { kind: 'unsupported' }
    /** The extension would point at a disk image or a folder the app may leave. */
    | { kind: 'moveToApplications' }
    | { kind: 'oldSafari'; version: string }
    | { kind: 'ready' }

/** Whether Safari `version` ("18.3.1") is older than `MIN_SAFARI`. */
export function isOldSafari(version: string): boolean {
    const [major = 0, minor = 0] = version.split('.').map(Number)
    const [minMajor = 0, minMinor = 0] = MIN_SAFARI.split('.').map(Number)
    return major < minMajor || (major === minMajor && minor < minMinor)
}
