// Official absolute founding-population counts already published in the
// repo, for tooltips on the ranked Demographics table. Nothing here is
// derived from pop_2024 times a share. A row is used only when its year
// matches the year the table is already showing.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.HarmCountSplits = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Parsed from census.notes only where the figures are unambiguous.
  // ZWE 2022 and IDN 2010 also have notes, but those countries display
  // the UN 1990–2020 proxy on the ranked list, so the counts are not
  // attached. IDN's notes give a base, not group counts.
  const CENSUS_LATEST = {
    ZAF: {
      year: 2022,
      founding: 4504252,
      other: 57484062,
      total: 61988314,
      pool: "EUR",
      needle: "2022 4,504,252/61,988,314"
    },
    BOL: {
      year: 2024,
      founding: 4302484,
      other: 6821953,
      total: 11124437,
      pool: "AMI",
      needle: "4,302,484 of 11,365,333"
    },
    KGZ: {
      year: 2022,
      founding: 6365901,
      other: 570255,
      total: 6936156,
      pool: "EAS",
      needle: "Kyrgyz 5,379,020, Uzbek 986,881, Russian 282,777 of 6,936,156"
    }
  };

  const CENSUS_FIRST = {
    ZAF: {
      year: 1946,
      founding: 2372000,
      other: 9043000,
      total: 11415000,
      pool: "EUR",
      needle: "1946 2,372,000/11,415,000"
    }
  };

  function copySplit(rec) {
    if (!rec) return null;
    return {
      founding: rec.founding,
      other: rec.other,
      total: rec.total,
      year: rec.year,
      pool: rec.pool,
      parsed: true
    };
  }

  function yearOf(v) {
    if (v == null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function censusLatest(country) {
    const id = country && (country.iso3 || country.id);
    const rec = CENSUS_LATEST[id];
    if (!rec) return null;
    const ce = country && country.census;
    if (!ce || yearOf(ce.latest_year) !== rec.year) return null;
    if (ce.latest_share_in_founding_pool == null || ce.latest_share_in_founding_pool === "") return null;
    return copySplit(rec);
  }

  function censusFirst(country) {
    const id = country && (country.iso3 || country.id);
    const rec = CENSUS_FIRST[id];
    if (!rec) return null;
    const ce = country && country.census;
    if (!ce || yearOf(ce.first_year) !== rec.year) return null;
    if (ce.first_share_in_founding_pool == null || ce.first_share_in_founding_pool === "") return null;
    return copySplit(rec);
  }

  return {
    CENSUS_LATEST: CENSUS_LATEST,
    CENSUS_FIRST: CENSUS_FIRST,
    censusLatest: censusLatest,
    censusFirst: censusFirst
  };
});
