// Every relational `with` clause the handlers read through, in one module.
// The rule they all follow: a clause hydrates everything the mapper for that
// row will look at.
import { NOT_DELETED } from '../../db/filters'

/** A package and its items, in display order. */
export const compensationWith = {
    items: { where: NOT_DELETED, orderBy: { sortOrder: 'asc', id: 'asc' } },
} as const

const liveCompensation = { where: NOT_DELETED, with: compensationWith } as const

/** Only the columns of `CompanyRef`; see its comment for why. */
const companyRef = { where: NOT_DELETED, columns: { id: true, name: true } } as const

/** The one aggregate a listing owns. Shared so every read of a listing pulls
 *  the same shape rather than some of them stopping at the company. */
export const jobListingWith = {
    company: companyRef,
    hirer: companyRef,
    companyLocation: { where: NOT_DELETED, columns: { companyId: true } },
    compensation: liveCompensation,
} as const

/** Every listing read leaves the description out: it is most of a listing's size,
 *  and only a few views show it (sc-474). */
export const jobListingColumns = { description: false } as const

export const applicationTrackerStatusWith = {
    compensation: liveCompensation,
} as const

/** A tracker's own lists, which a parts re-read reads alone (sc-451). */
export const trackerPartsWith = {
    statuses: {
        where: NOT_DELETED,
        with: applicationTrackerStatusWith,
    },
    prosCons: { where: NOT_DELETED, orderBy: { objectCreated: 'asc' } },
    questions: { where: NOT_DELETED, orderBy: { objectCreated: 'asc' } },
    documents: { where: NOT_DELETED, orderBy: { objectCreated: 'asc' } },
    contacts: {
        where: NOT_DELETED,
        orderBy: { objectCreated: 'asc' },
        with: { contact: { columns: { objectDeleted: true } } },
    },
} as const

/**
 * jobListing is deliberately unfiltered: the relation is `optional: false`, so
 * filtering a soft-deleted row out would hand the mapper a null it is typed
 * never to receive. A listing is only ever deleted with its tracker, so a live
 * tracker never points at a deleted one.
 *
 * The listing nests `jobListingWith` rather than just `company`. A tracker is
 * what the application list renders, and that list shows more of the listing
 * than its title, so a tracker read that stopped at the company left every
 * card short.
 */
export const applicationTrackerWith = {
    jobListing: { columns: jobListingColumns, with: jobListingWith },
    ...trackerPartsWith,
} as const

export const contactWith = {
    company: { where: NOT_DELETED },
} as const

/**
 * A reference's contact is unfiltered for the same reason as a tracker's
 * jobListing: the relation is `optional: false`. DeleteContact stamps the links
 * with the contact, so a live link never points at a deleted one.
 */
export const workExperienceReferenceWith = {
    contact: { with: contactWith },
} as const

/** A journal row's tags, in display order; the mapper reads only the names. */
export const journalTagsWith = {
    tags: {
        where: NOT_DELETED,
        orderBy: { sortOrder: 'asc', id: 'asc' },
        columns: { name: true },
    },
} as const

export const workExperienceWith = {
    company: { where: NOT_DELETED },
    ...journalTagsWith,
    entries: { where: NOT_DELETED, orderBy: { position: 'asc', id: 'asc' }, with: journalTagsWith },
    references: {
        where: NOT_DELETED,
        orderBy: { objectCreated: 'asc' },
        with: workExperienceReferenceWith,
    },
} as const
