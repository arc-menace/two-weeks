// "Read with AI" on the Add modal: one short AI session per read. The model gets
// the trimmed page and what the parsers found, and answers with a tagged JSON
// block (format in prompts/listing-parse/system.md). It is untrusted, so every
// field goes through the parsers' own normalizers; a block that can't be read
// is sent back once, then the read fails.
import { prepareAiTask, type AiTask } from './aiTask'
import { askParsed, AiTurns, TurnsClosedError } from './aiTurns'
import { fillPrompt, readPrompt } from './prompts'
import {
    cleanText,
    descriptionHtml,
    isObj,
    mapEmployment,
    mapSeniority,
    mapWorkplace,
    parseDate,
    siteUrl,
} from '../listing/normalize'
import { basePackage, payFromNumbers } from '../listing/pay'
import {
    ParseListingUrlWithAi,
    trackListingRead,
    type ListingAiReader,
} from '../listing/parseListing'
import { isValidOnsiteDays, isValidTravelPercent } from '../../shared/jobListing'
import { isValidSkillYears, normalizeListingSkills } from '../../shared/skills'
import type { ParsedListing } from '../../shared/listingImport'
import type { JobListingSkill } from '../../models'
import { GetJournalSkillNames } from '../handlers/skillHandler'

const PROMPT_DIR = 'listing-parse'
const RESULT_TAG = 'listing'
export const RESULT_OPEN = `<${RESULT_TAG}>`
export const RESULT_CLOSE = `</${RESULT_TAG}>`

/** About 25k tokens of page; a listing is near the top, the rest is footer. */
const MAX_PAGE_CHARS = 100_000
/** The parsers' description, sent only as a preview: the page already holds it. */
const FOUND_DESCRIPTION_CHARS = 600
const MAX_TEXT = 500
const MAX_DESCRIPTION = 100_000
const MAX_SKILLS = 30
/** Longer is a requirement sentence, not a skill. */
const MAX_SKILL_NAME = 60
/** Enough for any real journal; a cap keeps a huge one from crowding the page out. */
const MAX_JOURNAL_SKILLS = 300
const TIMEOUT_MS = 120_000

type Parsed = { listing: Partial<ParsedListing> } | { error: string }

const text = (value: unknown) => cleanText(value)?.slice(0, MAX_TEXT) ?? null

function pay(value: unknown) {
    if (!isObj(value)) return null
    return basePackage(payFromNumbers(value.min, value.max, value.currency, value.period))
}

/** One rule for both sides, so a journal name offered to the model survives being copied back. */
const fitsSkillName = (name: string) => name.trim().length <= MAX_SKILL_NAME

/** One skill as the model wrote it; a bare name has no years. */
function skillItem(item: unknown): JobListingSkill | null {
    const { name, years } =
        typeof item === 'string' ? { name: item, years: null } : isObj(item) ? item : {}
    if (typeof name !== 'string' || !fitsSkillName(name)) return null
    // A bad figure loses only the years, since the skill itself is still asked for.
    const valid = typeof years === 'number' && isValidSkillYears(years)
    return { name, years: valid ? years : null }
}

function skills(value: unknown) {
    if (!Array.isArray(value)) return null
    const items = value.map(skillItem).filter((s): s is JobListingSkill => s !== null)
    const list = (normalizeListingSkills(items) ?? []).slice(0, MAX_SKILLS)
    return list.length ? list : null
}

/** The block in a finished turn's text, every field normalized. */
export function parseListingBlock(turnText: string, base: string): Parsed {
    const open = turnText.indexOf(RESULT_OPEN)
    if (open === -1) return { error: `There is no ${RESULT_OPEN} block.` }
    const close = turnText.indexOf(RESULT_CLOSE, open)
    if (close === -1) return { error: `The block has no closing ${RESULT_CLOSE} tag.` }

    const body = turnText
        .slice(open + RESULT_OPEN.length, close)
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
    let raw: unknown
    try {
        raw = JSON.parse(body)
    } catch (err) {
        return { error: `The block is not valid JSON: ${(err as Error).message}` }
    }
    if (!isObj(raw)) return { error: 'The block must be a JSON object.' }

    const description =
        typeof raw.description === 'string' && raw.description.length <= MAX_DESCRIPTION
            ? descriptionHtml(raw.description, base)
            : null
    const days = raw.onsiteDaysPerWeek
    const travel = raw.travelPercent
    return {
        listing: {
            jobTitle: text(raw.jobTitle),
            companyName: text(raw.companyName),
            companyUrl: siteUrl(raw.companyUrl, new URL(base).hostname),
            description,
            datePosted: typeof raw.datePosted === 'string' ? parseDate(raw.datePosted) : null,
            ...mapEmployment([raw.employmentType, raw.engagementType]),
            workplaceType: mapWorkplace(raw.workplaceType),
            onsiteDaysPerWeek: typeof days === 'number' && isValidOnsiteDays(days) ? days : null,
            location: text(raw.location),
            travelPercent:
                typeof travel === 'number' && isValidTravelPercent(travel) ? travel : null,
            seniority: mapSeniority(raw.seniority),
            skills: skills(raw.skills),
            compensation: pay(raw.pay),
        },
    }
}

/** What the parsers found, in the block's own field names. */
function foundForPrompt(found: ParsedListing) {
    const base = found.compensation?.items.find((i) => i.kind === 'base')
    const description = found.description
    return {
        ...found,
        description:
            description && description.length > FOUND_DESCRIPTION_CHARS
                ? `${description.slice(0, FOUND_DESCRIPTION_CHARS)}… (${description.length} characters)`
                : description,
        datePosted: found.datePosted?.toISOString().slice(0, 10) ?? null,
        skills: found.skills,
        compensation: undefined,
        pay: base
            ? {
                  min: base.amountMin === null ? null : base.amountMin / 100,
                  max: base.amountMax === null ? null : base.amountMax / 100,
                  currency: found.compensation?.currency ?? null,
                  period: base.period,
              }
            : null,
    }
}

/** Every skill name the journal uses, so the model can spell a listing's the same way. */
async function journalSkillNames(): Promise<string[]> {
    try {
        return (await GetJournalSkillNames()).filter(fitsSkillName).slice(0, MAX_JOURNAL_SKILLS)
    } catch (err) {
        // Only a spelling hint, so a journal that can't be read shouldn't fail the read.
        console.warn('[listing-parse] journal skills not read:', err)
        return []
    }
}

/** A ListingAiReader that stops the session when `signal` aborts. */
export function listingAiReader(task: AiTask, signal: AbortSignal): ListingAiReader {
    return async (page, found) => {
        const request = await readPrompt(PROMPT_DIR, 'request.md')
        if (signal.aborted) return {}
        const journal = await journalSkillNames()
        if (signal.aborted) return {}

        const turns = await AiTurns.open(task, {
            signal,
            timeoutMs: TIMEOUT_MS,
            // No full stop, like the Add modal's other read errors.
            timeoutMessage: 'errors.ai.listingParse.timedOut',
        })
        try {
            return await askParsed(
                turns,
                fillPrompt(request, {
                    url: page.url,
                    found: JSON.stringify(foundForPrompt(found), null, 2),
                    // JSON, since a tag may hold a comma ("CI, CD").
                    journalSkills: JSON.stringify(journal),
                    page: page.html.slice(0, MAX_PAGE_CHARS),
                }),
                RESULT_TAG,
                (reply) => {
                    const parsed = parseListingBlock(reply, page.url)
                    return 'listing' in parsed ? { value: parsed.listing } : parsed
                },
                1,
            )
        } catch (err) {
            // Only a cancelled read ends this way; the caller drops its result.
            if (err instanceof TurnsClosedError) return {}
            throw err
        } finally {
            turns.close()
        }
    }
}

/** `listing:parseUrl` with the AI layer added; CancelParseListingUrl stops it too. */
export async function ParseListingUrlUsingAi(requestId: string, rawUrl: string) {
    // Before the fetch, so a read that can't use AI costs no page load.
    const task = await prepareAiTask('listing-parse')
    return trackListingRead(
        'ai',
        ParseListingUrlWithAi(requestId, rawUrl, (signal) => listingAiReader(task, signal)),
    )
}
