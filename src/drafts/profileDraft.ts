// The journal's Profile form: the user's own contact details. A module so the
// rules can be tested without mounting the form.
import type { ProfileLink, User } from '../models'
import { toSiteUrl } from '../shared/externalLink'
import { formatPhone } from '../shared/phone'
import { isValidEmail } from '../shared/profile'
import { sameValue } from '../shared/sameValue'
import { t } from '../i18n'

const orNull = (value: string) => (value.trim() ? value.trim() : null)

export type ProfileDraft = {
    firstName: string
    lastName: string
    email: string
    phone: string
    location: string
    links: ProfileLink[]
}

export function profileDraftOf(user: User | null): ProfileDraft {
    return {
        firstName: user?.firstName ?? '',
        lastName: user?.lastName ?? '',
        email: user?.email ?? '',
        phone: user?.phone ?? '',
        location: user?.location ?? '',
        links: (user?.links ?? []).map((l) => ({ ...l })),
    }
}

/** The user columns the form owns. Rows with no url are dropped. */
export function profileFromDraft(draft: ProfileDraft) {
    return {
        firstName: orNull(draft.firstName),
        lastName: orNull(draft.lastName),
        email: orNull(draft.email),
        phone: orNull(formatPhone(draft.phone)),
        location: orNull(draft.location),
        links: draft.links
            .filter((l) => l.url.trim())
            .map((l) => ({ label: l.label.trim(), url: l.url.trim() })),
    }
}

/** The columns `edited` changes from `start`, so a save leaves alone one changed elsewhere
 *  meanwhile: by the CLI (sc-537) or an undo of a resume import (sc-652). */
export function profileChanges(start: ProfileDraft, edited: ProfileDraft) {
    const before = profileFromDraft(start)
    const after = profileFromDraft(edited)
    const changed = (Object.keys(after) as (keyof typeof after)[]).filter(
        (key) => !sameValue(after[key], before[key]),
    )
    return Object.fromEntries(changed.map((key) => [key, after[key]])) as Partial<typeof after>
}

export function profileDraftProblem(draft: ProfileDraft): string | null {
    if (draft.email.trim() && !isValidEmail(draft.email)) {
        return t('drafts.profileDraft.emailInvalid')
    }
    if (draft.links.some((l) => l.label.trim() && !l.url.trim())) {
        return t('drafts.profileDraft.linkUrlRequired')
    }
    if (draft.links.some((l) => l.url.trim() && !toSiteUrl(l.url))) {
        return t('drafts.profileDraft.linkUrlInvalid')
    }
    return null
}
