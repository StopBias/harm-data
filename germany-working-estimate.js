// Provisional Germany founding-share adjustment.
// The stored Mikrozensus figure stays unadjusted. The working figure moves
// people of unknown origin to non-European and subtracts the Zensus 2011
// Ethnic Jewish count. It is not a new census.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.GermanyWorkingEstimate = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // 83,430 people, in the Mikrozensus thousands unit.
  const JEWISH_THOUSANDS = 83.43;
  const JEWISH_COUNT = 83430;
  // Glaubensjuden, Deutsches Reich ohne Saarland, Volkszählung 16 June 1933.
  // Statistisches Jahrbuch für das Deutsche Reich 1937, table 12
  // (Statistik des Deutschen Reichs, Band 451).
  const JEWISH_1933 = 499682;
  const BASELINE_SHARE = 99.98;
  const BASELINE_TOTAL = 65219324;
  const BASELINE_EUROPEAN = 65207383;

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function sameInputs(point) {
    if (!point || !/12211-53/.test(String(point.source_table || ""))) return false;
    const o = point.origin_thousands || {};
    return [point.population_private_households_thousands, point.non_european_origin_thousands, o.undetermined, o.no_information]
      .every(v => v != null && isFinite(Number(v)));
  }

  function adjust(point) {
    if (!sameInputs(point)) return null;
    const pop = Number(point.population_private_households_thousands);
    const nonEu = Number(point.non_european_origin_thousands);
    const unknown = Number(point.origin_thousands.undetermined) + Number(point.origin_thousands.no_information);
    const afterUnknown = (pop - nonEu - unknown) / pop * 100;
    const afterJewish = (pop - nonEu - unknown - JEWISH_THOUSANDS) / pop * 100;
    return {
      provisional: true,
      adjustment_method: "Mikrozensus private-household population minus non-European migration background, minus undetermined and no-information origin (counted as non-European), minus Ethnic Jewish 83.43 thousand (Zensus 2011, 83,430), divided by the private-household population. Thousands, table 12211-53.",
      unadjusted_pct: point.ethnic_european_founding_pct,
      after_unknown_origin_pct: round2(afterUnknown),
      working_pct: round2(afterJewish),
      unknown_origin_thousands: unknown,
      ethnic_jewish_thousands: JEWISH_THOUSANDS,
      displayed_about_pct: Math.round(afterJewish)
    };
  }

  function displayedShare(point) {
    const adj = point && (point.working_estimate || adjust(point));
    if (adj && adj.working_pct != null) return adj.working_pct;
    return point && point.ethnic_european_founding_pct != null ? Number(point.ethnic_european_founding_pct) : null;
  }

  function alternative1933() {
    const european = BASELINE_EUROPEAN - JEWISH_1933;
    const unrounded = european / BASELINE_TOTAL * 100;
    return {
      jewish_by_religion: JEWISH_1933,
      official: true,
      share_unrounded_pct: unrounded,
      share_pct: round1(unrounded),
      source: "Statistisches Jahrbuch für das Deutsche Reich 1937, table 12: Deutsches Reich ohne Saarland, Glaubensjuden 499,682 at the 16 June 1933 census (Statistik des Deutschen Reichs, Band 451)."
    };
  }

  function headline() {
    const alt = alternative1933();
    const latest = 86.03;
    return {
      first_year: 1933,
      latest_year: 2024,
      first_share: BASELINE_SHARE,
      latest_share: latest,
      points: round2(BASELINE_SHARE - latest),
      alternative_share: alt.share_pct,
      alternative_points: round2(alt.share_pct - latest),
      jewish_1933: JEWISH_1933,
      alternative: alt
    };
  }

  return {
    JEWISH_THOUSANDS: JEWISH_THOUSANDS,
    JEWISH_COUNT: JEWISH_COUNT,
    JEWISH_1933: JEWISH_1933,
    sameInputs: sameInputs,
    adjust: adjust,
    displayedShare: displayedShare,
    alternative1933: alternative1933,
    headline: headline
  };
});
