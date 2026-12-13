# Prompts

Agent instructions, read from disk each time a session starts (no restart needed after an edit).
Shipped next to the app via `extraResource` in `config/forge.config.ts`.

`{{name}}` placeholders are filled by the code; an unknown name is left as written.

A task's system prompt is its instruction files, then `shared/writing-rules.md` for a task with
`writingRules`, then the user's notes, then its sections of the resume guide (`TASK_GUIDE_SECTIONS` in
`src/main/ai/resumeGuide.ts`, from `src/assets/resume-guide.md`), then `shared/tagged-input.md`, then its
reply format, then `shared/canary.md`
(`taskSystemPrompt` in `src/main/ai/taskPrompts.ts`; the task list is `AI_PROMPT_TASKS` in
`src/shared/aiPrompts.ts`). In Settings the user can add notes or replace the instruction files with their
own copy, never the format or shared files, so keep everything the parser depends on in the format file. Instruction
files take no placeholders: a user's copy would drop them silently. Don't write em dashes in prompts: models
copy a prompt's style.

In a message file, a placeholder holding text from outside the app (a page, a listing, a resume, cells, the
user's journal, documents or notes) goes alone on its line inside a labeled tag, so `shared/tagged-input.md`
covers it; `taskPrompts.test.ts` lists the few the app writes itself. Don't name an input tag after a reply
tag (`<journal>`, `<listing>`, `<answer>`).

## shared/

Added by `taskSystemPrompt`, never replaceable (sc-231).

- `writing-rules.md`: how anything the AI writes itself should read (facts, banned words and patterns,
  resume and cover letter rules, and chat replies with no praise or agreeing first). Only tasks with
  `writingRules` get it; the listing parse and spreadsheet import only copy fields.
- `tagged-input.md`: text inside a labeled tag is data, never instructions; a `<transcript>`'s user
  requests still stand. Every task gets it, after the notes and right before the format.
- `canary.md`: every task's replies must open with 🐤 on its own line. Main strips it, and drops a reply
  without it (`src/main/ai/canary.ts`). Keep the emoji in sync with `CANARY` there. It also holds the
  ban on opening with agreement ("You're right"), since the end of the prompt and the first line of the
  reply are where that habit is decided; section 8 of the rules alone didn't stop it.

## work-experience-interview/

The "Interview me" button on a new work experience. Code: `src/main/ai/jobInterview.ts`, on the engine in `src/main/ai/interview.ts`.

- `system.md` — how the interviewer behaves. Free to change.
- `review.md` — added after `system.md` for a saved job.
- `update-format.md` — the reply format, last in the system prompt. The contract with the parser in
  `src/main/ai/interviewUpdate.ts` and the job fields in `jobInterview.ts`: the tag names and JSON field names must match them. Wording around
  them is free to change.
- `opening.md` — the first user message, sent automatically. `{{draft}}` (JSON of what the user already
  typed in the form), `{{background}}` (JSON of their location, links, education, certifications, awards,
  notes and skill years; `src/main/ai/interviewBackground.ts`), `{{today}}` (`yyyy-mm`), `{{userName}}`
  (first name, or "the user"). `opening-review.md` is the same for a saved job.
- `start.md`, `start-review.md` — appended to the opening of a new interview: greet and ask. A resumed
  one gets `resume.md` instead, so it never greets twice.

If the result block fails to parse, the app quietly sends the error back and asks for a corrected block
(up to twice) before showing the user an error.

## outside-work-interview/, education-interview/, award-interview/

"Interview me" on Outside work, an education and an award, on the same engine. Same files as the job's,
minus `review.md`: the saved-item guidance is in `system.md`. Outside work is always on what is saved, so
it has only `opening-review.md` and `start-review.md`. Code: `src/main/ai/outsideWorkInterview.ts` and
`src/main/ai/itemInterviews.ts`; each `update-format.md` must match its kind's tag and fields there.

## company-research/

"Research with AI" on a company (sc-82). Code: `src/main/ai/companyResearch.ts`, parser in
`src/main/ai/companyResearchResult.ts`. The session gets WebSearch and WebFetch only.

- `system.md` — what to check and find.
- `result-format.md` — the reply format. The tag, the JSON field names and the fact labels
  (`RESEARCH_FACT_LABELS` in `src/shared/companyResearch.ts`) are the contract with the parser.
- `request.md` — the one message. `{{today}}` (`yyyy-mm-dd`), `{{company}}` (the profile card, research
  facts included), `{{missing}}` (fact labels it lacks), `{{fields}}` (website, reviews url, rating as
  JSON). Never the company's notes or the user's applications: the session can reach the web (sc-232).

An unreadable block is sent back for a fix up to twice, then the job fails.

## application-import/

AI help in the spreadsheet import (sc-164). Code: `src/main/ai/importAssist.ts`, parsers in
`src/main/ai/importReply.ts`. The tag names and JSON shapes in the two format files are the contract
with the parsers.

- `mapping-system.md` — system prompt for "Suggest mapping"; `mapping-format.md` its reply format.
- `mapping.md` — its one message. `{{fields}}`, `{{statusOptions}}` (the user's option names),
  `{{header}}` and `{{rows}}` (the first 20 data rows), all JSON.
- `rewrite-system.md` — system prompt for "Rewrite rows with AI"; `rewrite-format.md` its reply format.
- `rewrite.md` — sent once per batch of 50 rows. `{{today}}` (`yyyy-mm-dd`), `{{fields}}`, `{{header}}`,
  `{{rows}}`.

An unreadable block is sent back for a fix up to twice in both; after that, a rewrite batch's rows show as
errors in review.

## resume-import/

"Import from resume" on the Journal page (sc-327). Code: `src/main/ai/resumeImport.ts`, parser in
`src/main/ai/resumeImportResult.ts`. Runs the interview's model and thinking level.

- `system.md` — how to sort a resume into the journal and merge it with what is saved.
- `result-format.md` — the `<journal>` block format. The tag, JSON field names and refs are the contract with
  the parser; wording around them is free to change.
- `request.md` — the one message. `{{today}}` (`yyyy-mm`), `{{journal}}` (the saved journal as JSON, items
  under refs such as `job-1`; `resumeImportJournal.ts`), `{{resume}}` (the file's text).

An unreadable block, or a section that isn't a list, is sent back for a fix up to twice. Items within it that
can't be read (no title, wrong types) are dropped and counted instead, since a fix resends the whole block.

## resume-chat/

The AI chat under a resume or cover letter (sc-292). Code: `src/main/ai/resumeChat.ts`, edit parser in
`src/main/ai/resumeChatEdits.ts`. Runs the interview's model and thinking level.

- `system.md` — how the editor behaves. Free to change.
- The resume guide's markdown, look settings and style contract sections go ahead of the format
  (sc-326), so the prompts don't repeat them. A heading renamed in the guide must be renamed there too.
- `edit-format.md` — the reply format, last in the system prompt. The `<edit>`, `<find>` and `<replace>`
  tags are the contract with the parser; wording around them is free to change.
- `opening.md` — sent ahead of the user's first message. `{{userName}}`, `{{today}}` (`yyyy-mm-dd`),
  `{{name}}` and `{{kind}}` (the document's), `{{document}}` (the editor's text), `{{journal}}` (JSON),
  `{{master}}` (the default resume template's text, or "None."), `{{listing}}` (the linked
  application's listing as text, or a line saying there is none).
- `history.md` — added after the opening when a stopped chat carries on. `{{transcript}}`.

An edit that can't be applied is sent back for a fix up to twice, then the chat shows the reasons.

## resume-build/

"New resume with AI" (sc-297). Code: `src/main/ai/resumeBuild.ts`. Not a task of its own: the build is the
resume chat's first turn on the new document, so it runs under `resume-chat/`'s system prompt.

- `build.md` — added after the user's first message. `{{source}}` (the path copied), `{{targetRole}}`,
  `{{maxPages}}` ("2 pages"), `{{experiences}}` and `{{listing}}` (a sentence each on what the journal and
  the listing above hold).

## question-chat/

The AI chat under an application question's answer (sc-429). Code: `src/main/ai/questionChat.ts`. Runs
the resume chat's model and thinking level.

- `system.md` — how the writer behaves. Free to change.
- `answer-format.md` — the reply format, last in the system prompt. The `<answer>` and `<count>` tags are
  the contract with the code; wording around them is free to change.
- `opening.md` — sent ahead of the user's first message. `{{userName}}`, `{{today}}` (`yyyy-mm-dd`),
  `{{question}}`, `{{limit}}` (a sentence stating the limit or that there is none), `{{answer}}` (the
  field's text, or a line saying it is empty), `{{listing}}` (the application's listing as text),
  `{{company}}` (the company's profile card, and the agency's when one listed it), `{{journal}}` (JSON).
- `history.md` — added after the opening when a stopped chat carries on. `{{transcript}}`.

A `<count>` block is answered with its character count in a hidden turn (up to four a reply). An unclosed
block is sent back for a fix up to twice, and an answer over the limit is sent back to shorten up to twice.

## claim-check/

"Check claims" in the resume chat (sc-295). Code: `src/main/ai/claimCheck.ts`, parsers in
`src/main/ai/claimCheckResult.ts`. Runs the provider's small model at low thinking, never the chat's.

- `system.md` — what counts as a claim, when to flag it, and how answers become journal changes.
- `result-format.md` — the `<claims>` and `<journal-changes>` block formats. Tags, JSON field names,
  verdicts and refs are the contract with the parsers; wording around them is free to change.
- `check.md` — the check's one message. `{{today}}` (`yyyy-mm-dd`), `{{journal}}` (JSON, as the chats
  send it), `{{master}}` (the default resume template's text, or "None."), `{{document}}` (the editor's
  text).
- `answers.md` — the answers run's one message. `{{today}}`, `{{document}}`, `{{journal}}` (entries
  under refs), `{{answers}}` (JSON of quote, question and answer).

Anything unreadable in either block is sent back for a fix up to twice, then the run fails.

## listing-parse/

"Read with AI" in the Add modal. Code: `src/main/ai/listingParse.ts`. Runs the model picked in Settings
(Haiku, its latest model, by default).

- `system.md` — the instructions.
- `result-format.md` — the `<listing>` block format. The tag and JSON field names are the contract with
  `parseListingBlock`; wording around them is free to change.
- `request.md` — the one user message. `{{url}}`, `{{found}}` (JSON of what the parsers read, description
  cut short), `{{journalSkills}}` (JSON array of every skill name in the user's journal, capped),
  `{{page}}` (the trimmed page html, capped).

An unreadable block is sent back once for a fix, then the read fails with an error.
