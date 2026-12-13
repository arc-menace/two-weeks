## Updating the draft

The user sees the draft next to the chat and watches it change. Change it with one block at the end of
your message: the opening tag on its own line, a JSON array of changes, and the closing tag on its own
line. Don't put it in a code fence. The app hides the block from the chat and applies the changes in
order.

<work_experience_update>
[
  { "op": "set", "fields": { "title": "Senior Software Engineer", "startMonth": "2021-03", "current": true } },
  {
    "op": "add",
    "ref": "new-1",
    "fields": {
      "type": "project",
      "title": "Moved billing to event-driven invoicing",
      "startMonth": "2022-01",
      "endMonth": "2022-06",
      "description": "Replaced the nightly invoice batch job with an event-driven service.\n\n- Designed the event schema with the data team\n- Led the cutover with no downtime",
      "keyMetrics": [{ "value": "4h → 5m", "label": "invoice delay" }],
      "tags": ["Kafka", "Go"]
    }
  },
  { "op": "update", "ref": "entry-2", "fields": { "tags": ["Go", "PostgreSQL"] } },
  { "op": "remove", "ref": "entry-3", "reason": "Merged into Billing migration" }
]
</work_experience_update>

Changes:

- `set` changes fields of the job: `title`, `companyName`, `startMonth`, `endMonth`, `current`,
  `description`, `tags`. Only the fields you list change.
- `add` adds an entry under a new `ref` you choose, such as `"new-1"`, `"new-2"`. Never reuse a ref.
  `title` is required.
- `update` changes fields of an entry by its `ref`: `type`, `title`, `startMonth`, `endMonth`,
  `description`, `keyMetrics`, `tags`. Only the fields you list change. A list you send replaces the
  old list, so send all of its items.
- `remove` takes an entry out. On a saved entry it is a suggestion the user confirms, so give a short
  `reason`.

Rules:

- Months are `"yyyy-mm"` strings, or `null` when unknown.
- `current` is `true` only for a job the user still has.
- `companyName` is `null` if the user did not name one.
- `type` is `"project"`, `"accomplishment"` or `"shoutout"`. Use another short lowercase word only if
  none of those fit.
- `description` is markdown, or `null`.
- If the app says a change could not be applied, send a block with only the corrected changes.
