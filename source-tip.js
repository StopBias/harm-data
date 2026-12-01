// Tooltip text for a founding-share figure: the number, the year, and the
// recorded source with its type. Source wording comes from the data file.
// A point with no source says so; nothing is filled in.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.HarmSourceTip = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const FALLBACK = {
    official_census: "official",
    official_survey: "official survey",
    un_estimate: "UN DESA migrant-stock estimate",
    community_register: "community register",
    demographer_estimate: "demographer estimate",
    not_recorded: "source not recorded"
  };

  function inferType(text, explicit) {
    if (explicit && FALLBACK[explicit]) return explicit;
    const s = String(text || "");
    if (!s.trim()) return "not_recorded";
    if (/mikrozensus/i.test(s)) return "official_survey";
    if (/ZWST|Mitgliederstatistik/i.test(s)) return "community_register";
    if (/DellaPergola|AJYB/i.test(s)) return "demographer_estimate";
    if (/UN DESA|International Migrant Stock|migrant-stock|migrant stock/i.test(s)) return "un_estimate";
    if (/census|zensus|volksz|recensement|censo|перепис/i.test(s)) return "official_census";
    if (/survey|erhebung|enquête/i.test(s)) return "official_survey";
    return "";
  }

  function describe(part, label) {
    const p = part || {};
    const bits = [];
    if (p.figure != null && p.figure !== "") bits.push(String(p.figure));
    if (p.year != null && p.year !== "") bits.push(String(p.year));
    const source = p.source == null ? "" : String(p.source).trim();
    const type = inferType(source, p.sourceType);
    const name = typeof label === "function" ? label(type) : null;
    const typeLabel = type ? ((name && name !== type && name.indexOf("source_type_") !== 0) ? name : FALLBACK[type]) : "";
    if (!source || type === "not_recorded") {
      bits.push((typeof label === "function" && label("not_recorded")) || FALLBACK.not_recorded);
    } else if (!typeLabel || (type === "un_estimate" && /UN DESA/i.test(source))) {
      bits.push(source);
    } else {
      bits.push(source + " (" + typeLabel + ")");
    }
    return bits.join(" · ");
  }

  function span(text) {
    const body = String(text || "");
    return `<span class="term-def" tabindex="0" role="button" data-tip="${body.replace(/"/g, "&quot;")}" title="${body.replace(/"/g, "&quot;")}" aria-describedby="term-tip">${body}</span>`;
  }

  return { FALLBACK: FALLBACK, inferType: inferType, describe: describe, span: span };
});
