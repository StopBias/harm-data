// Colour bands for the Regional UN-estimates dissimilarity index D.
// Values are rounded to 1 decimal, the same as the table shows, then cut.
//   [0, 0.1)     #1b5e20
//   [0.1, 0.25)  #2e7d32
//   [0.25, 0.5)  #4caf50
//   [0.5, 1)     #fdd835
//   [1, 2)       #fb8c00
//   [2, 100]     #c62828  (includes exactly 2)
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.HarmRegionalScale = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const BANDS = [
    { id: "g0", from: 0, to: 0.1, color: "#1b5e20", label: "0" },
    { id: "g1", from: 0.1, to: 0.25, color: "#2e7d32", label: "0.1" },
    { id: "g2", from: 0.25, to: 0.5, color: "#4caf50", label: "0.25" },
    { id: "y", from: 0.5, to: 1, color: "#fdd835", label: "0.5" },
    { id: "o", from: 1, to: 2, color: "#fb8c00", label: "1" },
    { id: "r", from: 2, to: 100, color: "#c62828", label: "2", openEnded: true }
  ];

  const FLAGGED_REGION = "Central Asia & Caucasus";

  function roundDisplayed(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return null;
    const r = Math.round(n * 10) / 10;
    return r === 0 ? 0 : r;
  }

  function bandForD(value) {
    const v = roundDisplayed(value);
    if (v == null || v < 0) return null;
    if (v < 0.1) return BANDS[0];
    if (v < 0.25) return BANDS[1];
    if (v < 0.5) return BANDS[2];
    if (v < 1) return BANDS[3];
    if (v < 2) return BANDS[4];
    return BANDS[5];
  }

  function colorForD(value) {
    const band = bandForD(value);
    return band ? band.color : null;
  }

  function isFlaggedRegion(name) {
    return String(name || "") === FLAGGED_REGION;
  }

  return {
    BANDS: BANDS,
    FLAGGED_REGION: FLAGGED_REGION,
    roundDisplayed: roundDisplayed,
    bandForD: bandForD,
    colorForD: colorForD,
    isFlaggedRegion: isFlaggedRegion
  };
});
