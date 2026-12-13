# Security policy

## Supported versions

two weeks is pre-release. Only the latest commit on `main` is supported; once there are releases, the latest
release will be.

## Reporting a vulnerability

Please don't report security problems in a public issue, pull request or discussion.

- **Preferred:** use GitHub's private reporting. On the repository's **Security** tab, choose
  **Report a vulnerability**.
- **Or email** [contact@two-weeks.net](mailto:contact@two-weeks.net) with "Security" in the subject.

Include what you found, how to reproduce it, the version or commit, your OS, and what an attacker could do
with it. A proof of concept helps but isn't required.

## What to expect

two weeks is maintained by one person, so these are goals, not guarantees:

- An acknowledgement within 7 days.
- An assessment, and a plan or a reason for declining, within 30 days.
- Credit in the fix's release notes if you'd like it, once a fix is out.

Please give a reasonable chance to fix the problem before disclosing it publicly. 90 days is the default;
say if you need a different timeline.

## Scope

The app is local first: data lives in a SQLite file and a documents folder on the user's machine, and it goes
online only for the features [site/privacy.md](site/privacy.md) lists. Things of particular interest:

- Content from the web (a pasted listing link, a company lookup, an imported resume or spreadsheet) that can
  run script in the app, reach the main process, or read or write files it shouldn't.
- Prompt injection through that content that makes an AI tool the app runs take actions the user didn't ask
  for.
- The `two-weeks` CLI or other local interfaces letting another program or user on the machine control the
  app or read its data.
- Data sent off the machine beyond what [site/privacy.md](site/privacy.md) describes, including personal data
  in crash reports.
- Problems in the build or release pipeline, or in vendored binaries (pandoc, typst).

Out of scope: problems that need an attacker who already has full control of the user's account or machine,
and vulnerabilities in the AI CLIs themselves (report those to their vendors).
