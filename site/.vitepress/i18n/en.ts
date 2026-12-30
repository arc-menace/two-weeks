// The site's English text: everything the theme shows or announces. The other catalogs beside it
// have its shape, so a key one of them lacks is a type error. docs/build.md, "Languages".
//
// - A sentence is whole. A value it holds is a function's argument, and plurals are the function's
//   to pick; both can go wherever the language wants them.
// - `<a>`, `<b>` and the like mark a link or bold text (RichText.ts). A translation keeps the tag's
//   name and moves it freely.
// - Invented sample data (names, dates, pay) is text too: write it as the reader's country does.

/** An amount already written in the page's language. */
type Figure = string

const en = {
    site: {
        /** The search result's and link preview's text, where a page has none of its own. */
        description:
            'A free, open source desktop app for your job search: track applications, build resumes and look up companies. No account, no subscription, and AI is optional.',
        /** The words in the link-preview image (assets/share-image/), which repeats the home page's headline. */
        shareImage:
            'Track applications, build resumes, hand in your two weeks. Free, open source job search app.',
        /** After a link to a page that exists only in English. Never shown on the English site. */
        inEnglish: '(in English)',
        /** The footer of every translated page. Never shown on the English site. */
        aiTranslated: 'This page was translated with AI and may contain errors.',
        /** What a screen reader calls a markdown table's scrolling box. */
        table: 'Table',
    },

    layout: {
        skipToContent: 'Skip to content',
        mainNav: 'Main',
        footerNav: 'Footer',
        /** The header's button: a short word, so it fits a phone's row. */
        download: 'Download',
        docs: 'Docs',
        /** In the header and footer: short, like `download`. */
        faq: 'FAQ',
        menu: 'Menu',
        language: 'Language',
        darkTheme: 'Switch to dark theme',
        lightTheme: 'Switch to light theme',
        privacy: 'Privacy',
        license: 'License',
        /** The footer's link to the support page: helping two weeks, not getting help. */
        support: 'Support two weeks',
    },

    notFound: {
        title: 'Page not found',
        body: 'There is nothing at this address. <a>Go to the home page</a>.',
    },

    search: {
        button: 'Search',
        /** The dialog's name and its empty field's text. */
        title: 'Search the docs',
        close: 'Close',
        /** What a screen reader calls the list of results. */
        results: 'Results',
        loading: 'Loading…',
        failed: 'The search couldn’t load. Check your connection, then reload the page.',
        none: ({ query }: { query: string }) => `Nothing found for “${query}”.`,
        /** Only read out, as the list changes. */
        found: ({ count }: { count: number }) => (count === 1 ? '1 result' : `${count} results`),
    },

    guide: {
        /** The sidebar's name and the phone menu's label. */
        docs: 'Docs',
        onThisPage: 'On this page',
        pages: 'Pages',
        previous: 'Previous',
        next: 'Next',
        groups: {
            start: 'Start here',
            walkthroughs: 'Walkthroughs',
            search: 'Your job search',
            work: 'Work history and resumes',
            app: 'The app',
            automate: 'Command line and agents',
        },
        /** Each page's short name in the sidebar and its line on the overview. */
        page: {
            index: {
                text: 'Overview',
                summary: 'Every page of the docs.',
            },
            'getting-started': {
                text: 'Getting started',
                summary: 'Setup, the tour, finding your way around, and where your data lives.',
            },
            'first-application': {
                text: 'Track your first application',
                summary:
                    'Save a job from its link, record that you applied and follow it to the end.',
            },
            'tailored-resume': {
                text: 'Send a tailored resume',
                summary:
                    'Fill in your journal, write a resume for one job, check it and export the PDF.',
            },
            'interview-to-offer': {
                text: 'From interview to offer',
                summary:
                    'Schedule interviews, follow up, record an offer and a counter, and decide.',
            },
            'work-search-log': {
                text: 'Keep a work search log',
                summary:
                    'Log your search week by week and save the report for an unemployment claim.',
            },
            home: {
                text: 'Home',
                summary:
                    'Start your day here: your goal, the week ahead, and what is waiting on you.',
            },
            applications: {
                text: 'Applications',
                summary: 'Add an application from a link, then find, sort and compare them.',
            },
            'spreadsheet-import': {
                text: 'Import a spreadsheet',
                summary: 'Bring in applications you tracked somewhere else.',
            },
            'application-details': {
                text: 'Application details',
                summary:
                    'The timeline, people, pros and cons, documents and questions on one application.',
            },
            companies: {
                text: 'Companies',
                summary:
                    'A page per company: its logo, the public facts the app looks up, contacts and research.',
            },
            journal: {
                text: 'Journal',
                summary:
                    'Your jobs, highlights, education, skills and references, and the AI interview.',
            },
            resumes: {
                text: 'Resumes',
                summary: 'Write resumes and cover letters, preview them and export a PDF.',
            },
            'resume-markdown': {
                text: 'Markdown and styles',
                summary: 'How a document is written, styled and reused as a template.',
            },
            'resume-styling': {
                text: 'Custom styles',
                summary:
                    'Advanced: edit the style file, write your own style, and what is possible.',
            },
            'resume-history': {
                text: 'Version history',
                summary: 'Earlier versions, restoring one, and the copy you sent.',
            },
            'resume-ai': {
                text: 'AI chat',
                summary: 'Ask AI to edit a document or answer an application question.',
            },
            ai: {
                text: 'AI setup',
                summary:
                    'The AI providers two weeks works with and what each feature sends. AI is optional.',
            },
            settings: {
                text: 'Settings',
                summary: 'Job searches, statuses, goals, ghosting, calendars and the rest.',
            },
            shortcuts: {
                text: 'Shortcuts and undo',
                summary: 'The default keys, changing them, and what undo covers.',
            },
            'command-line': {
                text: 'Command line',
                summary:
                    'The two-weeks command: add and update applications, export resumes and script your search from a terminal.',
            },
            mcp: {
                text: 'AI agents (MCP)',
                summary:
                    'Connect an AI agent such as Claude Code so it can read and update your job search.',
            },
        },
    },

    download: {
        /** The browser tab's title and the search result's text. */
        pageTitle: 'Download',
        pageDescription: 'Download two weeks for macOS, Windows or Linux.',
        title: 'Download two weeks',
        release: ({ version, date }: { version: string; date: string }) =>
            `Version ${version}, released ${date}`,
        megabytes: ({ size }: { size: number }) => `${size} MB`,
        /** `platform` is macOS, Windows or Linux. */
        forPlatform: ({ platform }: { platform: string }) => `Download for ${platform}`,
        /** `installer` is one of several for a platform: "Linux (.deb)". */
        installer: ({ installer }: { installer: string }) => `Download ${installer}`,
        next: 'Next',
        command: 'Install command',
        all: 'All platforms',
        releaseNotes: 'Release notes',
        allReleases: 'All releases on GitHub',
        /** `detail` is what it runs on; `nextStep` shows once its download starts. */
        installers: {
            mac: {
                detail: 'Apple silicon and Intel',
                nextStep: 'Open the downloaded .dmg and drag two weeks into Applications.',
            },
            windows: {
                detail: 'Windows 10 and later',
                /** The quoted words are Windows's own buttons. */
                nextStep:
                    'Run the installer. If Windows SmartScreen stops it, choose "More info", then "Run anyway".',
            },
            deb: {
                detail: 'Debian, Ubuntu and similar',
                nextStep: 'Install it from the folder you saved it to:',
            },
            rpm: {
                detail: 'Fedora, RHEL and similar',
                nextStep: 'Install it from the folder you saved it to:',
            },
        },
        /** What a phone gets instead of an installer: this page's link to send to a computer. */
        send: {
            body: ({ address }: { address: string }) =>
                `two weeks is a desktop app for macOS, Windows and Linux. Open <strong>${address}</strong> on your computer to download it, or send yourself the link.`,
            share: 'Share link',
            copy: 'Copy link',
            email: 'Email it to yourself',
            copied: 'Link copied.',
            /** The share sheet's title and the email's subject. */
            subject: 'Download two weeks',
            message: ({ url }: { url: string }) =>
                `Open this on your computer to download two weeks: ${url}`,
        },
    },

    lookup: {
        title: 'Walk in knowing the company',
        lead: 'Save a website to a company and two weeks checks public records for its size, headquarters, industry and social media accounts. As you go through the interview process, you can save notes and contact details as well.',
        field: "Try it with a real company's website",
        placeholder: 'company.com',
        submit: 'Look up',
        submitting: 'Looking…',
        notice: "Runs in your browser. What you type goes to Wikidata, Wikipedia, GLEIF, SEC EDGAR, Greenhouse and Cloudflare DNS, and the company's site is asked for its icon. <a>Privacy</a>",
        progress: ({ address }: { address: string }) => `Looking up ${address}…`,
        /** The app reads more than this page can, which is why the live result can hold less. */
        done: ({ found, total, host }: { found: number; total: number; host: string }) =>
            `${found} of ${total} sources had something on ${host}. The app also reads the company's own website, so it usually finds more.`,
        invalid: "That doesn't look like a website. Try something like company.com.",
        /** `platform` is a site like LinkedIn. */
        sharedPlatform: ({ platform }: { platform: string }) =>
            `That's a page on ${platform}, which many companies share. Try the company's own website.`,
        loadFailed: "The lookup couldn't load. Check your connection and try again.",
        /** The sources as they are asked, then how each one ended. */
        asked: {
            wikidata: 'Wikipedia and Wikidata',
            jobs: 'Job board',
            dns: 'Email and tools',
            sec: 'SEC filings',
            gleif: 'Legal registry',
        },
        outcomes: {
            pending: 'looking',
            found: 'found',
            none: 'nothing found',
            error: "couldn't reach it",
            skipped: 'not needed',
        },
        ai: {
            text: '<strong>Research with AI.</strong> A deeper look from the web. Every finding names its source, and you tick the ones to keep.',
            /** Invented findings. */
            funding: '<b>Funding:</b> Series C, $80M in 2024 · <u>source</u>',
            rating: '<b>Rating:</b> 4.1 from 212 reviews · <u>source</u>',
        },
        card: {
            exampleLabel: 'Example company profile',
            liveLabel: ({ host }: { host: string }) => `Company profile for ${host}`,
            live: 'Live result',
            empty: "No public records turned up for this address. In the app, the company's own website is read too, which usually finds more.",
            /** The app's labels, by the English ones its code knows them by. */
            facts: {
                'Legal name': 'Legal name',
                Industry: 'Industry',
                Founded: 'Founded',
                Headquarters: 'Headquarters',
                Employees: 'Employees',
                Public: 'Public',
                Parent: 'Parent',
                CEO: 'CEO',
                Incorporated: 'Incorporated',
                Email: 'Email',
                Tools: 'Tools',
            },
            /** `asOf` is a year or a date like 2024-09. */
            employees: ({ count, asOf }: { count: Figure; asOf: string | null }) =>
                asOf ? `${count} (${asOf})` : count,
            /** Where a fact came from, in small print after it. */
            sources: {
                site: 'Company site',
                jobs: 'Job board',
                dns: 'Domain records',
                wikidata: 'Wikidata',
                sec: 'SEC filings',
                gleif: 'Legal registry',
            },
            /** `board` is a site like Greenhouse; `remote` is null or 0 when no role is. */
            openRoles: ({
                count,
                remote,
                board,
            }: {
                count: number
                remote: number | null
                board: string
            }) =>
                `<strong>${count} open ${count === 1 ? 'role' : 'roles'}</strong>${remote ? ` (${remote} remote)` : ''} on ${board}`,
            hiresThrough: ({ board }: { board: string }) => `Hires through ${board}`,
            teams: 'Teams',
            where: 'Where',
            newTab: '(opens in a new tab)',
        },
        /** The invented company shown until a visitor looks up their own. */
        sample: {
            tagline: 'Get paid, pay your team and close the books, in one place.',
            about: 'Kitepay started in a Portland bike shop that wanted to pay its mechanics the same day. Today it moves money for 40,000 small businesses across the US.',
            legalName: 'Kitepay, Inc.',
            founded: '2017',
            employees: '350',
            address: 'Portland, OR',
            teams: {
                engineering: 'Engineering',
                sales: 'Sales',
                operations: 'Operations',
                risk: 'Risk',
                design: 'Design',
            },
            locations: {
                remote: 'Remote, US',
                portland: 'Portland, OR',
                newYork: 'New York, NY',
            },
        },
    },

    home: {
        hero: {
            /** One phrase to a line; the longest has to fit a phone's width. */
            title: {
                track: 'Track applications,',
                build: 'build resumes,',
                handIn: 'hand in your <mark>two weeks</mark>.',
            },
            lead: 'two weeks is a free, open source desktop app for macOS, Windows and Linux that keeps your whole job search in one place: every application, company, interview and resume.',
            download: 'Download',
            noAccount: 'No account',
            noSubscription: 'No subscription',
            privacy: 'Privacy focused',
        },

        /** The app's "AI features" setting, and the switch on this page that mirrors it. */
        aiSwitch: {
            name: 'AI features',
            on: 'On',
            off: 'Off',
        },
        /** On the boxes that show what a feature gains with AI on. */
        withAi: 'With AI',
        ai: {
            title: "Use AI, or don't.",
            on: 'With AI on, two weeks runs an AI command-line tool installed on your computer (Claude Code, Codex, GitHub Copilot or Antigravity) on your own account and plan, or a model on your own computer through Ollama. We never see what you send, and there is no AI plan to buy from us.',
            off: 'two weeks is a complete job search app with AI turned off. No AI buttons appear anywhere, and there is nothing extra to set up or pay for.',
            features: {
                tailor: {
                    name: 'Tailor Resume',
                    body: "Edits your resume to fit a job listing, using what's in your journal. You accept or reject each change.",
                },
                interview: {
                    name: 'Interview me',
                    body: 'Answer a few questions about a past job and it drafts the journal entries for you to save.',
                },
                research: {
                    name: 'Research with AI',
                    body: 'A deeper look at a company from the web, with a source for every fact.',
                },
                read: {
                    name: 'Read with AI',
                    body: 'Reads a job listing again when its page did not fill in cleanly.',
                },
                spreadsheet: {
                    name: 'Spreadsheet help',
                    body: 'Matches the columns of a spreadsheet you import, and tidies its rows.',
                },
            },
        },

        applications: {
            title: 'Every application, from saved to signed',
            lead: 'Record each step of the interview process and filter by status to find what is next.',
            also: 'Not every company sends a rejection, so two weeks can automatically mark jobs as ghosted after a certain amount of inactivity.',
        },

        listing: {
            title: 'Paste a link, skip the typing',
            lead: "two weeks reads the listing for its title, company, pay, location and job type, and keeps the description with the application, so it's still there after the posting comes down.",
            paste: 'In the app, paste a link to a job listing',
            read: 'Read',
            exampleLabel: 'Example listing, read into the app',
            add: 'Add an application',
            /** The app's own labels, with an invented listing. */
            url: 'jobs.example.com/st-brigid-medical/registered-nurse-icu',
            fields: {
                title: { label: 'Job title', value: 'Registered Nurse, ICU' },
                company: { label: 'Company', value: 'St. Brigid Medical Center' },
                pay: { label: 'Pay', value: '$44–$56/hr' },
                benefits: {
                    label: 'Benefits',
                    value: 'Health insurance · Tuition help · Sign-on bonus',
                },
                location: { label: 'Location', value: 'Portland, OR' },
                workplace: { label: 'Workplace', value: 'Onsite' },
                employment: { label: 'Employment', value: 'Full-time' },
                posted: { label: 'Date posted', value: 'Nov 10, 2026' },
            },
            descriptionLabel: 'Description, saved as Markdown',
            description: `**About the role**
St. Brigid Medical Center is hiring an RN for its 24-bed adult intensive care unit, working three 12-hour night shifts a week.

**What you'll do**
- Care for two critically ill patients a shift
- Work with physicians, respiratory therapists and families on each care plan`,
            /** Announced to a screen reader. */
            filled: ({ count }: { count: number }) =>
                `Filled in ${count} fields and the description.`,
            ai: {
                text: "<strong>Read with AI.</strong> When a listing's page doesn't fill in cleanly, AI reads it again and fills in what was missed.",
                button: 'Read with AI',
                result: 'Pay, location and job type filled in',
            },
        },

        resumes: {
            title: 'Resumes and cover letters, made in the app',
            lead: 'Write in Markdown and watch the PDF update as you type. Start from a template, keep a copy for each application and mark the version you sent.',
            style: 'Your words stay apart from the look, so you can restyle a resume without retyping it, or copy the style of another. Each one is a plain file on your computer that any text editor opens.',
            checks: 'Every document runs validation to check things like page count as well as whether a resume parser can read it.',
            ai: "<strong>Tailor Resume.</strong> AI rewrites your resume for the job, working from the listing and your journal. It flags claims your journal doesn't back up, and you accept or reject each change.",
        },

        journal: {
            title: 'Remember what you actually did',
            lead: 'The journal holds your past jobs in more detail than a resume has room for: projects, results, numbers and kind words. It is the raw material for every resume you write.',
            ai: '<strong>Interview me.</strong> AI asks about a past job, one question at a time, and drafts the entries from your answers. You review them, then save.',
        },

        offers: {
            title: 'Track offers and weigh your options',
            lead: 'Have two weeks auto-generate pro and con lists based on criteria you define, to help you decide between options.',
        },

        extras: {
            title: 'Also in the app',
            items: {
                spreadsheet: {
                    title: 'Spreadsheet import',
                    body: 'Already tracking in a spreadsheet? Import it, links and all.',
                    /** Follows the body while the AI switch is on. */
                    ai: 'With AI on, it can match the columns for you.',
                },
                contacts: {
                    title: 'Contacts',
                    body: 'Recruiters, interviewers and references, each tied to their company and application.',
                },
                report: {
                    title: 'Work search report',
                    body: 'Claiming unemployment? Save a PDF of your job search activity, week by week, ready to hand in.',
                },
                goals: {
                    title: 'Goals and activity',
                    body: 'Set a goal, watch your activity and see what is coming up.',
                },
            },
        },
    },

    /** The pieces of the app drawn on the home page. Labels are the app's own words; the people,
     *  companies, dates and amounts are invented. A `label` names the piece for a screen reader. */
    pieces: {
        application: {
            label: 'Example application',
            statuses: {
                saved: 'Saved',
                applied: 'Applied',
                phoneScreen: 'Phone screen',
                interview: 'Interview',
                offer: 'Offer',
                ghosted: 'Ghosted',
            },
            marketing: {
                title: 'Marketing Manager',
                company: 'Tidewell Health',
                pay: '$92K–$105K/yr',
                pros: '3 pros · 1 con · <b>Score +7</b>',
                dates: {
                    saved: 'Oct 28',
                    applied: 'Oct 30',
                    phoneScreen: 'Nov 6',
                    interview: 'Nov 17',
                },
            },
            primaryTeacher: {
                title: '5th Grade Teacher',
                company: 'Maple Grove Elementary',
                pay: '$54K–$61K/yr',
                dates: { saved: 'Sep 29', applied: 'Oct 1', interview: 'Oct 20', offer: 'Nov 3' },
            },
            englishTeacher: {
                title: 'High School English Teacher',
                company: 'Ridgeview High School',
                pay: '$58K–$66K/yr',
                dates: {
                    saved: 'Oct 12',
                    applied: 'Oct 14',
                    phoneScreen: 'Nov 4',
                    interview: 'Nov 19',
                },
            },
            scienceTeacher: {
                title: 'Middle School Science Teacher',
                company: 'Cedar Hollow Middle School',
                dates: { saved: 'Sep 15', applied: 'Sep 17', ghosted: 'Oct 8' },
            },
        },

        upcoming: {
            label: 'Example upcoming events',
            heading: 'Upcoming',
            interview: {
                month: 'NOV',
                day: '17',
                what: 'Interview',
                where: 'Marketing Manager · Tidewell Health',
                when: 'Tue, 2:00 PM',
            },
            phoneScreen: {
                month: 'NOV',
                day: '19',
                what: 'Phone screen',
                where: 'Brand Lead · Larchmere Labs',
                when: 'Thu, 10:30 AM',
            },
            deadline: {
                month: 'NOV',
                day: '20',
                what: 'Offer deadline',
                where: 'Content Director · Kitepay',
                when: 'Fri, 5:00 PM',
            },
        },

        goal: {
            label: 'Example daily goal',
            progress: ({ done, goal }: { done: number; goal: number }) => `${done} of ${goal}`,
            heading: "Today's goal",
            toGo: ({ count }: { count: number }) => `${count} to go`,
            sent: ({ count, days }: { count: number; days: number }) =>
                `${count} applications in the last ${days} days`,
        },

        interview: {
            label: 'Example AI interview',
            heading: 'Interview: Volunteer Coordinator',
            question: 'What changed after you took over volunteer sign-ups?',
            answer: 'Weekend volunteers went up 62% in six months. I moved sign-ups online and texted a reminder the day before each shift.',
            secondQuestion: 'How many volunteers do you have now?',
            secondAnswer: 'About 1,400 active.',
            /** Names the first journal entry below. */
            drafted: 'Drafted for your journal: “Rebuilt the volunteer sign-up”',
        },

        journal: {
            label: 'Example journal entry',
            job: 'Volunteer Coordinator',
            employer: 'Riverbend Food Bank · 2021 – Present',
            entries: {
                signUp: {
                    kind: 'Project',
                    title: 'Rebuilt the volunteer sign-up',
                    dates: 'Mar – Sep 2024',
                    metrics: {
                        weekend: { figure: '62%', label: 'more weekend volunteers' },
                        active: { figure: '1,400', label: 'active volunteers' },
                    },
                    body: 'Moved sign-ups online and texted a reminder the day before each shift.',
                    tags: { first: 'Volunteers', second: 'Scheduling' },
                },
                thanks: {
                    kind: 'Shoutout',
                    title: 'Thanked at the annual meeting',
                    dates: 'Jun 2024',
                    body: '“Our Saturday distributions never run short-handed now.” — Executive Director',
                    tags: { first: 'Leadership' },
                },
                gala: {
                    kind: 'Accomplishment',
                    title: 'Helped raise $120K at the spring gala',
                    dates: '2023 – 2024',
                    body: 'Recruited and trained 80 event volunteers and ran the check-in desk.',
                    tags: { first: 'Events', second: 'Fundraising' },
                },
            },
        },

        resume: {
            label: 'Example resume',
            name: 'Alex Morgan',
            contact: 'Denver, CO · alex@example.com',
            experience: 'Experience',
            coordinator: {
                title: 'Marketing Coordinator',
                company: 'Kestrel Labs',
                dates: '2022 – Present',
                newsletter: 'Rebuilt the weekly newsletter: open rate up from 21% to 34%',
                campaigns: 'Ran 12 campaigns for 3 product launches',
            },
            assistant: {
                title: 'Marketing Assistant',
                company: 'Larchmere Labs',
                dates: '2019 – 2022',
                calendar: 'Managed a 40-event yearly calendar',
                following: 'Grew social following by 60%',
            },
            education: 'Education',
            degree: { title: 'B.A. Communications', dates: '2019' },
            /** The page count under the finished resume. */
            pages: '1 page',
        },

        offer: {
            label: 'Example offer comparison',
            heading: 'Pay over time',
            base: 'Base',
            yearly: 'Yearly',
            columns: {
                listed: {
                    name: 'Listed',
                    note: 'Listing',
                    base: '$92K–$105K',
                    yearly: '~$96K–$110K',
                },
                offer: { name: 'Offer', note: 'Nov 6', base: '$98K', yearly: '~$104K' },
                counter: { name: 'Your counter', note: 'Nov 10', base: '$108K', yearly: '~$115K' },
                revised: {
                    name: 'Revised offer',
                    note: 'Nov 13',
                    base: '$105K',
                    yearly: '~$113K',
                },
            },
            reasons: 'Pros and cons <b>Score +7</b>',
            /** Three pros, then a con. */
            team: '<b>+4</b> Team I met was great',
            hybrid: '<b>+3</b> Hybrid, two days in office',
            pay: '<b>+2</b> Pay is above my target',
            commute: '<b>−2</b> 30 minute commute',
        },
    },
}

export type Catalog = typeof en
export default en
