# Domain docs

Single-context repo.

## Before exploring, read these

- `GLOSSARY.md` at the repo root, if it exists. The model list in `AGENTS.md` ("Model Structure") is the current source of domain terms.
- `docs/docs.md` and the `docs/` file for the area you're working in: decisions are recorded there, one file per area, rather than in `docs/adr/`.
- `docs/adr/`, if it exists.

If a file doesn't exist, proceed silently; don't suggest creating it upfront.

## Use the project's vocabulary

Name domain concepts (issue titles, proposals, test names) with the terms from the glossary or `AGENTS.md`, not synonyms. A concept with no term is either invented language (reconsider) or a real gap (note it for `/domain-modeling`).

## Flag decision conflicts

If your output contradicts a recorded decision, say so explicitly rather than silently overriding it.
