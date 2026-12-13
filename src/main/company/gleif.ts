// GLEIF, the public register of Legal Entity Identifiers. Matched by the LEI when Wikidata has
// one, and by exact legal name otherwise, accepted only when the match is unique.
import type { GleifProfile } from '../../shared/companyProfile'
import { getJson } from './request'
import { isObj, list, str, type Obj } from './values'

function gleifAddress(value: unknown): string | null {
    if (!isObj(value)) return null
    const region = str(value.region)?.replace(/^[A-Z]{2}-/, '')
    return [str(value.city), region, str(value.country)].filter(Boolean).join(', ') || null
}

function gleifProfile(record: Obj): GleifProfile | null {
    const attributes = isObj(record.attributes) ? record.attributes : null
    const entity = attributes && isObj(attributes.entity) ? attributes.entity : null
    if (!attributes || !entity) return null
    const legalName = isObj(entity.legalName) ? str(entity.legalName.name) : null
    const lei = str(attributes.lei)
    if (!legalName || !lei) return null
    return {
        lei,
        legalName,
        jurisdiction: str(entity.jurisdiction),
        status: str(entity.status),
        legalAddress: gleifAddress(entity.legalAddress),
        headquarters: gleifAddress(entity.headquartersAddress),
    }
}

/** By LEI when Wikidata has one. Otherwise by exact legal name, which only a legal name can
 *  safely match: "Acme" alone hits hundreds of entities. */
export async function readGleif(
    lei: string | null,
    legalNames: string[],
): Promise<GleifProfile | null> {
    if (lei) {
        const data = await getJson(
            `https://api.gleif.org/api/v1/lei-records/${encodeURIComponent(lei)}`,
        )
        return isObj(data) && isObj(data.data) ? gleifProfile(data.data) : null
    }
    for (const name of legalNames) {
        const params = new URLSearchParams({ 'filter[entity.legalName]': name, 'page[size]': '3' })
        const data = await getJson(`https://api.gleif.org/api/v1/lei-records?${params.toString()}`)
        const records = isObj(data) ? list(data.data).filter(isObj) : []
        const active = records.filter((r) => {
            const entity =
                isObj(r.attributes) && isObj(r.attributes.entity) ? r.attributes.entity : {}
            return entity.status === 'ACTIVE'
        })
        if (active.length === 1) return gleifProfile(active[0]!)
    }
    return null
}
