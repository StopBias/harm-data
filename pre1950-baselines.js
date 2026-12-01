// Browser and Node export. The functions below are the prepared resolver.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.Pre1950Baselines = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

// Resolve official pre-1950 baselines into a relative-% change for the
// Demographics map. Australia is not scored from this file: there is no
// official comparable latest founding-pool share in the core data (2021
// ancestry is a concept break with no unique-person recode). Italy has
// no census or origin-series latest share, so its latest point is the
// UN 2020 ethnic European share the map already uses
// (100 minus cross_pool_fb_pct_2020). Other latest shares come from the
// existing census fields or, for France, Germany and Spain, from the
// already verified origin-series supplement. A fall in the founding share
// is negative. Callers should treat every scored row as a definition break.

function finite(n) {
  return n != null && n !== "" && Number.isFinite(Number(n));
}

function verifiedRow(row) {
  if (!row) return null;
  if (row.concept === "unverified") return null;
  if (row.verification && /NOT VERIFIED/i.test(row.verification)) return null;
  if (!finite(row.founding_share_pct) || !finite(row.baseline_year)) return null;
  return row;
}

function censusLatest(country) {
  const ce = country && country.census;
  if (!ce) return null;
  if (!finite(ce.latest_share_in_founding_pool) || !finite(ce.latest_year)) return null;
  return {
    year: Number(ce.latest_year),
    share: Number(ce.latest_share_in_founding_pool),
    source: "census"
  };
}

function isProvisionalOriginPoint(pt) {
  if (!pt || typeof pt !== "object") return true;
  if (pt.verified === false) return true;
  if (pt.provisional === true) return true;
  const status = String(pt.status || "");
  if (/FIRST RESULTS|Erstergebnisse|provisional/i.test(status)) return true;
  if (pt.ethnic_european_founding_pct == null && pt.value == null) return true;
  return false;
}

function originSeriesPoints(iso, originData) {
  const block = originData && originData.countries && (originData.countries[iso] || null);
  if (!block) return [];
  let points = [];
  if (iso === "ESP") {
    points = Array.isArray(block.series_stock_68525_2021_2026) ? block.series_stock_68525_2021_2026 : [];
  } else if (Array.isArray(block.series)) {
    points = block.series;
  }
  return points.filter(pt => !isProvisionalOriginPoint(pt) && finite(pt.ethnic_european_founding_pct) && finite(pt.year));
}

function originLatest(iso, originData) {
  const usable = originSeriesPoints(iso, originData);
  if (!usable.length) return null;
  const pt = usable[usable.length - 1];
  const working = pt.working_estimate && pt.working_estimate.provisional && pt.working_estimate.working_pct != null
    ? Number(pt.working_estimate.working_pct)
    : null;
  return {
    year: Number(pt.year),
    share: working != null ? working : Number(pt.ethnic_european_founding_pct),
    unadjusted_share: Number(pt.ethnic_european_founding_pct),
    provisional: working != null,
    source: "origin_series"
  };
}

function peopleFromThousands(n) {
  if (!finite(n)) return null;
  return Math.round(Number(n) * 1000);
}

// Official counts from the same origin-series point as the displayed
// latest share. Not derived from pop_2024.
function originCountSplit(iso, originData, year) {
  const usable = originSeriesPoints(iso, originData);
  if (!usable.length) return null;
  const pt = usable[usable.length - 1];
  if (year != null && Number(pt.year) !== Number(year)) return null;
  if (finite(pt.population) && finite(pt.non_european_born)) {
    const total = Number(pt.population);
    const other = Number(pt.non_european_born);
    return {
      founding: total - other,
      other: other,
      total: total,
      year: Number(pt.year),
      pool: "EUR",
      stored: true
    };
  }
  const total = peopleFromThousands(pt.population_thousands || pt.population_private_households_thousands);
  const other = peopleFromThousands(pt.non_european_origin_thousands);
  if (total == null || other == null) return null;
  return {
    founding: total - other,
    other: other,
    total: total,
    year: Number(pt.year),
    pool: "EUR",
    stored: true
  };
}

function firstCountSplit(row) {
  if (!row || !finite(row.ethnic_european_count) || !finite(row.total)) return null;
  const founding = Number(row.ethnic_european_count);
  const total = Number(row.total);
  return {
    founding: founding,
    other: total - founding,
    total: total,
    year: finite(row.baseline_year) ? Number(row.baseline_year) : null,
    pool: "EUR",
    stored: true
  };
}

function officialLatest(country, originData) {
  if (!country) return null;
  const iso = country.iso3 || country.id;
  return censusLatest(country) || originLatest(iso, originData);
}

// Ethnic European share is 100 minus the cross-pool foreign-born share.
// The mid-2024 UN DESA figure is used when it is stored. Otherwise the
// stored 2020 reference year is kept. Used only when a verified pre-1950
// row has no census or origin-series latest share.
function unProxyLatest(country) {
  if (!country) return null;
  const pairs = [
    [2024, country.cross_pool_fb_pct_2024],
    [2020, country.cross_pool_fb_pct_2020]
  ];
  for (let i = 0; i < pairs.length; i++) {
    if (!finite(pairs[i][1])) continue;
    return {
      year: pairs[i][0],
      share: 100 - Number(pairs[i][1]),
      source: "un_proxy"
    };
  }
  return null;
}

function italyIstatLatest(country) {
  const row = country && country.istat_citizenship_2025;
  if (!row || !finite(row.share_pct) || !finite(row.year)) return null;
  return {
    year: Number(row.year),
    share: Number(row.share_pct),
    source: "istat_citizenship"
  };
}

function latestPoint(row, country, originData) {
  const official = officialLatest(country, originData);
  if (official) return official;
  if (row && row.iso3 === "ITA") return italyIstatLatest(country) || unProxyLatest(country);
  return null;
}

function resolve(row, country, originData, scale) {
  const base = verifiedRow(row);
  if (!base) return { use: false, reason: "no_verified_pre1950_row" };
  const latest = latestPoint(base, country, originData);
  if (!latest) {
    return {
      use: false,
      reason: "no_comparable_official_latest_share",
      indicator: {
        year: Number(base.baseline_year),
        share: Number(base.founding_share_pct),
        concept: base.concept,
        territory: base.territory || null
      }
    };
  }
  if (!scale || typeof scale.relativeChange !== "function") return { use: false, reason: "no_scale" };
  const change = scale.relativeChange(latest.share, base.founding_share_pct, 1);
  if (change == null) return { use: false, reason: "unscored" };
  const band = scale.bandIdForChange(change, 1);
  return {
    use: true,
    definition_break: true,
    iso3: base.iso3,
    concept: base.concept,
    territory: base.territory || null,
    first_year: Number(base.baseline_year),
    first_share: Number(base.founding_share_pct),
    latest_year: latest.year,
    latest_share: latest.share,
    latest_source: latest.source,
    change: change,
    band_id: band
  };
}

function indexRows(dataset) {
  const out = {};
  const rows = (dataset && dataset.rows) || [];
  rows.forEach(r => { if (r && r.iso3) out[r.iso3] = r; });
  return out;
}

return {
  verifiedRow,
  officialLatest,
  originCountSplit,
  firstCountSplit,
  resolve,
  indexRows
};
});
