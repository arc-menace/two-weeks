// The Add modal's listing autofill: a pasted url is read, the title and company
// are filled without overwriting what the user typed, and the rest of what was
// read rides along on Add. Main is faked through window.api.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
    type MockInstance,
} from 'vitest'
import NewApplicationModal from '../../../src/components/application/NewApplicationModal.vue'
import { toDateInputValue } from '../../../src/drafts/statusDraft'
import { blankCompensationItem } from '../../../src/shared/compensation'
import { EMPTY_PARSED_LISTING, type ParsedListing } from '../../../src/shared/listingImport'
import { useDeviceSettingsStore } from '../../../src/store/deviceSettings'
import { useJobSearchStore } from '../../../src/store/jobSearches'
import { useApplicationStore } from '../../../src/store/applications'
import { useCompanyStore } from '../../../src/store/companies'
import { fakeApi, type FakeApi } from '../helpers/api'
import {
    buildApplicationTracker,
    buildCompany,
    buildJobListing,
    buildJobSearch,
    buildDeviceSettings,
} from '../helpers/models'
import { pasteInto } from '../helpers/paste'
import { usePiniaPerTest } from '../helpers/pinia'

usePiniaPerTest()

beforeAll(() => {
    // jsdom has no modal dialogs.
    Object.assign(HTMLDialogElement.prototype, {
        showModal(this: HTMLDialogElement) {
            this.setAttribute('open', '')
        },
        close(this: HTMLDialogElement) {
            this.removeAttribute('open')
            this.dispatchEvent(new Event('close'))
        },
    })
})

const ACME = buildCompany({ id: 'acme', name: 'Acme Corp' })

let api: FakeApi
let wrapper: VueWrapper
let reads: { resolve: (listing: ParsedListing | null) => void; reject: (err: Error) => void }[]

beforeEach(async () => {
    api = fakeApi()
    reads = []
    api.parseListingUrl.mockImplementation(
        () => new Promise((resolve, reject) => reads.push({ resolve, reject })),
    )
    api.cancelParseListingUrl.mockResolvedValue(undefined)
    api.createApplication.mockResolvedValue('tracker-1')
    api.getApplicationTracker.mockResolvedValue(buildApplicationTracker({ id: 'tracker-1' }))
    api.createCompany.mockResolvedValue('new-company')
    api.getAllCompanies.mockResolvedValue([
        ACME,
        buildCompany({ id: 'new-company', name: 'Hooli' }),
    ])

    const jobSearchStore = useJobSearchStore()
    const companyStore = useCompanyStore()
    useDeviceSettingsStore().settings = buildDeviceSettings({ activeJobSearchId: 'search' })
    jobSearchStore.jobSearches = [buildJobSearch({ id: 'search' })]
    companyStore.companies = [ACME]

    wrapper = mount(NewApplicationModal, {
        props: { modelValue: false },
    })
    await wrapper.setProps({ modelValue: true })
})

afterEach(() => {
    wrapper.unmount()
})

const listing = (fields: Partial<ParsedListing>): ParsedListing => ({
    ...EMPTY_PARSED_LISTING,
    ...fields,
})

/** A package of yearly base pay from `amountMin`, in hundredths. */
const basePay = (amountMin: number) => ({
    currency: 'USD',
    hoursPerWeek: null,
    notes: null,
    annualOverrideMin: null,
    annualOverrideMax: null,
    items: [blankCompensationItem('pay', 'base', { amountMin, period: 'year' })],
})

async function paste(url: string) {
    await pasteInto(wrapper.find('#new-application-url'), url)
    await flushPromises()
}

async function finishRead(fields: Partial<ParsedListing>) {
    reads.at(-1)!.resolve(listing(fields))
    await flushPromises()
}

const titleValue = () => (wrapper.find('#new-application-title').element as HTMLInputElement).value
const fieldValue = (selector: string) =>
    (wrapper.find(selector).element as HTMLInputElement | HTMLSelectElement).value
/** SelectField's value: the option it marks selected. */
const selectValue = (id: string) =>
    wrapper.find(`#${id}-list [aria-selected="true"]`).attributes('data-value')
const pick = (id: string, value: string) =>
    wrapper.find(`#${id}-list [data-value="${value}"]`).trigger('mousedown')
const companyField = () => wrapper.find('#new-application-company')
const LOGO = 'data:image/png;base64,AAAA'
const previewShown = () => wrapper.find(`img[src="${LOGO}"]`).exists()
const spinning = () => wrapper.find('[aria-label="Reading the listing"]').exists()
const retrySpinning = () => wrapper.find('[aria-label="Retrying"]').exists()

async function add() {
    await wrapper.find('form').trigger('submit')
    await flushPromises()
}

const sentListing = () => api.createApplication.mock.calls[0][0].jobListing
const sentPay = () => api.createApplication.mock.calls[0][0].compensation
const sentNewCompany = () => api.createApplication.mock.calls[0][0].newCompany

/** The create's read-back holds the company the create made. */
function madeCompany() {
    const tracker = buildApplicationTracker({ id: 'tracker-1' })
    tracker.jobListing = {
        ...tracker.jobListing,
        company: buildCompany({ id: 'new-company', name: 'Hooli' }),
    }
    api.getApplicationTracker.mockResolvedValue(tracker)
}

describe('reading', () => {
    it('reads a pasted url and spins until it lands', async () => {
        await paste('https://jobs.example.com/1')
        expect(api.parseListingUrl).toHaveBeenCalledWith(
            expect.any(String),
            'https://jobs.example.com/1',
        )
        expect(spinning()).toBe(true)
        await finishRead({ jobTitle: 'Engineer' })
        expect(spinning()).toBe(false)
    })

    // covers APPS-ADD-36
    describe('a LinkedIn url', () => {
        const URL = 'https://www.linkedin.com/jobs/view/4430717030'
        const NOTICE = "LinkedIn's terms don't allow apps to read its listings automatically."

        it('is not read, and the form says why until the url changes', async () => {
            await paste(URL)
            expect(api.parseListingUrl).not.toHaveBeenCalled()
            expect(wrapper.text()).toContain(NOTICE)
            expect(wrapper.text()).not.toContain('Error getting job info')

            await paste('https://jobs.example.com/1')
            expect(wrapper.text()).not.toContain(NOTICE)
            expect(api.parseListingUrl).toHaveBeenCalledOnce()
        })

        it('reached by a redirect shows the same notice, with no Retry', async () => {
            await paste('https://short.example/job')
            reads[0].reject(
                new Error("LinkedIn's terms don't allow apps to read its listings automatically"),
            )
            await flushPromises()
            expect(wrapper.text()).toContain(NOTICE)
            expect(wrapper.text()).not.toContain('Error getting job info')
            expect(wrapper.findAll('button').some((b) => b.text() === 'Retry')).toBe(false)
        })

        it('still saves with the application', async () => {
            await paste(URL)
            await wrapper.find('#new-application-title').setValue('Engineer')
            await add()
            expect(sentListing()).toMatchObject({ jobTitle: 'Engineer', jobListingUrl: URL })
        })
    })

    it('does not read a typed url', async () => {
        await wrapper.find('#new-application-url').setValue('https://jobs.example.com/1')
        await new Promise((resolve) => setTimeout(resolve))
        expect(api.parseListingUrl).not.toHaveBeenCalled()
    })

    it('does not read pasted text that is not a url', async () => {
        await paste('Senior Engineer')
        expect(api.parseListingUrl).not.toHaveBeenCalled()
    })

    it('keeps reading while the user fills the other fields', async () => {
        await paste('https://jobs.example.com/1')
        await wrapper.find('#new-application-title').setValue('Engineer')
        expect(api.cancelParseListingUrl).not.toHaveBeenCalled()
        expect(spinning()).toBe(true)
    })

    it('shows a failure with a retry that reads again', async () => {
        await paste('https://jobs.example.com/1')
        reads[0].reject(new Error('The site answered 403'))
        await flushPromises()
        expect(wrapper.text()).toContain('Error getting job info')

        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Retry')!
            .trigger('click')
        await flushPromises()
        expect(api.parseListingUrl).toHaveBeenCalledTimes(2)
    })

    // The row holding its place is what keeps the form below from jumping.
    it('keeps the error row through a retry', async () => {
        const retry = () => wrapper.findAll('button').find((b) => b.text() === 'Retry')!
        await paste('https://jobs.example.com/1')
        reads[0].reject(new Error('The site answered 403'))
        await flushPromises()

        await retry().trigger('click')
        await flushPromises()
        expect(wrapper.text()).toContain('Error getting job info')
        expect(retrySpinning()).toBe(true)

        reads[1].reject(new Error('The site answered 403'))
        await flushPromises()
        expect(wrapper.text()).toContain('Error getting job info')
        expect(retrySpinning()).toBe(false)
    })

    it('drops the error row once a retry reads the listing', async () => {
        await paste('https://jobs.example.com/1')
        reads[0].reject(new Error('The site answered 403'))
        await flushPromises()
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Retry')!
            .trigger('click')
        await finishRead({ jobTitle: 'Engineer' })
        expect(retrySpinning()).toBe(false)
        expect(wrapper.text()).not.toContain('Error getting job info')
    })

    it('does not call a fresh read a retry', async () => {
        await paste('https://jobs.example.com/1')
        reads[0].reject(new Error('The site answered 403'))
        await flushPromises()
        await wrapper
            .findAll('button')
            .find((b) => b.text() === 'Retry')!
            .trigger('click')
        await finishRead({ jobTitle: 'Engineer' })
        await paste('https://jobs.example.com/2')
        expect(spinning()).toBe(true)
        expect(retrySpinning()).toBe(false)
    })
})

describe('autofill', () => {
    it('fills the title and puts a new company name in the picker', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', companyName: 'Hooli' })
        expect(titleValue()).toBe('Engineer')
        expect((companyField().element as HTMLInputElement).value).toBe('Hooli')
    })

    it('selects an existing company the name matches', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ companyName: 'Acme Corp, Inc.' })
        expect(companyField().element.tagName).toBe('BUTTON')
        expect(companyField().text()).toContain('Acme Corp') // after its logo's monogram
    })

    it('keeps a title the user typed', async () => {
        await wrapper.find('#new-application-title').setValue('My title')
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        expect(titleValue()).toBe('My title')
    })

    it('refills what the last read filled when another url is pasted', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', companyName: 'Hooli' })
        await paste('https://jobs.example.com/2')
        await finishRead({ jobTitle: 'Designer', companyName: 'Acme Corp' })
        expect(titleValue()).toBe('Designer')
        expect(companyField().text()).toContain('Acme Corp') // after its logo's monogram
    })

    it('keeps pay edited after the last fill', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', compensation: basePay(10_000_000) })
        await wrapper.find('input[aria-label="Base pay low end"]').setValue('125000')
        await paste('https://jobs.example.com/2')
        await finishRead({ jobTitle: 'Designer', compensation: basePay(20_000_000) })
        await add()
        expect(sentPay()?.items[0]?.amountMin).toBe(12_500_000)
    })

    it('refills pay the user has not touched', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', compensation: basePay(10_000_000) })
        await paste('https://jobs.example.com/2')
        await finishRead({ jobTitle: 'Designer', compensation: basePay(20_000_000) })
        await add()
        expect(sentPay()?.items[0]?.amountMin).toBe(20_000_000)
    })

    it('keeps a title edited after the last fill', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        await wrapper.find('#new-application-title').setValue('Engineer II')
        await paste('https://jobs.example.com/2')
        await finishRead({ jobTitle: 'Designer' })
        expect(titleValue()).toBe('Engineer II')
    })

    it('shows the position and listing fields it read', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({
            datePosted: new Date(2026, 9, 6),
            employmentType: 'partTime',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 2,
            location: 'Austin',
            travelPercent: 25,
            seniority: 'senior',
            description: '<p>Build</p>',
        })
        expect(fieldValue('#new-application-date-posted')).toBe('2026-10-06')
        expect(fieldValue('#new-application-travel')).toBe('25')
        expect(selectValue('new-application-seniority')).toBe('senior')
        expect(selectValue('new-application-employment-type')).toBe('partTime')
        expect(selectValue('new-application-workplace-type')).toBe('hybrid')
        expect(fieldValue('#new-application-onsite-days')).toBe('2')
        expect(fieldValue('#new-application-location')).toBe('Austin')
        expect(fieldValue('#new-application-description')).toBe('<p>Build</p>')
    })

    it('keeps a field edited after the last fill and refills the rest', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ location: 'Austin', employmentType: 'fullTime' })
        await wrapper.find('#new-application-location').setValue('Remote, US')
        await paste('https://jobs.example.com/2')
        await finishRead({ location: 'Denver', employmentType: 'partTime' })
        expect(fieldValue('#new-application-location')).toBe('Remote, US')
        expect(selectValue('new-application-employment-type')).toBe('partTime')
    })
})

describe('Add', () => {
    it('sends what was read along with the listing', async () => {
        await paste('https://jobs.example.com/1')
        const posted = new Date(2026, 9, 6)
        await finishRead({
            jobTitle: 'Engineer',
            companyName: 'Acme Corp',
            description: '<p>Build</p>',
            datePosted: posted,
            employmentType: 'fullTime',
            engagementType: 'contract',
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Austin',
            travelPercent: 0,
            seniority: 'lead',
            skills: [{ name: 'Go', years: 3 }],
        })
        await add()
        expect(sentListing()).toEqual({
            jobTitle: 'Engineer',
            jobListingUrl: 'https://jobs.example.com/1',
            companyId: 'acme',
            hirerId: null,
            description: '<p>Build</p>',
            datePosted: posted,
            employmentType: 'fullTime',
            engagementType: 'contract',
            contractLengthMonths: null,
            workplaceType: 'hybrid',
            onsiteDaysPerWeek: 3,
            location: 'Austin',
            travelPercent: 0,
            seniority: 'lead',
            companyLocationId: null,
            skills: [{ name: 'Go', years: 3 }],
            compensationId: null,
        })
    })

    it('sends the read package with the listing', async () => {
        const compensation = {
            currency: 'USD',
            hoursPerWeek: 40,
            notes: null,
            annualOverrideMin: null,
            annualOverrideMax: null,
            items: [
                blankCompensationItem('pay', 'base', {
                    amountMin: 12_000_000,
                    amountMax: 15_000_050,
                    period: 'year',
                }),
                blankCompensationItem('benefit', 'pto', { details: { unlimited: true } }),
            ],
        }
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', compensation })
        await add()
        expect(api.createApplication.mock.calls[0][0].compensation).toEqual(compensation)
    })

    it('sends no package when no pay was read', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        await add()
        expect(api.createApplication.mock.calls[0][0].compensation).toBeNull()
    })

    it('creates a company from a name left in the picker', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', companyName: 'Hooli' })
        await add()
        expect(sentNewCompany()).toEqual({
            name: 'Hooli',
            url: null,
            description: null,
            phone: null,
            reviewsUrl: null,
            reviewsRating: null,
        })
        expect(sentListing().companyId).toBeNull()
        expect(api.createCompany).not.toHaveBeenCalled()
    })

    it('gives a company made from the read name the site it read', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({
            jobTitle: 'Engineer',
            companyName: 'Hooli',
            companyUrl: 'https://hooli.com',
        })
        await add()
        expect(sentNewCompany()).toEqual(
            expect.objectContaining({ name: 'Hooli', url: 'https://hooli.com' }),
        )
    })

    it('shows the read site’s logo beside the company name it read', async () => {
        api.previewCompanyLogo.mockResolvedValue(LOGO)
        await paste('https://jobs.example.com/1')
        await finishRead({
            jobTitle: 'Engineer',
            companyName: 'Hooli',
            companyUrl: 'https://hooli.com',
        })
        expect(api.previewCompanyLogo).toHaveBeenCalledWith('https://hooli.com')
        expect(previewShown()).toBe(true)
    })

    it('drops the read site’s logo when the user retypes the company name', async () => {
        api.previewCompanyLogo.mockResolvedValue(LOGO)
        await paste('https://jobs.example.com/1')
        await finishRead({
            jobTitle: 'Engineer',
            companyName: 'Hooli',
            companyUrl: 'https://hooli.com',
        })
        await companyField().setValue('Pied Piper')
        expect(previewShown()).toBe(false)
    })

    it('previews no logo for a read name that picks an existing company', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({
            jobTitle: 'Engineer',
            companyName: 'Acme Corp',
            companyUrl: 'https://acme.com',
        })
        expect(api.previewCompanyLogo).not.toHaveBeenCalled()
    })

    it('looks up the logo of a company made with the read site', async () => {
        madeCompany()
        api.resolveCompanyLogo.mockResolvedValue(buildCompany({ id: 'new-company', name: 'Hooli' }))
        await paste('https://jobs.example.com/1')
        await finishRead({
            jobTitle: 'Engineer',
            companyName: 'Hooli',
            companyUrl: 'https://hooli.com',
        })
        await add()
        expect(api.resolveCompanyLogo).toHaveBeenCalledWith('new-company')
    })

    it('looks up no logo for a company made without a site', async () => {
        madeCompany()
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', companyName: 'Hooli' })
        await add()
        expect(sentNewCompany()).toEqual(expect.objectContaining({ name: 'Hooli' }))
        expect(api.resolveCompanyLogo).not.toHaveBeenCalled()
    })

    it('drops the read site when the user retypes the company name', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({
            jobTitle: 'Engineer',
            companyName: 'Hooli',
            companyUrl: 'https://hooli.com',
        })
        await companyField().setValue('Pied Piper')
        await add()
        expect(sentNewCompany()).toEqual(expect.objectContaining({ name: 'Pied Piper', url: null }))
    })

    it('uses an existing company a name left in the picker matches', async () => {
        await wrapper.find('#new-application-title').setValue('Engineer')
        await companyField().setValue('acme corp')
        await add()
        expect(sentNewCompany()).toBeNull()
        expect(sentListing().companyId).toBe('acme')
    })

    it('leaves no company behind and keeps the name when the application fails', async () => {
        api.createApplication.mockRejectedValue(new Error('disk full'))
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', companyName: 'Hooli' })
        await add()
        expect(api.createCompany).not.toHaveBeenCalled()
        expect(api.deleteCompany).not.toHaveBeenCalled()
        expect(useCompanyStore().companies.map((c) => c.id)).toEqual(['acme'])
        expect((companyField().element as HTMLInputElement).value).toBe('Hooli')
        expect(wrapper.text()).toContain('disk full')
    })

    it('creates no company when none was named', async () => {
        await wrapper.find('#new-application-title').setValue('Engineer')
        await add()
        expect(sentNewCompany()).toBeNull()
        expect(sentListing().companyId).toBeNull()
    })

    it('cancels a read still in flight and sends nothing from it', async () => {
        await wrapper.find('#new-application-title').setValue('Engineer')
        await paste('https://jobs.example.com/1')
        await add()
        expect(api.cancelParseListingUrl).toHaveBeenCalled()
        await finishRead({ description: '<p>Late</p>' })
        expect(sentListing().description).toBeNull()
    })

    // What was read is on screen now, so it stays like a typed field would.
    it('keeps what was filled once the url is changed', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', description: '<p>Build</p>' })
        await wrapper.find('#new-application-url').setValue('https://jobs.example.com/other')
        await add()
        expect(sentListing()).toMatchObject({
            jobListingUrl: 'https://jobs.example.com/other',
            description: '<p>Build</p>',
        })
    })

    it('sends fields the user edited over what was read', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', engagementType: 'contract' })
        await wrapper.find('#new-application-contract-length').setValue('6')
        await pick('new-application-workplace-type', 'remote')
        await add()
        expect(sentListing()).toMatchObject({
            engagementType: 'contract',
            contractLengthMonths: 6,
            workplaceType: 'remote',
        })
    })

    it('does not add while a field has a problem', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer', workplaceType: 'hybrid' })
        await wrapper.find('#new-application-onsite-days').setValue('9')
        await add()
        expect(api.createApplication).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('Onsite days: A whole number from 0 to 7')
    })
})

describe('starting status', () => {
    const day = toDateInputValue
    const dateLabel = () => wrapper.find('label[for="new-application-start-date"]').text()
    const sent = () => api.createApplication.mock.calls[0][0]

    async function typeTitle() {
        await wrapper.find('#new-application-title').setValue('Engineer')
    }

    it('starts at Saved, today, and sends Saved as now with no Applied', async () => {
        expect(selectValue('new-application-start')).toBe('saved')
        expect(fieldValue('#new-application-start-date')).toBe(day(new Date()))
        expect(dateLabel()).toBe('Date saved')
        await typeTitle()
        const before = Date.now()
        await add()
        expect(sent().savedAt?.getTime()).toBeGreaterThanOrEqual(before)
        expect(sent().applied).toBeNull()
    })

    it('sends Saved and Applied on the picked past day at local midnight', async () => {
        await pick('new-application-start', 'applied')
        expect(dateLabel()).toBe('Date applied')
        await wrapper.find('#new-application-start-date').setValue('2026-01-05')
        await typeTitle()
        await add()
        expect(sent().savedAt).toEqual(new Date(2026, 0, 5))
        expect(sent().applied).toEqual({ eventDate: new Date(2026, 0, 5) })
    })

    it('dates only Saved on a past day when Saved is picked', async () => {
        await wrapper.find('#new-application-start-date').setValue('2026-01-05')
        await typeTitle()
        await add()
        expect(sent().savedAt).toEqual(new Date(2026, 0, 5))
        expect(sent().applied).toBeNull()
    })

    it('does not add with a date after today, or none', async () => {
        const now = new Date()
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
        await typeTitle()
        await wrapper.find('#new-application-start-date').setValue(day(tomorrow))
        await add()
        expect(wrapper.text()).toContain("That date hasn't happened yet")
        await wrapper.find('#new-application-start-date').setValue('')
        await add()
        expect(wrapper.text()).toContain('Give a date')
        expect(api.createApplication).not.toHaveBeenCalled()
    })

    it('shows the date message once, under the field, not again in the footer', async () => {
        const now = new Date()
        await typeTitle()
        await wrapper
            .find('#new-application-start-date')
            .setValue(day(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)))
        expect(wrapper.text().split("That date hasn't happened yet")).toHaveLength(2)
    })

    it('allows a refused date once that day arrives, with the modal still open', async () => {
        const now = new Date()
        const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
        await typeTitle()
        await wrapper.find('#new-application-start-date').setValue(day(tomorrow))
        expect(wrapper.text()).toContain("That date hasn't happened yet")

        vi.useFakeTimers({ toFake: ['Date'] })
        try {
            vi.setSystemTime(new Date(tomorrow.getTime() + 60_000))
            // useNow re-reads the clock on focus as well as on its tick.
            window.dispatchEvent(new Event('focus'))
            await flushPromises()
            expect(wrapper.text()).not.toContain("That date hasn't happened yet")
            await add()
            expect(api.createApplication).toHaveBeenCalledOnce()
        } finally {
            vi.useRealTimers()
        }
    })

    it('resets to Saved, today, on the next open', async () => {
        await pick('new-application-start', 'applied')
        await wrapper.find('#new-application-start-date').setValue('2026-01-05')
        await wrapper.setProps({ modelValue: false })
        await wrapper.setProps({ modelValue: true })
        expect(selectValue('new-application-start')).toBe('saved')
        expect(fieldValue('#new-application-start-date')).toBe(day(new Date()))
    })
})

describe('Read with AI', () => {
    let aiReads: {
        resolve: (listing: ParsedListing | null) => void
        reject: (err: Error) => void
    }[]

    beforeEach(() => {
        aiReads = []
        api.parseListingUrlWithAi.mockImplementation(
            () => new Promise((resolve, reject) => aiReads.push({ resolve, reject })),
        )
    })

    const aiButton = () => wrapper.findAll('button').find((b) => b.text() === 'Read with AI')

    async function readWithAi() {
        await aiButton()!.trigger('click')
        await flushPromises()
    }

    async function finishAiRead(fields: Partial<ParsedListing>) {
        aiReads.at(-1)!.resolve(listing(fields))
        await flushPromises()
    }

    it('shows only once a read has filled the form', async () => {
        expect(aiButton()).toBeUndefined()
        await paste('https://jobs.example.com/1')
        expect(aiButton()).toBeUndefined()
        await finishRead({ jobTitle: 'Engineer' })
        expect(aiButton()).toBeDefined()
    })

    it('stays hidden after a failed read', async () => {
        await paste('https://jobs.example.com/1')
        reads.at(-1)!.reject(new Error('The site blocked the request'))
        await flushPromises()
        expect(aiButton()).toBeUndefined()
    })

    it('is hidden with AI features off', async () => {
        useDeviceSettingsStore().settings = buildDeviceSettings({
            activeJobSearchId: 'search',
            aiFeaturesEnabled: false,
        })
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        expect(aiButton()).toBeUndefined()
    })

    it('reads the same url with AI, spinning in the button, not the url field', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        await readWithAi()

        expect(api.parseListingUrlWithAi).toHaveBeenCalledWith(
            expect.any(String),
            'https://jobs.example.com/1',
        )
        expect(spinning()).toBe(false)
        expect(aiButton()!.attributes('aria-busy')).toBe('true')
        await finishAiRead({ jobTitle: 'Staff Engineer' })
        expect(aiButton()!.attributes('aria-busy')).toBeUndefined()
    })

    it('fills under the same rule: only fields the user has not changed', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Careers', location: 'Somewhere' })
        await wrapper.find('#new-application-location').setValue('Denver, CO')
        await readWithAi()
        await finishAiRead({ jobTitle: 'Staff Engineer', location: 'Remote, US' })

        expect(titleValue()).toBe('Staff Engineer')
        expect(fieldValue('#new-application-location')).toBe('Denver, CO')
    })

    it('counts up beside the button while the AI reads, then hides', async () => {
        const timer = () => wrapper.find('[aria-label="Time spent reading with AI"]')
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        expect(timer().exists()).toBe(false)

        vi.useFakeTimers()
        try {
            await readWithAi()
            expect(timer().text()).toBe('0:00')
            await vi.advanceTimersByTimeAsync(3000)
            expect(timer().text()).toBe('0:03')
            await vi.advanceTimersByTimeAsync(62_000)
            expect(timer().text()).toBe('1:05')

            await finishAiRead({ jobTitle: 'Staff Engineer' })
            expect(timer().exists()).toBe(false)
        } finally {
            vi.useRealTimers()
        }
    })

    it('shows a failure beside the button and keeps the form', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        await readWithAi()
        aiReads.at(-1)!.reject(new Error("The AI's answer couldn't be read."))
        await flushPromises()

        expect(wrapper.text()).toContain("The AI couldn't read the listing")
        expect(wrapper.text()).not.toContain('Error getting job info')
        expect(titleValue()).toBe('Engineer')
        expect(aiButton()).toBeDefined()
    })

    it('cancels an AI read when the url changes', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        await readWithAi()
        const id = api.parseListingUrlWithAi.mock.calls[0][0]

        await wrapper.find('#new-application-url').setValue('https://jobs.example.com/2')
        expect(api.cancelParseListingUrl).toHaveBeenCalledWith(id)
        expect(aiButton()).toBeUndefined()
    })

    it('cancels an AI read on Add and saves what the form holds', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        await readWithAi()
        const id = api.parseListingUrlWithAi.mock.calls[0][0]

        await add()
        expect(api.cancelParseListingUrl).toHaveBeenCalledWith(id)
        expect(sentListing().jobTitle).toBe('Engineer')

        // A late answer changes nothing.
        await finishAiRead({ jobTitle: 'Staff Engineer' })
        expect(api.createApplication).toHaveBeenCalledTimes(1)
    })

    it('cancels an AI read on close', async () => {
        await paste('https://jobs.example.com/1')
        await finishRead({ jobTitle: 'Engineer' })
        await readWithAi()
        const id = api.parseListingUrlWithAi.mock.calls[0][0]

        await wrapper.setProps({ modelValue: false })
        expect(api.cancelParseListingUrl).toHaveBeenCalledWith(id)
    })
})

describe('duplicate link', () => {
    function holdTracker(jobSearchId: string, jobListingUrl: string) {
        useApplicationStore().setApplicationTrackers([
            buildApplicationTracker({
                jobSearchId,
                jobListing: buildJobListing({
                    jobTitle: 'Engineer',
                    jobListingUrl,
                    company: { id: ACME.id, name: ACME.name },
                }),
            }),
        ])
    }
    const warning = () => wrapper.find('[role="status"]')

    it('warns when the link matches an application, ignoring host case, a trailing slash and utm_*', async () => {
        holdTracker('search', 'https://jobs.example.com/1?id=2')
        await wrapper
            .find('#new-application-url')
            .setValue('https://JOBS.example.com/1/?utm_source=x&id=2')
        expect(warning().text()).toBe('Already added: Engineer at Acme Corp')
    })

    it('names the search when the match is in another one', async () => {
        useJobSearchStore().jobSearches.push(buildJobSearch({ id: 'old', name: 'Spring' }))
        holdTracker('old', 'https://jobs.example.com/1')
        await wrapper.find('#new-application-url').setValue('https://jobs.example.com/1')
        expect(warning().text()).toBe('Already added in Spring: Engineer at Acme Corp')
    })

    it('says nothing for another link', async () => {
        holdTracker('search', 'https://jobs.example.com/1')
        await wrapper.find('#new-application-url').setValue('https://jobs.example.com/2')
        expect(warning().exists()).toBe(false)
    })

    it("doesn't take the application just added for a duplicate as it fades out", async () => {
        const url = 'https://jobs.example.com/1'
        api.getApplicationTracker.mockResolvedValue(
            buildApplicationTracker({
                id: 'tracker-1',
                jobSearchId: 'search',
                jobListing: buildJobListing({ jobTitle: 'Engineer', jobListingUrl: url }),
            }),
        )
        await wrapper.find('#new-application-url').setValue(url)
        await wrapper.find('#new-application-title').setValue('Engineer')
        await add()
        expect(useApplicationStore().applicationTrackers.map((t) => t.id)).toContain('tracker-1')
        expect(warning().exists()).toBe(false)

        // Opened again, the same link is one.
        await wrapper.setProps({ modelValue: false })
        await wrapper.setProps({ modelValue: true })
        await wrapper.find('#new-application-url').setValue(url)
        expect(warning().text()).toContain('Already added: Engineer')
    })
})

describe('origin', () => {
    const sentOrigin = () => api.createApplication.mock.calls[0][0].origin

    beforeEach(() => wrapper.find('#new-application-title').setValue('Engineer'))

    it('starts blank and saves as none', async () => {
        expect(fieldValue('#new-application-origin')).toBe('')
        await add()
        expect(sentOrigin()).toBeNull()
    })

    it.each([
        ['Recruiter', 'recruiter'],
        ['Union hall', 'Union hall'],
    ])('saves %s as %s', async (typed, saved) => {
        await wrapper.find('#new-application-origin').setValue(typed)
        await add()
        expect(sentOrigin()).toBe(saved)
    })
})

// The applications page builds the dialog on the first Add, so it mounts with its model already true.
describe('mounted already open', () => {
    let showModal: MockInstance

    beforeEach(async () => {
        wrapper.unmount()
        showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
        wrapper = mount(NewApplicationModal, {
            props: { modelValue: true },
            attachTo: document.body,
        })
        await flushPromises()
    })
    afterEach(() => showModal.mockRestore())

    it('opens once, with the cursor in the url field', () => {
        expect(showModal).toHaveBeenCalledOnce()
        expect(wrapper.find('dialog').attributes('open')).toBeDefined()
        expect(document.activeElement?.id).toBe('new-application-url')
    })

    it('starts from a blank form, which Escape closes without asking', () => {
        expect(titleValue()).toBe('')
        const escape = new KeyboardEvent('keydown', {
            key: 'Escape',
            bubbles: true,
            cancelable: true,
        })
        wrapper.find('#new-application-title').element.dispatchEvent(escape)
        expect(escape.defaultPrevented).toBe(false)
    })
})
