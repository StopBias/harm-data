#!/usr/bin/env python3
"""Build data/municipal_finances.json from Oracle's read-only finance-data files.

Sources (do not edit):
  canada_cities.json, calgary_v2.json, calgary_antiracism_census.json, us_cities.json

Coordinates (checked, recorded in the output):
  Canada: population-weighted mean of Statistics Canada 2021 GeoSuite CSD
    representative points (CSDRPLAT, CSDRPLONG) for CSDs in each CMA, weighted
    by CSDPOP2021. GeoSuite catalogue 92-150-X, retrieved from the mountainMath
    public mirror https://data.mountainmath.ca/census/geo_suite/2021/CSD.parquet
    because www12.statcan.gc.ca returned HTTP 403 to programmatic download.
    Statistics Canada Open Licence. Official GeoSuite CMA tables have no
    representative-point fields.
  United States: U.S. Census Bureau 2025 Gazetteer of Places, INTPTLAT/INTPTLONG
    (internal point of the incorporated place). File:
    https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_place_national.zip

Figures are copied from the source files. This script does not invent amounts.
"""
from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
import math
from copy import deepcopy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "municipal_finances.json"
SRC = Path("/home/box/shared/stopbias-team/finance-data")

SIDE_META = [
    ("european", "ethnic European", "#ffffff", "European"),
    ("jewish", "ethnic Jewish", "#e01010", "Jewish"),
    ("african", "African/Black", "#f4b942", "African"),
    ("chinese", "Chinese", "#4aa3df", "Chinese"),
    ("japanese", "Japanese", "#d17ad4", "Japanese"),
    ("south-asian-hindu-sikh", "South Asian / Hindu / Sikh", "#3cbf7a", "South Asian/Hindu/Sikh"),
    ("muslim", "Muslim", "#e8963a", "Muslim"),
]
# US file uses "South Asian" rather than "South Asian/Hindu/Sikh"
SIDE_BY_SOURCE = {m[3]: m for m in SIDE_META}
SIDE_BY_SOURCE["South Asian"] = SIDE_BY_SOURCE["South Asian/Hindu/Sikh"]

CRA_DATASET = "https://open.canada.ca/data/en/dataset/4b60228a-2b78-45d3-8e05-f7150b8fe8d8"
STATCAN_URLS = {
    "98-10-0342-01": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=9810034201",
    "98-10-0356-01": "https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=9810035601",
}

# Checked CMA centres — see module docstring.
CANADA_COORDS = {
    "toronto": {
        "lat": 43.744785, "lon": -79.498529,
        "cma_uid": "535", "cma_name": "Toronto",
        "principal_csd": {"name": "Toronto", "csduid": "3520005", "lat": 43.721604, "lon": -79.391288},
    },
    "montreal": {
        "lat": 45.537986, "lon": -73.683777,
        "cma_uid": "462", "cma_name": "Montréal",
        "principal_csd": {"name": "Montréal", "csduid": "2466023", "lat": 45.507557, "lon": -73.723071},
    },
    "vancouver": {
        "lat": 49.208390, "lon": -122.931519,
        "cma_uid": "933", "cma_name": "Vancouver",
        "principal_csd": {"name": "Vancouver", "csduid": "5915022", "lat": 49.254333, "lon": -123.111208},
    },
    "edmonton": {
        "lat": 53.528331, "lon": -113.523872,
        "cma_uid": "835", "cma_name": "Edmonton",
        "principal_csd": {"name": "Edmonton", "csduid": "4811061", "lat": 53.519556, "lon": -113.501966},
    },
    "ottawa-gatineau": {
        "lat": 45.292191, "lon": -75.796592,
        "cma_uid": "505", "cma_name": "Ottawa - Gatineau",
        "principal_csd": {"name": "Ottawa", "csduid": "3506008", "lat": 45.211841, "lon": -75.849244},
    },
    "calgary": {
        "lat": 51.053338, "lon": -114.064440,
        "cma_uid": "825", "cma_name": "Calgary",
        "principal_csd": {"name": "Calgary", "csduid": "4806016", "lat": 51.034321, "lon": -114.05284},
        "earlier_brief_downtown": {"lat": 51.0447, "lon": -114.0719},
    },
}
CANADA_COORD_SOURCE = {
    "method": "Population-weighted mean of Statistics Canada 2021 GeoSuite CSD representative points (CSDRPLAT, CSDRPLONG) for CSDs in the CMA, weighted by CSDPOP2021.",
    "catalogue": "92-150-X",
    "retrieved_from": "https://data.mountainmath.ca/census/geo_suite/2021/CSD.parquet",
    "note": "www12.statcan.gc.ca returned HTTP 403 to programmatic download of the GeoSuite zip; the mountainMath mirror is a public copy of the same GeoSuite tables under the Statistics Canada Open Licence. Official GeoSuite CMA_CA tables have no representative-point latitude/longitude fields.",
}

# Checked U.S. Census 2025 Gazetteer place internal points (INTPTLAT, INTPTLONG).
US_COORDS = {
    "new-york": {"lat": 40.662712, "lon": -73.938677, "geoid": "3651000", "gazetteer_name": "New York city"},
    "los-angeles": {"lat": 34.019394, "lon": -118.410825, "geoid": "0644000", "gazetteer_name": "Los Angeles city"},
    "chicago": {"lat": 41.837045, "lon": -87.684939, "geoid": "1714000", "gazetteer_name": "Chicago city"},
    "houston": {"lat": 29.785743, "lon": -95.388806, "geoid": "4835000", "gazetteer_name": "Houston city"},
    "phoenix": {"lat": 33.572154, "lon": -112.090132, "geoid": "0455000", "gazetteer_name": "Phoenix city"},
    "philadelphia": {"lat": 40.009376, "lon": -75.133346, "geoid": "4260000", "gazetteer_name": "Philadelphia city"},
    "san-antonio": {"lat": 29.462809, "lon": -98.524635, "geoid": "4865000", "gazetteer_name": "San Antonio city"},
    "san-diego": {"lat": 32.830391, "lon": -117.120923, "geoid": "0666000", "gazetteer_name": "San Diego city"},
    "dallas": {"lat": 32.793333, "lon": -96.766513, "geoid": "4819000", "gazetteer_name": "Dallas city"},
    "jacksonville": {"lat": 30.336864, "lon": -81.661603, "geoid": "1235000", "gazetteer_name": "Jacksonville city"},
    "fort-worth": {"lat": 32.781954, "lon": -97.348573, "geoid": "4827000", "gazetteer_name": "Fort Worth city"},
    "austin": {"lat": 30.298622, "lon": -97.754134, "geoid": "4805000", "gazetteer_name": "Austin city"},
}
US_COORD_SOURCE = {
    "method": "U.S. Census Bureau 2025 Gazetteer of Places, INTPTLAT/INTPTLONG (internal point of the incorporated place).",
    "file": "2025_Gaz_place_national.txt",
    "url": "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2025_Gazetteer/2025_Gaz_place_national.zip",
}

NAMED_NOT_CALGARY = [
    "Centre for Israel and Jewish Affairs (CIJA)",
    "B'nai Brith Canada",
    "Friends of Simon Wiesenthal Center for Holocaust Studies (Simon Wiesenthal Centre Canada)",
    "National Council of Canadian Muslims (NCCM)",
]

ANTIRACISM_CATEGORY_META = [
    ("naming_antisemitism_or_anti-Semitism_exact_terms", "antisemitism", "Antisemitism", "#e01010"),
    ("naming_anti-Black_or_antiblack_exact_terms", "anti-black", "Anti-Black", "#f4b942"),
    ("naming_anti-white_or_anti-whitism_exact_terms", "antiwhite", "antiwhite", "#ffffff"),
    ("naming_Islamophobia", "islamophobia", "Islamophobia", "#e8963a"),
    ("naming_anti-Asian", "anti-asian", "Anti-Asian", "#4aa3df"),
    ("naming_anti-Indigenous", "anti-indigenous", "Anti-Indigenous", "#c4782a"),
    ("naming_homophobia_or_transphobia", "homophobia-transphobia", "Homophobia or transphobia", "#7b8cff"),
    ("naming_anti-South_Asian", "anti-south-asian", "Anti-South Asian", "#3cbf7a"),
]


def slugify(name: str) -> str:
    s = name.strip().lower()
    s = s.replace("—", " ").replace("–", " ")
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def cra_url(bn: str | None) -> str | None:
    if not bn:
        return None
    return (
        "https://apps.cra-arc.gc.ca/ebci/hacc/srch/pub/dsplyRprtngPrd"
        f"?selectedCharityBn={bn}&dsrdPg=1"
    )


def fiscal_year(fpe) -> str | None:
    if not fpe:
        return None
    s = str(fpe)
    if s.startswith("FPE "):
        return s
    return "FPE " + s


def us_tax_period(period) -> str | None:
    if not period:
        return None
    s = str(period)
    if s.startswith("TY ") or s.startswith("tax period"):
        return s
    return "Tax period " + s


def side_id_for(source_side: str) -> str:
    meta = SIDE_BY_SOURCE.get(source_side)
    if not meta:
        raise KeyError("Unknown side %r" % source_side)
    return meta[0]


def sides_list(source_side_names):
    out = []
    seen = set()
    # Keep canonical order, then any extras.
    wanted = list(source_side_names)
    for meta in SIDE_META:
        for name in wanted:
            if SIDE_BY_SOURCE.get(name) is meta and meta[0] not in seen:
                out.append({"id": meta[0], "label": meta[1], "color": meta[2], "source_side": name})
                seen.add(meta[0])
    for name in wanted:
        if name in SIDE_BY_SOURCE:
            continue
        sid = slugify(name)
        if sid not in seen:
            out.append({"id": sid, "label": name, "color": "#888888", "source_side": name})
            seen.add(sid)
    return out


def canada_classes(include_mixed_in_table=False):
    # Totals table uses heritage (incl. mixed), religious, advocacy.
    # Mixed orgs still appear in the org table with class "mixed".
    classes = [
        {
            "id": "heritage-cultural",
            "label": "Heritage / cultural",
            "source_class": "heritage",
            "includes_mixed": True,
            "description": "Heritage and cultural organizations; mixed (religious-term name, non-religious CRA category) is counted here as published in heritage_incl_mixed.",
        },
        {"id": "religious", "label": "Religious", "source_class": "religious"},
        {"id": "advocacy", "label": "Advocacy", "source_class": "advocacy"},
    ]
    if include_mixed_in_table:
        classes.insert(1, {"id": "mixed", "label": "Mixed", "source_class": "mixed"})
    return classes


def us_classes():
    return [
        {"id": "heritage-cultural", "label": "Heritage / cultural", "source_class": "heritage", "includes_mixed": False},
        {"id": "mixed", "label": "Mixed", "source_class": "mixed"},
        {"id": "religious", "label": "Religious", "source_class": "religious"},
        {"id": "advocacy", "label": "Advocacy", "source_class": "advocacy"},
    ]


def map_class(cls: str | None, country: str) -> str | None:
    if not cls:
        return None
    if cls in ("heritage", "heritage/cultural", "heritage-cultural", "heritage_cultural"):
        return "heritage-cultural"
    return cls


def denom_pair(denominators, source_side):
    raw = (denominators or {}).get(source_side)
    if raw is None:
        return None, None
    if isinstance(raw, (list, tuple)) and raw:
        count = raw[0]
        label = raw[1] if len(raw) > 1 else None
        return count, label
    if isinstance(raw, dict):
        return raw.get("count") or raw.get("denominator"), raw.get("label") or raw.get("denominator_label")
    return raw, None


def canada_org(o, dataset_url):
    cls = map_class(o.get("cls") or o.get("class"), "Canada")
    bn = o.get("bn")
    amount = o.get("revenue")
    if amount == "":
        amount = None
    return {
        "name": o.get("name"),
        "bn": bn,
        "ein": None,
        "side": side_id_for(o["side"]) if o.get("side") else None,
        "class": cls,
        "city": o.get("city"),
        "province": o.get("prov"),
        "amount": amount,
        "currency": "CAD",
        "fiscal_year": fiscal_year(o.get("fpe") or o.get("fiscal_year")),
        "source_url": o.get("source_url") or cra_url(bn),
        "dataset_url": o.get("dataset_url") or dataset_url,
        "measure": o.get("measure") or "T3010 line 4700 total revenue",
        "description": o.get("program") or o.get("description") or None,
        "source_side": o.get("side"),
        "source_class": o.get("cls") or o.get("class"),
        "school": o.get("school"),
        "national_scope_name": o.get("national_scope_name"),
        "subgroup": o.get("sub") or o.get("subgroup"),
        "flags": o.get("flags") or [],
        "account": o.get("account"),
        "category": o.get("cat"),
        "designation": o.get("designation"),
    }


def calgary_v2_org(o, dataset_url):
    amount = o.get("revenue_local")
    if amount == "":
        amount = None
    return {
        "name": o.get("name"),
        "bn": o.get("bn"),
        "ein": None,
        "side": side_id_for(o["side"]) if o.get("side") else None,
        "class": map_class(o.get("class"), "Canada"),
        "city": o.get("city"),
        "amount": amount,
        "currency": o.get("currency") or "CAD",
        "fiscal_year": o.get("fiscal_year"),
        "source_url": o.get("source_url"),
        "dataset_url": o.get("dataset_url") or dataset_url,
        "measure": o.get("measure") or "T3010 line 4700 total revenue",
        "description": o.get("description"),
        "source_side": o.get("side"),
        "source_class": o.get("class"),
        "source_classification": o.get("classification"),
        "source_group": o.get("group"),
        "footnote": o.get("footnote"),
        "subgroup": o.get("subgroup"),
    }


def us_org(o):
    amount = o.get("revenue")
    if amount == "":
        amount = None
    return {
        "name": o.get("name"),
        "bn": None,
        "ein": o.get("ein"),
        "side": side_id_for(o["side"]) if o.get("side") else None,
        "class": map_class(o.get("class"), "United States"),
        "city": o.get("mailing_city"),
        "zip": o.get("zip"),
        "amount": amount,
        "currency": "USD",
        "fiscal_year": us_tax_period(o.get("tax_period")),
        "source_url": o.get("source_url"),
        "source_label": "ProPublica",
        "ntee": o.get("ntee"),
        "subsection": o.get("subsection"),
        "geo_method": o.get("geo_method"),
        "federation_group": o.get("federation_group"),
        "measure": "IRS EO BMF REVENUE_AMT (Form 990/990-EZ/990-PF total revenue)",
        "source_side": o.get("side"),
        "source_class": o.get("class"),
        "community_served": o.get("community_served"),
    }


def build_calgary(v2, canada_city, antiracism):
    src_sides = list(v2["totals_by_side"].keys())
    sides = sides_list(src_sides)
    classes = [
        {
            "id": "heritage-cultural",
            "label": "Heritage / cultural",
            "source_class": "heritage/cultural",
            "includes_mixed": False,
            "description": v2.get("classes", {}).get("heritage/cultural") or v2.get("classes", {}).get("heritage"),
        },
        {"id": "religious", "label": "Religious", "source_class": "religious",
         "description": (v2.get("classes") or {}).get("religious")},
        {"id": "advocacy", "label": "Advocacy", "source_class": "advocacy",
         "description": (v2.get("classes") or {}).get("advocacy")},
    ]
    orgs = [calgary_v2_org(o, v2.get("dataset_url") or CRA_DATASET) for o in v2["organisations"]]
    by_side = {}
    by_side_class = {}
    populations = []
    cc_totals = (canada_city or {}).get("totals") or {}
    for source_side, src_tot in v2["totals_by_side"].items():
        sid = side_id_for(source_side)
        aligned = cc_totals.get(source_side) or {}
        tot = {
            "total": src_tot["total"],
            "org_count": src_tot["org_count"],
            "avg_per_org": src_tot.get("avg_per_org"),
            "total_excl_religious": src_tot.get("total_excl_religious"),
            "per_person": src_tot.get("per_person"),
            "per_person_excl_religious": src_tot.get("per_person_excl_religious"),
            "denominator": src_tot.get("denominator"),
            "denominator_label": src_tot.get("denominator_label"),
            "ratio_vs_european_per_person": src_tot.get("ratio_vs_european_per_person"),
            "ratio_vs_european_per_person_excl_religious": src_tot.get("ratio_vs_european_per_person_excl_religious"),
            "ratio_vs_european_per_person_heritage_cultural": src_tot.get("ratio_vs_european_per_person_heritage_cultural"),
            "ratio_vs_european_per_person_advocacy": src_tot.get("ratio_vs_european_per_person_advocacy"),
            "heritage_incl_mixed": aligned.get("heritage_incl_mixed", src_tot.get("heritage_cultural")),
            "schools_included": aligned.get("schools_included"),
            "per_person_excl_schools": aligned.get("per_person_excl_schools"),
            "national_scope_name_amount": aligned.get("national_scope_name_amount", 0),
        }
        if "african_only" in aligned:
            tot["african_only"] = aligned["african_only"]
            tot["caribbean_haitian_black"] = aligned.get("caribbean_haitian_black")
        if "federation_group" in aligned:
            tot["federation_group"] = aligned["federation_group"]
        if "total_less_pass_through_community_foundations" in aligned:
            tot["total_less_pass_through_community_foundations"] = aligned["total_less_pass_through_community_foundations"]
            tot["per_person_less_pass_through"] = aligned.get("per_person_less_pass_through")
        by_side[sid] = tot
        by_side_class[sid] = {
            "heritage-cultural": {
                "total": src_tot.get("heritage_cultural"),
                "org_count": src_tot.get("heritage_cultural_count"),
                "per_person": src_tot.get("per_person_heritage_cultural"),
            },
            "religious": {
                "total": src_tot.get("religious"),
                "org_count": src_tot.get("religious_count"),
                "per_person": None,
            },
            "advocacy": {
                "total": src_tot.get("advocacy"),
                "org_count": src_tot.get("advocacy_count"),
                "per_person": src_tot.get("per_person_advocacy"),
            },
        }
        populations.append({
            "id": sid + "-denominator",
            "side": sid,
            "count": src_tot.get("denominator"),
            "label": src_tot.get("denominator_label"),
            "geo": "Calgary CMA",
            "source": "Statistics Canada 2021 Census, private households, 25% sample",
            "urls": STATCAN_URLS,
            "source_note": (v2.get("denominator_sources") or {}).get("note") or "2021 Census, Calgary CMA, private households, 25% sample",
        })

    national_scope = sum((t.get("national_scope_name_amount") or 0) for t in by_side.values())
    notes = {
        "t3010": "Figures are total charity revenue (CRA T3010 line 4700), not lobbying spend.",
        "federation_advocacy": (
            "The Calgary Jewish Federation Community Relations Committee is not a separate entity; "
            "its advocacy spending sits inside the Calgary Jewish Federation total ($3,202,590) and cannot be separated."
        ),
        "method": v2.get("method"),
        "muslim_double_count": v2.get("muslim_double_count_note"),
        "ismaili": v2.get("ismaili_note"),
        "muslim_brotherhood_check": v2.get("muslim_brotherhood_check"),
        "hanuman": v2.get("hanuman_note"),
        "denominator_sources": v2.get("denominator_sources"),
        "federation_advocacy_amount": 3202590,
        "federation_advocacy_source_note": "Not a separate entity; revenue inside CJF ($3,202,590) in the footnote group",
    }
    city = {
        "id": "calgary",
        "label": "Calgary",
        "country": "Canada",
        "geography": v2.get("geography") or "Calgary CMA",
        "status": "provisional",
        "status_note": v2.get("status") or "PROVISIONAL",
        "generated": v2.get("generated"),
        "currency": v2.get("currency") or "CAD",
        "classification_method": "manual",
        "source_dataset": {
            "name": v2.get("source_dataset"),
            "url": v2.get("dataset_url") or CRA_DATASET,
        },
        "method": v2.get("method"),
        "supersedes": v2.get("supersedes"),
        "sides": sides,
        "classes": classes,
        "organizations": orgs,
        "totals": {"by_side": by_side, "by_side_class": by_side_class},
        "populations": populations,
        "jewish_alternates": v2.get("jewish_alternates"),
        "south_asian_breakdown": v2.get("south_asian_breakdown"),
        "advocacy_presences": v2.get("advocacy_presences"),
        "named_not_calgary_specific": NAMED_NOT_CALGARY,
        "separately_listed": v2.get("separately_listed") or [],
        "excluded": v2.get("excluded") or [],
        "no_public_financials": v2.get("no_public_financials"),
        "notes": notes,
        "national_scope_name_amount": national_scope,
        "added_for_completeness": False,
        "list_order": 5,
        "antiracism_census": build_antiracism(antiracism) if antiracism else None,
        "coord_source": {**CANADA_COORD_SOURCE, **CANADA_COORDS["calgary"]},
        "lat": CANADA_COORDS["calgary"]["lat"],
        "lon": CANADA_COORDS["calgary"]["lon"],
    }
    return city


def build_canada_city(name, raw, method, list_order):
    cid = slugify(name)
    sides = sides_list(list(raw["totals"].keys()))
    classes = canada_classes(include_mixed_in_table=False)
    orgs = [canada_org(o, method.get("dataset") or CRA_DATASET) for o in (raw.get("organisations_included") or [])]
    by_side = {}
    by_side_class = {}
    populations = []
    # class org counts from included orgs with a sourced amount (and all listed for org_count comparison)
    class_counts = defaultdict(Counter)
    class_sums = defaultdict(Counter)
    for o in orgs:
        sid, cls = o.get("side"), o.get("class")
        if not sid or not cls:
            continue
        bucket = "heritage-cultural" if cls in ("heritage-cultural", "mixed") else cls
        if o.get("amount") is not None:
            class_sums[sid][bucket] += o["amount"]
            class_counts[sid][bucket] += 1
            if cls == "mixed":
                class_counts[sid]["mixed"] += 1
                class_sums[sid]["mixed"] += o["amount"]

    dens = raw.get("denominators") or {}
    for source_side, src_tot in raw["totals"].items():
        sid = side_id_for(source_side)
        denom, denom_label = denom_pair(dens, source_side)
        if src_tot.get("denominator") is not None:
            denom = src_tot["denominator"]
        if src_tot.get("denominator_label"):
            denom_label = src_tot["denominator_label"]
        tot = {
            "total": src_tot.get("total"),
            "org_count": src_tot.get("org_count"),
            "avg_per_org": src_tot.get("avg_per_org"),
            "total_excl_religious": src_tot.get("total_excl_religious"),
            "per_person": src_tot.get("per_person"),
            "per_person_excl_religious": src_tot.get("per_person_excl_religious"),
            "denominator": denom,
            "denominator_label": denom_label,
            "ratio_vs_european_per_person": src_tot.get("ratio_vs_european"),
            "ratio_vs_european_per_person_excl_religious": src_tot.get("ratio_vs_european_excl_religious"),
            "heritage_incl_mixed": src_tot.get("heritage_incl_mixed"),
            "schools_included": src_tot.get("schools_included"),
            "per_person_excl_schools": src_tot.get("per_person_excl_schools"),
            "national_scope_name_amount": src_tot.get("national_scope_name_amount"),
        }
        for extra in (
            "african_only", "caribbean_haitian_black", "federation_group",
            "total_less_pass_through_community_foundations", "per_person_less_pass_through",
            "by_community_served",
        ):
            if extra in src_tot:
                tot[extra] = src_tot[extra]
        by_side[sid] = tot
        by_side_class[sid] = {
            "heritage-cultural": {
                "total": src_tot.get("heritage_incl_mixed"),
                "org_count": class_counts[sid].get("heritage-cultural", 0),
                "per_person": None,
            },
            "religious": {
                "total": src_tot.get("religious"),
                "org_count": class_counts[sid].get("religious", 0) or src_tot.get("religious") and None,
                "per_person": None,
            },
            "advocacy": {
                "total": src_tot.get("advocacy"),
                "org_count": class_counts[sid].get("advocacy", 0),
                "per_person": None,
            },
        }
        # Prefer computed counts; if advocacy total is 0 and count is 0, empty state works.
        if src_tot.get("religious") and by_side_class[sid]["religious"]["org_count"] == 0:
            # still keep amount from file; org_count 0 would mark empty incorrectly if orgs lacked cls
            pass
        populations.append({
            "id": sid + "-denominator",
            "side": sid,
            "count": denom,
            "label": denom_label,
            "geo": name + " CMA",
            "source": "Statistics Canada 2021 Census, private households, 25% sample",
            "urls": STATCAN_URLS,
            "source_note": method.get("denominators"),
        })

    listed = []
    for o in raw.get("listed_not_totalled") or []:
        listed.append({
            "name": o.get("name"),
            "bn": o.get("bn"),
            "side": o.get("side"),
            "class": o.get("cls"),
            "revenue": o.get("revenue"),
            "reason": ", ".join(o.get("flags") or []) or None,
            "flags": o.get("flags") or [],
            "city": o.get("city"),
            "fiscal_year": fiscal_year(o.get("fpe")),
            "source_url": cra_url(o.get("bn")),
            "national_scope_name": o.get("national_scope_name"),
        })
    no_rev = []
    for o in raw.get("no_revenue_reported") or []:
        no_rev.append({
            "name": o.get("name"),
            "bn": o.get("bn"),
            "side": o.get("side"),
            "class": o.get("cls"),
            "city": o.get("city"),
            "fiscal_year": fiscal_year(o.get("fpe")),
            "source_url": cra_url(o.get("bn")),
        })

    national_scope = sum((t.get("national_scope_name_amount") or 0) for t in by_side.values())
    geo_label = {
        "Toronto": "Toronto CMA",
        "Montreal": "Montréal CMA",
        "Vancouver": "Vancouver CMA",
        "Edmonton": "Edmonton CMA",
        "Ottawa-Gatineau": "Ottawa-Gatineau CMA",
    }.get(name, name + " CMA")
    note = raw.get("note")
    city = {
        "id": cid,
        "label": name,
        "country": "Canada",
        "geography": geo_label,
        "status": "provisional",
        "status_note": "PROVISIONAL",
        "currency": "CAD",
        "classification_method": "name-matching",
        "source_dataset": {
            "name": method.get("source"),
            "url": method.get("dataset") or CRA_DATASET,
        },
        "method": method.get("side_matching"),
        "sides": sides,
        "classes": classes,
        "organizations": orgs,
        "listed_not_totalled": listed,
        "no_revenue_reported": no_rev,
        "totals": {"by_side": by_side, "by_side_class": by_side_class},
        "populations": populations,
        "notes": {
            "t3010": "Figures are total charity revenue (CRA T3010 line 4700), not lobbying spend.",
        },
        "national_scope_name_amount": national_scope,
        "added_for_completeness": bool(raw.get("added_for_completeness")),
        "added_for_completeness_note": note if raw.get("added_for_completeness") else None,
        "list_order": list_order,
        "coord_source": {**CANADA_COORD_SOURCE, **CANADA_COORDS[cid]},
        "lat": CANADA_COORDS[cid]["lat"],
        "lon": CANADA_COORDS[cid]["lon"],
    }
    return city


def build_us_city(name, raw, method, list_order):
    cid = slugify(name)
    sides = sides_list(list(raw["sides"].keys()))
    classes = us_classes()
    orgs = [us_org(o) for o in raw.get("organisations") or []]
    by_side = {}
    by_side_class = {}
    populations = []
    for source_side, src_tot in raw["sides"].items():
        sid = side_id_for(source_side)
        pp = src_tot.get("per_person")
        ppx = src_tot.get("per_person_excl_religious")
        denom = src_tot.get("denominator")
        denom_label = src_tot.get("denominator_label")
        context_only = False
        if pp is None and denom_label and ("context only" in denom_label.lower() or "No credible city-level" in denom_label):
            context_only = True
        tot = {
            "total": src_tot.get("total"),
            "org_count": src_tot.get("org_count"),
            "avg_per_org": src_tot.get("avg_per_org"),
            "total_excl_religious": src_tot.get("total_excl_religious"),
            "per_person": pp,  # may be None — view must not invent a figure
            "per_person_excl_religious": ppx,
            "denominator": denom,
            "denominator_label": denom_label,
            "denominator_context_only": context_only,
            "ratio_vs_european_per_person": src_tot.get("ratio_vs_european_per_person"),
            "ratio_vs_european_per_person_excl_religious": src_tot.get("ratio_vs_european_per_person_excl_religious"),
        }
        for extra in (
            "federation_group", "pass_through_foundations_not_totalled",
            "breakdown", "by_community_served", "community_denominators_ACS",
        ):
            if extra in src_tot:
                tot[extra] = src_tot[extra]
        by_side[sid] = tot
        by_side_class[sid] = {
            "heritage-cultural": {
                "total": src_tot.get("heritage"),
                "org_count": src_tot.get("heritage_count"),
                "per_person": None,
            },
            "mixed": {
                "total": src_tot.get("mixed"),
                "org_count": src_tot.get("mixed_count"),
                "per_person": None,
            },
            "religious": {
                "total": src_tot.get("religious"),
                "org_count": src_tot.get("religious_count"),
                "per_person": None,
            },
            "advocacy": {
                "total": src_tot.get("advocacy"),
                "org_count": src_tot.get("advocacy_count"),
                "per_person": None,
            },
        }
        populations.append({
            "id": sid + "-denominator",
            "side": sid,
            "count": denom,
            "label": denom_label,
            "geo": name + " city limits",
            "context_only": context_only,
            "source": "ACS 2020-2024 5-year" if denom is not None and not context_only else (denom_label or None),
        })

    listed = []
    national_hqs = []
    reasons = Counter()
    for o in raw.get("listed_not_totalled") or []:
        rec = {
            "name": o.get("name"),
            "ein": o.get("ein"),
            "side": o.get("side"),
            "class": o.get("class"),
            "revenue": o.get("revenue"),
            "reason": o.get("reason"),
            "fiscal_year": us_tax_period(o.get("tax_period")),
            "source_url": o.get("source_url"),
            "source_label": "ProPublica",
            "mailing_city": o.get("mailing_city"),
            "zip": o.get("zip"),
            "ntee": o.get("ntee"),
            "community_served": o.get("community_served"),
        }
        listed.append(rec)
        if o.get("reason"):
            reasons[o["reason"]] += 1
        if o.get("reason") == "national/international HQ body, not city-specific":
            national_hqs.append(rec)

    exclusion_categories = [
        {"reason": reason, "org_count": count}
        for reason, count in reasons.most_common()
    ]

    city = {
        "id": cid,
        "label": name,
        "country": "United States",
        "geography": f"{name} city limits (Census 2020 place)",
        "status": "provisional",
        "status_note": "PROVISIONAL",
        "currency": "USD",
        "classification_method": "name-matching",
        "source_dataset": {
            "name": method.get("revenue"),
            "url": None,
        },
        "method": method.get("selection"),
        "sides": sides,
        "classes": classes,
        "organizations": orgs,
        "listed_not_totalled": listed,
        "excluded_national_hqs": national_hqs,
        "exclusion_categories": exclusion_categories,
        "nonfiler_counts": raw.get("nonfiler_counts"),
        "totals": {"by_side": by_side, "by_side_class": by_side_class},
        "populations": populations,
        "notes": {
            "form_990": "Figures are IRS Form 990/990-EZ/990-PF total revenue (EO BMF REVENUE_AMT), not lobbying spend and not a program-level amount.",
            "european_denominator": "The European denominator is ACS 2020-2024 5-year table B03002 non-Hispanic White alone, which includes most Jewish and MENA-origin residents.",
            "cross_country": "Exclusion rules differ from the Canadian cities, so figures cannot be compared directly across the two countries.",
            "differences_from_calgary": method.get("differences_from_calgary"),
            "known_gaps": method.get("known_gaps"),
        },
        "population_v2025": raw.get("population_v2025"),
        "population_acs_2020_2024": raw.get("population_acs_2020_2024"),
        "list_order": list_order,
        "coord_source": {**US_COORD_SOURCE, **US_COORDS[cid]},
        "lat": US_COORDS[cid]["lat"],
        "lon": US_COORDS[cid]["lon"],
    }
    return city


def org_display_name(o):
    return o.get("legal_name") or o.get("name")


def simplify_term_map(m):
    if not isinstance(m, dict):
        return m
    out = {}
    for k, v in m.items():
        if isinstance(v, dict):
            out[k] = {
                "count": v.get("count"),
                "status": v.get("status"),
                "example_url": v.get("example_url"),
                "example_snippet": v.get("example_snippet"),
            }
        else:
            out[k] = v
    return out


def build_antiracism(src):
    if not src:
        return None
    categories = []
    sums = src.get("category_sums_cad") or {}
    for src_key, cid, label, color in ANTIRACISM_CATEGORY_META:
        block = sums.get(src_key)
        if not block:
            continue
        categories.append({
            "id": cid,
            "label": label,
            "source_key": src_key,
            "color": color,
            "org_count": block.get("org_count"),
            "orgs_with_public_financials": block.get("orgs_with_public_financials"),
            "orgs_without_public_financials": block.get("orgs_without_public_financials") or [],
            "sum_revenue": block.get("sum_revenue_cad_overlapping"),
            "org_names": block.get("org_names") or [],
            "revenues_included": block.get("revenues_included") or {},
        })
    totals_all = sums.get("all_census_orgs_with_public_financials") or {}
    totals_excl = sums.get("census_orgs_with_public_financials_excluding_settlement_agencies") or {}
    totals_tight = sums.get("tighter_set_excluding_settlement_federation_bcwia_and_interfaith") or {}
    orgs = []
    for o in src.get("organisations") or []:
        orgs.append({
            "name": org_display_name(o),
            "legal_name": o.get("legal_name"),
            "bn": o.get("bn"),
            "city": o.get("city"),
            "website": o.get("website"),
            "amount": o.get("revenue_local") if o.get("revenue_local") != "" else None,
            "currency": o.get("currency") or "CAD",
            "fiscal_year": o.get("fiscal_year"),
            "public_financials": o.get("public_financials"),
            "source_url": o.get("source_url") or cra_url(o.get("bn")),
            "dataset_url": o.get("dataset_url"),
            "measure": o.get("measure"),
            "classification": o.get("classification"),
            "borderline": o.get("borderline"),
            "purpose": o.get("purpose"),
            "revenue_note": o.get("revenue_note"),
            "financials_note": o.get("financials_note"),
            "required_terms": simplify_term_map(o.get("required_terms") or {}),
            "other_groups_named": o.get("other_groups_named") or [],
            "pages_fetched": o.get("pages_fetched"),
            "alberta_status": o.get("alberta_status"),
        })
    arac = None
    not_np = src.get("not_a_nonprofit") or []
    if not_np:
        # Keep the municipal committee out of sums; list it separately.
        arac = not_np[0]
    aw = src.get("antiwhite_mentions") or {}
    related = aw.get("related_discussion_not_an_exact_term_hit") or {}
    return {
        "generated": src.get("generated"),
        "status": src.get("status"),
        "title": src.get("title"),
        "currency": src.get("currency") or "CAD",
        "sources": src.get("sources"),
        "method": src.get("method"),
        "upshot": src.get("upshot"),
        "category_sums_note": sums.get("note"),
        "categories": categories,
        "totals": {
            "all": {
                "org_count": totals_all.get("org_count"),
                "sum_revenue": totals_all.get("sum_revenue_cad"),
                "note": totals_all.get("note"),
            },
            "excluding_settlement": {
                "org_count": totals_excl.get("org_count"),
                "sum_revenue": totals_excl.get("sum_revenue_cad"),
                "excluded": totals_excl.get("excluded"),
            },
            "tighter_set": {
                "org_count": totals_tight.get("org_count"),
                "sum_revenue": totals_tight.get("sum_revenue_cad"),
                "note": totals_tight.get("note"),
                "revenues": totals_tight.get("revenues"),
            },
        },
        "antiwhite_mentions": {
            "orgs_using_exact_terms": aw.get("orgs_using_exact_terms_anti-white_or_anti-whitism_on_fetched_pages_or_searched_pdfs"),
            "orgs_searched_no_exact_term": aw.get("orgs_in_census_with_a_website_searched_and_no_exact_term"),
            "orgs_with_no_website": aw.get("orgs_with_no_website_so_not_searched"),
            "related_discussion": related,
        },
        "organizations": orgs,
        "city_committee": arac,
        "out_of_scope_or_excluded": src.get("out_of_scope_or_excluded") or [],
        "method_limits": (src.get("method") or {}).get("limits") or [],
    }


def main():
    canada = json.loads((SRC / "canada_cities.json").read_text())
    v2 = json.loads((SRC / "calgary_v2.json").read_text())
    antiracism = json.loads((SRC / "calgary_antiracism_census.json").read_text())
    us = json.loads((SRC / "us_cities.json").read_text())

    canada_order = {
        "Toronto": 1,
        "Montreal": 2,
        "Vancouver": 3,
        "Ottawa-Gatineau": 4,
        "Calgary": 5,
        "Edmonton": 6,
    }
    cities = []
    # Canada in CMA-size order (2021 GeoSuite CMAPOP2021), Calgary from v2 + antiracism.
    canada_built = []
    for name, raw in canada["cities"].items():
        if name == "Calgary":
            canada_built.append(build_calgary(v2, raw, antiracism))
        else:
            canada_built.append(build_canada_city(name, raw, canada.get("method") or {}, canada_order[name]))
    canada_built.sort(key=lambda c: c.get("list_order") or 99)
    cities.extend(canada_built)

    us_pops = [(name, (raw.get("population_v2025") or 0), raw) for name, raw in us["cities"].items()]
    us_pops.sort(key=lambda x: -x[1])
    for i, (name, pop, raw) in enumerate(us_pops, start=1):
        cities.append(build_us_city(name, raw, us.get("method") or {}, i))

    data = {
        "version": "0.1.0-draft",
        "draft": True,
        "source_files": [
            "canada_cities.json",
            "calgary_v2.json",
            "calgary_antiracism_census.json",
            "us_cities.json",
        ],
        "source_file": "canada_cities.json",
        "default_city": "calgary",
        "generated_from": {
            "canada_cities": canada.get("generated"),
            "calgary_v2": v2.get("generated"),
            "calgary_antiracism_census": antiracism.get("generated"),
            "us_cities": us.get("generated"),
        },
        "coordinate_sources": {
            "Canada": CANADA_COORD_SOURCE,
            "United States": US_COORD_SOURCE,
        },
        "canada_method": canada.get("method"),
        "us_method": us.get("method"),
        "cities": cities,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    print("Wrote", OUT, "bytes", OUT.stat().st_size, "cities", len(cities))
    for c in cities:
        print(f"  {c['country']:15} {c['id']:20} {c['label']:20} ({c['lat']}, {c['lon']}) orgs={len(c.get('organizations') or [])} {c['currency']}")
    # Append UK and Australian municipal cities from europe_v2 / australia_v2.
    import subprocess, sys
    subprocess.check_call([sys.executable, str(Path(__file__).resolve().parent / "extend_municipal_uk_au.py")])


if __name__ == "__main__":
    main()
