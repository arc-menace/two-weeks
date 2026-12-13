// Writes the import fixtures into clean/: `npx tsx test/main/import/fixtures/generate.ts`.
// The outputs are committed, so a SheetJS upgrade or parser change is tested
// against fixed bytes. Rerun only to change their content, and update
// fixtures.test.ts to match. The csv is written by hand, not by SheetJS.
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'

const here = (name: string) => fileURLToPath(new URL(name, import.meta.url))

type Cell = string | number | boolean | Date | null

function workbook(sheets: Record<string, Cell[][]>, edit?: (sheets: XLSX.WorkBook) => void) {
    const book = XLSX.utils.book_new()
    for (const [name, rows] of Object.entries(sheets)) {
        XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows, { cellDates: true }), name)
    }
    edit?.(book)
    return book
}

// The app's own export headers, as a spreadsheet program saves a csv on
// Windows: a byte order mark, CRLF, and quotes around commas, quotes and
// line breaks. Row 5 is blank.
const csv = [
    'Job title,Company,Listing URL,Date applied,Current status,Location,Pay,Description,Notes,Employment type,Workplace type,Date posted',
    'Backend Engineer,"Initech, Inc.",https://jobs.initech.example/123?utm_source=board,2026-05-03,Applied,"Austin, TX","$120,000 - $150,000","Build APIs.\r\nOwn the ""billing"" service.",Referred by Sam,Full-time,Hybrid,2026-04-28',
    'Data Analyst,Globex,globex.example/careers/9,5/3/2026,interview,Remote,45/hr,,,Contract,Remote (US),"May 1, 2026"',
    'Frontend Engineer,Acme Corp,,"May 3, 2026",offer received,"New York, NY",120k,,,Part-time,On-site,',
    ',,,,,,,,,,,',
    ',Umbrella,,2026-05-10,Applied,,,,,,,',
    'Platform Engineer,Hooli,https://hooli.example/jobs/7,someday,Rejected,,competitive,,,,,',
    'backend engineer,Initech,https://JOBS.initech.example/123/,2026-05-04,Applied,,,,,,,',
    'QA Engineer,Vandelay,,,Waiting to hear back,,"92,000 EUR",,,,,',
].join('\r\n')
writeFileSync(here('clean/app-export.csv'), `\uFEFF${csv}\r\n`)

// An Excel tracker: a summary sheet first, a title row and an example row
// around the header, typed date, number and boolean cells, and its own names.
const xlsx = workbook(
    {
        Summary: [
            ['Applications', 3],
            ['Interviews', 1],
        ],
        Applications: [
            ['My job hunt 2026'],
            [],
            ['Role', 'Employer', 'Date', 'Stage', 'Salary', 'Remote?', 'Link', 'Referral'],
            ['e.g. Engineer', 'e.g. Acme', null, null, null, null, null, null],
            [
                'Site Reliability Engineer',
                'Initrode',
                new Date(2026, 2, 14),
                'Recruiter Screening',
                165000,
                'Hybrid',
                'https://initrode.example/sre',
                true,
            ],
            [
                'Product Designer',
                'Soylent',
                new Date(2026, 2, 20),
                'Ghosted',
                52.5,
                'Onsite',
                null,
                false,
            ],
            [
                'Support Lead',
                'Acme Corp',
                new Date(2026, 2, 1),
                'Saved',
                null,
                'Remote',
                'acme.example/jobs/lead',
                false,
            ],
        ],
    },
    (book) => {
        // Shown as "$165,000"; stored as the number.
        const salary = book.Sheets.Applications!.E5 as XLSX.CellObject
        salary.z = '"$"#,##0'
    },
)
XLSX.writeFile(xlsx, here('clean/job-hunt.xlsx'))

// A LibreOffice sheet with alias headers, a column nothing maps to, and a
// repeated listing.
const ods = workbook({
    Sheet1: [
        [
            'Position',
            'Organisation',
            'Stage',
            'Pay range',
            'Applied on',
            'Link',
            'Recruiter',
            'Arrangement',
            'Job type',
        ],
        [
            'Mobile Developer',
            'Pied Piper',
            'Interview',
            '$90k-$110k',
            new Date(2026, 0, 12),
            'piedpiper.example/jobs/m1',
            'Jian',
            'Hybrid',
            'Full time',
        ],
        [
            'Mobile Developer',
            'Pied Piper Inc.',
            'interview',
            '$90k-$110k',
            new Date(2026, 0, 13),
            'https://piedpiper.example/jobs/m1/',
            null,
            'Hybrid',
            'Full time',
        ],
        [
            'Data Scientist',
            'Massive Dynamic',
            'Withdrawn',
            '130000-150000',
            '2026-01-20',
            null,
            null,
            'In office',
            'Contract to hire',
        ],
        [
            'Intern',
            'Wayne Enterprises',
            'Applied',
            '$22/hour',
            new Date(2026, 0, 25),
            'ftp://wayne.example/x',
            null,
            'Remote',
            'Internship',
        ],
    ],
})
XLSX.writeFile(ods, here('clean/applications.ods'), { bookType: 'ods' })
