---
title: Companies
description: Add and research the companies you apply to, and how two weeks looks up a company's logo and public profile, from which sources, and what it sends.
---

# Companies {#companies}

Companies holds every company you track, across all of your job searches. Use it to read up on a
company before you apply or interview, to keep your own notes on it, and to see everything you have
going there. Give the app a company's website and it finds the logo and a profile of public facts
for you.

Shortcuts on this page are written with Ctrl. On macOS, use Cmd instead.

## Add a company {#add-a-company}

<!-- covers COMP-LIST-3, COMP-LIST-5, COMP-LIST-6, COMP-LIST-7, PICK-1 -->

Most companies arrive on their own: adding an application creates its company. Add one here when
you want to watch a company you haven't applied to yet.

Click "Add company" and enter the company's website, its name, or both. The website is worth
giving: the app reads the site to fill in the name, and the logo and profile lookups both start
from it.

If the name or website matches a company you already have, the dialog offers to open that one
instead of creating a duplicate.

## Read the profile {#read-the-profile}

<!-- covers CO-7, CO-10, CO-12, COMP-LIST-18 -->

Once a company has a website, its page fills in with a profile: a tagline and summary, then facts
such as industry, founding date, headquarters, headcount, stock listing, parent company and CEO.
Hover a fact to see which source it came from.

Under the facts are the open roles on the company's job board, which tells you whether it is hiring
and where, and links to the company on LinkedIn, Glassdoor, GitHub and other sites.

The profile comes from the company's own website and free public registries. It does not use AI,
and it works with AI features off. The app refreshes it about once a month, and "Refresh" runs it
on demand. A small or private company is often in none of the registries, so its profile holds only
what its own site and job board say.

Looking a company up means a few outside services are asked about it. See
[What the lookup sends](#what-the-lookup-sends).

## Keep your own notes and rating {#keep-your-own-notes-and-rating}

<!-- covers CO-6, CO-30, CO-42 -->

The profile is the public picture. The rest of the company page is yours: the website, a phone
number, a rating from 1.0 to 5.0, a link to a reviews page, and notes in markdown. Write down what you hear from people who work
there, or what you thought after an interview, and it is there the next time the company posts a
job.

Edits are saved when you click "Save". A new name shows at once everywhere the company appears.

## Fix or replace the logo {#fix-or-replace-the-logo}

<!-- covers CO-2, CO-4 -->

The app picks a logo from the company's own website. When it finds none, or picks the wrong image,
click "Find logo" to try again or "Choose image…" to use your own. An image you chose is never
replaced by a lookup, and a logo you removed stays removed until you ask for one again.

## Research a company with AI {#research-a-company-with-ai}

<!-- covers COMP-LIST-11, CO-26, CO-27, CO-28 -->

Research goes further than the profile, and is useful before an interview. Your AI provider
searches the web for the company and proposes updates to its page. It needs AI features on and
Claude Code or Antigravity as your provider. See [AI setup](/de/guide/ai).

1. On the company page, click "Research with AI". You can leave the page while it runs.
2. When it reads "Research is ready.", click "Review".
3. Untick any change you don't want, edit the notes it wrote if you like, and click "Save".

Nothing is written to the company until you save. Each proposed change comes with the source it was
taken from, so you can check it. The notes are added after your own, never in place of them.

[What research proposes and sends](#what-research-proposes-and-sends) has the rest.

## See your applications, contacts and offices {#see-your-applications-contacts-and-offices}

<!-- covers CO-8, CO-9, CO-13, CO-15, CO-32 -->

The rest of the company page ties the company to your search.

"Applications" lists every application at the company, in any job search. Click one to open it.

"Contacts" lists the people whose "Works at" is this company. Click an email, phone number or
profile link to use it, or "Add contact" to add someone. See [Journal](/de/guide/journal) for more on
contacts.

"Locations" are the company's offices. Enter the commute time and distance for one, and an
application tied to that office shows the commute on its listing. See
[Fill in the listing](/de/guide/applications#fill-in-the-listing).

## Find a company {#find-a-company}

<!-- covers COMP-LIST-1, COMP-LIST-2, COMP-LIST-15, COMP-LIST-16, COMP-LIST-19 -->

The list is grouped by where you stand with each company, so the ones you are dealing with now come
first:

- "In play" has the companies with an open application in your current job search. Each card shows
  where that application stands and what is scheduled next.
- "Other applications" has the companies you have applied to, in any job search, with nothing open
  now.
- "No applications yet" has the companies you are watching.

Search matches a company's name, notes and website. The buttons above the list filter it to
companies with or without applications, and "Sort by:" orders it by recent activity, name, your
rating or open roles.

Click a company to open its page. Ctrl+click opens its website instead.

## Delete a company {#delete-a-company}

<!-- covers CO-23, CO-24, CO-25, BG-7 -->

Click the trashcan beside the company's name. If the company has applications, the dialog says how
many, and "Move" lets you put them under another company first. Otherwise the applications are kept
and show no company.

The company's locations are deleted with it. Its contacts are kept, with no company.

Undo (Ctrl+Z) brings the company back. A deleted company is removed for good the first time the app
starts more than 30 days later.

## How it works {#how-it-works}

The rules behind this page, including every source the app asks about a company and what each one
is sent.

### What counts as in play {#what-counts-as-in-play}

<!-- covers COMP-LIST-2 -->

A company is "In play" when it has an application in your current job search that is still open:
you applied or got further, and it hasn't ended in an acceptance, a rejection, a withdrawal or
ghosting.

### How the logo is found {#how-the-logo-is-found}

<!-- covers CO-2, CO-4, CO-7, CO-21, BG-4 -->

When a company has a website, the app downloads that site's homepage and the icon files the page
points to, and picks a logo from them. Those files are usually on the company's own site, or on the
host it serves its images from. No logo service is asked.

The lookup runs when you save a new website, and again at launch for companies whose logo is missing
or more than 90 days old.

When the website is a page on a shared site, such as LinkedIn, GitHub or a job board, no logo is
looked up, because the logo there belongs to the platform and not the company.

### When the profile is looked up {#when-the-profile-is-looked-up}

<!-- covers CO-7, CO-10, CO-11 -->

The profile needs a website. The lookup runs when you save a new website. It runs again when the
app starts or you open a company, for any company whose profile is missing or more than 30 days
old. So every company you track with a website is looked up about once a month, whether or not you
open it.

As with logos, a website that is a page on a shared site is not looked up.

### Where the profile looks and what it gathers {#where-the-profile-looks-and-what-it-gathers}

<!-- covers CO-12 -->

| Source | What the app reads from it |
| :- | :- |
| The company's own site: its homepage, about page and careers page | The tagline and summary, links to the company on other sites, its job board, and any legal name, founding date, headcount or address the site publishes |
| The company's job board, when it uses Greenhouse, Lever, Ashby, Workable, SmartRecruiters, Recruitee or Workday. When the site links to no board, the app checks whether Greenhouse has one under the company's name | The number of open roles, with a breakdown by team and location |
| DNS, the public records for the company's domain | Which email provider the company uses, and other tools its records name |
| [Wikidata](https://www.wikidata.org) and the Wikipedia article it links to | Industry, founding date, headquarters, headcount, parent company, CEO, stock tickers and a summary |
| [SEC EDGAR](https://www.sec.gov/edgar), for US public companies | Legal name, industry, tickers, where it is incorporated and its address |
| [GLEIF](https://www.gleif.org), the public register of legal entities | Legal name, jurisdiction and headquarters |

A company is matched in the registries by its website, a stock ticker or a registration number. A
name is used only when it is an exact match and the only one, so a different company with a similar
name is not picked up.

### What the profile shows {#what-the-profile-shows}

<!-- covers CO-12, COMP-LIST-18 -->

The facts are legal name, industry, founded, headquarters, employees, stock listing, parent, CEO,
where it is incorporated, email provider and tools. When two sources disagree, a registry wins over
the company's own site, which is often out of date.

You can hide any site's links under "Company links" in [Settings](/de/guide/settings). If you saved a
reviews link of your own, it replaces Glassdoor.

The profile also shows on company cards as the industry, headquarters and number of open roles, and
the AI features that know about a company start from it.

### What the lookup sends {#what-the-lookup-sends}

<!-- covers CO-19 -->

Each source receives only what it needs to find the company:

- The company's own site gets ordinary page requests.
- The job board gets the company's name on that board. Greenhouse may also be asked about a company
  that turns out not to use it, when the app checks for a board under the company's name.
- Wikidata gets the website's domain and the company's name. Wikipedia gets the article's title.
- GLEIF gets the legal name or registration number. The SEC gets the company's SEC number.
- DNS records are read through your computer's usual resolver.

So Wikidata, Wikipedia, GLEIF, the SEC and sometimes Greenhouse learn which companies you track,
though not who you are beyond your IP address. None of your notes, contacts or applications are sent.
[Privacy](/privacy) has the complete list.

### What research proposes and sends {#what-research-proposes-and-sends}

<!-- covers COMP-LIST-13, COMP-LIST-14, CO-26, CO-27, CO-28, CO-29 -->

Research can propose a website, a reviews link, a rating, facts for the profile and notes. Facts you
keep stay through later profile refreshes.

The "Research" tab on the Companies page lists every research job. "Research remaining" there queues
every company that has not been researched yet. Jobs run one at a time and carry on after a restart.

The research prompt holds the company's name, website and the facts in its profile, plus the
reviews link and rating you saved for it. Your notes and applications are not sent. The prompt goes
to your AI provider. The AI may search and read web pages and nothing else.

### Creating a company from an application {#creating-a-company-from-an-application}

<!-- covers PICK-1 -->

You can also create a company while adding an application, by typing a new name in its company box.
See [How a company is matched](/de/guide/applications#how-a-company-is-matched).
