Reply with exactly one block and nothing else: no reasoning, notes or explanation before or after it.

<listing>
{
  "jobTitle": "the role's title, as the listing writes it",
  "companyName": "the hiring company, not the job board",
  "companyUrl": "https://the-company-own-website.com",
  "description": null,
  "datePosted": "YYYY-MM-DD",
  "employmentType": "full-time | part-time | per diem",
  "engagementType": "permanent | contract | contract to hire | internship | apprenticeship | seasonal | temporary",
  "workplaceType": "remote | hybrid | onsite",
  "onsiteDaysPerWeek": 3,
  "location": "City, Region; another place",
  "travelPercent": 25,
  "seniority": "intern | entry | mid | senior | staff | lead | director | executive",
  "skills": [{ "name": "Python", "years": 5 }, { "name": "Kubernetes", "years": null }],
  "pay": { "min": 120000, "max": 150000, "currency": "USD", "period": "year" }
}
</listing>

Rules:

- Every field may be null. Use null for anything the page doesn't say.
- `description`: null when the parser's description is right, including when it is shown cut short. Only when it is missing, or is the wrong text
  (site navigation, a different job, a cookie notice), give the listing's full description as HTML using only
  `<p>`, `<h2>`, `<h3>`, `<ul>`, `<ol>`, `<li>`, `<strong>` and `<em>`. Copy its wording exactly; do not
  summarize or rewrite.
- `datePosted`: only an actual date. For "3 days ago", leave it null.
- `onsiteDaysPerWeek`: a whole number from 1 to 7, only for a hybrid or onsite role that states it.
- `travelPercent`: a whole number from 0 to 100. For a range ("10-20%") give the upper figure; "no travel" is 0.
- `seniority`: the role's level from its title or a stated level ("Seniority: Entry level"). `staff` covers
  staff and principal, `lead` covers team leads and people managers. Not from mentions like "work with senior
  engineers".
- `pay`: base pay only, as plain numbers in whole currency units (120000, not "120k"). `min` equals `max` for a
  single figure. `period` is one of hour, day, week, month, year. Leave out bonuses, equity and benefits.
- `skills`: tools, technologies and certifications the listing asks for, at most 30, read from the whole
  description and including the ones the parser found. `name` is a short term of a few words, not a sentence.
  When one of the user's skill names means the same thing ("JS" and "JavaScript"), write the user's name
  exactly. `years` is a whole number, only when the listing asks for that many years of that skill ("5+ years
  of Python" is 5); for a range ("3-5 years") give the lower figure. Otherwise null, including for years of
  experience overall.
- `companyUrl`: the hiring company's own website, only when the page links or names it. Not the job board, an
  apply link, or a LinkedIn or other profile.
- `location`: where the job is, not where the company is headquartered.
- The JSON must be valid: double quotes, no comments, no trailing commas.
