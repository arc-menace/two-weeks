// What the app knows about a newer release, and which platforms can install one (docs/build.md, Updates).
import { REPO, REPO_URL } from './support'

/**
 * `install`: Squirrel downloads it and a restart applies it. `notify`: the app only links to the release,
 * since a .deb or .rpm can't replace itself. `none`: a dev build, which never checks.
 */
export type UpdateMode = 'install' | 'notify' | 'none'

export type UpdateState =
    | { kind: 'unsupported' }
    | { kind: 'idle' }
    | { kind: 'checking' }
    | { kind: 'upToDate' }
    /** Install mode: a newer release is downloading. Squirrel doesn't name it until it's done. */
    | { kind: 'downloading' }
    /** Install mode: a restart applies it. Squirrel.Mac gives no name, so version can be null. */
    | { kind: 'ready'; version: string | null }
    /** Notify mode: the release page to get it from. */
    | { kind: 'available'; version: string; url: string }
    | { kind: 'failed' }

/** Linux notifies: a .deb or .rpm can't replace itself. macOS installs from the signed universal zip. */
const INSTALLS: readonly string[] = ['win32', 'darwin']

/**
 * `inApplications` is macOS's: Squirrel.Mac can't replace an app on the mounted DMG or one
 * translocated from Downloads, so there it only notifies rather than failing every check unseen.
 */
export function updateModeFor(
    platform: string,
    packaged: boolean,
    inApplications = true,
): UpdateMode {
    if (!packaged) return 'none'
    if (platform === 'darwin' && !inApplications) return 'notify'
    return INSTALLS.includes(platform) ? 'install' : 'notify'
}

/** update.electronjs.org serves Squirrel's feed from the repo's GitHub releases. */
export const squirrelFeedUrl = (platform: string, arch: string, version: string) =>
    `https://update.electronjs.org/${REPO}/${platform}-${arch}/${version}`

/** Skips drafts and pre-releases, so a beta never offers itself to a stable install. */
export const LATEST_RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`

type Version = { core: [number, number, number]; pre: string | null }

function parseVersion(text: string): Version | null {
    const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
        text.trim(),
    )
    if (!match) return null
    return { core: [Number(match[1]), Number(match[2]), Number(match[3])], pre: match[4] ?? null }
}

/** Semver's pre-release order: dot-separated, numbers by value and below words, words by ASCII. */
function comparePre(a: string, b: string): number {
    const left = a.split('.')
    const right = b.split('.')
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
        const x = left[i]
        const y = right[i]
        // A longer label wins when the shorter is its prefix: beta.1 is after beta.
        if (x === undefined) return -1
        if (y === undefined) return 1
        if (x === y) continue
        const xNumeric = /^\d+$/.test(x)
        const yNumeric = /^\d+$/.test(y)
        if (xNumeric && yNumeric) return Number(x) - Number(y)
        if (xNumeric !== yNumeric) return xNumeric ? -1 : 1
        return x < y ? -1 : 1
    }
    return 0
}

/** Semver order, so a tag that doesn't parse is never offered. */
export function isNewerVersion(candidate: string, current: string): boolean {
    const next = parseVersion(candidate)
    const now = parseVersion(current)
    if (!next || !now) return false
    for (const [i, part] of next.core.entries()) {
        const other = now.core[i] ?? 0
        if (part !== other) return part > other
    }
    if (next.pre === now.pre) return false
    // 1.0.0 is newer than 1.0.0-beta.3
    if (next.pre === null) return true
    if (now.pre === null) return false
    return comparePre(next.pre, now.pre) > 0
}

/** A release from GitHub's `releases/latest`; null when it isn't one we can offer. */
export function parseLatestRelease(body: unknown): { version: string; url: string } | null {
    if (typeof body !== 'object' || body === null) return null
    const { tag_name: tag, html_url: url } = body as Record<string, unknown>
    if (typeof tag !== 'string' || typeof url !== 'string') return null
    if (!parseVersion(tag) || !url.startsWith('https://github.com/')) return null
    return { version: tag.replace(/^v/, ''), url }
}

/** Dev tools: a state to show the update UI in on any OS, whatever main really found. */
export const UPDATE_PREVIEWS = {
    unsupported: { kind: 'unsupported' },
    idle: { kind: 'idle' },
    checking: { kind: 'checking' },
    upToDate: { kind: 'upToDate' },
    downloading: { kind: 'downloading' },
    ready: { kind: 'ready', version: '9.9.9' },
    readyUnnamed: { kind: 'ready', version: null },
    available: { kind: 'available', version: '9.9.9', url: `${REPO_URL}/releases` },
    failed: { kind: 'failed' },
} as const satisfies Record<string, UpdateState>

export type UpdatePreview = keyof typeof UPDATE_PREVIEWS
export const UPDATE_PREVIEW_IDS = Object.keys(UPDATE_PREVIEWS) as UpdatePreview[]
