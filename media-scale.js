// Shared log-symmetric purple-to-cyan Media bias scale.
// Antinonwhite end is #a455fe. Antiwhite end is #0cc0df.
// L = log2(index). Ends at ±4× (L = ±2), matching the legend bar.
// Do not define a second copy of these constants elsewhere.
(function (root) {
  "use strict";

  const MEDIA_PENDING_COLOR = "#e6e8eb";
  const MEDIA_DRAFT_COLOR = "#c5c9cc";
  const MEDIA_ANTINONWHITE = "#a455fe";
  const MEDIA_ANTIWHITE = "#0cc0df";
  const MEDIA_MID = "#f7f7f7";
  const MEDIA_SCALE = [
    [-2, [0xa4, 0x55, 0xfe]],
    [-4 / 3, [0xc6, 0x8d, 0xfd]],
    [-2 / 3, [0xe1, 0xc2, 0xfb]],
    [0, [0xf7, 0xf7, 0xf7]],
    [2 / 3, [0xa9, 0xe5, 0xef]],
    [4 / 3, [0x5a, 0xd2, 0xe7]],
    [2, [0x0c, 0xc0, 0xdf]]
  ];

  function rgbHex(c) {
    return "#" + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  }

  function colorForL(L) {
    if (L == null || !isFinite(L)) return MEDIA_PENDING_COLOR;
    if (L <= MEDIA_SCALE[0][0]) return rgbHex(MEDIA_SCALE[0][1]);
    const last = MEDIA_SCALE[MEDIA_SCALE.length - 1];
    if (L >= last[0]) return rgbHex(last[1]);
    for (let i = 1; i < MEDIA_SCALE.length; i++) {
      if (L <= MEDIA_SCALE[i][0]) {
        const [L0, c0] = MEDIA_SCALE[i - 1];
        const [L1, c1] = MEDIA_SCALE[i];
        const t = (L - L0) / (L1 - L0);
        return rgbHex(c0.map((v, j) => v + (c1[j] - v) * t));
      }
    }
    return MEDIA_PENDING_COLOR;
  }

  // L from an Ethnic European comparison: other / european.
  // European receives less → L > 0 → cyan (antiwhite).
  // European receives more → L < 0 → purple (antinonwhite).
  // 1:1 is L = 0 (midpoint). Ends saturate at ±4× (L = ±2).
  function leanL(europeanValue, otherValue) {
    const e = Number(europeanValue);
    const o = Number(otherValue);
    if (e > 0 && o > 0) return Math.log2(o / e);
    if (e > 0 && o === 0) return -2;
    if (o > 0 && e === 0) return 2;
    return 0;
  }

  function markerLeftPercent(L) {
    if (L == null || !isFinite(Number(L))) return null;
    const t = Math.max(0, Math.min(1, (Number(L) + 2) / 4));
    return t * 100;
  }

  const api = {
    MEDIA_PENDING_COLOR,
    MEDIA_DRAFT_COLOR,
    MEDIA_ANTINONWHITE,
    MEDIA_ANTIWHITE,
    MEDIA_MID,
    MEDIA_SCALE,
    colorForL,
    leanL,
    markerLeftPercent
  };

  root.HarmMediaScale = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
