// Which kind of build is running, so its icon and the tag by the logo can say so. Read from the build
// itself, never a setting: a stable install offered betas is a stable build until one is installed.

export type BuildChannel = 'stable' | 'beta' | 'dev'

/** Any semver pre-release (`1.0.0-beta.3`, `1.0.0-rc.1`) is a beta; a `-` after the `+` is build metadata. */
export function buildChannelFor(version: string, packaged: boolean): BuildChannel {
    if (!packaged) return 'dev'
    return version.split('+')[0]?.includes('-') ? 'beta' : 'stable'
}

/** The channel's files in assets/app-icon/, without an extension: each has an .icns, .ico, .png and .icon. */
export const appIconName = (channel: BuildChannel) =>
    channel === 'stable' ? 'icon' : `icon-${channel}`
