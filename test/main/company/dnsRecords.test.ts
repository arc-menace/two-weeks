// dnsProfile's pattern tables. Each row pairs a record that names the vendor with one that only a
// loosened pattern would read as it: a vendor's domain inside an attacker's, or its prefix mid-record.
import { describe, expect, it } from 'vitest'
import { dnsProfile } from '../../../src/main/company/dnsRecords'

const mailHost = (exchange: string) =>
    dnsProfile([{ exchange, priority: 10 }], [])?.emailProvider ?? null
const services = (...txt: string[]) => dnsProfile([], txt)?.services ?? []

describe('mail host', () => {
    it.each([
        ['aspmx.l.google.com', 'mx.google.com.attacker.net', 'Google Workspace'],
        ['alt1.aspmx.l.googlemail.com', 'mx.notgoogle.com', 'Google Workspace'],
        ['acme-com.mail.protection.outlook.com.', 'outlook.com.attacker.net', 'Microsoft 365'],
        ['mx1.office365.us', 'mx.office365.us.example.org', 'Microsoft 365'],
        ['mx0a-001.pphosted.com', 'pphosted.com.example.org', 'Proofpoint'],
        ['mxa-001.ppe-hosted.com', 'ppe-hosted.com.example.org', 'Proofpoint'],
        ['us-smtp-inbound-1.mimecast.com', 'notmimecast.com', 'Mimecast'],
        ['d1.mx.barracudanetworks.com', 'barracudanetworks.com.example.org', 'Barracuda'],
        ['mx1.acme.iphmx.com', 'iphmx.com.example.org', 'Cisco Secure Email'],
        ['mx.zoho.eu', 'mx.zoho.eu.example.org', 'Zoho Mail'],
        ['in1-smtp.messagingengine.com', 'messagingengine.com.example.org', 'Fastmail'],
        ['mail.protonmail.ch', 'protonmail.ch.example.org', 'Proton Mail'],
        ['mx1.secureserver.net', 'mysecureserver.net', 'GoDaddy'],
        ['inbound-smtp.us-east-1.amazonaws.com', 'amazonaws.com.example.org', 'Amazon SES'],
    ])('reads %s as %s, and not %s', (host, lookalike, name) => {
        expect(mailHost(host)).toBe(name)
        expect(mailHost(lookalike)).toBeNull()
    })
})

describe('TXT verification records', () => {
    it.each([
        ['MS=ms12345678', 'Microsoft 365'],
        ['atlassian-domain-verification=abc', 'Atlassian'],
        ['docusign=1234', 'DocuSign'],
        ['adobe-idp-site-verification=abc', 'Adobe'],
        ['adobe-sign-verification=abc', 'Adobe'],
        ['apple-domain-verification=abc', 'Apple Business'],
        ['facebook-domain-verification=abc', 'Meta'],
        ['stripe-verification=abc', 'Stripe'],
        ['zoom_verify_abc', 'Zoom'],
        ['miro-verification=abc', 'Miro'],
        ['dropbox-domain-verification=abc', 'Dropbox'],
        ['box-domain-verification=abc', 'Box'],
        ['onetrust-domain-verification=abc', 'OneTrust'],
        ['knowbe4-site-verification=abc', 'KnowBe4'],
        ['1password-site-verification=abc', '1Password'],
        ['cisco-ci-domain-verification=abc', 'Cisco Webex'],
        ['WebexDomainVerification.ABC=abc', 'Cisco Webex'],
        ['slack-domain-verification=abc', 'Slack'],
        ['notion-domain-verification=abc', 'Notion'],
        ['figma-domain-verification=abc', 'Figma'],
        ['canva-site-verification=abc', 'Canva'],
        ['airtable-verification=abc', 'Airtable'],
        ['mongodb-site-verification=abc', 'MongoDB Atlas'],
        ['postman-domain-verification=abc', 'Postman'],
        ['twilio-domain-verification=abc', 'Twilio'],
        ['segment-site-verification=abc', 'Segment'],
        ['hubspot-developer-verification=abc', 'HubSpot'],
        ['smartsheet-site-validation=abc', 'Smartsheet'],
        ['workplace-domain-verification=abc', 'Workplace from Meta'],
        ['logmein-verification-code=abc', 'GoTo'],
        ['citrix-verification-code=abc', 'Citrix'],
        ['amazonses:abc', 'Amazon SES'],
        ['openai-domain-verification=dv-abc', 'OpenAI'],
        ['anthropic-domain-verification-abc=xyz', 'Anthropic'],
        ['cursor-domain-verification-abc=xyz', 'Cursor'],
        ['github-verification=abc', 'GitHub'],
        ['gitlab-pages-verification-code=abc', 'GitLab'],
    ])('reads %s as %s, and not with the prefix mid-record', (record, name) => {
        expect(services(record)).toEqual([name])
        expect(services(`x-${record}`)).toEqual([])
    })
})

describe('SPF includes', () => {
    const spf = (...domains: string[]) =>
        `v=spf1 ${domains.map((d) => `include:${d}`).join(' ')} ~all`

    it.each([
        ['_spf.google.com', 'x_spf.google.com', 'Google Workspace'],
        ['spf.protection.outlook.com', 'nospf.protection.outlook.com', 'Microsoft 365'],
        ['_spf.salesforce.com', 'x._spf.salesforce.com', 'Salesforce'],
        ['u123.wl.sendgrid.net', 'notsendgrid.net', 'SendGrid'],
        ['mailgun.org', 'notmailgun.org', 'Mailgun'],
        ['servers.mcsv.net', 'myservers.mcsv.net', 'Mailchimp'],
        ['spf.mandrillapp.com', 'x.spf.mandrillapp.com', 'Mailchimp Transactional'],
        ['amazonses.com', 'notamazonses.com', 'Amazon SES'],
        ['mail.zendesk.com', 'email.zendesk.com', 'Zendesk'],
        ['mktomail.com', 'notmktomail.com', 'Marketo'],
        ['123.spf03.hubspotemail.net', 'nothubspotemail.net', 'HubSpot'],
        ['email.freshdesk.com', 'myfreshdesk.com', 'Freshdesk'],
        ['helpscoutemail.com', 'nothelpscoutemail.com', 'Help Scout'],
        ['_spf.intercom.io', 'notintercom.io', 'Intercom'],
        ['_spf.atlassian.net', 'x_spf.atlassian.net', 'Atlassian'],
        ['sparkpostmail.com', 'notsparkpostmail.com', 'SparkPost'],
        ['spf.mtasv.net', 'x.spf.mtasv.net', 'Postmark'],
        ['customer.io', 'mycustomer.io', 'Customer.io'],
        ['_spf.docusign.net', 'x_spf.docusign.net', 'DocuSign'],
        ['_spf.docusign.com', 'x._spf.docusign.com', 'DocuSign'],
        ['mg-spf.greenhouse.io', 'notgreenhouse.io', 'Greenhouse'],
        ['mail.lever.co', 'clever.co', 'Lever'],
    ])('reads include:%s, and not %s or a longer domain, as %s', (domain, nearMiss, name) => {
        expect(services(spf(domain))).toEqual([name])
        expect(services(spf(nearMiss))).toEqual([])
        expect(services(spf(`${domain}.example.org`))).toEqual([])
    })

    it('reads a redirect, and an include with a qualifier, capitals and a trailing dot', () => {
        expect(
            services('v=spf1 redirect=_spf.salesforce.com', 'v=spf1 +include:Mailgun.org. -all'),
        ).toEqual(['Mailgun', 'Salesforce'])
    })

    it('reads only include and redirect terms, not other mechanisms or a TXT record', () => {
        expect(services('v=spf1 a:mail.lever.co exists:sendgrid.net ~all')).toEqual([])
        expect(services('include:sendgrid.net')).toEqual([])
        expect(services('v=spf1 xinclude:sendgrid.net ~all')).toEqual([])
    })
})
