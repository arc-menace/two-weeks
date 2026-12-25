// Invented companies for marketing captures of the app. Real names and logos in them read as
// endorsements. Every url is on the reserved .example domain, so a logo or profile lookup can
// never reach a real site.
import type { SeedCompany } from '../companies'

function company(
    name: string,
    host: string,
    reviewsRating: number | null,
): SeedCompany & { url: string } {
    return {
        name,
        url: `https://${host}.example`,
        careersUrl: `https://${host}.example/careers`,
        phone: null,
        reviewsUrl: null,
        reviewsRating,
        description: null,
    }
}

export const MARKETING_COMPANIES = {
    quillmark: company('Quillmark', 'quillmark', 42),
    tidewell: company('Tidewell Health', 'tidewellhealth', 39),
    cobaltine: company('Cobaltine', 'cobaltine', 41),
    larchmere: company('Larchmere Labs', 'larchmerelabs', 44),
    parcelwise: company('Parcelwise', 'parcelwise', 37),
    brindlebot: company('Brindlebot Robotics', 'brindlebot', 40),
    fennwick: company('Fennwick Analytics', 'fennwick', 38),
    kitepay: company('Kitepay', 'kitepay', 43),
    wrenfold: company('Wrenfold', 'wrenfold', 35),
    emberly: company('Emberly Games', 'emberlygames', 41),
}

export type MarketingCompanyKey = keyof typeof MARKETING_COMPANIES
