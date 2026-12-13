import { benefit, bonus, equity, match, pto, signOn, someEquity, yearly } from '../pay'
import type { SeedSearch } from '../types'
import type { MarketingCompanyKey } from './companies'

export const marketingSearch: SeedSearch<MarketingCompanyKey> = {
    name: 'Senior Engineer',
    icon: 'laptop-code',
    rounds: [
        ['Recruiter Screening', 'Recruiter call'],
        ['Interview', 'Technical phone screen'],
        ['Skills Assessment', 'Take-home exercise'],
        ['Interview', 'Virtual onsite'],
        ['Interview', 'Hiring manager chat'],
    ],
    listings: [
        {
            track: 'counter',
            favorite: true,
            jobTitle: 'Staff Software Engineer, Payments Platform',
            company: 'kitepay',
            description:
                '## About the role\n' +
                'Kitepay moves money for 40,000 small businesses. The Payments Platform team owns ' +
                'the ledger, the payout scheduler and the APIs every other team builds on.\n\n' +
                '## What you will do\n' +
                '- Lead the redesign of the payout scheduler for same-day settlement\n' +
                '- Set technical direction for a team of seven engineers\n' +
                '- Work with risk and compliance on how money moves and is recorded\n\n' +
                '## About you\n' +
                '- 8+ years building backend systems, 2+ leading projects across teams\n' +
                '- Experience with double-entry ledgers or other financial systems\n' +
                '- Clear, careful writing\n\n' +
                'Base salary: **$205,000 – $250,000**, plus equity and a 4% 401(k) match.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'United States',
            skills: [
                { name: 'Go', years: 5 },
                { name: 'PostgreSQL', years: 6 },
                { name: 'Distributed systems', years: 5 },
            ],
            compensation: yearly(205000, 250000, someEquity(), match(4), benefit('health')),
            offer: yearly(224000, null, equity(300000), match(4), benefit('health'), pto(25)),
            counter: yearly(240000, null, equity(340000), signOn(20000)),
            final: yearly(
                235000,
                null,
                equity(320000),
                signOn(15000),
                match(4),
                benefit('health'),
                pto(25),
            ),
            prosCons: [
                ['pro', 'Team I met in the onsite was great', 4],
                ['pro', 'Fully remote', 3],
                ['con', 'On-call every six weeks', 2],
            ],
        },
        {
            track: 'offer',
            favorite: true,
            jobTitle: 'Senior Backend Engineer',
            company: 'larchmere',
            description:
                'Larchmere Labs builds lab-scheduling software for university research groups. We ' +
                'are a 60-person company, profitable, with no plans to raise.\n\n' +
                '**You will**\n' +
                '- Own the booking engine and its calendar integrations\n' +
                '- Mentor two engineers early in their careers\n\n' +
                '**You have**\n' +
                '- 6+ years with TypeScript or Python on the backend\n' +
                '- Shipped and run a product used by real customers\n\n' +
                'Hybrid, 2 days a week in Denver. $175,000 – $205,000 plus a 10–15% annual bonus.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Denver, CO',
            skills: [
                { name: 'TypeScript', years: 6 },
                { name: 'Python', years: 3 },
            ],
            compensation: yearly(175000, 205000, bonus(10, 15), benefit('health')),
            offer: yearly(196000, null, bonus(10), match(5), benefit('health'), pto(30)),
            prosCons: [
                ['pro', 'Short commute', 3],
                ['pro', 'Profitable, no investors', 2],
                ['con', 'No equity', 2],
            ],
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Senior Software Engineer, Developer Tools',
            company: 'cobaltine',
            description: null,
            workplaceType: 'remote',
            location: 'United States',
            compensation: yearly(180000, 225000, someEquity()),
        },
        {
            track: 'applied',
            upcoming: true,
            jobTitle: 'Senior Software Engineer, Care Coordination',
            company: 'tidewell',
            description:
                'Tidewell Health helps nurses coordinate care after a patient leaves the hospital. ' +
                'Join the team building the coordination timeline used by 300 clinics.\n\n' +
                '- 5+ years building web applications\n' +
                '- Experience with healthcare data (FHIR, HL7) is a plus\n\n' +
                'Remote in the US. $170,000 – $200,000, equity and benefits.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'United States',
            skills: [
                { name: 'TypeScript', years: 5 },
                { name: 'React', years: 4 },
            ],
            compensation: yearly(170000, 200000, someEquity(), benefit('health')),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Senior Platform Engineer',
            company: 'parcelwise',
            description: null,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Chicago, IL',
            compensation: yearly(160000, 190000),
        },
        {
            track: 'applied',
            jobTitle: 'Software Engineer III, Fleet Software',
            company: 'brindlebot',
            description: null,
            workplaceType: 'onsite',
            location: 'Boulder, CO',
            estimate: yearly(150000, 185000),
        },
        {
            track: 'ghosted',
            jobTitle: 'Senior Data Engineer',
            company: 'fennwick',
            description: null,
            workplaceType: 'remote',
            location: 'United States',
            compensation: yearly(155000, 180000),
        },
        {
            track: 'rejected',
            jobTitle: 'Senior Engineer, Editor Experience',
            company: 'quillmark',
            description: null,
            workplaceType: 'remote',
            location: 'United States',
            compensation: yearly(185000, 215000, someEquity()),
        },
        {
            track: 'saved',
            jobTitle: 'Lead Engineer, Live Services',
            company: 'emberly',
            description: null,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Austin, TX',
            estimate: yearly(170000, 210000),
        },
        {
            track: 'saved',
            jobTitle: 'Senior Software Engineer',
            company: 'wrenfold',
            description: null,
            workplaceType: 'remote',
            location: 'United States',
        },
    ],
    contacts: [
        {
            firstName: 'Noor',
            lastName: 'Haddad',
            jobTitle: 'Technical Recruiter',
            company: 'kitepay',
            notes: 'Ran the whole loop. Wants an answer by end of next week.',
            preferredContactMethod: 'email',
        },
        {
            firstName: 'Theo',
            lastName: 'Lindqvist',
            jobTitle: 'Engineering Manager, Booking',
            company: 'larchmere',
            notes: 'Hiring manager. Met at a Denver Go meetup in the spring.',
            preferredContactMethod: 'linkedin',
        },
    ],
}
