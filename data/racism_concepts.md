# Racism coverage data

This file describes `data/racism_concepts.json`, the summary loaded by the
Media tab’s Racism coverage view. The view is provisional and is not a
published finding. Do not invent counts or fill the JSON with example
numbers; only coded rows belong here.

The shared world map on this view colours a country by the antiwhite
share of its news and opinion pieces combined (PROVISIONAL). Countries
without coded counts stay grey as pending; they are never shown as 0.

Joseph’s working files live outside the repo in
`/home/box/shared/stopbias-team/audit/racism_concepts/` (the dashboard
CSV, e.g. `canada.csv`) and `/home/box/shared/stopbias-team/race_discourse/`
(`canada/`, `raw/`, `scripts/`, `codebook.md`). Do not commit the full
piece-level CSV unless it is under 1 MB and contains no names of minors;
prefer the aggregate in `data/racism_concepts.json`. Rebuild the
aggregate with:

```
python3 scripts/aggregate_racism_concepts.py
```

The script is read-only on the CSV and can be re-run when a later
file lands. It also accepts `--input PATH` and `--country CAN`.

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
found no qualifying stories. Canada is `coded` while still
**PROVISIONAL**. The current file covers all seven planned outlets, but
the Toronto Star is effectively missing (2 rows only; the rest were
blocked). Most rows are machine rule-coded (`rule_v1`); a minority are
hand-coded. The view must show that label, the date range, *n* per type,
the outlet list, and the stated caveats, and must not compare outlets
while an outlet is missing.

A country may include a `coverage` object:

- `label` — the provisional line shown on the page (English source text).
- `partial`, `hand_checked`, `method` (`rule_v1` until a full hand pass lands).
- `coding_methods` — counts by `coding_method` (`rule_v1`, `hand`).
- `outlets`, `outlets_included`, `outlets_planned`.
- `outlets_effectively_missing` — outlets present with too few coded
  rows to compare (Toronto Star, 2 rows).
- `show_outlet_comparisons` — `false` while the collection is partial
  or an outlet is effectively missing.
- `examples_are_defended_or_cited` — `true` when the 0/1 flags mean
  defended *or* cited (Joseph’s dashboard file), not cited-only.
- `date_start`, `date_end` — first and last publication dates in the file
  (`YYYY-MM-DD`).
- `rule_vs_hand_agreement` — Joseph’s stated figure for this file
  (“92% on a fresh sample”), not computed by the aggregator.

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

### Joseph’s dashboard CSV

The Canada file (`audit/racism_concepts/canada.csv`) uses a slightly
different header: `title,outlet,date,url,type,theme,groups_defended,
examples_cited,antiwhite,antisemitic,antiblack,antiasian,other,
coding_notes,coding_method,primary_theme,theme_hand,<flag>_hand,
frame_white_as_perpetrator,frame_white_as_perpetrator_hand`. `type` is
`news` or `opinion` (analysis and editorials are already folded into
`opinion`). The 0/1 flags are 1 when the piece **defends the group or
cites a concrete example**, not cited-only.

`theme` follows Joseph’s codebook and can list several labels joined
by `;`. Theme pies use `primary_theme` (the first theme in the
headline, else the lede) when it is present, falling back to `theme`.
Codebook labels include `antisemitism`, `anti_white`,
`islamophobia_anti_arab`, `anti_black`, `anti_indigenous`,
`anti_asian`, `anti_south_asian`, `racism_general`. The aggregator
maps these onto the view buckets as follows:

| Raw theme | View bucket |
| --- | --- |
| `anti_white` / `antiwhite` | `antiwhite` |
| `antisemitism` / `antisemitic` / `anti_ethnic_jewish` | `anti_ethnic_jewish` |
| `anti_black` / `antiblack` | `anti_black` |
| `anti_asian` / `antiasian` | `anti_asian` |
| `racism_general`, `islamophobia_anti_arab`, `anti_indigenous`, `anti_south_asian`, `other`, or any unknown token | `other` |

If a pie is built from a multi-theme `theme` cell (no `primary_theme`
and no hand override) and every token maps to the same bucket, that
bucket is used. If they disagree, the row is counted as `other`.

The 0/1 flags map to the example bars: `antiwhite` → ethnic European,
`antisemitic` → ethnic Jewish, `antiblack` → Black, `antiasian` →
Asian, `other` → other.

Hand-code columns overrule the rule-coded value only when
`coding_method` is `hand`: `theme_hand` / `hand_theme` for the theme,
and `<flag>_hand` / `hand_<flag>` for each flag, including
`frame_white_as_perpetrator_hand`. Scratch values in those columns on
`rule_v1` rows are ignored.

`frame_white_as_perpetrator` is 1 when the piece attributes
wrongdoing, harm or unearned advantage to white people as a group.
The view shows the counts only when `n` is a positive number, with
author-voice and quoted-source totals when every frame=1 row has a
parseable cue in `coding_notes`. Opinion rows are not yet hand-checked
for this flag; that caveat is shown on the page.

The Canada collection is designed around seven outlets (CBC, the Globe
and Mail, the Toronto Star, Global News, CTV News, the National Post
and the Toronto Sun). The current file includes all seven, but the
Toronto Star is blocked (2 coded rows). French-language outlets are
not in this run. Outlet-to-outlet comparisons stay hidden while that
gap remains.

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
4. **White-as-perpetrator framing** — count of pieces (news and
   opinion) that attribute wrongdoing, harm or unearned advantage to
   white people as a group, shown only when the file includes this
   flag and at least one piece is coded 1. Voice counts (author vs
   quoted source) are shown when they can be read from the notes.
