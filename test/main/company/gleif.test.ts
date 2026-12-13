// GLEIF: matched by LEI when Wikidata has one, by a unique active exact legal name otherwise.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readGleif } from '../../../src/main/company/gleif'
import { fakeWeb, fixture, type Reply } from './fakeWeb'

const APPLE_LEI = 'https://api.gleif.org/api/v1/lei-records/HWUPKR0MPOU8FGXBT394'

afterEach(() => vi.unstubAllGlobals())

const json = (value: unknown): Reply => ({ type: 'application/json', body: JSON.stringify(value) })

describe('GLEIF', () => {
    const record = (lei: string, legalName: string, status = 'ACTIVE') => ({
        type: 'lei-records',
        id: lei,
        attributes: {
            lei,
            entity: { legalName: { name: legalName }, jurisdiction: 'US-DE', status },
        },
    })
    /** The name search, answering per exact legal name. */
    const byName = (results: Record<string, unknown[]>) => ({
        'https://api.gleif.org/api/v1/lei-records?*': (_init: unknown, url: URL) =>
            json({ data: results[url.searchParams.get('filter[entity.legalName]') ?? ''] ?? [] }),
    })

    it("reads Wikidata's LEI without searching by name", async () => {
        const web = fakeWeb({ [APPLE_LEI]: fixture('gleif-record.json') })
        expect(await readGleif('HWUPKR0MPOU8FGXBT394', ['Apple Inc.'])).toEqual({
            lei: 'HWUPKR0MPOU8FGXBT394',
            legalName: 'Apple Inc.',
            jurisdiction: 'US-CA',
            status: 'ACTIVE',
            legalAddress: 'Glendale, CA, US',
            headquarters: 'Cupertino, CA, US',
        })
        expect(web.requested).toEqual([APPLE_LEI])
    })

    it('matches the one active entity with this exact legal name', async () => {
        fakeWeb(
            byName({
                'Acme, Inc.': [
                    record('LEI1', 'ACME, INC.', 'INACTIVE'),
                    record('LEI2', 'ACME, INC.'),
                ],
            }),
        )
        expect((await readGleif(null, ['Acme, Inc.']))?.lei).toBe('LEI2')
    })

    it('refuses a legal name two active entities share, and tries the next name', async () => {
        fakeWeb(
            byName({
                'Acme Inc': [record('LEI1', 'ACME INC'), record('LEI2', 'ACME INC')],
                'Acme Rockets LLC': [record('LEI3', 'ACME ROCKETS LLC')],
            }),
        )
        expect(await readGleif(null, ['Acme Inc'])).toBeNull()
        expect((await readGleif(null, ['Acme Inc', 'Acme Rockets LLC']))?.lei).toBe('LEI3')
    })
})
