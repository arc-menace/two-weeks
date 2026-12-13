// AI research on a company (sc-82): what a run proposes, what the user keeps, and how kept facts
// sit over the profile's. Every value is model output, so each one goes through a normalizer here
// before it is shown or saved. Same import rules as ipcContract.ts: no electron, no node.
import type { Company } from '../models'
import { t, type Message, type MessageKey } from '../i18n'
import type { AiEffort } from './ai'
import { isValidRating } from './companyRating'
import { companyProfileFacts, type ProfileFactLabel, type ProfileSource } from './companyProfile'
import { toSiteUrl } from './externalLink'
import { labelMap } from './labels'

export const RESEARCH_VERSION = 1

/** The facts research may correct or fill, in display order for ones the profile lacks. */
export const RESEARCH_FACT_LABELS = [
    'Legal name',
    'Industry',
    'Founded',
    'Headquarters',
    'Employees',
    'Public',
    'Funding',
    'Parent',
    'CEO',
] as const
export type ResearchFactLabel = (typeof RESEARCH_FACT_LABELS)[number]

export const MAX_RESEARCH_SOURCES = 20
export const MAX_RESEARCH_NOTES = 6000
const MAX_FACT = 200
const MAX_REASON = 300
const MAX_TITLE = 200

export type ResearchSource = { title: string; url: string }

export type ResearchFact = { label: ResearchFactLabel; value: string; source: ResearchSource }

/** What the user kept from research, stored on the company. */
export interface CompanyResearch {
    version: typeof RESEARCH_VERSION
    facts: ResearchFact[]
}

/** The company's own fields research can change. */
export type ResearchField = 'url' | 'reviewsUrl' | 'reviewsRating'

export const RESEARCH_FIELD_NAMES = labelMap<ResearchField>({
    url: 'shared.companyResearch.fields.url',
    reviewsUrl: 'shared.companyResearch.fields.reviewsUrl',
    reviewsRating: 'shared.companyResearch.fields.reviewsRating',
})

export type ResearchFieldChange =
    | {
          field: 'url' | 'reviewsUrl'
          value: string
          current: string | null
          reason: string
          source: ResearchSource
      }
    | {
          field: 'reviewsRating'
          /** Tenths of a star, like the column. */
          value: number
          current: number | null
          reason: string
          source: ResearchSource
      }

export type ResearchFactChange = ResearchFact & { current: string | null }

/** One run's answer, normalized and with no-op changes dropped. */
export interface CompanyResearchProposal {
    fields: ResearchFieldChange[]
    facts: ResearchFactChange[]
    /** To append after the user's own notes. */
    notes: string | null
    sources: ResearchSource[]
}

/** What the review modal saves: the changes the user ticked and the notes as edited. */
export type CompanyResearchSave = {
    fields: ResearchFieldChange[]
    facts: ResearchFact[]
    notes: string | null
}

export const RESEARCH_JOB_STATES = ['queued', 'running', 'ready', 'failed'] as const
export type ResearchJobState = (typeof RESEARCH_JOB_STATES)[number]

/** A queued, running or finished run, held in main (and saved to disk) until the user saves or
 *  dismisses it. */
export type ResearchJob = {
    id: string
    companyId: string
    companyName: string
    /** The model's label and the thinking level, once the run starts. Effort is null for a model
     *  without levels. */
    model: string | null
    effort: AiEffort | null
    /** Tokens over the run's turns, cached input included; null until a turn reports it. */
    usage: { inputTokens: number; outputTokens: number } | null
} & ResearchJobOutcome

/** What a job's state carries: only a ready job has a proposal, only a failed one an error. */
export type ResearchJobOutcome =
    | { state: 'queued' }
    | { state: 'running' }
    | { state: 'ready'; proposal: CompanyResearchProposal }
    | { state: 'failed'; error: Message }

export type ReadyResearchJob = Extract<ResearchJob, { state: 'ready' }>

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

function cleanText(value: unknown, max: number): string | null {
    if (typeof value !== 'string') return null
    const text = value.replace(/\s+/g, ' ').trim()
    return text ? text.slice(0, max) : null
}

/** An http(s) address as its normalized href, or null. */
export function webAddress(value: unknown): string | null {
    return typeof value === 'string' ? (toSiteUrl(value)?.href ?? null) : null
}

export function isResearchFactLabel(value: unknown): value is ResearchFactLabel {
    return RESEARCH_FACT_LABELS.includes(value as ResearchFactLabel)
}

/** Web sources only, deduped by address, capped. A missing title reads as the host. */
export function normalizeSources(value: unknown): ResearchSource[] {
    if (!Array.isArray(value)) return []
    const out: ResearchSource[] = []
    for (const raw of value) {
        if (!isObject(raw)) continue
        const url = webAddress(raw.url)
        if (!url || out.some((s) => s.url === url)) continue
        out.push({ title: cleanText(raw.title, MAX_TITLE) ?? new URL(url).hostname, url })
        if (out.length >= MAX_RESEARCH_SOURCES) break
    }
    return out
}

/** The listed source `value` names, or null: every change has to cite one. */
export function citedSource(value: unknown, sources: ResearchSource[]): ResearchSource | null {
    const url = webAddress(value)
    return (url && sources.find((s) => s.url === url)) || null
}

export function normalizeFactValue(value: unknown): string | null {
    return cleanText(value, MAX_FACT)
}

export function normalizeReason(value: unknown): string {
    return cleanText(value, MAX_REASON) ?? ''
}

/** "3.8", 3.8 or 38 to tenths, or null when it isn't a 1.0 to 5.0 rating. */
export function ratingTenths(value: unknown): number | null {
    const number = typeof value === 'string' ? Number(value.trim()) : value
    if (typeof number !== 'number' || !Number.isFinite(number)) return null
    const tenths = Math.round(number <= 5 ? number * 10 : number)
    return isValidRating(tenths) ? tenths : null
}

export function normalizeNotes(value: unknown): string | null {
    if (typeof value !== 'string') return null
    const text = value.replace(/\r\n?/g, '\n').trim()
    return text ? text.slice(0, MAX_RESEARCH_NOTES) : null
}

/** The proposed notes after the user's, a blank line between. */
export function appendNotes(existing: string | null, proposed: string | null): string | null {
    const mine = existing?.trim() ?? ''
    if (!proposed) return mine || null
    return mine ? `${mine}\n\n${proposed}` : proposed
}

/** The stored research, parsed, or null when missing or another version. Facts are rechecked. */
export function readCompanyResearch(parsed: unknown): CompanyResearch | null {
    if (!isObject(parsed) || parsed.version !== RESEARCH_VERSION) return null
    if (!Array.isArray(parsed.facts)) return null
    return { version: RESEARCH_VERSION, facts: normalizeFacts(parsed.facts) }
}

/** Saved facts: a known label, a value and a web source each, one per label. */
export function normalizeFacts(value: unknown): ResearchFact[] {
    if (!Array.isArray(value)) return []
    const out: ResearchFact[] = []
    for (const raw of value) {
        if (!isObject(raw) || !isResearchFactLabel(raw.label)) continue
        const factValue = normalizeFactValue(raw.value)
        const [source] = normalizeSources([raw.source])
        if (!factValue || !source) continue
        const fact = { label: raw.label, value: factValue, source }
        const at = out.findIndex((f) => f.label === fact.label)
        if (at === -1) out.push(fact)
        else out[at] = fact
    }
    return out
}

// A fact's label is its stored identifier and the key in the AI prompt card, so it stays English
const FACT_NAMES: Record<ProfileFactLabel | ResearchFactLabel, MessageKey> = {
    'Legal name': 'shared.companyResearch.facts.legalName',
    Industry: 'shared.companyResearch.facts.industry',
    Founded: 'shared.companyResearch.facts.founded',
    Headquarters: 'shared.companyResearch.facts.headquarters',
    Employees: 'shared.companyResearch.facts.employees',
    Public: 'shared.companyResearch.facts.public',
    Funding: 'shared.companyResearch.facts.funding',
    Parent: 'shared.companyResearch.facts.parent',
    CEO: 'shared.companyResearch.facts.ceo',
    Incorporated: 'shared.companyResearch.facts.incorporated',
    Email: 'shared.companyResearch.facts.email',
    Tools: 'shared.companyResearch.facts.tools',
}

/** A fact's label as the UI shows it; an unknown one reads as itself. */
export function factName(label: string): string {
    const key = FACT_NAMES[label as ProfileFactLabel | ResearchFactLabel]
    return key ? t(key) : label
}

export type CompanyFact = {
    label: string
    value: string
    source: ProfileSource | 'research'
    /** The page a research fact came from. */
    sourceUrl?: string
    sourceTitle?: string
}

/** The profile's facts with the research the user kept laid over them by label. */
export function companyFacts(company: Pick<Company, 'profile' | 'research'>): CompanyFact[] {
    const facts: CompanyFact[] = company.profile ? companyProfileFacts(company.profile) : []
    for (const fact of company.research?.facts ?? []) {
        const kept: CompanyFact = {
            label: fact.label,
            value: fact.value,
            source: 'research',
            sourceUrl: fact.source.url,
            sourceTitle: fact.source.title,
        }
        const at = facts.findIndex((f) => f.label === fact.label)
        if (at === -1) facts.push(kept)
        else facts[at] = kept
    }
    return facts
}
