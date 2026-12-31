# Browser extension

A Chrome, Edge, Firefox and Safari toolbar button that saves the job listing in the open tab as an
application (sc-748, Safari sc-749, Chrome and Edge sc-772). The Mac app carries the Safari one (sc-775). In
Chrome, Edge and Firefox it is a prototype: the installed app answers it (sc-776), but it is in no browser's
store yet. `extension/web/` is the extension every browser loads, `extension/safari/` the native code Safari
needs around it (`Extension/` its handler, `App/` what the packaged app loads, `DevApp/` a checkout's stand-in
for the app), `scripts/build-safari-extension.ts` the Safari build, `src/main/browsers/` and `src/main/safari/`
the app's side, `src/cli/nativeHost.ts` what they all talk to,
`readSentPage` (`src/main/listing/parseListing.ts`) the read.

## Trying it from a checkout

With the installed app, turn on Settings > "Experimental" and the browser under it, and load the extension as below,
without the `npm run` step; Safari's is already in the Mac app, turned on from the same place. The
setup scripts are for the dev app. Outside Safari, both register under one name, so whichever
was set up last answers: Settings shows a browser the dev app took over as off, and turning it on takes it back.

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

Then open a job listing and click the two weeks button. If the popup can't reach two weeks, run the setup script
again: Safari's message is worded for the installed app, which writes the host script as it starts.

The host reaches the dev profile of the checkout it was installed from (cli.md), and Save starts that
app headless when it isn't running.

`npm run extension:check` (`scripts/check-extension.ts`, `-- chrome` or `-- edge` for one) does that in Chrome and
Edge without a hand: after `npm run extension:chrome`, it loads `extension/web/` into a new profile of each, clicks
the button on listings it serves itself and on the browser's store, reads the popup, then reads what was saved back
through the CLI. It saves to the dev profile and deletes its applications after, to the trash, leaving their
company, "two weeks extension check". It refuses to run when a browser's host isn't this checkout's, since a save
through the installed app would land in real data, and the CLI starts the app first, so it never sees the app closed.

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
Jobright's page is its app with no JSON-LD or listing state (the site's name became the company).
Socket-only because the window has no page to send.

**A board's failed read falls back to the sent page, except where that page is the board's app**
(a source with `appHost`: Jobright). A Greenhouse or Workday page in the browser is still the listing,
so it beats failing the save; a Jobright job list saved as a listing is junk the user then has to
find and delete, so the save fails with the read's own message. A page there whose url names no job
(its recommended jobs) fails too, with "Couldn't read that page", rather than being read as any
other site is. A rate limit on the listing's own request is waited out once first (saves come in a row), so
the popup can sit on "Saving…" for up to two minutes: a hold already running, then a fresh one.

**On LinkedIn the extension does nothing but say why** (sc-829): its terms ban automated reading
(applications.md). `background.js` refuses by the tab's url, before the page is read or the host started, so
there is no "already saved" check there either. The app refuses such a url too, for an extension older than this.

**The installed app registers itself, a browser at a time, from Settings** (sc-776, `src/main/browsers/`). Not at
install, since it writes to other programs' folders and registry keys. There is no saved setting: a browser is
connected when its registration names this app, so Settings can't disagree with what the browser does. An app
run on another profile (`TWOWEEKS_USER_DATA`) shares the connections, as the browser starts one CLI for the user.

**Its settings sit under "Experimental", off by default** (sc-823), until it is in the stores (sc-774) and reads
the big boards reliably. That switch only shows and hides them (`composables/experimentalFeatures.ts`): turning it off
leaves a browser connected, since hiding a setting shouldn't undo it, and the group's text says so. Leaving
"Experimental" moves the settings back to a group of their own and changes the popup's directions.

**The manifest names the shipped CLI itself, with no script around it.** A manifest can't give arguments, so the
CLI takes the ones a browser adds (`startedByBrowser`) as `native-host`. A `.bat` would have cmd.exe read them.

**On Windows the manifests are in `browsers/` beside Squirrel's `app-<version>` folders**, so the registry keys never
go stale and an update only rewrites the files. The update hook does that, and each start again in case it
couldn't; until then the old CLI still starts the newest app (cli.md). The uninstall hook removes keys and folder.
The keys are checked by searching for our path, not read: `reg.exe` prints in the console's code page, which
loses other letters in a user name.

**On macOS and Linux a start rewrites a manifest whose CLI is gone**, which is this app before it was moved, and
leaves one that names a CLI still there, or a source checkout's script. Uninstalling leaves the manifests: macOS
runs nothing of ours then, and a Linux package's script runs as root, which has no business in each user's home.
One that names a program that is gone is the same to a browser as no host.

**Edge falls back to Chrome's registration on Windows**, and only Microsoft's Windows docs say so, so Settings says
it there. Both manifests list the same ids, since Edge may read either.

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

**The Safari extension is built with `swiftc`, not an Xcode project.** One small Swift file and an
Info.plist the script writes; a `.xcodeproj` would be a large generated file to keep in step. The build
copies `extension/web/` in and drops the manifest keys only Firefox or Chrome reads. A
checkout's is signed to run locally, which is why Safari needs Allow unsigned extensions.

**The Mac app carries the Safari extension in `Contents/PlugIns`** (sc-775), so there is no App Store listing,
review or second app. Safari takes a Developer ID signed and notarized one from 18.4. Forge's
`packageAfterCopy` builds it for each arch and the universal merge joins them. `safariSigning` gives it the
sandbox entitlement, without which Safari ignores it, and leaves its icons unsigned: osx-sign would sign each
as if it were code. A local package signs it to run locally.

**Its id is `com.electron.two-weeks.safari`**, since an extension's id starts with its app's. The app's is
packager's default and can't change now: Squirrel.Mac accepts only an update with the same id. A checkout's
extension has another id, so both can be in Safari at once.

**The app writes the host script at each start** (`refreshHostScript`), when it isn't already right, pointing at
the CLI in its own bundle. Updates replace the app in place, so the path outlives them. A copy outside
Applications writes nothing, or trying a new version from its disk image would leave the installed one's
extension pointing at a folder that goes away. Deleting the app leaves the script, which then runs nothing.

**A Node addon opens Safari's settings** (`App/settings.m`). Safari answers only the app that carries the
extension, and only from its main executable: a helper program in the same bundle, even signed with the
app's id, is refused (`SFErrorDomain` 1). An addon runs in the app's own process. It declares the few
Node-API calls it uses, whose ABI is stable, rather than fetching Node's headers.

**On Safari before 18.4 Settings says which version is needed** and shows no button, rather than opening a
list the extension isn't in. Safari updates apart from macOS, so the app asks Safari's own version.

**One web extension for every browser.** They all run `browser.*` and the same MV3 manifest, so the
popup only names the browser in its messages, by user agent. `background` lists the script twice, as
Chrome's `service_worker` and Firefox's `scripts`; each takes the one it knows. Chrome has `browser.*` from
148, set as `minimum_chrome_version` rather than shimmed: browsers update themselves.

**The manifest's `key` fixes the Chrome and Edge id** (sc-772). The host only accepts ids it lists, and an
unpacked extension without a key gets one from its folder, so it would differ on every computer. The key is
the public one the Chrome Web Store gave the item (its Package tab), so the unpacked extension and the store's
share one id and the host lists it once. Edge's store gives its own id, listed beside it.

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

**The stores get zips made by `npm run extension:package`** (`out/extension/`), not `extension/web/` as it is. Edge's
refuses the manifest's `key` and `background.scripts`, which the shared one needs for the fixed id and for Firefox, so
each zip's manifest leaves out what its store has no use for. Raise the manifest's `version` before each upload.

**The browser check speaks DevTools over a pipe to the installed Chrome and Edge, outside every test run.** Only
`Extensions.loadUnpacked` and `Extensions.triggerAction` load an extension and click its button there (Chrome's
own build ignores `--load-extension`), and both need the pipe. Playwright's own Chromium would take the flag, but looks
for hosts under a registry key nothing writes to. It is a script, not a test: it needs the browsers and the host
registered, and saves to the dev profile. Outside Windows a browser looks for its user's hosts inside the profile
folder, so the script copies the registered manifest into the new profile. A popup closes when its window loses focus, as to the bubbles Edge
shows a new profile, so the script opens one that has gone again rather than asking for an idle computer.

**Plain scripts, no build.** Five small files the browsers load as they are, so trying a change is a
reload on the browser's extensions page (Safari needs `npm run extension:safari` again). Its text is English in the files, outside the message catalog. Its
icon is the app's logo on a light tile, so it shows on a dark toolbar; not one of the vendored icons.

## Known gaps

- A board's bot check answered as a normal page (Jobright's) is saved as the listing (sc-824). Settings says so
  (`knownIssue`); the fix removes that note.
- No released, notarized build has carried the Safari extension yet. To check on the first one: turning it on
  with no developer settings, it staying on after Safari restarts and after an app update, and saving with the
  app open and closed (manual-testing.md, T-EXT-1).
- Connecting from an installed build hasn't been tried in a browser on any system, nor across an update.
- Firefox as a Snap reaches hosts through the desktop portal, which asks once, in a system dialog, whether the
  extension may start the host. Tried from a checkout on Ubuntu 24.04 (Firefox 153, GNOME): after "Allow" a
  check, a save and "Save as applied" worked. The portal keeps a refusal too, and then every message fails with
  "An unexpected error occurred" and nothing in the popup or Settings says why. GNOME refuses the dialog
  unasked when Firefox isn't the focused app, seen only with a Firefox that geckodriver started; deleting
  `net.two_weeks.host` from the portal's `webextensions` permission table makes it ask again. A Flatpak is untried
  (https://bugzilla.mozilla.org/show_bug.cgi?id=1955255). Settings says such a browser may not connect.
- Chromium, Brave and the beta channels of Chrome and Edge look in folders of their own, which nothing writes to.
  Chromium as a Snap (152, Ubuntu) can't connect even with the manifest in its folder: it uses no portal, and
  its sandbox stops the host from starting ("Native host has exited").
- Not in any browser's store, so Chrome and Edge load it unpacked and Firefox only until it restarts (sc-774).
- Chrome and Edge were tried on Windows and macOS, and Chrome on Linux (159, Ubuntu 24.04), with the toolbar
  click sent through DevTools (`npm run extension:check`) rather than by hand. On Linux that is a profile of its
  own with the manifest copied in, so a normal profile reading `~/.config/google-chrome` is untried. Edge on
  Linux is untried. Nothing clicks Firefox's button.
- A checkout's Safari build is signed to run locally, so Allow unsigned extensions has to be turned on
  again each time Safari starts.
- In Safari 27.2 a click has checked a page, and saved a listing with the app closed. How long
  Safari waits on a handler through a rate-limit wait is untried, and the handler's framing is checked
  against the real host only by hand.
- Save writes at once. There is no review of what was read, no job search picker and no AI read.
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
- Nothing tests the Swift handler, only that its names match what the app and the setup script use
  (`nativeHost.test.ts`), and nothing tests the addon. The popup and background scripts have tests (`test/renderer/extension/`), but
  against a faked `browser`, so what a real browser allows is checked by hand.
