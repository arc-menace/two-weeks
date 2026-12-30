# Browser extension

A Chrome, Edge, Firefox and Safari toolbar button that saves the job listing in the open tab as an
application (sc-748, Safari sc-749, Chrome and Edge sc-772). A prototype: dev only. `extension/web/` is
the extension every browser loads, `extension/safari/` the Swift Safari wraps it in,
`src/cli/nativeHost.ts` what they all talk to,
`readSentPage` (`src/main/listing/parseListing.ts`) the read.

## Trying it

Each setup script has `-- --remove` to undo it. Run it again after moving the checkout or changing
node versions: the host script it writes holds both paths.

Chrome and Edge, 148 or later:

1. `npm run extension:chrome` registers this checkout's CLI as the extension's native messaging host in both.
2. In `chrome://extensions` or `edge://extensions`, turn on Developer mode, then "Load unpacked" and pick
   `extension/web/`. It stays installed; after changing a file, use its reload button there.

Firefox:

1. `npm run extension:firefox` registers this checkout's CLI as the extension's native messaging host.
2. In Firefox, `about:debugging` > This Firefox > Load Temporary Add-on, and pick
   `extension/web/manifest.json`. It stays until Firefox closes.

Safari (macOS, needs Xcode's command line tools):

1. `npm run extension:safari` builds `profiles/demo/safari/two weeks for Safari.app`, writes the host
   script and opens the app, which registers the extension. Run it again after changing
   `extension/web/` or `extension/safari/`.
2. In Safari's settings, turn on Developer > Allow unsigned extensions, then the extension under
   Extensions. The first turns off each time Safari quits, and its tab needs Advanced > "Show features
   for web developers".

Then open a job listing and click the two weeks button.

The host reaches the dev profile of the checkout it was installed from (cli.md), and Save starts that
app headless when it isn't running.

## Decisions

**The extension reaches the app by native messaging, through the CLI.** The browser starts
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
(a source with `appHost`: Jobright, LinkedIn). A Greenhouse or Workday page in the browser is still the listing,
so it beats failing the save; a LinkedIn search list saved as a listing is junk the user then has to
find and delete, so the save fails with the read's own message. A page there whose url names no job
(LinkedIn's recommended jobs) fails too, with "Couldn't read that page", rather than being read as any
other site is. A rate limit on the listing's own
request is waited out once first (LinkedIn limits after 3-4 quick requests, and saves come in a
row), so the popup can sit on "Saving…" for up to two minutes: a hold already running, then a fresh one.

**The page is trimmed in the tab before it leaves** (`capturePage`): no scripts but JSON-LD and
`__NEXT_DATA__`, no styles, and no `input`, `textarea` or `select`, so nothing typed into an
application form is sent. `trimListingHtml` drops all of those anyway; doing it first keeps the
message small and the form answers in the browser. Rich-text boxes (`contenteditable`) go too, which
`trimListingHtml` keeps.

**Safari's handler runs the same host through `NSUserUnixTask`** (sc-749). Safari has no native
messaging manifest: `sendNativeMessage` goes to the app extension inside a containing app, which
must be sandboxed, so it can't reach the dev profile's socket or start the app itself. A sandboxed
process may run scripts from its `~/Library/Application Scripts/<bundle id>/` folder outside the
sandbox, and only another process can write there, so the setup script puts the host script there and
the handler starts it once per message. The read and save logic stays in `nativeHost.ts` for both
browsers. Sandbox exceptions for the repo and the node binary were the other option; they'd still
leave a started app inside the sandbox.

**The Safari app is built by the setup script with `swiftc`, not an Xcode project.** Two small Swift
files and two Info.plists the script writes; a `.xcodeproj` would be a large generated file to keep
in step for no gain while this is dev only. It's signed to run locally, which is why Safari needs
Allow unsigned extensions. The script copies `extension/web/` in and drops the
manifest keys only Firefox or Chrome reads.

**One web extension for every browser.** They all run `browser.*` and the same MV3 manifest, so the
popup only names the browser in its messages, by user agent. `background` lists the script twice, as
Chrome's `service_worker` and Firefox's `scripts`; each takes the one it knows. Chrome has `browser.*` from
148, set as `minimum_chrome_version` rather than shimmed: browsers update themselves.

**The manifest's `key` fixes the Chrome and Edge id** (sc-772). The host only accepts ids it lists, and an
unpacked extension without a key gets one from its folder, so it would differ on every computer. The key is
the public one the Chrome Web Store gave the item (its Package tab), so the unpacked extension and the store's
share one id and the host lists it once. Edge's store gives its own id, which joins the list too (sc-774).

**The extension's PNG icons are drawn from its `icon.svg` by `npm run generate-icons`** and committed, since
Chrome and Safari take no SVG in a manifest.

**`activeTab`, not host permissions.** The extension can read a tab only after the user clicks its
button there, so it asks for no site access at install and can't read pages in the background.

**The popup's work runs in the background script**, so a save is meant to finish when the popup
closes mid-way. It keeps the saves in flight by url, so a popup reopened during one joins it rather
than offering Save again. Checking whether the tab is already saved never starts the app: opening a
popup isn't a reason to.

**On a saved page "Open two weeks" is the primary button**, since "Save again" adds a second application.

**"Already saved" matches by `urlKey`** (host, path and query without `utm_*`), across every job
search. A board that puts the job in a changing query parameter reads as not saved.

**The background script answers with `sendResponse`, not a returned promise.** Chrome is still rolling out
promise replies, so in some copies of 148 and later the popup would get no answer.

**Plain scripts, no build.** Five small files the browsers load as they are, so trying a change is a
reload on the browser's extensions page (Safari needs `npm run extension:safari` again). Its text is English in the files, outside the message catalog. Its
icon is the app's logo on a light tile, so it shows on a dark toolbar; not one of the vendored icons.

## Known gaps

- Dev only. The installed app ships the CLI with `native-host` in it, but nothing registers it with a
  browser (sc-776), and for Safari the app would also carry the extension and write its Application
  Scripts host (sc-775).
- Not in any browser's store, so Chrome and Edge load it unpacked and Firefox only until it restarts (sc-774).
- Chrome and Edge were tried on Windows only (159), with the toolbar click sent through DevTools
  (`Extensions.triggerAction`) rather than by hand; Chrome's host was also reached on Linux. macOS is untried.
- The Safari build is signed to run locally, so Allow unsigned extensions has to be turned on again
  each time Safari starts.
- In Safari 27.2 a click has checked a page, and saved a LinkedIn listing with the app closed. How long
  Safari waits on a handler through a rate-limit wait is untried, and the handler's framing is checked
  against the real host only by hand.
- Save writes at once. There is no review of what was read, no job search picker and no AI read.
- What LinkedIn shows only to signed-in users (workplace type) still isn't read: its signed-in
  page has no JSON-LD and scrambled class names, so the listing comes from the guest page.
- A job board with no source (Indeed, Glassdoor) is read generically, so where its page has no
  JSON-LD the site's own name can land as the company.
- "Already saved" needs the app running, since the check never starts it: with the app closed a
  saved url reads as new, and only the save's own message says it is now there twice.
- What a page draws in shadow roots isn't sent, so a careers site built on web components can read as
  empty.
- A long save that outlasts the popup is untested. In Chrome a save from a cold app start (about 7 seconds)
  finished with the popup closed, but every browser may stop the idle background script, and a rate-limit
  wait can take longer than that; the host would have to finish on its own.
- Only the top frame is sent, without its iframes, so a careers page that embeds its listing in one
  reads as a page with no listing.
- A page with no title at all fails with the CLI's wording, "No job title found on the page. Give one
  with --title."
- Nothing tests the Swift handler or how it is built, only that its names match the setup script's
  (`nativeHost.test.ts`). The popup and background scripts have tests (`test/renderer/extension/`), but
  against a faked `browser`, so what a real browser allows is checked by hand.
