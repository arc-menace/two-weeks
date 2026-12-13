import { benefit, bonus, equity, hourly, match, pto, signOn, someEquity, yearly } from '../pay'
import type { SeedSearch } from '../types'

export const lawyer: SeedSearch = {
    name: 'Lawyer',
    icon: 'file-signature',
    rounds: [
        ['Recruiter Screening', 'Call with legal recruiting'],
        ['Skills Assessment', 'Writing sample submitted'],
        ['Interview', 'Callback interviews'],
        ['Interview', 'Meeting with the hiring partner'],
    ],
    listings: [
        {
            track: 'saved',
            jobTitle: 'Corporate Associate, M&A',
            company: 'kirkland',
            description:
                '## Opportunity\n' +
                "Kirkland & Ellis's Chicago office seeks a mid-level associate for its M&A practice.\n\n" +
                '## Responsibilities\n' +
                '- Draft and negotiate purchase agreements and ancillary documents\n' +
                '- Run diligence and manage signing and closing\n' +
                '- Advise private equity sponsors and their portfolio companies\n\n' +
                '## Qualifications\n' +
                '- 3–5 years of M&A experience at a large firm\n' +
                '- Excellent academic credentials; admitted or eligible in Illinois\n\n' +
                'Salary follows the market scale: $260,000 – $365,000 by class year, plus bonus.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 4,
            location: 'Chicago, IL',
            skills: [
                { name: 'M&A', years: 3 },
                { name: 'Private equity', years: null },
                { name: 'Illinois bar', years: null },
            ],
            compensation: yearly(260000, 365000, bonus(20, 40), benefit('health')),
        },
        {
            track: 'saved',
            jobTitle: 'Technology Transactions Associate',
            company: 'goodwin',
            description: null,
            estimate: yearly(260000, 365000),
        },
        {
            track: 'applied',
            upcoming: true,
            jobTitle: 'Commercial Technology Transactions Associate',
            company: 'cooley',
            description:
                'Cooley is seeking a mid-level associate for its Commercial Technology Transactions ' +
                'group in Palo Alto or San Francisco.\n\n' +
                '**The work**\n' +
                '- Negotiate SaaS, licensing, cloud and data agreements for tech and life sciences clients\n' +
                '- Advise on IP and privacy issues in commercial deals\n' +
                '- Support M&A and financing diligence\n\n' +
                '**Requirements**\n' +
                '- 3–6 years of technology transactions experience\n' +
                '- California bar admission or eligibility\n\n' +
                'Base salary range: $260,000 – $390,000, depending on class year.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Palo Alto, CA; San Francisco, CA',
            skills: [
                { name: 'Technology transactions', years: 3 },
                { name: 'SaaS agreements', years: null },
                { name: 'California bar', years: null },
            ],
            compensation: yearly(260000, 390000, bonus(20, 40), benefit('health')),
        },
        {
            track: 'applied',
            jobTitle: 'Staff Attorney, Speech, Privacy & Technology Project',
            company: 'aclu',
            description:
                'The ACLU Speech, Privacy, and Technology Project works to protect free speech and ' +
                'privacy in the digital age.\n\n' +
                '- Litigate cases on surveillance, AI and online speech\n' +
                '- Draft amicus briefs and advocacy materials\n' +
                '- Work with affiliates nationwide\n\n' +
                'At least 4 years of litigation experience; admission to a state bar. New York, hybrid. ' +
                'Salary: $129,516 – $150,000, per our union scale.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'New York, NY',
            skills: [
                { name: 'Litigation', years: 4 },
                { name: 'Privacy law', years: null },
            ],
            compensation: yearly(129516, 150000, benefit('health'), pto(25)),
        },
        {
            track: 'rejected',
            jobTitle: 'Mergers & Acquisitions Associate',
            company: 'skadden',
            description:
                "Skadden's New York office seeks an associate with 3 to 5 years of public company " +
                'M&A experience.\n\n' +
                '- Work on public and private acquisitions, spin-offs and joint ventures\n' +
                '- Draft merger agreements and SEC disclosure\n\n' +
                'Strong academic record and New York bar admission required. Salary ranges from ' +
                '$225,000 to $435,000 depending on class year.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 4,
            location: 'New York, NY',
            skills: [
                { name: 'Public M&A', years: 3 },
                { name: 'SEC disclosure', years: null },
                { name: 'New York bar', years: null },
            ],
            compensation: yearly(225000, 435000, bonus(20, 40)),
        },
        {
            track: 'rejected',
            jobTitle: 'Privacy & Cybersecurity Associate',
            company: 'fenwick',
            description:
                'Fenwick seeks an associate to advise technology companies on privacy and data ' +
                'security compliance.\n\n' +
                '- Counsel clients on CCPA/CPRA, GDPR and emerging AI laws\n' +
                '- Draft privacy policies and data processing agreements\n' +
                '- Help clients respond to data incidents\n\n' +
                '2–5 years of privacy experience; CIPP certification a plus. San Francisco. ' +
                '$225,000 – $435,000 by class year.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'San Francisco, CA',
            skills: [
                { name: 'Privacy law', years: 2 },
                { name: 'GDPR', years: null },
                { name: 'CIPP/US', years: null },
            ],
            compensation: yearly(225000, 435000, bonus(20, 40)),
        },
        {
            track: 'ghosted',
            jobTitle: 'Technology Companies Group Associate',
            company: 'orrick',
            description:
                "Orrick's Technology Companies Group represents startups from formation through IPO.\n\n" +
                '- Advise founders on formation, equity and governance\n' +
                '- Run venture financings for companies and investors\n\n' +
                '2–5 years of emerging companies experience. Seattle, hybrid. $225,000 – $415,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'Venture financing', years: 2 },
                { name: 'Emerging companies', years: null },
            ],
            compensation: yearly(225000, 415000, bonus(20, 40)),
        },
        {
            track: 'ghosted',
            jobTitle: 'Staff Attorney, Civil Practice',
            company: 'legalAid',
            description:
                'The Civil Practice represents low-income New Yorkers in housing, benefits and ' +
                'consumer matters.\n\n' +
                '- Carry a caseload of eviction defense matters in Housing Court\n' +
                '- Counsel clients and community groups\n\n' +
                'Admission to the New York bar (or sitting for the next exam). Salary per the ' +
                'collective bargaining agreement: $81,000 – $130,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 5,
            location: 'Brooklyn, NY',
            skills: [
                { name: 'Housing law', years: null },
                { name: 'New York bar', years: null },
            ],
            compensation: yearly(81000, 130000, benefit('health'), benefit('tuition')),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Commercial Counsel (Contract)',
            company: null,
            hirer: 'axiom',
            description:
                'Axiom is placing a commercial counsel with a fintech client for a 6-month ' +
                'engagement.\n\n' +
                '- Negotiate customer, vendor and partnership agreements\n' +
                '- Support the in-house team on a high volume of deals\n\n' +
                '5+ years of commercial contracting, in-house experience preferred. Remote. ' +
                '$110 – $140/hr.',
            employmentType: 'fullTime',
            engagementType: 'contract',
            contractLengthMonths: 6,
            workplaceType: 'remote',
            location: 'Remote, US',
            skills: [
                { name: 'Commercial contracts', years: 5 },
                { name: 'Fintech', years: null },
            ],
            compensation: hourly(110, 140, 40),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Technology Transactions Associate',
            company: 'dwt',
            description:
                'Davis Wright Tremaine seeks a technology transactions associate for its Seattle ' +
                'office.\n\n' +
                '- Draft and negotiate licensing, outsourcing and cloud services agreements\n' +
                '- Advise on privacy and IP in commercial deals\n\n' +
                '3+ years of experience. Washington bar admission or eligibility. $205,000 – $300,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'Technology transactions', years: 3 },
                { name: 'Washington bar', years: null },
            ],
            compensation: yearly(205000, 300000, bonus(10, 25), benefit('health')),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Emerging Companies & Growth Associate',
            company: 'latham',
            description:
                'Latham & Watkins seeks a mid-level associate for its Emerging Companies & Growth ' +
                'practice in the Bay Area.\n\n' +
                '- Represent high-growth companies and venture investors\n' +
                '- Lead venture financings and general corporate work\n\n' +
                'Superior academic credentials and 3+ years of relevant experience. Menlo Park. ' +
                '$225,000 – $435,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Menlo Park, CA',
            skills: [
                { name: 'Venture financing', years: 3 },
                { name: 'California bar', years: null },
            ],
            compensation: yearly(225000, 435000, bonus(20, 40)),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Trial Attorney, Antitrust Division',
            company: 'doj',
            rounds: [['Interview', 'Panel interview with section chiefs']],
            description:
                'The Antitrust Division seeks experienced attorneys for its Technology and Digital ' +
                'Platforms Section.\n\n' +
                '- Investigate and litigate civil merger and conduct cases\n' +
                '- Take depositions and work with economists\n\n' +
                'Must be a U.S. citizen and an active member of a bar. GS-14 to GS-15: $142,488 – ' +
                '$191,900. Washington, DC.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Washington, DC',
            skills: [
                { name: 'Antitrust', years: null },
                { name: 'Litigation', years: 3 },
            ],
            compensation: yearly(142488, 191900, benefit('health'), pto(26)),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Attorney, Commercial Transactions',
            company: 'microsoft',
            description:
                'Corporate, External and Legal Affairs is looking for a commercial attorney to ' +
                'support the Azure business.\n\n' +
                '**Responsibilities**\n' +
                '- Negotiate complex cloud agreements with enterprise customers\n' +
                '- Advise business teams on contract strategy and risk\n\n' +
                '**Qualifications**\n' +
                '- JD and 5+ years of commercial transactions experience\n\n' +
                'Attorney IC4: $133,600 – $256,800. Redmond, hybrid.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Redmond, WA',
            skills: [
                { name: 'Commercial transactions', years: 5 },
                { name: 'Cloud agreements', years: null },
            ],
            compensation: yearly(133600, 256800, bonus(15), someEquity(), match(3)),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Technology Transactions Associate',
            company: 'wsgr',
            description:
                'Wilson Sonsini seeks a technology transactions associate to advise clients on ' +
                'licensing and strategic commercial deals.\n\n' +
                '- Draft and negotiate IP licenses, collaborations and SaaS agreements\n' +
                '- Support M&A on IP diligence\n\n' +
                '3–5 years of experience. Palo Alto. $225,000 – $435,000 by class year.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Palo Alto, CA',
            skills: [
                { name: 'IP licensing', years: 3 },
                { name: 'Technology transactions', years: null },
            ],
            compensation: yearly(225000, 435000, bonus(20, 40)),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Corporate Counsel, Commercial',
            company: 'nike',
            description:
                'Support Nike Direct on agreements with technology, marketing and retail partners.\n\n' +
                '- Draft and negotiate a wide range of commercial agreements\n' +
                '- Advise on advertising and promotions law\n\n' +
                'JD and 5+ years at a firm or in-house. Beaverton, OR. $150,000 – $250,000, plus bonus.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Beaverton, OR',
            skills: [
                { name: 'Commercial contracts', years: 5 },
                { name: 'Advertising law', years: null },
            ],
            compensation: yearly(150000, 250000, bonus(15), benefit('health')),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Contract Attorney, Document Review',
            company: null,
            hirer: 'robertHalf',
            rounds: [
                ['Recruiter Screening', 'Call with the Robert Half recruiter'],
                ['Skills Assessment', 'Conflicts check and review test'],
                ['Interview', 'Call with the supervising attorney'],
            ],
            description:
                'Robert Half Legal is staffing a second-request document review for an Am Law 100 ' +
                'firm.\n\n' +
                '- Review documents for responsiveness and privilege in Relativity\n' +
                '- Estimated 3 months, 40+ hours a week\n\n' +
                'Active bar license in any U.S. jurisdiction. Remote. $55/hr, overtime eligible.',
            employmentType: 'fullTime',
            engagementType: 'temporary',
            contractLengthMonths: 3,
            workplaceType: 'remote',
            location: 'Remote, US',
            skills: [
                { name: 'Relativity', years: null },
                { name: 'Document review', years: null },
            ],
            compensation: hourly(55, null, 40),
        },
        {
            track: 'offer',
            favorite: true,
            jobTitle: 'Product Counsel',
            company: 'stripe',
            description:
                '## About the team\n' +
                'Product Counsel at Stripe work with product and engineering teams to launch new ' +
                'payments products around the world.\n\n' +
                '## Responsibilities\n' +
                '- Advise on payments regulation, privacy and consumer protection\n' +
                '- Review product launches and help design compliant solutions\n' +
                '- Negotiate agreements with banking partners\n\n' +
                '## Minimum requirements\n' +
                '- JD and active bar membership\n' +
                '- 5+ years at a top firm or in-house at a technology company\n\n' +
                'Seattle or remote in the U.S. Annual salary: $194,000 – $291,000, plus equity.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Seattle, WA; Remote, US',
            skills: [
                { name: 'Payments regulation', years: null },
                { name: 'Product counseling', years: 5 },
                { name: 'Privacy law', years: null },
            ],
            compensation: yearly(194000, 291000, someEquity(), benefit('health')),
            offer: yearly(235000, null, equity(260000), match(4), benefit('health'), pto(20)),
            prosCons: [
                ['pro', 'In-house, sane hours', 4],
                ['con', 'Big pay cut from the firm', 3],
            ],
        },
        {
            track: 'counter',
            favorite: true,
            jobTitle: 'Senior Commercial Counsel',
            company: 'ramp',
            description:
                'Ramp is hiring its next commercial lawyer to support a fast-growing sales team.\n\n' +
                '**What you will do**\n' +
                '- Own negotiations for enterprise customer agreements\n' +
                '- Build templates and playbooks so sales can move without legal\n' +
                '- Advise on product and partnership deals\n\n' +
                '**What you need**\n' +
                '- 6+ years of commercial experience, ideally split between a firm and in-house\n\n' +
                'New York, in office 3 days a week. $210,000 – $260,000 plus equity.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'New York, NY',
            skills: [
                { name: 'Commercial contracts', years: 6 },
                { name: 'SaaS agreements', years: null },
            ],
            compensation: yearly(210000, 260000, someEquity(), benefit('health')),
            offer: yearly(225000, null, equity(200000), benefit('health'), pto(20)),
            counter: yearly(250000, null, equity(260000), signOn(25000)),
            prosCons: [
                ['pro', 'Early enough to build the function', 3],
                ['con', 'Startup equity risk', 2],
            ],
        },
    ],
    contacts: [
        {
            firstName: 'Rachel',
            lastName: 'Stein',
            jobTitle: 'Legal Recruiting Manager',
            company: 'stripe',
            notes: 'Offer call went well. Equity details coming in writing.',
            preferredContactMethod: 'email',
        },
        {
            firstName: 'Omar',
            lastName: 'Haddad',
            jobTitle: 'Deputy General Counsel',
            company: 'ramp',
            notes: 'Hiring manager. Met at a legal ops dinner in the spring.',
            preferredContactMethod: 'email',
        },
    ],
}
