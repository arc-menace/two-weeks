// Real companies, shared by every search so one employer can show up in more
// than one (Stripe hires engineers and lawyers). `careersUrl` is what each
// listing links to: postings go stale, a careers page does not. Ratings are
// rough Glassdoor figures in tenths of a star.
import type { NewCompany } from '../../models'

export type SeedCompany = NewCompany & { careersUrl: string }

function company(name: string, url: string, careersUrl: string, reviewsRating: number | null) {
    return {
        name,
        url,
        careersUrl,
        phone: null,
        reviewsUrl: null,
        reviewsRating,
        description: null,
    } satisfies SeedCompany
}

export const COMPANIES = {
    // Tech
    stripe: company('Stripe', 'https://stripe.com', 'https://stripe.com/jobs', 39),
    shopify: company('Shopify', 'https://www.shopify.com', 'https://www.shopify.com/careers', 38),
    datadog: company('Datadog', 'https://www.datadoghq.com', 'https://careers.datadoghq.com', 41),
    cloudflare: company(
        'Cloudflare',
        'https://www.cloudflare.com',
        'https://www.cloudflare.com/careers/',
        38,
    ),
    gitlab: company('GitLab', 'https://about.gitlab.com', 'https://about.gitlab.com/jobs/', 41),
    atlassian: company(
        'Atlassian',
        'https://www.atlassian.com',
        'https://www.atlassian.com/company/careers',
        42,
    ),
    duolingo: company('Duolingo', 'https://www.duolingo.com', 'https://careers.duolingo.com', 43),
    figma: company('Figma', 'https://www.figma.com', 'https://www.figma.com/careers/', 42),
    vercel: company('Vercel', 'https://vercel.com', 'https://vercel.com/careers', 41),
    spotify: company('Spotify', 'https://www.spotify.com', 'https://www.lifeatspotify.com', 41),
    airbnb: company('Airbnb', 'https://www.airbnb.com', 'https://careers.airbnb.com', 41),
    capitalOne: company(
        'Capital One',
        'https://www.capitalone.com',
        'https://www.capitalonecareers.com',
        41,
    ),
    epic: company('Epic', 'https://www.epic.com', 'https://careers.epic.com', 36),
    microsoft: company(
        'Microsoft',
        'https://www.microsoft.com',
        'https://careers.microsoft.com',
        42,
    ),
    ramp: company('Ramp', 'https://ramp.com', 'https://ramp.com/careers', 43),
    notion: company('Notion', 'https://www.notion.com', 'https://www.notion.com/careers', 41),
    zillow: company('Zillow', 'https://www.zillow.com', 'https://www.zillow.com/careers/', 39),
    salesforce: company(
        'Salesforce',
        'https://www.salesforce.com',
        'https://careers.salesforce.com',
        41,
    ),
    hubspot: company('HubSpot', 'https://www.hubspot.com', 'https://www.hubspot.com/careers', 43),
    adobe: company('Adobe', 'https://www.adobe.com', 'https://careers.adobe.com', 42),
    canva: company('Canva', 'https://www.canva.com', 'https://www.lifeatcanva.com', 44),
    intuit: company('Intuit', 'https://www.intuit.com', 'https://jobs.intuit.com', 42),
    asana: company('Asana', 'https://asana.com', 'https://asana.com/jobs', 40),
    gusto: company('Gusto', 'https://gusto.com', 'https://gusto.com/about/careers', 42),

    // Consumer brands
    nike: company('Nike', 'https://www.nike.com', 'https://careers.nike.com', 40),
    patagonia: company(
        'Patagonia',
        'https://www.patagonia.com',
        'https://www.patagonia.com/careers/',
        40,
    ),
    peloton: company('Peloton', 'https://www.onepeloton.com', 'https://careers.onepeloton.com', 33),
    sephora: company('Sephora', 'https://www.sephora.com', 'https://jobs.sephora.com', 37),
    chobani: company('Chobani', 'https://www.chobani.com', 'https://careers.chobani.com', 36),
    rei: company('REI', 'https://www.rei.com', 'https://www.rei.jobs', 37),
    warbyParker: company(
        'Warby Parker',
        'https://www.warbyparker.com',
        'https://www.warbyparker.com/careers',
        38,
    ),
    starbucks: company(
        'Starbucks',
        'https://www.starbucks.com',
        'https://careers.starbucks.com',
        38,
    ),
    costco: company('Costco', 'https://www.costco.com', 'https://www.costco.com/jobs.html', 40),
    target: company('Target', 'https://www.target.com', 'https://corporate.target.com/careers', 35),

    // Agencies
    ogilvy: company('Ogilvy', 'https://www.ogilvy.com', 'https://www.ogilvy.com/careers', 37),
    wiedenKennedy: company('Wieden+Kennedy', 'https://www.wk.com', 'https://www.wk.com/jobs/', 39),

    // Healthcare
    mayo: company('Mayo Clinic', 'https://www.mayoclinic.org', 'https://jobs.mayoclinic.org', 40),
    clevelandClinic: company(
        'Cleveland Clinic',
        'https://my.clevelandclinic.org',
        'https://jobs.clevelandclinic.org',
        37,
    ),
    kaiser: company(
        'Kaiser Permanente',
        'https://www.kaiserpermanente.org',
        'https://www.kaiserpermanentejobs.org',
        38,
    ),
    hopkins: company(
        'Johns Hopkins Medicine',
        'https://www.hopkinsmedicine.org',
        'https://jobs.hopkinsmedicine.org',
        38,
    ),
    hca: company(
        'HCA Healthcare',
        'https://hcahealthcare.com',
        'https://careers.hcahealthcare.com',
        33,
    ),
    providence: company(
        'Providence',
        'https://www.providence.org',
        'https://www.providence.jobs',
        34,
    ),
    intermountain: company(
        'Intermountain Health',
        'https://intermountainhealthcare.org',
        'https://intermountainhealthcare.org/careers',
        37,
    ),
    nyuLangone: company(
        'NYU Langone Health',
        'https://nyulangone.org',
        'https://jobs.nyulangone.org',
        37,
    ),
    cedarsSinai: company(
        'Cedars-Sinai',
        'https://www.cedars-sinai.org',
        'https://jobs.cedars-sinai.edu',
        38,
    ),
    stanfordHealth: company(
        'Stanford Health Care',
        'https://stanfordhealthcare.org',
        'https://careers.stanfordhealthcare.org',
        38,
    ),
    northwestern: company('Northwestern Medicine', 'https://www.nm.org', 'https://jobs.nm.org', 37),
    texasChildrens: company(
        "Texas Children's Hospital",
        'https://www.texaschildrens.org',
        'https://www.texaschildrens.org/careers',
        39,
    ),
    optum: company('Optum', 'https://www.optum.com', 'https://careers.unitedhealthgroup.com', 35),
    cvs: company('CVS Health', 'https://www.cvshealth.com', 'https://jobs.cvshealth.com', 33),

    // Accounting
    deloitte: company(
        'Deloitte',
        'https://www.deloitte.com',
        'https://www.deloitte.com/us/en/careers.html',
        40,
    ),
    pwc: company('PwC', 'https://www.pwc.com', 'https://www.pwc.com/us/en/careers.html', 39),
    ey: company('EY', 'https://www.ey.com', 'https://www.ey.com/en_us/careers', 39),
    kpmg: company('KPMG', 'https://kpmg.com', 'https://www.kpmguscareers.com', 39),
    grantThornton: company(
        'Grant Thornton',
        'https://www.grantthornton.com',
        'https://www.grantthornton.com/careers',
        39,
    ),
    rsm: company('RSM US', 'https://rsmus.com', 'https://rsmus.com/careers.html', 39),
    bdo: company('BDO USA', 'https://www.bdo.com', 'https://www.bdo.com/careers', 38),
    bakerTilly: company(
        'Baker Tilly',
        'https://www.bakertilly.com',
        'https://www.bakertilly.com/careers',
        38,
    ),
    hrBlock: company('H&R Block', 'https://www.hrblock.com', 'https://careers.hrblock.com', 37),

    // Law
    kirkland: company(
        'Kirkland & Ellis',
        'https://www.kirkland.com',
        'https://www.kirkland.com/careers',
        41,
    ),
    latham: company('Latham & Watkins', 'https://www.lw.com', 'https://www.lwcareers.com/en/', 42),
    skadden: company('Skadden', 'https://www.skadden.com', 'https://www.skadden.com/careers', 40),
    cooley: company('Cooley', 'https://www.cooley.com', 'https://www.cooley.com/careers', 42),
    wsgr: company('Wilson Sonsini', 'https://www.wsgr.com', 'https://www.wsgr.com/en/careers/', 40),
    fenwick: company('Fenwick', 'https://www.fenwick.com', 'https://www.fenwick.com/careers', 41),
    orrick: company('Orrick', 'https://www.orrick.com', 'https://www.orrick.com/en/Careers', 41),
    dwt: company('Davis Wright Tremaine', 'https://www.dwt.com', 'https://www.dwt.com/careers', 40),
    goodwin: company(
        'Goodwin',
        'https://www.goodwinlaw.com',
        'https://www.goodwinlaw.com/en/careers',
        41,
    ),
    doj: company(
        'U.S. Department of Justice',
        'https://www.justice.gov',
        'https://www.justice.gov/careers',
        41,
    ),
    legalAid: company(
        'The Legal Aid Society',
        'https://legalaidnyc.org',
        'https://legalaidnyc.org/careers/',
        36,
    ),
    aclu: company('ACLU', 'https://www.aclu.org', 'https://www.aclu.org/careers', 38),

    // Staffing
    teksystems: company(
        'TEKsystems',
        'https://www.teksystems.com',
        'https://www.teksystems.com/en/careers',
        39,
    ),
    amn: company(
        'AMN Healthcare',
        'https://www.amnhealthcare.com',
        'https://www.amnhealthcare.com/careers/',
        36,
    ),
    aquent: company('Aquent', 'https://aquent.com', 'https://aquent.com/find-work', 40),
    robertHalf: company(
        'Robert Half',
        'https://www.roberthalf.com',
        'https://www.roberthalf.com/us/en/jobs',
        37,
    ),
    axiom: company('Axiom', 'https://www.axiomlaw.com', 'https://www.axiomlaw.com/careers', 39),
} satisfies Record<string, SeedCompany>

export type CompanyKey = keyof typeof COMPANIES
