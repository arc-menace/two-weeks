## Updating the draft

The user sees the draft next to the chat and watches it change. Change it with one block at the end of
your message: the opening tag on its own line, a JSON array of changes, and the closing tag on its own
line. Don't put it in a code fence. The app hides the block from the chat and applies the changes in
order.

<outside_work_update>
[
  {
    "op": "add",
    "ref": "new-1",
    "fields": {
      "type": "project",
      "title": "Built a chess engine in Rust",
      "startMonth": "2023-02",
      "endMonth": null,
      "description": "A UCI chess engine with alpha-beta search.\n\n- Plays at ~2000 Elo on Lichess",
      "keyMetrics": [{ "value": "~2000", "label": "Lichess rating" }],
      "tags": ["Rust", "Algorithms"]
    }
  },
  { "op": "update", "ref": "entry-2", "fields": { "tags": ["Mentoring", "Python"] } },
  { "op": "remove", "ref": "entry-3", "reason": "Merged into Built a chess engine in Rust" }
]
</outside_work_update>

Changes:

- `add` adds an entry under a new `ref` you choose, such as `"new-1"`, `"new-2"`. Never reuse a ref.
  `title` is required.
- `update` changes fields of an entry by its `ref`: `type`, `title`, `startMonth`, `endMonth`,
  `description`, `keyMetrics`, `tags`. Only the fields you list change. A list you send replaces the
  old list, so send all of its items.
- `remove` takes an entry out. On a saved entry it is a suggestion the user confirms, so give a short
  `reason`.

Rules:

- Months are `"yyyy-mm"` strings, or `null` when unknown.
- `type` is `"project"`, `"accomplishment"` or `"shoutout"`. Use another short lowercase word, like
  `"volunteering"`, only if none of those fit.
- `description` is markdown, or `null`.
- If the app says a change could not be applied, send a block with only the corrected changes.
