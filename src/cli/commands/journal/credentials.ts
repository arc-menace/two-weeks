// `journal education`, `certs` and `awards`.
import type { Award, Certification, Education } from '../../../models'
import {
    awardDraftOf,
    awardDraftProblem,
    awardFromDraft,
    certificationDraftOf,
    certificationDraftProblem,
    certificationFromDraft,
    educationDraftOf,
    educationDraftProblem,
    educationFromDraft,
    type AwardDraft,
    type CertificationDraft,
    type EducationDraft,
} from '../../../drafts/journalDraft'
import {
    compareAwards,
    compareCertifications,
    compareEducation,
    formatMonth,
    formatMonthRange,
} from '../../../shared/journal'
import { flagPair, textValue, type Command } from '../../spec'
import {
    COMMON_HELP,
    COMMON_OPTIONS,
    type Section,
    applyCommon,
    monthValue,
    resolveJob,
    sectionCommands,
    setText,
} from './shared'

export const education: Section<Education, EducationDraft> = {
    words: 'journal education',
    noun: 'education',
    kind: 'education',
    summaries: {
        add: 'Add a degree, program or bootcamp',
        edit: "Change an education's fields",
        delete: 'Delete an education',
    },
    list: {
        summary: 'Education, in progress first',
        empty: 'No education.',
        columns: ['SCHOOL', 'DEGREE', 'FIELD', 'DATES'],
        cells: (e) => [
            e.school,
            e.degree ?? '',
            e.fieldOfStudy ?? '',
            [
                formatMonthRange(e.startMonth, e.endMonth, e.graduated),
                e.graduated ? '' : 'did not graduate',
            ]
                .filter(Boolean)
                .join(' · '),
        ],
    },
    help:
        '--school <name>  --degree <text>  --field <text>  --gpa <text>\n' +
        '--start yyyy-mm  --end yyyy-mm (or expected)  --did-not-graduate | --graduated\n' +
        COMMON_HELP,
    options: {
        school: { type: 'string' },
        degree: { type: 'string' },
        field: { type: 'string' },
        gpa: { type: 'string' },
        start: { type: 'string' },
        end: { type: 'string' },
        'did-not-graduate': { type: 'boolean' },
        graduated: { type: 'boolean' },
        ...COMMON_OPTIONS,
    },
    load: async (app) => (await app.call('education:getAll')).sort(compareEducation),
    get: (app, id) => app.call('education:get', id),
    describe: (e) => [e.school, e.degree].filter(Boolean).join(' — '),
    blank: () => educationDraftOf(null),
    draftOf: educationDraftOf,
    apply: async (_app, draft, values) => {
        setText(draft, 'school', textValue(values, 'school'))
        setText(draft, 'degree', textValue(values, 'degree'))
        setText(draft, 'fieldOfStudy', textValue(values, 'field'))
        setText(draft, 'gpa', textValue(values, 'gpa'))
        setText(draft, 'startMonth', monthValue(values, 'start'))
        setText(draft, 'endMonth', monthValue(values, 'end'))
        const left = flagPair(values, 'did-not-graduate', 'graduated')
        if (left !== undefined) draft.didNotGraduate = left
        await applyCommon(draft, values)
    },
    problem: (_app, draft) => educationDraftProblem(draft),
    create: (app, draft) => app.call('education:create', educationFromDraft(draft)),
    update: (app, row, draft) =>
        app.call('education:update', { ...educationFromDraft(draft), id: row.id }),
    remove: (app, id) => app.call('education:delete', id),
}

export const certifications: Section<Certification, CertificationDraft> = {
    words: 'journal certs',
    noun: 'certification',
    kind: 'cert',
    summaries: {
        add: 'Add a certification or license',
        edit: "Change a certification's fields",
        delete: 'Delete a certification',
    },
    list: {
        summary: 'Certifications and licenses, newest first',
        empty: 'No certifications.',
        columns: ['NAME', 'ISSUER', 'ISSUED', 'EXPIRES'],
        cells: (c) => [
            c.name,
            c.issuer ?? '',
            c.issuedMonth ? formatMonth(c.issuedMonth) : '',
            c.expiresMonth ? formatMonth(c.expiresMonth) : '',
        ],
    },
    help:
        '--name <text>  --issuer <text>  --issued yyyy-mm  --expires yyyy-mm\n' +
        '--credential-id <text>  --url <url>\n' +
        COMMON_HELP,
    options: {
        name: { type: 'string' },
        issuer: { type: 'string' },
        issued: { type: 'string' },
        expires: { type: 'string' },
        'credential-id': { type: 'string' },
        url: { type: 'string' },
        ...COMMON_OPTIONS,
    },
    load: async (app) => (await app.call('certification:getAll')).sort(compareCertifications),
    get: (app, id) => app.call('certification:get', id),
    describe: (c) => [c.name, c.issuer].filter(Boolean).join(' — '),
    blank: () => certificationDraftOf(null),
    draftOf: certificationDraftOf,
    apply: async (_app, draft, values) => {
        setText(draft, 'name', textValue(values, 'name'))
        setText(draft, 'issuer', textValue(values, 'issuer'))
        setText(draft, 'issuedMonth', monthValue(values, 'issued'))
        setText(draft, 'expiresMonth', monthValue(values, 'expires'))
        setText(draft, 'credentialId', textValue(values, 'credential-id'))
        setText(draft, 'url', textValue(values, 'url'))
        await applyCommon(draft, values)
    },
    problem: (_app, draft) => certificationDraftProblem(draft),
    create: (app, draft) => app.call('certification:create', certificationFromDraft(draft)),
    update: (app, row, draft) =>
        app.call('certification:update', { ...certificationFromDraft(draft), id: row.id }),
    remove: (app, id) => app.call('certification:delete', id),
}

export const awards: Section<Award, AwardDraft> = {
    words: 'journal awards',
    noun: 'award',
    kind: 'award',
    summaries: {
        add: 'Add an award, honor or recognition',
        edit: "Change an award's fields",
        delete: 'Delete an award',
    },
    list: {
        summary: 'Awards and recognition, newest first',
        empty: 'No awards.',
        columns: ['NAME', 'GIVEN BY', 'RECEIVED'],
        cells: (a) => [a.name, a.issuer ?? '', a.receivedMonth ? formatMonth(a.receivedMonth) : ''],
    },
    help:
        '--name <text>  --given-by <text>  --received yyyy-mm\n' +
        '--job <id> (the work experience it came from; "" for none)\n' +
        COMMON_HELP,
    options: {
        name: { type: 'string' },
        'given-by': { type: 'string' },
        received: { type: 'string' },
        job: { type: 'string' },
        ...COMMON_OPTIONS,
    },
    load: async (app) => (await app.call('award:getAll')).sort(compareAwards),
    get: (app, id) => app.call('award:get', id),
    describe: (a) => [a.name, a.issuer].filter(Boolean).join(' — '),
    blank: () => awardDraftOf(null),
    draftOf: awardDraftOf,
    apply: async (app, draft, values) => {
        setText(draft, 'name', textValue(values, 'name'))
        setText(draft, 'issuer', textValue(values, 'given-by'))
        setText(draft, 'receivedMonth', monthValue(values, 'received'))
        const job = textValue(values, 'job')
        if (job !== undefined) draft.workExperienceId = job ? (await resolveJob(app, job)).id : ''
        await applyCommon(draft, values)
    },
    problem: (_app, draft) => awardDraftProblem(draft),
    create: (app, draft) => app.call('award:create', awardFromDraft(draft)),
    update: (app, row, draft) => app.call('award:update', { ...awardFromDraft(draft), id: row.id }),
    remove: (app, id) => app.call('award:delete', id),
}

export const commands: Command[] = [
    ...sectionCommands(education),
    ...sectionCommands(certifications),
    ...sectionCommands(awards),
]
