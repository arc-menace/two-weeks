// What the lookup card shows before a visitor tries their own company: the invented company from
// the app's marketing seed (src/db/seed/marketing), in the shape a real lookup returns.
import { PROFILE_VERSION, type CompanyProfile } from '../../../../src/shared/companyProfile'
import { LOGOS } from '../home/logos'

export const SAMPLE_NAME = 'Kitepay'
export const SAMPLE_HOST = 'kitepay.example'
export const SAMPLE_MARK = LOGOS.kitepay

export const SAMPLE_PROFILE: CompanyProfile = {
    version: PROFILE_VERSION,
    url: `https://${SAMPLE_HOST}/`,
    site: {
        title: 'Kitepay',
        description: 'Get paid, pay your team and close the books, in one place.',
        siteName: 'Kitepay',
        language: 'en',
        legalName: 'Kitepay, Inc.',
        foundingDate: '2017',
        employees: '350',
        address: 'Portland, OR',
        about:
            'Kitepay started in a Portland bike shop that wanted to pay its mechanics the same ' +
            'day. Today it moves money for 40,000 small businesses across the US.',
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
            { name: 'Engineering', count: 17 },
            { name: 'Sales', count: 8 },
            { name: 'Operations', count: 6 },
            { name: 'Risk', count: 4 },
            { name: 'Design', count: 3 },
        ],
        locations: [
            { name: 'Remote, US', count: 21 },
            { name: 'Portland, OR', count: 12 },
            { name: 'New York, NY', count: 5 },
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
}
