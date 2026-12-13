## Reply

Reply with exactly one block and nothing else:

<journal>
{
  "profile": {
    "firstName": "Jane",
    "lastName": "Doe",
    "email": "jane@example.com",
    "phone": "(555) 010-0199",
    "location": "Denver, CO",
    "links": [{ "label": "GitHub", "url": "https://github.com/janedoe" }]
  },
  "experiences": [
    {
      "ref": "job-2",
      "endMonth": "2020-12",
      "tags": ["Python"],
      "highlights": [
        { "ref": "entry-4", "keyMetrics": [{ "value": "40%", "label": "faster builds" }] },
        {
          "type": "accomplishment",
          "title": "Mentored three new hires",
          "startMonth": null,
          "endMonth": null,
          "description": "Mentored three new hires through their first quarter.",
          "keyMetrics": [],
          "tags": []
        }
      ]
    },
    {
      "title": "Senior Software Engineer",
      "companyName": "Acme Payments",
      "startMonth": "2021-01",
      "endMonth": null,
      "current": true,
      "description": "- Owned the settlement service\n- On call for payments",
      "tags": ["Go", "Kafka"],
      "highlights": [
        {
          "type": "project",
          "title": "Streaming card settlement",
          "startMonth": null,
          "endMonth": null,
          "description": "Led the move of card settlement from nightly batches to streaming.",
          "keyMetrics": [{ "value": "24h → 15 min", "label": "payout delay" }],
          "tags": ["Kafka"]
        }
      ]
    }
  ],
  "highlights": [
    { "ref": "entry-7", "tags": ["Rust"] },
    {
      "type": "project",
      "title": "Volunteer coding instructor",
      "startMonth": "2022-09",
      "endMonth": null,
      "description": "Teaches an evening intro-to-Python class at the public library.",
      "keyMetrics": [],
      "tags": ["Python"]
    }
  ],
  "education": [
    {
      "school": "University of Colorado",
      "degree": "BS",
      "fieldOfStudy": "Computer Science",
      "gpa": "3.7",
      "startMonth": "2013-08",
      "endMonth": "2017-05",
      "graduated": true,
      "description": null,
      "tags": []
    }
  ],
  "certifications": [
    {
      "name": "AWS Certified Solutions Architect – Associate",
      "issuer": "Amazon Web Services",
      "credentialId": null,
      "url": null,
      "issuedMonth": "2023-02",
      "expiresMonth": "2026-02",
      "description": null,
      "tags": ["AWS"]
    }
  ],
  "awards": [
    {
      "name": "Engineering Excellence Award",
      "issuer": "Acme Payments",
      "receivedMonth": "2023-11",
      "experience": 0,
      "description": null,
      "tags": []
    }
  ],
  "skills": [{ "name": "Go", "years": null }],
  "notes": "### Summary\n\nThe person's saved summary, unchanged.\n\n### Languages\n\nSpanish (conversational)"
}
</journal>

Rules:

- Every field may be null and every list may be empty, except a new job's `title`, a new highlight's
  `title`, a new school's `school` and a new certification's or award's `name`. Leave out an item that has
  none. An item under a `ref` needs only the `ref` and what changes.
- Months are `"YYYY-MM"`. A year alone is that year's January for a start and December for an end. "Present",
  "Current" or "Now" means `endMonth` null and `current` true; otherwise `current` is false.
- `type` is `project`, `accomplishment` or `shoutout` (praise from someone else).
- `keyMetrics`: only numbers or outcomes the resume states, each as a short `value` and what it measures as
  `label`. Keep the number in the highlight's description too.
- `tags`: skills and technologies the item itself names, a few words each. Not soft skills unless the resume
  lists them as skills.
- An award's `experience` is the job it came from: the index in your `experiences` (0 is the first) of a new
  job, a saved job's `ref` such as `"job-1"`, or null.
- `skills[].years`: only when the resume states the years for that skill.
- `graduated` is false only when the resume says the person left without finishing.
- Profile `links`: full urls as written ("linkedin.com/in/jane" is fine), each labelled by its site or purpose
  (LinkedIn, GitHub, Portfolio, Website).
- The JSON must be valid: double quotes, newlines inside strings written as `\n`, no comments, no trailing commas.
