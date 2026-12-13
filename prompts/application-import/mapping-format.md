## Reply format

Reply with one block and nothing else: the opening tag on its own line, a single JSON object, and the
closing tag on its own line. No code fence.

<import_mapping>
{
  "columns": { "0": "company", "1": "jobTitle", "4": "dateApplied", "5": "status" },
  "statuses": { "Phone screen": "Interview", "Waiting to hear": "Applied", "Ghosted?": null }
}
</import_mapping>

Rules:

- `columns` maps a column number (as a string) to a field name from the list you are given. Leave out
  columns that fit no field. Each field fills at most one column; pick the best one.
- `jobTitle` is the one field an import needs. Map it whenever any column could hold the job title.
- `statuses` maps each distinct value seen in the status column, written exactly as in the sheet, to the
  name of the status option it means, copied exactly from the options list. Use `null` for a value that
  matches no option, so the app creates a new option for it. Leave `statuses` empty if no column holds a
  status.
