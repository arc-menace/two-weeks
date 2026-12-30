// How the companies page draws its companies: cards in one of three sizes, or rows.
import { persisted } from './persisted'

export const COMPANY_LAYOUTS = ['small', 'medium', 'large', 'list'] as const
export type CompanyLayout = (typeof COMPANY_LAYOUTS)[number]
export type CompanyCardSize = Exclude<CompanyLayout, 'list'>

export function parseCompanyLayout(stored: unknown): CompanyLayout {
    return COMPANY_LAYOUTS.find((layout) => layout === stored) ?? 'medium'
}

export const useCompanyLayout = () => persisted('companyLayout', parseCompanyLayout)

/** The parts of a card that scale with its size, shared so both kinds of card match. */
export const CARD_LOOK: Record<CompanyCardSize, { body: string; name: string }> = {
    small: { body: 'gap-2 p-3', name: 'text-sm' },
    medium: { body: 'gap-3 p-4', name: 'text-base' },
    large: { body: 'gap-4 p-5', name: 'text-lg' },
}
