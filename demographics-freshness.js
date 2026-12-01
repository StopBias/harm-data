// Latest founding-share point for each country.
// A point before 2023 is kept only when no newer official figure is stored,
// and that country is listed with a reason. Nothing here is estimated.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.HarmDemographicsFreshness = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const NOT_UPDATED = {
    FRA: "INSEE publishes 2024 and 2025 immigrant counts and 2024 descendants by origin, but not a two-generation ethnic European share comparable to the stored 2011–2021 series. Combining those tables would be a new calculation, so the 2021 point is kept.",
    GBR: "Census 2021 stays the census point. The ONS Annual Population Survey for January–December 2024 has an ethnicity variable, and a 2024 country-of-birth ad hoc exists, but no published UK ethnic-European or White share for 2024 or 2025 was found.",
    CAN: "Census 2021 stays. Statistics Canada table 14-10-0440-02 has 2024 and 2025 labour-force counts by visible minority. That is not a population founding share, and no official 2024 or 2025 population-group percentage for the whole population was retrieved.",
    ITA: "The UN 2020 cross-pool point is kept. An ISTAT 2025 citizenship residual needs the resident total and continent-of-citizenship counts from demo.istat.it. No ISTAT table stating that residual was retrieved, so it was not calculated from secondary compilations. The naturalisation variant was not computed."
  };

  const CENSUS_REASON = "No newer official census, population register, or household-survey founding share was found. The stored census point is kept.";
  const UN_REASON = "The UN DESA International Migrant Stock 2024 mid-2024 cross-pool foreign-born share is not in the data file. unProxyLatest uses cross_pool_fb_pct_2024 when that official share is stored, and otherwise the stored 2020 reference year.";
  const PRE1950_REASON = "The latest official point already wired for this country is before 2023, and no newer official founding share was found.";

  function finite(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  function latestOf(country, resolved) {
    if (resolved && resolved.use && finite(resolved.latest_year) != null) {
      const iso = (country && (country.iso3 || country.id)) || "";
      if (resolved.latest_source === "un_proxy") {
        return {
          year: Number(resolved.latest_year),
          value: Number(resolved.latest_share),
          source: (country && country.un_source) || "UN DESA International Migrant Stock",
          type: "un_estimate",
          generations: "foreign-born"
        };
      }
      if (resolved.latest_source === "origin_series") {
        const generations = iso === "FRA" || iso === "DEU" ? "two generations"
          : (iso === "ESP" ? "first generation" : "as published in the origin series");
        return {
          year: Number(resolved.latest_year),
          value: Number(resolved.latest_share),
          source: "Origin series (official statistical office)",
          type: "origin_series",
          generations: generations
        };
      }
      return {
        year: Number(resolved.latest_year),
        value: Number(resolved.latest_share),
        source: (country && country.census && country.census.source) || resolved.latest_source || "",
        type: resolved.latest_source || "census",
        generations: "census or register"
      };
    }
    const ce = country && country.census;
    if (ce && finite(ce.latest_year) != null) {
      return {
        year: Number(ce.latest_year),
        value: finite(ce.latest_share_in_founding_pool),
        source: ce.source || "",
        type: "census",
        generations: "census"
      };
    }
    if (country && finite(country.cross_pool_fb_pct_2024) != null) {
      return {
        year: 2024,
        value: 100 - Number(country.cross_pool_fb_pct_2024),
        source: "UN DESA International Migrant Stock 2024, mid-2024",
        type: "un_estimate",
        generations: "foreign-born"
      };
    }
    if (country && finite(country.cross_pool_fb_pct_2020) != null) {
      return {
        year: 2020,
        value: 100 - Number(country.cross_pool_fb_pct_2020),
        source: country.un_source || "UN DESA International Migrant Stock",
        type: "un_estimate",
        generations: "foreign-born"
      };
    }
    return { year: null, value: null, source: "", type: "", generations: "" };
  }

  function reasonFor(iso, latest) {
    if (NOT_UPDATED[iso]) return NOT_UPDATED[iso];
    if (latest.type === "un_estimate" || latest.type === "un_proxy") return UN_REASON;
    if (latest.type === "census") return CENSUS_REASON;
    return PRE1950_REASON;
  }

  function assess(country, resolved) {
    const iso = (country && (country.iso3 || country.id)) || "";
    const latest = latestOf(country, resolved);
    const current = latest.year != null && latest.year >= 2023;
    return {
      iso: iso,
      name: (country && country.name) || iso,
      latest: latest,
      current: current,
      reason: current ? "" : reasonFor(iso, latest)
    };
  }

  return {
    NOT_UPDATED: NOT_UPDATED,
    latestOf: latestOf,
    assess: assess
  };
});
