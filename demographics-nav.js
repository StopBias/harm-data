// Country-detail navigation for the Demographics tab.
// A click selects the country, writes #demographics/ISO, and scrolls the
// detail panel so its heading sits below any sticky or fixed header.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.HarmDemographicsNav = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function hashFor(iso) {
    return "#demographics/" + encodeURIComponent(String(iso || ""));
  }

  function isoFromHash(hash) {
    const m = /^#demographics\/([^/?#]+)/.exec(String(hash || ""));
    return m ? decodeURIComponent(m[1]) : null;
  }

  // panelTop is the panel's viewport top. scrollY is the current window scroll.
  // sticky is the combined height of sticky/fixed bars that cover the top.
  function scrollPlan(metrics) {
    const m = metrics || {};
    const sticky = Number(m.sticky) || 0;
    const top = (Number(m.panelTop) || 0) + (Number(m.scrollY) || 0) - sticky - 8;
    return {
      top: Math.max(0, top),
      behavior: "smooth",
      focus: "h3",
      panelId: "dv-selected"
    };
  }

  return { hashFor: hashFor, isoFromHash: isoFromHash, scrollPlan: scrollPlan };
});
