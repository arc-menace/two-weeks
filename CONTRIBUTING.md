# Contributing to two weeks

Thanks for your interest. two weeks is pre-release and maintained by one person, so the process is light, but
a few things help a pull request land.

## Before you start

- **Bugs**: open an issue with the bug report template. Steps to reproduce matter more than anything else.
- **Features and larger changes**: open an issue first and describe what you want to change and why. The app
  is changing quickly, and a short discussion saves you building something that conflicts with work in
  progress.
- **Security problems**: don't open an issue. See [SECURITY.md](SECURITY.md).
- **Small fixes** (typos, docs, an obvious one-line bug): just open the pull request.

## Setting up

[README.md](README.md#run-from-source) covers running from source. In short: Node 24.15+, `npm install`,
`npm run tools:fetch`, `npm start`. A named dev profile (`npm start work`) keeps your test data apart from the
seeded demo database.

## Making a change

- Read [CODING_STANDARDS.md](CODING_STANDARDS.md) for the judgement calls a reviewer checks, and
  [GLOSSARY.md](GLOSSARY.md) for the terms the code uses.
- [`docs/docs.md`](docs/docs.md) indexes the structure and the decisions behind it, one file per area. If you
  make a decision that could reasonably have gone the other way, add a line to that area's file saying why.
- If your change alters anything a user can see or do, update [`docs/features.md`](docs/features.md) in the
  same pull request, with each behavior written as something a UI test can check.
- Schema changes follow [`docs/db-model-changes.md`](docs/db-model-changes.md). Beta
  users have real data, so a migration must keep it, and one that has shipped in a release never changes.
- Add or update tests. While iterating, `npm run test:smoke` runs the fast core subset; see
  [`docs/testing.md`](docs/testing.md). Use `npm test`, never bare `npx vitest`.
- Run `npm run verify` before you open the pull request. It runs everything CI does, plus migration drift and
  a secrets scan (which needs [gitleaks](https://github.com/gitleaks/gitleaks)).

AI coding tools are welcome. [AGENTS.md](AGENTS.md) holds the project's instructions for them. You are still
responsible for every line you submit: read it, test it, and be ready to explain it.

## Pull requests

- Keep each pull request to one change. Unrelated cleanups go in their own.
- Describe what changed and why, and how you tested it. Screenshots help for UI changes.
- CI must pass, and the CLA must be signed (below).
- Pull requests are squash-merged: the title and description become the commit on `main`, so write them to
  be read there.

## Contributor License Agreement

Before your first pull request can be merged, you need to agree to the
[Contributor License Agreement](CLA.md). A bot comments on your pull request with a sentence to post as a
reply; posting it signs the CLA for that and every later contribution.

**Why there is a CLA.** two weeks is free software under the AGPL-3.0, and that won't change for the code
that's published. But a paid tier with optional cloud features may come later, and without a CLA, code you
contribute could only ever be used under the AGPL, so it could never be part of such a tier or of builds
distributed under other terms (such as some app stores require). The CLA is a license, not an assignment:
you keep the copyright in your work and can use it however you like.

If you'd rather not sign a CLA, that's understood. Opening an issue that describes a bug or idea is still a
real help.

## Code of conduct

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree that your contributions are published under the
[AGPL-3.0-or-later](LICENSE), in addition to the license granted by the CLA.
