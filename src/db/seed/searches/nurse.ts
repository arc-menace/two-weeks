import {
    benefit,
    differential,
    hourly,
    match,
    pto,
    relocation,
    signOn,
    stipend,
    weekly,
    yearly,
} from '../pay'
import type { SeedSearch } from '../types'

export const nurse: SeedSearch = {
    name: 'Nurse',
    icon: 'gear',
    rounds: [
        ['Recruiter Screening', 'Call with the nurse recruiter'],
        ['Interview', 'Interview with the unit manager'],
        ['Interview', 'Peer interview with the unit'],
        ['Interview', 'Shadow shift'],
    ],
    listings: [
        {
            track: 'saved',
            jobTitle: 'Clinical Nurse II, Cardiovascular ICU',
            company: 'stanfordHealth',
            description:
                '## Position summary\n' +
                'The Cardiovascular ICU cares for patients after open-heart surgery, LVAD placement ' +
                'and heart transplant. The Clinical Nurse II delivers and coordinates care for ' +
                'critically ill adults.\n\n' +
                '## Required qualifications\n' +
                '- Current California RN license\n' +
                '- BLS and ACLS (AHA)\n' +
                '- 1+ year of adult ICU experience\n\n' +
                '## Preferred\n' +
                '- CCRN, CSC or CMC certification\n' +
                '- Experience with CRRT, IABP and Impella\n\n' +
                '12-hour shifts, 36 hours a week, rotating days and nights. Pay range: ' +
                '$78.38 – $104.95 per hour.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Palo Alto, CA',
            skills: [
                { name: 'California RN license', years: null },
                { name: 'ACLS', years: null },
                { name: 'Adult ICU', years: 1 },
                { name: 'CCRN', years: null },
            ],
            compensation: hourly(78.38, 104.95, 36, differential('Night differential', 9.5)),
        },
        {
            track: 'saved',
            jobTitle: 'Registered Nurse, Emergency Department',
            company: 'clevelandClinic',
            description: null,
            estimate: hourly(38, 46, 36),
        },
        {
            track: 'applied',
            upcoming: true,
            jobTitle: 'Registered Nurse, Medical ICU (Nights)',
            company: 'northwestern',
            description:
                'Northwestern Memorial Hospital is seeking a night shift RN for our 24-bed Medical ' +
                'ICU, a Magnet-designated unit.\n\n' +
                '**Responsibilities**\n' +
                '- Assess, plan and evaluate care for critically ill patients\n' +
                '- Manage ventilated patients, titrate vasoactive drips\n' +
                '- Precept new graduates once oriented\n\n' +
                '**Qualifications**\n' +
                '- Illinois RN license, BSN required\n' +
                '- BLS and ACLS within 6 months of hire\n' +
                '- 2 years of ICU experience preferred\n\n' +
                'Three 12-hour night shifts a week. $44.39 – $69.06/hr plus night differential.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Chicago, IL',
            skills: [
                { name: 'Illinois RN license', years: null },
                { name: 'BSN', years: null },
                { name: 'ICU', years: 2 },
                { name: 'ACLS', years: null },
            ],
            compensation: hourly(
                44.39,
                69.06,
                36,
                differential('Night differential', 5),
                benefit('health'),
                benefit('tuition'),
            ),
        },
        {
            track: 'applied',
            jobTitle: 'RN Case Manager, Telephonic',
            company: 'optum',
            description:
                'Make a difference for members with complex conditions, from home. Telephonic case ' +
                'managers coordinate care after hospital discharge and help members stay out of the ' +
                'hospital.\n\n' +
                '**What you will do**\n' +
                '- Assess members by phone and build care plans\n' +
                '- Coordinate with providers, pharmacies and community resources\n' +
                '- Document in our care management system\n\n' +
                '**Required**\n' +
                '- Active, unrestricted RN license and the ability to obtain multi-state licensure\n' +
                '- 3+ years of clinical experience\n\n' +
                'This is a remote position, Monday to Friday, 8:00 am – 5:00 pm in your time zone. ' +
                'Salary: $71,200 – $127,200.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'remote',
            location: 'Remote, US',
            skills: [
                { name: 'RN license', years: null },
                { name: 'Case management', years: null },
                { name: 'Clinical experience', years: 3 },
            ],
            compensation: yearly(71200, 127200, match(6), benefit('health'), pto(22)),
        },
        {
            track: 'rejected',
            jobTitle: 'Staff Nurse, Labor & Delivery',
            company: 'cedarsSinai',
            description:
                'Cedars-Sinai is looking for an experienced Labor & Delivery nurse to join one of the ' +
                'busiest birth centers in Los Angeles.\n\n' +
                '- Care for antepartum, intrapartum and immediate postpartum patients\n' +
                '- Circulate cesarean sections\n' +
                '- Respond to obstetric emergencies with the team\n\n' +
                'Requirements: California RN license, BLS, NRP and AWHONN fetal monitoring; 2 years ' +
                'of recent L&D experience. Pay range: $56.69 – $90.71 per hour.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Los Angeles, CA',
            skills: [
                { name: 'Labor & Delivery', years: 2 },
                { name: 'NRP', years: null },
                { name: 'Fetal monitoring', years: null },
            ],
            compensation: hourly(56.69, 90.71, 36),
        },
        {
            track: 'rejected',
            jobTitle: 'Registered Nurse, Pediatric ICU',
            company: 'texasChildrens',
            description:
                "Texas Children's PICU is one of the largest in the country. We are hiring " +
                'experienced critical care nurses for days and nights.\n\n' +
                '- Care for critically ill infants, children and adolescents\n' +
                '- Work alongside a multidisciplinary team in a Level I pediatric trauma center\n\n' +
                'Requirements: Texas or compact RN license, PALS, and 1+ year of ICU experience ' +
                '(pediatric preferred).',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Houston, TX',
            skills: [
                { name: 'PALS', years: null },
                { name: 'Pediatric ICU', years: 1 },
            ],
            estimate: hourly(40, 52, 36),
        },
        {
            track: 'ghosted',
            jobTitle: 'Registered Nurse, Med/Surg',
            company: 'hca',
            description:
                'Medical City Dallas is hiring Med/Surg RNs. **$10,000 sign-on bonus** for ' +
                'experienced nurses.\n\n' +
                '**What you will do**\n' +
                '- Care for a 5–6 patient assignment on a 36-bed unit\n' +
                '- Educate patients and families for discharge\n\n' +
                '**What you need**\n' +
                '- Texas or compact RN license\n' +
                '- BLS; 1 year of acute care experience preferred\n\n' +
                '$36.00 – $48.50 per hour based on experience.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Dallas, TX',
            skills: [
                { name: 'Med/Surg', years: 1 },
                { name: 'BLS', years: null },
            ],
            compensation: hourly(36, 48.5, 36, signOn(10000), benefit('health')),
        },
        {
            track: 'ghosted',
            jobTitle: 'Registered Nurse, Float Pool (Per Diem)',
            company: 'providence',
            description:
                'Providence Portland Medical Center is looking for per diem RNs for our float pool. ' +
                'Float across Med/Surg, Telemetry and Step-Down.\n\n' +
                '- Minimum of two shifts a month, one weekend\n' +
                '- Premium per diem rate, no benefits\n\n' +
                'Requires an Oregon RN license, BLS and ACLS, and 2 years of acute care experience. ' +
                'Pay: $55.29 – $78.12 per hour.',
            employmentType: 'perDiem',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            location: 'Portland, OR',
            skills: [
                { name: 'Oregon RN license', years: null },
                { name: 'Telemetry', years: null },
                { name: 'Acute care', years: 2 },
            ],
            compensation: hourly(55.29, 78.12, 8),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Home Infusion Nurse',
            company: 'cvs',
            description:
                'Coram, a CVS Health company, provides home infusion therapy. As a field nurse you ' +
                'will visit patients at home to start and manage IV therapies.\n\n' +
                '- Place and maintain PICC and peripheral IVs\n' +
                '- Teach patients and caregivers to manage infusions\n' +
                '- Drive to visits within your territory; mileage reimbursed\n\n' +
                'Requirements: active RN license, 2+ years of acute care, strong IV skills. ' +
                '$40.00 – $52.00 per hour.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            location: 'Phoenix, AZ',
            skills: [
                { name: 'IV therapy', years: 2 },
                { name: 'PICC care', years: null },
            ],
            compensation: hourly(40, 52, 40, benefit('health'), match(5)),
        },
        {
            track: 'interviewGhosted',
            jobTitle: 'Registered Nurse, PACU',
            company: 'intermountain',
            description:
                'Intermountain Medical Center PACU is hiring an experienced RN to recover adult ' +
                'surgical patients.\n\n' +
                '- Phase I and Phase II recovery\n' +
                '- Some call required, including weekends and holidays\n\n' +
                'Utah or compact RN license, BLS, ACLS and PALS required. One year of PACU or ICU ' +
                'experience. $38.17 – $58.27 per hour.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 4,
            location: 'Murray, UT',
            skills: [
                { name: 'PACU', years: 1 },
                { name: 'ACLS', years: null },
                { name: 'PALS', years: null },
            ],
            compensation: hourly(38.17, 58.27, 36, benefit('health')),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Clinical Nurse, Surgical ICU',
            company: 'hopkins',
            description:
                'The Johns Hopkins Hospital Surgical ICU cares for patients after complex general, ' +
                'vascular and transplant surgery.\n\n' +
                '**Qualifications**\n' +
                '- Maryland or compact RN license\n' +
                '- BSN required\n' +
                '- 1 year of adult critical care experience\n\n' +
                'Eligible for a **$15,000 sign-on bonus**. Pay range: $43.50 – $66.40 per hour.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Baltimore, MD',
            skills: [
                { name: 'Adult ICU', years: 1 },
                { name: 'BSN', years: null },
            ],
            compensation: hourly(43.5, 66.4, 36, signOn(15000), benefit('tuition')),
        },
        {
            track: 'interviewRejected',
            jobTitle: 'Registered Nurse, Telemetry',
            company: 'nyuLangone',
            description:
                'NYU Langone Health is seeking RNs for our cardiac telemetry unit at Tisch Hospital.\n\n' +
                '- Monitor and interpret cardiac rhythms\n' +
                '- Care for patients post-cardiac catheterization and ablation\n\n' +
                'Requirements: New York State RN license, BSN, BLS and ACLS; 1 year of telemetry ' +
                'experience. Salary: $117,000 – $151,000 a year.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'New York, NY',
            skills: [
                { name: 'Telemetry', years: 1 },
                { name: 'ACLS', years: null },
            ],
            compensation: yearly(117000, 151000, benefit('health'), benefit('tuition')),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Clinical Nurse II, Med/Surg',
            company: 'kaiser',
            description:
                'Kaiser Permanente Oakland Medical Center is hiring a Clinical Nurse II for adult ' +
                'Med/Surg. Union position (CNA).\n\n' +
                '**Essential responsibilities**\n' +
                '- Provide direct patient care using the nursing process\n' +
                '- Act as charge nurse as assigned\n\n' +
                '**Basic qualifications**\n' +
                '- 1 year of RN experience in an acute care setting\n' +
                '- California RN license, BLS\n\n' +
                'Hourly range: $78.50 – $95.20. Pension and full benefits.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Oakland, CA',
            skills: [
                { name: 'California RN license', years: null },
                { name: 'Acute care', years: 1 },
            ],
            compensation: hourly(78.5, 95.2, 36, benefit('health'), benefit('dental'), pto(25)),
        },
        {
            track: 'interviewsRejected',
            jobTitle: 'Travel RN, ICU (13 weeks)',
            company: null,
            hirer: 'amn',
            rounds: [
                ['Recruiter Screening', 'Call with the AMN recruiter'],
                ['Interview', 'Phone interview with the facility manager'],
            ],
            description:
                'ICU travel contract at a Level I trauma center in Seattle.\n\n' +
                '- 13 weeks, 3x12 nights\n' +
                '- Start date flexible\n' +
                '- 2 years of recent ICU experience required, CCRN preferred\n\n' +
                'Estimated weekly gross: **$2,650**, including housing and M&I stipends.',
            employmentType: 'fullTime',
            engagementType: 'contract',
            contractLengthMonths: 3,
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Seattle, WA',
            skills: [
                { name: 'ICU', years: 2 },
                { name: 'CCRN', years: null },
            ],
            compensation: weekly(2650, 36, stipend('Housing stipend', 1400, 'week')),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Registered Nurse, Neuroscience ICU',
            company: 'mayo',
            description:
                'Mayo Clinic in Rochester is hiring for the Neuroscience ICU at Saint Marys Campus.\n\n' +
                '- Care for patients with stroke, brain injury and after neurosurgery\n' +
                '- Monitor ICP and EVDs\n' +
                '- 12-hour rotating shifts\n\n' +
                'Requires a Minnesota or compact RN license and a BSN. New grads with a strong ' +
                'ICU practicum considered. $41.81 – $62.59 per hour.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Rochester, MN',
            skills: [
                { name: 'Neuro ICU', years: null },
                { name: 'BSN', years: null },
            ],
            compensation: hourly(41.81, 62.59, 36, relocation(5000), benefit('health')),
        },
        {
            track: 'interviewsGhosted',
            jobTitle: 'Registered Nurse, Cardiac Step-Down',
            company: 'clevelandClinic',
            description:
                'The Heart, Vascular & Thoracic Institute at Cleveland Clinic main campus is hiring ' +
                'RNs for cardiac step-down.\n\n' +
                '- Care for patients after cardiac surgery and interventional procedures\n' +
                '- Titrate drips per protocol\n\n' +
                'Ohio RN license, BLS and ACLS. One year of telemetry or step-down experience. ' +
                '$36.80 – $55.20 per hour.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Cleveland, OH',
            skills: [
                { name: 'Telemetry', years: 1 },
                { name: 'ACLS', years: null },
            ],
            compensation: hourly(36.8, 55.2, 36),
        },
        {
            track: 'offer',
            favorite: true,
            jobTitle: 'Registered Nurse, Cardiac ICU (Nights)',
            company: 'mayo',
            description:
                '## Why Mayo Clinic\n' +
                'Mayo Clinic Hospital in Phoenix is growing its Cardiac ICU. Join a team known for ' +
                'teamwork and shared decision-making.\n\n' +
                '## Responsibilities\n' +
                '- Care for patients after cardiac surgery, TAVR and transplant\n' +
                '- Manage IABP, Impella and CRRT\n' +
                '- Participate in unit-based practice council\n\n' +
                '## Qualifications\n' +
                '- Arizona or compact RN license, BSN\n' +
                '- 2 years of ICU experience; cardiac preferred\n' +
                '- BLS and ACLS\n\n' +
                '$43.20 – $64.80 per hour. Night differential. Sign-on bonus for experienced ICU RNs.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Phoenix, AZ',
            skills: [
                { name: 'Cardiac ICU', years: 2 },
                { name: 'BSN', years: null },
                { name: 'CRRT', years: null },
            ],
            compensation: hourly(43.2, 64.8, 36, differential('Night differential', 6)),
            offer: hourly(
                51.5,
                null,
                36,
                differential('Night differential', 6),
                signOn(15000),
                match(5),
                benefit('health'),
                pto(27),
            ),
            prosCons: [
                ['pro', 'Mayo name on the resume', 3],
                ['pro', 'Cardiac is what I want to specialize in', 4],
                ['con', 'Moving to Phoenix', 3],
            ],
        },
        {
            track: 'counter',
            favorite: true,
            jobTitle: 'Registered Nurse, Cardiac Step-Down (Days)',
            company: 'northwestern',
            description:
                'Bluhm Cardiovascular Institute at Northwestern Memorial is hiring day shift RNs for ' +
                'cardiac step-down.\n\n' +
                '**Responsibilities**\n' +
                '- Care for patients after cardiac procedures and heart failure exacerbations\n' +
                '- Collaborate with cardiology, pharmacy and case management\n\n' +
                '**Qualifications**\n' +
                '- Illinois RN license, BSN\n' +
                '- 1 year of telemetry or step-down experience\n\n' +
                'Three 12-hour day shifts. $44.39 – $69.06/hr.',
            employmentType: 'fullTime',
            engagementType: 'permanent',
            workplaceType: 'onsite',
            onsiteDaysPerWeek: 3,
            location: 'Chicago, IL',
            skills: [
                { name: 'Illinois RN license', years: null },
                { name: 'Telemetry', years: 1 },
            ],
            compensation: hourly(44.39, 69.06, 36),
            offer: hourly(
                48.25,
                null,
                36,
                signOn(7500),
                benefit('health'),
                benefit('tuition'),
                pto(24),
            ),
            counter: hourly(52, null, 36, signOn(10000)),
            counterTitle: 'Asked for a higher rate and sign-on',
            final: hourly(
                50,
                null,
                36,
                signOn(10000),
                benefit('health'),
                benefit('tuition'),
                pto(24),
            ),
            prosCons: [
                ['pro', 'Days, no nights', 4],
                ['pro', 'Stay in Chicago', 3],
            ],
        },
    ],
    contacts: [
        {
            firstName: 'Tasha',
            lastName: 'Greene',
            jobTitle: 'Nurse Recruiter',
            company: 'mayo',
            notes: 'Handles ICU hiring for the Phoenix campus. Text is fastest.',
            preferredContactMethod: 'text',
        },
        {
            firstName: 'Luis',
            lastName: 'Ortega',
            jobTitle: 'Nurse Manager, Cardiac Step-Down',
            company: 'northwestern',
            notes: 'Would be my manager. Came up on the rate and matched the sign-on ask.',
            preferredContactMethod: 'phone',
        },
    ],
}
