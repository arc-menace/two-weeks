import { benefit, bonus, equity, hourly, match, pto, signOn, someEquity, yearly } from '../pay'
import type { SeedSearch } from '../types'

export const marketing: SeedSearch = {
    name: 'Marketing',
    icon: 'gear',
    rounds: [
        ['Recruiter Screening', 'Recruiter screen'],
        ['Interview', 'Hiring manager interview'],
        ['Skills Assessment', 'Case study'],
        ['Interview', 'Case study presentation'],
        ['Interview', 'Final with the VP of Marketing'],
    ],
    listings: [
        {
            track: 'saved',
            jobTitle: 'Brand Marketing Manager',
            company: 'patagonia',
            description:
                '## About the team\n' +
                'Brand Marketing tells the stories behind our products and our activism, from ' +
                'catalog to campaign.\n\n' +
                '## What you will do\n' +
                '- Lead integrated campaigns for the outdoor and sportswear categories\n' +
                '- Brief and manage creative, media and PR partners\n' +
                '- Measure brand health and report what worked\n\n' +
                '## Who you are\n' +
                '- 6+ years in brand or integrated marketing\n' +
                '- A clear, careful writer with a love of the outdoors\n\n' +
                'Ventura, CA, onsite. $105,000 – $135,000. Onsite child care.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 5,
            location: 'Ventura, CA',
            skills: [
                { name: 'Brand marketing', years: 6 },
                { name: 'Campaign management', years: null },
            ],
            compensation: yearly(105000, 135000, benefit('health'), benefit('parentalLeave')),
        },
        {
            track: 'saved',
            jobTitle: 'Strategist',
            company: 'wiedenKennedy',
            description: null,
            estimate: yearly(95000, 125000),
        },
        {
            track: 'applied',
            upcoming: true,
            jobTitle: 'Product Marketing Manager, Canva for Teams',
            company: 'canva',
            description:
                'Canva for Teams is our fastest-growing product. We are looking for a product ' +
                'marketer to own positioning, launches and the in-product upgrade journey.\n\n' +
                '**What you will do**\n' +
                '- Own go-to-market for new Teams features\n' +
                '- Run customer research and turn it into messaging\n' +
                '- Partner with lifecycle and sales on upgrade campaigns\n\n' +
                '**You might be a fit if**\n' +
                '- You have 5+ years in product marketing for a SaaS product\n' +
                '- You can turn a messy product story into one sentence\n\n' +
                'San Francisco, hybrid. Base salary: $150,000 – $190,000 plus equity.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'San Francisco, CA',
            skills: [
                { name: 'Product marketing', years: 5 },
                { name: 'Go-to-market', years: null },
                { name: 'Customer research', years: null },
            ],
            compensation: yearly(150000, 190000, someEquity(), benefit('health')),
        },
        {
            track: 'applied',
            jobTitle: 'Senior Manager, Lifecycle Marketing',
            company: 'rei',
            description:
                'Lead the email, SMS and app messaging that keeps REI members engaged between trips.\n\n' +
                '- Own the lifecycle strategy and calendar for 24 million members\n' +
                '- Manage a team of 4 marketers\n' +
                '- Partner with analytics on testing and attribution\n\n' +
                'Requires 8+ years in CRM or lifecycle marketing and experience with Salesforce ' +
                'Marketing Cloud or Braze. Seattle area, hybrid. $126,300 – $185,000, plus annual ' +
                'incentive.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Kent, WA',
            skills: [
                { name: 'Lifecycle marketing', years: 8 },
                { name: 'Braze', years: null },
                { name: 'People management', years: null },
            ],
            compensation: yearly(126300, 185000, bonus(10), benefit('health')),
        },
        {
            track: 'rejected',
            jobTitle: 'Senior Manager, Brand Marketing, Running',
            company: 'nike',
            description:
                'Bring Nike Running to life for the everyday runner. You will lead seasonal ' +
                'campaigns across North America and work with athletes, run clubs and retail.\n\n' +
                '**Who we are looking for**\n' +
                "- Bachelor's degree and 8+ years in brand marketing\n" +
                '- Experience leading campaigns from brief to launch\n' +
                '- A runner, or someone who gets runners\n\n' +
                'Beaverton, OR. Hybrid. $128,000 – $210,000 plus bonus.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Beaverton, OR',
            skills: [
                { name: 'Brand marketing', years: 8 },
                { name: 'Athlete partnerships', years: null },
            ],
            compensation: yearly(128000, 210000, bonus(15), benefit('health')),
        },
        {
            track: 'rejected',
            jobTitle: 'Manager, CRM Marketing',
            company: 'sephora',
            description:
                'Beauty Insider is one of the largest loyalty programs in retail. As CRM Marketing ' +
                'Manager you will plan and run personalized email and push campaigns for it.\n\n' +
                '- Build segments and journeys in Salesforce Marketing Cloud\n' +
                '- Own the CRM promotional calendar for skincare\n' +
                '- Report on revenue and engagement weekly\n\n' +
                '5+ years of CRM or email marketing. San Francisco, hybrid. $115,000 – $135,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'San Francisco, CA',
            skills: [
                { name: 'Email marketing', years: 5 },
                { name: 'Salesforce Marketing Cloud', years: null },
            ],
            compensation: yearly(115000, 135000, bonus(8), benefit('health')),
        },
        {
            track: 'ghosted',
            jobTitle: 'Growth Marketing Manager, Paid Social',
            company: 'peloton',
            description:
                'Own paid social acquisition for the Peloton App. Manage a seven-figure monthly ' +
                'budget across Meta, TikTok and YouTube.\n\n' +
                '- Plan, launch and optimize campaigns\n' +
                '- Work with creative on testing frameworks\n' +
                '- Forecast and report CAC and payback\n\n' +
                '4+ years of performance marketing. New York, hybrid. $120,000 – $145,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'New York, NY',
            skills: [
                { name: 'Paid social', years: 4 },
                { name: 'Meta Ads', years: null },
                { name: 'TikTok Ads', years: null },
            ],
            compensation: yearly(120000, 145000, someEquity(), benefit('health')),
        },
        {
            track: 'ghosted',
            jobTitle: 'Associate Brand Manager, Greek Yogurt',
            company: 'chobani',
            description:
                'Help grow the #1 Greek yogurt brand in the U.S. Support the brand manager on ' +
                'innovation, pricing and promotion.\n\n' +
                '- Own the promotional calendar with sales\n' +
                '- Analyze Nielsen and Circana data\n' +
                '- Support new product launches from concept to shelf\n\n' +
                '2–4 years of CPG brand experience. New York, NY. $95,000 – $115,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'New York, NY',
            skills: [
                { name: 'CPG brand management', years: 2 },
                { name: 'Nielsen', years: null },
            ],
            compensation: yearly(95000, 115000, bonus(10), benefit('health')),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Account Director, Social',
            company: 'ogilvy',
            description:
                'Lead day-to-day social for a global beauty client. You will own the relationship, ' +
                'the scope and a team of six.\n\n' +
                '- Run always-on and campaign social across platforms\n' +
                '- Present work and results to senior clients\n' +
                '- Grow the account\n\n' +
                '7+ years of agency experience, 3+ in social. New York, hybrid. $120,000 – $150,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'New York, NY',
            skills: [
                { name: 'Social media', years: 3 },
                { name: 'Client services', years: 7 },
            ],
            compensation: yearly(120000, 150000, benefit('health')),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Content Marketing Manager (Contract)',
            company: 'adobe',
            hirer: 'aquent',
            description:
                'Aquent is hiring a contract Content Marketing Manager for Adobe Express.\n\n' +
                '- Write and edit blog posts, guides and landing pages\n' +
                '- Work with SEO on topic strategy\n' +
                '- 6-month assignment, likely to extend\n\n' +
                'Fully remote, Pacific hours. $55 – $65/hr, W2 with Aquent benefits.',
            employmentType: 'fullTime',
            engagementType: 'contract',
            contractLengthMonths: 6,
            workplaceType: 'remote',
            location: 'Remote, US',
            skills: [
                { name: 'Content marketing', years: 4 },
                { name: 'SEO', years: null },
            ],
            compensation: hourly(55, 65, 40, benefit('health')),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Senior Product Marketing Manager, Creative Cloud',
            company: 'adobe',
            description:
                'Drive go-to-market for Photoshop and Lightroom with creative professionals.\n\n' +
                '**What you will do**\n' +
                '- Define positioning and messaging for major releases\n' +
                '- Lead launch plans across web, social and events like Adobe MAX\n' +
                '- Build sales enablement for the enterprise team\n\n' +
                '**What you need**\n' +
                '- 8+ years of product marketing, ideally for creative tools\n\n' +
                'San Francisco or San Jose, hybrid. $141,100 – $264,700.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'San Francisco, CA; San Jose, CA',
            skills: [
                { name: 'Product marketing', years: 8 },
                { name: 'Launch planning', years: null },
            ],
            compensation: yearly(141100, 264700, bonus(15), someEquity(), benefit('health')),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Product Marketing Manager, Mailchimp',
            company: 'intuit',
            description:
                'Help small businesses grow with Mailchimp. Own messaging and launches for our SMS ' +
                'and automation products.\n\n' +
                '- Run competitive and customer research\n' +
                '- Write launch messaging and sales materials\n' +
                '- Partner with product on roadmap priorities\n\n' +
                '5+ years of B2B or SMB product marketing. Atlanta, hybrid. $137,000 – $185,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Atlanta, GA',
            skills: [
                { name: 'Product marketing', years: 5 },
                { name: 'SMB marketing', years: null },
            ],
            compensation: yearly(137000, 185000, bonus(10), someEquity()),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Senior Marketing Manager, Podcasts',
            company: 'spotify',
            description:
                'Grow listening for Spotify Originals and our partner shows. You will plan and run ' +
                'marketing for big launches and turn hits into habits.\n\n' +
                '- Lead integrated launch plans across owned, paid and social\n' +
                '- Work with creators and their teams\n' +
                '- Measure impact on reach and retention\n\n' +
                '7+ years in entertainment or consumer marketing. New York. $150,000 – $210,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'New York, NY',
            skills: [
                { name: 'Entertainment marketing', years: 7 },
                { name: 'Creator partnerships', years: null },
            ],
            compensation: yearly(150000, 210000, someEquity(), benefit('health')),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Social Media Marketing Manager',
            company: 'duolingo',
            description:
                'Yes, this is the job running the owl. Lead our TikTok and Instagram presence and ' +
                'keep Duo unhinged in exactly the right way.\n\n' +
                '- Concept, shoot and post short-form video daily\n' +
                '- Spot trends early and move fast\n' +
                '- Work with legal and brand on the line we do not cross\n\n' +
                '3+ years running a brand social account. New York or Pittsburgh. $110,000 – $140,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 4,
            location: 'New York, NY; Pittsburgh, PA',
            skills: [
                { name: 'TikTok', years: 3 },
                { name: 'Short-form video', years: null },
            ],
            compensation: yearly(110000, 140000, someEquity(), benefit('health')),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Senior Manager, Retail Marketing',
            company: 'warbyParker',
            description:
                'Warby Parker has 275+ stores. Lead local marketing that brings people through the ' +
                'door, from store openings to neighborhood events.\n\n' +
                '- Plan grand openings and local campaigns\n' +
                '- Manage a budget across direct mail, OOH and paid local\n' +
                '- Report on traffic and eye exam bookings\n\n' +
                '7+ years in retail or local marketing. New York, hybrid. $120,000 – $150,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'New York, NY',
            skills: [
                { name: 'Retail marketing', years: 7 },
                { name: 'OOH', years: null },
            ],
            compensation: yearly(
                120000,
                150000,
                someEquity(),
                benefit('health'),
                benefit('vision'),
            ),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Product Marketing Manager, AI',
            company: 'asana',
            description:
                'Tell the story of AI Studio, our AI workflow builder, to enterprise buyers.\n\n' +
                '- Own positioning, pricing and packaging input for AI features\n' +
                '- Build launch plans with product and sales\n' +
                '- Talk to customers every week\n\n' +
                '6+ years of B2B SaaS product marketing. San Francisco, hybrid. $163,000 – $240,000.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'San Francisco, CA',
            skills: [
                { name: 'B2B SaaS', years: 6 },
                { name: 'Pricing and packaging', years: null },
            ],
            compensation: yearly(163000, 240000, someEquity(), benefit('health')),
        },
        {
            track: 'offer',
            favorite: true,
            jobTitle: 'Senior Product Marketing Manager, Marketing Hub',
            company: 'hubspot',
            description:
                '## The role\n' +
                'Marketing Hub is the product that started HubSpot. We are looking for a senior ' +
                'product marketer to own messaging and launches for its AI features.\n\n' +
                '## In this role you will\n' +
                '- Lead go-to-market for two major launches a year, including INBOUND\n' +
                '- Build the narrative, demos and enablement for sales\n' +
                '- Partner with product on customer research\n\n' +
                '## We are looking for\n' +
                '- 6+ years of product marketing in B2B SaaS\n' +
                '- Experience marketing to marketers\n\n' +
                'Remote in the U.S. Base pay: $128,000 – $192,000, plus RSUs.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Remote, US',
            skills: [
                { name: 'Product marketing', years: 6 },
                { name: 'B2B SaaS', years: null },
                { name: 'Sales enablement', years: null },
            ],
            compensation: yearly(128000, 192000, someEquity(), benefit('health')),
            offer: yearly(
                162000,
                null,
                bonus(10),
                equity(80000),
                match(6),
                benefit('health'),
                pto(25),
            ),
            prosCons: [
                ['pro', 'Fully remote', 3],
                ['pro', 'Great Glassdoor reviews from the PMM team', 2],
            ],
        },
        {
            track: 'counter',
            favorite: true,
            jobTitle: 'Senior Product Marketing Lead, Shopify Payments',
            company: 'shopify',
            description:
                'Shopify Payments processes billions for merchants. Lead product marketing for it ' +
                'and for Shop Pay.\n\n' +
                '**What you will do**\n' +
                '- Own positioning against Stripe, Square and PayPal\n' +
                '- Run launches at Editions twice a year\n' +
                '- Grow adoption with lifecycle and partner teams\n\n' +
                '**What you bring**\n' +
                '- 7+ years in product marketing, fintech preferred\n\n' +
                'Remote, Americas. Compensation shared in the first conversation.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Remote, Americas',
            skills: [
                { name: 'Product marketing', years: 7 },
                { name: 'Fintech', years: null },
            ],
            estimate: yearly(150000, 190000),
            offer: yearly(168000, null, equity(120000, 3), benefit('health'), pto(20)),
            counter: yearly(182000, null, equity(150000, 3), signOn(15000)),
            prosCons: [
                ['pro', 'Payments is a growing product', 3],
                ['con', 'Stock is most of the upside', 2],
            ],
        },
    ],
    contacts: [
        {
            firstName: 'Hannah',
            lastName: 'Brooks',
            jobTitle: 'Senior Recruiter',
            company: 'hubspot',
            notes: 'Sent the offer letter. Benefits overview call is next week.',
            preferredContactMethod: 'email',
        },
        {
            firstName: 'Daniel',
            lastName: 'Kim',
            jobTitle: 'Director of Product Marketing',
            company: 'shopify',
            notes: 'Would be my manager. Former colleague of Sam from my last job.',
            preferredContactMethod: 'linkedin',
        },
    ],
}
