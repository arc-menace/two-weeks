// Finds a company's job board from links on its site and reads the board's public API for a
// count of open roles by department and location. A board with no public API is still named,
// so the user and the AI know where to look.
import { companyNameKey } from '../../shared/companyName'
import type { JobBoardProvider, JobsProfile } from '../../shared/companyProfile'
import { getHtml, getJson, MAX_CAREERS_HTML_BYTES } from './request'
import { isObj, list, str, tally, type Obj } from './values'

type Board = {
    provider: JobBoardProvider
    slug: string
    boardUrl: string
    host?: string
    // Lever only: its EU boards need api.eu.lever.co.
    eu?: boolean
}

const enc = encodeURIComponent

/** A url on a known job board host, as the board it belongs to. */
export function detectBoard(raw: string): Board | null {
    let url: URL
    try {
        url = new URL(raw.replace(/&amp;/g, '&'))
    } catch {
        return null
    }
    const host = url.hostname.toLowerCase()
    const segment = url.pathname.split('/').filter(Boolean)[0] ?? ''
    const sub = host.split('.')[0]!
    const board = (
        provider: JobBoardProvider,
        slug: string | null | undefined,
        boardUrl: string,
        extra = {},
    ) => (slug && /^[\w.-]+$/.test(slug) ? { provider, slug, boardUrl, ...extra } : null)

    let m: RegExpMatchArray | null
    if (/^(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io$/.test(host)) {
        const slug = segment === 'embed' ? url.searchParams.get('for') : segment
        return board('greenhouse', slug, `https://${host}/${slug}`)
    }
    if ((m = host.match(/^boards-api(\.eu)?\.greenhouse\.io$/))) {
        const slug = url.pathname.match(/\/boards\/([^/]+)/)?.[1]
        return board('greenhouse', slug, `https://job-boards${m[1] ?? ''}.greenhouse.io/${slug}`)
    }
    if ((m = host.match(/^jobs(\.eu)?\.lever\.co$/)))
        return board('lever', segment, `https://${host}/${segment}`, { eu: Boolean(m[1]) })
    if (host === 'jobs.ashbyhq.com') return board('ashby', segment, `https://${host}/${segment}`)
    if (host === 'apply.workable.com' && !['j', 'api'].includes(segment))
        return board('workable', segment, `https://${host}/${segment}`)
    if (/^(?:jobs|careers)\.smartrecruiters\.com$/.test(host))
        return board('smartrecruiters', segment, `https://jobs.smartrecruiters.com/${segment}`)
    if (/\.myworkdayjobs\.com$/.test(host)) {
        const parts = url.pathname.split('/').filter(Boolean)
        const site = /^[a-z]{2}-[A-Z]{2}$/.test(parts[0] ?? '') ? parts[1] : parts[0]
        return board('workday', site, `https://${host}/${site}`, { host })
    }
    const bySubdomain: [RegExp, JobBoardProvider][] = [
        [/^[\w-]+\.recruitee\.com$/, 'recruitee'],
        [/^[\w-]+\.bamboohr\.com$/, 'bamboohr'],
        [/^[\w-]+\.teamtailor\.com$/, 'teamtailor'],
        [/^[\w-]+\.breezy\.hr$/, 'breezy'],
        [/^[\w-]+\.jobs\.personio\.(?:de|com)$/, 'personio'],
    ]
    for (const [pattern, provider] of bySubdomain) {
        if (pattern.test(host) && !['www', 'app', 'api'].includes(sub))
            return board(provider, sub, `https://${host}`)
    }
    if (host === 'jobs.jobvite.com') return board('jobvite', segment, `https://${host}/${segment}`)
    if (host === 'ats.rippling.com') return board('rippling', segment, `https://${host}/${segment}`)
    if ((m = host.match(/^(?:careers-)?([\w-]+)\.icims\.com$/)) && m[1] !== 'www')
        return board('icims', m[1], `https://${host}`)
    return null
}

const BOARD_URL =
    /https?:\/\/(?:[\w-]+\.)*(?:greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|smartrecruiters\.com|myworkdayjobs\.com|recruitee\.com|bamboohr\.com|teamtailor\.com|breezy\.hr|personio\.(?:de|com)|jobvite\.com|rippling\.com|icims\.com)[^\s"'<>\\)]*/gi

/** The board most linked from these pages. Counted rather than first-found, since a page can
 *  link a partner's board in a blog post. */
export function findBoard(pages: string[]): Board | null {
    const counts = new Map<string, { board: Board; count: number }>()
    for (const page of pages) {
        for (const match of page.matchAll(BOARD_URL)) {
            const board = detectBoard(match[0])
            if (!board) continue
            const key = `${board.provider}:${board.slug.toLowerCase()}`
            const entry = counts.get(key) ?? { board, count: 0 }
            entry.count++
            counts.set(key, entry)
        }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count)[0]?.board ?? null
}

type Posting = { department: string | null; location: string | null; remote: boolean | null }

function summarize(board: Board, postings: Posting[], count = postings.length): JobsProfile {
    const remote = postings.some((p) => p.remote !== null)
        ? postings.filter((p) => p.remote).length
        : null
    return {
        provider: board.provider,
        boardUrl: board.boardUrl,
        count,
        sampled: postings.length < count ? postings.length : null,
        departments: tally(postings.map((p) => p.department)),
        locations: tally(postings.map((p) => p.location)),
        remote,
    }
}

const objs = (value: unknown): Obj[] => list(value).filter(isObj)

/** Drops a leading cost-center code ("1185 Account Executives") and Greenhouse's placeholder. */
function departmentName(value: unknown): string | null {
    const name = str(value)?.replace(/^\d{3,}\s+/, '')
    return name && name !== 'No Department' ? name : null
}
const label = (value: unknown) =>
    isObj(value) ? (str(value.label) ?? str(value.name)) : str(value)

async function readGreenhouse(board: Board): Promise<JobsProfile | null> {
    // EU boards too: boards-api.eu.greenhouse.io has no DNS record, and this host serves them.
    const data = await getJson(
        `https://boards-api.greenhouse.io/v1/boards/${enc(board.slug)}/departments`,
    )
    if (!isObj(data)) return null
    // Jobs sit on the leaf departments. Parents read worse, not better: they are often internal
    // groupings ("D3", "GTM").
    const byId = new Map<unknown, Posting>()
    for (const department of objs(data.departments)) {
        for (const job of objs(department.jobs)) {
            if (byId.has(job.id)) continue
            const location = isObj(job.location) ? str(job.location.name) : null
            byId.set(job.id, {
                department: departmentName(department.name),
                location,
                remote: location ? /\bremote\b/i.test(location) : null,
            })
        }
    }
    return summarize(board, [...byId.values()])
}

async function readLever(board: Board): Promise<JobsProfile | null> {
    const data = await getJson(
        `https://api${board.eu ? '.eu' : ''}.lever.co/v0/postings/${enc(board.slug)}?mode=json`,
    )
    if (!Array.isArray(data)) return null
    return summarize(
        board,
        objs(data).map((job) => {
            const categories = isObj(job.categories) ? job.categories : {}
            return {
                department: str(categories.department) ?? str(categories.team),
                location: str(categories.location),
                remote:
                    typeof job.workplaceType === 'string' ? job.workplaceType === 'remote' : null,
            }
        }),
    )
}

async function readAshby(board: Board): Promise<JobsProfile | null> {
    const data = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${enc(board.slug)}`)
    if (!isObj(data) || !Array.isArray(data.jobs)) return null
    return summarize(
        board,
        objs(data.jobs)
            .filter((job) => job.isListed !== false)
            .map((job) => ({
                department: str(job.department),
                location: str(job.location),
                remote: job.workplaceType === 'Remote' || job.isRemote === true,
            })),
    )
}

async function readWorkable(board: Board): Promise<JobsProfile | null> {
    const data = await getJson(
        `https://apply.workable.com/api/v1/widget/accounts/${enc(board.slug)}`,
    )
    if (!isObj(data) || !Array.isArray(data.jobs)) return null
    return summarize(
        board,
        objs(data.jobs).map((job) => ({
            department: str(job.department),
            location: [str(job.city), str(job.country)].filter(Boolean).join(', ') || null,
            remote: job.telecommuting === true,
        })),
    )
}

async function readSmartRecruiters(board: Board): Promise<JobsProfile | null> {
    const data = await getJson(
        `https://api.smartrecruiters.com/v1/companies/${enc(board.slug)}/postings?limit=100`,
    )
    if (!isObj(data) || typeof data.totalFound !== 'number' || data.totalFound === 0) return null
    const postings = objs(data.content).map((job) => {
        const location = isObj(job.location) ? job.location : {}
        return {
            department: label(job.department) ?? label(job.function),
            location: str(location.fullLocation) ?? str(location.city),
            remote: location.remote === true,
        }
    })
    return summarize(board, postings, data.totalFound)
}

async function readRecruitee(board: Board): Promise<JobsProfile | null> {
    const data = await getJson(`https://${enc(board.slug)}.recruitee.com/api/offers/`)
    if (!isObj(data) || !Array.isArray(data.offers)) return null
    return summarize(
        board,
        objs(data.offers).map((job) => ({
            department: str(job.department),
            location: str(job.location),
            remote: job.remote === true,
        })),
    )
}

type Facet = { param: string; label: string; values: { name: string; count: number }[] }

/** Workday nests some facets (location type under locationMainGroup); flattened here. */
function workdayFacets(value: unknown, out: Facet[] = []): Facet[] {
    for (const facet of objs(value)) {
        const values = objs(facet.values)
        if (values.some((v) => Array.isArray(v.values))) workdayFacets(values, out)
        else
            out.push({
                param: str(facet.facetParameter) ?? '',
                label: str(facet.descriptor) ?? '',
                values: values.flatMap((v) =>
                    typeof v.descriptor === 'string' && typeof v.count === 'number'
                        ? [{ name: v.descriptor, count: v.count }]
                        : [],
                ),
            })
    }
    return out
}

/** Workday's job search API is POST-only, but its facets give exact counts for the whole board
 *  in one small request. */
async function readWorkday(board: Board): Promise<JobsProfile | null> {
    const tenant = board.host!.split('.')[0]!
    const data = await getJson(
        `https://${board.host}/wday/cxs/${enc(tenant)}/${enc(board.slug)}/jobs`,
        {
            method: 'POST',
            body: { appliedFacets: {}, limit: 1, offset: 0, searchText: '' },
        },
    )
    if (!isObj(data) || typeof data.total !== 'number') return null
    const facets = workdayFacets(data.facets)
    const find = (pattern: RegExp) =>
        facets.find((f) => pattern.test(f.param) || pattern.test(f.label))
    const top = (facet: Facet | undefined) =>
        (facet?.values ?? []).sort((a, b) => b.count - a.count).slice(0, 8)
    const remote =
        find(/location ?type/i)?.values.find((v) => /remote/i.test(v.name))?.count ?? null
    return {
        provider: 'workday',
        boardUrl: board.boardUrl,
        count: data.total,
        sampled: null,
        departments: top(find(/jobFamily|job ?category|job ?family/i)),
        locations: top(find(/^locations$|locationCountry|^country$/i)),
        remote,
    }
}

const READERS: Partial<Record<JobBoardProvider, (board: Board) => Promise<JobsProfile | null>>> = {
    greenhouse: readGreenhouse,
    lever: readLever,
    ashby: readAshby,
    workable: readWorkable,
    smartrecruiters: readSmartRecruiters,
    recruitee: readRecruitee,
    workday: readWorkday,
}

async function readBoard(board: Board): Promise<JobsProfile | null> {
    const reader = READERS[board.provider]
    if (!reader) {
        return {
            provider: board.provider,
            boardUrl: board.boardUrl,
            count: null,
            sampled: null,
            departments: [],
            locations: [],
            remote: null,
        }
    }
    return reader(board)
}

/** Greenhouse is the one board that names its owner, so a guessed slug can be checked. Others
 *  are never guessed: "apple" on Lever need not be Apple. */
async function guessGreenhouse(slugs: string[], names: string[]): Promise<Board | null> {
    const keys = new Set(names.map(companyNameKey).filter(Boolean))
    for (const slug of slugs) {
        const data = await getJson(`https://boards-api.greenhouse.io/v1/boards/${enc(slug)}`)
        if (isObj(data) && typeof data.name === 'string' && keys.has(companyNameKey(data.name)))
            return {
                provider: 'greenhouse',
                slug,
                boardUrl: `https://job-boards.greenhouse.io/${slug}`,
            }
    }
    return null
}

/**
 * Board links on the homepage, then on the careers page, then a checked guess at a Greenhouse
 * slug from the domain and the company's name. Null only when every request was answered (a 404
 * is an answer); a failed one throws, so the source is recorded as an error rather than 'none'.
 */
export async function findJobs(
    pages: string[],
    careersUrl: string | null,
    host: string,
    names: string[],
): Promise<JobsProfile | null> {
    let board = findBoard(pages)
    // A homepage that renders its nav in JS has no careers link; /careers is the usual spot.
    const careers = careersUrl ?? `https://${host}/careers`
    if (!board) board = detectBoard(careers)
    // A careers page that failed (offline, 5xx, a block) leaves "no board" unknown, not answered.
    let careersFailed: Error | null = null
    if (!board) {
        try {
            const page = await getHtml(careers, MAX_CAREERS_HTML_BYTES)
            if (page) board = detectBoard(page.url) ?? findBoard([page.html])
        } catch (err) {
            careersFailed = err instanceof Error ? err : new Error(String(err))
        }
    }
    if (!board) {
        const slugs = [
            host.split('.')[0]!,
            ...names.map((n) => companyNameKey(n).replace(/ /g, '')),
        ]
        board = await guessGreenhouse([...new Set(slugs.filter(Boolean))], names)
    }
    if (board) return readBoard(board)
    if (careersFailed) throw careersFailed
    return null
}
