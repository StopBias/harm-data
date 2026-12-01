# Racism concepts data

This file describes `data/racism_concepts.json`, the summary loaded by the
Media tab’s Racism concepts view. The view is provisional and is not a
published finding. Do not invent counts or fill the JSON with example
numbers; only coded rows belong here.

Joseph’s working files may also live outside the repo in
`/home/box/shared/stopbias-team/race_discourse/` (`canada/`, `raw/`,
`scripts/`). When coded CSVs are ready, drop a copy into
`data/racism_concepts/` (this folder) and roll the counts into
`data/racism_concepts.json`.

Terms: write **antiwhite** as one word; write **ethnic Jewish** and
**ethnic European**.

## Country order

The view’s country selector follows `countries[]` in this file. Keep this
priority order:

1. Canada (`CAN`)
2. United States (`USA`)
3. Australia (`AUS`)
4. New Zealand (`NZL`)
5. United Kingdom (`GBR`)
6. Spain (`ESP`)
7. France (`FRA`)
8. Germany (`DEU`)
9. Italy (`ITA`)
10. Eastern Europe (`eastern-europe`)

`default_country` should stay `CAN` while Canada is first. The first
collection covers January 2021 to November 2026 (`period` on the file
and, when it differs, on the country).

## Country status

| `status` | Meaning |
| --- | --- |
| `pending` | Collection has not started. The view shows “Data collection in progress” and no counts. |
| `in_progress` | Coding has started, but there are not yet complete counts. Same on-page treatment: no numbers. |
| `coded` | `news` and/or `opinion` include a numeric `n` computed from coded rows. The view may draw pies and bars. The tab stays draft until a later review. |

Omit `news` and `opinion` (or omit `n`) until counts are real. A missing
`n` is “no data yet”, not zero. Use `n: 0` only when a finished pass
found no qualifying stories.

## Piece-level CSV (drop-in)

Put one row per story or opinion piece. Suggested filename:
`data/racism_concepts/pieces.csv` (UTF-8, header row). Columns:

| Column | Required | Values |
| --- | --- | --- |
| `id` | no | Stable piece id (e.g. `CAN-0001`). |
| `country` | yes | `CAN`, `USA`, `AUS`, `NZL`, `GBR`, `ESP`, `FRA`, `DEU`, `ITA`, or `eastern-europe`. |
| `title` | yes | Headline or title. |
| `outlet` | yes | Publication. |
| `date` | yes | `YYYY-MM-DD`. |
| `url` | yes | Canonical URL. |
| `genre` | yes | `news` or `opinion`. |
| `theme` | yes | Primary frame of the piece: `antiwhite`, `anti_ethnic_jewish`, `anti_black`, `anti_asian`, or `other`. One theme per row. |
| `example_ethnic_european` | opinion only | `0` or `1`. The piece’s examples of racism include discrimination against ethnic Europeans. |
| `example_ethnic_jewish` | opinion only | `0` or `1`. Examples include discrimination against ethnic Jews. |
| `example_black` | opinion only | `0` or `1`. Examples include discrimination against Black people. |
| `example_asian` | opinion only | `0` or `1`. Examples include discrimination against Asian people. |
| `example_other` | opinion only | `0` or `1`. Examples include discrimination against another named group. |
| `groups_defended` | no | Free text: groups the piece defends or advocates for. |
| `examples_cited` | no | Free text: examples of racism the piece cites. |
| `notes` | no | Coding notes. |

Leave the example columns empty on news rows. A single opinion piece can
have more than one example flag set to `1`; those shares are not a pie
and can add up to more than 100%.

## Aggregated JSON

`data/racism_concepts.json` shape:

```json
{
  "version": "0.1.0-draft",
  "draft": true,
  "finding_published": false,
  "default_country": "CAN",
  "period": { "start": "2021-01", "end": "2026-11" },
  "themes": [
    { "id": "antiwhite", "color": "#ffffff" },
    { "id": "anti_ethnic_jewish", "color": "#e01010" },
    { "id": "anti_black", "color": "#5b9bd5" },
    { "id": "anti_asian", "color": "#f0b429" },
    { "id": "other", "color": "#9aa0a6" }
  ],
  "example_groups": [
    { "id": "ethnic_european", "color": "#ffffff" },
    { "id": "ethnic_jewish", "color": "#e01010" },
    { "id": "black", "color": "#5b9bd5" },
    { "id": "asian", "color": "#f0b429" },
    { "id": "other", "color": "#9aa0a6" }
  ],
  "countries": [
    {
      "id": "CAN",
      "label": "Canada",
      "status": "coded",
      "period": { "start": "2021-01", "end": "2026-11" },
      "news": {
        "n": 0,
        "themes": {
          "antiwhite": 0,
          "anti_ethnic_jewish": 0,
          "anti_black": 0,
          "anti_asian": 0,
          "other": 0
        }
      },
      "opinion": {
        "n": 0,
        "themes": {
          "antiwhite": 0,
          "anti_ethnic_jewish": 0,
          "anti_black": 0,
          "anti_asian": 0,
          "other": 0
        },
        "examples_n": 0,
        "examples": {
          "ethnic_european": 0,
          "ethnic_jewish": 0,
          "black": 0,
          "asian": 0,
          "other": 0
        }
      }
    }
  ]
}
```

The `n: 0` values above are a shape illustration only. Do not copy them
into the committed file unless a finished coding pass actually found
zero stories.

### How to compute the counts

For each country:

- `news.n` — number of rows with `genre=news`.
- `news.themes[id]` — number of those rows with `theme=id`. The theme
  counts must sum to `news.n`.
- `opinion.n` — number of rows with `genre=opinion`.
- `opinion.themes[id]` — number of those rows with `theme=id`. Must sum
  to `opinion.n`.
- `opinion.examples_n` — number of opinion rows that were coded for
  examples (usually the same as `opinion.n`).
- `opinion.examples[id]` — number of those rows with the matching
  `example_*` column equal to `1`.

Theme pies use `count / n`. Example bars use `count / examples_n`.

Pie colours stay white for antiwhite / ethnic European and red
(`#e01010`) for anti-ethnic-Jewish / ethnic Jewish, matching the
Finances tab. Blue, gold and grey are for anti-Black, anti-Asian and
other.

## What the view compares

1. **News coverage** — how often news stories frame racism as antiwhite
   versus anti-ethnic-Jewish (antisemitic), anti-Black, anti-Asian, or
   another form. One primary theme per story.
2. **Opinion coverage** — the same theme split, for opinion pieces only.
3. **Opinion examples** — of opinion pieces, the share whose examples of
   racism include discrimination against ethnic Europeans, ethnic Jews,
   Black people, Asian people, or other groups (0/1 per group).
