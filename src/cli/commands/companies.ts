// `companies`: companies, their offices, logos and profiles.
import { randomUUID } from 'node:crypto'
import {
    calculateCompanySearchScore,
    contactFullName,
    type ApplicationTracker,
    type Company,
    type CompanyLocation,
    type CompanyUpdate,
} from '../../models'
import { locationName } from '../../drafts/companyLocationDraft'
import { isApplicationOpen } from '../../shared/applicationStatus'
import { findCompanyByHost, nameFromHost } from '../../shared/companyHost'
import { companyLogoNeedsLookup, logoState } from '../../shared/companyLogo'
import { findCompanyByName } from '../../shared/companyName'
import { companyPlatformOf } from '../../shared/companyPlatform'
import { companyProfileNeedsLookup } from '../../shared/companyProfile'
import { formatRating, readRating } from '../../shared/companyRating'
import { companyFacts } from '../../shared/companyResearch'
import { formatCommuteMiles, formatCommuteMinutes } from '../../shared/commute'
import { toSiteUrl } from '../../shared/externalLink'
import { formatPhone } from '../../shared/phone'
import { CliError, type Connection } from '../connection'
import { day, plural, resolveId, shortId, table } from '../format'
import { loadBasics, searchNameOf, summarize } from '../lookup'
import {
    intValue,
    requireYes,
    textFileValue,
    textValue,
    undoLine,
    usageError,
    YES,
    type Command,
    type Output,
    type Values,
} from '../spec'

/** By name as the Add modal matches one, else by id. */
export function resolveCompany(companies: Company[], given: string): Company {
    return (
        findCompanyByName(companies, given) ?? resolveId(companies, given, 'company', (c) => c.name)
    )
}

/** Every search's, as the company or the agency, like the company page's list. */
const trackersAt = (trackers: ApplicationTracker[], companyId: string) =>
    trackers.filter(
        (t) => t.jobListing.company?.id === companyId || t.jobListing.hirer?.id === companyId,
    )

const describeCompany = (c: Company) => `${shortId(c.id)}  ${c.name}`

export async function listCompanies(app: Connection, term?: string): Promise<Output> {
    const [companies, trackers] = await Promise.all([
        app.call('company:getAll'),
        app.call('applicationTracker:getAll'),
    ])
    const wanted = term?.trim()
    // The grid's ranking: best match first, ties by name.
    const rows = companies
        .map((company) => ({
            company,
            score: wanted ? calculateCompanySearchScore(company, wanted) : 0,
        }))
        .filter((r) => !wanted || r.score > 0)
        .sort((a, b) => b.score - a.score || a.company.name.localeCompare(b.company.name))
        .map(({ company: c }) => ({
            id: c.id,
            name: c.name,
            url: c.url,
            rating: c.reviewsRating === null ? null : formatRating(c.reviewsRating),
            applications: trackersAt(trackers, c.id).length,
        }))
    const empty = wanted ? `No companies match "${wanted}".` : 'No companies yet.'
    const text = rows.length
        ? table(
              ['ID', 'NAME', 'WEBSITE', 'RATING', 'APPS'],
              rows.map((r) => [
                  shortId(r.id),
                  r.name,
                  r.url ?? '',
                  r.rating ?? '',
                  String(r.applications),
              ]),
          )
        : empty
    return { data: rows, text }
}

/** "35 min, 18 miles one way", as the Locations list says it. */
function commute(location: CompanyLocation): string | null {
    const parts = [
        location.commuteMinutes !== null ? formatCommuteMinutes(location.commuteMinutes) : null,
        location.commuteMiles !== null ? formatCommuteMiles(location.commuteMiles) : null,
    ].filter(Boolean)
    return parts.length ? `${parts.join(', ')} one way` : null
}

const sortedLocations = (locations: CompanyLocation[], companyId: string) =>
    locations
        .filter((l) => l.companyId === companyId)
        .sort((a, b) => locationName(a).localeCompare(locationName(b)))

function profileLines(company: Company): string[] {
    const profile = company.profile
    if (!company.url) return ['  Add a website to look the company up.']
    if (profile?.platform)
        return [`  That's a page on ${profile.platform}, not the company's own site.`]
    const lines: string[] = []
    const tagline = profile?.site?.description ?? profile?.wikidata?.description
    const summary = profile?.wikidata?.summary ?? profile?.site?.about
    if (tagline) lines.push(`  ${tagline}`)
    if (summary) lines.push(`  ${summary}`)
    const facts = companyFacts(company)
    const width = Math.max(0, ...facts.map((f) => f.label.length)) + 2
    for (const fact of facts) lines.push(`  ${fact.label.padEnd(width)}${fact.value}`)
    if (profile?.jobs) lines.push(`  Jobs board  ${profile.jobs.boardUrl}`)
    lines.push(
        company.profileFetchedAt
            ? `  Updated ${day(company.profileFetchedAt)}`
            : '  Not looked up yet.',
    )
    return lines
}

export async function showCompany(app: Connection, given: string): Promise<Output> {
    const now = new Date()
    const [basics, companies, trackers, contacts, locations] = await Promise.all([
        loadBasics(app),
        app.call('company:getAll'),
        app.call('applicationTracker:getAll'),
        app.call('contact:getAll'),
        app.call('companyLocation:getAll'),
    ])
    const company = resolveCompany(companies, given)
    const apps = trackersAt(trackers, company.id)
        .sort((a, b) => b.objectCreated.getTime() - a.objectCreated.getTime())
        .map((t) => ({
            ...summarize(t, basics.autoComplete, now),
            search: searchNameOf(basics, t.jobSearchId),
        }))
    const people = contacts
        .filter((c) => c.company?.id === company.id)
        .sort((a, b) => contactFullName(a).localeCompare(contactFullName(b)))
    const offices = sortedLocations(locations, company.id)

    const facts: [string, string | null][] = [
        ['id', company.id],
        ['website', company.url],
        ['phone', company.phone],
        [
            'rating',
            company.reviewsRating === null ? null : `${formatRating(company.reviewsRating)} of 5`,
        ],
        ['reviews', company.reviewsUrl],
    ]
    const lines = [
        company.name,
        '',
        ...facts.filter(([, v]) => v).map(([k, v]) => `${k.padEnd(10)}${v}`),
        '',
        'Applications',
        ...(apps.length
            ? apps.map((a) => `  ${shortId(a.id)}  ${a.title}  ${a.status ?? ''}  (${a.search})`)
            : ['  None yet.']),
        '',
        'Contacts',
        ...(people.length
            ? people.map((c) => {
                  const title = c.jobTitle ? `  ${c.jobTitle}` : ''
                  return `  ${shortId(c.id)}  ${contactFullName(c)}${title}`
              })
            : ['  None yet.']),
        '',
        'Locations',
        ...(offices.length
            ? offices.map((l) => {
                  const address = l.label ? `  ${l.address}` : ''
                  const time = commute(l)
                  return `  ${shortId(l.id)}  ${locationName(l)}${address}${time ? `  ${time}` : ''}`
              })
            : ['  None yet.']),
        '',
        'Profile',
        ...profileLines(company),
    ]
    if (company.description) lines.push('', 'Notes', '', company.description)
    return {
        data: { ...company, applications: apps, contacts: people, locations: offices },
        text: lines.join('\n'),
    }
}

/** The site's own name, else its host's, as the Add modal fills Name. */
async function siteName(app: Connection, url: string): Promise<string | null> {
    try {
        const found = await app.call('company:readSiteName', randomUUID(), url)
        if (found) return found
    } catch {
        // The host's name covers a site that can't be read, as the modal's placeholder does.
    }
    return nameFromHost(url)
}

export async function addCompany(app: Connection, values: Values): Promise<Output> {
    const website = textValue(values, 'website')
    const given = textValue(values, 'name')
    if (!website && !given) usageError('Give --website or --name')
    if (website && !toSiteUrl(website)) usageError('That is not a web address')
    const companies = await app.call('company:getAll')
    const name = given ?? (website ? await siteName(app, website) : null)
    if (!name) throw new CliError('No name found for that site. Give one with --name.')

    // The modal offers "Open <name>" rather than making a second one.
    const existing =
        findCompanyByName(companies, name) ??
        (website ? findCompanyByHost(companies, website) : null)
    if (existing)
        throw new CliError(`${existing.name} is already in your companies: ${shortId(existing.id)}`)

    const id = await app.call('company:create', {
        name,
        url: website ?? null,
        phone: null,
        description: null,
        reviewsUrl: null,
        reviewsRating: null,
    })
    // As the modal does: the profile waits for the details page, the logo has no such cue.
    let company = await app.call('company:get', id)
    if (website) company = await app.call('company:resolveLogo', id).catch(() => company)
    return { data: company, text: `Added ${shortId(id)}  ${name}` }
}

/** "3.8" as tenths of a star, through the form's own reading of it. */
function ratingValue(values: Values): number | null | undefined {
    const text = textValue(values, 'rating')
    if (text == null) return text
    const tenths = readRating(text)
    if (tenths === null || Number.isNaN(tenths)) usageError('--rating must be from 1.0 to 5.0')
    return tenths
}

export async function editCompany(app: Connection, given: string, values: Values): Promise<Output> {
    const name = textValue(values, 'name')
    const url = textValue(values, 'website')
    const phone = textValue(values, 'phone')
    const reviewsUrl = textValue(values, 'reviews')
    const reviewsRating = ratingValue(values)
    const description = await textFileValue(values, 'notes')
    if ([name, url, phone, reviewsUrl, reviewsRating, description].every((v) => v === undefined))
        usageError(
            'Nothing to change. Give --name, --website, --phone, --rating, --reviews or --notes.',
        )
    const current = resolveCompany(await app.call('company:getAll'), given)

    const update: CompanyUpdate = {
        id: current.id,
        name: name === undefined ? current.name : (name ?? ''),
        url: url === undefined ? current.url : url,
        // As the form saves it (CO-42).
        phone: phone === undefined ? current.phone : phone && formatPhone(phone),
        description: description === undefined ? current.description : description,
        reviewsUrl: reviewsUrl === undefined ? current.reviewsUrl : reviewsUrl,
        reviewsRating: reviewsRating === undefined ? current.reviewsRating : reviewsRating,
    }
    let saved = await app.call('company:update', update)
    // A new website is the cue for both lookups, as Save on the company page is (CO-7).
    const looked: string[] = []
    if (companyLogoNeedsLookup(saved)) {
        saved = await app.call('company:resolveLogo', saved.id).catch(() => saved)
        looked.push('logo')
    }
    if (companyProfileNeedsLookup(saved)) {
        saved = await app.call('company:resolveProfile', saved.id).catch(() => saved)
        looked.push('profile')
    }
    const lookups = looked.length ? `\nLooked up its ${looked.join(' and ')}.` : ''
    return { data: saved, text: `Updated ${describeCompany(saved)}${lookups}` }
}

export async function deleteCompany(
    app: Connection,
    given: string,
    values: Values,
): Promise<Output> {
    const [basics, companies, trackers, contacts] = await Promise.all([
        loadBasics(app),
        app.call('company:getAll'),
        app.call('applicationTracker:getAll'),
        app.call('contact:getAll'),
    ])
    const company = resolveCompany(companies, given)
    const moveToGiven = textValue(values, 'move-to')
    const moveTo = moveToGiven
        ? resolveCompany(
              companies.filter((c) => c.id !== company.id),
              moveToGiven,
          )
        : null
    const apps = trackersAt(trackers, company.id)
    if (apps.length > 0)
        requireYes(values, `${company.name} from ${plural(apps.length, 'application')}`)

    const deletion = await app.call('company:delete', company.id, moveTo?.id ?? null)
    if (!deletion) throw new CliError(`No company with id ${company.id}`)
    const undo = undoLine('company', company.id, ['--deletion', JSON.stringify(deletion)])

    const now = new Date()
    const open = apps.filter((t) => isApplicationOpen(t.statuses, basics.autoComplete, now)).length
    const working = contacts.filter((c) => c.company?.id === company.id).length
    const lines = [`Deleted ${describeCompany(company)}`]
    if (apps.length > 0) {
        const counted = `${plural(apps.length, 'application')} (${open} open)`
        lines.push(
            moveTo ? `Moved ${counted} to ${moveTo.name}.` : `${counted} now have no company.`,
        )
    }
    if (working > 0)
        lines.push(`${plural(working, 'contact')} worked here and now have no company.`)
    lines.push(undo.text)
    return {
        data: { id: company.id, movedTo: moveTo?.id ?? null, deletion, restore: undo.restore },
        text: lines.join('\n'),
    }
}

/** What the logo buttons' status line says once a lookup is done. */
function logoStatus(company: Company): string {
    const state = logoState(company)
    if (state.kind === 'user') return 'Using an image you chose.'
    // A miss keeps the image an earlier lookup found, as the page does.
    if (
        state.kind === 'site' ||
        state.kind === 'pending' ||
        (state.kind === 'failed' && state.hasImage)
    )
        return `Found on ${company.url}`
    // Before the failure checks: the page disables Find without a website, the CLI can't.
    if (!company.url) return 'Add a website to look a logo up automatically.'
    if (state.kind !== 'failed') return 'No logo yet.'
    const platform = companyPlatformOf(company.url, company.name)
    if (platform) return `That's a page on ${platform}, not the company's own site.`
    if (state.blocked)
        return 'This website blocks automatic logo fetching. Choose an image in the app instead.'
    return 'No logo found on that site.'
}

export async function findLogo(app: Connection, given: string): Promise<Output> {
    const company = resolveCompany(await app.call('company:getAll'), given)
    const saved = await app.call('company:resolveLogo', company.id)
    return { data: saved, text: `${describeCompany(saved)}: ${logoStatus(saved)}` }
}

export async function clearLogo(app: Connection, given: string): Promise<Output> {
    const company = resolveCompany(await app.call('company:getAll'), given)
    const saved = await app.call('company:clearLogo', company.id)
    return { data: saved, text: `Removed the logo of ${describeCompany(saved)}` }
}

export async function refreshProfile(app: Connection, given: string): Promise<Output> {
    const company = resolveCompany(await app.call('company:getAll'), given)
    const saved = await app.call('company:resolveProfile', company.id)
    return { data: saved, text: [describeCompany(saved), ...profileLines(saved)].join('\n') }
}

/** Location flags as the columns they set; undefined for a flag left out. */
function locationFlags(values: Values) {
    return {
        address: textValue(values, 'address'),
        label: textValue(values, 'name'),
        commuteMinutes: intValue(values, 'commute'),
        commuteMiles: intValue(values, 'distance'),
    }
}

async function companyAndLocations(app: Connection, given: string) {
    const [companies, locations] = await Promise.all([
        app.call('company:getAll'),
        app.call('companyLocation:getAll'),
    ])
    const company = resolveCompany(companies, given)
    return { company, locations: sortedLocations(locations, company.id) }
}

const describeLocation = (l: CompanyLocation) => `${shortId(l.id)}  ${locationName(l)}`

export async function addLocation(app: Connection, given: string, values: Values): Promise<Output> {
    const flags = locationFlags(values)
    const { company } = await companyAndLocations(app, given)
    // A missing address goes to the handler, which says it needs one.
    const id = await app.call('companyLocation:create', {
        companyId: company.id,
        address: flags.address ?? '',
        label: flags.label ?? null,
        commuteMinutes: flags.commuteMinutes ?? null,
        commuteMiles: flags.commuteMiles ?? null,
    })
    const location = await app.call('companyLocation:get', id)
    return {
        data: location,
        text: `Added ${location ? describeLocation(location) : shortId(id)}  at ${company.name}`,
    }
}

export async function editLocation(
    app: Connection,
    given: string,
    locationId: string,
    values: Values,
): Promise<Output> {
    const flags = locationFlags(values)
    if (Object.values(flags).every((v) => v === undefined))
        usageError('Nothing to change. Give --address, --name, --commute or --distance.')
    const { locations } = await companyAndLocations(app, given)
    const current = resolveId(locations, locationId, 'location', locationName)
    const saved = await app.call('companyLocation:update', {
        id: current.id,
        address: flags.address === undefined ? current.address : (flags.address ?? ''),
        label: flags.label === undefined ? current.label : flags.label,
        commuteMinutes:
            flags.commuteMinutes === undefined ? current.commuteMinutes : flags.commuteMinutes,
        commuteMiles: flags.commuteMiles === undefined ? current.commuteMiles : flags.commuteMiles,
    })
    return { data: saved, text: `Updated ${describeLocation(saved)}` }
}

export async function deleteLocation(
    app: Connection,
    given: string,
    locationId: string,
): Promise<Output> {
    const { locations } = await companyAndLocations(app, given)
    const location = resolveId(locations, locationId, 'location', locationName)
    if (!(await app.call('companyLocation:delete', location.id)))
        throw new CliError(`No location with id ${location.id}`)
    const undo = undoLine('location', location.id)
    return {
        data: { id: location.id, restore: undo.restore },
        text: `Deleted ${describeLocation(location)}\n${undo.text}`,
    }
}

const LOCATION_HELP =
    '--address <text>  --name <text>  --commute <minutes>  --distance <miles> (one way)'
const LOCATION_OPTIONS = {
    address: { type: 'string' },
    name: { type: 'string' },
    commute: { type: 'string' },
    distance: { type: 'string' },
} as const

export const commands: Command[] = [
    {
        usage: 'companies list [term]',
        summary: "Companies by name; a term ranks and filters as the grid's search does",
        run: (app, [term]) => listCompanies(app, term),
    },
    {
        usage: 'companies show <company>',
        summary: 'One company (name or id): applications, contacts, locations and profile',
        run: (app, [company]) => showCompany(app, company!),
    },
    {
        usage: 'companies add',
        summary: 'Add a company; with only a website, it is named from the site',
        help: '--website <url>  --name <name>',
        options: { website: { type: 'string' }, name: { type: 'string' } },
        run: (app, _args, v) => addCompany(app, v),
    },
    {
        usage: 'companies edit <company>',
        summary: 'Change a company; an empty value clears a field',
        help: '--name <name>  --website <url>  --phone <number>  --rating <1.0-5.0>  --reviews <url>  --notes <path|->',
        options: {
            name: { type: 'string' },
            website: { type: 'string' },
            phone: { type: 'string' },
            rating: { type: 'string' },
            reviews: { type: 'string' },
            notes: { type: 'string' },
        },
        run: (app, [company], v) => editCompany(app, company!, v),
    },
    {
        usage: 'companies delete <company>',
        summary: 'Delete a company and its locations; its applications keep no company',
        help: '--move-to <company> (moves its applications there first)  --yes (it has applications)',
        options: { 'move-to': { type: 'string' }, ...YES },
        run: (app, [company], v) => deleteCompany(app, company!, v),
    },
    {
        usage: 'companies logo find <company>',
        summary: "Look the logo up on the company's website (choosing a file is in the app)",
        run: (app, [company]) => findLogo(app, company!),
    },
    {
        usage: 'companies logo clear <company>',
        summary: 'Remove the logo; lookups leave it removed until logo find',
        run: (app, [company]) => clearLogo(app, company!),
    },
    {
        usage: 'companies profile refresh <company>',
        summary: 'Look the profile up again from the website and public sources',
        run: (app, [company]) => refreshProfile(app, company!),
    },
    {
        usage: 'companies locations add <company>',
        summary: 'Add an office',
        help: LOCATION_HELP,
        options: LOCATION_OPTIONS,
        run: (app, [company], v) => addLocation(app, company!, v),
    },
    {
        usage: 'companies locations edit <company> <location>',
        summary: 'Change an office; an empty value clears a field',
        help: LOCATION_HELP,
        options: LOCATION_OPTIONS,
        run: (app, [company, location], v) => editLocation(app, company!, location!, v),
    },
    {
        usage: 'companies locations delete <company> <location>',
        summary: 'Delete an office; applications at it have none',
        run: (app, [company, location]) => deleteLocation(app, company!, location!),
    },
]
