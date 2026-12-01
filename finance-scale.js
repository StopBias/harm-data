// Shared log-symmetric purple-to-blue Finances bias scale.
// Title: "Antiwhite bias in ethnocultural funding".
// Purple (#8B2FC9) = Antiwhite = Ethnic European funded less (L > 0).
// Blue (#2563EB) = Antinonwhite = Ethnic European funded more (L < 0).
// Mid grey = parity (1:1). Pending grey = no data.
// L = log2(other / european). Ends saturate at ±4× (L = ±2).
// Opposite purple meaning from the Media scale. Do not reuse Media cyan.
// Do not define a second copy of these constants elsewhere.
(function (root) {
  "use strict";

  const FINANCE_PENDING_COLOR = "#e6e8eb";
  const FINANCE_ANTIWHITE = "#8B2FC9";
  const FINANCE_ANTINONWHITE = "#2563EB";
  const FINANCE_MID = "#f7f7f7";
  const FINANCE_SCALE = [
    [-2, [0x25, 0x63, 0xeb]],
    [-4 / 3, [0x6b, 0x8f, 0xec]],
    [-2 / 3, [0xa8, 0xc2, 0xf5]],
    [0, [0xf7, 0xf7, 0xf7]],
    [2 / 3, [0xd0, 0xa8, 0xeb]],
    [4 / 3, [0xa8, 0x5e, 0xd9]],
    [2, [0x8b, 0x2f, 0xc9]]
  ];

  function rgbHex(c) {
    return "#" + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  }

  function colorForL(L) {
    if (L == null || !isFinite(L)) return FINANCE_PENDING_COLOR;
    if (L <= FINANCE_SCALE[0][0]) return rgbHex(FINANCE_SCALE[0][1]);
    const last = FINANCE_SCALE[FINANCE_SCALE.length - 1];
    if (L >= last[0]) return rgbHex(last[1]);
    for (let i = 1; i < FINANCE_SCALE.length; i++) {
      if (L <= FINANCE_SCALE[i][0]) {
        const [L0, c0] = FINANCE_SCALE[i - 1];
        const [L1, c1] = FINANCE_SCALE[i];
        const t = (L - L0) / (L1 - L0);
        return rgbHex(c0.map((v, j) => v + (c1[j] - v) * t));
      }
    }
    return FINANCE_PENDING_COLOR;
  }

  // European receives less → L > 0 → purple (antiwhite).
  // European receives more → L < 0 → blue (antinonwhite).
  // 1:1 is L = 0 (midpoint). Ends saturate at ±4× (L = ±2).
  function leanL(europeanValue, otherValue) {
    const e = Number(europeanValue);
    const o = Number(otherValue);
    if (e > 0 && o > 0) return Math.log2(o / e);
    if (e > 0 && o === 0) return -2;
    if (o > 0 && e === 0) return 2;
    return 0;
  }

  // Purple (Antiwhite, L > 0) is on the left; blue (Antinonwhite, L < 0) on the right.
  function markerLeftPercent(L) {
    if (L == null || !isFinite(Number(L))) return null;
    const t = Math.max(0, Math.min(1, (2 - Number(L)) / 4));
    return t * 100;
  }

  function barCssGradient() {
    return "linear-gradient(to right, #8B2FC9, #A85ED9, #D0A8EB, #f7f7f7, #A8C2F5, #6B8FEC, #2563EB)";
  }

  const api = {
    FINANCE_PENDING_COLOR,
    FINANCE_ANTIWHITE,
    FINANCE_ANTINONWHITE,
    FINANCE_MID,
    FINANCE_SCALE,
    colorForL,
    leanL,
    markerLeftPercent,
    barCssGradient
  };

  root.HarmFinanceScale = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
