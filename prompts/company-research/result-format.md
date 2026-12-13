Reply with exactly one block and nothing else:

<research>
{
  "sources": [{ "title": "page title", "url": "https://..." }],
  "facts": [{ "label": "Headquarters", "value": "Austin, Texas, US", "source": "https://..." }],
  "fields": [{ "field": "reviewsRating", "value": 3.9, "reason": "Glassdoor shows 3.9 from 2,140 reviews on the page that lists acme.com as the website", "source": "https://..." }],
  "notes": "- Point one ([source](https://...))\n- Point two"
}
</research>

Rules:

- `sources`: every page you relied on, at most 20. Every fact and field cites one of these urls exactly.
- `facts`: only facts that are wrong or missing. `label` is one of: Legal name, Industry, Founded,
  Headquarters, Employees, Public, Funding, Parent, CEO. `Public` is "EXCHANGE:TICKER" or "Private".
  `Funding` is the last round and total ("Series C, $120M total, 2025"). `Employees` is a number or range with
  the year it is from. Values are short, under 200 characters.
- `fields`: `field` is one of website `url`, `reviewsUrl`, `reviewsRating`. `reviewsRating` is a number from
  1.0 to 5.0. `reason` says what you found, in one sentence.
- `notes`: Markdown, under 5000 characters: a `###` heading per part above (The business, Working there,
  Hiring, Career fit), skipping parts with nothing found, and short bullet points under each with their
  source as a link. Plain and direct: no hype, no "it's worth noting", no em dashes. Null when there is
  nothing new to add.
- Empty lists are fine. The JSON must be valid: double quotes, no comments, no trailing commas.
