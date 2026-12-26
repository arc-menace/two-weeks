### Summary

two weeks is a desktop app that helps users organize their job search. Users can log and track changes on job listings, follow specific companies, pull jobs from sites via custom filters, and tailor resumes all in the app. There will be gen AI tools worked into the app, like on the resume page, that will utilize a llm cli tool like claude code locally on the user's laptop. The app is local first with the chance for remote storage as a later improvement.

### Stack

* Electron Forge - desktop platform
* Vite - build
* Typescript
* Vue 3 - UI
* Tailwind + the app's own `src/components/ui/` kit - components and styling
* Pinia - state management
* Drizzle + LibSQL - local storage

### General Instructions

* If you see a change in a file that you did not make or do not recognize, you should assume that I made it, likely in between messages to you in a given session. If something I did conflicts with what you are doing, let me know. I will usually not make edits while you are actively working.

* Read `CODING_STANDARDS.md` before writing code: it is the review's checklist of rules lint and types can't check (comments, UI conventions, where calls go, test rules)

* This app is in beta, and people use it with real data they can't replace. Each release migrates their database on startup, so every change has to work on data written by any released version: the database, `device.json`, resume folders and everything else the app saves. Never edit, delete or regenerate a migration that has shipped in a release (docs/data.md, "Migrations"). Code nothing saved depends on is still cheap to change, with no need to keep old versions of it working. Ask first before anything destructive, or any change that would drop or rewrite what users have saved

* I usually am already running the app. Since this is an electron app, you won't be able to visually check anything with npm start and because of the single instance lock, it won't launch anyways. If you need to check something visually (provided it is not something about the electron window portion of the app, use the `renderer-web` config in `.claude/launch.json` and the component harness in `dev/harness/`, see docs/structure.md). By default, do not try to visually check things, especially ui components. Ask me to do so and provide feedback. The exception is when I ask you to or if you are debugging a ui issue 

* Icons are Font Awesome Free 7.3.1 solid, vendored per `src/assets/icons/README.md` (e.g. `list-ul`); find one with `ls src/assets/icons | grep <word>`. If the vendored set has no good fit, get one from that set online

* Docs live in `docs/`, one file per area with `docs.md` as the index (structure, decisions and known gaps), plus `db-model-changes.md` (checklist for schema changes) and `features.md` (every user-facing behavior, the reference for UI tests). Keep them current and short: record why, not what the code already says. A decision goes in the file for its area; a new area gets a file and a line in the index

* Update `docs/features.md` in the same change whenever user-facing behavior changes: a new or removed control, page, validation message, default, shortcut, or rule about what shows or saves. Write each behavior as something a UI test can check, quote UI text exactly, and give it the next free ID in its section; never reuse or renumber IDs. Tag work not yet on `main` with its ticket (`(sc-123)`) and drop the tag only when the work lands on `origin/main` (the PR merge or a push of main), never on a local commit that may still become a PR. When something lands that a "Known gaps" item describes, move it into its section

* While iterating, run `npm run test:smoke` (~8s core subset, see docs/testing.md) plus the files you touched; the full `npm test` is for before a PR
* Run tests with `npm test` (one file: `npm test -- test/main/handlers/restore.test.ts`). Never bare `npx vitest`: it misses `config/vitest.config.mts`, so every db suite fails on `inject('testRunDir')` and it also picks up `.claude/worktrees/`. Run by an agent, Vitest picks a quiet reporter that hides console output from passing tests, so warnings and logs I see won't show; add `--reporter=default` when checking for test-output noise

* Before calling work done, run `npm run verify` (CI's checks plus migration drift, a gitleaks secrets scan and more; `--fast` skips tests and the scan, enough when only lint or types changed since the last full run)

* Before committing ticket work, have a subagent run `mattpocock-skills:code-review` against `main` and report back, keeping the review out of the main context: it checks `CODING_STANDARDS.md` and the ticket's own text, which catches scope punted to a follow-up. The built-in `/code-review` (correctness only) is for reviewing PRs

* Author commits as the person you are working for, never as Claude or another agent: the required `cla` check fails on an author who hasn't signed. Cloud sessions default to `Claude <noreply@anthropic.com>`, so check `git config user.email` before the first commit and set `user.name` and `user.email` for the repo if it is an agent's. For arc-menace, the owner, use `Joe Hahn <46409323+arc-menace@users.noreply.github.com>`; for anyone else, use their own GitHub identity and ask if you don't know it. `Co-Authored-By` lines for the agent are fine

* If you run into features or bugs that should be their own effort, please make a ticket under the appropriate epic in Shortcut using the mcp connection

* If working on a shortcut ticket, you should mark it as in progress when you start working on it and then mark it done when it has been merged into main.

### Agent skills

#### Issue tracker

Stories in Shortcut via the MCP connection, referenced as `sc-<id>`. See `docs/agents/issue-tracker.md`.

#### Domain docs

Single-context; decisions live in `docs/` area files. See `docs/agents/domain.md`.

### Model Structure

* User - There is one user model for the application. This stores info about the user, as well as some settings
* Job Search - A job search is a collection of job applications. The user starts one when they start looking for a job and finish it when they accept a job
* Job Search Activity - work search activity on a job search that belongs to no application (a job fair, a workshop), for the work search report
* Job Listing - a listing for a job on a job board or company website. Owned by its application tracker; created and deleted with it
* Company - holds info about a company. May be linked to multiple job listings
* Application Tracker - If a user applies to a job listing, this tracks that application. Holds details like contact info, current status of application (interview, rejected, offer received), as well the tailored resume or cover letter the user submitted, either in the pdf or pre-rendered markdown format
* Application Tracker Status - Indicates the status of the application. Each tracker will have multiple of these to drive a timeline view
* Application Status Option - the user's configurable list of statuses. Picking one copies its text, icon and color onto the status event
* Compensation - pay details for a listing
* Contact - a person, optionally at a company. Can be a reference for a work experience
* Work Experience - a past or current job in the journal
* Journal Entry - an accomplishment, project or other detail under a work experience, used by the AI tools
* Work Experience Reference - links a contact to a work experience as a reference