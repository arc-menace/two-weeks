// In-memory builders for the mapped models the renderer receives (Dates, nested
// relations), for tests that never touch a database. Every call gets a fresh id.
//
//     const company = buildCompany({ name: 'Initech' })
//     const tracker = buildApplicationTracker({ statuses: [buildApplicationTrackerStatus()] })
import type {
    ApplicationContact,
    ApplicationDocument,
    ApplicationProCon,
    ApplicationQuestion,
    ApplicationStatusOption,
    ApplicationTracker,
    ApplicationTrackerStatus,
    Company,
    Compensation,
    Contact,
    JobListing,
    JobSearch,
    Award,
    Certification,
    Education,
    JournalEntry,
    Skill,
    User,
    DeviceSettings,
    WorkExperience,
    WorkExperienceReference,
} from '../../../src/models'
import type { AiProviderInfo } from '../../../src/shared/ai'
import type { Message } from '../../../src/i18n'
import { firstKeys } from '../../../src/shared/orderKey'

/** The order key at `index` in a list written whole, for builders that take a slot number. */
export function keyAt(index: number): string {
    return firstKeys(index + 1)[index]
}

export function buildUser(overrides: Partial<User> = {}): User {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        firstName: 'Test',
        lastName: 'User',
        email: 'test@example.com',
        phone: null,
        location: null,
        homeAddress: null,
        links: [],
        journalNotes: null,
        acceptedTosTimeStamp: null,
        onboardingCompletedAt: null,
        ghostedAfterDays: null,
        applicationGoalCount: null,
        applicationGoalPeriod: 'week',
        targetAnnualPay: null,
        currency: null,
        autoCompleteStatuses: true,
        saveEditsWithoutAsking: false,
        exportLicensedFonts: false,
        hiddenProfileLinks: [],
        resumeValidation: { disabled: [], maxPages: 1, maxFileSizeKb: 1024 },
        calendarTarget: 'ics',
        calendarCustomLink: null,
        aiPrompts: {},
        ...overrides,
    }
}

/** AI on, so a suite needn't turn it on to reach the AI affordances. */
export function buildDeviceSettings(overrides: Partial<DeviceSettings> = {}): DeviceSettings {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        telemetryEnabled: false,
        updateChecksEnabled: true,
        aiFeaturesEnabled: true,
        aiWebSearchEnabled: true,
        aiProvider: 'claude',
        aiModel: null,
        aiEffort: 'low',
        listingAiModel: null,
        researchAiModel: null,
        researchAiEffort: 'low',
        interviewAiModel: null,
        interviewAiEffort: 'low',
        resumeAiModel: null,
        resumeAiEffort: 'medium',
        resumeAiReview: true,
        localAiUrl: null,
        localAiContextTokens: 32_768,
        localAiStallMinutes: 3,
        theme: null,
        language: null,
        activeJobSearchId: null,
        keyboardShortcuts: {},
        resumeFolder: null,
        otherResumeFolders: [],
        ...overrides,
    }
}

/** What `ai:providers` reports for an installed Claude Code. */
export function buildAiProvider(overrides: Partial<AiProviderInfo> = {}): AiProviderInfo {
    return {
        id: 'claude',
        label: 'Claude Code',
        installUrl: 'https://claude.com/product/claude-code',
        installed: true,
        version: '2.0.0',
        signedIn: true,
        canSignIn: true,
        capabilities: {
            effort: true,
            webTools: true,
            webToolsOnly: true,
            folderTools: true,
            toolFreeRun: true,
            maxContextTokens: 200_000,
        },
        models: [
            { id: 'sonnet', label: 'Sonnet', supportsEffort: true },
            { id: 'haiku', label: 'Haiku', supportsEffort: false, limited: true },
        ],
        modelsError: null,
        defaultModel: 'sonnet',
        smallModel: 'haiku',
        writingModel: 'sonnet',
        ...overrides,
    }
}

/** Error text as main sends the CLI's own: shown as it came. */
export function cliMessage(text: string): Message {
    return { key: 'errors.ai.provider.text', params: { text } }
}

export function buildJobSearch(overrides: Partial<JobSearch> = {}): JobSearch {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        name: 'Job search',
        icon: null,
        startDate: new Date(),
        endDate: null,
        ...overrides,
    }
}

export function buildCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        name: 'Acme Corp',
        url: 'https://acme.example',
        description: null,
        phone: null,
        reviewsUrl: null,
        reviewsRating: null,
        reviewsCheckedAt: null,
        logoFileName: null,
        logoSource: null,
        logoFetchedAt: null,
        logoLookupFailed: false,
        logoLookupBlocked: false,
        profile: null,
        profileFetchedAt: null,
        research: null,
        researchedAt: null,
        ...overrides,
    }
}

export function buildCompensation(overrides: Partial<Compensation> = {}): Compensation {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        currency: 'USD',
        hoursPerWeek: null,
        notes: null,
        annualOverrideMin: null,
        annualOverrideMax: null,
        estimatedAnnualMin: null,
        estimatedAnnualMax: null,
        items: [],
        ...overrides,
    }
}

export function buildJobListing(overrides: Partial<JobListing> = {}): JobListing {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        jobTitle: 'Software Engineer',
        company: null,
        hirer: null,
        jobListingUrl: 'https://acme.example/jobs/1',
        datePosted: null,
        employmentType: null,
        engagementType: null,
        contractLengthMonths: null,
        workplaceType: null,
        onsiteDaysPerWeek: null,
        location: null,
        travelPercent: null,
        seniority: null,
        companyLocationId: null,
        skills: [],
        compensation: null,
        ...overrides,
    }
}

export function buildApplicationTrackerStatus(
    overrides: Partial<ApplicationTrackerStatus> = {},
): ApplicationTrackerStatus {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        status: 'Applied',
        title: null,
        eventDate: null,
        eventHasTime: false,
        eventDateSetAt: null,
        durationMinutes: null,
        location: null,
        contactMethod: null,
        position: 'a0',
        completed: null,
        icon: null,
        color: null,
        kind: 'applied',
        compensation: null,
        compensationFromCompany: true,
        ...overrides,
    }
}

export function buildApplicationTracker(
    overrides: Partial<ApplicationTracker> = {},
): ApplicationTracker {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        jobSearchId: crypto.randomUUID(),
        jobListing: buildJobListing(),
        statuses: [],
        stepsUpdated: null,
        prosCons: [],
        questions: [],
        documents: [],
        contacts: [],
        favorite: false,
        notes: null,
        folderId: null,
        origin: null,
        celebratedAt: null,
        ...overrides,
    }
}

export function buildApplicationStatusOption(
    overrides: Partial<ApplicationStatusOption> = {},
): ApplicationStatusOption {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        status: 'Applied',
        icon: null,
        color: null,
        kind: 'applied',
        sortOrder: 'a0',
        ...overrides,
    }
}

export function buildContact(overrides: Partial<Contact> = {}): Contact {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        firstName: 'Jane',
        lastName: 'Doe',
        email: null,
        phone: null,
        profileUrl: null,
        notes: null,
        jobTitle: null,
        company: null,
        preferredContactMethod: null,
        agreedToBeReference: false,
        photoFileName: null,
        ...overrides,
    }
}

export function buildWorkExperienceReference(
    overrides: Partial<WorkExperienceReference> = {},
): WorkExperienceReference {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        workExperienceId: crypto.randomUUID(),
        contact: buildContact(),
        relationship: null,
        ...overrides,
    }
}

export function buildApplicationContact(
    overrides: Partial<ApplicationContact> = {},
): ApplicationContact {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        applicationTrackerId: crypto.randomUUID(),
        contactId: crypto.randomUUID(),
        role: null,
        ...overrides,
    }
}

export function buildApplicationProCon(
    overrides: Partial<ApplicationProCon> = {},
): ApplicationProCon {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        side: 'pro',
        title: 'Remote',
        notes: null,
        weight: 3,
        ...overrides,
    }
}

export function buildApplicationQuestion(
    overrides: Partial<ApplicationQuestion> = {},
): ApplicationQuestion {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        question: 'Why us?',
        answer: '',
        characterLimit: null,
        blockOverLimit: false,
        ...overrides,
    }
}

export function buildApplicationDocument(
    overrides: Partial<ApplicationDocument> = {},
): ApplicationDocument {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        kind: 'resume',
        fileName: 'resume.pdf',
        documentId: null,
        sentAt: null,
        sentCommit: null,
        ...overrides,
    }
}

export function buildJournalEntry(overrides: Partial<JournalEntry> = {}): JournalEntry {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        workExperienceId: null,
        type: 'accomplishment',
        title: 'Shipped a thing',
        description: null,
        startMonth: null,
        endMonth: null,
        keyMetrics: [],
        tags: [],
        ...overrides,
    }
}

export function buildWorkExperience(overrides: Partial<WorkExperience> = {}): WorkExperience {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        company: null,
        title: 'Engineer',
        description: null,
        startMonth: null,
        endMonth: null,
        tags: [],
        entries: [],
        references: [],
        ...overrides,
    }
}

export function buildEducation(overrides: Partial<Education> = {}): Education {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        school: 'State University',
        degree: null,
        fieldOfStudy: null,
        gpa: null,
        description: null,
        startMonth: null,
        endMonth: null,
        graduated: true,
        tags: [],
        ...overrides,
    }
}

export function buildCertification(overrides: Partial<Certification> = {}): Certification {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        name: 'Certified Thing',
        issuer: null,
        credentialId: null,
        url: null,
        description: null,
        issuedMonth: null,
        expiresMonth: null,
        tags: [],
        ...overrides,
    }
}

export function buildAward(overrides: Partial<Award> = {}): Award {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        workExperienceId: null,
        name: 'Employee of the Year',
        issuer: null,
        description: null,
        receivedMonth: null,
        tags: [],
        ...overrides,
    }
}

export function buildSkill(overrides: Partial<Skill> = {}): Skill {
    return {
        id: crypto.randomUUID(),
        objectCreated: new Date(),
        objectUpdated: null,
        objectDeleted: null,
        name: 'TypeScript',
        yearsOfExperience: null,
        note: null,
        ...overrides,
    }
}
