## Reply format

Reply to each batch with one block and nothing else: the opening tag on its own line, a JSON array with
one object per row you were sent, and the closing tag on its own line. No code fence.

<import_rows>
[
  {
    "row": 4,
    "jobTitle": "Software Engineer",
    "company": "Acme",
    "dateApplied": "2026-05-03",
    "status": "Phone screen",
    "pay": "$120k-150k",
    "location": "Denver, CO",
    "notes": { "column": 6 }
  },
  { "row": 5, "skip": true }
]
</import_rows>

Rules:

- `row` is the row number you were given. Return every row in the batch, in order.
- Field names come from the list you are given. Leave out a field, or use `null`, when the row doesn't
  say. Never invent a value.
- Values are strings, written as the sheet has them. Don't reword, translate or summarize.
- Dates are `"yyyy-mm-dd"`. A date with no year is in the year of today's date, unless that puts it
  in the future.
- `status` is the application's current stage, in the sheet's own words ("Rejected", "Phone screen").
- To take a whole cell as it is, write `{ "column": n }` instead of a string. Use it for long text such as
  notes or descriptions, since long cells are cut off with "…" in what you are shown.
- `"skip": true` marks a row that isn't an application: a title, a subtotal, a section label or an
  example row.
