// What the lookup card shows before a visitor tries their own company: the invented company from
// the app's marketing seed (src/db/seed/marketing), in the shape a real lookup returns.
import { PROFILE_VERSION, type CompanyProfile } from '../../../../src/shared/companyProfile'
import type { Catalog } from '../../i18n'
import { LOGOS } from '../home/logos'

export const SAMPLE_NAME = 'Kitepay'
export const SAMPLE_HOST = 'kitepay.example'
export const SAMPLE_MARK = LOGOS.kitepay

export const sampleProfile = (text: Catalog['lookup']['sample']): CompanyProfile => ({
    version: PROFILE_VERSION,
    url: `https://${SAMPLE_HOST}/`,
    site: {
        title: 'Kitepay',
        description: text.tagline,
        siteName: 'Kitepay',
        language: 'en',
        legalName: text.legalName,
        foundingDate: text.founded,
        employees: text.employees,
        address: text.address,
        about: text.about,
        aboutUrl: null,
        careersUrl: null,
    },
    links: {
        linkedin: `https://${SAMPLE_HOST}/`,
        glassdoor: `https://${SAMPLE_HOST}/`,
    },
    jobs: {
        provider: 'greenhouse',
        boardUrl: `https://${SAMPLE_HOST}/`,
        count: 38,
        sampled: null,
        departments: [
            { name: text.teams.engineering, count: 17 },
            { name: text.teams.sales, count: 8 },
            { name: text.teams.operations, count: 6 },
            { name: text.teams.risk, count: 4 },
            { name: text.teams.design, count: 3 },
        ],
        locations: [
            { name: text.locations.remote, count: 21 },
            { name: text.locations.portland, count: 12 },
            { name: text.locations.newYork, count: 5 },
        ],
        remote: 21,
    },
    dns: { emailProvider: 'Google Workspace', services: ['Atlassian', 'Slack', 'Zoom'] },
    wikidata: null,
    sec: null,
    gleif: null,
    sources: {
        site: 'found',
        jobs: 'found',
        dns: 'found',
        wikidata: 'none',
        sec: 'none',
        gleif: 'none',
    },
})
