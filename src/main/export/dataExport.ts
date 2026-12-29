// Data Export (sc-67): applications, companies and contacts as one workbook or a folder of csvs, built from
// the database so what main writes is never renderer text. Live rows only (docs/data.md).
import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { getDb } from '../../db'
import { nowDate } from '../../db/clock'
import { NOT_DELETED } from '../../db/filters'
import { mapApplicationTracker, mapCompany, mapContact } from '../../db/mappers'
import { compareText } from '../../i18n'
import { contactFullName } from '../../models'
import { localDate } from '../../shared/calendar'
import {
    EXPORT_TABLES,
    type DataExportCounts,
    type DataExportOptions,
    type ExportTable,
} from '../../shared/dataExport'
import { writeAtomic } from '../atomicWrite'
import { GetAllApplicationStatusOptions } from '../handlers/applicationStatusOptionHandler'
import { applicationTrackerWith, contactWith, jobListingWith } from '../handlers/hydration'
import { AppError, type PickSavePath } from '../handlers/shared'
import { GetUser } from '../handlers/userHandler'
import { csvContent, workbookBytes } from './exportFiles'
import { applicationSheet, companySheet, contactSheet, type ExportSheet } from './exportTables'

/** A folder dialog starting at `defaultPath`; null when cancelled. */
type PickFolder = (defaultPath: string) => Promise<string | null>

let downloadsFolder: string | null = null

export function initDataExport(opts: { /** Where the dialogs start. */ downloadsFolder: string }) {
    downloadsFolder = opts.downloadsFolder
}

function startFolder() {
    if (!downloadsFolder)
        throw new Error('data export not initialized — call initDataExport() first')
    return downloadsFolder
}

async function readApplications({ jobSearchId, longText }: DataExportOptions, now: Date) {
    const [rows, searches, user, options] = await Promise.all([
        getDb().query.applicationTrackerTable.findMany({
            where: { ...(jobSearchId === null ? {} : { jobSearchId }), ...NOT_DELETED },
            orderBy: { objectCreated: 'asc', id: 'asc' },
            // The description too, which every other listing read leaves out.
            with: { ...applicationTrackerWith, jobListing: { with: jobListingWith } },
        }),
        getDb().query.jobSearchTable.findMany({ where: NOT_DELETED }),
        GetUser(),
        GetAllApplicationStatusOptions(),
    ])
    const searchNames = new Map(searches.map((s) => [s.id, s.name]))
    return applicationSheet(
        rows.map((row) => ({
            tracker: mapApplicationTracker(row),
            description: row.jobListing.description,
            jobSearch: searchNames.get(row.jobSearchId) ?? null,
        })),
        { options, autoComplete: user.autoCompleteStatuses, now, longText },
    )
}

/** Live applications' titles and companies, for the other two sheets' columns. */
const readTitles = () =>
    getDb().query.applicationTrackerTable.findMany({
        where: NOT_DELETED,
        orderBy: { objectCreated: 'asc', id: 'asc' },
        columns: { id: true },
        with: {
            jobListing: {
                columns: { jobTitle: true, companyId: true },
                with: { company: { where: NOT_DELETED, columns: { name: true } } },
            },
            contacts: { where: NOT_DELETED, columns: { contactId: true } },
        },
    })

async function readCompanies({ longText }: DataExportOptions) {
    const [companies, locations, trackers] = await Promise.all([
        getDb().query.companyTable.findMany({ where: NOT_DELETED }),
        getDb().query.companyLocationTable.findMany({
            where: NOT_DELETED,
            orderBy: { objectCreated: 'asc', id: 'asc' },
        }),
        readTitles(),
    ])
    const byName = compareText()
    return companySheet(
        companies
            .map((row) => ({
                company: mapCompany(row),
                addresses: locations.filter((l) => l.companyId === row.id).map((l) => l.address),
                applications: trackers.filter((t) => t.jobListing.companyId === row.id).length,
            }))
            .sort((a, b) => byName(a.company.name, b.company.name)),
        longText,
    )
}

async function readContacts({ longText }: DataExportOptions) {
    const [contacts, trackers] = await Promise.all([
        getDb().query.contactTable.findMany({ where: NOT_DELETED, with: contactWith }),
        readTitles(),
    ])
    const byName = compareText()
    return contactSheet(
        contacts
            .map((row) => ({
                contact: mapContact(row),
                applications: trackers
                    .filter((t) => t.contacts.some((c) => c.contactId === row.id))
                    .map(({ jobListing: { jobTitle, company } }) =>
                        company ? `${jobTitle} at ${company.name}` : jobTitle,
                    ),
            }))
            .sort((a, b) => byName(contactFullName(a.contact), contactFullName(b.contact))),
        longText,
    )
}

const READERS: Record<
    ExportTable,
    (options: DataExportOptions, now: Date) => Promise<ExportSheet>
> = {
    applications: readApplications,
    companies: readCompanies,
    contacts: readContacts,
}

/** The sheets asked for, always in `EXPORT_TABLES` order. */
export async function DataExportSheets(options: DataExportOptions, now: Date = nowDate()) {
    const tables = EXPORT_TABLES.filter((table) => options.tables.includes(table))
    if (!tables.length) throw new AppError('errors.export.dataExport.nothingChosen')
    return Promise.all(
        tables.map(async (table) => ({ table, sheet: await READERS[table](options, now) })),
    )
}

/** Makes `name` in `parent`, or "name (2)" and so on, so an earlier export is never written over. */
async function makeNewFolder(parent: string, name: string) {
    for (let n = 1; ; n++) {
        const folder = path.join(parent, n === 1 ? name : `${name} (${n})`)
        try {
            await mkdir(folder)
            return folder
        } catch (err) {
            if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
        }
    }
}

async function writeCsvFolder(parent: string, name: string, sheets: ExportSheet[]) {
    const folder = await makeNewFolder(parent, name)
    try {
        for (const sheet of sheets) {
            await writeFile(path.join(folder, `${sheet.name.toLowerCase()}.csv`), csvContent(sheet))
        }
    } catch (err) {
        // Ours alone, made just now: half an export shouldn't pass for a whole one.
        await rm(folder, { recursive: true, force: true }).catch(() => undefined)
        throw err
    }
}

/**
 * Saves the export where the dialog says: a workbook at the path picked, or csvs in a new folder inside
 * the one picked. How many rows each table has, or null when the dialog is cancelled.
 */
export async function SaveDataExport(
    options: DataExportOptions,
    pickFolder: PickFolder,
    pickSavePath: PickSavePath,
): Promise<DataExportCounts | null> {
    const built = await DataExportSheets(options)
    const sheets = built.map((b) => b.sheet)
    const name = `two weeks export ${localDate(nowDate(), '-')}`
    const target =
        options.format === 'xlsx'
            ? await pickSavePath(path.join(startFolder(), `${name}.xlsx`))
            : await pickFolder(startFolder())
    if (!target) return null
    // Built outside the try, whose message blames the disk.
    const workbook = options.format === 'xlsx' ? workbookBytes(sheets) : null
    try {
        if (workbook) await writeAtomic(target, workbook)
        else await writeCsvFolder(target, name, sheets)
    } catch (err) {
        console.warn('[export] could not save the export:', err)
        throw new AppError('errors.export.dataExport.saveFailed', { path: target })
    }
    return Object.fromEntries(built.map(({ table, sheet }) => [table, sheet.rows.length]))
}
