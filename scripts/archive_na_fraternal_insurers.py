#!/usr/bin/env python3
"""Archive North America fraternal insurers out of finances totals.

Moves organizations in the north-america region tagged 'ins' from
organizations into excluded_organizations. Records are kept, not deleted.
Recomputes group expected_sum / expected_sum_exact and per-capita expected
values. Does not invent amounts: every total is a sum of remaining org
amounts (minus subtract_series where that is already defined).

Usage:
  python3 scripts/archive_na_fraternal_insurers.py
"""
from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "finances.json"
REASON = "fraternal insurer: insurance business, not advocacy or communal giving"


def round_to(value: float, decimals: int) -> float:
    scale = 10 ** decimals
    return round(value * scale) / scale


def sum_group(region: dict, group: dict) -> float:
    orgs = {o["id"]: o for o in region.get("organizations") or [] if o.get("id")}
    exclude = set(group.get("exclude_tags") or [])
    if group.get("org_ids"):
        ids = list(group["org_ids"])
    else:
        ids = [o["id"] for o in region.get("organizations") or [] if o.get("bucket") == group.get("bucket")]
    total = 0.0
    for oid in ids:
        o = orgs.get(oid)
        if not o or o.get("amount") is None:
            continue
        tags = o.get("tags") or []
        if any(t in exclude for t in tags):
            continue
        total += float(o["amount"])
    series = {s["id"]: s for s in region.get("series") or [] if s.get("id")}
    for sid in group.get("subtract_series") or []:
        s = series.get(sid)
        if s and s.get("amount") is not None:
            total -= float(s["amount"])
    return total


def population_count(region: dict, pop_id: str) -> float:
    for p in region.get("populations") or []:
        if p.get("id") == pop_id:
            return float(p["count"])
    raise SystemExit(f"missing population {pop_id}")


def main() -> None:
    data = json.loads(DATA.read_text(encoding="utf-8"))
    na = next(r for r in data["regions"] if r["id"] == "north-america")
    existing_excl = list(na.get("excluded_organizations") or [])
    pool = list(na.get("organizations") or []) + existing_excl
    # Idempotent: pull every ins-tagged record out of the live list.
    kept, archived = [], []
    seen = set()
    for o in pool:
        oid = o.get("id")
        if oid in seen:
            continue
        seen.add(oid)
        if "ins" in (o.get("tags") or []):
            rec = dict(o)
            rec["reason"] = REASON
            archived.append(rec)
        else:
            kept.append(o)
    if len(archived) != 12:
        raise SystemExit(f"expected 12 insurers, found {len(archived)}")
    archived_ids = {o["id"] for o in archived}
    archived_total = sum(float(o["amount"]) for o in archived)
    before_gross = sum(
        float(o["amount"])
        for o in pool
        if o.get("bucket") == "european_heritage" and "ins" not in (o.get("tags") or [])
    ) + archived_total

    na["organizations"] = kept
    na["excluded_organizations"] = archived

    # heritage_broad listed Sons of Norway (an insurer). Drop archived ids.
    for g in na["groups"]:
        if g.get("org_ids"):
            new_ids = [i for i in g["org_ids"] if i not in archived_ids]
            if len(new_ids) != len(g["org_ids"]):
                g["org_ids"] = new_ids
                if g["id"] == "heritage_broad":
                    g["label"] = "Ethnic European heritage groups (5 US groups)"

    for g in na["groups"]:
        total = sum_group(na, g)
        g["expected_sum_exact"] = total
        g["expected_sum"] = int(round(total))
        if g["id"] == "european_heritage_gross":
            n = sum(1 for o in kept if o.get("bucket") == "european_heritage")
            g["label"] = f"Ethnic European heritage organizations ({n})"
        if g["id"] == "european_heritage_adjusted":
            g["label"] = "Ethnic European heritage organizations"

    # Text that currently says unadjusted totals include insurers.
    communal = next(c for c in na["comparisons"] if c["id"] == "communal")
    for pie in communal.get("pies") or []:
        if pie.get("id") == "adjusted" and "subtitle" in pie:
            pie["subtitle"] = (
                "Adjusted / Excludes donor-advised funds, the ADL and HIAS foundations, "
                "and JFNA pass-throughs (Jewish). Fraternal insurers are excluded from "
                "both heritage totals (they are insurance businesses, not advocacy or communal giving)."
            )
        if pie.get("id") == "gross" and "subtitle" in pie:
            # leave structure; insurers are no longer in the gross total
            pass
    for gap in communal.get("gaps") or []:
        if gap["id"] == "gross":
            gap["definition"] = (
                "All listed ethnic Jewish communal organizations compared with all listed "
                "ethnic European heritage organizations. Fraternal insurers are listed separately "
                "and are not included in either the unadjusted or the adjusted ethnic European total."
            )
        if gap["id"] == "adjusted":
            gap["definition"] = (
                "The ethnic Jewish total excludes donor-advised funds, affiliate foundations, "
                "and the JFNA pass-through recorded in the tally worksheet. Fraternal insurers "
                "are excluded from both the unadjusted and adjusted ethnic European totals "
                "because they are insurance businesses, not advocacy or communal giving."
            )
    def resolve_amount(src):
        if src and src.get("type") == "group":
            return next(g["expected_sum_exact"] for g in na["groups"] if g["id"] == src["id"])
        if src and src.get("type") == "series":
            return next(float(s["amount"]) for s in na["series"] if s["id"] == src["id"])
        raise SystemExit("unresolved amount_from " + repr(src))

    for cmp in na.get("comparisons") or []:
        for row in cmp.get("per_capita_rows") or []:
            raw = resolve_amount(row["amount_from"]) / population_count(na, row["population_id"])
            row["expected"] = round_to(raw, row.get("decimals") or 2)

    jfna = next(c for c in na["comparisons"] if c["id"] == "jfna")
    if jfna.get("chart_footer"):
        jfna["chart_footer"] = jfna["chart_footer"].replace(
            "Sons of Norway revenue is partly insurance. ",
            "Fraternal insurers, including Sons of Norway, are listed separately and are not included in the heritage totals. ",
        )
    for pie in jfna.get("pies") or []:
        if pie.get("id") == "narrow" and "subtitle" in pie:
            pie["subtitle"] = (
                "Narrow scenario / Heritage groups vs JFNA unrestricted campaign (FY25)"
            )
        if pie.get("id") == "broad" and "subtitle" in pie:
            pie["subtitle"] = (
                "Broad scenario / Heritage groups vs JFNA total fundraising (FY25)"
            )

    new_caveats = []
    for c in na.get("caveats") or []:
        if "fraternal insurers" in c:
            c = (
                "The adjusted Jewish total excludes donor-advised funds, the ADL Foundation, "
                "the HIAS Foundation, and $148 million in JFNA pass-throughs (worksheet figure). "
                "Twelve fraternal insurers are listed separately and are excluded from both the "
                "unadjusted and adjusted ethnic European heritage totals: they are insurance "
                "businesses, not advocacy or communal giving."
            )
        new_caveats.append(c)
    na["caveats"] = new_caveats

    DATA.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    after_gross = sum_group(na, next(g for g in na["groups"] if g["id"] == "european_heritage_gross"))
    after_adj = sum_group(na, next(g for g in na["groups"] if g["id"] == "european_heritage_adjusted"))
    print("archived", len(archived), "insurers, total", archived_total)
    print("european_heritage before_gross", before_gross)
    print("european_heritage after_gross", after_gross)
    print("european_heritage after_adjusted", after_adj)
    print("wrote", DATA)


if __name__ == "__main__":
    main()
