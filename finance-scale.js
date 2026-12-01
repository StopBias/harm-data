// Finances bias scale. Same stops as the Media scale (media-scale.js):
// purple #a455fe = Antinonwhite = Ethnic European funded more (L < 0),
// cyan #0cc0df = Antiwhite = Ethnic European funded less (L > 0).
// Title: "Antiwhite funding bias index".
// L = log2(other / european). Ends saturate at ±4× (L = ±2).
// Parity grey and the no-data grey stay as they were.
// Group swatches are separate: Ethnic European uses the cyan end;
// Ethnic Jewish uses the purple end; other non-European groups use
// shades around that purple.
(function (root) {
  "use strict";

  const Media = root.HarmMediaScale || (typeof require !== "undefined" ? require("./media-scale.js") : null);

  const FINANCE_PENDING_COLOR = "#e6e8eb";
  const FINANCE_ANTINONWHITE = Media.MEDIA_ANTINONWHITE;
  const FINANCE_ANTIWHITE = Media.MEDIA_ANTIWHITE;
  const FINANCE_MID = Media.MEDIA_MID;
  const FINANCE_SCALE = Media.MEDIA_SCALE;

  function colorForL(L) {
    if (L == null || !isFinite(L)) return FINANCE_PENDING_COLOR;
    return Media.colorForL(L);
  }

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

  // Purple (Antinonwhite, L < 0) is on the left; cyan (Antiwhite, L > 0) on the right.
  function markerLeftPercent(L) {
    if (L == null || !isFinite(Number(L))) return null;
    const t = Math.max(0, Math.min(1, (Number(L) + 2) / 4));
    return t * 100;
  }

  function barCssGradient() {
    const stops = FINANCE_SCALE.map(stop => colorForL(stop[0]));
    return "linear-gradient(to right, " + stops.join(", ") + ")";
  }

  // Uppercase so stored swatches match the data files. The digits are Media's.
  function hex(value) {
    return String(value).toUpperCase();
  }

  // Shades around the Media purple end. #C68DFD and #E1C2FB are Media's
  // intermediate purple stops. #8A3FE0 is darker than the end; the rest
  // step between those so groups that share a chart stay distinct.
  const FINANCE_GROUP_COLORS = {
    european: hex(FINANCE_ANTIWHITE),
    jewish: hex(FINANCE_ANTINONWHITE),
    muslim: "#B57AFC",
    african: hex(colorForL(-4 / 3)),
    chinese: "#8A3FE0",
    japanese: hex(colorForL(-2 / 3)),
    "south-asian-hindu-sikh": "#9A4EF0",
    roma: "#EBD6FE",
    "roma-classification-problem": "#EBD6FE",
    armenian: "#6E28C8",
    "armenian-classification-problem": "#6E28C8",
    "irish-traveller": "#D4A6FC",
    mixed: "#C9A0F8",
    identity_advocacy: "#B57AFC"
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
    if (key === "european") return FINANCE_GROUP_COLORS.european;
    if (FINANCE_GROUP_COLORS[key]) return FINANCE_GROUP_COLORS[key];
    return FINANCE_GROUP_COLORS.jewish;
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
