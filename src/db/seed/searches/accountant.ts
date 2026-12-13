// The closed search: it ended a year ago with the counter accepted, and the
// other offer and the open applications withdrawn.
import { blankCompensationItem as item } from '../../../shared/compensation'
import { benefit, bonus, equity, hourly, match, pto, signOn, usd, yearly } from '../pay'
import type { SeedSearch } from '../types'

export const accountant: SeedSearch = {
    name: 'Accountant',
    icon: 'table-list',
    rounds: [
        ['Recruiter Screening', 'Recruiter screen'],
        ['Interview', 'Interview with the controller'],
        ['Skills Assessment', 'Excel and reconciliation test'],
        ['Interview', 'Meet the CFO'],
    ],
    listings: [
        {
            track: 'saved',
            jobTitle: 'Senior Accountant, Corporate Accounting',
            company: 'costco',
            description:
                '## Job summary\n' +
                'Costco corporate accounting in Issaquah is hiring a senior accountant for the ' +
                'fixed assets and lease accounting team.\n\n' +
                '## Duties\n' +
                '- Prepare month-end close entries and reconciliations\n' +
                '- Account for leases under ASC 842\n' +
                '- Support the external audit\n\n' +
                '## Required\n' +
                "- Bachelor's in accounting, 4+ years of experience\n" +
                '- CPA preferred\n\n' +
                'Onsite in Issaquah, WA. $85,000 – $105,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 5,
            location: 'Issaquah, WA',
            skills: [
                { name: 'ASC 842', years: null },
                { name: 'Month-end close', years: 4 },
                { name: 'CPA', years: null },
            ],
            compensation: yearly(85000, 105000, match(4), benefit('health')),
        },
        {
            track: 'saved',
            jobTitle: 'Audit Manager',
            company: 'kpmg',
            description: null,
            estimate: yearly(115000, 150000),
        },
        {
            track: 'applied',
            jobTitle: 'Senior Accountant, Financial Reporting',
            company: 'target',
            description:
                "Join Target's external reporting team in Minneapolis.\n\n" +
                '- Prepare 10-Q and 10-K footnotes and supporting schedules\n' +
                '- Research technical accounting questions\n' +
                '- Support SOX controls over financial reporting\n\n' +
                'CPA and 3+ years of public accounting or SEC reporting experience. Hybrid. ' +
                '$80,000 – $120,000 plus bonus.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Minneapolis, MN',
            skills: [
                { name: 'SEC reporting', years: 3 },
                { name: 'SOX', years: null },
                { name: 'CPA', years: null },
            ],
            compensation: yearly(80000, 120000, bonus(10), benefit('health')),
        },
        {
            track: 'applied',
            jobTitle: 'Revenue Accountant',
            company: 'gusto',
            description:
                'Gusto is looking for a revenue accountant to own revenue recognition for our ' +
                'payroll and benefits products.\n\n' +
                '- Run the monthly revenue close\n' +
                '- Apply ASC 606 to new products and pricing\n' +
                '- Partner with billing and FP&A\n\n' +
                '3+ years in revenue accounting, SaaS preferred. Remote in the U.S. $95,000 – $125,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Remote, US',
            skills: [
                { name: 'ASC 606', years: 3 },
                { name: 'NetSuite', years: null },
            ],
            compensation: yearly(95000, 125000, benefit('health'), pto(20)),
        },
        {
            track: 'rejected',
            jobTitle: 'Assurance Manager',
            company: 'pwc',
            description:
                'Lead audit engagements for public and private clients in technology and media.\n\n' +
                '- Plan and run audits and manage the engagement team\n' +
                '- Build client relationships at the controller and CFO level\n\n' +
                'Active CPA, 6+ years of audit experience. Seattle. $110,000 – $160,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'External audit', years: 6 },
                { name: 'CPA', years: null },
            ],
            compensation: yearly(110000, 160000, bonus(5, 10), benefit('health')),
        },
        {
            track: 'rejected',
            jobTitle: 'Senior Accountant, Global Tax',
            company: 'starbucks',
            description:
                'Support tax provision and compliance for Starbucks international markets.\n\n' +
                '- Prepare quarterly tax provision workpapers under ASC 740\n' +
                '- Coordinate with international finance teams\n\n' +
                '4+ years of tax experience, CPA preferred. Seattle, hybrid. $83,000 – $122,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'ASC 740', years: 4 },
                { name: 'Tax provision', years: null },
            ],
            compensation: yearly(83000, 122000, bonus(10), match(5)),
        },
        {
            track: 'ghosted',
            jobTitle: 'Senior, Financial Accounting Advisory Services',
            company: 'ey',
            description:
                'Help clients with complex accounting changes, IPO readiness and transactions.\n\n' +
                '- Draft accounting memos and position papers\n' +
                '- Support carve-out financial statements\n\n' +
                'CPA and 3+ years in audit or advisory. Seattle. $88,000 – $140,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'Technical accounting', years: 3 },
                { name: 'IPO readiness', years: null },
            ],
            compensation: yearly(88000, 140000, benefit('health')),
        },
        {
            track: 'ghosted',
            jobTitle: 'Seasonal Tax Professional',
            company: 'hrBlock',
            description:
                'Prepare individual returns for H&R Block clients this tax season.\n\n' +
                '- January through April, flexible schedule\n' +
                '- Complete returns in office or virtually\n\n' +
                'CPAs and EAs welcome. $20 – $35/hr plus performance bonus.',
            employmentType: 'partTime',
            engagementType: 'seasonal',
            contractLengthMonths: 4,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Seattle, WA',
            skills: [{ name: 'Individual tax', years: null }],
            compensation: hourly(
                20,
                35,
                25,
                item('pay', 'bonus', {
                    label: 'Performance bonus',
                    amountMin: usd(500),
                    period: 'oneTime',
                    isGuaranteed: false,
                }),
            ),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Interim Senior Accountant',
            company: null,
            hirer: 'robertHalf',
            description:
                'Robert Half is staffing an interim senior accountant for a Seattle software ' +
                'company through year-end close.\n\n' +
                '- Month-end close, reconciliations and audit support\n' +
                '- 3-month assignment, possible extension\n\n' +
                'NetSuite experience required. Hybrid. $50 – $60/hr.',
            employmentType: 'fullTime',
            engagementType: 'temporary',
            contractLengthMonths: 3,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Seattle, WA',
            skills: [
                { name: 'NetSuite', years: null },
                { name: 'Month-end close', years: 3 },
            ],
            compensation: hourly(50, 60, 40),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Audit Senior Associate',
            company: 'grantThornton',
            description:
                'Grant Thornton seeks an audit senior for its Seattle office serving middle-market ' +
                'clients.\n\n' +
                '- Run fieldwork and supervise associates\n' +
                '- Review workpapers and draft financial statements\n\n' +
                'CPA or CPA-eligible, 2–4 years of audit. $78,000 – $105,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'External audit', years: 2 },
                { name: 'CPA', years: null },
            ],
            compensation: yearly(78000, 105000, benefit('health')),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Audit & Assurance Senior',
            company: 'deloitte',
            description:
                'Join our Audit & Assurance practice serving consumer and technology clients.\n\n' +
                '- Lead audit areas and coach staff\n' +
                '- Evaluate internal controls and accounting judgments\n\n' +
                'CPA or CPA-eligible, 3+ years of audit. Seattle. $90,000 – $130,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'External audit', years: 3 },
                { name: 'Internal controls', years: null },
            ],
            compensation: yearly(90000, 130000, bonus(5), benefit('health')),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Senior Financial Accountant',
            company: 'kaiser',
            description:
                'Kaiser Permanente is hiring a senior financial accountant for regional finance in ' +
                'Oakland.\n\n' +
                '- Prepare financial statements for hospital entities\n' +
                '- Lead account reconciliations and variance analysis\n\n' +
                '5+ years of accounting experience; CPA preferred. Hybrid. $102,000 – $132,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Oakland, CA',
            skills: [
                { name: 'Financial reporting', years: 5 },
                { name: 'Variance analysis', years: null },
            ],
            compensation: yearly(102000, 132000, benefit('health'), pto(24)),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Tax Senior, Private Company Services',
            company: 'deloitte',
            description:
                'Advise privately held businesses and their owners on tax planning and compliance.\n\n' +
                '- Prepare and review partnership, S-corp and individual returns\n' +
                '- Assist with planning projects and tax research\n\n' +
                '3+ years of tax experience, CPA or EA. Seattle. $85,000 – $125,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'Partnership tax', years: 3 },
                { name: 'CPA', years: null },
            ],
            compensation: yearly(85000, 125000, bonus(5), benefit('health')),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Supervisor, Assurance',
            company: 'rsm',
            description:
                'RSM is looking for an assurance supervisor to lead engagements for middle-market ' +
                'clients.\n\n' +
                '- Manage engagement teams and timelines\n' +
                '- Review financial statements and footnotes\n\n' +
                'Active CPA, 4+ years of audit. Seattle, hybrid. $95,000 – $135,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'External audit', years: 4 },
                { name: 'CPA', years: null },
            ],
            compensation: yearly(95000, 135000, benefit('health')),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Senior Accountant, Client Accounting & Advisory',
            company: 'bakerTilly',
            description:
                'Serve as the outsourced accounting team for a portfolio of growing companies.\n\n' +
                '- Close the books monthly for several clients\n' +
                '- Prepare financial packages and advise on process\n\n' +
                '3+ years of accounting experience. Remote. $80,000 – $105,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Remote, US',
            skills: [
                { name: 'Outsourced accounting', years: 3 },
                { name: 'QuickBooks Online', years: null },
            ],
            compensation: yearly(80000, 105000, benefit('health')),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Senior Accountant, Revenue',
            company: 'microsoft',
            description:
                'Join Microsoft revenue accounting to support the Commercial Cloud business.\n\n' +
                '- Analyze complex contracts for revenue recognition\n' +
                '- Drive close automation in Power BI and Azure\n\n' +
                'CPA and 4+ years in revenue or public accounting. Redmond, hybrid. ' +
                '$94,300 – $182,600.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Redmond, WA',
            skills: [
                { name: 'ASC 606', years: 4 },
                { name: 'Power BI', years: null },
            ],
            compensation: yearly(94300, 182600, bonus(10), match(3)),
        },
        {
            track: 'offer',
            jobTitle: 'Assurance Manager',
            company: 'bdo',
            description:
                'BDO is hiring an assurance manager for its Seattle office.\n\n' +
                '- Manage a portfolio of audit clients in tech and manufacturing\n' +
                '- Develop and mentor seniors and associates\n\n' +
                'Active CPA, 5+ years of public accounting. $105,000 – $140,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'External audit', years: 5 },
                { name: 'CPA', years: null },
            ],
            compensation: yearly(105000, 140000, benefit('health')),
            offer: yearly(118000, null, bonus(5), benefit('health'), pto(23)),
            prosCons: [['con', 'Still public accounting hours', 3]],
        },
        {
            track: 'counter',
            favorite: true,
            jobTitle: 'Senior Accountant, Revenue',
            company: 'salesforce',
            description:
                '## About the role\n' +
                'Salesforce revenue accounting is hiring a senior accountant for the Slack and ' +
                'Tableau businesses.\n\n' +
                '## Responsibilities\n' +
                '- Own the monthly revenue close for multiple entities\n' +
                '- Review contracts for ASC 606 treatment\n' +
                '- Partner with deal desk and billing\n\n' +
                '## Requirements\n' +
                '- CPA and 4+ years of revenue or public accounting experience\n\n' +
                'Seattle or San Francisco, hybrid. $105,000 – $140,000, plus bonus and RSUs.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA; San Francisco, CA',
            skills: [
                { name: 'ASC 606', years: 4 },
                { name: 'Revenue accounting', years: null },
                { name: 'CPA', years: null },
            ],
            compensation: yearly(105000, 140000, bonus(10), benefit('health')),
            offer: yearly(112000, null, bonus(10), equity(20000), match(6), benefit('health')),
            counter: yearly(125000, null, bonus(10), equity(30000)),
            final: yearly(
                120000,
                null,
                bonus(10),
                equity(25000),
                signOn(10000),
                match(6),
                benefit('health'),
                pto(25),
            ),
            prosCons: [
                ['pro', 'Out of public accounting', 4],
                ['pro', 'Hybrid, 3 days in Seattle', 2],
            ],
        },
    ],
    contacts: [
        {
            firstName: 'Erin',
            lastName: 'Walsh',
            jobTitle: 'Senior Talent Acquisition Partner',
            company: 'salesforce',
            notes: 'Recruiter for the Revenue team. Moved fast once the CFO signed off.',
            preferredContactMethod: 'email',
        },
        {
            firstName: 'Kevin',
            lastName: 'Tran',
            jobTitle: 'Recruiting Manager',
            company: 'robertHalf',
            notes: 'Calls about contract roles every few weeks. Good for interim work.',
            preferredContactMethod: 'phone',
        },
    ],
}
