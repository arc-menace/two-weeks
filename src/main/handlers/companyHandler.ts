import { readFile } from 'node:fs/promises'
import { and, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { getDb, writeTransaction, type Tx } from '../../db'
import { logUntouched } from '../../db/changes'
import { notDeleted } from '../../db/filters'
import * as schema from '../../db/schema'
import { mapCompany } from '../../db/mappers'
import type { NewCompany, Company, CompanyDeletion, CompanyUpdate } from '../../models'
import {
    AppError,
    assertLive,
    deleteOwnedIn,
    notFound,
    optionalText,
    problemError,
    requireText,
    restoreDeleted,
    selectAllNotDeleted,
    selectByIdNotDeleted,
    updateNotDeletedOrThrow,
} from './shared'
import { checkImage, deleteImageFile, pickFailureMessage, writeImage } from '../images/imageStore'
import { lookUpSiteIcon } from '../images/siteIcon'
import { dropLogoDraft, heldLogoDraft, holdLogoDraft } from '../images/logoDraft'
import { takePreviewedLogo } from '../images/logoPreview'
import { lookupCompanyProfile } from '../company/profile'
import {
    logoFollowsUrl,
    logoLookupStillCurrent,
    logoState,
    type CompanyLogoDraft,
    type CompanyLogoFind,
} from '../../shared/companyLogo'
import { MAX_PICKED_IMAGE_BYTES, MAX_SCRAPED_IMAGE_BYTES } from '../../shared/imageAsset'
import { companyPlatformOf } from '../../shared/companyPlatform'
import { isValidRating } from '../../shared/companyRating'
import {
    appendNotes,
    normalizeFacts,
    normalizeNotes,
    ratingTenths,
    RESEARCH_VERSION,
    webAddress,
    type CompanyResearch,
    type CompanyResearchSave,
} from '../../shared/companyResearch'
import { nowDate, nowIso } from '../../db/clock'
import { track } from '../telemetry/telemetry'
import { yesNo } from '../telemetry/events'

export async function GetAllCompanies() {
    return selectAllNotDeleted(getDb(), schema.companyTable, mapCompany)
}

export async function GetCompany(id: string) {
    return selectByIdNotDeleted(getDb(), schema.companyTable, id, mapCompany)
}

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

async function getCompanyOrThrow(id: string) {
    const company = await GetCompany(id)
    if (!company) throw notFound('company', id)
    return company
}

/** The text columns, trimmed and checked, shared by create and update. */
function textValues(input: NewCompany) {
    return {
        name: requireText(input.name, 'name'),
        url: optionalText(input.url, 'url'),
        phone: optionalText(input.phone, 'phone'),
        description: optionalText(input.description, 'description'),
        reviewsUrl: optionalText(input.reviewsUrl, 'reviewsUrl'),
    }
}

function rating(value: number | null) {
    if (value !== null && !isValidRating(value))
        throw new AppError('errors.data.companyHandler.ratingOutOfRange', { rating: value })
    return value
}

// Tracked here, not in insertCompany, so a company made inside another save isn't counted as added.
export async function CreateCompany(input: NewCompany, imported?: true) {
    const id = await writeTransaction((tx) => insertCompany(tx, input))
    if (!imported) track('company added', { has_website: yesNo(optionalText(input.url, 'url')) })
    return id
}

async function insertCompany(tx: Tx, input: NewCompany) {
    const [row] = await tx
        .insert(schema.companyTable)
        .values({
            ...textValues(input),
            reviewsRating: rating(input.reviewsRating),
            reviewsCheckedAt: input.reviewsRating === null ? null : nowIso(),
        })
        .returning()
    if (!row) throw new Error('company insert returned no row')
    return row.id
}

/** The company a write links: `newCompany` is made in the write's own transaction, so a
 *  refused write leaves no company behind. */
export async function linkedCompanyId(
    tx: Tx,
    companyId: string | null,
    newCompany: NewCompany | null | undefined,
) {
    if (!newCompany) return companyId
    if (companyId !== null) throw new AppError('errors.data.companyHandler.companyTwice')
    return insertCompany(tx, newCompany)
}

// The logo and profile columns are absent from `.set()` on purpose — they are
// their lookups', not the payload's. A changed url does mark them stale (see
// below), but never supplies what replaces them. The renderer is untrusted, so
// extra fields in the payload are ignored rather than relied on to be missing.
export async function UpdateCompany(input: CompanyUpdate) {
    return writeTransaction(async (tx) => {
        const current = await selectByIdNotDeleted(tx, schema.companyTable, input.id, mapCompany)
        if (!current) throw notFound('company', input.id)
        return updateCompanyIn(tx, current, input)
    })
}

/** The facts, field changes and notes the user kept from AI research (sc-82). The notes go
 *  after the user's own, and kept facts replace earlier research's by label. */
export async function SaveCompanyResearch(id: string, save: CompanyResearchSave) {
    if (!isObject(save)) throw new AppError('errors.data.companyHandler.invalidResearch')
    return writeTransaction(async (tx) => {
        const current = await selectByIdNotDeleted(tx, schema.companyTable, id, mapCompany)
        if (!current) throw notFound('company', id)

        const input: CompanyUpdate = {
            id,
            name: current.name,
            url: current.url,
            phone: current.phone,
            description: appendNotes(current.description, normalizeNotes(save.notes)),
            reviewsUrl: current.reviewsUrl,
            reviewsRating: current.reviewsRating,
        }
        for (const change of Array.isArray(save.fields) ? save.fields : []) {
            if (!isObject(change)) continue
            if (change.field === 'reviewsRating') {
                const tenths = ratingTenths(change.value)
                if (tenths === null)
                    throw new AppError('errors.data.companyHandler.researchRatingOutOfRange')
                input.reviewsRating = tenths
            } else if (change.field === 'url' || change.field === 'reviewsUrl') {
                const url = webAddress(change.value)
                if (!url)
                    throw new AppError('errors.data.shared.notAWebAddress', {
                        url: String(change.value),
                    })
                input[change.field] = url
            }
        }

        const facts = current.research?.facts ?? []
        for (const fact of normalizeFacts(save.facts)) {
            const at = facts.findIndex((f) => f.label === fact.label)
            if (at === -1) facts.push(fact)
            else facts[at] = fact
        }
        const research: CompanyResearch = { version: RESEARCH_VERSION, facts }
        await tx
            .update(schema.companyTable)
            .set({ research: JSON.stringify(research), researchedAt: nowIso() })
            .where(eq(schema.companyTable.id, id))
        return updateCompanyIn(tx, current, input)
    })
}

function updateCompanyIn(tx: Tx, current: Company, input: CompanyUpdate) {
    const text = textValues(input)
    // A new url points at a different site, so whatever was scraped off the old
    // one no longer describes this company. Null `logoFetchedAt` is what
    // logoState() reads as pending; the old image stays on screen until the new
    // lookup lands, which beats a hole in the list. A logo the user picked or
    // removed is theirs and is left alone.
    const urlChanged = current.url !== text.url && logoFollowsUrl(current)

    return updateNotDeletedOrThrow(
        tx,
        schema.companyTable,
        input.id,
        {
            ...text,
            reviewsRating: rating(input.reviewsRating),
            // Re-entering the same number isn't a new check, so only a change dates it.
            ...(current.reviewsRating !== input.reviewsRating
                ? {
                      reviewsCheckedAt: input.reviewsRating === null ? null : nowIso(),
                  }
                : {}),
            objectUpdated: nowIso(),
            ...(urlChanged ? { logoFetchedAt: null, logoLookupFailed: false } : {}),
            // Same rule for the profile: stale, but shown until the new lookup lands.
            ...(current.url !== text.url ? { profileFetchedAt: null } : {}),
        },
        'company',
        mapCompany,
    )
}

// No cascade: listings outlive the company they reference (ownership policy).
// With `moveTo`, its listings go to that company first, as company and as
// agency; an agency that would equal the listing's company is cleared instead,
// and so is each office, which stays the old company's (the deletion keeps it
// for the undo). The cached logo file is deliberately left on disk: the delete
// is soft, and SweepImages() is what eventually collects it.
export async function DeleteCompany(
    id: string,
    moveTo: string | null = null,
    replay?: true,
): Promise<CompanyDeletion | null> {
    if (moveTo === id) throw new AppError('errors.data.companyHandler.moveToSameCompany')
    const movedAt = nowIso()
    let applications: 'none' | 'moved' | 'left' = 'none'
    const result = await writeTransaction(async (tx) => {
        if (!(await selectByIdNotDeleted(tx, schema.companyTable, id, mapCompany))) return null
        const deletion: CompanyDeletion = {
            movedTo: moveTo,
            companyListingIds: [],
            hirerListingIds: [],
            companyLocationIds: {},
        }
        if (moveTo !== null) {
            await assertLive(tx, schema.companyTable, moveTo, 'company')
            const listings = schema.jobListingTable
            const atOffices = await tx
                .select({ id: listings.id, office: listings.companyLocationId })
                .from(listings)
                .where(and(eq(listings.companyId, id), isNotNull(listings.companyLocationId)))
            for (const { id: listingId, office } of atOffices)
                if (office) deletion.companyLocationIds[listingId] = office
            deletion.companyListingIds = (
                await tx
                    .update(listings)
                    .set({ companyId: moveTo, companyLocationId: null, objectUpdated: movedAt })
                    .where(eq(listings.companyId, id))
                    .returning({ id: listings.id })
            ).map((r) => r.id)
            deletion.hirerListingIds = (
                await tx
                    .update(listings)
                    .set({
                        hirerId: sql`CASE WHEN ${listings.companyId} = ${moveTo} THEN NULL ELSE ${moveTo} END`,
                        objectUpdated: movedAt,
                    })
                    .where(eq(listings.hirerId, id))
                    .returning({ id: listings.id })
            ).map((r) => r.id)
            if (deletion.companyListingIds.length || deletion.hirerListingIds.length)
                applications = 'moved'
        } else if (await hasLiveListings(tx, id)) {
            applications = 'left'
        }
        await deleteOwnedIn(tx, schema.companyTable, id)
        if (moveTo !== null)
            await tx
                .update(schema.companyTable)
                .set({ deletion: JSON.stringify(deletion) })
                .where(eq(schema.companyTable.id, id))
        return deletion
    })
    if (result && !replay) track('company deleted', { applications })
    return result
}

/** Whether a live listing names the company, as its company or its agency. */
async function hasLiveListings(tx: Tx, id: string) {
    const listings = schema.jobListingTable
    const [row] = await tx
        .select({ id: listings.id })
        .from(listings)
        .where(
            and(
                or(eq(listings.companyId, id), eq(listings.hirerId, id)),
                isNull(listings.objectDeleted),
            ),
        )
        .limit(1)
    return row !== undefined
}

function storedDeletion(json: string | null): CompanyDeletion | null {
    return json ? (JSON.parse(json) as CompanyDeletion) : null
}

/** Each moved listing's office as a CASE on its id, kept only when it is `companyId`'s and live:
 *  the deletion comes back from the renderer or a CLI flag. Runs after the company's restore,
 *  which brings back the offices deleted with it. */
async function officesBack(tx: Tx, companyId: string, offices: Record<string, string>) {
    const offered = Object.entries(offices)
    if (!offered.length) return null
    const locations = schema.companyLocationTable
    const owned = new Set(
        (
            await tx
                .select({ id: locations.id })
                .from(locations)
                .where(
                    and(
                        eq(locations.companyId, companyId),
                        isNull(locations.objectDeleted),
                        inArray(
                            locations.id,
                            offered.map(([, office]) => office),
                        ),
                    ),
                )
        ).map((r) => r.id),
    )
    const kept = offered.filter(([, office]) => owned.has(office))
    if (!kept.length) return null
    const listingId = schema.jobListingTable.id
    const arms = kept.map(([listing, office]) => sql`WHEN ${listing} THEN ${office}`)
    return sql<string | null>`CASE ${listingId} ${sql.join(arms, sql` `)} END`
}

/** Its people, jobs and listings read no company while it was deleted, so the renderer can't
 *  tell which of them to re-read when it comes back (sc-832). */
async function logRowsShowing(tx: Tx, id: string) {
    const { contactTable, workExperienceTable, jobListingTable } = schema
    await logUntouched(
        tx,
        contactTable,
        and(eq(contactTable.companyId, id), notDeleted(contactTable)),
    )
    await logUntouched(
        tx,
        workExperienceTable,
        and(eq(workExperienceTable.companyId, id), notDeleted(workExperienceTable)),
    )
    await logUntouched(
        tx,
        jobListingTable,
        and(
            or(eq(jobListingTable.companyId, id), eq(jobListingTable.hirerId, id)),
            notDeleted(jobListingTable),
        ),
    )
}

/** Also moves its listings back, those still at the company they went to, each to the
 *  office it had there or to none. Without the delete's result it uses the one the delete
 *  stored, so `trash list` can restore it from the id alone (sc-455). */
export async function RestoreCompany(id: string, given: CompanyDeletion | null = null) {
    return writeTransaction(async (tx) => {
        const company = schema.companyTable
        const [row] = await tx
            .select({ deletion: company.deletion })
            .from(company)
            .where(eq(company.id, id))
        if ((await restoreDeleted(tx, company, id, 'company')) === false) return false
        await logRowsShowing(tx, id)
        await tx.update(company).set({ deletion: null }).where(eq(company.id, id))
        const deletion = given ?? storedDeletion(row?.deletion ?? null)
        const to = deletion?.movedTo
        if (!to) return true
        const listings = schema.jobListingTable
        const now = nowIso()
        if (deletion.companyListingIds.length > 0)
            await tx
                .update(listings)
                .set({
                    companyId: id,
                    companyLocationId: await officesBack(tx, id, deletion.companyLocationIds),
                    objectUpdated: now,
                })
                .where(
                    and(
                        inArray(listings.id, deletion.companyListingIds),
                        eq(listings.companyId, to),
                    ),
                )
        if (deletion.hirerListingIds.length > 0)
            await tx
                .update(listings)
                .set({ hirerId: id, objectUpdated: now })
                .where(
                    and(
                        inArray(listings.id, deletion.hirerListingIds),
                        or(eq(listings.hirerId, to), isNull(listings.hirerId)),
                    ),
                )
        return true
    })
}

/**
 * The only place the logo columns are written. Create and update deliberately
 * do not touch them, so a renderer payload can never point a company at an
 * arbitrary file name.
 *
 * `stillCurrent` is checked in the same transaction as the write. When it fails,
 * or the company is gone, the new file is removed and nothing is written. The
 * file the row named before goes only after the commit, so a soft-deleted row
 * never names a missing file.
 */
async function writeLogoColumns(
    id: string,
    values: Partial<typeof schema.companyTable.$inferInsert>,
    stillCurrent: (row: Company) => boolean = () => true,
): Promise<Company> {
    const newFile = values.logoFileName ?? null
    let result: { company: Company; unused: string | null }
    try {
        result = await writeTransaction(async (tx) => {
            const row = await selectByIdNotDeleted(tx, schema.companyTable, id, mapCompany)
            if (!row) throw notFound('company', id)
            if (!stillCurrent(row)) return { company: row, unused: newFile }
            const company = await updateNotDeletedOrThrow(
                tx,
                schema.companyTable,
                id,
                values,
                'company',
                mapCompany,
            )
            const replaced = values.logoFileName !== undefined && row.logoFileName !== newFile
            return { company, unused: replaced ? row.logoFileName : null }
        })
    } catch (err) {
        await deleteImageFile(newFile)
        throw err
    }
    await deleteImageFile(result.unused)
    return result.company
}

/**
 * Looks the logo up from the company's own site and caches it. Always a
 * response to an explicit user action or to the url changing, so it retries a
 * company whose last lookup failed rather than honouring that flag.
 *
 * A logo the user picked themselves is never overwritten — that company comes
 * back unchanged. One they removed is looked up, since only they ask for that.
 */
export async function ResolveCompanyLogo(id: string): Promise<Company> {
    const company = await getCompanyOrThrow(id)
    if (logoState(company, nowDate()).kind === 'user') return company

    // A page on LinkedIn or a job board would give that platform's icon.
    const previewed = takePreviewedLogo(company.url)
    const { bytes, blocked } = companyPlatformOf(company.url, company.name)
        ? { bytes: null, blocked: false }
        : previewed
          ? { bytes: previewed, blocked: false }
          : await lookUpSiteIcon(company.url)
    // The fetch takes seconds. A pick, clear, url edit or other lookup meanwhile wins.
    const unchanged = (row: Company) => logoLookupStillCurrent(company, row)

    const written = bytes ? await writeImage(id, bytes) : null
    if (!written?.ok) {
        // Keep whatever is already cached: a site that is merely down should not
        // cost the user the logo they could see yesterday.
        return writeLogoColumns(
            id,
            {
                logoLookupFailed: true,
                logoLookupBlocked: blocked,
                logoFetchedAt: nowIso(),
            },
            unchanged,
        )
    }

    return writeLogoColumns(
        id,
        {
            logoFileName: written.fileName,
            logoSource: 'site',
            logoFetchedAt: nowIso(),
            logoLookupFailed: false,
        },
        unchanged,
    )
}

/**
 * The Logo modal's lookup: what the site offers, held for Done rather than
 * written. Unlike ResolveCompanyLogo it runs over a logo the user chose, since
 * they see what it found before keeping it, and a miss records nothing.
 */
export async function DraftCompanyLogoFromSite(id: string): Promise<CompanyLogoFind> {
    const company = await getCompanyOrThrow(id)
    if (!company.url) throw new AppError('errors.data.companyHandler.lookupNeedsWebsite')
    // A page on LinkedIn or a job board would give that platform's icon.
    if (companyPlatformOf(company.url, company.name)) return { draft: null, blocked: false }

    const { bytes, blocked } = await lookUpSiteIcon(company.url)
    const checked = bytes && checkImage(bytes, MAX_SCRAPED_IMAGE_BYTES)
    if (!checked || !checked.ok) return { draft: null, blocked }
    return { draft: holdLogoDraft(id, bytes, checked.ext, 'site', 'lookup') }
}

/**
 * Holds an image the user chose or dropped. A chosen file's `sourcePath` comes
 * from the app's own file dialog in ipc.ts, not from the renderer; a dropped
 * one arrives as bytes, since the sandboxed renderer has no path to hand over.
 */
export async function DraftCompanyLogoFromFile(
    id: string,
    sourcePath: string,
): Promise<CompanyLogoDraft> {
    return draftUserLogo(id, await readFile(sourcePath), 'file')
}

export function DraftCompanyLogoFromBytes(
    id: string,
    bytes: Uint8Array,
): Promise<CompanyLogoDraft> {
    return draftUserLogo(id, bytes, 'dropped')
}

async function draftUserLogo(id: string, bytes: Uint8Array, via: 'file' | 'dropped') {
    await getCompanyOrThrow(id)
    const checked = checkImage(bytes, MAX_PICKED_IMAGE_BYTES)
    if (!checked.ok) throw problemError(pickFailureMessage(checked, 'logo'))
    return holdLogoDraft(id, bytes, checked.ext, 'user', via)
}

/** Done in the Logo modal: writes the draft it shows as the company's logo. */
export async function SaveCompanyLogo(id: string, token: string): Promise<Company> {
    const draft = heldLogoDraft(id, token)
    if (!draft) throw new AppError('errors.data.companyHandler.logoDraftGone')
    const written = await writeImage(id, draft.bytes, MAX_PICKED_IMAGE_BYTES)
    if (!written.ok) throw problemError(pickFailureMessage(written, 'logo'))

    const saved = await writeLogoColumns(id, {
        logoFileName: written.fileName,
        logoSource: draft.source,
        logoFetchedAt: nowIso(),
        logoLookupFailed: false,
        logoLookupBlocked: false,
    })
    dropLogoDraft(token)
    track('company logo set', { source: draft.via })
    return saved
}

/** Looks the company up on its own site, its DNS, its job board and public registries, and
 *  stores what was found. */
export async function ResolveCompanyProfile(id: string): Promise<Company> {
    const company = await getCompanyOrThrow(id)
    if (!company.url) throw new AppError('errors.data.companyHandler.lookupNeedsWebsite')
    const profile = await lookupCompanyProfile(company.url, company.name)
    if (!profile) throw new AppError('errors.data.companyHandler.notAWebsite', { url: company.url })

    return writeTransaction(async (tx) => {
        // The lookup takes seconds; a url edited meanwhile makes this profile another site's.
        const current = await selectByIdNotDeleted(tx, schema.companyTable, id, mapCompany)
        if (!current) throw notFound('company', id)
        if (current.url !== company.url) return current

        return updateNotDeletedOrThrow(
            tx,
            schema.companyTable,
            id,
            { profile: JSON.stringify(profile), profileFetchedAt: nowIso() },
            'company',
            mapCompany,
        )
    })
}

/** Removes the logo and the cached file. Recorded as the user's choice, so the
 *  launch lookup leaves it alone; "Find logo" still looks again. */
export async function ClearCompanyLogo(id: string): Promise<Company> {
    const company = await writeLogoColumns(id, {
        logoFileName: null,
        logoSource: 'user',
        logoFetchedAt: null,
        logoLookupFailed: false,
    })
    track('company logo set', { source: 'removed' })
    return company
}
