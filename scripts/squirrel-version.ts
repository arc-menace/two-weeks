// The version Squirrel.Windows packages the app under. The launcher it leaves in the install folder opens
// the highest `app-<version>` folder, comparing `beta10` with `beta9` as text, so it would keep opening
// beta.9 after an update to beta.10 (docs/build.md, "Releases").

/** `1.0.0-beta.10` → `1.0.0-beta.x10`: one `x` per extra digit, since letters sort above digits. */
export function squirrelVersion(version: string): string {
    const [release = '', ...label] = version.split('+')[0]!.split('-')
    if (!label.length) return release
    const sortable = label
        .join('-')
        .replace(
            /\.(\d+)(?=\.|$)/g,
            (_, digits: string) => `.${'x'.repeat(digits.length - 1)}${digits}`,
        )
    return `${release}-${sortable}`
}
