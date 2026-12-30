---
title: AI setup
description: How to turn the AI features on, connect an AI tool installed on your computer, choose models, adjust prompts, and what each AI feature sends.
---

# AI setup

The AI features are optional. two weeks has no AI of its own. It runs an AI tool that is installed on
your computer and signed in with your own account, or a model that runs on your computer, so you
choose the tool and you can see exactly what it is given. This page walks through connecting one
and trying it, then covers models, prompts and what each feature sends.

## Turn AI features on

<!-- covers SET-6, ONB-8, SET-26 -->

Setup asks once, on its last step. If you skipped it then, open [Settings](/guide/settings) and turn
on "AI features" in the AI group.

You can turn it back off at any time. With the switch off, every AI button and chat is hidden and
the rest of the app works as before.

## Pick a provider

<!-- covers ONB-13, ONB-14, SET-42 -->

A provider is the AI tool two weeks runs for you. It works with four command-line tools:

- Claude Code, from Anthropic
- Codex, from OpenAI
- GitHub Copilot, from GitHub
- Antigravity, from Google

If you already use one of these, you are nearly done. Otherwise:

1. Install one, following its maker's instructions. Each is a separate program that runs on your
   account and plan with that maker, so any cost is between you and them.
2. Back in Settings, look under "AI provider". When you turn AI features on, the app looks for the
   tools on your computer and lists the ones it finds. If you installed one while the app was open,
   click "Check again".
3. Pick the one to use.

Every provider runs every feature except one: company research needs a provider that can use the
web, which is any but "Local model", and "Allow web search" turned on.
[What each provider can do](#what-each-provider-can-do) has the details.

### Use a local model instead

<!-- covers SET-42 -->

If you would rather nothing left your computer, pick "Local model" as the provider. two weeks then
runs models on your own computer through [Ollama](https://ollama.com). The prompt never leaves your
computer and there is no account, but replies are only as good and as fast as the model and your
hardware.

A server such as LM Studio that speaks OpenAI's API works too. Set its address under "Server
address" in Settings. Only an address on your computer is accepted.

## Sign in to your provider

<!-- covers SET-66, ONB-17 -->

The provider has to be signed in to your account with its maker. How you do that depends on the
tool.

For Claude Code and Codex, two weeks can start the sign-in. When one isn't signed in, Settings shows
"Claude Code isn't signed in" (or "Codex isn't signed in") under "AI provider".

1. Click "Sign in".
2. Finish in your browser. The sign-in page is the maker's.
3. For Claude Code, paste the code back into the app if the page shows one. For Codex, the app
   notices on its own when you are done.

two weeks does not keep the code.

For GitHub Copilot and Antigravity, sign in with the tool itself. Neither can tell the app whether it
is signed in. A local model needs no sign-in.

## Try it

<!-- covers JRN-AI-1, JRN-IMP-1, APPS-ADD-16, RES-166 -->

With a provider picked and signed in, AI buttons appear across the app. Three good places to start:

- On the [Journal](/guide/journal) page, click "Import from resume" to have the AI fill in your work
  history from a resume you already have, or "Interview me" on a job to have it ask you about that
  job and draft the highlights.
- When [adding an application](/guide/applications), click "Read with AI" to fill in a listing the
  first read got wrong.
- On the [Documents](/guide/resumes) page, open the [AI chat](/guide/resume-ai) on a resume and ask
  for a change.

The AI never saves anything on its own. An interview's draft, imported journal items and company
research wait for your review, and a chat's edits to a document wait for you to accept or reject
them.

Each feature sends your provider only what it needs, and two weeks never receives a copy.
[What each feature sends](#what-each-feature-sends) has the list.

## Choose models

<!-- covers SET-25, SET-44, JRN-AI-2, RES-168, RES-211 -->

You don't have to choose anything: each feature starts on a default. Change a model when you want a
different one of your provider's models for a kind of work.

There are four choices, each shared by related features:

| Features | Where you choose |
| :- | :- |
| AI interview, Import from resume, spreadsheet import help | In the interview or import dialog |
| Resume chat and question chat | The gear button in the chat's header |
| "Read with AI" | Settings, AI, "Listing reader model" |
| Company research | Settings, AI, "Company research" |

Some models also take a thinking level, from Low to Max. A higher level lets the model think longer
before it answers.

Each choice is remembered. Changing your provider resets them to the new provider's defaults.
[Models and their defaults](#models-and-their-defaults) lists what each provider offers.

## Adjust the prompts

<!-- covers SET-59..64 -->

Each AI feature runs on instructions written by the app. If a feature keeps doing something you
don't want, such as using a spelling or a tone you dislike, you can adjust its instructions under
"Prompts" in the AI group in Settings, one feature at a time. There are two ways, and the first is
the one to try.

To add notes, open a feature's row and type in "Notes". Tell it something it should always know or
do. Notes are added after the app's own instructions. This is the safer choice, because the feature
still gets the app's prompt when an update improves it.

To replace the prompt, turn on "Use my own prompt" under "Advanced" and edit the text. The feature
then runs on your text. The app's writing rules, your notes and the reply format it needs still
follow it. When an update changes the app's prompt, the app shows you what changed and lets you take
the new text or keep yours. "Reset to app prompt" goes back at any time.

## Fix a reply that failed

<!-- covers SET-65, SET-67, SET-74 -->

Most failures say what to do. These three come up most:

| What you see | What happened | What to do |
| :- | :- | :- |
| A message that the provider isn't signed in | The provider's login is missing or has expired. | Sign in again as described above, then repeat what you were doing. |
| "The AI sent nothing for 3 minutes" | The app stopped waiting for a reply that stalled. A chat or interview reply that keeps producing output is not cut off. | Send your message again. |
| "The AI lost track, so its reply was dropped" | Every reply has to start with a marker the app asks for, which you never see. A reply without it usually means the AI lost track of its instructions, often in a very long conversation, so the app shows none of it and makes none of its changes. | Try again. |

## Delete old AI conversations

<!-- covers SET-47, RES-212 -->

The app keeps interview conversations, and the chat for each document and application question, in
files on your computer. That is how a chat survives closing its tab or restarting the app.

To clear them out, go to "Data" in Settings and click "Delete old conversations". This deletes every
conversation that has not been updated in 30 days. Conversations that Antigravity keeps in its own
history are managed in Antigravity.

## How it works

### Where a prompt goes

<!-- covers SET-42 -->

two weeks hands a prompt to the provider on your computer, and the provider sends it to its maker:
Anthropic for Claude Code, OpenAI for Codex, GitHub for GitHub Copilot, Google for Antigravity. That
is covered by your agreement with them and their privacy policy. two weeks never receives a copy. A
local model keeps the prompt on your computer.

AI providers may also keep a copy of each conversation in their own history. What they keep is up to
them, and two weeks doesn't know or control it.

[Privacy](/privacy) has the full account of what leaves your computer.

### What each feature sends

<!-- covers JRN-AI-1, JRN-AI-12..14, JRN-IMP-1, JRN-IMP-8, APPS-ADD-16, APPS-ADD-29, APPS-IMP-20, APPS-IMP-21, CO-26, RES-166, RES-169, RES-184, RES-185 -->

| Feature | What it does | What is sent |
| :- | :- | :- |
| AI interview, on the [Journal](/guide/journal) page | Asks about a past job and drafts highlights from your answers. | Your messages, that job and its highlights, and from the rest of the journal your location, links, education, certifications, awards, highlights outside work, notes and skills. Never your email or phone. |
| Import from resume, on the [Journal](/guide/journal) page | Reads a resume file and proposes journal items for you to review. | The text of the resume file and your saved journal, so it can merge into what is there. |
| "Read with AI", when [adding an application](/guide/applications) | Reads a listing's page and fills in its fields and skills. | The listing's page and the names of the skills in your journal. |
| [Spreadsheet import](/guide/spreadsheet-import) help | Matches your sheet's columns to fields, or rewrites rows to fit them. | The sheet's contents. Suggesting a mapping sends the header and the first 20 rows. |
| [Company research](/guide/companies) | Searches the web for a company and proposes facts and notes for you to review. | The company's name, website and profile facts, and the reviews link and rating you saved. Never your notes or applications. |
| [Resume chat](/guide/resume-ai) | Edits a resume or cover letter as you ask. | The document as it is in the editor, its style file, the resume checks you have on, your journal, your default resume template and, for a document linked to an application, that job's listing. Claude Code can also read the other documents in the same resume folder. |
| [Question chat](/guide/resume-ai) | Drafts or changes an answer to an application question. | The question and your answer so far, the application's listing, what the app knows about the company, and your journal. |

Company research is the only feature that goes on the web, and only with "Allow web search" on. Your
provider looks the company up and reads the pages it finds, so the search provider and those sites
see the requests. Claude Code and Antigravity may search the web and read pages and nothing else: no
files, no commands. Codex and GitHub Copilot can't be limited as strictly.

### What each provider can do

<!-- covers SET-42, SET-101, CO-26 -->

The providers differ in one way that matters here: company research works with every provider but
"Local model", which can't use the web.

It also needs "Allow web search", in the AI group in Settings. That is off until you turn it on, and
applies to this computer only. With it off, "Research with AI" on a company's page can't be
clicked and says why, and the "Research" tab on the Companies page is hidden.

Claude Code and Antigravity can be limited to web tools alone. Codex and GitHub Copilot can't, and
Settings warns you when you use one of them. GitHub Copilot can open web pages but not search.

### Models and their defaults

<!-- covers SET-25, SET-44, JRN-AI-2, RES-168, RES-211 -->

The models come from your provider. Claude Code offers Haiku, Sonnet and Opus. Codex and Antigravity
offer the models they list themselves. GitHub Copilot offers only Auto, which lets Copilot pick the
model. A local model offers the models installed on its server.

| Features | Default with Claude Code |
| :- | :- |
| AI interview, Import from resume, spreadsheet import help | Sonnet, Low |
| Resume chat and question chat | Opus, Medium |
| "Read with AI" | Haiku |
| Company research | Haiku |
