// Reads company research's tagged block (format in prompts/company-research/system.md) into a
// proposal. Model output is untrusted: each value goes through shared/companyResearch.ts's
// normalizers, anything not citing a listed source is dropped, and so is a change to what the
// company already has.
import { readTaggedJson, type BlockRead } from './aiTurns'
import { isObj } from '../listing/normalize'
import type { Company } from '../../models'
import {
    citedSource,
    companyFacts,
    isResearchFactLabel,
    normalizeFactValue,
    normalizeNotes,
    normalizeReason,
    normalizeSources,
    ratingTenths,
    webAddress,
    type CompanyResearchProposal,
    type ResearchFactChange,
    type ResearchFieldChange,
    type ResearchSource,
} from '../../shared/companyResearch'

export const RESULT_TAG = 'research'

const sameText = (a: string | null, b: string | null) =>
    (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase()

function fieldChange(
    raw: Record<string, unknown>,
    company: Company,
    source: ResearchSource,
): ResearchFieldChange | null {
    const reason = normalizeReason(raw.reason)
    if (raw.field === 'reviewsRating') {
        const value = ratingTenths(raw.value)
        if (value === null || value === company.reviewsRating) return null
        return { field: 'reviewsRating', value, current: company.reviewsRating, reason, source }
    }
    if (raw.field !== 'url' && raw.field !== 'reviewsUrl') return null
    const value = webAddress(raw.value)
    const current = company[raw.field]
    if (!value || value === webAddress(current)) return null
    return { field: raw.field, value, current, reason, source }
}

/** The proposal in a finished turn's text, or why it can't be read. */
export function parseResearchBlock(
    reply: string,
    company: Company,
): BlockRead<CompanyResearchProposal> {
    const read = readTaggedJson(reply, RESULT_TAG)
    if ('error' in read) return read
    const raw = read.value
    if (!isObj(raw)) return { error: 'The block must be a JSON object.' }

    const sources = normalizeSources(raw.sources)

    const fields: ResearchFieldChange[] = []
    for (const item of Array.isArray(raw.fields) ? raw.fields : []) {
        if (!isObj(item)) continue
        const source = citedSource(item.source, sources)
        const change = source && fieldChange(item, company, source)
        if (change && !fields.some((f) => f.field === change.field)) fields.push(change)
    }

    const known = companyFacts(company)
    const facts: ResearchFactChange[] = []
    for (const item of Array.isArray(raw.facts) ? raw.facts : []) {
        if (!isObj(item) || !isResearchFactLabel(item.label)) continue
        const value = normalizeFactValue(item.value)
        const source = citedSource(item.source, sources)
        if (!value || !source || facts.some((f) => f.label === item.label)) continue
        const current = known.find((f) => f.label === item.label)?.value ?? null
        if (sameText(value, current)) continue
        facts.push({ label: item.label, value, current, source })
    }

    return { value: { fields, facts, notes: normalizeNotes(raw.notes), sources } }
}
