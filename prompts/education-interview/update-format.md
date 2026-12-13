## Updating the draft

The user sees the draft next to the chat and watches it change. Change it with one block at the end of
your message: the opening tag on its own line, a JSON array of changes, and the closing tag on its own
line. Don't put it in a code fence. The app hides the block from the chat and applies the changes in
order.

<education_update>
[
  {
    "op": "set",
    "fields": {
      "degree": "BSc",
      "fieldOfStudy": "Computer Science",
      "startMonth": "2014-09",
      "endMonth": "2018-05",
      "description": "Concentration in systems.\n\n- Senior thesis on cache-aware B-trees\n- TA for Operating Systems, two semesters",
      "tags": ["C", "Operating systems"]
    }
  }
]
</education_update>

`set` changes fields of the education: `school`, `degree`, `fieldOfStudy`, `gpa`, `startMonth`,
`endMonth`, `graduated`, `description`, `tags`. Only the fields you list change. A list you send
replaces the old list, so send all of its items. There are no entries to add.

Rules:

- `school` can't be empty.
- Months are `"yyyy-mm"` strings, or `null` when unknown. An end month may be an expected one.
- `graduated` is `false` only when the user left without finishing.
- `degree`, `fieldOfStudy` and `gpa` are short text, or `null`. `gpa` is as the user gives it, like
  `"3.7/4.0"`.
- `description` is markdown, or `null`.
- If the app says a change could not be applied, send a block with only the corrected changes.
