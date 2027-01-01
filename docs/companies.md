# Companies

## Logos and images

**Company logos are scraped from the company's own site, not a logo API.** No key, no cost, and no third
party learns where the user is applying. Candidates: manifest icons, apple-touch-icon, declared icons, then
`/favicon.ico`.
- Nothing trusts the remote side: bytes are sniffed by magic number, every request has a timeout and a
  streaming cap. An oversized homepage is truncated, not rejected, since icon links are in the `<head>`.
- `MAX_SCRAPED_IMAGE_BYTES` (2MB) and `MAX_PICKED_IMAGE_BYTES` (8MB) are different on purpose.
- `logoState()` (`shared/companyLogo.ts`) is the only reader of the logo columns' combinations; the
  handler, the store, the page and the CLI ask it for a state (none, site, user, removed, failed,
  pending). The columns stay as they are: one state column would still need the file, fetch time and
  blocked flag beside it, and only `writeLogoColumns` and the url-change reset write them.
- A miss sets `logoLookupFailed` so it isn't retried every launch. A changed url clears `logoFetchedAt`
  and the miss, unless `logoSource` is `'user'` (chosen or removed, even if a later "Find logo" missed).
- `logoLookupBlocked` marks a miss where the homepage was a bot wall (401/403, or a 200 block page by
  `isBlockPageHtml`), so the page says to choose an image rather than implying the site has no logo. A 429
  isn't a wall: logo reads wait out the site queue's hold once (sc-463), and one that outlasts it is an
  ordinary miss, since a later lookup can succeed. We
  don't pose as a browser to get past these: Akamai (rocketcompanies.com) checks a set of browser headers
  that would need upkeep as browsers change. 503 isn't counted, since it's as often a site that is down.
- `logoSource` stops a lookup overwriting a user-picked logo. Remove also sets it to `'user'` (with no
  file), so a removed logo isn't fetched again at launch. `writeLogoColumns` is the only writer of the
  logo columns, so no renderer payload can name a file.
- A fetch takes seconds, so a lookup writes only if, inside the transaction, the row is live and still has
  the url and logo file it started with. Otherwise a pick, clear, url edit, delete or earlier lookup won,
  and the new file is dropped. The store also joins lookups already running per company.
- Creating a company with a url (New company modal, Add an application, both CLI adds) looks the logo up
  on the spot; launch's stale sweep would only get to it next start. The profile waits for the page.
- The Logo modal changes nothing until Done (`images/logoDraft.ts`). Its refresh, Select and drop
  hold the image in main and show a data URL; Done writes the one it shows, so Cancel leaves no file and
  the saved logo as it was. Its refresh runs over a user-picked logo, since the user sees what it found
  before keeping it; launch and url changes still don't.
- Add an application previews the read site's logo before the company exists (`images/logoPreview.ts`).
  It returns a data URL and writes nothing, since a cancelled modal would leave a file no row owns. The
  bytes are held in memory for 10 minutes so `ResolveCompanyLogo` after Add takes them instead of
  scraping the site twice.

**One image store for logos and photos.** One directory (`userData/images`), one name rule
(`<ownerId>-<nonce>.<ext>`), one sniffer, one sweep. `writeLogoColumns`/`writePhotoColumn` each own their
column. `writeImage` never deletes: the old file goes after the commit that stops naming it, so a soft-deleted
row (undo) or a losing lookup never leaves a row naming a missing file. `SweepImages` must read every column
that names a file, or that file is deleted next launch.

**Images are served over `two-weeks-asset://`.** A sandboxed renderer can't read `file://`, and base64 over IPC
defeats the image cache. The nonce in the name means a replaced image gets a new url. The scheme must be in
the CSP's `img-src` (derived from `IMAGE_ASSET_SCHEME` in `vite.renderer.config.mts`); missing it fails
silently as a blocked image.

**Profile link icons are not stored.** A profile link is an entry in the user's JSON with no id for the image
store to own a file by, so `GetLinkIcon` scrapes the site's home (not the profile page, which is often behind a
sign-in wall) and returns a data URL, and the user store holds it for the session. That costs one lookup per site
per launch; storing them would mean an id per link and a sweep that reads the JSON.

## Profile lookup

**The profile lookup uses free, keyless sources, never AI.** The AI tools get them as a starting point
(`companyProfileForPrompt`) so a small model spends no tokens finding the basics. AI research (sc-82, `ai.md`)
is a separate layer the user starts and reviews. Sources: the homepage and about
page (meta, schema.org Organization, social links), DNS (MX names the mail host; TXT verification records and
SPF includes name SaaS vendors), the job board's public API (Greenhouse, Lever, Ashby, Workable,
SmartRecruiters, Recruitee, Workday; others are only named), Wikidata, SEC EDGAR and GLEIF.
- Unlike logos, this tells third parties (Wikidata, GLEIF, SEC) which companies the user looks up. All three
  are public registries run by non-profits or government, which was judged an acceptable trade.
- Matching is by website or identifier, never a bare name: Wikidata by P856, then a name search kept only if
  the hit's website is this host; SEC by Wikidata's ticker on a US exchange (Airbus is AIR in Paris, AAR Corp
  on NYSE), else a unique exact name whose filings name this site (most leave it blank, so most are refused);
  GLEIF by Wikidata's LEI, else a unique active exact legal name.
- A website on Wikidata is often the product's item (discord.com is the app). An item counts as a company by
  its claims (industry, HQ, headcount, founder, CEO, legal form, listing), and a product is followed to its
  developer or owner. Walking P31's subclass tree in SPARQL does the same in 10s+. Every item on the site is
  fetched (up to 50), since the query has no order: a few at random left microsoft.com without Microsoft and
  picked a studio it owns.
- Host and url patterns are anchored at both ends (MX hosts, SPF domains, social links, job boards), and
  SPF vendors are read from each `include:` and `redirect=` domain, not the whole record: a substring test read
  clever.com as Lever, and a share link carrying a LinkedIn url in its query would read as the company's.
- A bot wall's 200 page (microsoft.com's "Your request has been blocked", Cloudflare's "Just a moment...") is
  read as an error like a 403, by its title or challenge markup, so its nav links and title aren't taken as the
  company's. No retry with a browser User-Agent: the app says who it is everywhere else too.
- Every request but SEC's (below) sends `userAgent()` (`http.ts`): bot form, app version, a two-weeks.net link, no browser
  tokens. A 2026-11 probe of 21 job sites found the walls (Indeed, Glassdoor, ZipRecruiter...) block a real
  Chrome UA too, and Workday rate-limited the `AppleWebKit` variant but not the plain one.
- Job boards are found by links on the homepage, then the careers page (or `/careers`), read up to 6MB since
  boards inline their job list. Only Greenhouse slugs are guessed, since its board API names its owner.
  Greenhouse departments are the leaves: parents are internal groupings ("D3").
- A url that is a page on a shared platform (`companyPlatformOf`: LinkedIn, GitHub, Notion, job boards...)
  asks nothing and stores a profile with `platform` set, and the logo lookup records a miss. Every source
  would describe the platform. The platform's bare homepage still counts, for LinkedIn the company.
- Sources get the registrable domain (`tldts`, private suffixes on, so `acme.github.io` stays itself):
  `careers.acme.com` is `acme.com` to DNS, the slug guess and link matching. Wikidata tries the exact host
  first, so `aws.amazon.com` can find AWS before Amazon.
- SEC refuses a User-Agent without a contact email. It gets the project's, `contact@two-weeks.net`, set in
  `registries.ts`: the user's would tie them to every company they look up, and the app's code is what the SEC
  would need to reach someone about. The inbox has to stay monitored, or the SEC may block the UA for everyone.
  The UA names the app version (`two-weeks/1.2.0`), so a complaint says which release it is about.
- Every install sends that one contact and there is no auto-update, so SEC load is kept low up front: the
  ~800KB ticker table comes from the site's daily copy (`two-weeks.net/data/sec/company_tickers.json`, built
  by `site/.vitepress/secTickers.ts`), sec.gov's only if that fails. It is cached in `userData/cache` for a
  day (a failed refetch serves the stale copy for an hour), and every sec.gov request goes through one queue
  at least a second apart (fair access allows 10).
- A 403 or 429 from sec.gov pauses SEC for an hour, saved in `cache/sec-pause.json` so a relaunch doesn't
  retry. A paused lookup is an `error`, like any failed request. The save isn't awaited by the lookup;
  `flushSec()` waits for it, and the quit holds for that so a quit mid-write keeps the pause (sc-551).
- The site's `config/v1/sources.json` can turn SEC, GLEIF or Wikidata off (`enabled`, or `disabledBelow` a
  version) or slow SEC down (`minGapMs`, never under a second or over a minute), so a complaint is answered
  without a release. Edit it and push to `main`, or run the Site workflow by hand. The packaged app reads it
  at most every 6 hours and keeps the last good copy; never fetched, or in dev, every source is on. A
  malformed entry is ignored, so a typo can't turn a source off. A source turned off is `skipped`.
  `disabledBelow` orders versions as semver does (sc-533), but 1.0.0-beta.9 and older don't: they count
  a beta as its release, so "1.0.0" leaves them on, and ignore an entry whose `disabledBelow` is itself a beta.
  Only "1.0.1" or `enabled: false` reaches them, and both turn off 1.0.0 too. The
  format is in `src/shared/sourceSwitch.ts`; bump the path's version for a change old installs can't read.
- Stored as one JSON column, written only by `ResolveCompanyProfile`. A version mismatch reads as null and is
  looked up again. Every source failing still stores a profile (outcomes in `sources`), so nothing retries
  each launch; refreshed after `PROFILE_REFRESH_DAYS`. The exception is a lookup that never reached the
  network (site, job board and Wikidata all errored, nothing found), retried after `PROFILE_RETRY_HOURS` so
  launching offline doesn't park every company for a month. DNS isn't counted, since a captive portal's
  resolver may still answer. A url edit nulls `profileFetchedAt`, and a lookup that finishes after one is
  dropped.
- 'none' means the source answered. DNS is empty only on ENODATA/ENOTFOUND, and the job board only when every
  request got a 2xx or 404; a timeout, SERVFAIL, 5xx or block is an `error`, else one blip would be cached
  as "no job board" for `PROFILE_REFRESH_DAYS`.

## Companies list

**The list is sectioned by what the user has going** (`shared/companyList.ts`): In play, Other
applications, No applications yet. Past a few dozen companies one even grid has nothing to find first.
- In play is judged in the active search only, while the other sections and the counts span every search
  (COMP-LIST-4). An open application in a search the user left isn't something they are waiting on.
- A saved listing isn't in play: it would fill the row with things the user hasn't acted on. It still counts
  as an application for the other two sections, as it does everywhere else. In play reads the current step,
  like the Applications status filter, so a step planned ahead doesn't put a company there early.
- In play is capped (6, then "Show all"): a busy search would fill the page with highlight cards.
- Companies with no applications are rows, not cards, in every layout: the list is mostly these and each has
  little to say.
- The layout (`composables/companyLayout.ts`) is one menu button, not a third group: the header row never wraps,
  and at the minimum window width four more segments would leave search and the dropdowns too narrow to read.
- The layout is kept per machine while Show and Sort reset on restart: a filter left on hides companies, a card
  size doesn't.
- A search drops the sections for one ranked grid, since sections would put a weak match above the best one.
- Cards show industry, headquarters and open roles from the profile, not the url: the url says little the
  name doesn't. They are blank until the lookup has run; the host stands in for the first two.

## Company page

**Reviews are a pasted url and a typed-in rating** (`company.reviewsUrl`, `reviewsRating` in tenths of a
star), since Glassdoor blocks scraping and has no API. Named for no site, so Indeed or Blind fit too.
`reviewsCheckedAt` is stamped by the handler when the rating changes, not sent by the renderer. The rating
rules read it off the company store's copy, as every tracker does (sc-357), so an edit shows on them at once.

**A company page lists every job search's applications there**, as the company or the agency (`hirer`, which
the card shows as "via"), grouped by search when there is more than one. A history of dealing with a company
outlives a search. Opening one from there (`revealApplicationTracker`) switches to its search if needed, then
focuses its tab wherever it is open or opens it in the leftmost pane, since the page being left has no focused
pane of its own.

**The company profile sits in a right column, or a "Profile" tab under 800px of page width**
(`CompanyDetailsLayout`). The switch is a container query over one DOM, not `v-if`, so crossing it never
remounts a column: unsaved edits and a lookup in progress carry over. The header (logo, name) sits above the tabs, so a tab never
hides it. The tab is a plain ref, reset per
visit.

## Locations and commute

**Commute figures live on the company location, not the listing (sc-322).** They depend only on home and the
office, so every listing at an office shares one set of numbers. A listing names a location by id, and the
handler keeps it only while it is live and the listing's company's, dropping it silently otherwise: changing
a listing's company is meant to clear the office. A company delete that moves its listings clears their offices
too and returns them in its `CompanyDeletion`, so the undo that moves a listing back puts its office back. Keeping
the old id on the moved listing instead would have it name another company's office, which every reader then
has to hide; the mapper logs one as a bug. A deleted office stays named, like a deleted company, and reads as none; the undo of a move doesn't put back one deleted since.

**Nothing calculates a commute.** Routing APIs need a key, and an Electron bundle can't hide one. The user types
the figures in, helped by map links that open their own browser or Maps app. Automatic figures are for the
cloud account (sc-389). The Google link sets a time through the undocumented `data=` encoding the Maps site
writes itself, since the documented `api=1` URL has no time (checked working Nov 2026); if Google stops
reading it the link still opens on "leave now". Windows has no maps app to open since Windows Maps was retired in 2025.

**Distances are whole miles.** No unit setting yet; add one before any non-US release.

