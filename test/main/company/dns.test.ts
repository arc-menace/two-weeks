// readDns: the mail host from MX, vendors from TXT verification records and SPF includes.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resolveMx, resolveTxt } from 'node:dns/promises'
import { readDns } from '../../../src/main/company/dns'

vi.mock('node:dns/promises', () => ({ resolveMx: vi.fn(), resolveTxt: vi.fn() }))
const mx = vi.mocked(resolveMx)
const txt = vi.mocked(resolveTxt)

beforeEach(() => {
    mx.mockReset().mockResolvedValue([])
    txt.mockReset().mockResolvedValue([])
})

describe('readDns', () => {
    it('names the mail host by the highest-priority MX', async () => {
        mx.mockResolvedValue([
            { exchange: 'backup.mimecast.com', priority: 20 },
            { exchange: 'acme-com.mail.protection.outlook.com.', priority: 10 },
        ])
        expect((await readDns('acme.com'))?.emailProvider).toBe('Microsoft 365')
    })

    it('reads an unknown mail host as null', async () => {
        mx.mockResolvedValue([{ exchange: 'mail.acme.com', priority: 10 }])
        expect(await readDns('acme.com')).toEqual({ emailProvider: null, services: [] })
    })

    it('names vendors from verification records and SPF includes, joining split records', async () => {
        txt.mockResolvedValue([
            ['atlassian-domain-verification=abc'],
            ['ZOOM_verify_xyz'],
            ['google-site-verification=generic'],
            ['v=spf1 include:_spf.google.com include:', 'sendgrid.net ~all'],
        ])
        expect((await readDns('acme.com'))?.services).toEqual([
            'Atlassian',
            'Google Workspace',
            'SendGrid',
            'Zoom',
        ])
    })

    it('does not list the mail host again as a service', async () => {
        mx.mockResolvedValue([{ exchange: 'aspmx.l.google.com', priority: 1 }])
        txt.mockResolvedValue([['v=spf1 include:_spf.google.com ~all']])
        expect(await readDns('acme.com')).toEqual({
            emailProvider: 'Google Workspace',
            services: [],
        })
    })

    it('reads a domain with no records, or none of a kind, as null', async () => {
        expect(await readDns('acme.com')).toBeNull()
        mx.mockRejectedValue(Object.assign(new Error('queryMx ENOTFOUND'), { code: 'ENOTFOUND' }))
        txt.mockRejectedValue(Object.assign(new Error('queryTxt ENODATA'), { code: 'ENODATA' }))
        expect(await readDns('acme.com')).toBeNull()
    })

    it.each(['ETIMEOUT', 'ECONNREFUSED', 'ESERVFAIL'])(
        'throws on a resolver failure (%s), so it is not stored as no records',
        async (code) => {
            txt.mockRejectedValue(Object.assign(new Error(`queryTxt ${code}`), { code }))
            await expect(readDns('acme.com')).rejects.toThrow(code)
        },
    )
})
