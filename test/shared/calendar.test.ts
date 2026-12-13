import { describe, expect, it } from 'vitest'
import { tm } from '../../src/i18n'
import {
    buildIcs,
    buildIcsCalendar,
    calendarEventFor,
    calendarEventOf,
    calendarLinkUrl,
    calendarTitle,
    customLinkProblem,
    customLinkUrl,
    escapeIcsText,
    foldIcsLine,
    icsFileName,
    type CalendarEvent,
    type CalendarEventSource,
} from '../../src/shared/calendar'

const CREATED = new Date(Date.UTC(2026, 9, 1, 12))

function source(
    status: Partial<CalendarEventSource['status']> = {},
    rest: Partial<Omit<CalendarEventSource, 'status'>> = {},
): CalendarEventSource {
    return {
        status: {
            id: 'step-1',
            status: 'Interview',
            title: null,
            eventDate: new Date(2026, 10, 17, 10, 0),
            eventHasTime: true,
            durationMinutes: 45,
            location: null,
            objectCreated: CREATED,
            objectUpdated: null,
            ...status,
        },
        jobTitle: 'Engineer',
        companyName: 'Acme',
        listingUrl: null,
        contacts: [],
        ...rest,
    }
}

function eventOf(...args: Parameters<typeof source>): CalendarEvent {
    const event = calendarEventOf(source(...args))
    if (!event) throw new Error('expected an event')
    return event
}

const TIMED: CalendarEvent = {
    uid: 'step-1@two-weeks.net',
    sequence: 7,
    title: 'Interview: Engineer at Acme',
    details: 'Listing: https://acme.example/job',
    location: 'Room 4, floor 2',
    url: 'https://acme.example/job',
    allDay: false,
    start: new Date(Date.UTC(2026, 10, 17, 15, 0)),
    end: new Date(Date.UTC(2026, 10, 17, 16, 0)),
}

const ALL_DAY: CalendarEvent = {
    ...TIMED,
    allDay: true,
    start: new Date(2026, 10, 17),
    end: new Date(2026, 10, 18),
}

describe('calendarTitle', () => {
    it('names the job and company when both are known', () => {
        expect(calendarTitle('Interview', 'Engineer', 'Acme')).toBe('Interview: Engineer at Acme')
    })
    it('leaves out a missing company', () => {
        expect(calendarTitle('Interview', 'Engineer', null)).toBe('Interview: Engineer')
    })
    it('leaves out a blank job title', () => {
        expect(calendarTitle('Interview', '  ', 'Acme')).toBe('Interview at Acme')
    })
    it('is just the name with neither', () => {
        expect(calendarTitle('Interview', '', ' ')).toBe('Interview')
    })
})

describe('calendarEventOf', () => {
    it('is null for an undated step', () => {
        expect(calendarEventOf(source({ eventDate: null }))).toBeNull()
    })

    it('runs a timed step for its duration', () => {
        const event = eventOf()
        expect(event.allDay).toBe(false)
        expect(event.start).toEqual(new Date(2026, 10, 17, 10, 0))
        expect(event.end).toEqual(new Date(2026, 10, 17, 10, 45))
    })

    it('gives a timed step with no duration one hour', () => {
        expect(eventOf({ durationMinutes: null }).end).toEqual(new Date(2026, 10, 17, 11, 0))
    })

    it('makes a step without a time all-day, ending at the next local midnight', () => {
        const event = eventOf({ eventHasTime: false, eventDate: new Date(2026, 10, 17, 14, 30) })
        expect(event.allDay).toBe(true)
        expect(event.start).toEqual(new Date(2026, 10, 17))
        expect(event.end).toEqual(new Date(2026, 10, 18))
    })

    it('uses the step title over the status, and lists the status then', () => {
        const event = eventOf({ title: 'Panel with the CTO' })
        expect(event.title).toBe('Panel with the CTO: Engineer at Acme')
        expect(event.details).toBe('Status: Interview')
    })

    it('leaves the status out of the details when there is no title of its own', () => {
        expect(eventOf().details).toBe('')
    })

    it('lists the listing and contacts in the details', () => {
        const event = eventOf(
            {},
            {
                listingUrl: 'https://acme.example/job',
                contacts: [
                    {
                        name: 'Ada Byron',
                        role: 'Recruiter',
                        email: 'ada@acme.example',
                        phone: null,
                    },
                    { name: 'Bo Chen', role: null, email: null, phone: '555-0100' },
                ],
            },
        )
        expect(event.details).toBe(
            [
                'Listing: https://acme.example/job',
                '',
                'Contacts:',
                '- Ada Byron (Recruiter), ada@acme.example',
                '- Bo Chen, 555-0100',
            ].join('\n'),
        )
        expect(event.url).toBe('https://acme.example/job')
    })

    it('keeps only a web listing url, without newlines, for the URL property', () => {
        const url = (listingUrl: string) => eventOf({}, { listingUrl }).url
        expect(url('https://acme.example/job\r\nX-INJECTED:1')).toBe(
            'https://acme.example/jobX-INJECTED:1',
        )
        expect(url('acme.example/job')).toBe('https://acme.example/job')
        expect(url('javascript:alert(1)')).toBeNull()
    })

    it('trims the location and reads a blank one as none', () => {
        expect(eventOf({ location: '  Room 4 ' }).location).toBe('Room 4')
        expect(eventOf({ location: '   ' }).location).toBeNull()
    })

    it('takes the uid from the step id', () => {
        expect(eventOf().uid).toBe('step-1@two-weeks.net')
    })

    it('takes the sequence from the last edit, else creation, in seconds', () => {
        const edited = new Date(Date.UTC(2026, 9, 5, 8))
        expect(eventOf().sequence).toBe(CREATED.getTime() / 1000)
        expect(eventOf({ objectUpdated: edited }).sequence).toBe(edited.getTime() / 1000)
    })
})

describe('calendarEventFor', () => {
    const tracker = {
        jobListing: {
            jobTitle: 'Engineer',
            company: { name: 'Acme' } as never,
            jobListingUrl: null,
        },
        contacts: [
            { contactId: 'c1', role: 'Recruiter' },
            { contactId: 'gone', role: null },
        ],
    }
    const contacts = [
        { id: 'c1', firstName: 'Ada', lastName: 'Byron', email: null, phone: null },
        { id: 'c2', firstName: 'Not', lastName: 'Linked', email: null, phone: null },
    ]

    it('names linked contacts and skips links whose contact is missing', () => {
        const event = calendarEventFor(source().status, tracker, contacts)
        expect(event?.title).toBe('Interview: Engineer at Acme')
        expect(event?.details).toBe('Contacts:\n- Ada Byron (Recruiter)')
    })
})

describe('escapeIcsText', () => {
    it('escapes backslash, semicolon, comma and every newline form', () => {
        expect(escapeIcsText('a\\b;c,d\ne\r\nf\rg')).toBe('a\\\\b\\;c\\,d\\ne\\nf\\ng')
    })
})

describe('foldIcsLine', () => {
    const octets = (s: string) => new TextEncoder().encode(s).length

    it('leaves a line of 75 octets alone', () => {
        const line = 'x'.repeat(75)
        expect(foldIcsLine(line)).toBe(line)
    })

    it('folds longer lines to 75 octets, continuation lines starting with a space', () => {
        const folded = foldIcsLine('x'.repeat(200)).split('\r\n')
        expect(folded.length).toBe(3)
        for (const part of folded) expect(octets(part)).toBeLessThanOrEqual(75)
        expect(folded.slice(1).every((p) => p.startsWith(' '))).toBe(true)
        expect(folded.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe('x'.repeat(200))
    })

    it('never splits a multibyte character', () => {
        const line = 'é'.repeat(100)
        const parts = foldIcsLine(line).split('\r\n')
        for (const part of parts) expect(octets(part)).toBeLessThanOrEqual(75)
        expect(parts.map((p, i) => (i ? p.slice(1) : p)).join('')).toBe(line)
    })
})

describe('buildIcs', () => {
    const NOW = new Date(Date.UTC(2026, 10, 1, 9, 30, 5))

    it('writes a timed event in UTC with CRLF line ends', () => {
        const ics = buildIcs(TIMED, NOW)
        expect(ics.endsWith('\r\n')).toBe(true)
        expect(ics.split('\r\n').slice(0, -1)).toEqual([
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//two-weeks//two-weeks//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'BEGIN:VEVENT',
            'UID:step-1@two-weeks.net',
            'SEQUENCE:7',
            'DTSTAMP:20261101T093005Z',
            'DTSTART:20261117T150000Z',
            'DTEND:20261117T160000Z',
            'SUMMARY:Interview: Engineer at Acme',
            'DESCRIPTION:Listing: https://acme.example/job',
            'LOCATION:Room 4\\, floor 2',
            'URL:https://acme.example/job',
            'END:VEVENT',
            'END:VCALENDAR',
        ])
    })

    it('writes an all-day event as local dates', () => {
        const ics = buildIcs(ALL_DAY, NOW)
        expect(ics).toContain('\r\nDTSTART;VALUE=DATE:20261117\r\n')
        expect(ics).toContain('\r\nDTEND;VALUE=DATE:20261118\r\n')
    })

    it('leaves out an empty description, location and url', () => {
        const ics = buildIcs({ ...TIMED, details: '', location: null, url: null }, NOW)
        expect(ics).not.toMatch(/DESCRIPTION|LOCATION|URL:/)
    })

    it('folds a long description', () => {
        const ics = buildIcs({ ...TIMED, details: 'word '.repeat(40) }, NOW)
        for (const line of ics.split('\r\n')) expect(line.length).toBeLessThanOrEqual(75)
        expect(ics.replace(/\r\n /g, '')).toContain(`DESCRIPTION:${'word '.repeat(40)}`)
    })
})

describe('buildIcsCalendar', () => {
    const NOW = new Date(Date.UTC(2026, 10, 1, 9, 30, 5))
    const second: CalendarEvent = { ...ALL_DAY, uid: 'step-2@two-weeks.net', sequence: 9 }

    it('wraps every event in one calendar, each with its own UID and SEQUENCE (sc-424)', () => {
        const lines = buildIcsCalendar([TIMED, second], NOW).split('\r\n')
        expect(lines.filter((l) => l === 'BEGIN:VCALENDAR')).toHaveLength(1)
        expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(2)
        expect(lines.filter((l) => /^(UID|SEQUENCE):/.test(l))).toEqual([
            'UID:step-1@two-weeks.net',
            'SEQUENCE:7',
            'UID:step-2@two-weeks.net',
            'SEQUENCE:9',
        ])
        expect(lines.at(-2)).toBe('END:VCALENDAR')
    })

    it('is what buildIcs writes for one event', () => {
        expect(buildIcsCalendar([TIMED], NOW)).toBe(buildIcs(TIMED, NOW))
    })
})

describe('calendarLinkUrl', () => {
    const params = (url: string) => Object.fromEntries(new URL(url).searchParams)

    it('builds a Google Calendar link for a timed event', () => {
        const url = calendarLinkUrl('google', TIMED, null)!
        expect(url.startsWith('https://calendar.google.com/calendar/render?')).toBe(true)
        expect(params(url)).toEqual({
            action: 'TEMPLATE',
            text: 'Interview: Engineer at Acme',
            dates: '20261117T150000Z/20261117T160000Z',
            details: 'Listing: https://acme.example/job',
            location: 'Room 4, floor 2',
        })
    })

    it('gives Google an all-day event as dates, the end exclusive', () => {
        expect(params(calendarLinkUrl('google', ALL_DAY, null)!).dates).toBe('20261117/20261118')
    })

    it('encodes spaces as %20, not +', () => {
        expect(calendarLinkUrl('google', TIMED, null)).toContain('Interview%3A%20Engineer')
    })

    it('builds Outlook.com and Office 365 compose links', () => {
        const live = calendarLinkUrl('outlook', TIMED, null)!
        const office = calendarLinkUrl('office365', TIMED, null)!
        expect(live.startsWith('https://outlook.live.com/calendar/0/deeplink/compose?')).toBe(true)
        expect(office.startsWith('https://outlook.office.com/calendar/0/deeplink/compose?')).toBe(
            true,
        )
        expect(params(live)).toEqual({
            path: '/calendar/action/compose',
            rru: 'addevent',
            subject: 'Interview: Engineer at Acme',
            startdt: '2026-11-17T15:00:00Z',
            enddt: '2026-11-17T16:00:00Z',
            allday: 'false',
            body: 'Listing: https://acme.example/job',
            location: 'Room 4, floor 2',
        })
    })

    it('gives Outlook an all-day event as dates with allday', () => {
        const p = params(calendarLinkUrl('outlook', ALL_DAY, null)!)
        expect(p).toMatchObject({ startdt: '2026-11-17', enddt: '2026-11-18', allday: 'true' })
    })

    it('is null for a custom target with no link', () => {
        expect(calendarLinkUrl('custom', TIMED, null)).toBeNull()
    })
})

describe('customLinkUrl', () => {
    it('fills every placeholder, URL-encoded', () => {
        const template =
            'https://cal.example/new?t={title}&d={details}&l={location}&s={start}&e={end}' +
            '&sc={startCompact}&ec={endCompact}&a={allDay}'
        const url = new URL(customLinkUrl(template, TIMED)!)
        expect(Object.fromEntries(url.searchParams)).toEqual({
            t: 'Interview: Engineer at Acme',
            d: 'Listing: https://acme.example/job',
            l: 'Room 4, floor 2',
            s: '2026-11-17T15:00:00Z',
            e: '2026-11-17T16:00:00Z',
            sc: '20261117T150000Z',
            ec: '20261117T160000Z',
            a: 'false',
        })
        expect(customLinkUrl(template, TIMED)).toContain('Room%204%2C%20floor%202')
    })

    it('gives an all-day event local days, the end the day after', () => {
        expect(
            customLinkUrl('https://cal.example/?s={startDate}&e={endDate}&a={allDay}', ALL_DAY),
        ).toBe('https://cal.example/?s=2026-11-17&e=2026-11-18&a=true')
    })

    it('fills an empty location with nothing', () => {
        expect(
            customLinkUrl('https://cal.example/?l={location}', { ...TIMED, location: null }),
        ).toBe('https://cal.example/?l=')
    })

    it('is null when the result is not an http(s) link', () => {
        expect(customLinkUrl('javascript:alert({title})', TIMED)).toBeNull()
        expect(
            customLinkUrl('{location}', { ...TIMED, location: 'https://evil.example' }),
        ).toBeNull()
    })
})

describe('customLinkProblem', () => {
    const problemText = (template: string) => {
        const problem = customLinkProblem(template)
        return problem && tm(problem)
    }

    it('passes a valid template', () => {
        expect(problemText('https://cal.example/new?t={title}&s={startCompact}')).toBeNull()
    })
    it('asks for a link when blank', () => {
        expect(problemText('  ')).toBe('Enter a link.')
    })
    it('names an unknown placeholder', () => {
        expect(problemText('https://cal.example/?t={name}')).toBe("{name} isn't a placeholder.")
    })
    it('refuses another scheme', () => {
        expect(problemText('file:///etc/passwd')).toBe(
            'The link must start with http:// or https://.',
        )
        expect(problemText('cal.example/new')).toBe('The link must start with http:// or https://.')
    })
    it('refuses a very long link', () => {
        expect(problemText(`https://cal.example/?q=${'x'.repeat(2000)}`)).toBe(
            'The link is too long.',
        )
    })
})

describe('icsFileName', () => {
    it('replaces characters no OS allows and collapses spaces', () => {
        expect(icsFileName({ ...TIMED, title: 'Call: A/B <test>?\n' })).toBe('Call A B test.ics')
    })
    it('falls back to "event" when nothing is left', () => {
        expect(icsFileName({ ...TIMED, title: '///' })).toBe('event.ics')
    })
    it('caps the length', () => {
        expect(icsFileName({ ...TIMED, title: 'x'.repeat(200) })).toBe(`${'x'.repeat(80)}.ics`)
    })
    it('caps by character, never splitting an emoji', () => {
        const name = icsFileName({ ...TIMED, title: `${'x'.repeat(79)}${'\u{1F680}'.repeat(3)}` })
        expect(name).toBe(`${'x'.repeat(79)}\u{1F680}.ics`)
    })
})
