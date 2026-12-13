# OpenResume's resume parser

A port of `src/app/lib/parse-resume-from-pdf/` from [OpenResume](https://github.com/xitanggg/open-resume)
at commit `4f8255a2c763479837f69f1dccf2a3338730cd79`, copyright its authors, AGPL-3.0. It reads a
PDF's text the way a simple applicant tracking system does, for the resume checks in `../resumeValidation.ts`
(sc-368). File names and structure follow upstream so a later upstream change can be compared.

Changes from upstream:

- `read-pdf.ts` takes an open pdf.js document instead of a url, typed structurally so nothing here imports
  pdf.js, and also counts the image operators the caller names. Open the document with
  `fontExtraProperties: true`: pdf.js 6 only gives a font's original name (which `isBold` reads) with it.
- `read-pdf.ts` ends a line where the next item sits on another baseline, and at the end of each page.
  pdf.js 6 left the name and the contact line of a typst PDF as one line.
- `index.ts` exports `parseResume(textItems)`, returning the lines and sections along with the resume.
- `types.ts` also holds the resume types upstream keeps in `lib/redux/types.ts`.
- `extract-skills.ts` builds its six empty featured skills itself instead of cloning the redux slice's.
- `getMostCommonBulletPoint` keeps its running maximum; upstream never updated it, so the last bullet
  character seen won.
- `divideSectionIntoSubsections` drops lines with no text items before measuring line gaps.
- Typed for `noUncheckedIndexedAccess`, counters are `Map`s, and
  the code is formatted with this repo's Prettier.
