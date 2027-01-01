// What the guide's pictures show on top of the marketing set (src/db/seed/marketing): a week with
// something on every day, a finished resume and a listing to add. All invented, as that set is: a real
// company in a picture of the app reads as its endorsement.

/** A Thursday, so the week board has days behind it and ahead. */
export const NOW = '2026-11-19T10:12:00-07:00'

type WeekEvent = {
    company: string
    status: 'Applied' | 'Interview'
    title?: string
    /** From NOW. */
    day: number
    hour?: number
    happened: true | null
}

/** One of them is past and never marked, which Home asks about. In the order they are added, so the
 *  last company is first in the list. */
export const WEEK: WeekEvent[] = [
    { company: 'Emberly Games', status: 'Applied', day: -20, happened: true },
    {
        company: 'Emberly Games',
        status: 'Interview',
        title: 'Studio lead interview',
        day: -9,
        hour: 15,
        happened: true,
    },
    { company: 'Wrenfold', status: 'Applied', day: 0, happened: true },
    {
        company: 'Brindlebot Robotics',
        status: 'Interview',
        title: 'Fleet team interview',
        day: -1,
        hour: 14,
        happened: null,
    },
    {
        company: 'Tidewell Health',
        status: 'Interview',
        title: 'Panel interview',
        day: 1,
        hour: 11,
        happened: null,
    },
]

/** Five listings with skills are what "Skills in demand" needs; the marketing set has three. */
export const SKILLS = {
    'Brindlebot Robotics': ['TypeScript', 'Python', 'Go', 'Distributed systems'],
    'Fennwick Analytics': ['Python', 'PostgreSQL', 'SQL', 'Airflow'],
    'Emberly Games': ['Go', 'TypeScript', 'Kubernetes', 'PostgreSQL'],
    Quillmark: ['TypeScript', 'React', 'Accessibility'],
}

/** What the resume clip types. */
export const NEW_BULLET = '- Mentored two engineers through their first on-call rotation'

/** The journal's own facts, so the pages agree with each other. */
export const RESUME = `## Summary

Staff engineer who makes other engineers faster. Eight years across developer platforms, billing and reporting products.

## Experience

### Staff Software Engineer | Kestrel Labs | Denver, CO | Jun 2023 – Present

- Tech lead for a developer platform team of six
- Moved 40 repos from Jenkins to GitHub Actions with no code freeze
- Own the build, test and deploy path for about 40 services

### Senior Software Engineer | Brightwater Analytics | Denver, CO | Apr 2021 – May 2023

- Led usage-based billing from design to launch
- Cut the cloud bill by $18k a month by removing idle read replicas

### Software Engineer | Brightwater Analytics | Denver, CO | Jan 2019 – Mar 2021

- Built reporting features in Python and PostgreSQL

## Skills

**Languages:** TypeScript, Go, Python \\
**Tools:** PostgreSQL, Kubernetes, GitHub Actions

## Education

### B.S. Computer Science | University of Colorado Boulder | 2018
`

export const LISTING_URL = 'https://harborlight.example/careers/senior-product-engineer'

export const LISTING_PAGE = `<!doctype html><html><head><title>Senior Product Engineer</title>
<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: 'Senior Product Engineer',
    datePosted: '2026-11-16',
    employmentType: 'FULL_TIME',
    hiringOrganization: {
        '@type': 'Organization',
        name: 'Harborlight',
        sameAs: 'https://harborlight.example',
    },
    jobLocationType: 'TELECOMMUTE',
    applicantLocationRequirements: { '@type': 'Country', name: 'United States' },
    baseSalary: {
        '@type': 'MonetaryAmount',
        currency: 'USD',
        value: {
            '@type': 'QuantitativeValue',
            minValue: 165000,
            maxValue: 195000,
            unitText: 'YEAR',
        },
    },
    skills: 'TypeScript, PostgreSQL',
    description:
        '<p>Harborlight makes booking software for small ferries and tour boats. You will own the ' +
        'booking flow from the first click to the boarding pass.</p><ul><li>5+ years building web ' +
        'products with TypeScript</li><li>Comfortable talking to customers</li></ul>',
})}</script></head><body><h1>Senior Product Engineer</h1></body></html>`

export const SPREADSHEET = `Role,Employer,Applied on,Where,Stage
Support Engineer,Juniper Row,2026-09-14,Denver CO,Rejected
Solutions Engineer,Fieldnote,2026-09-22,Remote,Interview
Platform Engineer,Marrow & Co,2026-10-05,Remote,Applied
`
