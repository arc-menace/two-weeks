// ADP Workforce Now's career center is one page for every employer, filled in by
// a script, so the page itself reads as "Recruitment" and a browser warning. The
// API behind it has the listing, but nowhere names the employer.
import { AppError } from '../../handlers/shared'
import {
    cleanText,
    descriptionHtml,
    isObj,
    joinPlaces,
    mapEmployment,
    parseDate,
    type Obj,
} from '../normalize'
import { basePackage, payFromNumbers, type ParsedPay } from '../pay'
import type { ListingSource } from './source'

const HOST = 'workforcenow.adp.com'
const PATH = /\/recruitment\/recruitment\.html$/i
const API = `https://${HOST}/mascsr/default/careercenter/public/events/staffing/v1/job-requisitions`

function apiUrl(url: URL): URL | null {
    const job = url.searchParams.get('jobId')
    const client = url.searchParams.get('cid')
    if (url.hostname !== HOST || !PATH.test(url.pathname) || !job || !client) return null
    const api = new URL(`${API}/${encodeURIComponent(job)}`)
    api.searchParams.set('cid', client)
    // One employer can have several career centers.
    const center = url.searchParams.get('ccId')
    if (center) api.searchParams.set('ccId', center)
    return api
}

const list = (value: unknown): Obj[] => (Array.isArray(value) ? value.filter(isObj) : [])
const amount = (rate: unknown) => (isObj(rate) ? Number(rate.amountValue) || null : null)

function pay(job: Obj): ParsedPay | null {
    const grade = job.payGradeRange
    if (!isObj(grade)) return null
    const fields = isObj(job.customFieldGroup) ? list(job.customFieldGroup.codeFields) : []
    const unit = fields.find((f) => isObj(f.nameCode) && f.nameCode.codeValue === 'SalaryType')
    const [low, high] = [amount(grade.minimumRate), amount(grade.maximumRate)]
    const rate = isObj(grade.maximumRate) ? grade.maximumRate : grade.minimumRate
    const read = payFromNumbers(low, high, isObj(rate) ? rate.currencyCode : null, unit?.shortName)
    // An employer that gives only a ceiling has 0 as its floor.
    return read && low === null ? { ...read, min: null } : read
}

function place(location: Obj): unknown[] {
    const address = isObj(location.address) ? location.address : {}
    const region = address.countrySubdivisionLevel1
    const parts = [address.cityName, isObj(region) ? region.codeValue : null]
    // An office with no address has only its label.
    if (parts.some(Boolean)) return parts
    return [isObj(location.nameCode) ? location.nameCode.shortName : null]
}

export const adp: ListingSource = {
    matches: (url) => apiUrl(url) !== null,

    async read(url, fetcher) {
        const job = await fetcher.json(apiUrl(url)!)
        // A closed job answers 200 with empty lists and no title.
        const title = isObj(job) ? cleanText(job.requisitionTitle) : null
        if (!isObj(job) || !title) throw new AppError('errors.listing.fetcher.gone')
        return {
            listing: {
                jobTitle: title,
                description: descriptionHtml(job.requisitionDescription, url.href),
                datePosted: parseDate(job.postDate),
                ...mapEmployment(isObj(job.workLevelCode) ? job.workLevelCode.shortName : null),
                location: joinPlaces(list(job.requisitionLocations).map(place)),
                compensation: basePackage(pay(job)),
            },
            page: null,
        }
    },
}
