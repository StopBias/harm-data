// Finances bias scale. Same stops as the Media scale (media-scale.js):
// purple #a455fe = Antinonwhite = Ethnic European funded more (L < 0),
// cyan #0cc0df = Antiwhite = Ethnic European funded less (L > 0).
// Title: "Antiwhite funding bias index".
// L = log2(other / european). Ends saturate at ±4× (L = ±2).
// Parity grey and the no-data grey stay as they were.
// Group swatches are separate from this scale. Ethnic European is white.
// Ethnic Jewish is taupe #BCAD9F. Other non-European groups use warmer
// and cooler steps of that same taupe so a shared chart stays readable.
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

  // Warm taupe family around #BCAD9F (hue about 29°). Lightness steps keep
  // groups that share a pie distinct. None of these are the scale cyan or purple.
  const FINANCE_GROUP_COLORS = {
    european: "#FFFFFF",
    jewish: "#BCAD9F",
    muslim: "#7D6A57",
    african: "#A99785",
    chinese: "#927C67",
    japanese: "#CFC3B8",
    "south-asian-hindu-sikh": "#DDD4CB",
    roma: "#E6DDD4",
    "roma-classification-problem": "#E6DDD4",
    armenian: "#6A5848",
    "armenian-classification-problem": "#6A5848",
    "irish-traveller": "#B7A690",
    mixed: "#C4B6A8",
    identity_advocacy: "#8C7968"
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

  // Comparison roles are a property of the two groups, never of the Group A /
  // Group B selector slot.
  //
  // 1. If one group is Ethnic European (id "european", "european_*" or
  //    "heritage_*"), it always takes the European role: white #FFFFFF in
  //    pies, bars and legends, and the cyan #0CC0DF side of the bias scale.
  //    Being funded less moves the thermometer toward that cyan Antiwhite end.
  //    The other group takes the non-European role: taupe #BCAD9F, and the
  //    purple #A455FE Antinonwhite end. Extra non-European groups that share
  //    a chart keep the nearby taupe shades from colorForGroup.
  // 2. If neither group is Ethnic European, the stand-in for the European
  //    role is the group whose id sorts first, case-insensitive. The other
  //    takes the non-European role. The same pair always assigns the same
  //    roles, whichever selector order the caller used. Thermometer ends then
  //    use the group names ("favours …"), not Antiwhite / Antinonwhite.
  //    The scale colours stay cyan and purple.
  const ROLE_EUROPEAN_COLOR = "#FFFFFF";
  const ROLE_NON_EUROPEAN_COLOR = "#BCAD9F";

  function isEuropeanGroupId(id) {
    const raw = String(id == null ? "" : id).toLowerCase();
    if (!raw || raw === "all") return false;
    return raw === "european" || raw.startsWith("european_") || raw.startsWith("heritage_");
  }

  function assignComparisonRoles(groupA, groupB) {
    const a = groupA || { id: "", label: "" };
    const b = groupB || { id: "", label: "" };
    const aEuro = isEuropeanGroupId(a.id);
    const bEuro = isEuropeanGroupId(b.id);
    let europeanRole;
    let nonEuropeanRole;
    let namedEnds;
    if (aEuro !== bEuro) {
      europeanRole = aEuro ? a : b;
      nonEuropeanRole = aEuro ? b : a;
      namedEnds = false;
    } else {
      const ak = String(a.id || "").toLowerCase();
      const bk = String(b.id || "").toLowerCase();
      if (ak <= bk) {
        europeanRole = a;
        nonEuropeanRole = b;
      } else {
        europeanRole = b;
        nonEuropeanRole = a;
      }
      namedEnds = !aEuro;
    }
    return {
      europeanRole: europeanRole,
      nonEuropeanRole: nonEuropeanRole,
      namedEnds: namedEnds,
      europeanColor: ROLE_EUROPEAN_COLOR,
      nonEuropeanColor: ROLE_NON_EUROPEAN_COLOR
    };
  }

  function roleColorFor(group, roles) {
    if (!roles || !group) return null;
    const id = String(group.id || "");
    if (id && roles.europeanRole && id === String(roles.europeanRole.id || "")) return roles.europeanColor;
    return roles.nonEuropeanColor;
  }

  function thermometerEndLabels(roles, translate) {
    const tr = typeof translate === "function" ? translate : function (_k, fb) { return fb || ""; };
    if (!roles || !roles.namedEnds) return { namedEnds: false, minus: null, plus: null };
    const favours = (label) => {
      let s = tr("cmp_favours", "favours {group}", { group: label });
      if (s.indexOf("{group}") !== -1) s = s.split("{group}").join(label == null ? "" : String(label));
      return s;
    };
    const euroName = (roles.europeanRole && (roles.europeanRole.label || roles.europeanRole.id)) || "";
    const otherName = (roles.nonEuropeanRole && (roles.nonEuropeanRole.label || roles.nonEuropeanRole.id)) || "";
    return {
      namedEnds: true,
      minus: favours(euroName),
      plus: favours(otherName)
    };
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
    colorForGroup,
    isEuropeanGroupId,
    assignComparisonRoles,
    roleColorFor,
    thermometerEndLabels,
    ROLE_EUROPEAN_COLOR,
    ROLE_NON_EUROPEAN_COLOR
  };

  root.HarmFinanceScale = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
