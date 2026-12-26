export const REPO = 'arc-menace/two-weeks'
export const REPO_URL = `https://github.com/${REPO}`

// Build time only (data loaders). GITHUB_TOKEN lifts the anonymous 60/hour limit in CI.
export async function githubApi<T>(
    path: string,
    accept = 'application/vnd.github+json',
): Promise<T> {
    const token = process.env.GITHUB_TOKEN
    const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
        headers: { accept, ...(token ? { authorization: `Bearer ${token}` } : {}) },
        signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`GitHub API ${res.status}`)
    return (await res.json()) as T
}

// Formatted at build time so the prerendered text and the hydrated text match.
export function releaseDate(iso: string, lang: string): string {
    return new Date(iso).toLocaleDateString(lang, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
    })
}

export function versionOf(tag: string): string {
    return tag.replace(/^v/, '')
}
