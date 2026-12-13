// What a company's DNS says about the tools it pays for: MX names the mail host, and TXT
// verification records and SPF includes name SaaS vendors that asked to prove domain ownership.
// No node: the app resolves with node:dns, the site's lookup demo over DNS-over-HTTPS.
import type { DnsProfile } from '../../shared/companyProfile'

const MAIL_HOSTS: [RegExp, string][] = [
    [/\.google(mail)?\.com$/, 'Google Workspace'],
    [/\.outlook\.com$|\.office365\.(com|us)$/, 'Microsoft 365'],
    [/\.pphosted\.com$|\.ppe-hosted\.com$/, 'Proofpoint'],
    [/\.mimecast\.com$/, 'Mimecast'],
    [/\.barracudanetworks\.com$/, 'Barracuda'],
    [/\.iphmx\.com$/, 'Cisco Secure Email'],
    [/\.zoho\.(com|eu|in)$/, 'Zoho Mail'],
    [/\.messagingengine\.com$/, 'Fastmail'],
    [/\.protonmail\.ch$/, 'Proton Mail'],
    [/\.secureserver\.net$/, 'GoDaddy'],
    [/\.amazonaws\.com$/, 'Amazon SES'],
]

// Prefixes of TXT verification records. Only well-known, vendor-specific ones: a generic
// "verification" string names nothing.
const TXT_SERVICES: [RegExp, string][] = [
    [/^MS=/, 'Microsoft 365'],
    [/^atlassian-domain-verification=/, 'Atlassian'],
    [/^docusign=/, 'DocuSign'],
    [/^adobe-(idp-site|sign)-verification=/, 'Adobe'],
    [/^apple-domain-verification=/, 'Apple Business'],
    [/^facebook-domain-verification=/, 'Meta'],
    [/^stripe-verification=/, 'Stripe'],
    [/^ZOOM_verify_/i, 'Zoom'],
    [/^miro-verification=/, 'Miro'],
    [/^dropbox-domain-verification=/, 'Dropbox'],
    [/^box-domain-verification=/, 'Box'],
    [/^onetrust-domain-verification=/, 'OneTrust'],
    [/^knowbe4-site-verification=/, 'KnowBe4'],
    [/^1password-site-verification=/, '1Password'],
    [/^cisco-ci-domain-verification=/, 'Cisco Webex'],
    [/^webexdomainverification/i, 'Cisco Webex'],
    [/^slack-domain-verification=/, 'Slack'],
    [/^notion-domain-verification=/, 'Notion'],
    [/^figma-domain-verification=/, 'Figma'],
    [/^canva-site-verification=/, 'Canva'],
    [/^airtable-verification=/, 'Airtable'],
    [/^mongodb-site-verification=/, 'MongoDB Atlas'],
    [/^postman-domain-verification=/, 'Postman'],
    [/^twilio-domain-verification=/, 'Twilio'],
    [/^segment-site-verification=/, 'Segment'],
    [/^hubspot-developer-verification=/, 'HubSpot'],
    [/^smartsheet-site-validation=/, 'Smartsheet'],
    [/^workplace-domain-verification=/, 'Workplace from Meta'],
    [/^logmein-verification-code=/, 'GoTo'],
    [/^citrix-verification-code=/, 'Citrix'],
    [/^amazonses:/, 'Amazon SES'],
    [/^openai-domain-verification=/, 'OpenAI'],
    [/^anthropic-domain-verification/, 'Anthropic'],
    [/^cursor-domain-verification/, 'Cursor'],
    [/^github-verification=/, 'GitHub'],
    [/^gitlab-pages-verification-code=/, 'GitLab'],
]

// Matched per include or redirect domain, so a vendor's domain inside another one doesn't count.
const SPF_SERVICES: [RegExp, string][] = [
    [/^_spf\.google\.com$/, 'Google Workspace'],
    [/^spf\.protection\.outlook\.com$/, 'Microsoft 365'],
    [/^_spf\.salesforce\.com$/, 'Salesforce'],
    [/(?:^|\.)sendgrid\.net$/, 'SendGrid'],
    [/(?:^|\.)mailgun\.org$/, 'Mailgun'],
    [/^servers\.mcsv\.net$/, 'Mailchimp'],
    [/^spf\.mandrillapp\.com$/, 'Mailchimp Transactional'],
    [/(?:^|\.)amazonses\.com$/, 'Amazon SES'],
    [/^mail\.zendesk\.com$/, 'Zendesk'],
    [/(?:^|\.)mktomail\.com$/, 'Marketo'],
    [/(?:^|\.)hubspotemail\.net$/, 'HubSpot'],
    [/(?:^|\.)freshdesk\.com$/, 'Freshdesk'],
    [/(?:^|\.)helpscoutemail\.com$/, 'Help Scout'],
    [/(?:^|\.)intercom\.io$/, 'Intercom'],
    [/^_spf\.atlassian\.net$/, 'Atlassian'],
    [/(?:^|\.)sparkpostmail\.com$/, 'SparkPost'],
    [/^spf\.mtasv\.net$/, 'Postmark'],
    [/(?:^|\.)customer\.io$/, 'Customer.io'],
    [/^_spf\.docusign\.(net|com)$/, 'DocuSign'],
    [/(?:^|\.)greenhouse\.io$/, 'Greenhouse'],
    [/(?:^|\.)lever\.co$/, 'Lever'],
]

/** The domains an SPF record hands off to: its `include:` and `redirect=` terms. */
const spfDomains = (record: string) =>
    record
        .split(/\s+/)
        .flatMap((term) => term.match(/^[+?~-]?(?:include:|redirect=)(\S+)$/i)?.[1] ?? [])
        .map((domain) => domain.toLowerCase().replace(/\.$/, ''))

export type MxRecord = { exchange: string; priority: number }

/** `txt` is one string per record, its chunks already joined. Null with no records at all. */
export function dnsProfile(mx: MxRecord[], txt: string[]): DnsProfile | null {
    if (!mx.length && !txt.length) return null

    const primary = [...mx].sort((a, b) => a.priority - b.priority)
    const emailProvider =
        primary
            .map((record) => record.exchange.toLowerCase().replace(/\.$/, ''))
            .map((exchange) => MAIL_HOSTS.find(([pattern]) => pattern.test(`.${exchange}`))?.[1])
            .find(Boolean) ?? null

    const services = new Set<string>()
    for (const record of txt) {
        const [patterns, values] = record.startsWith('v=spf1')
            ? [SPF_SERVICES, spfDomains(record)]
            : [TXT_SERVICES, [record]]
        for (const [pattern, name] of patterns)
            if (values.some((value) => pattern.test(value))) services.add(name)
    }
    if (emailProvider) services.delete(emailProvider)

    return { emailProvider, services: [...services].sort() }
}
