import { benefit, bonus, equity, hourly, match, pto, signOn, someEquity, yearly } from '../pay'
import type { SeedSearch } from '../types'

export const softwareDeveloper: SeedSearch = {
    name: 'Software Developer',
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
            track: 'saved',
            jobTitle: 'Senior Software Engineer, Next.js',
            seniority: 'senior',
            company: 'vercel',
            description:
                '## About the role\n' +
                'Join the team that maintains Next.js and the build pipeline behind it. You will work ' +
                'in the open with the community, ship features used by millions of developers, and ' +
                'help shape where the framework goes next.\n\n' +
                '## What you will do\n' +
                '- Design and ship framework features end to end, from RFC to release\n' +
                '- Improve build and dev-server performance in the Rust and TypeScript toolchain\n' +
                '- Triage issues and review community pull requests\n\n' +
                '## About you\n' +
                '- 5+ years building production web applications\n' +
                '- Deep knowledge of React, bundlers, and how the browser loads a page\n' +
                '- Comfortable writing for a public audience\n\n' +
                'The base salary range for this role is **$196,000 – $294,000**, plus equity.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'United States',
            skills: [
                { name: 'TypeScript', years: 5 },
                { name: 'React', years: 5 },
                { name: 'Rust', years: null },
                { name: 'Webpack', years: null },
            ],
            compensation: yearly(196000, 294000, someEquity(), benefit('health')),
        },
        {
            track: 'saved',
            jobTitle: 'Software Engineer, Observability Pipelines',
            company: 'datadog',
            description: null,
            estimate: yearly(170000, 230000),
        },
        {
            track: 'applied',
            upcoming: true,
            jobTitle: 'Systems Engineer, Workers Platform',
            company: 'cloudflare',
            description:
                'Cloudflare Workers runs customer code in more than 300 cities. The Workers Platform ' +
                'team builds the runtime, the deployment path, and the observability that make that ' +
                'possible.\n\n' +
                '**Responsibilities**\n' +
                '- Build and operate the control plane that deploys Workers across the network\n' +
                '- Improve cold-start latency and isolate density in workerd\n' +
                '- Participate in an on-call rotation for the platform\n\n' +
                '**Requirements**\n' +
                '- Strong experience with TypeScript or Rust, and with distributed systems\n' +
                '- Experience with V8, WebAssembly or container runtimes is a plus\n\n' +
                'Hybrid: 3 days a week in our Austin office. Compensation: $164,000 – $225,000 base, ' +
                'equity, and benefits.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Austin, TX',
            skills: [
                { name: 'TypeScript', years: 4 },
                { name: 'Rust', years: null },
                { name: 'Distributed systems', years: 3 },
            ],
            compensation: yearly(
                164000,
                225000,
                someEquity(),
                benefit('health'),
                benefit('dental'),
            ),
        },
        {
            track: 'applied',
            jobTitle: 'Senior Software Engineer, Frontend (Rentals)',
            company: 'zillow',
            description:
                'Help renters find their next home. The Rentals Experience team owns search, listing ' +
                'details and the application flow on web and mobile web.\n\n' +
                '### You will\n' +
                '- Lead frontend architecture for the renter application flow\n' +
                '- Partner with design and product on experiments that move conversion\n' +
                '- Mentor engineers and raise the bar on accessibility and performance\n\n' +
                '### You have\n' +
                '- 5+ years of frontend experience with React and TypeScript\n' +
                '- Experience with GraphQL and server-side rendering\n\n' +
                'This role is remote within the U.S. The base pay range is $157,600 – $251,800.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Remote, US',
            skills: [
                { name: 'React', years: 5 },
                { name: 'TypeScript', years: null },
                { name: 'GraphQL', years: null },
            ],
            compensation: yearly(157600, 251800, someEquity(), match(6), benefit('health')),
        },
        {
            track: 'rejected',
            jobTitle: 'Senior Software Engineer, Payments',
            seniority: 'senior',
            travelPercent: 10,
            company: 'airbnb',
            description:
                'Airbnb Payments moves billions of dollars a year between guests and hosts in 190+ ' +
                'countries. We are looking for an engineer to build the ledger and payout services ' +
                'behind that.\n\n' +
                '**A typical day**\n' +
                '- Design reliable, idempotent services in Java and Kotlin\n' +
                '- Work with finance and compliance on new payout methods\n' +
                '- Review designs and code across the payments org\n\n' +
                '**Your expertise**\n' +
                '- 6+ years of backend experience, ideally in payments or fintech\n' +
                '- Experience with distributed transactions and data consistency\n\n' +
                'Pay range: $191,000 – $223,000, plus bonus, equity and benefits.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'United States',
            skills: [
                { name: 'Java', years: 6 },
                { name: 'Kotlin', years: null },
                { name: 'Payments', years: null },
            ],
            compensation: yearly(191000, 223000, bonus(10), someEquity(), benefit('health')),
        },
        {
            track: 'rejected',
            jobTitle: 'Software Engineer, Editor',
            company: 'figma',
            description:
                'The Editor team builds the canvas: rendering, multiplayer, and the tools designers ' +
                'use every minute of the day. Much of this is C++ compiled to WebAssembly, with a ' +
                'TypeScript UI on top.\n\n' +
                '- Work on performance-critical code in C++ and TypeScript\n' +
                '- Ship features that touch every Figma user\n' +
                '- Collaborate closely with design and research\n\n' +
                'We are looking for 4+ years of experience and a strong grasp of graphics or ' +
                'performance work. Base salary: $168,000 – $350,000 depending on level. Hybrid in ' +
                'San Francisco or New York.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'San Francisco, CA; New York, NY',
            skills: [
                { name: 'C++', years: 4 },
                { name: 'TypeScript', years: null },
                { name: 'WebAssembly', years: null },
            ],
            compensation: yearly(168000, 350000, someEquity(), benefit('health')),
        },
        {
            track: 'ghosted',
            jobTitle: 'Senior Software Engineer, Full Stack',
            company: 'capitalOne',
            description:
                'Capital One is building modern, cloud-native systems for the Card business. As a ' +
                'Senior Software Engineer you will build customer-facing features and the APIs ' +
                'behind them.\n\n' +
                '**Basic qualifications**\n' +
                "- Bachelor's degree\n" +
                '- At least 4 years of professional software engineering experience\n\n' +
                '**Preferred qualifications**\n' +
                '- 3+ years with AWS\n' +
                '- Experience with Java, Node.js, React or Angular\n\n' +
                'McLean, VA: $172,500 – $196,800. Hybrid, 3 days a week in office.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'McLean, VA; Richmond, VA',
            skills: [
                { name: 'AWS', years: 3 },
                { name: 'Java', years: null },
                { name: 'React', years: null },
            ],
            compensation: yearly(172500, 196800, bonus(10), match(6), benefit('health')),
        },
        {
            track: 'ghosted',
            jobTitle: 'Software Developer',
            travelPercent: 0,
            company: 'epic',
            description:
                'Software developers at Epic write the code behind the health records of more than ' +
                '300 million patients. You will own features from design through release and ' +
                'support them in the field.\n\n' +
                '- Work on our Hyperspace and web applications\n' +
                '- Learn our M (MUMPS)-based database and TypeScript front ends\n' +
                '- Relocation to Madison, WI provided; this role is onsite\n\n' +
                'Requirements: a degree in computer science or a related field and strong ' +
                'problem-solving skills. Salary is not listed; benefits include a sabbatical after ' +
                'five years.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 5,
            location: 'Verona, WI',
            skills: [
                { name: 'TypeScript', years: null },
                { name: 'SQL', years: null },
            ],
            estimate: yearly(110000, 140000),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Backend Engineer, Ads Platform',
            company: 'spotify',
            description:
                'The Ads Platform team builds the systems that serve ads across music and podcasts ' +
                'to hundreds of millions of listeners.\n\n' +
                '**What you will do**\n' +
                '- Build high-throughput services in Java and Scala on Google Cloud\n' +
                '- Own data pipelines that feed ad delivery and measurement\n' +
                '- Work in an autonomous squad with product and data science\n\n' +
                '**Who you are**\n' +
                '- 4+ years of backend experience at scale\n' +
                '- Experience with Kafka, Bigtable or similar\n\n' +
                'New York, hybrid. Salary range $147,207 – $210,296 plus equity.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'New York, NY',
            skills: [
                { name: 'Java', years: 4 },
                { name: 'Scala', years: null },
                { name: 'GCP', years: null },
                { name: 'Kafka', years: null },
            ],
            compensation: yearly(147207, 210296, someEquity(), benefit('health')),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Software Engineer (Contract to Hire)',
            company: null,
            hirer: 'teksystems',
            description:
                'TEKsystems is hiring a Software Engineer for a Fortune 500 retail client. Six-month ' +
                'contract with intent to convert.\n\n' +
                '**Top skills**\n' +
                '- Node.js and TypeScript\n' +
                '- AWS Lambda and DynamoDB\n' +
                '- Experience integrating with order management systems\n\n' +
                'Pay: $68 – $78/hr on W2. Hybrid, 2 days a week onsite in Minneapolis.',
            employmentType: 'fullTime',
            engagementType: 'contractToHire',
            contractLengthMonths: 6,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Minneapolis, MN',
            skills: [
                { name: 'Node.js', years: 4 },
                { name: 'AWS Lambda', years: null },
                { name: 'DynamoDB', years: null },
            ],
            compensation: hourly(68, 78, 40),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Senior Developer, Checkout',
            company: 'shopify',
            description:
                'Checkout is where millions of merchants get paid. We are looking for a senior ' +
                'developer to help rebuild it on Checkout Extensibility.\n\n' +
                '- Ship Ruby on Rails and React code to one of the busiest pages on the internet\n' +
                '- Own reliability for flash-sale traffic\n' +
                '- Pair with partners building on our extension APIs\n\n' +
                'Shopify is remote-first. Compensation is not posted; we share ranges in the first call.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Remote, Americas',
            skills: [
                { name: 'Ruby on Rails', years: 5 },
                { name: 'React', years: null },
                { name: 'GraphQL', years: null },
            ],
            estimate: yearly(165000, 210000, someEquity()),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Software Engineer, Learning',
            company: 'duolingo',
            description:
                'Our mission is to develop the best education in the world and make it universally available. The Learning team builds the systems that decide what each learner sees next.\n\n' +
                '**You will**\n' +
                '- Build backend services in Python and Kotlin\n' +
                '- Run A/B tests and ship the winners\n' +
                '- Work closely with learning scientists\n\n' +
                '**You have**\n' +
                '- 3+ years of software engineering experience\n' +
                '- Strong CS fundamentals\n\n' +
                'Pittsburgh, PA, onsite 4 days a week. $150,000 – $200,000 base plus equity.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 4,
            location: 'Pittsburgh, PA',
            skills: [
                { name: 'Python', years: 3 },
                { name: 'Kotlin', years: null },
                { name: 'A/B testing', years: null },
            ],
            compensation: yearly(150000, 200000, someEquity(), benefit('health')),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Senior Backend Engineer, Verify',
            company: 'gitlab',
            description:
                'The Verify stage owns GitLab CI: pipelines, runners and the job scheduler that ' +
                'runs millions of jobs a day.\n\n' +
                '### Responsibilities\n' +
                '- Build features in Ruby on Rails and Go\n' +
                '- Improve pipeline performance on GitLab.com\n' +
                '- Work asynchronously across time zones, all remote\n\n' +
                '### Requirements\n' +
                '- Professional experience with Ruby on Rails\n' +
                '- Experience with PostgreSQL at scale\n\n' +
                'The US base salary range is $116,000 – $249,000, set by location.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Remote, global',
            skills: [
                { name: 'Ruby on Rails', years: 4 },
                { name: 'Go', years: null },
                { name: 'PostgreSQL', years: null },
                { name: 'CI/CD', years: null },
            ],
            compensation: yearly(116000, 249000, someEquity(), pto(25)),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Software Engineer II, Azure Developer Experience',
            company: 'microsoft',
            description:
                'Azure Developer Experience builds the CLIs, SDKs and VS Code tooling that ' +
                'developers use to ship to Azure.\n\n' +
                '**Responsibilities**\n' +
                '- Build and maintain the Azure Developer CLI in Go and TypeScript\n' +
                '- Partner with service teams to onboard new resources\n' +
                '- Engage with customers on GitHub\n\n' +
                '**Qualifications**\n' +
                "- Bachelor's degree in CS and 2+ years of experience coding in C#, Go, Java or TypeScript\n\n" +
                'Software Engineering IC3: the typical base pay range is $100,600 – $199,000. Redmond, ' +
                'hybrid, up to 50% work from home.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Redmond, WA',
            skills: [
                { name: 'Go', years: 2 },
                { name: 'TypeScript', years: null },
                { name: 'Azure', years: null },
            ],
            compensation: yearly(100600, 199000, bonus(10), someEquity(), match(3)),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Senior Software Engineer, Jira Platform',
            company: 'atlassian',
            description:
                'Jira Platform owns the services every Jira product is built on: issues, ' +
                'permissions, and workflow. We are moving them to a multi-region architecture.\n\n' +
                '- Design and build services in Java and Kotlin on AWS\n' +
                '- Lead technical projects across several teams\n' +
                '- Raise the bar on reliability and observability\n\n' +
                'Atlassian is distributed-first; you can work from home anywhere in the U.S. Base ' +
                'pay: $157,500 – $253,000, plus bonus and equity.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'United States',
            skills: [
                { name: 'Java', years: 5 },
                { name: 'Kotlin', years: null },
                { name: 'AWS', years: null },
            ],
            compensation: yearly(157500, 253000, bonus(10), someEquity(), benefit('health')),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Software Engineer, Backend',
            company: 'ramp',
            description:
                'Ramp builds finance software that saves companies time and money. Backend ' +
                'engineers own product areas end to end: cards, bill pay, accounting integrations.\n\n' +
                '**What you will do**\n' +
                '- Build product in Python, Flask and PostgreSQL\n' +
                '- Move fast with a small team and a lot of ownership\n\n' +
                '**What you need**\n' +
                '- 3+ years building production backend systems\n\n' +
                'New York, in office 3 days a week. Salary $180,000 – $260,000 plus equity.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'New York, NY',
            skills: [
                { name: 'Python', years: 3 },
                { name: 'PostgreSQL', years: null },
            ],
            compensation: yearly(180000, 260000, someEquity(), benefit('health')),
        },
        {
            track: 'offer',
            favorite: true,
            jobTitle: 'Senior Software Engineer, Developer Platform',
            company: 'datadog',
            description:
                'Developer Platform builds the paved road that 2,000+ engineers at Datadog use to ' +
                'build, test and deploy: CI, the build system, and our internal Kubernetes platform.\n\n' +
                '## What you will do\n' +
                '- Own large parts of the CI and deploy pipeline\n' +
                '- Make builds faster and more reliable for every team\n' +
                '- Lead design reviews and mentor engineers on the team\n\n' +
                '## Who you are\n' +
                '- 5+ years of backend or infrastructure experience\n' +
                '- Strong in Go or Python; experience with Kubernetes and Bazel is a plus\n\n' +
                'New York, hybrid. Base salary: $187,000 – $280,000, plus equity and benefits.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'New York, NY',
            skills: [
                { name: 'Go', years: 5 },
                { name: 'Kubernetes', years: 3 },
                { name: 'CI/CD', years: null },
                { name: 'Bazel', years: null },
            ],
            compensation: yearly(187000, 280000, someEquity(), benefit('health')),
            offer: yearly(
                212000,
                null,
                equity(280000),
                signOn(20000),
                match(4),
                benefit('health'),
                pto(20),
            ),
            prosCons: [
                ['pro', 'Team builds exactly what I did at Kestrel', 4],
                ['con', 'Commute into Manhattan 3 days a week', 2],
            ],
        },
        {
            track: 'counter',
            favorite: true,
            jobTitle: 'Software Engineer, Developer Platform',
            company: 'stripe',
            description:
                'Developer Platform builds the tools other Stripe engineers rely on: our monorepo ' +
                'tooling, CI, and the TypeScript and Ruby developer environments.\n\n' +
                '**Responsibilities**\n' +
                '- Build and run systems that thousands of engineers depend on every day\n' +
                '- Cut build and test times across a very large codebase\n' +
                '- Work with product teams to understand their pain points\n\n' +
                '**Minimum requirements**\n' +
                '- 6+ years of software engineering experience\n' +
                '- Experience with build systems, CI or developer tooling\n\n' +
                'Seattle or remote in the U.S. Annual salary range: $212,000 – $318,000, plus equity ' +
                'and benefits.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Seattle, WA; Remote, US',
            skills: [
                { name: 'TypeScript', years: 6 },
                { name: 'Ruby', years: null },
                { name: 'Build systems', years: null },
            ],
            compensation: yearly(212000, 318000, someEquity(), benefit('health')),
            offer: yearly(218000, null, equity(320000), match(4), benefit('health'), pto(20)),
            counter: yearly(240000, null, equity(360000), signOn(30000)),
            final: yearly(
                230000,
                null,
                equity(340000),
                signOn(20000),
                match(4),
                benefit('health'),
                pto(20),
            ),
            prosCons: [
                ['pro', 'Fully remote', 3],
                ['pro', 'Strong engineering culture', 3],
                ['con', 'Interview loop said on-call is heavy', 2],
            ],
        },
    ],
    contacts: [
        {
            firstName: 'Maya',
            lastName: 'Chen',
            jobTitle: 'Technical Recruiter',
            company: 'datadog',
            notes: 'Ran the whole loop. Wants an answer by end of next week.',
            preferredContactMethod: 'email',
        },
        {
            firstName: 'Jordan',
            lastName: 'Ellis',
            jobTitle: 'Engineering Manager, Developer Platform',
            company: 'stripe',
            notes: 'Hiring manager. Met at the Seattle TypeScript meetup in the spring.',
            preferredContactMethod: 'linkedin',
        },
    ],
}
