#!/usr/bin/env python3
"""Append UK and Australian municipal cities from europe_v2.json and australia_v2.json."""
from __future__ import annotations

import json
import math
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "municipal_finances.json"
SRC = Path("/home/box/shared/stopbias-team/finance-data")

SIDE_META = {
    "European": ("european", "Ethnic European", "#ffffff"),
    "Jewish": ("jewish", "Ethnic Jewish", "#e01010"),
    "African": ("african", "African/Black", "#f4b942"),
    "Chinese": ("chinese", "Chinese", "#4aa3df"),
    "Japanese": ("japanese", "Japanese", "#d17ad4"),
    "South Asian (Hindu/Sikh)": ("south-asian-hindu-sikh", "South Asian / Hindu / Sikh", "#3cbf7a"),
    "South Asian/Hindu/Sikh": ("south-asian-hindu-sikh", "South Asian / Hindu / Sikh", "#3cbf7a"),
    "Muslim": ("muslim", "Muslim", "#e8963a"),
}

# OSM administrative-boundary centroids, checked via Nominatim 2026-12-01.
UK_COORDS = {
    "london": {
        "lat": 51.5074456, "lon": -0.1277653,
        "osm": "relation 175342", "query": "Greater London, United Kingdom",
        "feature": "boundary administrative Greater London",
    },
    "greater-manchester": {
        "lat": 53.5065249, "lon": -2.3374401,
        "osm": "relation 88084", "query": "Greater Manchester, United Kingdom",
        "feature": "boundary administrative Greater Manchester",
    },
    "leeds": {
        "lat": 53.8223975, "lon": -1.5073630,
        "osm": "relation 118362", "query": "Leeds, United Kingdom",
        "feature": "boundary administrative Leeds (local authority district)",
    },
    "birmingham": {
        "lat": 52.4948994, "lon": -1.8518439,
        "osm": "relation 162378", "query": "Birmingham, United Kingdom",
        "feature": "boundary administrative Birmingham (local authority district)",
    },
    "glasgow": {
        "lat": 55.8555116, "lon": -4.2262307,
        "osm": "relation 1906767", "query": "Glasgow City, Scotland, United Kingdom",
        "feature": "boundary administrative Glasgow City council area",
    },
}
UK_COORD_SOURCE = {
    "method": "OpenStreetMap administrative-boundary centroid returned by Nominatim, checked 2026-12-01.",
    "attribution": "© OpenStreetMap contributors, ODbL.",
}

# Principal-city OSM place centroids of each ABS GCCSA. Nominatim did not resolve
# "Greater Sydney" / "Greater Perth" / "Greater Adelaide" to GCCSA polygons.
AU_COORDS = {
    "sydney": {
        "lat": -33.8698439, "lon": 151.2082848,
        "osm": "relation 5750005", "query": "Sydney, New South Wales, Australia",
        "feature": "place city Sydney",
    },
    "melbourne": {
        "lat": -37.8142454, "lon": 144.9631732,
        "osm": "relation 4246124", "query": "Melbourne, Victoria, Australia",
        "feature": "place city Melbourne",
    },
    "brisbane": {
        "lat": -27.4689623, "lon": 153.0235009,
        "osm": "relation 14027280", "query": "Brisbane, Queensland, Australia",
        "feature": "place city Brisbane",
    },
    "perth": {
        "lat": -31.9558967, "lon": 115.8605784,
        "osm": "node 29277817", "query": "Perth, Western Australia, Australia",
        "feature": "place city Perth",
    },
    "adelaide": {
        "lat": -34.9281805, "lon": 138.5999312,
        "osm": "relation 11381689", "query": "Adelaide, South Australia, Australia",
        "feature": "place city Adelaide",
    },
}
AU_COORD_SOURCE = {
    "method": "OpenStreetMap place=city centroid of the principal city of each ABS Greater Capital City Statistical Area, returned by Nominatim and checked 2026-12-01. GCCSA polygon names did not resolve to statistical-area boundaries in Nominatim, so these are principal-city centres, not official ABS GCCSA centroids.",
    "attribution": "© OpenStreetMap contributors, ODbL.",
}

UK_CITY_MAP = {
    "London (Greater London)": ("london", "London", 1, "United Kingdom"),
    "Greater Manchester": ("greater-manchester", "Greater Manchester", 2, "United Kingdom"),
    "Birmingham": ("birmingham", "Birmingham", 3, "United Kingdom"),
    "Leeds": ("leeds", "Leeds", 4, "United Kingdom"),
    "Glasgow City": ("glasgow", "Glasgow", 5, "United Kingdom"),
}
AU_CITY_MAP = {
    "Greater Sydney": ("sydney", "Sydney", 1),
    "Greater Melbourne": ("melbourne", "Melbourne", 2),
    "Greater Brisbane": ("brisbane", "Brisbane", 3),
    "Greater Perth": ("perth", "Perth", 4),
    "Greater Adelaide": ("adelaide", "Adelaide", 5),
}


def clean(v):
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    return v


def sides_list(names):
    out, seen = [], set()
    order = ["European", "Jewish", "African", "Chinese", "Japanese", "South Asian (Hindu/Sikh)", "South Asian/Hindu/Sikh", "Muslim"]
    for name in order:
        if name in names and SIDE_META[name][0] not in seen:
            sid, label, color = SIDE_META[name]
            out.append({"id": sid, "label": label, "color": color, "source_side": name})
            seen.add(sid)
    for name in names:
        if name in SIDE_META and SIDE_META[name][0] not in seen:
            sid, label, color = SIDE_META[name]
            out.append({"id": sid, "label": label, "color": color, "source_side": name})
            seen.add(sid)
    return out


def map_class(cls):
    if not cls:
        return None
    if cls in ("heritage/cultural", "heritage", "heritage-cultural", "heritage_cultural"):
        return "heritage-cultural"
    return cls


def classes_v2():
    return [
        {"id": "heritage-cultural", "label": "Heritage / cultural", "source_class": "heritage/cultural", "includes_mixed": True,
         "description": "Heritage and cultural organizations; mixed is counted here as published in heritage_cultural."},
        {"id": "religious", "label": "Religious", "source_class": "religious"},
        {"id": "advocacy", "label": "Advocacy", "source_class": "advocacy"},
    ]


def side_id(name):
    return SIDE_META[name][0]


def totals_from_side(src):
    tot = {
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
        "heritage_incl_mixed": clean(src.get("heritage_cultural") if src.get("heritage_cultural") is not None else src.get("heritage_incl_mixed")),
        "of_which_mixed": clean(src.get("of_which_mixed")),
        "of_which_mixed_count": clean(src.get("of_which_mixed_count")),
    }
    return tot


def class_block(src):
    return {
        "heritage-cultural": {
            "total": clean(src.get("heritage_cultural") if src.get("heritage_cultural") is not None else src.get("heritage_incl_mixed")),
            "org_count": clean(src.get("heritage_cultural_count")),
            "per_person": clean(src.get("per_person_heritage_cultural")),
        },
        "religious": {
            "total": clean(src.get("religious")),
            "org_count": clean(src.get("religious_count")),
            "per_person": None,
        },
        "advocacy": {
            "total": clean(src.get("advocacy")),
            "org_count": clean(src.get("advocacy_count")),
            "per_person": clean(src.get("per_person_advocacy")),
        },
    }


def uk_org(o):
    amount = clean(o.get("revenue_gbp"))
    return {
        "name": o.get("name"),
        "charity_number": o.get("charity_number"),
        "register": o.get("register"),
        "side": side_id(o["side"]) if o.get("side") in SIDE_META else None,
        "class": map_class(o.get("class")),
        "amount": amount,
        "currency": "GBP",
        "fiscal_year": o.get("fy_end"),
        "source_url": o.get("source_url"),
        "postcode": o.get("postcode"),
        "local_authority": None if clean(o.get("local_authority")) is None and not o.get("local_authority") else clean(o.get("local_authority")) if not isinstance(o.get("local_authority"), float) else None,
        "region": None if isinstance(o.get("region"), float) else o.get("region"),
        "source_city": None if isinstance(o.get("city"), float) else o.get("city"),
        "community_served": o.get("community_served"),
        "subgroup": o.get("subgroup"),
        "grantmaker": o.get("grantmaker"),
        "note": o.get("note"),
        "source_side": o.get("side"),
        "source_class": o.get("class"),
        "measure": "Latest filed total income (CCEW latest_income / OSCR most recent year income)",
    }


def au_org(o):
    return {
        "name": o.get("name"),
        "abn": o.get("abn"),
        "side": side_id(o["side"]) if o.get("side") in SIDE_META else None,
        "class": map_class(o.get("class")),
        "amount": clean(o.get("revenue_aud")),
        "revenue_from_government": clean(o.get("revenue_from_government_aud")),
        "currency": "AUD",
        "fiscal_year": o.get("fy_end"),
        "source_url": o.get("source_url"),
        "dataset_url": o.get("dataset_url"),
        "gccsa": None if isinstance(o.get("gccsa"), float) else o.get("gccsa"),
        "postcode": o.get("postcode"),
        "geo_method": o.get("geo_method"),
        "community_served": o.get("community_served"),
        "subgroup": o.get("subgroup"),
        "grantmaker": o.get("grantmaker"),
        "curated": o.get("curated"),
        "note": o.get("note"),
        "source_side": o.get("side"),
        "source_class": o.get("class"),
        "measure": "ACNC 2024 Annual Information Statement total revenue",
    }


def build_city(cid, label, country, geography, currency, source_dataset, method, raw_totals, denominators, orgs, list_order, coord, coord_source, extra_notes, unmatched, caveats_kind, denom_geo=None, muslim=None, continental=None):
    sides = sides_list(list(raw_totals.keys()))
    by_side, by_side_class, populations = {}, {}, []
    for source_side, src in raw_totals.items():
        sid = side_id(source_side)
        tot = totals_from_side(src)
        # city-level denominator label may live on denominators dict
        if tot["denominator"] is None and isinstance(denominators, dict):
            d = denominators.get(source_side) or denominators.get(sid)
            if isinstance(d, (list, tuple)) and d:
                tot["denominator"] = clean(d[0])
                if len(d) > 1:
                    tot["denominator_label"] = tot["denominator_label"] or d[1]
            elif isinstance(d, dict):
                tot["denominator"] = clean(d.get("count") or d.get("denominator"))
                tot["denominator_label"] = tot["denominator_label"] or d.get("label") or d.get("denominator_label")
            elif d is not None and not isinstance(d, (dict, list)):
                tot["denominator"] = clean(d)
        by_side[sid] = tot
        if muslim and source_side == "Muslim":
            tot["by_community_served"] = muslim
        if continental and source_side:
            # attach city-level continental ratios if present
            pass
        by_side_class[sid] = class_block(src)
        populations.append({
            "id": sid + "-denominator",
            "side": sid,
            "count": tot["denominator"],
            "label": tot["denominator_label"],
            "geo": denom_geo or geography,
        })
    if continental:
        for sid_key, block in (continental if isinstance(continental, dict) else {}).items():
            pass
    city = {
        "id": cid,
        "label": label,
        "country": country,
        "geography": geography,
        "status": "provisional",
        "status_note": "PROVISIONAL",
        "currency": currency,
        "classification_method": "name-matching",
        "source_dataset": source_dataset,
        "method": method,
        "sides": sides,
        "classes": classes_v2(),
        "organizations": orgs,
        "totals": {"by_side": by_side, "by_side_class": by_side_class},
        "populations": populations,
        "notes": extra_notes or {},
        "unmatched_national_only": unmatched,
        "list_order": list_order,
        "coord_source": {**coord_source, **coord},
        "lat": coord["lat"],
        "lon": coord["lon"],
        "caveats_kind": caveats_kind,
    }
    if continental is not None:
        city["ratios_vs_continental_European"] = continental
    if muslim is not None:
        city["muslim_by_community_served"] = muslim
    return city


def main():
    data = json.loads(OUT.read_text())
    eu = json.loads((SRC / "europe_v2.json").read_text())
    au = json.loads((SRC / "australia_v2.json").read_text())

    # Drop previously appended UK/AU cities if re-run
    data["cities"] = [c for c in data["cities"] if c.get("country") not in ("United Kingdom", "Australia")]

    uk_orgs = eu["uk"]["organisations"]
    orgs_by_city = defaultdict(list)
    unmatched_uk = []
    for o in uk_orgs:
        city = o.get("city")
        if isinstance(city, float) or city in (None, "", "NaN"):
            unmatched_uk.append(o)
        else:
            orgs_by_city[city].append(o)

    uk_method = eu["municipal"].get("method")
    uk_source = {
        "name": "Charity Commission for England and Wales (latest filed income) and OSCR (most recent year income)",
        "url": None,
        "registers": eu["uk"].get("source_dataset"),
    }
    uk_notes = {
        "income": "Figures are latest filed total income, not lobbying spend and not a program-level amount.",
        "registered_address": "A charity's registered address is not where it spends; national bodies headquartered in London inflate London.",
        "unmatched": (
            f"Organizations with no municipal assignment are counted only in the national United Kingdom totals. "
            f"Unresolved postcodes: {eu['uk']['geocoding']['unresolved_postcode_count']} organizations, "
            f"GBP {eu['uk']['geocoding']['unresolved_revenue_gbp']}."
        ),
        "method_diff": "Unlike the Canadian and US municipal files, care operators and religious schools are included here and flagged.",
        "european_base": "The European base is all White residents (including White British), so per-person ratios versus ethnic European are upper bounds.",
        "name_matching": "Name matching undercounts every side.",
    }
    uk_unmatched_meta = {
        "unresolved_postcode_count": eu["uk"]["geocoding"]["unresolved_postcode_count"],
        "unresolved_revenue": eu["uk"]["geocoding"]["unresolved_revenue_gbp"],
        "currency": "GBP",
        "note": uk_notes["unmatched"],
    }

    for src_name, (cid, label, order, country) in UK_CITY_MAP.items():
        raw = eu["municipal"]["cities"][src_name]
        orgs = [uk_org(o) for o in orgs_by_city.get(src_name, [])]
        city = build_city(
            cid, label, "United Kingdom",
            raw.get("denominator_geography") or src_name,
            "GBP", uk_source, uk_method,
            raw["totals_by_side"], raw.get("denominators"),
            orgs, order, UK_COORDS[cid], UK_COORD_SOURCE,
            uk_notes, uk_unmatched_meta, "uk",
            denom_geo=raw.get("denominator_geography"),
            muslim=raw.get("muslim_by_community_served"),
        )
        data["cities"].append(city)

    au_orgs = au["organisations"]
    au_by = defaultdict(list)
    for o in au_orgs:
        g = o.get("gccsa")
        if isinstance(g, float) or g in (None, "", "NaN"):
            continue
        au_by[g].append(o)
    geo = au.get("geocoding") or {}
    au_source = {
        "name": au.get("source_dataset"),
        "url": "https://data.gov.au/data/dataset/acnc-2024-annual-information-statement-ais-data",
    }
    au_notes = {
        "income": "Figures are ACNC 2024 Annual Information Statement total revenue, not lobbying spend and not a program-level amount.",
        "registered_address": "A registered address is not where the money is spent.",
        "unmatched": (
            f"Organizations with no GCCSA assignment are counted only in the national Australia totals. "
            f"{geo.get('no_gccsa_count')} organizations, AUD {geo.get('no_gccsa_revenue_aud')}."
        ),
        "method_diff": "Unlike the Canadian and US municipal files, care operators and religious schools are included here and flagged.",
        "european_base": "The European base is summed European ancestry responses (multi-response), so European per-person is a lower bound and ratios versus ethnic European are upper bounds.",
        "name_matching": "Name matching undercounts every side.",
    }
    au_unmatched_meta = {
        "no_gccsa_count": geo.get("no_gccsa_count"),
        "no_gccsa_revenue": geo.get("no_gccsa_revenue_aud"),
        "no_gccsa_orgs": geo.get("no_gccsa_orgs"),
        "currency": "AUD",
        "note": au_notes["unmatched"],
    }
    au_method = au["municipal"].get("method")
    for src_name, (cid, label, order) in AU_CITY_MAP.items():
        raw = au["municipal"]["cities"][src_name]
        orgs = [au_org(o) for o in au_by.get(src_name, [])]
        city = build_city(
            cid, label, "Australia",
            raw.get("denominator_geography") or src_name,
            "AUD", au_source, au_method,
            raw["totals_by_side"], raw.get("denominators"),
            orgs, order, AU_COORDS[cid], AU_COORD_SOURCE,
            au_notes, au_unmatched_meta, "australia",
            denom_geo=raw.get("denominator_geography"),
            muslim=raw.get("muslim_by_community_served"),
            continental=raw.get("ratios_vs_continental_European"),
        )
        data["cities"].append(city)

    files = list(data.get("source_files") or [])
    for f in ("europe_v2.json", "australia_v2.json"):
        if f not in files:
            files.append(f)
    data["source_files"] = files
    gf = data.get("generated_from") or {}
    gf["europe_v2"] = eu.get("generated")
    gf["australia_v2"] = au.get("generated")
    data["generated_from"] = gf
    cs = data.get("coordinate_sources") or {}
    cs["United Kingdom"] = UK_COORD_SOURCE
    cs["Australia"] = AU_COORD_SOURCE
    data["coordinate_sources"] = cs

    # Don't emit NaN
    def sanitize(obj):
        if isinstance(obj, float) and (math.isnan(obj) or math.isinf(obj)):
            return None
        if isinstance(obj, dict):
            return {k: sanitize(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [sanitize(v) for v in obj]
        return obj

    data = sanitize(data)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    uk_au = [c for c in data["cities"] if c["country"] in ("United Kingdom", "Australia")]
    print("Wrote", OUT, "bytes", OUT.stat().st_size, "cities", len(data["cities"]))
    for c in uk_au:
        print(f"  {c['country']:16} {c['id']:22} {c['label']:22} ({c['lat']}, {c['lon']}) orgs={len(c['organizations'])} {c['currency']}")


if __name__ == "__main__":
    main()
