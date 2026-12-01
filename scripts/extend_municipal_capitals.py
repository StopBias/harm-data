#!/usr/bin/env python3
"""Append provisional capital cities from Oracle's read-only capitals.json.

Sources (do not edit):
  /home/box/shared/stopbias-team/finance-data/capitals.json
  NOTES.md section "capitals.json (added 2026-12-01, PROVISIONAL)"

Only cities with register-based or partial (sourced-amounts) coverage are
added. Cities marked NOT COVERED this run are omitted. Figures are copied
from the file; this script does not invent amounts, per-person figures or
ratios. Per-person and ratio fields are copied when the file gives them
(including per_person_local and ratio_vs_european). They stay null, and
are never computed here, when the file has no figure or NOTES forbids it
(Stockholm, Helsinki).

Coordinates: OpenStreetMap administrative-boundary centroids returned by
Nominatim and checked 2026-12-01 (America/Edmonton). Canberra uses the
Australian Capital Territory boundary because the file's coverage is ACT.
Attribution: © OpenStreetMap contributors, ODbL.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "municipal_finances.json"
SRC = Path("/home/box/shared/stopbias-team/finance-data")

# Standard seven sides, plus Bucharest's two classification-problem sides.
SIDE_META = {
    "European": ("european", "ethnic European", "#ffffff"),
    "Jewish": ("jewish", "ethnic Jewish", "#e01010"),
    "African": ("african", "African/Black", "#f4b942"),
    "Chinese": ("chinese", "Chinese", "#4aa3df"),
    "Japanese": ("japanese", "Japanese", "#d17ad4"),
    "SouthAsian": ("south-asian-hindu-sikh", "South Asian / Hindu / Sikh", "#3cbf7a"),
    "South Asian": ("south-asian-hindu-sikh", "South Asian / Hindu / Sikh", "#3cbf7a"),
    "Muslim": ("muslim", "Muslim", "#e8963a"),
    "Roma": ("roma", "Roma", "#8a6a3d"),
    "Armenian": ("armenian", "Armenian", "#6b7fbf"),
    "Irish Traveller": ("irish-traveller", "Irish Traveller", "#c47b2b"),
    "Roma (classification problem)": (
        "roma-classification-problem",
        "Roma (classification problem)",
        "#8a6a3d",
    ),
    "Armenian (classification problem)": (
        "armenian-classification-problem",
        "Armenian (classification problem)",
        "#6b7fbf",
    ),
}

SIDE_ORDER = [
    "European",
    "Jewish",
    "African",
    "Chinese",
    "Japanese",
    "SouthAsian",
    "South Asian",
    "Muslim",
    "Roma",
    "Roma (classification problem)",
    "Armenian",
    "Armenian (classification problem)",
    "Irish Traveller",
]

# OSM administrative-boundary centroids, checked via Nominatim 2026-12-01.
COORDS = {
    "wellington": {
        "lat": -41.2527531,
        "lon": 174.7184709,
        "osm": "relation 4266321",
        "query": "Wellington City, New Zealand",
        "feature": "boundary administrative Wellington City (admin_level 6)",
    },
    "canberra": {
        "lat": -35.4883502,
        "lon": 149.0026942,
        "osm": "relation 2354197",
        "query": "Australian Capital Territory, Australia",
        "feature": "boundary administrative Australian Capital Territory (admin_level 4)",
        "note": "The source file covers ACNC charities with an ACT address, so the marker is the ACT boundary centroid, not the Canberra place=city node (-35.2975906, 149.1012676, node 21674637).",
    },
    "oslo": {
        "lat": 59.9133301,
        "lon": 10.7389701,
        "osm": "relation 406091",
        "query": "Oslo, Norway",
        "feature": "boundary administrative Oslo (admin_level 4, county; primary Nominatim hit). Oslo municipality relation 2775550 (admin_level 7) has centroid 59.9723975, 10.7757292.",
    },
    "copenhagen": {
        "lat": 55.6633040,
        "lon": 12.6032048,
        "osm": "relation 2192363",
        "query": "Københavns Kommune, Denmark",
        "feature": "boundary administrative Københavns Kommune (admin_level 7)",
    },
    "berlin": {
        "lat": 52.5173885,
        "lon": 13.3951309,
        "osm": "relation 62422",
        "query": "Berlin, Germany",
        "feature": "boundary administrative Berlin (admin_level 4, city-state)",
    },
    "bucharest": {
        "lat": 44.4361414,
        "lon": 26.1026840,
        "osm": "relation 377733",
        "query": "Bucharest, Romania",
        "feature": "boundary administrative București (admin_level 4)",
    },
    "vienna": {
        "lat": 48.2083537,
        "lon": 16.3725042,
        "osm": "relation 109166",
        "query": "Vienna, Austria",
        "feature": "boundary administrative Wien (admin_level 4)",
    },
    "madrid": {
        "lat": 40.4167820,
        "lon": -3.7035070,
        "osm": "relation 5326784",
        "query": "Madrid, Spain",
        "feature": "boundary administrative Madrid (admin_level 8, city)",
    },
    "warsaw": {
        "lat": 52.2319581,
        "lon": 21.0067249,
        "osm": "relation 336075",
        "query": "Warsaw, Poland",
        "feature": "boundary administrative Warszawa (admin_level 6, city)",
    },
    "stockholm": {
        "lat": 59.3336131,
        "lon": 18.0275091,
        "osm": "relation 398021",
        "query": "Stockholms kommun, Sweden",
        "feature": "boundary administrative Stockholms kommun (admin_level 7, municipality). Recipients are those whose registered Ort lies in Stockholm municipality.",
    },
    "helsinki": {
        "lat": 60.1666204,
        "lon": 24.9435408,
        "osm": "relation 34914",
        "query": "Helsinki, Finland",
        "feature": "boundary administrative Helsinki (admin_level 8, city)",
    },
    "budapest": {
        "lat": 47.4978789,
        "lon": 19.0402383,
        "osm": "relation 1244004",
        "query": "Budapest, Hungary",
        "feature": "boundary administrative Budapest (admin_level 8, city). The broader Budapest region relation 37244 has centroid 47.4818490, 19.1449053.",
    },
    "amsterdam": {
        "lat": 52.3745403,
        "lon": 4.8979755,
        "osm": "relation 47811",
        "query": "Amsterdam, Netherlands",
        "feature": "boundary administrative Amsterdam (admin_level 8, municipality). The admin_level 10 city relation 271110 has centroid 52.3730796, 4.8924534.",
    },
    "prague": {
        "lat": 50.0874654,
        "lon": 14.4212535,
        "osm": "relation 435514",
        "query": "Prague, Czechia",
        "feature": "boundary administrative Praha / Hlavní město Praha (admin_level 4, city).",
    },
    "paris": {
        "lat": 48.8588897,
        "lon": 2.3200410,
        "osm": "relation 7444",
        "query": "Paris, France",
        "feature": "boundary administrative Paris (admin_level 8, commune, Wikidata Q90). The département of Paris relation 71525 (admin_level 6, same Wikidata Q90) has centroid 48.8534951, 2.3483915.",
    },
    "brussels": {
        "lat": 50.8467372,
        "lon": 4.3524930,
        "osm": "relation 58274",
        "query": "Brussels, Belgium",
        "feature": "boundary administrative Bruxelles - Brussel (admin_level 8, municipality, Wikidata Q239, the City of Brussels commune). Not the Brussels-Capital Region relation 54094 (admin_level 4, Wikidata Q240, centroid 50.8387951, 4.3753041).",
    },
    "dublin": {
        "lat": 53.4065148,
        "lon": -6.2866677,
        "osm": "relation 282800",
        "query": "County Dublin, Ireland",
        "feature": "boundary administrative County Dublin (admin_level 6, county, Wikidata Q173500). Coverage is county-wide (Dublin City, Dún Laoghaire-Rathdown, Fingal and South Dublin). The Dublin City relation 1109531 (admin_level 7, Wikidata Q1761) has centroid 53.3493795, -6.2605593.",
    },
    "lisbon": {
        "lat": 38.7077507,
        "lon": -9.1365919,
        "osm": "relation 5400890",
        "query": "Lisbon, Portugal",
        "feature": "boundary administrative Lisboa (admin_level 7, city, Wikidata Q597). The district/county relation 2897141 (admin_level 6, Wikidata Q207199) has centroid 38.9952469, -9.1435928.",
    },
}

COORD_SOURCE = {
    "method": "OpenStreetMap administrative-boundary centroid returned by Nominatim, checked 2026-12-01.",
    "attribution": "© OpenStreetMap contributors, ODbL.",
}

# Source-file keys that have coverage in this run. Not-covered capitals are omitted.
CITIES = [
    {
        "src": "Wellington",
        "id": "wellington",
        "label": "Wellington",
        "country": "New Zealand",
        "geography": "Wellington City",
        "list_order": 1,
        "amounts_only": False,
    },
    {
        "src": "Canberra (ACT)",
        "id": "canberra",
        "label": "Canberra",
        "country": "Australia",
        "geography": "Australian Capital Territory (ACT)",
        "list_order": 6,
        "amounts_only": False,
    },
    {
        "src": "Oslo",
        "id": "oslo",
        "label": "Oslo",
        "country": "Norway",
        "geography": "Oslo",
        "list_order": 1,
        "amounts_only": False,
    },
    {
        "src": "Copenhagen",
        "id": "copenhagen",
        "label": "Copenhagen",
        "country": "Denmark",
        "geography": "Copenhagen municipality",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Berlin",
        "id": "berlin",
        "label": "Berlin",
        "country": "Germany",
        "geography": "Berlin (Land Berlin)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Bucharest",
        "id": "bucharest",
        "label": "Bucharest",
        "country": "Romania",
        "geography": "Bucharest (national-minority organisations, mostly Bucharest-administered)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Vienna",
        "id": "vienna",
        "label": "Vienna",
        "country": "Austria",
        "geography": "Vienna",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Madrid",
        "id": "madrid",
        "label": "Madrid",
        "country": "Spain",
        "geography": "Madrid (Comunidad de Madrid and Ayuntamiento de Madrid grants; not exhaustive)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Warsaw",
        "id": "warsaw",
        "label": "Warsaw",
        "country": "Poland",
        "geography": "Warsaw (public-benefit organisations / OPP)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Stockholm",
        "id": "stockholm",
        "label": "Stockholm",
        "country": "Sweden",
        "geography": "Stockholm municipality (bodies seated in the municipality)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Helsinki",
        "id": "helsinki",
        "label": "Helsinki",
        "country": "Finland",
        "geography": "Helsinki",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Budapest",
        "id": "budapest",
        "label": "Budapest",
        "country": "Hungary",
        "geography": "Budapest (civil organisations seated in Budapest)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Amsterdam",
        "id": "amsterdam",
        "label": "Amsterdam",
        "country": "Netherlands",
        "geography": "Amsterdam (municipal subsidies, 2025)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Prague",
        "id": "prague",
        "label": "Prague",
        "country": "Czech Republic",
        "geography": "Prague (city national-minority grants, 2025)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Paris",
        "id": "paris",
        "label": "Paris",
        "country": "France",
        "geography": "Paris (Ville de Paris subsidies to associations, 2025)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Brussels",
        "id": "brussels",
        "label": "Brussels",
        "country": "Belgium",
        "geography": "City of Brussels commune (one of 19 communes in the Brussels-Capital Region)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Dublin",
        "id": "dublin",
        "label": "Dublin",
        "country": "Ireland",
        "geography": "County Dublin (registered charities, latest gross income)",
        "list_order": 1,
        "amounts_only": True,
    },
    {
        "src": "Lisbon",
        "id": "lisbon",
        "label": "Lisbon",
        "country": "Portugal",
        "geography": "Lisbon (City of Lisbon subsidies, 2025; all 1,203 entries read)",
        "list_order": 1,
        "amounts_only": True,
    },
]


def clean(v):
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    return v


def side_meta(name):
    if name in SIDE_META:
        return SIDE_META[name]
    return None


def map_class(cls):
    if not cls:
        return None
    if cls in ("heritage/cultural", "heritage", "heritage-cultural", "heritage_cultural"):
        return "heritage-cultural"
    if cls == "separately_listed":
        return "separately-listed"
    return cls


def capital_classes():
    return [
        {
            "id": "heritage-cultural",
            "label": "Heritage / cultural",
            "source_class": "heritage/cultural",
            "description": "ethnic cultural, language, arts, seniors, social-service and communal bodies",
        },
        {
            "id": "mixed",
            "label": "Mixed",
            "source_class": "mixed",
            "description": "community bodies that also run worship (counted with non-religious, as Calgary did)",
        },
        {
            "id": "religious",
            "label": "Religious",
            "source_class": "religious",
            "description": "congregations/temples/mosques/gurdwaras and religious trusts",
        },
        {
            "id": "advocacy",
            "label": "Advocacy",
            "source_class": "advocacy",
            "description": "representative/advocacy bodies",
        },
    ]


def sides_from_names(names):
    out, seen = [], set()
    wanted = set(names)
    for name in SIDE_ORDER:
        if name in wanted and name in SIDE_META:
            sid, label, color = SIDE_META[name]
            if sid in seen:
                continue
            out.append({"id": sid, "label": label, "color": color, "source_side": name})
            seen.add(sid)
    for name in names:
        if name in SIDE_META and SIDE_META[name][0] not in seen:
            sid, label, color = SIDE_META[name]
            out.append({"id": sid, "label": label, "color": color, "source_side": name})
            seen.add(sid)
    return out


def totals_from_side(src):
    if not isinstance(src, dict):
        return {}
    tot = {
        "total": clean(
            src["total"] if "total" in src else (
                src["total_local"] if "total_local" in src else src.get("total_ron")
            )
        ),
        "total_local": clean(src.get("total_local")),
        "total_usd": clean(src.get("total_usd")),
        "total_ron": clean(src.get("total_ron")),
        "total_excl_religious": clean(
            src["total_excl_religious"] if "total_excl_religious" in src else src.get("total_excl_religious_local")
        ),
        "total_excl_religious_local": clean(src.get("total_excl_religious_local")),
        "total_excl_religious_usd": clean(src.get("total_excl_religious_usd")),
        "org_count": clean(src.get("org_count")),
        "avg_per_org": clean(src["avg_per_org"] if "avg_per_org" in src else src.get("avg_per_org_local")),
        "avg_per_org_local": clean(src.get("avg_per_org_local")),
        "per_person": clean(
            src["per_person"] if "per_person" in src else src.get("per_person_local")
        ),
        "per_person_excl_religious": clean(
            src["per_person_excl_religious"] if "per_person_excl_religious" in src
            else src.get("per_person_excl_rel_local")
        ),
        "denominator": clean(src.get("denominator")),
        "denominator_label": src.get("denominator_label"),
        "ratio_vs_european_per_person": clean(
            src["ratio_vs_european_per_person"] if "ratio_vs_european_per_person" in src
            else src.get("ratio_vs_european")
        ),
        "ratio_vs_european_per_person_excl_religious": clean(
            src["ratio_vs_european_per_person_excl_religious"]
            if "ratio_vs_european_per_person_excl_religious" in src
            else src.get("ratio_vs_european_excl_rel")
        ),
        "ratio_vs_european": clean(src.get("ratio_vs_european")),
        "listed_without_financials": clean(src.get("listed_without_financials")),
    }
    # Drop keys that were never in the source block (keep explicit nulls).
    present = set(src.keys())
    alias = {
        "total": {"total", "total_ron", "total_local"},
        "total_local": {"total_local"},
        "total_usd": {"total_usd"},
        "total_ron": {"total_ron"},
        "total_excl_religious": {"total_excl_religious", "total_excl_religious_local"},
        "total_excl_religious_local": {"total_excl_religious_local"},
        "total_excl_religious_usd": {"total_excl_religious_usd"},
        "org_count": {"org_count"},
        "avg_per_org": {"avg_per_org", "avg_per_org_local"},
        "avg_per_org_local": {"avg_per_org_local"},
        "per_person": {"per_person", "per_person_local"},
        "per_person_excl_religious": {"per_person_excl_religious", "per_person_excl_rel_local"},
        "denominator": {"denominator"},
        "denominator_label": {"denominator_label"},
        "ratio_vs_european_per_person": {"ratio_vs_european_per_person", "ratio_vs_european"},
        "ratio_vs_european_per_person_excl_religious": {
            "ratio_vs_european_per_person_excl_religious",
            "ratio_vs_european_excl_rel",
        },
        "ratio_vs_european": {"ratio_vs_european"},
        "listed_without_financials": {"listed_without_financials"},
    }
    return {k: v for k, v in tot.items() if alias[k] & present}


def class_block(src):
    if not isinstance(src, dict):
        return {}
    mapping = [
        ("heritage-cultural", "heritage/cultural", "heritage/cultural_count"),
        ("mixed", "mixed", "mixed_count"),
        ("religious", "religious", "religious_count"),
        ("advocacy", "advocacy", "advocacy_count"),
    ]
    out = {}
    for cid, total_key, count_key in mapping:
        if total_key not in src and count_key not in src:
            continue
        out[cid] = {
            "total": clean(src.get(total_key)),
            "org_count": clean(src.get(count_key)),
        }
    return out


def org_amount(o, currency):
    for key in (
        "revenue_local",
        "state_allocation_ron",
        "budgeted_eur",
        "grant_eur",
        "eur",
        "amount_local",
    ):
        if key in o and o[key] is not None and o[key] != "":
            return clean(o[key]), key
    return None, None


def build_org(o, currency, default_source_url=None):
    meta = side_meta(o.get("side"))
    amount, amount_field = org_amount(o, currency)
    org = {
        "name": o.get("name") or o.get("item") or o.get("legal_name"),
        "side": meta[0] if meta else None,
        "source_side": o.get("side"),
        "class": map_class(o.get("class")),
        "source_class": o.get("class"),
        "amount": amount,
        "amount_field": amount_field,
        "currency": o.get("currency") or currency,
        "fiscal_year": o.get("fiscal_year"),
        "source_url": o.get("source_url") or default_source_url,
        "dataset_url": o.get("dataset_url"),
        "measure": o.get("measure"),
        "note": o.get("note"),
        "description": o.get("note"),
        "city": o.get("city"),
        "national_body": bool(o.get("national_body")) if "national_body" in o else None,
        "counted": o.get("counted"),
        "community_served": o.get("community_served"),
        "group": o.get("group"),
        "web": o.get("web"),
    }
    if o.get("reg"):
        org["reg"] = o["reg"]
    if o.get("rcn"):
        org["rcn"] = o["rcn"]
    if o.get("stale"):
        org["stale"] = o["stale"]
        org["note"] = ((org.get("note") or "") + ("; " if org.get("note") else "") + str(o["stale"])).strip()
    if o.get("abn"):
        org["abn"] = o["abn"]
    if o.get("orgnr"):
        org["orgnr"] = o["orgnr"]
    if "revenue_usd" in o:
        org["revenue_usd"] = clean(o.get("revenue_usd"))
    if "state_allocation_usd" in o:
        org["state_allocation_usd"] = clean(o.get("state_allocation_usd"))
    if "govt_grants" in o:
        org["govt_grants"] = clean(o.get("govt_grants"))
    if "revenue_from_government" in o:
        org["revenue_from_government"] = clean(o.get("revenue_from_government"))
    if o.get("street_city"):
        org["street_city"] = o.get("street_city")
    if o.get("postal_city"):
        org["postal_city"] = o.get("postal_city")
    if o.get("town"):
        org["town"] = o.get("town")
    if o.get("state"):
        org["state"] = o.get("state")
    if o.get("charity_size"):
        org["charity_size"] = o.get("charity_size")
    if o.get("krs"):
        org["krs"] = o["krs"]
    if o.get("tax_no"):
        org["tax_no"] = o["tax_no"]
    if o.get("donors") is not None:
        org["donors"] = clean(o.get("donors"))
    if o.get("grant"):
        org["grant"] = o["grant"]
        org["fiscal_year"] = org.get("fiscal_year") or o.get("grant")
    if o.get("ort"):
        org["ort"] = o["ort"]
        org["city"] = org.get("city") or o.get("ort")
    if o.get("address"):
        org["address"] = o["address"]
    if o.get("year"):
        org["fiscal_year"] = org.get("fiscal_year") or o.get("year")
    if o.get("minority"):
        org["minority"] = o["minority"]
    if o.get("all_grantors_2025") is not None:
        org["all_grantors_2025"] = clean(o.get("all_grantors_2025"))
    # Drop Nones that were never in the source, keep useful empties.
    return {k: v for k, v in org.items() if v is not None}


def excluded_list(raw):
    if not raw:
        return []
    if isinstance(raw, dict):
        out = []
        for key, reason in raw.items():
            item = {"id": str(key), "name": str(key), "reason": reason}
            out.append(item)
        return out
    if isinstance(raw, list):
        out = []
        for o in raw:
            if isinstance(o, dict):
                out.append({
                    "name": o.get("name") or o.get("id"),
                    "id": o.get("id") or o.get("reg") or o.get("abn") or o.get("orgnr"),
                    "reason": o.get("reason") or o.get("note"),
                    "source_url": o.get("source_url"),
                })
            else:
                out.append({"name": str(o), "reason": None})
        return out
    return []



# Cities whose NOTES (and the source file) attach populations but forbid
# per-person figures or ratios. Do not compute or copy any.
NO_PER_PERSON_CITIES = {"stockholm", "helsinki"}

# Capitals.json denominator blocks use these keys, not side display names.
DENOM_KEYS = (
    ("european", (
        "european_excl_PL_TR",
        "european_excl_DE_TR",
        "european_born_excl_AT_TR",
        "european_excl_DK_TR",
        "european_foreign_born_excl_SE_TR",
        "european_background_excl_FI_TR",
        "european_est",
        "european_nationals_excl_Turkey",
        "other_white",
        "european",
    )),
    ("jewish", ("jewish_ethnic", "jewish_est", "jewish")),
    ("african", ("africa_excl_Morocco_Algeria_Tunisia_Egypt", "black_or_black_irish", "african")),
    ("chinese", ("chinese_incl_HK_MO_TW", "chinese")),
    ("japanese", ("japanese",)),
    ("south-asian-hindu-sikh", ("south_asian_IN_PK_BD_NP", "south_asian")),
    ("muslim", ("muslim_religion", "islam", "muslim")),
    ("roma", ("roma_est", "roma")),
    ("armenian", ("armenian",)),
)
DENOM_RANGE = {"european": "european_range", "jewish": "jewish_range"}


def file_has_per_person(raw_totals):
    """True when the file itself already published a per-person figure or ratio."""
    keys = (
        "per_person",
        "per_person_local",
        "per_person_excl_religious",
        "per_person_excl_rel_local",
        "ratio_vs_european_per_person",
        "ratio_vs_european",
        "ratio_vs_european_excl_rel",
        "ratio_vs_european_per_person_excl_religious",
    )
    for src in (raw_totals or {}).values():
        if not isinstance(src, dict):
            continue
        for k in keys:
            if k in src and clean(src.get(k)) is not None:
                return True
    return False


def populations_from(denominators, totals, geography, context_only):
    """Copy denominators from the file. Do not invent per-person figures.

    When context_only is True (Stockholm, Helsinki, or a missing count) the
    figures are stored for display as context and are not used to compute
    ratios.
    """
    pops = []
    if isinstance(denominators, dict) and denominators and all(
        isinstance(v, dict) and ("value" in v or "label" in v) for v in denominators.values()
    ):
        for name, block in denominators.items():
            meta = side_meta(name)
            if not meta:
                continue
            sid = meta[0]
            pops.append({
                "id": sid + "-denominator",
                "side": sid,
                "count": clean(block.get("value")),
                "label": block.get("label"),
                "geo": geography,
                "context_only": bool(context_only or clean(block.get("value")) is None),
            })
        return pops

    if isinstance(denominators, dict):
        label = denominators.get("label") or denominators.get("scope_note") or denominators.get("source")
        url = denominators.get("url")
        for sid, keys in DENOM_KEYS:
            used = None
            count = None
            for k in keys:
                if k in denominators and not isinstance(denominators.get(k), dict):
                    count = clean(denominators.get(k))
                    used = k
                    break
            if used is None:
                continue
            item = {
                "id": sid + "-denominator",
                "side": sid,
                "count": count,
                "label": label,
                "source_key": used,
                "geo": geography,
                "context_only": bool(context_only or count is None),
            }
            if url:
                item["urls"] = {"source": url}
            range_key = DENOM_RANGE.get(sid)
            if range_key and denominators.get(range_key):
                item["range"] = denominators[range_key]
            if sid == "jewish" and "jewish_religion" in denominators and used != "jewish_religion":
                item["also"] = [{
                    "key": "jewish_religion",
                    "count": clean(denominators.get("jewish_religion")),
                    "label": "Declared religion (file field jewish_religion)",
                }]
            pops.append(item)
        if pops:
            return pops

    # Per-side denominators already on totals.
    if totals:
        for name, src in totals.items():
            meta = side_meta(name)
            if not meta or not isinstance(src, dict):
                continue
            if clean(src.get("denominator")) is None and not src.get("denominator_label"):
                continue
            sid = meta[0]
            pops.append({
                "id": sid + "-denominator",
                "side": sid,
                "count": clean(src.get("denominator")),
                "label": src.get("denominator_label"),
                "geo": geography,
                "context_only": bool(context_only or clean(src.get("denominator")) is None),
            })
        return pops
    return pops



def build_city(spec, raw, root):
    cid = spec["id"]
    currency = raw.get("currency")
    amounts_only = spec["amounts_only"]
    default_source = raw.get("source_url") or raw.get("dataset_url")
    raw_totals = raw.get("totals_by_side") or {}

    counted, listed, separate = [], [], []
    for o in raw.get("organisations") or []:
        built = build_org(o, currency, default_source)
        side_name = o.get("side")
        is_context = side_name == "context"
        is_separate = (
            map_class(o.get("class")) == "separately-listed"
            or (side_name and "separately listed" in str(side_name))
        )
        if is_context or is_separate:
            separate.append({
                **built,
                "name": built.get("name"),
                "reason": o.get("note") or (
                    "Context only, not an ethnic side" if is_context else "Listed separately, not counted"
                ),
                "revenue_local": built.get("amount"),
            })
            continue
        if o.get("counted") is False:
            listed.append({
                **built,
                "reason": o.get("note") or "Listed but not counted",
                "revenue_local": built.get("amount"),
            })
            continue
        counted.append(built)

    # Berlin 2025 treaty/state funding is context only (not the 2024
    # Zuwendungen measure) and must not be mixed into organisations or totals.
    funding = raw.get("jewish_state_funding_2025")

    side_names = list(raw_totals.keys())
    for o in (raw.get("organisations") or []):
        if o.get("side") and o.get("side") not in side_names and o.get("side") != "context":
            if "separately listed" not in str(o.get("side")):
                side_names.append(o["side"])

    by_side, by_side_class = {}, {}
    if raw_totals:
        for name, src in raw_totals.items():
            meta = side_meta(name)
            if not meta:
                continue
            sid = meta[0]
            tot = totals_from_side(src)
            # Copy file per-person and ratio figures only when the file
            # published them and NOTES does not forbid it. Never compute.
            if cid in NO_PER_PERSON_CITIES or not file_has_per_person(raw_totals):
                tot.pop("per_person", None)
                tot.pop("per_person_excl_religious", None)
                tot.pop("ratio_vs_european_per_person", None)
                tot.pop("ratio_vs_european_per_person_excl_religious", None)
                tot.pop("ratio_vs_european", None)
            by_side[sid] = tot
            block = class_block(src)
            # When the file has no class breakdown, sum the listed organisations
            # (file figures only).
            if not block:
                class_sums = {}
                for o in counted:
                    if o.get("side") != sid or not o.get("class"):
                        continue
                    cell = class_sums.setdefault(o["class"], {"total": 0, "org_count": 0})
                    if o.get("amount") is not None:
                        cell["total"] += o["amount"]
                    cell["org_count"] += 1
                block = class_sums
            if block:
                by_side_class[sid] = block
    denominators = raw.get("denominators")
    denom_note = denominators if isinstance(denominators, str) else None
    context_only_pops = cid in NO_PER_PERSON_CITIES
    pops = populations_from(
        denominators if isinstance(denominators, dict) else None,
        raw_totals,
        spec["geography"],
        context_only_pops,
    )

    notes = {
        "coverage": raw.get("coverage"),
        "coverage_note": raw.get("coverage_note"),
        "classification_note": raw.get("classification_note"),
        "not_covered": raw.get("not_covered"),
        "denominator_note": denom_note,
        "next_step": raw.get("next_step"),
        "legal_basis": raw.get("legal_basis"),
        "per_person_note": raw.get("per_person_note"),
        "measure": raw.get("measure"),
        "european_capitals_classification_problem": root.get(
            "european_capitals_classification_problem"
        ),
        "method": root.get("method"),
        "figure_footnote": (
            "Figures are sourced from the register, accounts or grant decision named on each row, not from a T3010 or Form 990."
        ),
    }
    if funding:
        notes["berlin_funding_source"] = funding.get("source")
        notes["berlin_funding_additional"] = funding.get("additional")
        notes["berlin_funding_source_url"] = funding.get("source_url")
    if raw.get("jewish_treaty_context"):
        notes["jewish_treaty_context"] = raw["jewish_treaty_context"]
    if raw.get("ratio_range_note"):
        notes["ratio_range_note"] = raw["ratio_range_note"]
    if raw.get("supplementary_per_person"):
        notes["supplementary_per_person"] = raw["supplementary_per_person"]
    if "Irish Traveller" in (raw.get("totals_by_side") or {}):
        notes["irish_traveller_note"] = (
            "Irish Traveller bodies are shown as an extra line, not compared."
        )
    if raw.get("classification_notes"):
        notes["classification_notes"] = raw["classification_notes"]
    if raw.get("missing"):
        missing = raw["missing"]
        notes["missing"] = missing if isinstance(missing, list) else [missing]
    if isinstance(denominators, dict):
        if denominators.get("source"):
            notes["denominator_source"] = denominators["source"]
        if denominators.get("scope_note"):
            notes["denominator_scope"] = denominators["scope_note"]
        if denominators.get("city_level_2026_continental_only"):
            notes["city_level_2026_continental_only"] = denominators["city_level_2026_continental_only"]
    if isinstance(denominators, dict) and denominators.get("national_registered_members_2025"):
        notes["national_registered_members_2025"] = denominators["national_registered_members_2025"]
    notes = {k: v for k, v in notes.items() if v}

    for item in raw.get("listed_no_financials") or []:
        listed.append({"name": item if isinstance(item, str) else item.get("name"), "reason": "Listed, no financials in the source"})
    for item in raw.get("location_unverified_not_counted") or []:
        listed.append({"name": item if isinstance(item, str) else item.get("name"), "reason": "Location unverified, not counted"})
    for item in raw.get("listed_not_counted") or []:
        if isinstance(item, dict):
            raw_amt = item.get("amount_local") if item.get("amount_local") is not None else item.get("amount")
            numeric = raw_amt if not isinstance(raw_amt, str) else None
            entry = {
                "name": item.get("name"),
                "side": (side_meta(item.get("side")) or (None, None, None))[0],
                "source_side": item.get("side"),
                "amount": clean(numeric),
                "revenue_local": clean(numeric),
                "reason": item.get("reason") or "Listed, not counted",
                "source_url": item.get("source_url"),
            }
            if isinstance(raw_amt, str):
                entry["amount_display"] = raw_amt
            if item.get("amount_2025_decisions") is not None:
                entry["amount_2025_decisions"] = clean(item.get("amount_2025_decisions"))
            separate.append({k: v for k, v in entry.items() if v is not None})
        else:
            separate.append({"name": str(item), "reason": "Listed, not counted"})

    # Context-only funding that must not enter the city's measure totals.
    treaty_reason = raw.get("jewish_treaty_context") or (
        "2025 treaty or state funding; not in the 2024 Zuwendungen totals"
    )
    if funding:
        for item in funding.get("items") or []:
            separate.append({
                "name": item.get("item"),
                "amount": clean(item.get("eur")),
                "revenue_local": clean(item.get("eur")),
                "currency": currency,
                "fiscal_year": "2025",
                "source_url": funding.get("source_url"),
                "reason": treaty_reason,
            })
    for item in raw.get("turn1_context_federal") or []:
        separate.append({
            "name": item.get("name"),
            "side": (side_meta(item.get("side")) or (None, None, None))[0],
            "source_side": item.get("side"),
            "amount": clean(item.get("budgeted_eur") if item.get("budgeted_eur") is not None else item.get("amount")),
            "revenue_local": clean(item.get("budgeted_eur") if item.get("budgeted_eur") is not None else item.get("amount")),
            "currency": currency,
            "source_url": item.get("source_url"),
            "reason": item.get("note") or "Federal funding; not included in the city grant totals",
        })
    # Madrid: 2025 national state grants (updated figures) plus FEREDE
    # from turn-1 context. Do not also copy the superseded turn-1 CIE/FCJE
    # amounts, which the 2025 national list replaces.
    for item in raw.get("national_state_grants_to_madrid_seated_federations_2025") or []:
        separate.append({
            "name": item.get("name"),
            "amount": clean(item.get("amount_eur") if item.get("amount_eur") is not None else item.get("amount")),
            "revenue_local": clean(item.get("amount_eur") if item.get("amount_eur") is not None else item.get("amount")),
            "currency": currency,
            "reason": (item.get("grantor") or "National state grant") + "; not in the city/regional totals",
        })
    for item in raw.get("turn1_context") or []:
        if item.get("side") == "context" or (item.get("name") or "").startswith("FEREDE"):
            separate.append({
                "name": item.get("name"),
                "amount": clean(item.get("grant_eur") if item.get("grant_eur") is not None else item.get("amount")),
                "revenue_local": clean(item.get("grant_eur") if item.get("grant_eur") is not None else item.get("amount")),
                "currency": currency,
                "reason": "Turn-1 context; not an ethnic side and not in the city/regional totals",
            })
    for item in raw.get("not_machine_readable") or []:
        listed.append({
            "name": item if isinstance(item, str) else item.get("name"),
            "reason": "Not machine-readable; listed, not counted",
        })

    money_measure = raw.get("measure")
    if not money_measure:
        org_measures = [o.get("measure") for o in (raw.get("organisations") or []) if o.get("measure")]
        if org_measures and len(set(org_measures)) == 1:
            money_measure = org_measures[0]
        else:
            money_measure = raw.get("coverage")
            if money_measure:
                for prefix in (
                    "PARTIAL->BROAD (PROVISIONAL): ",
                    "PARTIAL (PROVISIONAL): ",
                    "PARTIAL: ",
                    "PROVISIONAL: ",
                    "COVERED, NO QUALIFYING RECIPIENTS (PROVISIONAL): ",
                ):
                    if money_measure.startswith(prefix):
                        money_measure = money_measure[len(prefix):]
                        break
    source_dataset = {
        "name": raw.get("source_register") or raw.get("coverage") or "capitals.json",
        "url": raw.get("dataset_url") or raw.get("source_url"),
        "file": "capitals.json",
    }

    coord = COORDS[cid]
    city = {
        "id": cid,
        "label": spec["label"],
        "country": spec["country"],
        "geography": spec["geography"],
        "status": "provisional",
        "status_note": "PROVISIONAL, partial" if amounts_only else "PROVISIONAL",
        "currency": currency,
        "classification_method": "name-matching",
        "source_dataset": source_dataset,
        "source_file": "capitals.json",
        "method": root.get("method"),
        "coverage": raw.get("coverage"),
        "is_capital": True,
        "caveats_kind": "capital",
        "amounts_only": amounts_only,
        "not_comparable": True,
        "money_measure": money_measure,
        "show_per_person": (
            cid not in NO_PER_PERSON_CITIES and file_has_per_person(raw_totals)
        ),
        "show_totals": bool(by_side),
        "sides": sides_from_names(side_names),
        "classes": capital_classes(),
        "organizations": counted,
        "listed_not_totalled": listed,
        "separately_listed": separate,
        "excluded": excluded_list(raw.get("excluded")),
        "totals": {"by_side": by_side, "by_side_class": by_side_class} if by_side else {"by_side": {}, "by_side_class": {}},
        "populations": pops,
        "notes": notes,
        "ratio_range_note": raw.get("ratio_range_note"),
        "list_order": spec["list_order"],
        "coord_source": {**COORD_SOURCE, **coord},
        "lat": coord["lat"],
        "lon": coord["lon"],
    }
    if not city.get("ratio_range_note"):
        city.pop("ratio_range_note", None)
    if raw.get("total_ron") is not None:
        city["total_ron"] = clean(raw.get("total_ron"))
    return city


def main():
    data = json.loads(OUT.read_text())
    root = json.loads((SRC / "capitals.json").read_text())
    if root.get("status") != "PROVISIONAL":
        raise SystemExit("expected capitals.json status PROVISIONAL, got %r" % root.get("status"))

    data["cities"] = [
        c for c in data["cities"]
        if c.get("source_file") != "capitals.json" and c.get("caveats_kind") != "capital"
    ]

    for spec in CITIES:
        raw = root["cities"][spec["src"]]
        if str(raw.get("coverage", "")).startswith("NOT COVERED"):
            raise SystemExit("refusing to add not-covered city: " + spec["src"])
        data["cities"].append(build_city(spec, raw, root))

    files = list(data.get("source_files") or [])
    if "capitals.json" not in files:
        files.append("capitals.json")
    data["source_files"] = files

    gf = dict(data.get("generated_from") or {})
    gf["capitals"] = root.get("generated")
    if root.get("generated_turn2"):
        gf["capitals_turn2"] = root.get("generated_turn2")
    if root.get("generated_turn3"):
        gf["capitals_turn3"] = root.get("generated_turn3")
    if root.get("generated_turn4"):
        gf["capitals_turn4"] = root.get("generated_turn4")
    if root.get("generated_turn5"):
        gf["capitals_turn5"] = root.get("generated_turn5")
    data["generated_from"] = gf

    cs = dict(data.get("coordinate_sources") or {})
    for country in (
        "New Zealand",
        "Norway",
        "Denmark",
        "Germany",
        "Romania",
        "Austria",
        "Spain",
        "Poland",
        "Sweden",
        "Finland",
        "Hungary",
        "Netherlands",
        "Czech Republic",
        "France",
        "Belgium",
        "Ireland",
        "Portugal",
    ):
        cs[country] = dict(COORD_SOURCE)
    # Do not replace the existing Australia GCCSA note; Canberra's own
    # coord_source records the ACT boundary.
    data["coordinate_sources"] = cs

    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
    print("wrote", OUT, "cities", len(data["cities"]))


if __name__ == "__main__":
    main()
