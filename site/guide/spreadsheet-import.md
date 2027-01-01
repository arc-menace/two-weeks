---
title: Import from a spreadsheet
description: Bring applications you tracked in a spreadsheet into a job search, step by step.
---

# Import from a spreadsheet

If you tracked applications in a spreadsheet before, you don't have to retype them. "Import
applications" turns the sheet's rows into applications, and shows you every row before it saves
anything. Nothing is saved until you press the import button on the last step. After that, an
import can't be undone, so the review step is the place to be careful.

## Choose the file

<!-- covers APPS-IMP-1..3, APPS-IMP-19, APPS-IMP-32 -->

1. Open the importer with "Import applications…" in the Data section of
   [Settings](/guide/settings), or with "Import from a spreadsheet" in "Add an application".
2. Choose or drop your file. It can be a .csv, .xlsx, .xls or .ods file.
3. Check "Import into". This is the job search that gets the applications.

If the workbook has several sheets, or your column names are not in the first row, set "Sheet",
"Header row" and "Data starts at row" so the preview shows your columns the way you expect.

## Match columns to fields

<!-- covers APPS-IMP-6, APPS-IMP-8, APPS-IMP-18 -->

The Columns step lists each column of your sheet. For each one, choose the field to import it as,
or "Don't import". A column whose header names a field, or a common alias for it, starts out
matched, so often you only confirm what is there. Job title is the only field you have to map.

![The Columns step: five columns with sample values, each matched to a field or to "Don't import", and a preview of three rows.](shot:import-columns)

Your cells don't need a set format. The importer reads dates, pay and the rest as people usually
write them. [How cells are read](#how-cells-are-read) has the rules.

Map the status column if you have one. It is what puts each application at the right point in its
timeline, and the next steps ask you what each of its values means.

### Use AI on a messy sheet

<!-- covers APPS-IMP-20..23 -->

With AI features on, the Columns step offers two helpers.

"Suggest mapping" fills in the field for each column and the status choices. Check its suggestions
before going on.

"Rewrite rows with AI" is for sheets whose rows don't fit a column mapping. Rewritten rows go
through the same review as mapped rows.

Both send the sheet's contents to the model through your AI provider. See
[What the AI helpers send](#what-the-ai-helpers-send).

## Fill gaps from the listing links

<!-- covers APPS-IMP-24, APPS-IMP-25 -->

A spreadsheet usually has a link and little else about the job. With a Listing URL column mapped,
you can check "Read each listing URL to fill an empty description, pay, workplace and date posted".
The importer then reads the links for you, the same way the app
[reads a listing from a link](/guide/applications#what-a-link-read-fills) when you add an
application.

A listing fills only what the sheet left empty. The sheet's values always win. A long sheet takes a
while, and you can stop the reading at any point.

## Say what your statuses mean

<!-- covers APPS-IMP-9, APPS-IMP-10 -->

If you mapped a status column, the Statuses step lists each value in it, such as "Phone screen" or
"No reply". For each one, choose one of your status options, "Create option" to add the value to
your list in [Settings](/guide/settings), or "Ignore".

## Review and import

<!-- covers APPS-IMP-11, APPS-IMP-12, APPS-IMP-14, APPS-IMP-16 -->

The Review step lists every row as it will be imported. Read down it before you import.

- Uncheck any row you don't want.
- A row with a warning has a value that couldn't be read, such as a date applied that isn't a
  date. It imports without that value.
- A duplicate starts unchecked, so importing the same sheet twice doesn't double your list.
- A row with no job title can't be imported.

Then press the import button. Each row is saved on its own, so one failure does not stop the rest.
A summary lists any row that failed, with the reason.

The imported applications are on the [Applications](/guide/applications) page, each with a timeline
built from its date applied and status.

## How it works

The rules behind the importer, for when a row didn't come out the way you expected.

### File limits and fields

<!-- covers APPS-IMP-4, APPS-IMP-5, APPS-IMP-6 -->

A file can be up to 20 MB and 5,000 rows a sheet.

The fields are Job title, Company, Listing URL, Date applied, Current status, Location, Pay,
Description, Notes, Employment type, Workplace type, Date posted, Travel, Seniority and Origin.

### How cells are read

<!-- covers APPS-IMP-8, APPS-IMP-11, APPS-IMP-31 -->

| Field | How the cell is read |
| --- | --- |
| Dates | A date with no year ("May 6", "5/3") is the latest such date that is not after today |
| Pay | Ranges, "k", currency symbols and codes, and bare numbers. A bare number is taken as hourly or yearly from its size. It becomes the listing's base pay |
| Employment type, Workplace type | Text is matched to the app's own values |
| Travel | "25%", "up to 25%" and "10-20%" (the upper figure, 20). "none" and "no travel" are 0 |
| Seniority | Labels such as "Senior", "Sr." and "Entry level" become the app's levels. A value the app doesn't know ("Band 4") is kept as written |
| Origin | A value naming one of the Origin field's suggestions, such as "Referral", saves as that suggestion. Other text is kept as written |

A value that can't be read is left empty, and the row has a warning in the review step.

### How listing links are read

<!-- covers APPS-IMP-24..26, APPS-IMP-28 -->

The importer reads the link of every row that is missing a description, pay, workplace or date
posted. Requests to one site are 2 seconds apart. When you stop the reading, rows not yet read keep
the sheet's values. A link that can't be read does not stop its row from importing.

LinkedIn links are never read, because LinkedIn's terms don't allow it. Those rows import with the
sheet's values.

### What the AI helpers send

<!-- covers APPS-IMP-20..23 -->

Both helpers use the model last chosen for the journal's AI interview. "Suggest mapping" sends the
header and the first 20 data rows. "Rewrite rows with AI" sends the sheet's rows. A row the AI
judges is not an application can't be imported. See [AI setup](/guide/ai).

### Duplicates and companies

<!-- covers APPS-IMP-14, APPS-IMP-15, APPS-IMP-17 -->

A row is a duplicate when its link, or its company and title together, match an application already
in the job search or an earlier row.

A company name that matches one of your companies links to that company. Matching ignores letter
case, punctuation and legal suffixes such as "Inc". Any other name creates one new company, shared
by every row that names it.

### The timeline an imported application gets

<!-- covers APPS-IMP-16 -->

Each imported application starts with a "Saved" event dated the date applied, or the moment of the
import when the row has none. A row with a date applied also gets an Applied event on that date.
The row's current status follows as an event that has happened, with no date, unless the Saved or
Applied event already stands for it.
