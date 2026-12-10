# Browser extension

A Firefox toolbar button that saves the job listing in the open tab as an application (sc-748). A
prototype: dev only, loaded as a temporary add-on. `extension/firefox/` is the extension,
`src/cli/nativeHost.ts` what it talks to, `readSentPage` (`src/main/listing/parseListing.ts`) the read.

## Trying it

1. `npm run extension:install` registers this checkout's CLI as the extension's native messaging host
   (`-- --remove` undoes it). Run it again after moving the checkout or changing node versions: the
   wrapper it writes holds both paths.
2. In Firefox, `about:debugging` > This Firefox > Load Temporary Add-on, and pick
   `extension/firefox/manifest.json`. It stays until Firefox closes.
3. Open a job listing and click the two weeks button.

The host reaches the dev profile of the checkout it was installed from (cli.md), and Save starts that
app headless when it isn't running.

## Decisions

**The extension reaches the app by native messaging, through the CLI.** Firefox starts
`two-weeks native-host` and exchanges length-prefixed JSON with it on stdio; the host relays over the
CLI socket. So the app is still the only process that opens the database, a save gets the CLI's own
`apps add` (company matching, the Saved step, the job search the app shows), and the host can start
the app. A localhost HTTP server in the app was the other option: any web page can send requests to a
local port, so it would need a pairing token and origin checks, and it can't start the app. A
`two-weeks://` link can't carry a page.

**The browser's page is sent, and read only where no board source claims the url**
(`jobListing:parsePage`, socket-only, `readSentPage`). On a site with no source the browser has what
main's own request often can't get: a page behind a sign-in or bot check, after its scripts ran, so
it is read with no request at all. A url a source claims is read exactly as a pasted one, from the
board's API or signed-out page. Standing the sent page in for that request read worse: signed in,
Jobright's page is its app with no JSON-LD or listing state (the site's name became the company) and
LinkedIn's is a search list. Socket-only because the window has no page to send.

**A board's failed read falls back to the sent page, except where that page is the board's app**
(`APP_PAGES`: Jobright, LinkedIn). A Greenhouse or Workday page in the browser is still the listing,
so it beats failing the save; a LinkedIn search list saved as a listing is junk the user then has to
find and delete, so the save fails with the read's own message. A rate limit on the listing's own
request is waited out once first (LinkedIn limits after 3-4 quick requests, and saves come in a
row), so the popup can sit on "Saving…" for the hold, at most a minute.

**The page is trimmed in the tab before it leaves** (`capturePage`): no scripts but JSON-LD and
`__NEXT_DATA__`, no styles, and no `input`, `textarea` or `select`, so nothing typed into an
application form is sent. `trimListingHtml` drops all of those anyway; doing it first keeps the
message small and the form answers in the browser.

**`activeTab`, not host permissions.** The extension can read a tab only after the user clicks its
button there, so it asks for no site access at install and can't read pages in the background.

**The popup's work runs in the background script**, so a save is meant to finish when the popup
closes mid-way. It keeps the saves in flight by url, so a popup reopened during one joins it rather
than offering Save again. Checking whether the tab is already saved never starts the app: opening a
popup isn't a reason to.

**"Already saved" matches by `urlKey`** (host, path and query without `utm_*`), across every job
search. A board that puts the job in a changing query parameter reads as not saved.

**Plain scripts, no build.** Five small files Firefox loads as they are, so trying a change is a
reload in `about:debugging`. Its text is English in the files, outside the message catalog. Its
icon is the app's logo on a light tile, so it shows on a dark toolbar; not one of the vendored icons.

## Known gaps

- Dev only. A packaged app has to register the host itself, which needs the packaged CLI (sc-235).
- Not signed or listed on addons.mozilla.org, so it can only be loaded temporarily. No Chrome build;
  the manifest and `browser.*` calls are Firefox's.
- Save writes at once. There is no review of what was read, no job search picker and no AI read.
- What LinkedIn shows only to signed-in users (workplace type) still isn't read: its signed-in
  page has no JSON-LD and scrambled class names, so the listing comes from the guest page.
- A job board with no source (Indeed, Glassdoor) is read generically, so where its page has no
  JSON-LD the site's own name can land as the company.
- "Already saved" needs the app running, since the check never starts it: with the app closed a
  saved url reads as new.
- A save that outlasts the popup is untested. The background is an event page Firefox may stop when
  idle, and a cold app start or a rate-limit wait can take longer than that; the host would have to
  finish on its own.
- Only the top frame is sent, without its iframes, so a careers page that embeds its listing in one
  reads as a page with no listing.
- A page with no title at all fails with the CLI's wording, "No job title found on the page. Give one
  with --title."
- Nothing tests the extension's own scripts; `nativeHost.test.ts` covers the host and pins the names
  the two sides share.
