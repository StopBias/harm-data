// Shared log-symmetric purple-to-blue Finances bias scale.
// Title: "Antiwhite funding bias index".
// Matches the Media tab's direction: purple = Antinonwhite, blue = Antiwhite
// (blue stands in for Media cyan). Mid grey = parity (1:1). Pending grey = no data.
// Purple (#8B2FC9) = Antinonwhite = Ethnic European funded more (L < 0).
// Blue (#2563EB) = Antiwhite = Ethnic European funded less (L > 0).
// L = log2(other / european). Ends saturate at ±4× (L = ±2).
// Do not reuse Media cyan. Do not define a second copy of these constants elsewhere.
(function (root) {
  "use strict";

  const FINANCE_PENDING_COLOR = "#e6e8eb";
  const FINANCE_ANTINONWHITE = "#8B2FC9";
  const FINANCE_ANTIWHITE = "#2563EB";
  const FINANCE_MID = "#f7f7f7";
  const FINANCE_SCALE = [
    [-2, [0x8b, 0x2f, 0xc9]],
    [-4 / 3, [0xa8, 0x5e, 0xd9]],
    [-2 / 3, [0xd0, 0xa8, 0xeb]],
    [0, [0xf7, 0xf7, 0xf7]],
    [2 / 3, [0xa8, 0xc2, 0xf5]],
    [4 / 3, [0x6b, 0x8f, 0xec]],
    [2, [0x25, 0x63, 0xeb]]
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

  // European receives less → L > 0 → blue (antiwhite).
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

  // Purple (Antinonwhite, L < 0) is on the left; blue (Antiwhite, L > 0) on the right.
  function markerLeftPercent(L) {
    if (L == null || !isFinite(Number(L))) return null;
    const t = Math.max(0, Math.min(1, (Number(L) + 2) / 4));
    return t * 100;
  }

  function barCssGradient() {
    return "linear-gradient(to right, #8B2FC9, #A85ED9, #D0A8EB, #f7f7f7, #A8C2F5, #6B8FEC, #2563EB)";
  }


  // Group colours for pies, tables, bars and legends.
  // Blue marks the antiwhite / Ethnic European side; purple marks
  // antinonwhite / non-European sides. When several non-European
  // groups share a chart, shades of the scale purple are used.
  const FINANCE_GROUP_COLORS = {
    european: FINANCE_ANTIWHITE,          // #2563EB
    jewish: FINANCE_ANTINONWHITE,         // #8B2FC9
    muslim: "#C084E0",
    african: "#A85ED9",
    chinese: "#6D28D9",
    japanese: "#D0A8EB",
    "south-asian-hindu-sikh": "#9D4EDD",
    roma: "#E9D5FF",
    "roma-classification-problem": "#E9D5FF",
    armenian: "#7E22CE",
    "armenian-classification-problem": "#7E22CE",
    "irish-traveller": "#B56CF0",
    mixed: "#D8B4FE",
    identity_advocacy: "#C084E0"
  };

  function groupKey(id) {
    const raw = String(id == null ? "" : id).toLowerCase();
    if (!raw) return "";
    if (raw === "european" || raw.startsWith("european") || raw.startsWith("heritage_")) return "european";
    if (raw.startsWith("jewish") || raw.startsWith("jfna")) return "jewish";
    if (FINANCE_GROUP_COLORS[raw]) return raw;
    if (raw.indexOf("south-asian") !== -1 || raw.indexOf("south_asian") !== -1) return "south-asian-hindu-sikh";
    if (raw.indexOf("irish") !== -1) return "irish-traveller";
    if (raw.indexOf("roma") !== -1) return "roma";
    if (raw.indexOf("armenian") !== -1) return "armenian";
    if (raw.indexOf("muslim") !== -1) return "muslim";
    if (raw.indexOf("african") !== -1) return "african";
    if (raw.indexOf("chinese") !== -1) return "chinese";
    if (raw.indexOf("japanese") !== -1) return "japanese";
    return raw;
  }

  function colorForGroup(id) {
    const key = groupKey(id);
    if (key === "european") return FINANCE_ANTIWHITE;
    if (FINANCE_GROUP_COLORS[key]) return FINANCE_GROUP_COLORS[key];
    return FINANCE_ANTINONWHITE;
  }

  const api = {
    FINANCE_PENDING_COLOR,
    FINANCE_ANTIWHITE,
    FINANCE_ANTINONWHITE,
    FINANCE_MID,
    FINANCE_SCALE,
    FINANCE_GROUP_COLORS,
    colorForL,
    leanL,
    markerLeftPercent,
    barCssGradient,
    groupKey,
    colorForGroup
  };

  root.HarmFinanceScale = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
