#!/usr/bin/env python3
"""Update UK, Australia, France and Germany Regional entries from europe_v2 / australia_v2."""
from __future__ import annotations

import json
import math
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PATH = ROOT / "data" / "finances.json"
SRC = Path("/home/box/shared/stopbias-team/finance-data")

SIDE_META = [
    ("European", "european", "Ethnic European", "#ffffff"),
    ("Jewish", "jewish", "Ethnic Jewish", "#e01010"),
    ("African", "african", "African/Black", "#f4b942"),
    ("Chinese", "chinese", "Chinese", "#4aa3df"),
    ("Japanese", "japanese", "Japanese", "#d17ad4"),
    ("South Asian (Hindu/Sikh)", "south-asian-hindu-sikh", "South Asian / Hindu / Sikh", "#3cbf7a"),
    ("Muslim", "muslim", "Muslim", "#e8963a"),
]
SID = {m[0]: m for m in SIDE_META}


def clean(v):
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    return v


def sides_and_totals(totals_by_side):
    sides, by_side = [], {}
    for source, sid, label, color in SIDE_META:
        if source not in totals_by_side:
            continue
        src = totals_by_side[source]
        sides.append({"id": sid, "label": label, "color": color, "source_side": source})
        by_side[sid] = {
            "total": clean(src.get("total")),
            "org_count": clean(src.get("org_count")),
            "avg_per_org": clean(src.get("avg_per_org")),
            "total_excl_religious": clean(src.get("total_excl_religious")),
            "per_person": clean(src.get("per_person")),
            "per_person_excl_religious": clean(src.get("per_person_excl_religious")),
            "denominator": clean(src.get("denominator")),
            "denominator_label": src.get("denominator_label"),
            "ratio_vs_european_per_person": clean(src.get("ratio_vs_european_per_person")),
            "ratio_vs_european_per_person_excl_religious": clean(src.get("ratio_vs_european_per_person_excl_religious")),
            "heritage_cultural": clean(src.get("heritage_cultural")),
            "religious": clean(src.get("religious")),
            "advocacy": clean(src.get("advocacy")),
            "of_which_mixed": clean(src.get("of_which_mixed")),
        }
    return sides, by_side


def sanitize(obj):
    if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
        return None
    if isinstance(obj, dict):
        return {k: sanitize(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [sanitize(v) for v in obj]
    return obj


def main():
    data = json.loads(PATH.read_text())
    eu = json.loads((SRC / "europe_v2.json").read_text())
    au = json.loads((SRC / "australia_v2.json").read_text())
    uk_src = eu["uk"]
    by = {r["id"]: r for r in data["regions"]}

    # --- United Kingdom ---
    uk = by["united-kingdom"]
    sides, totals = sides_and_totals(uk_src["totals_by_side"])
    uk["provisional"] = True
    uk["source_file"] = "europe_v2.json"
    uk["geography"] = uk_src.get("geography")
    uk["source_dataset"] = uk_src.get("source_dataset")
    uk["method"] = eu.get("method")
    uk["sides"] = sides
    uk["totals"] = {"by_side": totals}
    uk["sensitivities"] = {
        "european_diaspora_only": {
            "total": uk_src["sensitivities"]["European_diaspora_only_total"],
            "org_count": uk_src["sensitivities"]["European_diaspora_only_org_count"],
            "on_white_minority_denominator": uk_src["sensitivities"]["European_diaspora_only_on_White_minority_denominator"],
        },
        "japanese_excluding_japan_house": uk_src["sensitivities"]["Japanese_excluding_Japan_House_London"],
        "japanese_all_registers_incl_scotland": uk_src.get("japanese_all_registers_incl_scotland"),
        "jewish_excluding_grantmaking_trusts": uk_src["sensitivities"].get("Jewish_excluding_grantmaking_trusts"),
        "jewish_per_person_religion_or_ethnicity": uk_src["sensitivities"].get("Jewish_per_person_on_religion_or_ethnicity_denominator_EW_plus_Scotland"),
    }
    uk["caveats"] = list(uk_src.get("caveats") or []) + [
        "The method differs from Canada and the US: care operators and religious schools are included and flagged.",
        "The European base is all White residents (including White British), so the ratios versus ethnic European are upper bounds.",
        "Name matching undercounts every side.",
        "A registered address is not where the money is spent.",
        "Organizations that could not be assigned to a municipal city are counted only in these national totals.",
    ]
    uk["layout"] = "sides"
    uk["show_per_person"] = True
    # Keep a single comparison so the region switcher still works; pies are built from sides in JS.
    uk["default_comparison"] = "communal"
    uk["comparisons"] = [{
        "id": "communal",
        "label": "Communal organizations",
        "title": "United Kingdom published charity income by group",
        "pies_from_sides": ["total", "total_excl_religious"],
        "per_capita_rows": [],  # per-person comes from sides; do not recompute
        "chart_footer": "Figures are latest filed total income from the Charity Commission and OSCR, not lobbying spend.",
    }]
    # Keep fx; drop stale group-sum organizations from the superseded international.json compilation
    # so they cannot be mistaken for v2 totals. Org-level lists for cities live in municipal_finances.json.
    uk["organizations"] = []
    uk["groups"] = []
    uk["populations"] = [
        {
            "id": sid + "-denominator",
            "side": sid,
            "count": tot.get("denominator"),
            "label": tot.get("denominator_label"),
        }
        for sid, tot in totals.items()
    ]

    # --- Australia ---
    australia = by["australia"]
    sides, totals = sides_and_totals(au["totals_by_side"])
    australia["provisional"] = True
    australia["source_file"] = "australia_v2.json"
    australia["geography"] = au.get("geography")
    australia["source_dataset"] = au.get("source_dataset")
    australia["method"] = au.get("method")
    australia["sides"] = sides
    australia["totals"] = {"by_side": totals}
    australia["sensitivities"] = {
        "ratios_vs_continental_European_ancestry_per_person": au["sensitivities"]["ratios_vs_continental_European_ancestry_per_person"],
        "excluding_government_revenue": au["sensitivities"]["excluding_government_revenue"],
        "jewish_excluding_grantmakers_foundations": au["sensitivities"].get("Jewish_excluding_grantmakers_foundations"),
    }
    australia["government_revenue_by_side"] = au.get("government_revenue_by_side")
    australia["aged_care_name_matched_revenue_by_side"] = au.get("aged_care_name_matched_revenue_by_side")
    australia["caveats"] = list(au.get("caveats") or []) + [
        "The method differs from Canada and the US: care operators and religious schools are included and flagged.",
        "The European base is summed ancestry responses, so European per-person is a lower bound and the ratios versus ethnic European are upper bounds.",
        "Name matching undercounts every side.",
        "A registered address is not where the money is spent.",
        "Organizations that could not be assigned to a Greater Capital City Statistical Area are counted only in these national totals.",
    ]
    australia["layout"] = "sides"
    australia["show_per_person"] = True
    australia["default_comparison"] = "communal"
    australia["comparisons"] = [{
        "id": "communal",
        "label": "Communal organizations",
        "title": "Australia published charity revenue by group",
        "pies_from_sides": ["total", "total_excl_religious"],
        "per_capita_rows": [],
        "chart_footer": "Figures are ACNC 2024 AIS total revenue, not lobbying spend.",
    }]
    australia["organizations"] = []
    australia["groups"] = []
    australia["populations"] = [
        {
            "id": sid + "-denominator",
            "side": sid,
            "count": tot.get("denominator"),
            "label": tot.get("denominator_label"),
        }
        for sid, tot in totals.items()
    ]
    unmatched = au.get("geocoding") or {}
    australia["unmatched_national_only"] = {
        "no_gccsa_count": unmatched.get("no_gccsa_count"),
        "no_gccsa_revenue": unmatched.get("no_gccsa_revenue_aud"),
        "no_gccsa_orgs": unmatched.get("no_gccsa_orgs"),
        "currency": "AUD",
    }
    uk["unmatched_national_only"] = {
        "unresolved_postcode_count": uk_src["geocoding"]["unresolved_postcode_count"],
        "unresolved_revenue": uk_src["geocoding"]["unresolved_revenue_gbp"],
        "currency": "GBP",
    }

    # --- France and Germany: amounts only, no per-person ---
    fg = eu["france_germany"]
    orgs_by_country = {"France": [], "Germany": []}
    for o in fg.get("organisations") or []:
        rec = {
            "name": o.get("name"),
            "side": "jewish" if o.get("side") == "Jewish" else ("european" if o.get("side") == "European" else o.get("side")),
            "source_side": o.get("side"),
            "amount": o.get("revenue_local"),
            "currency": o.get("currency"),
            "amount_usd": o.get("revenue_usd"),
            "fiscal_year": o.get("fiscal_year"),
            "source_url": o.get("source_url"),
            "category": o.get("category"),
            "measure": o.get("measure"),
            "flags": o.get("flags"),
            "country": o.get("country"),
        }
        orgs_by_country[o["country"]].append(rec)

    def apply_fg(region, country, total_keys):
        region["provisional"] = True
        region["source_file"] = "europe_v2.json"
        region["layout"] = "sides"
        region["show_per_person"] = False
        region["france_germany_note"] = fg.get("note")
        region["germany_overlap_note"] = fg.get("germany_overlap_note") if country == "Germany" else None
        region["organizations"] = orgs_by_country[country]
        region["groups"] = []
        sides = []
        by_side = {}
        # Preserve side order European then Jewish when both exist
        for label, sid, pretty, color in SIDE_META:
            key = f"{country} {label}"
            if key not in total_keys:
                continue
            src = fg["totals"][key]
            sides.append({"id": sid, "label": pretty, "color": color, "source_side": label})
            by_side[sid] = {
                "total_local": src.get("total_local"),
                "currencies": src.get("currencies"),
                "total_usd": src.get("total_usd"),
                "org_count": src.get("org_count"),
                "per_person": None,
                "per_person_note": src.get("per_person_note") or "no official denominator",
                # do not invent a single-currency total when currencies are mixed
                "total": src.get("total_local") if src.get("currencies") == ["EUR"] or src.get("currencies") == [region["currency"]] else None,
            }
        region["sides"] = sides
        region["totals"] = {"by_side": by_side, "source": fg["totals"]}
        region["caveats"] = [
            fg.get("note"),
        ]
        if country == "Germany" and fg.get("germany_overlap_note"):
            region["caveats"].append(fg.get("germany_overlap_note"))
        region["default_comparison"] = "communal"
        region["comparisons"] = [{
            "id": "communal",
            "label": "Communal organizations",
            "title": country + " published amounts by group",
            "pies_from_sides": ["total"] if any(v.get("total") for v in by_side.values()) else [],
            "per_capita_rows": [],
            "chart_footer": "Amounts only. No per-person figures: there is no official census denominator.",
        }]
        region["populations"] = []

    apply_fg(by["france"], "France", fg["totals"])
    apply_fg(by["germany"], "Germany", fg["totals"])

    data["source_files"] = list(dict.fromkeys((data.get("source_files") or []) + ["europe_v2.json", "australia_v2.json"]))
    PATH.write_text(json.dumps(sanitize(data), ensure_ascii=False, indent=2) + "\n")
    print("Updated", PATH)
    for rid in ("united-kingdom", "australia", "france", "germany"):
        r = by[rid]
        print(rid, "sides", [s["id"] for s in r.get("sides") or []], "show_pp", r.get("show_per_person"))


if __name__ == "__main__":
    main()
