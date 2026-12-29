// `apps edit`: an application's listing fields, origin and notes.
import type { Company, CompanyLocation, JobListingSkill, JobListingUpdate } from '../../../models'
import {
    APPLICATION_ORIGINS,
    applicationTrackerUpdateOf,
    originFromText,
} from '../../../shared/applicationTracker'
import { hasCommute } from '../../../shared/commute'
import { findCompanyByName, newCompanyNamed } from '../../../shared/companyName'
import {
    EMPLOYMENT_TYPES,
    ENGAGEMENT_TYPES,
    hasContractLength,
    hasOnsiteDays,
    jobListingUpdateOf,
    SENIORITY_LEVELS,
    WORKPLACE_TYPES,
} from '../../../shared/jobListing'
import { CliError, type Connection } from '../../connection'
import { resolveId, shortId } from '../../format'
import { describeTracker, resolveTracker } from '../../lookup'
import {
    dayValue,
    intValue,
    listValue,
    textFileValue,
    textValue,
    usageError,
    type Command,
    type Output,
    type Values,
} from '../../spec'

/** Skills as `--skills` takes them back: `name:years`. */
export const skillsText = (skills: JobListingSkill[]) =>
    skills.map((s) => (s.years === null ? s.name : `${s.name}:${s.years}`)).join(', ')

export const officeName = (location: CompanyLocation) => location.label ?? location.address

/** A known value by value or label (any case), else the text as given: the columns are open text. */
function typeValue(
    values: Values,
    name: string,
    known: readonly { value: string; label: string }[],
): string | null | undefined {
    const text = textValue(values, name)
    if (text == null) return text
    const key = text.toLowerCase()
    const match = known.find((k) => k.value.toLowerCase() === key || k.label.toLowerCase() === key)
    return match?.value ?? text
}

/** `name` or `name:years`, comma separated; an empty value clears them. */
function skillsValue(values: Values): JobListingSkill[] | undefined {
    const given = listValue(values, 'skills')
    return given?.map((s) => {
        // Only a number after the last colon is years, so "ISO 27001:2022" stays a name; the handler checks the range.
        const match = /^(.*?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(s)
        return match ? { name: match[1]!, years: Number(match[2]) } : { name: s, years: null }
    })
}

/** Notes keep their text as typed; blank notes save as none, as the pane saves them. */
async function notesValue(values: Values): Promise<string | null | undefined> {
    if (values.notes !== undefined && values['notes-file'] !== undefined)
        usageError('Give --notes or --notes-file, not both')
    if (values['notes-file'] !== undefined) return textFileValue(values, 'notes-file')
    const value = values.notes
    if (value === undefined) return undefined
    if (typeof value !== 'string') usageError('--notes takes a value')
    return value.trim() ? value : null
}

/** An existing company by name, as the pickers and `apps add` match one, else the name to create. */
function companyPick(companies: Company[], name: string | null | undefined) {
    if (name === undefined) return undefined
    if (name === null) return { id: null, create: null }
    const existing = findCompanyByName(companies, name)
    return existing ? { id: existing.id, create: null } : { id: null, create: name }
}

type CompanyPick = NonNullable<ReturnType<typeof companyPick>>

const newCompanyOf = (pick: CompanyPick | undefined) =>
    pick?.create ? newCompanyNamed(pick.create) : null

const LISTING_FLAGS = [
    'title',
    'company',
    'listed-by',
    'url',
    'date-posted',
    'employment',
    'engagement',
    'contract-months',
    'workplace',
    'onsite-days',
    'location',
    'travel',
    'seniority',
    'office',
    'skills',
    'description',
]
/** Written on the application rather than its listing. */
const TRACKER_FLAGS = ['origin', 'notes', 'notes-file']

export async function editApp(app: Connection, id: string, values: Values): Promise<Output> {
    if (![...LISTING_FLAGS, ...TRACKER_FLAGS].some((f) => values[f] !== undefined))
        usageError(
            `Nothing to change. Give ${[...LISTING_FLAGS, 'origin', 'notes'].map((f) => `--${f}`).join(', ')}`,
        )
    // Every flag is parsed before anything is written.
    const title = textValue(values, 'title')
    const companyName = textValue(values, 'company')
    const hirerName = textValue(values, 'listed-by')
    const url = textValue(values, 'url')
    const datePosted = dayValue(values, 'date-posted')
    const employment = typeValue(values, 'employment', EMPLOYMENT_TYPES)
    const engagement = typeValue(values, 'engagement', ENGAGEMENT_TYPES)
    const contractMonths = intValue(values, 'contract-months')
    const workplace = typeValue(values, 'workplace', WORKPLACE_TYPES)
    const onsiteDays = intValue(values, 'onsite-days')
    const location = textValue(values, 'location')
    const travel = intValue(values, 'travel')
    const seniority = typeValue(values, 'seniority', SENIORITY_LEVELS)
    const officeGiven = textValue(values, 'office')
    const skills = skillsValue(values)
    const description = await textFileValue(values, 'description')
    const originGiven = textValue(values, 'origin')
    const notes = await notesValue(values)

    const [tracker, companies, locations] = await Promise.all([
        resolveTracker(app, id),
        app.call('company:getAll'),
        app.call('companyLocation:getAll'),
    ])
    const listing = tracker.jobListing
    const current = jobListingUpdateOf(listing)
    const company = companyPick(companies, companyName)
    const hirer = companyPick(companies, hirerName)
    const companyId = company ? company.id : current.companyId

    let companyLocationId = current.companyLocationId
    // LIST-10: another company's offices aren't this one's.
    if (company && company.id !== current.companyId) companyLocationId = null
    if (officeGiven === null) companyLocationId = null
    if (officeGiven) {
        const name = company?.create ?? (companies.find((c) => c.id === companyId)?.name || null)
        if (!name) throw new CliError('The listing has no company, so it has no offices.')
        const offices = locations.filter((l) => companyId !== null && l.companyId === companyId)
        if (!offices.length) throw new CliError(`${name} has no offices.`)
        const key = officeGiven.toLowerCase()
        const named = offices.filter((l) => officeName(l).toLowerCase() === key)
        companyLocationId =
            named.length === 1
                ? named[0]!.id
                : resolveId(offices, officeGiven, 'office', officeName).id
    }

    const next: JobListingUpdate = {
        ...current,
        jobTitle: title === undefined ? current.jobTitle : (title ?? ''),
        jobListingUrl: url === undefined ? current.jobListingUrl : url,
        datePosted: datePosted === undefined ? current.datePosted : datePosted,
        employmentType: employment === undefined ? current.employmentType : employment,
        engagementType: engagement === undefined ? current.engagementType : engagement,
        contractLengthMonths:
            contractMonths === undefined ? current.contractLengthMonths : contractMonths,
        workplaceType: workplace === undefined ? current.workplaceType : workplace,
        onsiteDaysPerWeek: onsiteDays === undefined ? current.onsiteDaysPerWeek : onsiteDays,
        location: location === undefined ? current.location : location,
        travelPercent: travel === undefined ? current.travelPercent : travel,
        seniority: seniority === undefined ? current.seniority : seniority,
        companyLocationId,
        skills: skills ?? current.skills,
        // Left out unless given, so the write leaves the column alone.
        ...(description !== undefined && { description }),
    }
    // LIST-3 to LIST-5 and LIST-10: a field its type hides is saved as none.
    const dropped: string[] = []
    if (!hasOnsiteDays(next.workplaceType) && next.onsiteDaysPerWeek !== null) {
        if (onsiteDays != null) dropped.push('Onsite days apply only to hybrid jobs.')
        next.onsiteDaysPerWeek = null
    }
    if (!hasContractLength(next.engagementType) && next.contractLengthMonths !== null) {
        if (contractMonths != null)
            dropped.push('Contract length applies only to an engagement other than permanent.')
        next.contractLengthMonths = null
    }
    if (!hasCommute(next.workplaceType) && next.companyLocationId !== null) {
        if (officeGiven) dropped.push('An office applies only to onsite and hybrid jobs.')
        next.companyLocationId = null
    }

    const listingChanged = LISTING_FLAGS.some((f) => values[f] !== undefined)
    let updated = tracker
    if (listingChanged) {
        // As `apps add` does: a new company is made in the listing's own write.
        next.companyId = company ? company.id : current.companyId
        next.newCompany = newCompanyOf(company)
        next.hirerId = hirer ? hirer.id : current.hirerId
        next.newHirer = newCompanyOf(hirer)
        const savedListing = await app.call('jobListing:update', next)
        updated = { ...updated, jobListing: savedListing }
    }
    if (notes !== undefined || originGiven !== undefined) {
        updated = await app.call(
            'applicationTracker:update',
            applicationTrackerUpdateOf({
                ...updated,
                ...(notes !== undefined && { notes }),
                ...(originGiven !== undefined && { origin: originFromText(originGiven ?? '') }),
            }),
        )
    }
    const lines = [`Updated ${shortId(tracker.id)}  ${describeTracker(updated)}`]
    if (dropped.length) lines.push(`Not saved: ${dropped.join(' ')}`)
    return { data: updated, text: lines.join('\n') }
}

export const editCommand: Command = {
    usage: 'apps edit <id>',
    summary: 'Change the listing, origin and notes; an empty value ("") clears a field',
    help:
        '--title <text>  --company <name>  --listed-by <name>  --url <url>  --date-posted yyyy-mm-dd\n' +
        `--employment ${EMPLOYMENT_TYPES.map((t) => t.value).join('|')}\n` +
        `--engagement ${ENGAGEMENT_TYPES.map((t) => t.value).join('|')}  --contract-months <n>\n` +
        `--workplace ${WORKPLACE_TYPES.map((t) => t.value).join('|')}  --onsite-days <n>  --office <name|id>\n` +
        `--seniority ${SENIORITY_LEVELS.map((t) => t.value).join('|')}\n` +
        '--location <text>  --travel <percent>  --skills <name[:years],...>\n' +
        `--origin ${APPLICATION_ORIGINS.map((o) => o.value).join('|')}|<text>\n` +
        '--description <path|->  --notes <text> | --notes-file <path|->',
    options: Object.fromEntries(
        [...LISTING_FLAGS, ...TRACKER_FLAGS].map((f) => [f, { type: 'string' }]),
    ),
    run: (app, [id], v) => editApp(app, id!, v),
}
