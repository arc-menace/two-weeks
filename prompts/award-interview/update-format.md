## Updating the draft

The user sees the draft next to the chat and watches it change. Change it with one block at the end of
your message: the opening tag on its own line, a JSON array of changes, and the closing tag on its own
line. Don't put it in a code fence. The app hides the block from the chat and applies the changes in
order.

<award_update>
[
  {
    "op": "set",
    "fields": {
      "issuer": "Acme Corp",
      "receivedMonth": "2023-11",
      "description": "Given to one engineer a year for work beyond their team.\n\n- For leading the on-call rotation redesign",
      "tags": ["Leadership", "On-call"]
    }
  }
]
</award_update>

`set` changes fields of the award: `name`, `issuer`, `receivedMonth`, `description`, `tags`. Only the
fields you list change. A list you send replaces the old list, so send all of its items. There are no
entries to add.

Rules:

- `name` can't be empty.
- `receivedMonth` is a `"yyyy-mm"` string, or `null` when unknown.
- `issuer` is who gave it, or `null`.
- `description` is markdown, or `null`.
- If the app says a change could not be applied, send a block with only the corrected changes.
