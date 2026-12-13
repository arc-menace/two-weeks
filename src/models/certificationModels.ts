import type { DeletableDbModel, NewDeletableDbModel } from './modelAbstractions'

export interface Certification extends DeletableDbModel {
    name: string
    issuer: string | null
    credentialId: string | null
    /** As typed; links go through toSiteUrl. */
    url: string | null
    /** Markdown. */
    description: string | null
    /** 'yyyy-mm'. */
    issuedMonth: string | null
    /** 'yyyy-mm', or null for one that does not expire. */
    expiresMonth: string | null
    tags: string[]
}

export type NewCertification = NewDeletableDbModel<Certification>

export type CertificationUpdate = NewCertification & { id: string }
