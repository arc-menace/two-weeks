# Build and release

## Site

- `site/` — the public site (two-weeks.net), VitePress with its own `package.json` and lockfile; run
  `npm run dev|build|preview` inside it (or the `site` entry in `.claude/launch.json`). The theme in
  `.vitepress/theme/` doesn't extend VitePress's default theme, so none of its docs chrome or scripts ship (the guide's sidebar is the theme's own, below). Colors
  copy the app's tokens. Dark mode follows the OS and works without JS; the header's toggle overrides it (below). Root ESLint ignores `site/`, Prettier covers it, and `.github/workflows/site.yml` builds it when it
  changes and daily (for the SEC ticker mirror). `robots.txt` is static in `public/`; `llms.txt` and
  `.well-known/security.txt` are written at `buildEnd` (`.vitepress/siteTexts.ts`): llms.txt from the guide's
  `nav.ts` so it can't drift, security.txt because RFC 9116's `Expires` must be renewed, a year past each build. "Changing and deploying the site" below covers how it goes live. VitePress ships `404.html` with an empty body, so `transformHtml` puts the rendered page back.
  The download page links to `releases/latest/download/<name>`, so each release must also upload its installers
  under these fixed names (the table is `site/.vitepress/theme/download/installers.ts`): `two-weeks-mac-universal.dmg`,
  `two-weeks-win-x64-Setup.exe`, `two-weeks-linux-amd64.deb`, `two-weeks-linux-x86_64.rpm`. Renaming one breaks
  its download link. Version, size and SHA-256 come from `release.data.ts` at build time; if that fetch fails the
  build still passes and only the version line is hidden. OS detection runs in `onMounted`, never in the
  prerender, so the static page is the full list.
  `site/privacy.md` builds the data file's paths from the root `productName` (`theme/dataPaths.data.ts`, sc-549), so
  a rename carries over. It lists every request the app makes, from a read of the code. A change that adds or
  widens one updates that page too. `site/license.md` embeds the root `LICENSE` and quotes the onboarding
  terms, so keep both in step with `TermsAndTelemetryAgreement.vue`.
  On a phone (any platform without an installer) the download page offers the page's link instead: the
  share sheet where the browser has one, else copy, plus a `mailto:` with no recipient, and the address
  in text for when neither works.
  The header's phone row holds only the logo, Download, a menu button and, in the guide, the search button; Docs, GitHub, the theme
  toggle and the languages move into the menu, a native `popover`, so it opens and closes before the page hydrates. Four
  items don't fit one row at 375px, and a second row would cover too much once sticky. Where a longer word for
  Download, or the guide's search button, leaves no room for the name, the logo stands alone.
  The download page's loader uses `theme/github.ts`, which never runs in the browser; its "Release notes" link
  goes to GitHub's latest release, as the site has no changelog page.
  `releases/latest` (the API call and the `/download/` links) skips releases marked pre-release, so a beta
  tagged that way never reaches the download page.
- `site/faq.md` states Huntr's and Teal's prices and limits, which go stale. The page gives the month they were
  checked and a comment by each table names the source pages. Recheck both, and the date in all four languages,
  when either changes. It also restates what `privacy.md` and the guide say about data, AI and importing, and
  that everything is free, so a change to one of those checks this page too.
- `site/support.md` holds the ways to give, and its links repeat `src/shared/support.ts`, so change both, in all four languages. Its
  footer link says "Support two weeks", since "Support" alone reads as getting help.

### Changing and deploying the site

To change it: branch, edit under `site/` (pages are the `.md` files, the guide is `site/guide/`, components and
styles are `.vitepress/theme/`), and check it with `npm run dev` in `site/` or `npm run verify -- --site` from
the root. Open a PR: `site.yml` tests and builds it there, and deploys nothing. Merging to `main` deploys, live in
about a minute. There is no staging copy; `npm run preview` in `site/` serves the built site locally.

**`site.yml` deploys from `main` only**, with `actions/deploy-pages` (Pages' source is "GitHub Actions", so
there is no `gh-pages` branch and no `CNAME` file; the domain is a repo setting). It deploys on:
- a push to `main` that touches the site's inputs (the workflow's `paths`; `SITE_INPUTS` in `scripts/verify.ts`
  lists the same ones, less the workflow file);
- a published release, so the download page picks up the new version, sizes and checksums. That run is on the
  release's tag but checks out `main`: the tag's site can be older;
- the daily schedule (the SEC ticker mirror) and "Run workflow" in the Actions tab, for a redeploy by hand.

A change to anything else the site reads at build time, such as the root `LICENSE` or `package.json`, deploys
with the next of those, or by hand. To roll back, revert the commit on `main`; re-running an old run's
deploy job also works while its artifact lasts.

**The `github-pages` environment allows `main` and `v*` tags**, the second for the release-triggered run.
Deploys share one concurrency group and are never cancelled midway.

**Domain**: `two-weeks.net` is the Pages custom domain, and `www` redirects to it. DNS, at the registrar:
apex `A` records `185.199.108.153`, `.109.153`, `.110.153`, `.111.153`, `AAAA` `2606:50c0:8000::153`,
`8001::153`, `8002::153`, `8003::153`, and `www` as a `CNAME` to `arc-menace.github.io`. The domain is also
verified on the GitHub account (Settings, Pages, "Verified domains"), which stops another account claiming
it if the repo's Pages is ever off. "Enforce HTTPS" is on in the repo's Pages settings.

**The site counts visits with Umami Cloud** (cookieless, so no consent banner). The tracker is only in the
build when `UMAMI_WEBSITE_ID` in `.vitepress/config.ts` is set, and `data-domains` keeps a local preview
or a fork from reporting. Page views need no code: the tracker hooks `pushState`, so VitePress's in-page
navigation counts, and the guide's pages are its Pages report. Events:
- A click on an element with `data-umami-event` is sent by the tracker itself: `download` (platform,
  file, `from` detected button or full list, `detected` OS, version), `download-cta` (`from` header or
  hero, the buttons that lead to /download) and `download-link-sent` (`method` share, copy or email, on
  a phone; counted on the click, so a closed share sheet still counts).
- `theme/analytics.ts` sends the rest through `track()`, a no-op wherever the tracker isn't loaded:
  `outbound-link` (one capture listener for every off-site link, guide markdown included; it skips links
  with their own event and drops the query, which can hold what a visitor typed), `ai-switch`,
  `theme-toggle`, `company-lookup` (outcome and source count only: privacy.md promises the site gets
  nothing about the company) and `not-found` (the path, for broken inbound links).
- A new event is listed on `site/privacy.md` under "This website".

**The user guide is `site/guide/`, markdown in its own layout** (`theme/guide/`, sc-567, sc-574), reached
from "Docs" in the header and footer. `theme/guide/nav.ts` is the one list of pages: the sidebar, the
previous and next links and the index page (`GuideIndex.vue`) are drawn from it, and `test/guideNav.test.ts`
fails when it and the folder differ.
- The sidebar shows from 60rem and "On this page" from 76rem, both inside the header's 70rem container so the
  tree lines up with the logo. Below those widths each is a `<details>` menu above the page. Both lists are
  rendered twice and CSS shows one: a closed `<details>` can't be opened by a media query. The only script
  closes the menus on navigation, since VitePress swaps pages in place. The text column is capped at 40rem,
  what is left at 76rem, so it doesn't narrow as the window widens.
- A markdown table is wrapped in a focusable `region` (`markdown.config`), on every page, since it scrolls
  sideways on a phone.
- "On this page" is the page's h2s from `markdown.headers` in the config, so it is in the static page; the
  default theme reads them from the DOM in the browser.

**A guide page is a walkthrough first and a reference last.** A reader comes to do something, so a page
opens with the tasks in the order a first-time user meets them: when and why, the steps, what they see
after. The rules a reader needs to predict the app (how a goal is counted, what ghosting does) and how the
app gets and sends data (the profile lookup's sources, what an AI prompt holds) sit in a closing
`## How it works`, one h3 per question, and the walkthrough links down to them. Inline, the same rules made
a page read as a spec sheet. A page still leaves out layout, field-by-field lists, empty states, error
text, disabled conditions and limits; `features.md` is the exhaustive list.
- The "Walkthroughs" group (`first-application`, `tailored-resume`, `interview-to-offer`,
  `work-search-log`) follows one task across several parts of the app, with numbered h2s. These pages
  restate the area pages and link to them for the rules, so they have no "How it works" and cite no IDs. A
  change to an area page's task also checks the walkthroughs that link to it.
- An area page (one per part of the app) cites the `features.md` IDs each section still documents in a
  comment under its heading, `<!-- covers HOME-8, SET-12..14 -->`, where a range is one prefix and
  inclusive, so most IDs are cited nowhere. Nothing checks the citations yet (sc-569), so a change to a
  cited behavior updates the page by hand.
- A term is never a bolded bullet followed by its definition: that list shape is what a spec sheet looks
  like. Use a paragraph, a plain bullet, an h3 or, under "How it works", a table.
- Anchors are linked from other pages. The build's dead-link check covers pages only, so
  `test/translatedPages.test.ts` checks the anchors.

A guide page leaves out ticket-tagged behaviors and developer features. The CLI's two pages (`command-line`, `mcp`) are the exception: they show the tasks and the rules a reader needs, and leave the list of commands to `two-weeks --help`, so a new command or flag changes no page; a new group, exit code or MCP rule does. UI text with a placeholder is written `&lt;name&gt;` outside a code span: Vue compiles the page,
and a bare `<name>` is an unclosed tag that fails the build. The guide says "event" for a timeline entry (the
UI's word, where `features.md` says "step") and "dialog" for any modal.
`guide/companies.md` and `guide/ai.md` restate what `privacy.md` says each lookup and AI feature sends, which
`features.md` has no IDs for: a change to a request updates all three. `guide/resume-styling.md` restates the
app's own Resume guide (`src/assets/resume-guide.md`: the style
contract, declared settings, advanced styles, render limits), so a change to one goes in both. Its typst
examples were compiled with the vendored typst; recompile any that change.

**The guide's search runs in the browser over a static MiniSearch index** (`theme/search/`, sc-568).
`.vitepress/guideSearch.ts` renders the guide's markdown and splits it at the headings into one index per
language, a `virtual:guide-index/<language>` module fetched, with MiniSearch, when the search first opens
(about 95 KB gzipped).
- VitePress's local search is MiniSearch too, but its index covers every page, keeps no text for excerpts and
  leaves `&quot;` and the like in it. Changing that goes through private, underscored options. Pagefind
  indexes the built HTML, so it wouldn't work in `npm run dev` or a test without a build, and it brings a
  WebAssembly binary.
- Sections with the words exactly as typed come first, so a piece of UI text finds the section quoting it.
- Results are `role="option"` links the field points at with `aria-activedescendant`: focus stays in the
  field, and a result can still be opened in a new tab.
- No event is sent for a search: `privacy.md` promises that what is typed goes nowhere.

### Languages

**English is at the root, and French, Spanish (Mexico) and German under `/fr/`, `/es/` and `/de/`**
(`.vitepress/i18n/locales.ts`). Nothing picks a language for a visitor or remembers one: the header's menu is
plain links to the same page elsewhere, so it works without JS and there is nothing to disclose in `privacy.md`.
A language without the page gets its home page.

- **Theme text is a typed catalog per language** (`.vitepress/i18n/en.ts`, whose comments are the translator's
  notes, and `de.ts`, `es.ts`, `fr.ts` in its shape). It isn't the app's vue-i18n: functions give placeholders
  and plurals with no runtime. A sentence with a link or bold text keeps it as a tag, `<a>like this</a>`, which
  `RichText.ts` hands to a slot.
- **A page loads only its own catalog**, before the page renders (`loadTextBeforePages`), and `catalogs.ts` finds
  its file for the preload. So a theme file never imports a catalog except as a type; the build and tests
  use `CATALOGS`.
- **Markdown pages are translated files** at the same path under `fr/`, `es/` and `de/`. Each heading ends in its
  English anchor (`## Titre {#english-anchor}`), so a link to a section is the same in every language. Internal
  links carry the prefix.
- **`privacy.md` and `license.md` stay English** (`ENGLISH_ONLY`), being legal text. A link to them from another
  language says so by itself (`SiteLink.vue`, and `markdown.ts` for the guide), so translations don't write it.
- Theme code compares pages by `englishPath` and links through `href()` or `SiteLink`, both from the English
  address. The app's fact labels are mapped by the site's catalog (`lookup.card.facts`): the app's own
  translations are 740 KB. What a live lookup finds stays in the registries' English, marked `lang="en"`.
- No native speaker has read the translations, so the footer of every translated page says it was translated
  with AI and may contain errors (`site.aiTranslated`). Drop it for a language once one has.
- `404.html` is one English file for every address. Under a prefix it is redrawn in that language once the
  script runs.

**When an English page changes, its translations change in the same PR**: the same edit in `fr/`, `es/` and
`de/`, and a new or renamed heading takes the new English anchor in all three. `test/translatedPages.test.ts`
fails on a missing page or a different set of headings or links, but can't see a sentence that only changed
its meaning. New theme text goes in all four catalogs. `test/i18n.test.ts` compares their keys, tags and
values, since CI doesn't type-check the site. UI words a guide page quotes are the app's own
translation (`src/i18n/`), so renaming one there means grepping the guide in that language.

**Pictures in the guide** (sc-571) are all taken by `npm run guide:shots`. It builds the app as the
end-to-end tests do, fills it with the marketing seed plus `test/guideShots/data.ts`, and writes every picture to
`site/public/guide/<language>/`, once per site language and theme. It needs `ffmpeg` on the PATH and takes about
10 minutes; `npm run guide:shots -- --project=en-light -g company` takes one.
- `shots.spec.ts` and `clips.spec.ts` are the list: each `take('name')` has its page, window size and clicks
  above it. None is a manual shot; the splash and the native window frame, which it can't capture, aren't shown.
- `whole(part)` fails when a part scrolls sideways, for one that must be pictured in full in every language
  (the pay table). The timeline scrolls by design, so it isn't a rule for every picture.
- Run it when a pictured page looks different, and look at the result before committing. CI doesn't: the files
  would differ with each machine's fonts.
- A page names a picture as `![what it shows](shot:home)` or `(clip:edit-resume)`, and
  `.vitepress/guidePictures.ts` finds the file for the language and writes out both themes. The same line goes
  in each translation with its alt text translated. `test/guidePictures.test.ts` fails on a picture that's
  missing and on a file no page shows.
- The app's clock starts at a set moment (`TWOWEEKS_E2E_PICTURES_AT`) and the sample data is written in a fixed
  order, so a second run on the same machine gives the same screenshots, byte for byte. A clip is
  timed by the machine, so each run rewrites it: commit one only when what it shows changed.
- The app itself is pictured, not the component harness, since a page's layout is most of what a reader needs.
  Sample job titles and event names stay English in every language: they are the user's data.
- Clips are MP4 that the reader starts, not GIF: a GIF is several times the size, limited to 256 colors and
  can't be paused.
- All the pictures weigh about 13 MB, and git keeps every version, which is the reason to retake only what
  changed.

**The home page shows UI pieces drawn in HTML, not screenshots** (`theme/home/pieces/`). Full-window captures
read as empty and couldn't change with the AI switch. They are hand-kept, so they can drift from the app:
check them when a card, timeline or company page changes look. Their data is invented, with the marketing
seed's company names and no tech roles, since the audience is job seekers in general. Icons are the app's
vendored set, imported `?raw`. Company logos are invented SVGs (`theme/home/logos/`), never real brands: a
real logo beside invented pay and statuses reads as that company's endorsement.

**The "AI features" switch on the home page mirrors the app's setting** (`theme/home/aiMode.ts`). One ref
drives every switch and every AI piece (`AiSlot.vue`), on in the prerender and restored from `localStorage`
once mounted: on, so a visitor sees the hero's AI interview without first finding the switch below it. An AI piece must show only what ships with AI on: a new AI feature gets a slot, a removed one
loses it. The only switch is in the AI band, so nothing above it may change height with the switch, or it
moves under the pointer: the hero's interview chat is always laid out and only faded, and text in the band
that differs by state shares one grid cell. Below the band an `AiSlot` is removed entirely while off
(`v-show`), like the app, which shows no AI buttons with AI off; the page below reflows, which the switch
can't feel. The slots have no switch of their own, since off they aren't there to hold one. The interview
over the journal shares a cell with the journal card: a piece that only changed its border read the same on
and off.

**The header's Download button hides while the hero's is on screen** (`theme/heroDownload.ts`), so the home
page never shows two. It starts hidden in the prerender, since the page opens at the top, and fades rather
than unmounting so the header's links don't shift.

**The home page avoids stock landing-page furniture**: no eyebrow label over a heading that already says it,
no icon-tile card grids or checkmarked feature lists, no pill buttons, hover glow or blurred header (the
checks inside a drawn piece are the app's, and the hero's two promises, "No account" and "No subscription",
were kept by choice). Corners follow the app's `--radius-card`.

**The company lookup on the home page runs the app's own sources in the browser** (`theme/demo/`), so its
matching can't drift from the app's. `appLookup.ts` swaps `src/main/company/request.ts` for
`demo/browserRequest.ts` at build time and every other source is bundled unchanged, which is why only the
files `structure.md` names may import node or a package. `tldts` is deduped to `site/`'s copy:
`src/shared/companyHost.ts` imports it from outside `site/`, where the site's CI installs nothing. A local
build finds the root's copy and can't catch a missing one, so a new package goes in `APP_SOURCE_PACKAGES`
and `site/package.json`.

- `demo/lookup.ts` restates `profile.ts`'s order rather than sharing it, since a page can't do all of it. The
  company's site is never read (CORS), so the job board is only the checked Greenhouse guess, and names are
  the domain's and Wikidata's label (which the app doesn't pass to the guess). Its logo is an `<img>` at
  `/apple-touch-icon.png`, then `/favicon.ico`: an image loads cross-origin where HTML can't be read, so the
  manifest and declared icons the app prefers are out of reach. Still the company's site only, never a
  logo API (`companies.md`). DNS is Cloudflare's
  DNS-over-HTTPS, and a failure is an `error` where the app's resolver reads `none`. SEC is one request a
  lookup from the visitor's browser, with none of the app's queue, pause or `minGapMs`; its table is the
  site's mirror, which a local build may lack. `enabled` in `config/v1/sources.json` is obeyed.
- The lookup is imported on first use, and `shouldPreload` in `config.ts` turns its chunk away, keeping `tldts`
  out of the first load. VitePress then emits it as `rel="prefetch"`, fetched in idle time; that was accepted
  over stripping the tag from the HTML, which broke silently on a markup change (sc-546).
- `site` in `.claude/launch.json` is `vitepress preview`, which serves a stale file list after a rebuild until
  restarted; `site-dev` is `vitepress dev`.

**The theme toggle sets `data-theme` on `<html>`, and every color is one `light-dark()` value**
(`theme/style.css`, `ThemeToggle.vue`). `color-scheme` picks the side: the OS's by default, the toggle's once
chosen. VitePress's own `appearance` works by a `.dark` class its script adds, which leaves a visitor without
JS in light and needs every dark value written a second time. The choice is in `localStorage` and applied by
an inline head script (`themeChoice.ts`), so a stored theme doesn't flash. `display` can't take
`light-dark()`, so the logo and the toggle's icon use `.only-light`/`.only-dark`. The `theme-color` metas
still follow the OS. AI has no color of its own: `--ai*` alias the accent, and a robot icon marks it.
The toggle stores a choice only when it differs from the OS: toggling back to what the OS shows removes
it, so nothing stays pinned against the OS's next change. A stored choice the OS later comes to match is
kept. Other tabs follow through the `storage` event. `<meta name="color-scheme">` is narrowed to the
choice too, but only so the canvas is the right color before the stylesheet arrives: CSS reads
`data-theme`, because VitePress re-creates head tags from the config on navigation and would reset a
meta that CSS depended on. Both of the button's names are in the markup and CSS hides one, like its icons.

**The site follows Google's modern-web-guidance** (github.com/GoogleChrome/modern-web-guidance); check a
new control or pattern against it. What that means here:

- The AI switch is a real `<input type="checkbox" switch>` in a `<label>`, drawn by its siblings and
  styled from `:has(:checked)`. `role="switch"` stands in for the guide's polyfill where `switch` isn't
  supported: the polyfill restyles the input, which is hidden here.
- Motion is opted into inside `prefers-reduced-motion: no-preference` where it is declared. No page-wide
  rule shortens every animation: color and opacity fades stay, movement goes, the lookup's spinner slows.
  Nothing blinks or moves for more than five seconds without a control to stop it.
- Text is 4.5:1 and a control's edge 3:1 against every background it sits on, in both themes, with the AI
  switch on and off (`--ink-faint`, `--switch-off`/`--switch-on`, the field border). So nothing with text
  is dimmed by `opacity`: the AI list dims a step in ink instead. In light the teals are the app's brand
  ramp (sc-189), so the UI pieces match it; dark keeps the site's own brighter accent under dark ink.
  Code blocks use Shiki's `github-light-high-contrast`, as `github-light` has tokens near 3:1.
- Focus follows navigation (`theme/focus.ts`): VitePress swaps pages and scrolls to anchors without moving
  focus, so the skip link left focus on itself. A page change focuses its `h1`, an anchor link its target;
  the first load moves nothing, so the skip link stays first.
- A drawn UI piece is a `<div role="figure">` named "Example …", so its invented data isn't read as the
  page's own. Not an `<article>`: ARIA doesn't allow it that role, and Lighthouse flags it. The listing
  demo announces when a click on Read finishes, not when it plays on scroll.
- State is never color alone: the current page is underlined, the switch says On or Off.
- Controls are 44px under `pointer: coarse`, by padding or a larger hit area, not a larger look.
- Lists with their markers styled away carry `role="list"` (Safari drops the semantics otherwise), and a
  box that scrolls sideways is a focusable, named `region`.
- Fluid font sizes add a `rem` part to the `vw`, so they still grow with the reader's text size.

Left out on purpose: speculation rules and cross-document view transitions (VitePress routes in the page
after the first load, where neither applies); a menu button for the phone header (the footer has those
links); `<meta name="text-scale">` (at a phone's 200% text size the header row and the drawn pieces
overflow, so opting in would break what the browser's own text sizing leaves alone); `font-size-adjust`
(the font is preloaded instead).

**Figtree is bundled from `@fontsource-variable/figtree`**, so the site still asks no third party for
anything on load. The UI pieces keep the system stack, as the app does.

## Icons

**Every icon size is rendered from the SVG, never downscaled from a big PNG** (sc-129). resvg at each size keeps
16px crisp. At 32px and under, a `logo-small-dark.svg` in `src/assets/logo/` is used if present; otherwise
the logo's viewBox is cropped to a square around the artwork, so the wide mark fills the width.

**Desktop and site install icons put the dark-theme logo at 80% on a `#0E1112` square.** None of those formats
can switch with the system theme (Squirrel ICO, Linux, pre-26 `.icns`, the web manifest), and light ink on
transparent vanished on light taskbars. 80% keeps the logo inside the maskable safe zone, so one image serves
as both, so the manifest's maskable entry reuses `icon-512.png`. `icon.svg` carries both logos and switches
on `prefers-color-scheme`; `favicon.ico` is its fallback, still unplated. The `.icns` plate is Apple's 824px
rounded rect on a 1024 canvas instead, since pre-26 macOS shows it unmasked. The Windows `.ico` is unmasked
too, so it gets 20% rounded corners and the logo cropped to its artwork at 60% of the width at every size: the
full-bleed square with the logo near its edges looked cramped in the taskbar. Plate and logo offsets snap to
whole pixels so small sizes stay sharp.

**Output is committed, so it has to be reproducible.** resvg is pinned exactly and loads no installed fonts. The ICO is
packed by the script (PNG entries) because ImageMagick writes timestamps. `iconutil` makes the ICNS and only
exists on macOS; elsewhere that step is skipped and the committed `icon.icns` stays.

**Beta and dev builds carry a colored band on the icon, and stable the plain one.** `buildChannelFor` in
`shared/buildChannel.ts` is the one rule: not packaged is dev, a pre-release version is beta. It reads the build
that is running, not a setting or the update feed, so an update from a beta to a stable release brings the
plain icon with it. The Forge config picks the icon files by it from `package.json`'s version, `windowIcon()` from the
app's, and the tag by the logo (`BuildTag.vue`) from the same. The band is the shape that keeps the most color at 16px, where the
word can't be read (it is left off at 32px and under), and it fits under the logo without moving or shrinking it;
a pill, a corner ribbon and colored text under the logo all left a few pixels there, and the ribbon cut into the logo.
Beta's blue is greener than cobalt, since the tag also shows in the app, where cobalt means AI. The words are
outlined from the repo's own Source Sans 3 by the script.

**The tagged `.icon`s are generated from the hand-made one**: the script copies `icon.icon` and puts the band in
front as its own layer, flat rather than glass so the word keeps its contrast. Rerun it after editing
`icon.icon` in Icon Composer. That format is one vector for every size, so macOS 26 keeps the word at 16px too.

**Linux is the one platform where the window takes its icon from code.** `windowIcon()` in `main/app/paths.ts` points at
the build's `.png`, which ships via `extraResource`. Windows dev is the exception: it runs the stock `electron.exe`, so
`windowIcon()` points it at `icon-dev.ico`, which also sets the taskbar icon.

**macOS 26 uses the `.icon` in `assets/app-icon/` (Icon Composer), older macOS the `.icns`.** Packager finds the `.icon`
next to the extensionless path and compiles it with `actool`, which needs full Xcode 26+ selected, not the
Command Line Tools (`xcode-select -s /Applications/Xcode.app/Contents/Developer`, or `DEVELOPER_DIR`).

**Dev patches `icon-dev.icon` into `node_modules/electron/dist/Electron.app`** (`scripts/dev-app-icon.ts`, Forge's
`preStart` hook). Dev runs that stock bundle, and `app.dock.setIcon()` only takes a flat image, so this is the
only way the Dock shows the real icon and its appearances. A stamp of the `.icon`'s hash skips the compile
when nothing changed; reinstalling Electron undoes the patch and the next start redoes it. That bundle is only
ad-hoc signed with no sealed resources, so the edit doesn't break a signature. Without Xcode it warns once,
stamps the failure and the Dock keeps Electron's icon; the selected Xcode is part of the hash, so switching
it retries.

**The Dev page's icon gallery fetches the files from the dev server at runtime** rather than importing them, so
none of them end up in the packaged bundle. It unpacks ICO and ICNS entries itself, since Chromium shows only
one size of an ICO and can't show an ICNS at all.

**The DMG window's background comes from the same script** (`assets/dmg/background.png` and its `@2x`, which
appdmg picks up for Retina). Finder draws the app and Applications icons over it, so the arrow only lines up
because the script and `MakerDMG` both read `scripts/dmg-layout.ts`: move icons there, not in either file. No
"drag to Applications" text, since resvg loads no fonts. The background is light, so Finder's labels may be
hard to read when the Mac is in dark mode; check both when it changes. Only builds on macOS (appdmg drives
Finder through AppleScript, so the first make may ask for Automation permission). Build it with plain
`npm run make`: `electron-forge make --targets @electron-forge/maker-dmg` makes a fresh maker without this
config, so the DMG gets Electron's stock background.

**The Windows install splash comes from the same script too** (`assets/squirrel/install.gif`, `MakerSquirrel`'s
`loadingGif`): a GIF is all Squirrel can show, in a borderless window the GIF's size, on a `Setup.exe` run and not on an
update. It copies the app's splash, reading its loading bar from `logoPulse.ts`, so the install leads into the first
launch. Always dark, and no text but the name, since one file serves every theme and language; opaque with square corners,
since GIF transparency has no soft edges. Squirrel waits about 4 seconds before showing it and has no setting for that, so a
faster install never does. `scripts/gif.ts` encodes it, for the same reason the script packs the ICO.
`wordmark-dark.svg` is the name outlined once from Figtree 800; redo it if `AppLogo.vue`'s wordmark changes.

## Dependencies

**`dependencies` holds only what the main process loads at runtime.** Forge copies that tree into the app's
`node_modules` (`vite.main.config.mts` leaves it out of the main bundle), so a package there ships whole. What
only the renderer uses (vue, vue-router, vue-i18n, pinia, monaco-editor, marked, dompurify, the Figtree font) is
compiled into its bundle and is a dev dependency: as production ones they shipped a second time, 106 MB unpacked,
76 of it Monaco. Its license still has to ship, so it goes in `BUNDLED` in `scripts/generate-notices.ts`;
`notices.test.ts` fails on an import under `src/` whose package is in none of the lists. `pdfjs-dist` stays, since
main reads PDFs with it. The `ignore` filter in `forge.config.ts` also drops `node_modules/.*`: packager
prunes dev packages but not the caches tools leave there (`.vitest-cache`, `.vite`), 300 MB of a local build.

**drizzle-orm and drizzle-kit are pinned exactly** (sc-179). Drizzle publishes commit-tagged builds like
`1.0.0-rc.5-5935859`, which a caret range treats as newer than `rc.5`, so `^` drifts onto branch builds.

**electron takes a caret range, not an exact pin** (sc-179). An exact pin missed four high security patches.
Caret stays within the major. Electron supports only the latest three majors, so the major needs bumping
about every 8 weeks. Electron 45 needs macOS 13+ and ships no 32-bit Windows or Linux armv7l builds.

**Monaco vendors its own DOMPurify** (`esm/vs/base/browser/dompurify/`) and doesn't load the npm copy that
`npm audit` flags under it. Only a Monaco release updates what it runs. The `monaco-editor > dompurify`
override only quiets audit: the 3.4.x advisories are `SAFE_FOR_TEMPLATES` bypasses, and Monaco never sets it.

**`overrides` force patched transitive deps** that their parents' ranges hold back: tar 8, node-gyp 13 (12 can't
unpack Node's headers with tar 8; npm then drops the optional `appdmg`, whose native deps fail to build, without a
word, and the dmg maker has nothing to load), and glob 14 and minimatch 11 in place of glob 10/13 and minimatch
9/10 (same named exports). glob 7 can't be lifted that way, since its default export is a different API. svgo 3,
under vite-svg-loader (build only), gets css-select 7 and css-what 8. In `site/`, VitePress 1 asks for vite 5, which
gets no more fixes, so it runs on vite 6; vitest shares that copy. Drop that one when VitePress 2 is stable.

**Accepted audit leftovers**, all from forge makers already at their latest version: glob 7 under
electron-winstaller, electron-installer-common and rimraf 2 (squirrel, deb, rpm), and image-size under appdmg
(dmg). They only run while packaging, on our own files. Recheck when the makers update.

## Licensing

**AGPL-3.0-or-later.** It has to be a v3: some production deps are Apache-2.0 (`detect-libc` under
libsql), which GPLv2-only can't take. A paid tier stays possible through the CLA (sc-137).

**The CLA is a license with a right to relicense, not an assignment** (sc-137). Contributors keeping copyright
puts off fewer of them, and the relicense right is all a paid tier or app-store build needs. `CLA.md` adapts the
Apache ICLA; CLA Assistant Lite (`.github/workflows/cla.yml`) records signatures on the `cla-signatures` branch,
kept off `main` so its commits never meet branch protection. Its `cla` check is required on `main`
("Repository settings" below).

**`src/shared/openResume/` is OpenResume's parser, copied in** (sc-368). AGPL-3.0, so it fits under ours;
its notice is in `THIRD_PARTY_NOTICES.txt` and its README names the upstream commit and every change.

**`mammoth` reads .docx for the resume import** (sc-327). BSD-2-Clause, with permissive deps (jszip taken under
MIT); main only, so its notices come from the generated npm list.

**Onboarding asks users to accept the terms, not the license.** AGPL section 9 says running the program
needs no acceptance, so the license is shown as information and `acceptedTosTimeStamp` dates the terms
only. Settings → About shows that date, the bundled `LICENSE` and a source link to the `v<version>` tag,
which assumes releases are tagged that way.

**npm notices are generated, not committed.** `scripts/generate-notices.ts` walks the production
dependency tree as installed (so only this platform's optional native packages), plus the renderer's packages
in `BUNDLED` with their trees, plus `electron`, `tailwindcss` and `vite` without their deps (`SHALLOW`),
since their code ends up in the build. Forge's
`generateAssets` hook writes `.generated/npm-notices.txt` on every start and package; About shows it after
`THIRD_PARTY_NOTICES.txt`. A new dev dependency whose code reaches the renderer bundle belongs in one of the
two lists. Node's own license, for the CLI, is copied from its download and shipped as `node-notices.txt`.

## Updates

The app side is `main/update/` (electron-free, tested) and `main/app/autoUpdate.ts`; the release side
is "Releases" below.

**Windows and macOS install updates themselves; Linux only links to the release** (`updateModeFor` in
`shared/appUpdate.ts`). A `.deb` or `.rpm` can't replace itself. Squirrel.Mac refuses an unsigned app, so
macOS joined once its builds were signed and notarized; a local unsigned `make` fails its update checks.
A Mac copy outside Applications only notifies: Squirrel.Mac can't replace an app on the mounted DMG or one
translocated from Downloads, and timed checks fail unseen, so it would never update and never say why.
The macOS app is universal, and update.electronjs.org serves the `-universal` zip to both `darwin-x64` and
`darwin-arm64`, so the feed URL keeps the running arch.

**Squirrel's feed is update.electronjs.org, not a server of ours.** It reads the repo's GitHub releases,
so it needs a public repo, and each release must upload the Squirrel `RELEASES` file and `.nupkg` files
beside `Setup.exe` (and, for macOS, a zip whose name has `darwin` or `mac` and the arch). It calls
`autoUpdater` directly rather than `update-electron-app`, since that package brings its own dialogs and
the app shows the state itself.

**The notify path reads `releases/latest`, which skips drafts and pre-releases**, so a beta tag is
never offered to a stable install, and a tag that isn't a semver version is never offered at all.

**Only a check the user starts shows progress or failure.** A timed check that fails keeps what the last
one found, so going offline doesn't take the sidebar's "Update available" away. Timed checks are a device
setting, on by default (`updateChecksEnabled`): unlike telemetry they send nothing about the user, and
an install that never updates is worse for them.

**The first run after a Squirrel install skips the startup check**: Squirrel still holds its lock then,
and the check fails.

**One check runs at a time, and Squirrel gets 60 seconds to answer.** A click during a timed check joins
it. Squirrel answers only by event, so a check it never answers would spin the button and block every
later one; the limit stops at "found one", since a download can take as long as it takes. A download
that errors always shows as failed, even from a timed check, or "Downloading" would hold off every
later check.

**The dev tools' "Update state" is set in main, not faked in the renderer** (`setPreview` in the updater),
so the sidebar and About show the same state through the same push, a page reload keeps it, and the
real state carries on underneath. While one is set, check and install do nothing.

## Releases

`.github/workflows/release.yml` (sc-134, sc-133, sc-247). To cut one: set `version` in `package.json`
(`npm version <v> --no-git-tag-version`), land it on `main`, then tag that commit `v<version>` and push the
tag. The workflow builds on a Windows, a macOS and a Linux runner and collects the files in a draft GitHub
release. Install from the draft, then publish it by hand. Run from the Actions tab instead (`workflow_dispatch`),
it is a dry run: the same builds as workflow artifacts, and no release.

**The release is a draft because nothing sees a draft.** update.electronjs.org, the app's `releases/latest`
check and the site's download page all skip it, so a bad build costs a deleted draft, not an update pushed to
every install. CI starts a packaged build on Linux only, unsigned and not installed (`testing.md`, "Packaged build");
installing from the draft is the only test of the rest.

**Betas are published as normal releases, not GitHub pre-releases** (`1.0.0-beta.N`). Everything above skips a
pre-release too, so a beta marked as one would never update and never reach the download page. Once 1.0.0 is
out, a later beta must be marked pre-release, or stable installs are offered it.

**From beta.10 the Windows package is labelled `betax10`** (`scripts/squirrel-version.ts`). electron-winstaller packs
`1.0.0-beta.10` as `1.0.0-beta10`. Squirrel's updater orders that right, but the launcher it leaves in the install
folder compares labels as text and would keep opening `app-1.0.0-beta9` after the update. Only the `.nupkg`, `RELEASES`
and the `app-` folder carry the `x`; the tag and the app's own version stay `1.0.0-beta.10`. Forge's list of made files
still names the `.nupkg` without it, so find that file by glob, as the release workflow does.

**The rpm spec is electron-installer-redhat's with one path changed** (`rpmSpecTemplate` in
`config/forge.config.ts`): its `cp usr/*` assumes rpmbuild's working directory from before rpm 4.20, and its latest
release (4.0.0) still does. Patched at build time, not copied into the repo, so the rest tracks upstream; drop it
when upstream fixes the path.

**A failed Windows signature says nothing by default**, so the Make step sets `DEBUG` for packager's signing and a
step prints `electron-windows-sign.log`, the only place Squirrel's signing helper reports signtool's error.
`signWithParams` is an array because Squirrel signs through @electron/windows-sign 1.x, which keeps the quotes
when it splits a string, where packager's 2.x strips them.

**The tag must equal `package.json`'s version**, and the build fails first if it doesn't: the app reports that
version, and both updaters compare a release's tag against it.

**Installers are uploaded under fixed names only**, the ones `installers.ts` links to ("Site" above); the tag
in the URL already versions them. The files the updaters read keep Forge's names: Squirrel's `RELEASES` and
`.nupkg`, and the macOS `.zip`, which must keep `darwin` and `universal` in its name for the feed to find it.

**Signing is on only where its secrets are set**, read from the environment by `config/forge.config.ts`. A
local `npm run make`, a fork, or a run before the secrets exist builds unsigned.

**The secrets are in the `release` environment, not the repository**, and that environment allows only `main`
and `v*` tags. A workflow on any other branch can't read them, and a dry run from another branch stops at the
gate; a dry run from `main` is signed, which tests signing without a release. Set one with
`gh secret set <NAME> --env release` (it prompts, so the value stays out of shell history), the certificate
with `[Convert]::ToBase64String([IO.File]::ReadAllBytes('<file>.p12')) | gh secret set MAC_CERTIFICATE_P12 --env release`,
and a variable with `gh variable set <NAME> --body <value>`. The Azure client secret expires (two years at
most) and the Developer ID certificate after five; a signing failure on an unchanged workflow is likely one of them.

- macOS: `osxSign` with the Developer ID Application certificate, imported into a keychain made for the job,
  then `osxNotarize` with an Apple ID and an app-specific password. Secrets: `MAC_CERTIFICATE_P12` (the
  exported `.p12`, base64), `MAC_CERTIFICATE_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`,
  `APPLE_TEAM_ID`.
- Windows: Azure Trusted Signing through `windowsSign`, on packager (the app's files) and on Squirrel
  (`Setup.exe`, `Update.exe`). signtool loads Microsoft's dlib, which signs as an app registration holding the
  "Trusted Signing Certificate Profile Signer" role. Secrets: `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`,
  `AZURE_CLIENT_SECRET`. Repository variables: `AZURE_SIGNING_ENDPOINT` (the account's region URL, such as
  `https://eus.codesigning.azure.net`), `AZURE_SIGNING_ACCOUNT`, `AZURE_SIGNING_PROFILE`.
- Sentry: `SENTRY_AUTH_TOKEN`, for uploading source maps (`telemetry.md`, "Source maps"). Not a signing secret, and
  the one a tagged build can't go without.

**The release workflow runs the packaged CLI on every OS** (`status`, with no Node on PATH), from the signed build
and from inside the deb and the rpm: signing, the universal merge and the packagers all rewrite binaries, and a CLI
that lost its injected script would start as plain Node. `rpmSpecTemplate` turns off rpmbuild's strip for that
reason, and `build-cli.ts` drops the signature node.exe comes with, since injecting breaks it and signtool can
refuse to sign over a broken one. It also checks that the packages' `/usr/bin/two-weeks` is the CLI and their menu
entry the app (`linuxCommands` in `forge.config.ts`).

**The macOS build is universal, made on an arm64 runner.** Packager builds an x64 and an arm64 app and
`@electron/universal` merges them, so the job fetches pandoc, typst and the CLI's Node for both (the merge joins each pair
into one fat binary) and adds the x64 twin of every prebuilt native package npm installed for arm64
(`@libsql/darwin-*`, `@napi-rs/canvas-darwin-*`). Both twins then sit in both slices, identical, which the
merge only allows for files `osxUniversal.x64ArchFiles` names. A new production dependency with per-arch
prebuilt binaries needs adding in both places.

## Repository settings

Set on GitHub, not in the repo, so this is the record. `gh api repos/arc-menace/two-weeks/rulesets` lists the
rulesets, and Settings, Rules shows them.

**`main` takes changes by PR, squash-merged, with the `check` (CI) and `cla` checks green.** No approval is
required, so the owner merges their own PRs. No force push, no deletion, linear history. The required checks
are matched by job name: renaming the `check` job in `ci.yml` or the `cla` job in `cla.yml` leaves every PR
waiting on a check that never reports, until the `main` ruleset names the new one. `site.yml`'s build is not
required, since a check that only runs for some paths would block every PR it skips.

**The repository admin role bypasses both rulesets**, which today is the owner alone. A direct push to `main`
still works for them and still runs CI; it is for a fix that can't wait on a PR, not the normal path.

**Only an admin can create, move or delete a `v*` tag** (the "release tags" ruleset): such a tag starts a
signed release build.

**Squash is the only merge method** and merged branches are deleted. The squash commit takes the PR's title
and description, so those are what `main`'s history reads.

**An Actions policy allows `pull_request_target` for `cla.yml` alone** (Settings, Actions, Policies). GitHub
blocks that event on public repositories by default, since it runs with write access on a fork's PR, and
without the policy the CLA workflow fails at startup and its required check never reports. The policy names the
events that workflow may run on, so a new trigger in `cla.yml` needs adding there too. Any other workflow that
wants `pull_request_target` stays blocked, on purpose.

**Environments**: `release` holds the signing secrets and the Sentry token ("Releases" above) and `github-pages` is the site's
deploy target ("Site" above); both run only from `main` and `v*` tags.

**Code scanning is CodeQL's default setup**, with no workflow or config file here. It flags patterns, so tests,
dev fixtures and code whose output is parsed or sanitized later raise false alarms: dismiss those on GitHub
(Security, Code scanning) with a reason, which later scans keep. GitHub ignores suppression comments in code, and
leaving folders out of the scan would mean keeping our own CodeQL workflow instead.

**Also on**: private vulnerability reporting (what `SECURITY.md` points to), secret scanning with push
protection, and Dependabot alerts and security updates. The default `GITHUB_TOKEN` is read-only; each workflow
asks for what it needs.
