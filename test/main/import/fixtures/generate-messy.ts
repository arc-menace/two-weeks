// Writes the messy import samples into messy/: `npx tsx test/main/import/fixtures/generate-messy.ts`.
// Trackers the column mapper can't read well, for trying the AI rewrite
// (sc-164) by hand. No test reads them; rerunning is safe.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'

const here = (name: string) => fileURLToPath(new URL(name, import.meta.url))

type Cell = string | number | Date | null

// A personal Excel tracker: title and notes above a two-row header, role and
// company in one cell, statuses and dates buried in an update log, month
// labels and a total between the rows, and pay as whatever was said.
const tracker: Cell[][] = [
    ['JOB HUNT — 2026 (keep this updated!!)'],
    ['Goal: 5 apps/week. Green = good vibes, red = nope'],
    [],
    ['What', 'Where', '$$', 'Update', 'Link?', 'Follow up'],
    ['(role @ company)', '(city / remote)', null, '(latest first)', null, null],
    ['--- MARCH ---'],
    [
        'Sr. Backend Eng @ Initech (via Sam)',
        'Austin TX - hybrid 3d',
        '$140-160k + equity',
        'phone screen 3/9 went ok, waiting on onsite. applied 3/2',
        'https://jobs.initech.example/123?utm_source=linkedin',
        new Date(2026, 2, 20),
    ],
    [
        'Globex — Data Analyst (contract)',
        'Remote / US',
        '45/hr',
        'Rejected (form email) 4/1',
        'globex.example/careers/9',
        null,
    ],
    [
        'Platform eng, Hooli',
        'Mountain View, onsite',
        "they said 'competitive'",
        'ghosted. applied Mar 14',
        'linkedin',
        'nudge recruiter?',
    ],
    [
        'Umbrella Corp: SRE II',
        'remote',
        '~155k?',
        '3/18 applied\n3/25 recruiter call\n4/2 tech screen (systems design)\n4/10 OFFER 158k!!',
        null,
        'decide by 4/17',
    ],
    ['Total applied in March: 4'],
    ['--- APRIL ---'],
    [
        'Vandelay Industries / Import-Export Analyst',
        'NYC (hybrid)',
        '92,000 EUR',
        'applied 4/6 on their site, no response yet',
        'https://vandelay.example/jobs/ie-analyst',
        null,
    ],
    [
        'coffee chat w/ Jane @ Pied Piper (not a real app yet)',
        null,
        null,
        'met 4/8, she will refer me if something opens',
        null,
        'email Jane in May',
    ],
    [
        'Frontend Engineer @ Acme Corp',
        'NY, NY',
        '120k',
        'withdrew 4/20 — took too long. (applied 4/3, HM call 4/12)',
        'https://acme.example/careers/fe',
        null,
    ],
    [
        'Staff SWE, Massive Dynamic',
        'Boston / remote ok',
        '$190k-$220k base',
        'take-home due Fri. applied 4/15 via referral (Tom)',
        'https://massivedynamic.example/jobs/42',
        new Date(2026, 3, 24),
    ],
    [
        'Initech again?? backend eng (diff team)',
        'Austin TX',
        null,
        'applied 4/22',
        'https://jobs.initech.example/123/',
        null,
    ],
    ['Total applied in April: 4'],
]

const book = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet(tracker, { cellDates: true }),
    '2026 search',
)
XLSX.utils.book_append_sheet(
    book,
    XLSX.utils.aoa_to_sheet([
        ['Recruiters', 'Email'],
        ['Priya (Initech)', 'priya@initech.example'],
    ]),
    'contacts',
)
XLSX.writeFile(book, here('messy/messy-tracker.xlsx'))

// Exported from a notes app: one free-text line per application, a date column
// that holds more than dates, and a notes column with the status in it.
const csvRows = [
    ['Entry', 'Date', 'Notes'],
    [
        'Acme Corp - Staff SWE - remote - $180k',
        'applied 5/3',
        'recruiter replied, screen next week',
    ],
    ['Product Designer, Hooli (Mountain View)', '5/4/26', 'no reply'],
    [
        'Stark Industries | ML Engineer | hybrid NYC',
        'May 6',
        'rejected 5/20, "moving forward with others"',
    ],
    ['coffee chat - Globex eng manager', '5/7', 'not hiring right now, check back Q3'],
    [
        'Wayne Enterprises, Security Engineer II, Gotham, 150-170k',
        '2026-05-09',
        'onsite 5/28!! 4 rounds',
    ],
    [
        'Soylent — Backend Dev (contract, 6mo) — $85/hr',
        'week of 5/11',
        'applied through agency (Robert Half)',
    ],
    [
        'https://jobs.cyberdyne.example/4411 (Cyberdyne, SRE)',
        '5/12',
        'offer!! 162k + 10% bonus, deciding',
    ],
    ['Umbrella Corp - QA lead', '', "saved, haven't applied — reqs say 10y exp"],
    ['TOTAL', '8', ''],
]
const quote = (cell: string) => (/[",\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)
writeFileSync(
    here('messy/job-notes.csv'),
    csvRows.map((row) => row.map(quote).join(',')).join('\n') + '\n',
)
