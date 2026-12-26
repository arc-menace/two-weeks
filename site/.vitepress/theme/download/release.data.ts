import { defineLoader } from 'vitepress'
import { LOCALE_CODES, LOCALES, type Locale } from '../../i18n/locales'
import { githubApi, releaseDate, versionOf } from '../github'
import { INSTALLERS } from './installers'

export interface ReleaseAsset {
    megabytes: number
    sha256?: string
}

export interface Release {
    version: string
    date: Record<Locale, string>
    assets: Record<string, ReleaseAsset>
}

export declare const data: Release | null

interface ApiRelease {
    tag_name: string
    published_at: string
    assets: { name: string; size: number; digest?: string | null }[]
}

// Read once at build time, so visitors never hit the API. A failed fetch (no release yet,
// private repo, rate limit) hides the version line; the stable download links still work.
export default defineLoader({
    async load(): Promise<Release | null> {
        try {
            return toRelease(await githubApi<ApiRelease>('releases/latest'))
        } catch (error) {
            console.warn(`No release info for the download page: ${(error as Error).message}`)
            return null
        }
    },
})

function toRelease(api: ApiRelease): Release {
    const assets: Record<string, ReleaseAsset> = {}
    for (const { file } of INSTALLERS) {
        const asset = api.assets.find((a) => a.name === file)
        if (!asset) continue
        assets[file] = {
            megabytes: Math.max(1, Math.round(asset.size / 1_000_000)),
            sha256: asset.digest?.startsWith('sha256:') ? asset.digest.slice(7) : undefined,
        }
    }
    const date = Object.fromEntries(
        LOCALE_CODES.map((locale) => [locale, releaseDate(api.published_at, LOCALES[locale].lang)]),
    ) as Record<Locale, string>
    return { version: versionOf(api.tag_name), date, assets }
}
