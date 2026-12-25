import { CreateCertification } from '../../main/handlers/certificationHandler'
import { CreateCompany } from '../../main/handlers/companyHandler'
import { CreateContact } from '../../main/handlers/contactHandler'
import { CreateEducation } from '../../main/handlers/educationHandler'
import { CreateJournalEntry } from '../../main/handlers/journalEntryHandler'
import { CreateSkill } from '../../main/handlers/skillHandler'
import { UpdateUser } from '../../main/handlers/userHandler'
import { CreateWorkExperience } from '../../main/handlers/workExperienceHandler'
import { CreateWorkExperienceReference } from '../../main/handlers/workExperienceReferenceHandler'
import type { NewJournalEntry } from '../../models'

/**
 * The journal: three past jobs, one current and two consecutive at the same
 * company (a promotion, so the page has something to group), entries of every
 * preset type plus a free-typed one, and references — one of them shared by
 * both roles at the same company. Fictional, unlike the searches' employers.
 */
export async function seedJournal() {
    const kestrel = await CreateCompany({
        name: 'Kestrel Labs',
        url: 'https://kestrellabs.example',
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
    })
    const brightwater = await CreateCompany({
        name: 'Brightwater Analytics',
        url: 'https://brightwater.example',
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
    })

    const current = await CreateWorkExperience({
        companyId: kestrel,
        title: 'Staff Software Engineer',
        description:
            'Tech lead for the **developer platform** team (6 engineers). Own the build, test ' +
            'and deploy path for ~40 services.\n\n- Set the team roadmap with the EM\n' +
            '- Run the weekly architecture review',
        startMonth: '2023-06',
        endMonth: null,
        tags: ['TypeScript', 'Kubernetes', 'Technical leadership'],
    })
    const senior = await CreateWorkExperience({
        companyId: brightwater,
        title: 'Senior Software Engineer',
        description: 'Backend for the reporting product: ingestion, the query layer, and billing.',
        startMonth: '2021-04',
        endMonth: '2023-05',
        tags: ['Go', 'PostgreSQL', 'Mentoring'],
    })
    const engineer = await CreateWorkExperience({
        companyId: brightwater,
        title: 'Software Engineer',
        description: null,
        startMonth: '2019-01',
        endMonth: '2021-03',
        tags: ['Python', 'PostgreSQL'],
    })

    const entries: NewJournalEntry[] = [
        {
            workExperienceId: current,
            type: 'project',
            title: 'Moved CI from Jenkins to GitHub Actions',
            description:
                'Planned and ran the migration across 40 repos with no freeze. Wrote the shared ' +
                'workflow library every service now uses.',
            startMonth: '2023-09',
            endMonth: '2024-02',
            keyMetrics: [
                { value: '40%', label: 'faster CI builds' },
                { value: '40', label: 'repos migrated' },
            ],
            tags: ['CI/CD', 'GitHub Actions'],
        },
        {
            workExperienceId: current,
            type: 'shoutout',
            title: 'Called out in the all-hands for the incident write-up',
            description: '> Best postmortem I have read here. — VP Engineering',
            startMonth: '2024-05',
            endMonth: null,
            keyMetrics: [],
            tags: ['Incident response', 'Writing'],
        },
        {
            workExperienceId: senior,
            type: 'accomplishment',
            title: 'Cut the monthly cloud bill',
            description: 'Found and removed idle read replicas and right-sized the worker pool.',
            startMonth: '2022-08',
            endMonth: null,
            keyMetrics: [{ value: '$18k', label: 'saved per month' }],
            tags: ['AWS', 'Cost optimization'],
        },
        {
            workExperienceId: senior,
            type: 'project',
            title: 'Usage-based billing',
            description: null,
            startMonth: '2021-10',
            endMonth: '2022-04',
            keyMetrics: [{ value: '3', label: 'pricing tiers launched' }],
            tags: ['Go', 'Stripe'],
        },
        {
            workExperienceId: engineer,
            type: 'mentoring',
            title: 'Onboarding buddy for four new hires',
            description: null,
            startMonth: null,
            endMonth: null,
            keyMetrics: [],
            tags: ['Mentoring'],
        },
        // Belongs to no job, so the "Outside work" section has something to show.
        {
            workExperienceId: null,
            type: 'project',
            title: 'Maintainer of an open-source feed reader',
            description: 'Reviews pull requests and cuts the monthly release.',
            startMonth: '2020-03',
            endMonth: null,
            keyMetrics: [{ value: '2k', label: 'GitHub stars' }],
            tags: ['TypeScript', 'Open source'],
        },
    ]
    for (const entry of entries) await CreateJournalEntry(entry)

    const priya = await CreateContact({
        firstName: 'Priya',
        lastName: 'Raman',
        email: 'priya.raman@example.com',
        phone: null,
        profileUrl: 'https://www.linkedin.com/in/priya-raman-example',
        notes: 'Managed me for both Brightwater roles. Prefers a heads-up text before a call.',
        jobTitle: 'Director of Engineering',
        companyId: brightwater,
        preferredContactMethod: 'email',
        agreedToBeReference: true,
    })
    const marcus = await CreateContact({
        firstName: 'Marcus',
        lastName: 'Webb',
        email: null,
        phone: '555-0142',
        profileUrl: null,
        notes: null,
        jobTitle: 'Senior SRE',
        companyId: kestrel,
        preferredContactMethod: 'text',
        agreedToBeReference: true,
    })
    const dana = await CreateContact({
        firstName: 'Dana',
        lastName: 'Ortiz',
        email: 'dana@ortiz-consulting.example',
        phone: null,
        profileUrl: null,
        notes: 'Client-side PM on the billing launch.',
        jobTitle: 'Product Consultant',
        companyId: null,
        preferredContactMethod: null,
        agreedToBeReference: false,
    })

    await CreateWorkExperienceReference({
        workExperienceId: current,
        contactId: marcus,
        relationship: 'peer',
    })
    await CreateWorkExperienceReference({
        workExperienceId: senior,
        contactId: priya,
        relationship: 'manager',
    })
    await CreateWorkExperienceReference({
        workExperienceId: senior,
        contactId: dana,
        relationship: 'client',
    })
    await CreateWorkExperienceReference({
        workExperienceId: engineer,
        contactId: priya,
        relationship: 'manager',
    })

    await seedProfile()
}

/** The user's header, schooling (one school left unfinished), certifications
 *  (current, expired and one that never expires) and skill years, so every
 *  journal section has something in it. One skill is tagged nowhere. */
async function seedProfile() {
    await UpdateUser({
        firstName: 'Alex',
        lastName: 'Morgan',
        email: 'alex.morgan@example.com',
        phone: '(555) 010-2934',
        location: 'Denver, CO',
        links: [
            { label: 'LinkedIn', url: 'linkedin.com/in/alexmorgan-example' },
            { label: 'GitHub', url: 'https://github.com/alexmorgan-example' },
            { label: '', url: 'alexmorgan.example' },
        ],
    })

    await CreateEducation({
        school: 'University of Colorado Boulder',
        degree: 'B.S.',
        fieldOfStudy: 'Computer Science',
        startMonth: '2014-08',
        endMonth: '2018-05',
        graduated: true,
        gpa: '3.7/4.0',
        description:
            '- Senior capstone: a scheduling service for the campus shuttle\n- TA for Data Structures',
        tags: ['Java', 'Algorithms'],
    })
    await CreateEducation({
        school: 'Georgia Tech',
        degree: 'M.S.',
        fieldOfStudy: 'Computer Science (online, part-time)',
        startMonth: '2024-01',
        endMonth: null,
        graduated: true,
        gpa: null,
        description: null,
        tags: ['Machine learning'],
    })
    await CreateEducation({
        school: 'Colorado School of Mines',
        degree: 'B.S.',
        fieldOfStudy: 'Mechanical Engineering',
        startMonth: '2013-08',
        endMonth: '2014-05',
        graduated: false,
        gpa: null,
        description: 'One year before transferring to CU Boulder for computer science.',
        tags: [],
    })

    await CreateCertification({
        name: 'Certified Kubernetes Administrator',
        issuer: 'The Linux Foundation',
        issuedMonth: '2024-02',
        expiresMonth: '2027-02',
        credentialId: 'LF-EXAMPLE-0042',
        url: 'https://training.linuxfoundation.org/certification/verify',
        description: null,
        tags: ['Kubernetes'],
    })
    await CreateCertification({
        name: 'AWS Certified Developer – Associate',
        issuer: 'Amazon Web Services',
        issuedMonth: '2020-06',
        expiresMonth: '2023-06',
        credentialId: null,
        url: null,
        description: null,
        tags: ['AWS'],
    })

    await CreateCertification({
        name: 'Professional Scrum Master I',
        issuer: 'Scrum.org',
        issuedMonth: '2022-09',
        expiresMonth: null,
        credentialId: null,
        url: 'scrum.org/certificates',
        description: 'Took it when the team moved to two-week sprints.',
        tags: ['Scrum'],
    })

    const skills: [string, number | null, string | null][] = [
        ['TypeScript', 6, null],
        ['Go', 4, 'Main language for backend services at Brightwater.'],
        ['PostgreSQL', 7, null],
        ['Kubernetes', 3, null],
        ['Rust', null, 'Side projects only so far.'],
    ]
    for (const [name, yearsOfExperience, note] of skills) {
        await CreateSkill({ name, yearsOfExperience, note })
    }
}
