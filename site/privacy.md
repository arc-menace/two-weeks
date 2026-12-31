---
title: Privacy
description: What two weeks stores, where it stores it, and every time it connects to the internet.
---

<script setup>
import { data as dataPaths } from './.vitepress/theme/dataPaths.data'
</script>

# Privacy

two weeks has no accounts and no server. What you enter stays in files on your computer. This page
lists every time the app connects to the internet and what it sends.

## What stays on your computer

Your applications, companies, contacts, notes and journal are in one SQLite file:

<ul>
<li v-for="{ os, path } in dataPaths" :key="os">{{ os }}: <code>{{ path }}</code></li>
</ul>

Company logos, contact photos, files you attach and AI chats are in folders next to it. So are the
version history of your resumes and the backups the app makes before a restore and before some updates.
Resumes and cover letters are in `Documents/two weeks`, or the folder you pick in Settings.

To back up your data, use "Back up now…" under Data in Settings, and copy your resume folder. The backup is
a zip file saved where you choose, and it isn't encrypted. [Back up your
data](/guide/getting-started#back-up-your-data) covers what it holds and how to move to another computer.

To remove your data, quit two weeks, then delete the folder that holds the SQLite file, your resume folder
and any backups you saved.

## When the app goes online

Only for the features below. Each request the app makes itself names two weeks as the client;
the Windows and macOS updaters and the AI tools send their own. Apart from the AI
features, which are off unless you turn them on, none of them include your notes, contacts, resumes
or the status of your applications.

### Adding a listing from a link

two weeks downloads the page at the link you paste. For Greenhouse, Lever, Workable, ADP
and Flo Recruit it also, or instead, reads the same posting from that site's public job API, and a
company careers page that embeds a Greenhouse posting leads to Greenhouse's API too. Workable is
also asked for the employer's name. The sites see those requests, and nothing else.
LinkedIn's terms don't allow automated reading, so two weeks doesn't read LinkedIn links.

When you import a spreadsheet and choose to read its listing links, the same happens for each row's
link, a couple of seconds apart per site.

### Company logos

When a company has a website, two weeks downloads its homepage and the icon files that page points
to, to find a logo. That includes a company website filled in from a listing while you add an
application, before you save it. Those files are usually on the company's own site or the host it
serves its images from. No logo service is asked.

### Company profiles

For each company with a website, two weeks looks up public facts about it (size, headquarters, job
boards) and refreshes them every 30 days. The lookup runs when you save the website, when you open
the company, and when the app starts, for every company whose facts are missing or out of date.
These requests go to:

- **The company's own site:** its homepage, about page and careers page.
- **DNS:** the domain's mail and verification records, through your computer's usual DNS resolver.
- **Its job board's public API**, if it has one (Greenhouse, Lever, Ashby, Workable, SmartRecruiters,
  Recruitee or Workday). Sent: the company's name on that board. When the company's site links to no
  job board, Greenhouse is asked whether it has one under the company's name or domain.
- **[Wikidata](https://www.wikidata.org)**. Sent: the company's website domain and name.
- **[Wikipedia](https://en.wikipedia.org)**, for the article Wikidata links to. Sent: the article's
  title.
- **[GLEIF](https://www.gleif.org)**, the public register of legal entities. Sent: the company's
  legal name or registration number.

- **[SEC EDGAR](https://www.sec.gov/edgar)**, for US public companies. Sent: the company's SEC
  registration number. Each request names two weeks' contact address, contact@two-weeks.net, as the
  SEC requires, not yours.
- **two-weeks.net**, for a daily copy of the SEC's list of public companies and a small file that
  can pause any of these registries. Nothing about the company is sent. If two-weeks.net can't be
  reached, the list comes from sec.gov instead, which is sent nothing about the company either.

Wikidata, Wikipedia, GLEIF, the SEC and sometimes Greenhouse learn which companies you track. They
don't learn who you are beyond your IP address, which any website sees.

### AI features

The AI features run an AI tool on your computer, signed in with your own account there:
[Claude Code](https://claude.com/claude-code), Codex, GitHub Copilot or Antigravity, whichever you pick
in Settings. two weeks gives it the prompt, which can include a job listing, your journal entries or
your resume, and the tool sends it to its maker: Anthropic for Claude Code, OpenAI for Codex, GitHub
for GitHub Copilot, Google for Antigravity. That is covered by your agreement with them and their
privacy policy ([Anthropic's](https://www.anthropic.com/legal/privacy),
[OpenAI's](https://openai.com/policies/privacy-policy/),
[GitHub's](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement),
[Google's](https://policies.google.com/privacy)). two weeks never receives a copy. AI providers may
also keep a copy of each conversation in their own history. What they keep is up to them, and two
weeks doesn't know or control it. The rest of the app works without any of them.

With "Local model", a model server running on your computer (Ollama, or one such as LM Studio that
speaks OpenAI's API), the prompt stays on your computer: the app accepts only an address on your
computer and refuses a redirect to another one.

"Research with AI" on a company is the one AI feature that goes on the web. It works only after you
turn on "Allow web search" in Settings, and not with "Local model". Your provider looks the company
up and reads the pages it finds, so the search provider and those sites see the requests.
The prompt holds the company's name, website and the facts in its profile, plus the reviews link and
rating you saved for it. Your notes and applications are not sent.
Claude Code and Antigravity may search the web and read pages and nothing else: no files, no
commands. Codex and GitHub Copilot can't be limited as strictly.

### Things that never go online

Rendering resumes to PDF (pandoc and typst run on your computer), the `two-weeks` command-line tool
(it talks to the app on your computer, not over the network), and everything else in the app.

Links you click open in your web browser, not in two weeks.

### Spell checking

Spell checking uses the checker built into Electron, the framework two weeks is made with. On macOS it
uses the system's own dictionaries. On Linux, and on Windows for a language Windows has no
dictionary for, Electron downloads that language's dictionary from Google's servers the first time
it's needed. The request names the language, nothing you typed.

### Updates

two weeks checks for a newer version 30 seconds after it starts and every 6 hours after that. You can
turn this off under Settings → About → "Check for updates automatically"; "Check for updates" there
still checks when you click it.

- **Windows, and macOS when the app is in the Applications folder:** the app asks
  update.electronjs.org (run by the Electron project) whether there is a newer version, sending only
  the app's version, the system (Windows or macOS) and the processor type (such as x64). A newer
  version downloads from GitHub Releases and installs when you restart.
- **Linux, and macOS when the app is anywhere else:** the app asks GitHub's API (api.github.com) for
  the latest release, sending nothing but the request itself and the app's version in its user agent.
  Nothing downloads: the app shows a link to the release page.

Both services see your IP address, as any website does.

## Usage data and crash reports

<!-- Must match shared.telemetry.description in src/i18n/en.json and docs/telemetry.md. -->

On by default. Setup shows the "Share anonymous usage data" switch beside the terms, and nothing is sent
before you accept them. You can turn it off there, or at any time in Settings under Data. While it's off
nothing is sent, and turning it off stops sending at once. Errors from while it was off are never sent.

When it's on:

- **Crash reports** go to [Sentry](https://sentry.io), stored in the EU (Germany). A report holds the
  kind of error, its message, where in two weeks' own code it happened, the app version and whether
  you're on macOS, Windows or Linux. Before it leaves your computer, two weeks removes from the message
  anything in quotes, web and email addresses, file paths in your home folder and record ids, and keeps
  only its own files in the list of where it happened. Memory dumps of a crashed process are never sent.
- **Usage events** go to [Aptabase](https://aptabase.com), stored in the EU. An event says that you
  used a feature, such as adding an application, a timeline step, a company or a journal item,
  exporting a document, changing a setting or running an AI tool, with a few fixed choices about it:
  the kind of step or document, whether it worked, counts as ranges ("2-5") rather than exact numbers,
  and whether it came from the app, the `two-weeks` command or an AI agent using it. AI events also
  say which AI provider you use (Claude Code, Codex, Antigravity, GitHub Copilot or a local model),
  never the model's messages. The one piece of text sent is when you add an application: the
  website its listing link is on, by domain only (`greenhouse.io`, `acme.com`), never the rest of the
  link. It tells us which job sites are worth reading listings from. Each event also carries the app
  version and the name of your operating system. Versions after 1.0.0-beta.4 also send which of the
  app's languages you use (such as English or German) when you finish setup or change it, not the
  language your computer is set to. Versions after 1.0.0-beta.5 also send, when you quit, one event for
  each resume or cover letter you edited: whether you edited it by hand, with AI or both. It never
  includes the document's text or name. Versions after 1.0.0-beta.7 also send one event the first time
  you use the app each month, so we can count how many people use it. To send it only once, the app
  saves the month it last did on your computer.

Neither carries an id. There is no account, install or device id, and nothing saved on your computer
ties one report to another. Your notes, contacts, resumes, job titles and company names are never
sent; the one thing about an application that is sent is the listing link's domain above, which for a
company's own careers site is that company's domain.

Like any website, both services see your IP address when the app connects, and neither stores it.
Sentry uses it to look up your approximate location, country and city, and keeps that with the report.
Aptabase uses it to look up your country and region, and mixes it with the request's details into a
code that changes every day, to count daily users.

Because nothing identifies you, neither we nor these services can tell which reports are yours, so
there is nothing to look up or delete on request. See [Sentry's privacy policy](https://sentry.io/privacy/)
and [Aptabase's](https://aptabase.com/legal/privacy).

## This website

two-weeks.net sets no cookies. It is hosted on GitHub Pages, and downloads come from GitHub Releases.
GitHub keeps server logs, including IP addresses, as described in the
[GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

The site counts visits with [Umami Cloud](https://umami.is), which uses no cookies and doesn't store
your IP address ([Umami's privacy policy](https://umami.is/privacy)). For each page you open it
records the address, the site that linked you here, your browser, operating system, screen size,
language, and the country and city your IP address points to. It also records these actions:

- Pressing a Download button: which button, and on the download page also which installer, which
  version, and which operating system the page detected.
- On a phone, pressing the download page's button to share or copy its link, or its link to email
  it: which of the three. Not where it went.
- Following a link to another site: the address, without anything after a `?` or `#`.
- Turning the home page's "AI features" switch on or off, and switching between light and dark.
- Using the company lookup: whether it found the company and how many sources had something. Not
  what you typed.
- Landing on an address that doesn't exist.

A content blocker that blocks Umami stops all of this; the site works the same without it.

The light or dark theme you pick and the position of the home page's "AI features" switch are
remembered in your browser's local storage. They are never sent anywhere.

Searching the docs runs in your browser, on an index it downloads from this site when you open the
search. What you type isn't sent anywhere.

The company lookup on the home page runs in your browser, and only when you press "Look up". It sends
the website address you typed, or the company's name or registration number found from it, to:

- **[Wikidata](https://www.wikidata.org)** and **[Wikipedia](https://en.wikipedia.org)**.
- **[Cloudflare DNS](https://developers.cloudflare.com/1.1.1.1/privacy/public-dns-resolver/)**, to
  read the domain's mail and verification records. The app uses your computer's own DNS resolver
  instead; a web page can't.
- **[Greenhouse](https://www.greenhouse.com)**, to check for a job board under the company's name.
- **[SEC EDGAR](https://www.sec.gov/edgar)** and **[GLEIF](https://www.gleif.org)**, when the company
  turns out to be listed or registered there.
- **The company's own website**, for its icon: `/apple-touch-icon.png`, then `/favicon.ico`. No logo
  service is asked, and the site isn't told which page the request came from.

These services see the request come from your browser and your IP address. two-weeks.net itself
receives nothing about the company.

<!-- Keep the Umami list above in step with theme/analytics.ts and every data-umami-event. -->

## Contact

Questions about privacy: [contact@two-weeks.net](mailto:contact@two-weeks.net).
