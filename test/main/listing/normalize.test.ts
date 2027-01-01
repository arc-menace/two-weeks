// Every extractor goes through these, so a wrong mapping here is wrong for every
// board at once. Unknown input must read as null: a guess becomes a value the
// user has to notice and undo.
import { describe, expect, it } from 'vitest'
import { htmlToMarkdown } from '../../../src/main/listing/toMarkdown'
import {
    cleanText,
    descriptionHtml,
    mapEmployment,
    mapSeniority,
    mapWorkplace,
    parseDate,
    parseOnsiteDays,
    parseRelativeDate,
    parseTravel,
    seniorityFromTitle,
} from '../../../src/main/listing/normalize'

const BASE = 'https://jobs.example.com/acme/1'
const NOW = new Date(2026, 9, 13, 15, 30)
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d)

describe('cleanText', () => {
    it('decodes entities and collapses whitespace', () => {
        expect(cleanText('  R&amp;D \n\t Engineer ')).toBe('R&D Engineer')
    })

    it.each([[''], ['   '], [null], [undefined], [42], [{}]])('reads %j as null', (value) => {
        expect(cleanText(value)).toBeNull()
    })
})

describe('descriptionHtml', () => {
    it('cleans markup', () => {
        expect(descriptionHtml('<div class="x"><p style="a">Build</p></div>', BASE)).toBe(
            '<p>Build</p>',
        )
    })

    it('unescapes markup sent with its entities escaped', () => {
        expect(descriptionHtml('&lt;p&gt;Build &amp;amp; ship&lt;/p&gt;', BASE)).toBe(
            '<p>Build &amp; ship</p>',
        )
    })

    it.each(['&#60;p&#62;Up to 50&#37;&#60;/p&#62;', '&#x3C;p&#x3E;Up to 50&#x25;&#x3C;/p&#x3E;'])(
        'unescapes markup escaped by number: %s',
        (value) => {
            expect(descriptionHtml(value, BASE)).toBe('<p>Up to 50%</p>')
        },
    )

    it('keeps the space that an empty inline tag holds between two words', () => {
        expect(descriptionHtml('<p>Engineer<strong> </strong>on shift</p>', BASE)).toBe(
            '<p>Engineer on shift</p>',
        )
    })

    it('turns plain text into a paragraph per line, escaped', () => {
        expect(descriptionHtml('First line\n\n Second: 1 < 2 & more ', BASE)).toBe(
            '<p>First line</p>\n<p>Second: 1 &lt; 2 &amp; more</p>',
        )
    })

    it.each([[''], ['  '], [null], [123]])('reads %j as null', (value) => {
        expect(descriptionHtml(value, BASE)).toBeNull()
    })
})

describe('mapEmployment', () => {
    it.each([
        ['FULL_TIME', 'fullTime', null],
        ['Full-time', 'fullTime', null],
        ['Full time', 'fullTime', null],
        ['PART_TIME', 'partTime', null],
        ['PER_DIEM', 'perDiem', null],
        ['CONTRACTOR', null, 'contract'],
        ['Contract', null, 'contract'],
        ['Contract to hire', null, 'contractToHire'],
        ['TEMPORARY', null, 'temporary'],
        ['INTERN', null, 'internship'],
        ['Internship', null, 'internship'],
        ['Apprenticeship', null, 'apprenticeship'],
        ['Seasonal', null, 'seasonal'],
        ['Permanent', null, 'permanent'],
        ['Full-Time Regular', 'fullTime', 'permanent'],
        ['Full Time Contract', 'fullTime', 'contract'],
        ['Contract-to-Hire, Full-time', 'fullTime', 'contractToHire'],
    ])('maps %j', (value, employmentType, engagementType) => {
        expect(mapEmployment(value)).toEqual({ employmentType, engagementType })
    })

    it.each([['International'], ['Internal transfer'], ['Contemporary']])(
        'does not find a type inside the word %j',
        (value) => {
            expect(mapEmployment(value)).toEqual({ employmentType: null, engagementType: null })
        },
    )

    it('reads both halves from a list', () => {
        expect(mapEmployment(['FULL_TIME', 'CONTRACTOR'])).toEqual({
            employmentType: 'fullTime',
            engagementType: 'contract',
        })
    })

    it('reads both halves from one comma-separated string', () => {
        expect(mapEmployment('Part-time, Temporary')).toEqual({
            employmentType: 'partTime',
            engagementType: 'temporary',
        })
    })

    it('keeps the first of each half', () => {
        expect(mapEmployment(['FULL_TIME', 'PART_TIME']).employmentType).toBe('fullTime')
    })

    it.each([['VOLUNTEER'], ['OTHER'], [''], [null], [7]])('reads %j as nothing', (value) => {
        expect(mapEmployment(value)).toEqual({ employmentType: null, engagementType: null })
    })
})

describe('mapWorkplace', () => {
    it.each([
        ['TELECOMMUTE', 'remote'],
        ['Remote', 'remote'],
        ['Work from home', 'remote'],
        ['hybrid', 'hybrid'],
        ['Remote/Hybrid', 'hybrid'],
        ['On-Site', 'onsite'],
        ['onsite', 'onsite'],
        ['In office', 'onsite'],
        ['In-person', 'onsite'],
    ])('maps %j to %s', (value, expected) => {
        expect(mapWorkplace(value)).toBe(expected)
    })

    it('reads a list', () => {
        expect(mapWorkplace(['TELECOMMUTE'])).toBe('remote')
    })

    it.each([['unspecified'], [''], [null], [3]])('reads %j as null', (value) => {
        expect(mapWorkplace(value)).toBeNull()
    })
})

describe('parseDate', () => {
    it('reads a date as local midnight', () => {
        expect(parseDate('2026-10-06')).toEqual(day(2026, 10, 6))
    })

    it('keeps the day the site wrote, whatever the offset', () => {
        expect(parseDate('2024-12-20T23:53:38-05:00')).toEqual(day(2024, 12, 20))
        expect(parseDate('2024-12-20T00:10:00+09:00')).toEqual(day(2024, 12, 20))
    })

    it('reads a millisecond timestamp as its local day', () => {
        const stamp = new Date(2026, 9, 6, 17, 45).getTime()
        expect(parseDate(stamp)).toEqual(day(2026, 10, 6))
    })

    it('reads other date text', () => {
        expect(parseDate('October 6, 2026')).toEqual(day(2026, 10, 6))
    })

    describe('with no year', () => {
        const now = new Date(2026, 9, 29, 15, 30)

        it.each([
            ['May 6', day(2026, 5, 6)],
            ['5/3', day(2026, 5, 3)],
            ['applied 5/3', day(2026, 5, 3)],
            ['3 May', day(2026, 5, 3)],
            ['Oct 29', day(2026, 10, 29)],
        ])('reads %j in the current year when that has passed', (value, expected) => {
            expect(parseDate(value, now)).toEqual(expected)
        })

        it.each([
            ['Oct 30', day(2025, 10, 30)],
            ['12/31', day(2025, 12, 31)],
        ])('reads %j in the year before when it would be in the future', (value, expected) => {
            expect(parseDate(value, now)).toEqual(expected)
        })

        it('reads Feb 29 in a leap year', () => {
            expect(parseDate('Feb 29', new Date(2028, 5, 1))).toEqual(day(2028, 2, 29))
        })

        it.each([
            ['May 3, 2001', day(2001, 5, 3)],
            ['5/4/26', day(2026, 5, 4)],
            ['12/31/2026', day(2026, 12, 31)],
        ])('keeps the year written in %j', (value, expected) => {
            expect(parseDate(value, now)).toEqual(expected)
        })
    })

    it.each([['2026-13-40'], ['2026-02-30'], ['not a date'], [''], [null], [0], [-5]])(
        'reads %j as null',
        (value) => {
            expect(parseDate(value)).toBeNull()
        },
    )
})

describe('parseRelativeDate', () => {
    it.each([
        ['Posted Today', day(2026, 10, 13)],
        ['just now', day(2026, 10, 13)],
        ['3 hours ago', day(2026, 10, 13)],
        ['an hour ago', day(2026, 10, 13)],
        ['yesterday', day(2026, 10, 12)],
        ['1 day ago', day(2026, 10, 12)],
        ['1 week ago', day(2026, 10, 6)],
        ['2 weeks ago', day(2026, 9, 29)],
        ['Posted 30+ Days Ago', day(2026, 9, 13)],
        ['a month ago', day(2026, 9, 13)],
        ['10 months ago', day(2025, 12, 13)],
        ['1 year ago', day(2025, 10, 13)],
    ])('reads %j', (value, expected) => {
        expect(parseRelativeDate(value, NOW)).toEqual(expected)
    })

    it('counts back across a month boundary', () => {
        expect(parseRelativeDate('2 weeks ago', new Date(2026, 2, 5))).toEqual(day(2026, 2, 19))
    })

    it.each([['2 weeks of PTO'], ['in 3 days'], ['2026-10-01'], [''], [null]])(
        'reads %j as null',
        (value) => {
            expect(parseRelativeDate(value, NOW)).toBeNull()
        },
    )
})

describe('parseOnsiteDays', () => {
    it.each([
        ['3 days a week in the office', 3],
        ['Expect 2 days per week on-site.', 2],
        ['three days a week in office with the team', 3],
        ['in-office 2-3 days per week', 2],
        ['work on-site 4 days a week', 4],
        ['in person 1 day per week', 1],
    ])('reads %j', (text, days) => {
        expect(parseOnsiteDays(text)).toBe(days)
    })

    it.each([
        ['3 days a week of focus time'],
        ['we are in the office. Fridays are 3 days a week? no'],
        ['five-day work week'],
        ['remote'],
    ])('reads %j as null', (text) => {
        expect(parseOnsiteDays(text)).toBeNull()
    })
})

describe('parseTravel', () => {
    it.each([
        ['No travel required.', 0],
        ['Travel: None', 0],
        ['0% travel', 0],
        ['This role requires 25% travel.', 25],
        ['Up to 25% travel', 25],
        ['Willing to travel up to 25% of the time', 25],
        ['Travel: 10-20%', 20],
        ['travel 10 to 20 percent', 20],
        ['Travel required: 50%', 50],
        ['10–20% domestic travel', 20],
        ['25% or less travel', 25],
        ['Travel (approx. 30%)', 30],
        // The first figure in the text wins, whichever phrasing it uses.
        ['Up to 25% travel. Travel and lodging covered 100%', 25],
        ['100% remote, no travel', 0],
        ['100% remote no travel', 0],
        ['No travel reimbursement. Travel: 10%', 10],
    ])('reads %j as %j', (text, expected) => {
        expect(parseTravel(text)).toBe(expected)
    })

    it.each([
        ['Travel stipend and a 401(k) with a 4% match'],
        ['Travel up to 150%'],
        ['We cover 100% of travel costs'],
        ['100% travel reimbursement'],
        ['Travel expenses reimbursed at 100%'],
        ['Little to no travel'],
        ['A 10% annual bonus'],
        ['Travel RN, ICU (13 weeks)'],
        ['Travel Nurse - earn 20% more'],
        ['Travel: 100% reimbursed'],
        ['1025% travel'],
        ['2.5% travel'],
        ['Minimal to no travel'],
        ['Limited or no travel'],
        ['occasional-to-no travel'],
        ['There is no travel reimbursement'],
        [''],
    ])('reads %j as null', (text) => {
        expect(parseTravel(text)).toBeNull()
    })
})

describe('seniorityFromTitle', () => {
    it.each([
        ['Software Engineering Intern', 'intern'],
        ['Summer Internship, Finance', 'intern'],
        ['Junior Accountant', 'entry'],
        ['Jr. Developer', 'entry'],
        ['Entry-Level Paralegal', 'entry'],
        ['Mid-Level Designer', 'mid'],
        ['Senior Software Engineer', 'senior'],
        ['Sr. Product Designer', 'senior'],
        ['Staff Software Engineer', 'staff'],
        ['Principal Data Scientist', 'staff'],
        ['Tech Lead, Payments', 'lead'],
        ['Director of Engineering', 'director'],
        ['Senior Director, Marketing', 'director'],
        ['Head of Design', 'director'],
        ['VP, Engineering', 'executive'],
        ['Chief Technology Officer', 'executive'],
        ['CFO', 'executive'],
        ['CMO', 'executive'],
        ['CISO, Security', 'executive'],
        ['Senior Lead Engineer', 'lead'],
        ['Lead Staff Engineer', 'lead'],
    ])('reads %j as %j', (title, expected) => {
        expect(seniorityFromTitle(title)).toBe(expected)
    })

    it.each([
        ['Software Engineer'],
        // Outside tech, "staff" is an ordinary rank.
        ['Staff Accountant'],
        ['Staff Nurse, Med-Surg'],
        // Individual contributors, whatever the title's word says.
        ['Product Manager'],
        ['Account Executive'],
        ['Internal Auditor'],
        ['Lead Generation Specialist'],
        // "Lead" the metal.
        ['Lead Abatement Technician'],
        ['Lead-Based Paint Inspector'],
        [null],
    ])('reads %j as null', (title) => {
        expect(seniorityFromTitle(title)).toBeNull()
    })
})

describe('mapSeniority', () => {
    it.each([
        ['Internship', 'intern'],
        ['Entry level', 'entry'],
        ['Director', 'director'],
        ['Executive', 'executive'],
        ['Senior level', 'senior'],
        ['Management', 'lead'],
        ['staff', 'staff'],
        ['Staff', 'staff'],
        ['Staff level', 'staff'],
        [' mid ', 'mid'],
        ['Senior Manager', 'lead'],
    ])('reads %j as %j', (value, expected) => {
        expect(mapSeniority(value)).toBe(expected)
    })

    it.each([
        // In-between levels, left for the title to decide.
        ['Mid-Senior level'],
        ['Associate'],
        ['Not Applicable'],
        ['You will work closely with senior engineers and directors'],
        [''],
        [null],
        [3],
    ])('reads %j as null', (value) => {
        expect(mapSeniority(value)).toBeNull()
    })
})

describe('an escaped line break left in a description', () => {
    // Both of sc-813's Lever listings have this between the intro and the first heading.
    it('is dropped where it stands alone between blocks', () => {
        const html = descriptionHtml(
            '<p>We build value.&nbsp;</p>\n<p></p>\\n<p></p><p><br></p><b>Primary Duties:</b><ul>\n<li>Ship</li></ul>',
            'https://jobs.lever.co/aledade/1',
        )
        expect(htmlToMarkdown(html)).toBe('We build value.\n\n**Primary Duties:**\n\n- Ship')
    })

    it('is dropped at the end, and between a block and inline markup', () => {
        const html = descriptionHtml(
            '<div>$124,000 a year</div>\\n<b>Benefits</b><div><small>Dental</small></div>\\n',
            'https://jobs.lever.co/aledade/1',
        )
        expect(htmlToMarkdown(html)).toBe('$124,000 a year\n**Benefits**\nDental')
    })

    it('is kept inside text, where it may be meant', () => {
        const html = descriptionHtml(
            '<p>Split on \\n and C:\\new</p><p>\\n is a newline</p><b>a</b>\\n<b>b</b>',
            'https://jobs.lever.co/aledade/1',
        )
        expect(html).toContain('Split on \\n and C:\\new')
        expect(html).toContain('\\n is a newline')
        expect(html).toContain('<b>a</b>\\n<b>b</b>')
    })
})
