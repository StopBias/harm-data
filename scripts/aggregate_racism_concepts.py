#!/usr/bin/env python3
"""Aggregate Joseph's racism-concepts CSVs into data/racism_concepts.json.

The source CSV is read-only and is not written or copied into the repo.
Re-run this script when a new canada.csv (or another country file) lands.

Default Canada input:
  /home/box/shared/stopbias-team/audit/racism_concepts/canada.csv

Theme pies use the `theme` column, mapped onto the five view buckets
(antiwhite, anti_ethnic_jewish, anti_black, anti_asian, other). Joseph's
codebook allows one dominant theme, or several joined by ';' when the
headline names more than one. A single token maps as follows:

  anti_white / antiwhite          -> antiwhite
  antisemitism / antisemitic /
    anti_ethnic_jewish            -> anti_ethnic_jewish
  anti_black / antiblack          -> anti_black
  anti_asian / antiasian          -> anti_asian
  racism_general, islamophobia_anti_arab,
    anti_indigenous, anti_south_asian,
    other, or any unknown token   -> other

If every token in a multi-theme cell maps to the same bucket, that
bucket is used. If they disagree, the row is counted as other — the
view allows only one primary frame, and this script does not pick one.

Opinion example bars use the 0/1 flag columns (antiwhite, antisemitic,
antiblack, antiasian, other). In Joseph's dashboard file those flags
are 1 when the piece defends the group OR cites a concrete example,
not cited-only. News flags are ignored.

Hand-code override: if a future hand column is present and non-empty,
it overrules the rule-coded value for that field.
  theme           <- theme_hand or hand_theme
  antiwhite, ...  <- <flag>_hand or hand_<flag>
  type / genre    <- type_hand or hand_type (or genre_hand / hand_genre)
A row-level method / coding_method column is recorded but does not
change a value unless a matching hand column is also filled; once
Joseph writes hand codes into the main columns, those values are
already final.

Usage:
  python3 scripts/aggregate_racism_concepts.py
  python3 scripts/aggregate_racism_concepts.py --input PATH --country CAN
  python3 scripts/aggregate_racism_concepts.py --self-test
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import tempfile
import unittest
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
DEFAULT_JSON = REPO_ROOT / "data" / "racism_concepts.json"
DEFAULT_CANADA_CSV = Path(
    "/home/box/shared/stopbias-team/audit/racism_concepts/canada.csv"
)

THEME_IDS = [
    "antiwhite",
    "anti_ethnic_jewish",
    "anti_black",
    "anti_asian",
    "other",
]
EXAMPLE_IDS = [
    "ethnic_european",
    "ethnic_jewish",
    "black",
    "asian",
    "other",
]
# Joseph flag column -> view example_groups id
FLAG_TO_EXAMPLE = {
    "antiwhite": "ethnic_european",
    "antisemitic": "ethnic_jewish",
    "antiblack": "black",
    "antiasian": "asian",
    "other": "other",
}
# Schema-style example columns, if a pieces.csv is dropped in later
SCHEMA_EXAMPLE_TO_ID = {
    "example_ethnic_european": "ethnic_european",
    "example_ethnic_jewish": "ethnic_jewish",
    "example_black": "black",
    "example_asian": "asian",
    "example_other": "other",
}

THEME_TO_BUCKET = {
    "antiwhite": "antiwhite",
    "anti_white": "antiwhite",
    "antisemitism": "anti_ethnic_jewish",
    "antisemitic": "anti_ethnic_jewish",
    "anti_ethnic_jewish": "anti_ethnic_jewish",
    "anti_black": "anti_black",
    "antiblack": "anti_black",
    "anti_asian": "anti_asian",
    "antiasian": "anti_asian",
    "racism_general": "other",
    "islamophobia_anti_arab": "other",
    "anti_indigenous": "other",
    "anti_south_asian": "other",
    "other": "other",
}

# Display names for Joseph's short outlet codes. Unknown names pass through.
OUTLET_LABELS = {
    "Global": "Global News",
    "Global News": "Global News",
    "NatPost": "National Post",
    "National Post": "National Post",
    "Sun": "Toronto Sun",
    "Toronto Sun": "Toronto Sun",
    "CBC": "CBC",
    "Globe": "Globe and Mail",
    "Globe and Mail": "Globe and Mail",
    "Star": "Toronto Star",
    "Toronto Star": "Toronto Star",
    "CTV": "CTV News",
    "CTV News": "CTV News",
}
# Canada collection is designed around these 7 outlets (Joseph's NOTES.md).
# "3 of 7" in the coverage label uses this planned count, not a guess
# from the current file.
CANADA_PLANNED_OUTLETS = [
    "CBC",
    "Globe and Mail",
    "Toronto Star",
    "Global News",
    "CTV News",
    "National Post",
    "Toronto Sun",
]

TYPE_NORMALIZE = {
    "news": "news",
    "opinion": "opinion",
    "analysis": "opinion",
    "editorial": "opinion",
    "op-ed": "opinion",
    "oped": "opinion",
}


def _norm(value):
    return "" if value is None else str(value).strip()


def _first_filled(*values):
    for value in values:
        text = _norm(value)
        if text:
            return text
    return ""


def hand_or_rule(row, *names):
    """Return the first non-empty hand column, else the first non-empty rule column.

    Hand names are tried first, in the order given after any name that
    starts with 'hand' or ends with '_hand' has been collected from the
    explicit list and from conventional suffixes of the rule names.
    """
    fields = {k: _norm(v) for k, v in row.items()}
    hand_names = []
    rule_names = []
    for name in names:
        if name.startswith("hand_") or name.endswith("_hand"):
            hand_names.append(name)
        else:
            rule_names.append(name)
            hand_names.append(name + "_hand")
            hand_names.append("hand_" + name)
    for name in hand_names:
        if fields.get(name):
            return fields[name]
    for name in rule_names:
        if fields.get(name):
            return fields[name]
    return ""


def map_theme(raw):
    """Map a raw theme cell to one of the five view buckets.

    Returns (bucket, how) where how is 'empty', 'single', 'multi_same',
    or 'multi_conflict'.
    """
    parts = [p.strip() for p in _norm(raw).split(";") if p.strip()]
    if not parts:
        return "other", "empty"
    buckets = []
    for part in parts:
        key = part.lower().replace(" ", "_").replace("-", "_")
        # Keep anti_ethnic_jewish etc.; lowercasing is enough for our keys.
        buckets.append(THEME_TO_BUCKET.get(part, THEME_TO_BUCKET.get(key, "other")))
    unique = list(dict.fromkeys(buckets))
    if len(unique) == 1:
        return unique[0], ("single" if len(parts) == 1 else "multi_same")
    return "other", "multi_conflict"


def normalize_type(raw):
    key = _norm(raw).lower()
    return TYPE_NORMALIZE.get(key, "")


def flag_is_one(value):
    return _norm(value) == "1"


def outlet_label(raw):
    text = _norm(raw)
    return OUTLET_LABELS.get(text, text)


def parse_date(raw):
    text = _norm(raw)
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%Y-%m"):
        try:
            return datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def build_coverage_label(outlets_included, outlets_planned, hand_checked):
    """Exact wording used on the Canada view for the current partial file."""
    if not hand_checked and outlets_planned and outlets_included < outlets_planned:
        return (
            f"PROVISIONAL, partial: {outlets_included} of {outlets_planned} "
            "outlets, machine rule-coded, not hand-checked"
        )
    if not hand_checked:
        return "PROVISIONAL, machine rule-coded, not hand-checked"
    if outlets_planned and outlets_included < outlets_planned:
        return (
            f"PROVISIONAL, partial: {outlets_included} of {outlets_planned} "
            "outlets, hand-checked"
        )
    return "PROVISIONAL, hand-checked"


def read_rows(path):
    with path.open(newline="", encoding="utf-8-sig") as handle:
        return list(csv.DictReader(handle))


def aggregate_rows(rows, country_id="CAN"):
    news_n = 0
    opinion_n = 0
    news_themes = Counter()
    opinion_themes = Counter()
    examples = Counter()
    outlets = []
    seen_outlets = set()
    dates = []
    quality = {
        "rows": 0,
        "skipped_bad_type": 0,
        "empty_theme": 0,
        "unmapped_theme_tokens": Counter(),
        "multi_theme_rows": 0,
        "multi_theme_mapped_to_other": 0,
        "odd_dates": 0,
        "dates_outside_window": 0,
        "duplicate_urls": 0,
        "duplicate_title_outlet_date_sets": 0,
        "duplicate_title_outlet_date_rows": 0,
        "methods": Counter(),
        "hand_column_overrides": 0,
    }
    url_counts = Counter()
    title_key_counts = Counter()
    window_start = datetime(2021, 1, 1).date()
    window_end = datetime(2026, 11, 30).date()

    for row in rows:
        quality["rows"] += 1
        # Detect whether a hand column actually overrode a rule value.
        theme_rule = _first_filled(row.get("theme"))
        theme_raw = hand_or_rule(row, "theme")
        if theme_raw != theme_rule and theme_raw:
            quality["hand_column_overrides"] += 1
        type_raw = hand_or_rule(row, "type", "genre")
        side = normalize_type(type_raw)
        if side not in ("news", "opinion"):
            quality["skipped_bad_type"] += 1
            continue

        bucket, how = map_theme(theme_raw)
        if how == "empty":
            quality["empty_theme"] += 1
        if how.startswith("multi"):
            quality["multi_theme_rows"] += 1
        if how == "multi_conflict":
            quality["multi_theme_mapped_to_other"] += 1
        for part in [p.strip() for p in _norm(theme_raw).split(";") if p.strip()]:
            key = part.lower().replace(" ", "_").replace("-", "_")
            if part not in THEME_TO_BUCKET and key not in THEME_TO_BUCKET:
                quality["unmapped_theme_tokens"][part] += 1

        if side == "news":
            news_n += 1
            news_themes[bucket] += 1
        else:
            opinion_n += 1
            opinion_themes[bucket] += 1
            for col, example_id in FLAG_TO_EXAMPLE.items():
                flag_val = hand_or_rule(row, col)
                # Schema-style columns, if present, also accept a hand override.
                schema_col = [k for k, v in SCHEMA_EXAMPLE_TO_ID.items() if v == example_id]
                if schema_col:
                    schema_val = hand_or_rule(row, schema_col[0])
                    if schema_val:
                        flag_val = schema_val
                if flag_is_one(flag_val):
                    examples[example_id] += 1

        label = outlet_label(row.get("outlet"))
        if label and label not in seen_outlets:
            seen_outlets.add(label)
            outlets.append(label)

        parsed = parse_date(row.get("date"))
        if parsed is None:
            quality["odd_dates"] += 1
        else:
            dates.append(parsed)
            if parsed < window_start or parsed > window_end:
                quality["dates_outside_window"] += 1

        url = _norm(row.get("url"))
        if url:
            url_counts[url] += 1
        title_key_counts[(
            _norm(row.get("title")).lower(),
            _norm(row.get("outlet")).lower(),
            _norm(row.get("date")),
        )] += 1

        method = _first_filled(
            row.get("coding_method"),
            row.get("method"),
        )
        if not method:
            notes = _norm(row.get("coding_notes"))
            if "method=hand" in notes:
                method = "hand"
            elif "method=rule_v1" in notes:
                method = "rule_v1"
        if method:
            quality["methods"][method] += 1

    quality["duplicate_urls"] = sum(n for n in url_counts.values() if n > 1)
    dup_sets = [n for n in title_key_counts.values() if n > 1]
    quality["duplicate_title_outlet_date_sets"] = len(dup_sets)
    quality["duplicate_title_outlet_date_rows"] = sum(dup_sets)

    def theme_block(counter, n):
        return {theme_id: int(counter.get(theme_id, 0)) for theme_id in THEME_IDS}

    def example_block(counter):
        return {example_id: int(counter.get(example_id, 0)) for example_id in EXAMPLE_IDS}

    # Stable outlet order: planned Canada list first, then any extras.
    planned = list(CANADA_PLANNED_OUTLETS) if country_id == "CAN" else []
    ordered = [name for name in planned if name in seen_outlets]
    for name in outlets:
        if name not in ordered:
            ordered.append(name)

    included = len(ordered)
    planned_n = len(planned) if planned else included
    hand_checked = False  # no finished hand-check column / pass yet
    label = build_coverage_label(included, planned_n if planned else 0, hand_checked)

    date_start = min(dates).isoformat() if dates else None
    date_end = max(dates).isoformat() if dates else None

    country = {
        "id": country_id,
        "label": "Canada" if country_id == "CAN" else country_id,
        "status": "coded",
        "provisional": True,
        "period": {"start": "2021-01", "end": "2026-11"},
        "coverage": {
            "provisional": True,
            "partial": bool(planned and included < planned_n),
            "hand_checked": hand_checked,
            "method": "rule_v1",
            "label": label,
            "outlets": ordered,
            "outlets_included": included,
            "outlets_planned": planned_n if planned else included,
            "show_outlet_comparisons": False,
            "examples_are_defended_or_cited": True,
            "date_start": date_start,
            "date_end": date_end,
        },
        "news": {
            "n": news_n,
            "themes": theme_block(news_themes, news_n),
        },
        "opinion": {
            "n": opinion_n,
            "themes": theme_block(opinion_themes, opinion_n),
            "examples_n": opinion_n,
            "examples": example_block(examples),
        },
    }
    return country, quality


def quality_report(quality):
    lines = [
        f"rows: {quality['rows']}",
        f"skipped_bad_type: {quality['skipped_bad_type']}",
        f"empty_theme: {quality['empty_theme']}",
        f"multi_theme_rows: {quality['multi_theme_rows']}",
        f"multi_theme_mapped_to_other: {quality['multi_theme_mapped_to_other']}",
        f"odd_dates: {quality['odd_dates']}",
        f"dates_outside_window: {quality['dates_outside_window']}",
        f"duplicate_urls: {quality['duplicate_urls']}",
        f"duplicate_title_outlet_date_sets: {quality['duplicate_title_outlet_date_sets']}",
        f"duplicate_title_outlet_date_rows: {quality['duplicate_title_outlet_date_rows']}",
        f"hand_column_overrides: {quality['hand_column_overrides']}",
        f"methods: {dict(quality['methods'])}",
    ]
    if quality["unmapped_theme_tokens"]:
        lines.append(f"unmapped_theme_tokens: {dict(quality['unmapped_theme_tokens'])}")
    return "\n".join(lines)


def merge_into_json(data, country):
    countries = list(data.get("countries") or [])
    replaced = False
    for i, existing in enumerate(countries):
        if existing and existing.get("id") == country["id"]:
            # Keep the public label from the existing file when present.
            if existing.get("label") and not country.get("label"):
                country["label"] = existing["label"]
            elif existing.get("label"):
                country["label"] = existing["label"]
            countries[i] = country
            replaced = True
            break
    if not replaced:
        countries.append(country)
    data["countries"] = countries
    return data


def load_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def dump_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


class SelfTests(unittest.TestCase):
    def test_theme_mapping(self):
        self.assertEqual(map_theme("antisemitism"), ("anti_ethnic_jewish", "single"))
        self.assertEqual(map_theme("anti_white"), ("antiwhite", "single"))
        self.assertEqual(map_theme("racism_general"), ("other", "single"))
        self.assertEqual(map_theme("anti_indigenous"), ("other", "single"))
        self.assertEqual(map_theme("islamophobia_anti_arab"), ("other", "single"))
        self.assertEqual(map_theme("anti_south_asian"), ("other", "single"))
        self.assertEqual(map_theme(""), ("other", "empty"))
        self.assertEqual(
            map_theme("antisemitism;islamophobia_anti_arab"),
            ("other", "multi_conflict"),
        )
        self.assertEqual(
            map_theme("antisemitism;anti_ethnic_jewish"),
            ("anti_ethnic_jewish", "multi_same"),
        )

    def test_hand_column_overrides_rule(self):
        rows = [
            {
                "title": "A",
                "outlet": "Global",
                "date": "2022-01-15",
                "url": "https://example.test/a",
                "type": "news",
                "theme": "racism_general",
                "theme_hand": "anti_white",
                "antiwhite": "0",
                "antisemitic": "0",
                "antiblack": "0",
                "antiasian": "0",
                "other": "0",
            },
            {
                "title": "B",
                "outlet": "NatPost",
                "date": "2022-02-01",
                "url": "https://example.test/b",
                "type": "opinion",
                "theme": "antisemitism",
                "antiwhite": "0",
                "antiwhite_hand": "1",
                "antisemitic": "1",
                "antiblack": "0",
                "antiasian": "0",
                "other": "0",
            },
        ]
        country, quality = aggregate_rows(rows, "CAN")
        self.assertEqual(country["news"]["n"], 1)
        self.assertEqual(country["news"]["themes"]["antiwhite"], 1)
        self.assertEqual(country["news"]["themes"]["other"], 0)
        self.assertEqual(country["opinion"]["examples"]["ethnic_european"], 1)
        self.assertEqual(country["opinion"]["examples"]["ethnic_jewish"], 1)
        self.assertEqual(quality["hand_column_overrides"], 1)
        self.assertEqual(country["coverage"]["outlets"], ["Global News", "National Post"])
        self.assertFalse(country["coverage"]["show_outlet_comparisons"])
        self.assertTrue(country["coverage"]["partial"])
        self.assertIn("3 of 7" if False else "2 of 7", country["coverage"]["label"])
        self.assertEqual(
            country["coverage"]["label"],
            "PROVISIONAL, partial: 2 of 7 outlets, machine rule-coded, not hand-checked",
        )


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--input", type=Path, default=DEFAULT_CANADA_CSV, help="Source CSV (read-only)")
    parser.add_argument("--json", type=Path, default=DEFAULT_JSON, help="data/racism_concepts.json to update")
    parser.add_argument("--country", default="CAN", help="Country id to write (default CAN)")
    parser.add_argument("--self-test", action="store_true", help="Run built-in mapping and hand-override tests")
    args = parser.parse_args(argv)

    if args.self_test:
        suite = unittest.defaultTestLoader.loadTestsFromTestCase(SelfTests)
        result = unittest.TextTestRunner(verbosity=2).run(suite)
        return 0 if result.wasSuccessful() else 1

    path = args.input
    if not path.is_file():
        print(f"error: CSV not found: {path}", file=sys.stderr)
        return 2
    rows = read_rows(path)
    country, quality = aggregate_rows(rows, args.country)
    data = load_json(args.json)
    merge_into_json(data, country)
    dump_json(args.json, data)
    print(f"updated {args.json} from {path} ({quality['rows']} rows)")
    print(quality_report(quality))
    news = country["news"]
    opinion = country["opinion"]
    print("news themes:", news["n"], dict(news["themes"]))
    print("opinion themes:", opinion["n"], dict(opinion["themes"]))
    print("opinion examples:", opinion["examples_n"], dict(opinion["examples"]))
    print("coverage:", country["coverage"]["label"])
    print("outlets:", ", ".join(country["coverage"]["outlets"]))
    print("dates:", country["coverage"]["date_start"], "to", country["coverage"]["date_end"])
    return 0


if __name__ == "__main__":
    sys.exit(main())
