#!/usr/bin/env python3
"""Build data/media/police_pilot_2020.json from Joseph's aggregate CSVs.

Reads only police_index.csv and police_summary_by_race.csv.
Never reads victim-level or sample files. Never writes personal names
except the already-published comparison label "excluding George Floyd",
which is required to identify that aggregate row.

Usage:
  python3 data/media/build_police_pilot_2020.py
  python3 data/media/build_police_pilot_2020.py --source DIR --output PATH
"""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

DEFAULT_SOURCE = Path("/workspace/stopbias/police")
REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_OUTPUT = REPO_ROOT / "data" / "media" / "police_pilot_2020.json"

INDEX_NAME = "police_index.csv"
SUMMARY_NAME = "police_summary_by_race.csv"
FORBIDDEN = (
    "police_victims_coverage.csv",
    "police_sample.csv",
    "police_stories.csv",
    "police_queries.csv",
    "police_top10.csv",
)

ROW_ALL = "All five outlets, all sampled victims"
ROW_EXCL = "All five outlets, excluding George Floyd"
ROW_RANDOM = "All five outlets, random stratum only (no charged-officer cases)"


def read_csv(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def fnum(row: dict[str, str], key: str) -> float:
    return float(row[key])


def row_named(rows: list[dict[str, str]], name: str) -> dict[str, str]:
    for row in rows:
        if row.get("comparison") == name:
            return row
    raise SystemExit(f"missing comparison row: {name}")


def summary_race(rows: list[dict[str, str]], race: str) -> dict[str, str]:
    for row in rows:
        if row.get("race") == race:
            return row
    raise SystemExit(f"missing summary row: {race}")


def build(source: Path) -> dict:
    for name in FORBIDDEN:
        # Defensive: never open these, even if present in the source folder.
        if name in (INDEX_NAME, SUMMARY_NAME):
            raise SystemExit("refusing to treat a forbidden file as input")
    index_rows = read_csv(source / INDEX_NAME)
    summary_rows = read_csv(source / SUMMARY_NAME)
    white = summary_race(summary_rows, "White")
    black = summary_race(summary_rows, "Black")
    all_row = row_named(index_rows, ROW_ALL)
    excl = row_named(index_rows, ROW_EXCL)
    random_row = row_named(index_rows, ROW_RANDOM)

    def share_block(row: dict[str, str]) -> dict:
        return {
            "white": fnum(row, "white_share_covered"),
            "black": fnum(row, "black_share_covered"),
            "ratio": fnum(row, "coverage_share_ratio_B_over_W"),
            "ratio_display": row["signed_a"].replace("x", "×"),
            "ci95": row["ratio_a_ci95"].replace("-", "–"),
        }

    return {
        "version": "0.1.0-pilot",
        "pilot": True,
        "finding_published": False,
        "year": 2020,
        "country": "USA",
        "source": {
            "name": "Mapping Police Violence",
            "abbreviation": "MPV",
            "covers": "all killings by police, including restraint deaths",
        },
        "outlets": ["AP", "CNN", "Fox", "NYT", "WaPo"],
        "coverage_window": "from the death date to one year after",
        "killings": {
            "white": int(float(white["all_killings"])),
            "black": int(float(black["all_killings"])),
        },
        "named_frame": {
            "white": int(float(white["frame_named_victims"])),
            "black": int(float(black["frame_named_victims"])),
        },
        "sample": {
            "white": int(float(white["sampled"])),
            "black": int(float(black["sampled"])),
            "white_random": int(float(white["sampled_random"])),
            "black_random": int(float(black["sampled_random"])),
        },
        "all_sampled": {
            **share_block(all_row),
            "white_mean_stories": fnum(all_row, "white_mean_stories"),
            "black_mean_stories": fnum(all_row, "black_mean_stories"),
        },
        "excluding_george_floyd": {
            **share_block(excl),
            "white_mean_stories": fnum(excl, "white_mean_stories"),
            "black_mean_stories": fnum(excl, "black_mean_stories"),
        },
        "random_stratum_only": share_block(random_row),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    data = build(args.source)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("wrote", args.output)


if __name__ == "__main__":
    main()
