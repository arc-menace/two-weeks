// The newest stable release on GitHub, for the platforms that can only be told about one.
import { siteFetch, userAgent } from '../http'
import { LATEST_RELEASE_API, parseLatestRelease } from '../../shared/appUpdate'

const TIMEOUT_MS = 15_000

/** Null when there is no release yet (GitHub answers 404) or it isn't one to offer. */
export async function fetchLatestRelease(): Promise<{ version: string; url: string } | null> {
    const response = await siteFetch(
        LATEST_RELEASE_API,
        { headers: { Accept: 'application/vnd.github+json', 'User-Agent': userAgent() } },
        { timeoutMs: TIMEOUT_MS },
    )
    if (response.status === 404) return null
    if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
    return parseLatestRelease(await response.json())
}
