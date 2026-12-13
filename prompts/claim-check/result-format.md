## Reply

Reply with exactly one block and nothing else.

When you are sent a document to check, the block lists the claims you flagged:

<claims>
{
  "checked": 18,
  "flagged": [
    {
      "quote": "Led a team of 12 engineers",
      "verdict": "overstated",
      "reason": "The journal says you mentored two engineers on the billing team; it says nothing about leading 12.",
      "question": "How many engineers did you lead, and on which project?"
    },
    {
      "quote": "Certified Kubernetes Administrator",
      "verdict": "unsupported",
      "reason": "No certification in the journal or the master resume.",
      "question": "Do you hold the CKA, and when was it issued?"
    }
  ]
}
</claims>

- `checked`: how many claims you read in the document, flagged or not.
- `flagged`: only the overstated and unsupported claims, in the order they appear. An empty list when
  every claim is supported.
- `quote`: the claim copied from the document character for character, as short as still names it.
  The app finds the line by it.
- `verdict`: `"overstated"` or `"unsupported"`.
- `reason`: one or two sentences.
- `question`: one question for the person, or `null`.

When you are sent the person's answers, the block lists the journal changes they support:

<journal-changes>
{
  "changes": [
    {
      "op": "update",
      "ref": "entry-3",
      "fields": { "description": "Led a team of five engineers through the billing migration." }
    },
    {
      "op": "add",
      "job": "job-1",
      "fields": {
        "type": "accomplishment",
        "title": "Certified Kubernetes Administrator",
        "startMonth": "2023-04",
        "endMonth": null,
        "description": "Passed the CKA exam.",
        "keyMetrics": [],
        "tags": ["Kubernetes"]
      }
    }
  ]
}
</journal-changes>

- `"op": "update"` changes the saved entry under `ref` (an `entry-n` from the journal). `fields` holds only
  the fields that change; a changed `description` is the whole new text.
- `"op": "add"` adds an entry under `job` (a `job-n` from the journal), or outside any job with `"job": null`.
  `title` is required.
- Entry fields: `type` (`"project"`, `"accomplishment"` or `"shoutout"`), `title`, `startMonth` and
  `endMonth` (`"yyyy-mm"` or null), `description` (markdown or null), `keyMetrics` (a list of
  `{ "value": "40%", "label": "faster builds" }`) and `tags` (a list of text).
- An empty `changes` list when the answers add nothing.
