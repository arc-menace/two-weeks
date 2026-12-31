// `apps`: applications themselves: list, show, add, star, move and delete.
import { randomUUID } from 'node:crypto'
import { contactFullName, type NewJobListing } from '../../../models'
import {
    APPLICATION_ORIGINS,
    applicationTrackerUpdateOf,
    originFromText,
} from '../../../shared/applicationTracker'
import { countAgainstLimit } from '../../../shared/applicationQuestion'
import { compareStatuses, isStatusComplete } from '../../../shared/applicationStatus'
import { isAfterToday, startingStepDate } from '../../../shared/applicationStats'
import { findCompanyByName, newCompanyNamed } from '../../../shared/companyName'
import { attachedLabels, sentLabel } from '../../../shared/documentExport'
import { findByListingUrl, toSiteUrl } from '../../../shared/externalLink'
import { hasOnsiteDays } from '../../../shared/jobListing'
import { EMPTY_PARSED_LISTING } from '../../../shared/listingImport'
import { CliError, type Connection } from '../../connection'
import { day, parseDay, plural, resolveId, shortId, startOfToday, table } from '../../format'
import {
    describeTracker,
    loadBasics,
    searchNameOf,
    resolveSearch,
    resolveTracker,
    summarize,
    targetSearch,
} from '../../lookup'
import {
    requireYes,
    textValue,
    undoLine,
    usageError,
    YES,
    type Command,
    type Output,
    type Values,
} from '../../spec'
import { editCommand, officeName, skillsText } from './listing'
import { entryId, prosConsOf } from './prosCons'
import { documentName, documentTargets } from './documents'

export async function listApps(
    app: Connection,
    options: { search?: string; all?: boolean; status?: string[]; favorites?: boolean },
): Promise<Output> {
    const now = new Date()
    const [basics, trackers] = await Promise.all([
        loadBasics(app),
        app.call('applicationTracker:getAll'),
    ])
    const searchId = options.all ? null : targetSearch(basics, options.search).id
    const wanted = new Set(options.status?.map((s) => s.trim().toLowerCase()))

    const rows = trackers
        .filter((t) => searchId === null || t.jobSearchId === searchId)
        .filter((t) => !options.favorites || t.favorite)
        .map((t) => summarize(t, basics.autoComplete, now))
        .filter((r) => wanted.size === 0 || wanted.has((r.status ?? '').toLowerCase()))
        .sort((a, b) => b.lastUpdated.getTime() - a.lastUpdated.getTime())

    const text = rows.length
        ? table(
              ['ID', '', 'TITLE', 'COMPANY', 'STATUS', 'PAY', 'UPDATED'],
              rows.map((r) => [
                  shortId(r.id),
                  r.favorite ? '★' : '',
                  r.title,
                  r.company ?? '',
                  r.status ?? '',
                  r.pay ?? '',
                  day(r.lastUpdated),
              ]),
          )
        : 'No applications.'
    return { data: rows, text }
}

export async function showApp(app: Connection, id: string): Promise<Output> {
    const now = new Date()
    const [basics, trackers, contacts, locations] = await Promise.all([
        loadBasics(app),
        app.call('applicationTracker:getAll'),
        app.call('contact:getAll'),
        app.call('companyLocation:getAll'),
    ])
    const tracker = resolveId(trackers, id, 'application', describeTracker)
    const summary = summarize(tracker, basics.autoComplete, now)
    const listing = tracker.jobListing
    const [prosCons, targets, description] = await Promise.all([
        prosConsOf(app, tracker, basics.autoComplete),
        documentTargets(app, tracker.id),
        app.call('jobListing:getDescription', listing.id),
    ])
    const office = locations.find((l) => l.id === listing.companyLocationId)

    const facts: [string, string | number | false | null][] = [
        ['id', tracker.id],
        ['search', searchNameOf(basics, tracker.jobSearchId)],
        ['status', summary.status],
        ['pay', summary.pay && `${summary.pay} (${summary.paySource})`],
        ['location', listing.location],
        ['workplace', listing.workplaceType],
        ['type', listing.employmentType],
        ['url', listing.jobListingUrl],
        ['posted', listing.datePosted && day(listing.datePosted)],
        ['listed by', listing.hirer?.name ?? null],
        ['origin', tracker.origin],
        ['engagement', listing.engagementType],
        ['contract', listing.contractLengthMonths && `${listing.contractLengthMonths} months`],
        [
            'onsite',
            listing.onsiteDaysPerWeek !== null && `${listing.onsiteDaysPerWeek} days a week`,
        ],
        ['office', office ? officeName(office) : null],
        ['travel', listing.travelPercent !== null && `${listing.travelPercent}%`],
        ['seniority', listing.seniority],
        ['skills', listing.skills.length ? skillsText(listing.skills) : null],
    ]
    const lines = [
        `${tracker.favorite ? '★ ' : ''}${describeTracker(tracker)}`,
        '',
        ...facts.filter(([, v]) => v).map(([k, v]) => `${k.padEnd(11)}${v}`),
        '',
        'Timeline',
        ...[...tracker.statuses].sort(compareStatuses).map((s) => {
            const done = isStatusComplete(s, basics.autoComplete, now)
            const title = s.title ? ` — ${s.title}` : ''
            return `  ${shortId(s.id)}  ${done ? '✓' : '·'} ${(day(s.eventDate) || 'undated').padEnd(10)}  ${s.status}${title}`
        }),
    ]
    if (tracker.notes) lines.push('', 'Notes', '', tracker.notes)

    // A link whose contact is gone is left out, as in the pane.
    const people = tracker.contacts.flatMap((link) => {
        const contact = contacts.find((c) => c.id === link.contactId)
        return contact ? [{ link, contact }] : []
    })
    if (people.length) {
        lines.push(
            '',
            'People',
            ...people.map(
                ({ link, contact }) =>
                    `  ${shortId(contact.id)}  ${contactFullName(contact)}${link.role ? `  (${link.role})` : ''}`,
            ),
        )
    }
    if (tracker.documents.length) {
        const labels = attachedLabels(tracker.documents)
        lines.push(
            '',
            'Documents',
            ...tracker.documents.map((d) => {
                const target = targets.get(d.id)
                const label = labels.get(d.id)
                const attached = label ? `  ${label}` : ''
                const sent = d.sentAt ? `  ${sentLabel(d.sentAt)}` : ''
                return `  ${shortId(d.id)}  ${d.kind.padEnd(12)}  ${documentName(d, target)}${target?.path ? `  ${target.path}` : ''}${attached}${sent}`
            }),
        )
    }
    if (prosCons.length) {
        lines.push(
            '',
            'Pros and cons',
            ...prosCons.map((e) => {
                const auto = e.item ? '' : '  (auto, from a rule)'
                return `  ${shortId(entryId(e))}  ${e.side.padEnd(3)}  ${e.weight}  ${e.title}${auto}`
            }),
        )
    }
    if (tracker.questions.length) {
        lines.push('', 'Questions')
        for (const q of tracker.questions) {
            lines.push(
                `  ${shortId(q.id)}  ${q.question}  (${countAgainstLimit(q.answer, q.characterLimit)})`,
            )
            if (q.answer) lines.push(...q.answer.split('\n').map((l) => `      ${l}`))
        }
    }
    if (description) lines.push('', 'Description', '', description)
    // The tracker read leaves the description out, so the JSON puts it back on the listing.
    return { data: { ...tracker, jobListing: { ...listing, description } }, text: lines.join('\n') }
}

export async function addApp(
    app: Connection,
    options: {
        url?: string
        /** The page at `url` as the caller's browser has it, read instead of requesting it. */
        page?: string
        title?: string
        company?: string
        location?: string
        search?: string
        applied?: boolean
        date?: string
        origin?: string
    },
): Promise<Output> {
    if (!options.url && !options.title) throw new CliError('Give --url or --title', 2, 'usage')
    if (options.url && !toSiteUrl(options.url))
        throw new CliError('That is not a web address', 2, 'usage')
    // Checked before the page is read or a company made, as the modal's Add stays disabled.
    const startDay = options.date ? parseDay(options.date) : startOfToday()
    if (isAfterToday(startDay)) throw new CliError("That date hasn't happened yet", 2, 'usage')
    const startedAt = startingStepDate(startDay)
    const basics = await loadBasics(app)
    const search = targetSearch(basics, options.search)

    // With --title the page only fills gaps, so one that can't be read isn't fatal.
    let parsed = EMPTY_PARSED_LISTING
    let pageError: string | null = null
    if (options.url) {
        try {
            parsed =
                options.page !== undefined
                    ? await app.call('jobListing:parsePage', options.url, options.page)
                    : ((await app.call('jobListing:parseUrl', randomUUID(), options.url)) ??
                      EMPTY_PARSED_LISTING)
        } catch (err) {
            if (!options.title || !(err instanceof CliError) || err.kind !== 'app') throw err
            pageError = err.message
        }
    }
    const title = (options.title ?? parsed.jobTitle ?? '').trim()
    if (!title) throw new CliError('No job title found on the page. Give one with --title.')

    // As the Add modal does: an existing company by name, else a new one made with the application.
    const companyName = (options.company ?? parsed.companyName ?? '').trim()
    // The page's site belongs to the page's company, not a --company override.
    const companyUrl = options.company ? null : parsed.companyUrl
    const existing = companyName
        ? findCompanyByName(await app.call('company:getAll'), companyName)
        : undefined
    const companyId = existing?.id ?? null
    const newCompany = companyName && !existing ? newCompanyNamed(companyName, companyUrl) : null

    const jobListing: NewJobListing = {
        jobTitle: title,
        companyId,
        hirerId: null,
        description: parsed.description,
        jobListingUrl: options.url ?? null,
        datePosted: parsed.datePosted,
        employmentType: parsed.employmentType,
        engagementType: parsed.engagementType,
        contractLengthMonths: null,
        workplaceType: parsed.workplaceType,
        onsiteDaysPerWeek: hasOnsiteDays(parsed.workplaceType) ? parsed.onsiteDaysPerWeek : null,
        location: options.location ?? parsed.location,
        travelPercent: parsed.travelPercent,
        seniority: parsed.seniority,
        companyLocationId: null,
        skills: parsed.skills ?? [],
        compensationId: null,
    }

    // Only a warning, as in the Add modal.
    const duplicate = options.url
        ? findByListingUrl(await app.call('applicationTracker:getAll'), options.url, search.id)
        : null
    const id = await app.call('applicationTracker:create', {
        jobSearchId: search.id,
        jobListing,
        compensation: parsed.compensation,
        newCompany,
        savedAt: startedAt,
        applied: options.applied ? { eventDate: startedAt } : null,
        origin: originFromText(options.origin ?? ''),
    })
    const tracker = await app.call('applicationTracker:get', id)
    if (!tracker) throw new CliError(`Application ${id} not found after create`)
    // As `companies add` does; a miss is recorded by the app and doesn't fail the add.
    const createdCompany = newCompany && tracker.jobListing.company?.id
    if (createdCompany && companyUrl) {
        await app.call('company:resolveLogo', createdCompany).catch(() => {})
    }
    const summary = summarize(tracker, basics.autoComplete, new Date())
    const applied = options.applied ? `, applied ${day(startDay)}` : ''
    const added = `Added ${shortId(id)}  ${describeTracker(tracker)}  to ${search.name}${applied}`
    const lines = [added]
    if (duplicate) {
        const other = basics.searches.find((s) => s.id === duplicate.jobSearchId)
        const where = other && other.id !== search.id ? ` in ${other.name}` : ''
        lines.push(
            `That link was already added${where}: ${shortId(duplicate.id)}  ${describeTracker(duplicate)}`,
        )
    }
    if (pageError) lines.push(`The page wasn't read: ${pageError}`)
    return {
        data: { ...summary, pageError, duplicateOf: duplicate?.id ?? null },
        text: lines.join('\n'),
    }
}

export async function setFavorite(app: Connection, id: string, favorite: boolean): Promise<Output> {
    const tracker = resolveId(
        await app.call('applicationTracker:getAll'),
        id,
        'application',
        describeTracker,
    )
    await app.call('applicationTracker:setFavorite', tracker.id, favorite)
    return {
        data: { id: tracker.id, favorite },
        text: `${favorite ? 'Starred' : 'Unstarred'} ${shortId(tracker.id)}  ${describeTracker(tracker)}`,
    }
}

export async function moveApp(app: Connection, id: string, searchGiven: string): Promise<Output> {
    const [tracker, searches] = await Promise.all([
        resolveTracker(app, id),
        app.call('jobSearch:getAll'),
    ])
    const search = resolveSearch(searches, searchGiven)
    if (search.id === tracker.jobSearchId) {
        return {
            data: tracker,
            text: `${shortId(tracker.id)}  ${describeTracker(tracker)} is already in ${search.name}`,
        }
    }
    const updated = await app.call(
        'applicationTracker:update',
        applicationTrackerUpdateOf({ ...tracker, jobSearchId: search.id }),
    )
    return {
        data: updated,
        text: `Moved ${shortId(tracker.id)}  ${describeTracker(tracker)}  to ${search.name}`,
    }
}

export async function deleteApp(app: Connection, id: string, values: Values): Promise<Output> {
    const tracker = await resolveTracker(app, id)
    requireYes(
        values,
        `its job listing and its timeline (${plural(tracker.statuses.length, 'step')})`,
    )
    const deleted = await app.call('applicationTracker:delete', tracker.id)
    if (!deleted) throw new CliError(`No application with id ${id}`)
    const undo = undoLine('application', tracker.id)
    return {
        data: { id: tracker.id, deleted, restore: undo.restore },
        text: `Deleted ${shortId(tracker.id)}  ${describeTracker(tracker)}. Linked files stay where they are.\n${undo.text}`,
    }
}

export const commands: Command[] = [
    {
        usage: 'apps list',
        summary: 'Applications in the current job search',
        help: '--search <name|id>  --all  --status <name> (repeatable)  --favorites',
        options: {
            search: { type: 'string' },
            all: { type: 'boolean' },
            status: { type: 'string', multiple: true },
            favorites: { type: 'boolean' },
        },
        run: (app, _args, v) =>
            listApps(app, {
                search: v.search as string | undefined,
                all: v.all as boolean | undefined,
                status: v.status as string[] | undefined,
                favorites: v.favorites as boolean | undefined,
            }),
    },
    {
        usage: 'apps show <id>',
        summary: 'One application, its timeline and description',
        run: (app, [id]) => showApp(app, id!),
    },
    {
        usage: 'apps add',
        summary: 'Add an application',
        help:
            '--url <url> | --title <title>  --company <name>  --location <text>  --search <name|id>\n' +
            '--applied (adds an Applied step)  --date yyyy-mm-dd (saved or applied; default today)\n' +
            `--origin ${APPLICATION_ORIGINS.map((o) => o.value).join('|')}|<text>`,
        options: {
            url: { type: 'string' },
            title: { type: 'string' },
            company: { type: 'string' },
            location: { type: 'string' },
            search: { type: 'string' },
            applied: { type: 'boolean' },
            date: { type: 'string' },
            origin: { type: 'string' },
        },
        run: (app, _args, v) =>
            addApp(app, {
                url: v.url as string | undefined,
                title: v.title as string | undefined,
                company: v.company as string | undefined,
                location: v.location as string | undefined,
                search: v.search as string | undefined,
                applied: v.applied as boolean | undefined,
                date: v.date as string | undefined,
                origin: v.origin as string | undefined,
            }),
    },
    {
        usage: 'apps favorite <id>',
        summary: 'Star an application; --off unstars it',
        options: { off: { type: 'boolean' } },
        run: (app, [id], v) => setFavorite(app, id!, !v.off),
    },
    editCommand,
    {
        usage: 'apps move <id>',
        summary: 'Move an application to another job search',
        help: '--search <name|id> (required)',
        options: { search: { type: 'string' } },
        run: (app, [id], v) => {
            const search = textValue(v, 'search')
            if (!search) usageError('Give --search <name|id>')
            return moveApp(app, id!, search)
        },
    },
    {
        usage: 'apps delete <id>',
        summary: 'Delete an application with its listing and timeline (needs --yes)',
        options: YES,
        run: (app, [id], v) => deleteApp(app, id!, v),
    },
]
