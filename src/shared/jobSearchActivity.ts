// Types follow Colorado's work search log (sc-499), split the way people say them; docs/applications.md.
import { t } from '../i18n'
import { labelMap, option } from './labels'

export const JOB_SEARCH_ACTIVITY_KINDS = [
    'jobBoard',
    'jobFair',
    'networking',
    'referral',
    'workshop',
    'reemploymentService',
    'skillsDevelopment',
    'other',
] as const

export type JobSearchActivityKind = (typeof JOB_SEARCH_ACTIVITY_KINDS)[number]

/** The editor's label; the report prints its own English (workSearchReport.ts). */
export const JOB_SEARCH_ACTIVITY_WORDS: Record<JobSearchActivityKind, { readonly label: string }> =
    Object.fromEntries(
        JOB_SEARCH_ACTIVITY_KINDS.map((kind) => [
            kind,
            {
                get label() {
                    return t(`shared.jobSearchActivity.kinds.${kind}`)
                },
            },
        ]),
    ) as Record<JobSearchActivityKind, { readonly label: string }>

/** What each kind covers, shown under the type select so the user can pick one without the state's guide. */
export const JOB_SEARCH_ACTIVITY_HINTS = labelMap<JobSearchActivityKind>({
    jobBoard: 'shared.jobSearchActivity.hints.jobBoard',
    jobFair: 'shared.jobSearchActivity.hints.jobFair',
    networking: 'shared.jobSearchActivity.hints.networking',
    referral: 'shared.jobSearchActivity.hints.referral',
    workshop: 'shared.jobSearchActivity.hints.workshop',
    reemploymentService: 'shared.jobSearchActivity.hints.reemploymentService',
    skillsDevelopment: 'shared.jobSearchActivity.hints.skillsDevelopment',
    other: 'shared.jobSearchActivity.hints.other',
})

export function isJobSearchActivityKind(value: unknown): value is JobSearchActivityKind {
    return (JOB_SEARCH_ACTIVITY_KINDS as readonly unknown[]).includes(value)
}

export const JOB_SEARCH_ACTIVITY_KIND_OPTIONS = JOB_SEARCH_ACTIVITY_KINDS.map((kind) =>
    option(kind, `shared.jobSearchActivity.kinds.${kind}`),
)
