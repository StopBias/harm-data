// One locale-aware number formatter for every tab.
// Integers and amounts use thousands grouping. Decimals keep the precision
// the caller already chose and only swap the decimal mark. Years stay plain.
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.HarmNumberFormat = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  const LOCALE_TAGS = {
    en: "en-US", de: "de-DE", es: "es-ES", fr: "fr-FR", it: "it-IT",
    pt: "pt-PT", ru: "ru-RU", uk: "uk-UA", pl: "pl-PL", hu: "hu-HU", sv: "sv-SE"
  };

  function localeTag(locale) {
    if (locale == null || locale === "") {
      if (typeof window !== "undefined") {
        if (typeof window.currentLocale === "function") return localeTag(window.currentLocale());
        if (typeof window.currentLocale === "string" && window.currentLocale) return localeTag(window.currentLocale);
        const lang = document.documentElement && document.documentElement.lang;
        if (lang && LOCALE_TAGS[String(lang).slice(0, 2)]) return LOCALE_TAGS[String(lang).slice(0, 2)];
      }
      return "en-US";
    }
    const s = String(locale);
    if (LOCALE_TAGS[s]) return LOCALE_TAGS[s];
    return s;
  }

  // options are Intl.NumberFormat options. Grouping stays on.
  function formatNumber(value, locale, options) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "";
    const opts = Object.assign({ useGrouping: true }, options || {});
    return new Intl.NumberFormat(localeTag(locale), opts).format(n);
  }

  function formatMoney(value, locale, currency, fractionDigits) {
    const d = fractionDigits == null ? 0 : fractionDigits;
    return formatNumber(value, locale, {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  // Calendar years, EINs, and codes are not quantities. Do not group them.
  function formatYear(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return "";
    return String(Math.round(n));
  }

  // Four or more digits in a row. A four-digit year (1000–2099) is not a hit.
  function ungroupedRuns(text) {
    const s = String(text == null ? "" : text);
    const out = [];
    const re = /\d{4,}/g;
    let m;
    while ((m = re.exec(s))) {
      const num = m[0];
      const year = Number(num);
      if (num.length === 4 && year >= 1000 && year <= 2099) continue;
      out.push(num);
    }
    return out;
  }

  return { LOCALE_TAGS, localeTag, formatNumber, formatMoney, formatYear, ungroupedRuns };
});
