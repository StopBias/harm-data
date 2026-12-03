// Municipal finances view (under the Finances tab).
// Reads data/municipal_finances.json. User-facing chrome lives in
// i18n/*.json under municipal_finances.* (the Finances sub-buttons are
// finances.sub_regional and finances.sub_municipalities).
// Every figure comes from the data file. A class with no sourced
// organizations is shown as empty, never as a typed zero.
(function (root) {
  "use strict";

  const Cmp = root.HarmFinanceComparator || (typeof require !== "undefined" ? require("./finance-comparator.js") : null);
  const DATA_URL = "data/municipal_finances.json";
  const HASH_BASE = "#finances/municipalities";

  // Who-gets-more colours come from the Finances scale, which uses Media's stops.
  // Cyan / Antiwhite = Ethnic European funded less; purple / Antinonwhite = funded more.
  const financeScale = root.HarmFinanceScale || (typeof require !== "undefined" ? require("./finance-scale.js") : null);
  const CITY_HIGHER_COLORS = {
    ethnicEuropeanHigher: (financeScale && financeScale.FINANCE_ANTINONWHITE) || "#a455fe",
    nonEuropeanHigher: (financeScale && financeScale.FINANCE_ANTIWHITE) || "#0cc0df"
  };

  function groupColor(id, fallback) {
    if (financeScale && typeof financeScale.colorForGroup === "function") return financeScale.colorForGroup(id);
    return fallback || (financeScale && financeScale.FINANCE_ANTINONWHITE) || "#a455fe";
  }
  const CITY_HIGHER_NEUTRAL = (financeScale && financeScale.FINANCE_PENDING_COLOR) || "#e6e8eb";
  const CITY_HIGHER_MID = (financeScale && financeScale.FINANCE_MID) || "#f7f7f7";

  function cityHigherKind(result) {
    if (!result) return "no-data";
    if (result.mapStatus === "no-data") return "no-data";
    if (result.mapStatus === "zero") return "zero";
    if (result.mapStatus === "no-per-person" || result.mapStatus === "currency") return "no-per-person";
    if (result.thermoApplies && result.thermoL != null && isFinite(Number(result.thermoL))) {
      const L = Number(result.thermoL);
      if (L === 0) return "equal";
      return L > 0 ? "nonEuropeanHigher" : "ethnicEuropeanHigher";
    }
    const a = result.aGroup, b = result.bGroup;
    if (!a || !b) return "no-data";
    if (a.currency && b.currency && a.currency !== b.currency) return "no-per-person";
    const roles = financeScale && typeof financeScale.assignComparisonRoles === "function"
      ? financeScale.assignComparisonRoles(a, b) : null;
    const euroIsA = roles && roles.europeanRole && String(roles.europeanRole.id) === String(a.id);
    const usePc = a.per_person != null && isFinite(Number(a.per_person))
      && b.per_person != null && isFinite(Number(b.per_person));
    if (!usePc) return "no-per-person";
    const eur = euroIsA ? Number(a.per_person) : Number(b.per_person);
    const other = euroIsA ? Number(b.per_person) : Number(a.per_person);
    if (!isFinite(eur) || !isFinite(other)) return "no-per-person";
    if (eur === other) return "equal";
    return eur > other ? "ethnicEuropeanHigher" : "nonEuropeanHigher";
  }

  function cityHigherColor(kind) {
    if (kind === "ethnicEuropeanHigher") return CITY_HIGHER_COLORS.ethnicEuropeanHigher;
    if (kind === "nonEuropeanHigher") return CITY_HIGHER_COLORS.nonEuropeanHigher;
    if (kind === "equal") return CITY_HIGHER_MID;
    if (kind === "zero") return "#5c6b7a";
    if (kind === "no-per-person") return CITY_HIGHER_NEUTRAL;
    return CITY_HIGHER_NEUTRAL;
  }

  const CITY_HIGHER_LABELS = {
    ethnicEuropeanHigher: "Antinonwhite",
    nonEuropeanHigher: "Antiwhite",
    "no-european": "Thermometer applies to comparisons with Ethnic European.",
    zero: "Both 0",
    equal: "Parity",
    "no-data": "No data",
    "no-per-person": "No per-person data"
  };
  const CITY_HIGHER_I18N = {
    ethnicEuropeanHigher: "higher_european",
    nonEuropeanHigher: "higher_non_european",
    "no-european": "higher_no_european",
    "no-per-person": "map_no_per_person"
  };

  function cityHigherLabel(kind) {
    const fallback = CITY_HIGHER_LABELS[kind] || CITY_HIGHER_LABELS["no-data"];
    const key = CITY_HIGHER_I18N[kind];
    const tr = (typeof window !== "undefined" && window.t) ? window.t : null;
    if (tr && key) {
      const s = tr("municipal_finances." + key);
      if (s && s !== "municipal_finances." + key && s !== key) return s;
      const fin = tr("finances." + key);
      if (fin && fin !== "finances." + key && fin !== key) return fin;
    }
    return fallback;
  }

  function cityHigherEscape(v) {
    return String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }

  // Swatch is never shown without its text label.
  function cityHigherChip(kind) {
    const color = cityHigherColor(kind);
    const label = cityHigherLabel(kind);
    return `<span class="mf-higher-chip"><span class="fv-map-swatch" style="background:${cityHigherEscape(color)}" aria-hidden="true"></span><span>${cityHigherEscape(label)}</span></span>`;
  }


  function byId(list, id) {
    if (!Array.isArray(list)) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function cities(data) {
    return (data && Array.isArray(data.cities)) ? data.cities : [];
  }

  function defaultCity(data) {
    const list = cities(data);
    return byId(list, data && data.default_city) || list[0] || null;
  }

  function sectionFromHash(hash) {
    const raw = String(hash || "").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean);
    if (parts[0] === "finances" && parts[1] === "municipalities") return "municipalities";
    if (parts[0] === "finances") return "regional";
    return null;
  }

  function cityFromHash(data, hash) {
    const raw = String(hash || "").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean);
    const list = cities(data);
    if (parts[0] === "finances" && parts[1] === "municipalities" && parts[2]) {
      const found = byId(list, decodeURIComponent(parts[2]));
      if (found) return found;
    }
    return defaultCity(data);
  }

  function hashForCity(data, city) {
    const def = defaultCity(data);
    if (!city || !city.id || (def && city.id === def.id)) return HASH_BASE;
    return HASH_BASE + "/" + encodeURIComponent(city.id);
  }

  function sideOf(city, id) {
    return byId((city && city.sides) || [], id);
  }

  function classOf(city, id) {
    return byId((city && city.classes) || [], id);
  }

  function hasSourcedAmount(amount) {
    return amount != null && amount !== "" && isFinite(Number(amount));
  }

  function classCell(city, sideId, classId) {
    const block = city && city.totals && city.totals.by_side_class
      && city.totals.by_side_class[sideId]
      && city.totals.by_side_class[sideId][classId];
    if (!block) {
      return { empty: true, total: null, org_count: 0, per_person: null };
    }
    const count = block.org_count == null ? 0 : Number(block.org_count);
    const empty = !count;
    return {
      empty: empty,
      total: empty ? null : block.total,
      org_count: count,
      per_person: empty ? null : block.per_person
    };
  }

  function sideTotal(city, sideId) {
    return city && city.totals && city.totals.by_side && city.totals.by_side[sideId] || null;
  }

  function filterCities(list, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return (list || []).slice();
    return (list || []).filter(c => {
      const bits = [c.id, c.label, c.country, c.geography];
      return bits.some(v => v && String(v).toLowerCase().indexOf(q) !== -1);
    });
  }

  function countryOf(city) {
    return (city && city.country) ? String(city.country) : "";
  }

  function countriesOf(data) {
    const seen = {};
    const list = [];
    cities(data).forEach(c => {
      const name = countryOf(c);
      if (!name || seen[name]) return;
      seen[name] = true;
      list.push({ id: name, label: name });
    });
    list.sort((a, b) => a.label.localeCompare(b.label));
    return list;
  }

  function citiesInCountry(data, country) {
    return cities(data).filter(c => countryOf(c) === country)
      .slice()
      .sort((a, b) => {
        const ao = a.list_order, bo = b.list_order;
        const aHas = ao != null && isFinite(Number(ao));
        const bHas = bo != null && isFinite(Number(bo));
        if (aHas && bHas && Number(ao) !== Number(bo)) return Number(ao) - Number(bo);
        if (aHas && !bHas) return -1;
        if (!aHas && bHas) return 1;
        return String(a.label || a.id).localeCompare(String(b.label || b.id));
      });
  }

  function cityFeatures(data, pair) {
    const p = (Cmp && (pair || Cmp.getPair())) || { a: "jewish", b: "european" };
    const features = cities(data).filter(c =>
      c && c.id && c.lat != null && c.lon != null && isFinite(Number(c.lat)) && isFinite(Number(c.lon))
    ).map(c => {
      const result = Cmp ? Cmp.compareEntity(c, p.a, p.b) : null;
      const kind = cityHigherKind(result);
      const higherColor = cityHigherColor(kind);
      const higherLabel = cityHigherLabel(kind);
      const baseTip = result && Cmp
        ? Cmp.tooltipText(result, c.label || c.id)
        : (c.label || c.id);
      const pooled = result && result.perCapitaBasis === "pooled"
        ? (result.perCapitaBasisNote || "Per person, using groups with official population figures")
        : "";
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [Number(c.lon), Number(c.lat)] },
        properties: {
          id: c.id,
          name: c.label || c.id,
          country: countryOf(c),
          compareStatus: result ? result.mapStatus : "",
          compareColor: higherColor,
          compareHigher: kind,
          compareTooltip: (baseTip ? baseTip + " — " : "") + higherLabel + (pooled ? " — " + pooled : "")
        }
      };
    });
    return { type: "FeatureCollection", features: features };
  }

  function hashForCitySlug(slug) {
    if (!slug) return HASH_BASE;
    return HASH_BASE + "/" + encodeURIComponent(slug);
  }

  function pieSlices(city, kind) {
    // kind: "total" uses totals.by_side.total; "per_person" uses per_person.
    // Empty sides are omitted. Amounts come only from the published totals.
    const sides = (city && city.sides) || [];
    const slices = [];
    sides.forEach(side => {
      const tot = sideTotal(city, side.id);
      if (!tot) return;
      const amount = kind === "per_person" ? tot.per_person : tot.total;
      if (!hasSourcedAmount(amount) || Number(amount) <= 0) return;
      slices.push({
        id: side.id,
        amount: Number(amount),
        color: groupColor(side.id, side.color),
        label: (Cmp ? Cmp.normalizeAfricanLabel(side.id, side.label) : side.label)
      });
    });
    if (slices.length === 2 && financeScale && typeof financeScale.assignComparisonRoles === "function") {
      const roles = financeScale.assignComparisonRoles(slices[0], slices[1]);
      slices.forEach(s => { s.color = financeScale.roleColorFor(s, roles); });
    }
    return slices;
  }

  function slicePercents(amounts) {
    const total = amounts.reduce((a, b) => a + b, 0);
    if (!total) return amounts.map(() => 0);
    return amounts.map(a => (a / total) * 100);
  }

  function roundTo(n, decimals) {
    const f = Math.pow(10, decimals);
    return Math.round(Number(n) * f) / f;
  }

  function i18nKey(prefix, id) {
    return prefix + "_" + String(id || "").replace(/-/g, "_");
  }

  const api = {
    byId, cities, defaultCity, sectionFromHash, cityFromHash, hashForCity,
    sideOf, classOf, hasSourcedAmount, classCell, sideTotal, filterCities,
    pieSlices, slicePercents, roundTo, i18nKey, HASH_BASE,
    countryOf, countriesOf, citiesInCountry, cityFeatures, hashForCitySlug,
    CITY_HIGHER_COLORS, cityHigherKind, cityHigherColor, cityHigherLabel, cityHigherChip
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.HarmMunicipalFinances = api;

  if (typeof document === "undefined") return;

  const t = (key, vars) => (window.t ? window.t("municipal_finances." + key, vars) : key);
  const locale = () => (window.currentLocale ? window.currentLocale() : (document.documentElement.lang || "en"));
  const grouped = (n, opts) => window.HarmNumberFormat.formatNumber(n, locale(), opts);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const hideInsurer = x => Cmp && Cmp.isFraternalInsurerRecord && Cmp.isFraternalInsurerRecord(x);
  const scrub = text => (Cmp && Cmp.scrubFraternalText) ? Cmp.scrubFraternalText(text) : text;

  const view = document.getElementById("municipal-finances-view");
  if (!view) return;

  let data = null, loading = null, currentId = null;

  function enOnlyBadge() {
    const lang = (document.documentElement.lang || "en").slice(0, 2).toLowerCase();
    if (lang === "en") return "";
    const label = window.t ? window.t("shown_in_english") : "Shown in English";
    return ` <span class="en-only">${esc(label)}</span>`;
  }

  function fmtMoney(n, currency) {
    if (!hasSourcedAmount(n)) return "—";
    return grouped(n, {
      style: "currency",
      currency: currency || "CAD",
      maximumFractionDigits: 0
    });
  }

  function fmtPerCapita(n, decimals, currency) {
    if (!hasSourcedAmount(n)) return "—";
    const d = decimals == null ? 2 : decimals;
    return grouped(n, {
      style: "currency",
      currency: currency || "CAD",
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function fmtPct(n) {
    if (n == null || !isFinite(Number(n))) return "—";
    return grouped(roundTo(n, 1), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }) + "%";
  }

  function fmtCount(n) {
    if (n == null || !isFinite(Number(n))) return "—";
    return grouped(n, { maximumFractionDigits: 0 });
  }

  function fmtRatio(n) {
    if (!hasSourcedAmount(n)) return "—";
    return grouped(n, {
      minimumFractionDigits: Number(n) % 1 === 0 ? 1 : 2,
      maximumFractionDigits: 2
    }) + ":1";
  }

  function cityHasPacific(city) {
    return (city && city.sides || []).some(side => {
      const id = String(side && side.id || "").toLowerCase();
      const label = String(side && side.label || "").toLowerCase();
      return /pacific|nhpi|hawaiian/.test(id) || /pacific|hawaiian/.test(label);
    });
  }

  function sideLabel(city, side) {
    if (!side) return "";
    if (side.id === "african") {
      const key = i18nKey("side", side.id);
      const translated = t(key);
      if (translated && translated !== key && translated !== "municipal_finances." + key) return translated;
      return "African/Black (Sub-Saharan African)";
    }
    const key = i18nKey("side", side.id);
    const translated = t(key);
    if (translated && translated !== key && translated !== "municipal_finances." + key) return translated;
    return side.label || side.id;
  }

  function classLabel(city, cls) {
    if (!cls) return "";
    const key = i18nKey("class", cls.id);
    const translated = t(key);
    if (translated && translated !== key && translated !== "municipal_finances." + key) return translated;
    return cls.label || cls.id;
  }

  function cityLabel(city) {
    if (!city) return "";
    const key = i18nKey("city", city.id);
    const translated = t(key);
    if (translated && translated !== key && translated !== "municipal_finances." + key) return translated;
    return city.label || city.id;
  }

  function emptyClassText(cls) {
    if (cls && cls.id === "advocacy") return t("empty_advocacy");
    return t("empty_class", { label: classLabel(null, cls) || (cls && cls.label) || "" });
  }

  function polar(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function piePath(cx, cy, r, startDeg, sweepDeg) {
    if (sweepDeg >= 360 - 1e-9) {
      return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
    }
    const endDeg = startDeg + sweepDeg;
    const s = polar(cx, cy, r, startDeg);
    const e = polar(cx, cy, r, endDeg);
    const large = sweepDeg > 180 ? 1 : 0;
    return `M ${cx} ${cy} L ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y} Z`;
  }

  function renderPie(city, kind, subtitle) {
    const slices = pieSlices(city, kind);
    const amounts = slices.map(s => s.amount);
    const pcts = slicePercents(amounts);
    const cx = 120, cy = 120, r = 100;
    let angle = 0;
    const paths = slices.map((s, i) => {
      const sweep = (pcts[i] / 100) * 360;
      const d = piePath(cx, cy, r, angle, sweep);
      angle += sweep;
      return `<path d="${esc(d)}" fill="${esc(s.color)}"></path>`;
    }).join("");
    const currency = city.currency || "CAD";
    const legend = slices.map((s, i) => {
      const swatchBorder = String(s.color).toLowerCase() === "#ffffff" || String(s.color).toLowerCase() === "#fff"
        ? " fv-swatch-white" : "";
      const side = sideOf(city, s.id);
      const value = kind === "per_person" ? fmtPerCapita(s.amount, 2, currency) : fmtMoney(s.amount, currency);
      return `<li><span class="fv-swatch${swatchBorder}" style="background:${esc(s.color)}"></span>` +
        `<span>${esc(sideLabel(city, side))} ${esc(value)} (${esc(fmtPct(pcts[i]))})</span></li>`;
    }).join("");
    return `<figure class="fv-pie">
      <figcaption class="fv-pie-sub">${esc(subtitle)}</figcaption>
      <svg class="fv-pie-svg" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="${esc(subtitle)}">
        <circle cx="120" cy="120" r="100.6" fill="none" stroke="#2a2a2a" stroke-width="1.2"></circle>
        ${paths}
      </svg>
      <ul class="fv-legend">${legend}</ul>
    </figure>`;
  }

  function renderCharts(city) {
    const totalSlices = pieSlices(city, "total");
    const showPp = city.show_per_person !== false;
    const ppSlices = showPp ? pieSlices(city, "per_person") : [];
    if (!totalSlices.length && !ppSlices.length) return "";
    const title = city.money_measure
      ? (city.money_measure + ", " + cityLabel(city))
      : t("chart_title", { city: cityLabel(city) });
    const totalSub = city.money_measure || t("pie_totals");
    const pies = [renderPie(city, "total", totalSub)];
    if (showPp && ppSlices.length) pies.push(renderPie(city, "per_person", t("pie_per_capita")));
    return `<section class="fv-charts" aria-labelledby="mf-chart-title">
      <h3 id="mf-chart-title" class="fv-chart-title">${esc(title)}</h3>
      <div class="fv-pies">
        ${pies.join("")}
      </div>
      <p class="fv-chart-footer">${esc(t("pie_footer"))}</p>
    </section>`;
  }

  function renderTotals(city) {
    if (city.show_totals === false) return "";
    const bySide = city.totals && city.totals.by_side;
    if (!bySide || !Object.keys(bySide).length) return "";
    const currency = city.currency || "CAD";
    const sides = city.sides || [];
    const classes = city.classes || [];
    const head = `<tr>
      <th>${esc(t("col_group"))}</th>
      ${classes.map(c => `<th class="num">${esc(classLabel(city, c))}</th>`).join("")}
      <th class="num">${esc(t("col_total"))}</th>
      <th class="num">${esc(t("col_excl_religious"))}</th>
    </tr>`;
    const pacificRow = cityHasPacific(city) ? "" : `<tr>
        <th scope="row">${esc(t("pacific_row"))}</th>
        ${classes.map(() => `<td class="mf-empty">${esc(t("pacific_cell"))}</td>`).join("")}
        <td class="mf-empty">${esc(t("pacific_cell"))}</td>
        <td class="mf-empty">${esc(t("pacific_cell"))}</td>
      </tr>`;
    const rows = sides.map(side => {
      const tot = sideTotal(city, side.id);
      const cells = classes.map(cls => {
        const cell = classCell(city, side.id, cls.id);
        if (cell.empty) {
          return `<td class="mf-empty">${esc(emptyClassText(cls))}</td>`;
        }
        const count = t("org_count", { n: fmtCount(cell.org_count) });
        return `<td class="num">${esc(fmtMoney(cell.total, currency))}<div class="fv-row-note">${esc(count)}</div></td>`;
      }).join("");
      return `<tr>
        <th scope="row">${esc(sideLabel(city, side))}</th>
        ${cells}
        <td class="num">${esc(fmtMoney(tot && tot.total, currency))}<div class="fv-row-note">${esc(t("org_count", { n: fmtCount(tot && tot.org_count) }))}</div></td>
        <td class="num">${esc(fmtMoney(tot && tot.total_excl_religious, currency))}</td>
      </tr>`;
    }).join("") + pacificRow;
    return `<section class="fv-section" aria-labelledby="mf-totals-h">
      <h3 class="fv-h" id="mf-totals-h">${esc(t("totals_h"))}</h3>
      <p class="fv-desc">${esc(city.money_measure ? t("totals_desc_capital") : t("totals_desc"))}</p>
      <div class="fv-table-wrap">
        <table class="fv-table mf-totals-table">
          <thead>${head}</thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }

  function popLinks(pop, city) {
    if (!pop) return "—";
    const hasCount = pop.count != null && isFinite(Number(pop.count));
    const label = (pop.label || "") + (hasCount ? " (" + fmtCount(pop.count) + ")" : "");
    const urls = pop.urls || {};
    const links = Object.keys(urls).map(k =>
      `<a href="${esc(urls[k])}" target="_blank" rel="noopener">${esc(k)}</a>`
    ).join("; ");
    let html = esc(label || "—") + (links ? " — " + links : "");
    if (Array.isArray(pop.range) && pop.range.length === 2) {
      html += " (" + esc(t("population_range")) + " " + esc(fmtCount(pop.range[0])) + "–" + esc(fmtCount(pop.range[1])) + ")";
    }
    if (Array.isArray(pop.also)) {
      pop.also.forEach(function (extra) {
        const extraLabel = extra.label || extra.key || "";
        const extraCount = extra.count != null && isFinite(Number(extra.count)) ? fmtCount(extra.count) : "";
        html += `<div class="fv-row-note">${esc(extraLabel)}${extraCount ? " (" + esc(extraCount) + ")" : ""}</div>`;
      });
    }
    if (pop.context_only) {
      const ctxKey = pop.context_label_key || (city && countryIs(city, "United States") ? "us_county_context" : "context_only");
      html = `<div class="mf-context">${esc(t(ctxKey))}</div>` + html;
    }
    return html;
  }

  function renderPerCapita(city) {
    if (city.show_per_person === false) return "";
    const currency = city.currency || "CAD";
    const sides = city.sides || [];
    const showExclRatio = sides.some(side => {
      const tot = sideTotal(city, side.id);
      return hasSourcedAmount(tot && tot.ratio_vs_european_per_person_excl_religious);
    });
    const pair = Cmp ? Cmp.getPair() : { a: "jewish", b: "european" };
    const bIsEuropean = pair.b === "european";
    const bGroup = Cmp ? Cmp.resolveGroup(Cmp.groupsFromEntity(city), pair.b, pair.a) : null;
    const bLabel = (bGroup && bGroup.label) || "Ethnic European";
    const showVsB = !bIsEuropean;
    const rows = sides.map(side => {
      const tot = sideTotal(city, side.id);
      const pop = (city.populations || []).filter(p => p.side === side.id)[0];
      const hasPp = hasSourcedAmount(tot && tot.per_person);
      const hasPpx = hasSourcedAmount(tot && tot.per_person_excl_religious);
      const hasRatioX = bIsEuropean && hasSourcedAmount(tot && tot.ratio_vs_european_per_person_excl_religious);
      let ratioVal = null;
      if (bIsEuropean && hasSourcedAmount(tot && tot.ratio_vs_european_per_person)) {
        ratioVal = tot.ratio_vs_european_per_person;
      } else if (hasPp && bGroup && bGroup.per_person != null && Number(bGroup.per_person) !== 0) {
        ratioVal = Number(tot.per_person) / Number(bGroup.per_person);
      }
      const hasRatio = ratioVal != null;
      const na = esc(t("no_per_person"));
      const exclCell = showExclRatio && bIsEuropean
        ? `<td class="num">${hasRatioX ? esc(fmtRatio(tot.ratio_vs_european_per_person_excl_religious)) : na}</td>`
        : "";
      return `<tr>
        <th scope="row">${esc(sideLabel(city, side))}</th>
        <td class="num">${hasPp ? esc(fmtPerCapita(tot.per_person, 2, currency)) : na}</td>
        <td class="num">${hasPpx ? esc(fmtPerCapita(tot.per_person_excl_religious, 2, currency)) : na}</td>
        <td class="num">${hasRatio ? esc(fmtRatio(ratioVal)) + (side.id === "european" ? "" : " " + cityHigherChip(Number(ratioVal) > 1 ? "nonEuropeanHigher" : Number(ratioVal) < 1 ? "ethnicEuropeanHigher" : "equal")) : na}</td>
        ${exclCell}
        <td>${popLinks(pop, city)}</td>
      </tr>`;
    }).join("") + (cityHasPacific(city) ? "" : `<tr>
        <th scope="row">${esc(t("pacific_row"))}</th>
        <td class="mf-empty">${esc(t("pacific_cell"))}</td>
        <td class="mf-empty">${esc(t("pacific_cell"))}</td>
        <td class="mf-empty">${esc(t("pacific_cell"))}</td>
        ${showExclRatio && bIsEuropean ? `<td class="mf-empty">${esc(t("pacific_cell"))}</td>` : ""}
        <td class="mf-empty">${esc(t("pacific_cell"))}</td>
      </tr>`);
    let extra = "";
    const alt = city.jewish_alternates;
    if (alt && hasSourcedAmount(alt.per_person_by_ethnic_origin_7080)) {
      extra += `<p class="fv-desc">${esc(t("jewish_ethnic_alt", {
        value: fmtPerCapita(alt.per_person_by_ethnic_origin_7080, 2, currency)
      }))}</p>`;
    }
    const rangeNote = city.ratio_range_note || (city.notes && city.notes.ratio_range_note);
    if (rangeNote) {
      extra += `<p class="fv-desc mf-ratio-range">${esc(rangeNote)}</p>`;
    }
    return `<section class="fv-section" aria-labelledby="mf-per-capita-h">
      <h3 class="fv-h" id="mf-per-capita-h">${esc(t("per_capita_h"))}</h3>
      <p class="fv-desc">${esc(t("per_capita_desc"))}</p>
      <div class="fv-table-wrap">
        <table class="fv-table">
          <thead>
            <tr>
              <th>${esc(t("col_group"))}</th>
              <th class="num">${esc(t("col_per_capita"))}</th>
              <th class="num">${esc(t("col_per_capita_excl_religious"))}</th>
              <th class="num">${esc(showVsB ? t("col_ratio_vs", { group: bLabel }) : t("col_ratio"))}</th>
              ${showExclRatio && bIsEuropean ? `<th class="num">${esc(t("col_ratio_excl"))}</th>` : ""}
              <th>${esc(t("col_population"))}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${extra}
    </section>`;
  }

  function sourceLink(item) {
    if (!item || !item.source_url) return esc(item && item.source_label ? item.source_label : "—");
    const label = t("source_link");
    return `<a href="${esc(item.source_url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
  }

  function orgNameCell(item, city) {
    let name = esc(item.name);
    if (item.bn) name += `<span class="fv-ein"> ${esc(t("bn_label", { bn: item.bn }))}</span>`;
    if (item.ein) name += `<span class="fv-ein"> ${esc(t("ein_label", { ein: item.ein }))}</span>`;
    if (item.abn) name += `<span class="fv-ein"> ${esc(t("abn_label", { abn: item.abn }))}</span>`;
    if (item.reg) name += `<span class="fv-ein"> ${esc(t("reg_label", { reg: item.reg }))}</span>`;
    if (item.rcn) name += `<span class="fv-ein"> ${esc(t("rcn_label", { rcn: item.rcn }))}</span>`;
    if (item.orgnr) name += `<span class="fv-ein"> ${esc(t("orgnr_label", { orgnr: item.orgnr }))}</span>`;
    if (item.krs) name += `<span class="fv-ein"> ${esc(t("krs_label", { krs: item.krs }))}</span>`;
    if (item.tax_no) name += `<span class="fv-ein"> ${esc(t("tax_no_label", { tax_no: item.tax_no }))}</span>`;
    const notes = [];
    if (item.national_body) notes.push(t("national_body_flag"));
    if (item.description && !hideInsurer(item)) notes.push(scrub(item.description));
    if (item.note && item.note !== item.description) notes.push(item.note);
    if (item.class_note) notes.push(item.class_note);
    if (item.footnote) notes.push(item.footnote);
    if (item.subgroup) notes.push(item.subgroup);
    if (item.group) notes.push(item.group);
    if (item.grant) notes.push(item.grant);
    if (item.minority) notes.push(item.minority);
    if (item.all_grantors_2025 != null && item.all_grantors_2025 !== item.amount) {
      notes.push(t("all_grantors_note", { amount: fmtMoney(item.all_grantors_2025, item.currency || (city && city.currency) || "EUR") }));
    }
    if (item.donors != null) notes.push(t("donors_label", { n: fmtCount(item.donors) }));
    if (notes.length) {
      name += notes.map(n => `<div class="fv-row-note">${esc(n)}</div>`).join("");
    }
    return name;
  }

  function renderOrgs(city) {
    const currency = city.currency || "CAD";
    const sides = city.sides || [];
    const classes = city.classes || [];
    const rows = (city.organizations || []).map(item => {
      const side = sideOf(city, item.side);
      const cls = classOf(city, item.class);
      const amount = hasSourcedAmount(item.amount) ? fmtMoney(item.amount, item.currency || currency) : "—";
      return `<tr>
        <th scope="row">${orgNameCell(item, city)}</th>
        <td>${esc(sideLabel(city, side))}</td>
        <td>${esc(classLabel(city, cls))}</td>
        <td class="num">${esc(amount)}</td>
        <td>${esc(item.fiscal_year || "—")}</td>
        <td>${esc(item.city || "—")}</td>
        <td>${sourceLink(item)}</td>
      </tr>`;
    }).join("");
    return `<section class="fv-section" aria-labelledby="mf-orgs-h">
      <h3 class="fv-h" id="mf-orgs-h">${esc(t("orgs_h"))}</h3>
      <p class="fv-desc">${esc(city.money_measure ? t("orgs_desc_capital") : t("orgs_desc"))}</p>
      <div class="fv-table-wrap">
        <table class="fv-table">
          <thead>
            <tr>
              <th>${esc(t("col_organization"))}</th>
              <th>${esc(t("col_group"))}</th>
              <th>${esc(t("col_class"))}</th>
              <th class="num">${esc(t("col_figure"))}</th>
              <th>${esc(t("col_year"))}</th>
              <th>${esc(t("col_city"))}</th>
              <th>${esc(t("col_source"))}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }

  function presenceLine(p) {
    const bits = [p.name];
    if (p.presence) bits.push(p.presence);
    if (p.note) bits.push(p.note);
    let line = bits.join(" — ");
    if (p.source && /^https?:/.test(String(p.source))) {
      return `${esc(line)} — <a href="${esc(p.source)}" target="_blank" rel="noopener">${esc(t("source_link"))}</a>`;
    }
    if (p.source) line += " — " + p.source;
    return esc(line);
  }

  function countryIs(city, name) {
    return countryOf(city) === name;
  }

  function renderCoverage(city) {
    const currency = city.currency || "CAD";
    const items = [];
    if (city.caveats_kind === "capital") {
      items.push(`<li>${esc(t("capital_european_heritage"))}</li>`);
      items.push(`<li>${esc(t("capital_national_bodies"))}</li>`);
      items.push(`<li>${esc(t("capital_muslim_name_tags"))}</li>`);
      const notes = city.notes || {};
      if (city.coverage) items.push(`<li>${esc(city.coverage)}</li>`);
      if (notes.coverage_note) items.push(`<li>${esc(notes.coverage_note)}</li>`);
      if (notes.classification_note) items.push(`<li>${esc(notes.classification_note)}</li>`);
      if (Array.isArray(notes.classification_notes)) {
        notes.classification_notes.forEach(n => items.push(`<li>${esc(n)}</li>`));
      }
      if (notes.not_covered) items.push(`<li>${esc(notes.not_covered)}</li>`);
      if (notes.jewish_treaty_context) items.push(`<li>${esc(notes.jewish_treaty_context)}</li>`);
      if (notes.denominator_note) items.push(`<li>${esc(notes.denominator_note)}</li>`);
      if (notes.berlin_funding_additional) items.push(`<li>${esc(notes.berlin_funding_additional)}</li>`);
      if (notes.legal_basis) items.push(`<li>${esc(notes.legal_basis)}</li>`);
      if (notes.per_person_note) items.push(`<li>${esc(notes.per_person_note)}</li>`);
      if (notes.irish_traveller_note) items.push(`<li>${esc(notes.irish_traveller_note)}</li>`);
      if (notes.supplementary_per_person) {
        const sup = notes.supplementary_per_person;
        const bits = [];
        if (sup.note) bits.push(sup.note);
        if (sup.hindu_sikh_bodies_per_hindu_resident_EUR != null) {
          const raw = String(sup.hindu_sikh_bodies_per_hindu_resident_EUR);
          const digits = raw.indexOf(".") === -1 ? 0 : raw.length - raw.indexOf(".") - 1;
          bits.push("hindu_sikh_bodies_per_hindu_resident_EUR: " + grouped(sup.hindu_sikh_bodies_per_hindu_resident_EUR, {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
          }));
        }
        if (bits.length) items.push(`<li>${esc(bits.join(" "))}</li>`);
      }
      if (notes.denominator_source) items.push(`<li>${esc(notes.denominator_source)}</li>`);
      if (notes.denominator_scope) items.push(`<li>${esc(notes.denominator_scope)}</li>`);
      if (notes.city_level_2026_continental_only) {
        const cl = notes.city_level_2026_continental_only;
        const bits = [];
        if (cl.source) bits.push(cl.source);
        ["EU_excl_Spain", "rest_of_Europe", "Africa", "Asia"].forEach(function (k) {
          if (cl[k] != null) bits.push(k + ": " + fmtCount(cl[k]));
        });
        if (bits.length) items.push(`<li>${esc(bits.join(" — "))}</li>`);
      }
      items.push(`<li>${esc(t("capital_ratio_zero"))}</li>`);
      items.push(`<li>${esc(t("capital_not_comparable"))}</li>`);
    } else if (countryIs(city, "Canada")) {
      items.push(`<li>${esc(t("caveat_name_matching"))}</li>`);
      const amt = hasSourcedAmount(city.national_scope_name_amount)
        ? fmtMoney(city.national_scope_name_amount, currency)
        : "—";
      items.push(`<li>${esc(t("caveat_national_bodies", { amount: amt, city: cityLabel(city) }))}</li>`);
      if (city.classification_method === "manual") {
        items.push(`<li>${esc(t("caveat_african_calgary"))}</li>`);
      } else {
        const afr = sideTotal(city, "african") || {};
        const only = hasSourcedAmount(afr.african_only) ? fmtMoney(afr.african_only, currency) : "—";
        const carib = hasSourcedAmount(afr.caribbean_haitian_black) ? fmtMoney(afr.caribbean_haitian_black, currency) : "—";
        items.push(`<li>${esc(t("caveat_african_caribbean", { african_only: only, caribbean: carib }))}</li>`);
      }
      items.push(`<li>${esc(t("caveat_small_denominators"))}</li>`);
      items.push(`<li>${esc(t("caveat_calgary_not_comparable"))}</li>`);
    } else if (countryIs(city, "United States")) {
      items.push(`<li>${esc(t("us_european_denom_note"))}</li>`);
      items.push(`<li>${esc(t("us_caveat_name_matching"))}</li>`);
      items.push(`<li>${esc(t("us_caveat_congregations_990"))}</li>`);
      items.push(`<li>${esc(t("us_caveat_black_undercount"))}</li>`);
      items.push(`<li>${esc(t("us_caveat_federation_double_count"))}</li>`);
      items.push(`<li>${esc(t("us_cross_country_note"))}</li>`);
    } else if (countryIs(city, "United Kingdom") || countryIs(city, "Australia")) {
      items.push(`<li>${esc(t("intl_method_diff"))}</li>`);
      items.push(`<li>${esc(t(countryIs(city, "United Kingdom") ? "uk_european_base" : "au_european_base"))}</li>`);
      items.push(`<li>${esc(t("intl_name_matching"))}</li>`);
      items.push(`<li>${esc(t("intl_registered_address"))}</li>`);
      const u = city.unmatched_national_only || {};
      const currency = u.currency || city.currency;
      let unmatchedAmt = "—";
      if (hasSourcedAmount(u.unresolved_revenue)) unmatchedAmt = fmtMoney(u.unresolved_revenue, currency);
      else if (hasSourcedAmount(u.no_gccsa_revenue)) unmatchedAmt = fmtMoney(u.no_gccsa_revenue, currency);
      let unmatchedN = "—";
      if (hasSourcedAmount(u.unresolved_postcode_count)) unmatchedN = fmtCount(u.unresolved_postcode_count);
      else if (hasSourcedAmount(u.no_gccsa_count)) unmatchedN = fmtCount(u.no_gccsa_count);
      items.push(`<li>${esc(t("intl_unmatched", { n: unmatchedN, amount: unmatchedAmt }))}</li>`);
    }
    if (!items.length) return "";
    return `<section class="mf-coverage" aria-labelledby="mf-coverage-h">
      <h3 class="fv-h" id="mf-coverage-h">${esc(t("caveat_coverage_h"))}</h3>
      <ul class="fv-caveats">${items.join("")}</ul>
    </section>`;
  }

  function renderNationalScope(city) {
    if (!countryIs(city, "Canada")) return "";
    const currency = city.currency || "CAD";
    const amt = hasSourcedAmount(city.national_scope_name_amount)
      ? fmtMoney(city.national_scope_name_amount, currency)
      : "—";
    const rows = (city.sides || []).map(side => {
      const tot = sideTotal(city, side.id);
      const n = tot && tot.national_scope_name_amount;
      if (!hasSourcedAmount(n) || Number(n) === 0) return "";
      return `<tr><th scope="row">${esc(sideLabel(city, side))}</th><td class="num">${esc(fmtMoney(n, currency))}</td></tr>`;
    }).join("");
    return `<p class="fv-desc">${esc(t("national_scope_line", { amount: amt, city: cityLabel(city) }))}</p>
      ${rows ? `<div class="fv-table-wrap"><table class="fv-table"><thead><tr><th>${esc(t("col_group"))}</th><th class="num">${esc(t("col_figure"))}</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}`;
  }

  function listedLine(x, city) {
    const bits = [x.name];
    if (x.bn) bits.push("BN " + x.bn);
    if (x.ein) bits.push("EIN " + x.ein);
    if (x.abn) bits.push("ABN " + x.abn);
    if (x.reg) bits.push(x.reg);
    if (x.orgnr) bits.push(x.orgnr);
    if (x.krs) bits.push("KRS " + x.krs);
    if (x.tax_no) bits.push(x.tax_no);
    if (x.reason) bits.push(x.reason);
    if (hasSourcedAmount(x.revenue != null ? x.revenue : x.revenue_local)) {
      bits.push(fmtMoney(x.revenue != null ? x.revenue : x.revenue_local, city.currency));
    }
    if (x.source_url) {
      return `${esc(bits.join(" — "))} — <a href="${esc(x.source_url)}" target="_blank" rel="noopener">${esc(x.source_label || t("source_link"))}</a>`;
    }
    return esc(bits.join(" — "));
  }

  function renderBarChart(categories, currency) {
    const max = Math.max(0, ...categories.map(c => Number(c.sum_revenue || 0)));
    const width = 640, rowH = 36, left = 200, right = 20, top = 8, barH = 18;
    const plotW = width - left - right;
    const height = top + categories.length * rowH + 8;
    const bars = categories.map((c, i) => {
      const y = top + i * rowH;
      const val = Number(c.sum_revenue || 0);
      const w = max > 0 ? (val / max) * plotW : 0;
      const label = esc(c.label);
      const amt = esc(fmtMoney(val, currency));
      const count = esc(t("org_count", { n: fmtCount(c.org_count) }));
      const fill = c.color || "#888";
      const whiteBar = /^#fff(?:fff)?$/i.test(String(fill).trim());
      const bar = w > 0
        ? `<rect x="${left}" y="${y + 8}" width="${w.toFixed(2)}" height="${barH}" fill="${esc(fill)}"${whiteBar ? ' stroke="#2a2a2a" stroke-width="1"' : ""}></rect>`
        : "";
      return `<g>
        <text x="${left - 8}" y="${y + 21}" text-anchor="end" fill="#f2f2f2" font-size="12">${label}</text>
        ${bar}
        <text x="${left + Math.max(w, 0) + 6}" y="${y + 21}" fill="#f2f2f2" font-size="12">${amt} · ${count}</text>
      </g>`;
    }).join("");
    return `<div class="mf-bar-wrap" role="img" aria-label="${esc(t("antiracism_chart_title"))}">
      <svg class="mf-bar-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="background:#000">${bars}</svg>
    </div>`;
  }

  function renderAntiracism(city) {
    const census = city && city.antiracism_census;
    if (!census) return "";
    const currency = census.currency || city.currency || "CAD";
    const cats = census.categories || [];
    const aw = census.antiwhite_mentions || {};
    const related = aw.related_discussion || {};
    const zero = aw.orgs_using_exact_terms;
    const headline = hasSourcedAmount(zero)
      ? t("antiracism_headline_antiwhite", { n: fmtCount(zero) })
      : t("antiracism_headline_antiwhite", { n: "—" });
    const totals = census.totals || {};
    const card = (key, block) => {
      if (!block) return "";
      const n = hasSourcedAmount(block.org_count) ? fmtCount(block.org_count) : "—";
      const amt = hasSourcedAmount(block.sum_revenue) ? fmtMoney(block.sum_revenue, currency) : "—";
      const note = block.note ? `<p class="fv-desc">${esc(block.note)}</p>` : "";
      return `<div class="mf-total-card">
        <div class="fv-gap-k">${esc(t(key))}</div>
        <div class="fv-gap-v">${esc(amt)}</div>
        <p>${esc(t("org_count", { n: n }))}</p>
        ${note}
      </div>`;
    };
    const catRows = cats.map(c => {
      const amt = hasSourcedAmount(c.sum_revenue) ? fmtMoney(c.sum_revenue, currency) : "—";
      const names = (c.org_names || []).map(n => `<li>${esc(n)}</li>`).join("");
      return `<tr>
        <th scope="row">${esc(c.label)}</th>
        <td class="num">${esc(fmtCount(c.org_count))}</td>
        <td class="num">${esc(amt)}</td>
        <td>${names ? `<details class="mf-details"><summary>${esc(t("antiracism_orgs_summary"))}</summary><ul class="mf-name-list">${names}</ul></details>` : "—"}</td>
      </tr>`;
    }).join("");
    const quote = related.quote
      ? `<blockquote class="mf-quote"><p>${esc(related.quote)}</p>
          <footer>${esc(related.organisation || "")}${related.url ? ` — <a href="${esc(related.url)}" target="_blank" rel="noopener">${esc(t("source_link"))}</a>` : ""}${related.note ? `<div class="fv-row-note">${esc(related.note)}</div>` : ""}</footer>
        </blockquote>`
      : "";
    const arac = census.city_committee;
    let aracHtml = "";
    if (arac) {
      const bits = [arac.legal_status, arac.financials_note, arac.note].filter(Boolean);
      const links = [];
      if (arac.website) links.push(`<a href="${esc(arac.website)}" target="_blank" rel="noopener">${esc(t("source_link"))}</a>`);
      if (arac.resources_page && arac.resources_page !== arac.website) {
        links.push(`<a href="${esc(arac.resources_page)}" target="_blank" rel="noopener">${esc(t("antiracism_resources"))}</a>`);
      }
      aracHtml = `<h4 class="mf-subh">${esc(t("antiracism_city_arac_h"))}</h4>
        <p class="fv-desc">${esc(arac.name)}${bits.length ? " — " + esc(bits.join(" — ")) : ""} ${links.join(" ")}</p>`;
    }
    const caveats = [
      t("antiracism_caveat_orgwide"),
      t("antiracism_caveat_not_found"),
      t("antiracism_caveat_not_exhaustive"),
      t("antiracism_caveat_swamped")
    ].map(s => `<li>${esc(s)}</li>`).join("");
    return `<section class="fv-section mf-antiracism" aria-labelledby="mf-antiracism-h">
      <h3 class="fv-h" id="mf-antiracism-h">${esc(t("antiracism_h"))}</h3>
      <p class="fv-desc">${esc(census.title || t("antiracism_lede"))}</p>
      <p class="mf-headline">${esc(headline)}</p>
      ${quote}
      ${renderBarChart(cats, currency)}
      <div class="mf-total-cards">
        ${card("antiracism_total_all", totals.all)}
        ${card("antiracism_total_excl_settlement", totals.excluding_settlement)}
        ${card("antiracism_total_tighter", totals.tighter_set)}
      </div>
      <div class="fv-table-wrap">
        <table class="fv-table">
          <thead>
            <tr>
              <th>${esc(t("antiracism_col_category"))}</th>
              <th class="num">${esc(t("antiracism_col_orgs"))}</th>
              <th class="num">${esc(t("antiracism_col_revenue"))}</th>
              <th>${esc(t("col_organization"))}</th>
            </tr>
          </thead>
          <tbody>${catRows}</tbody>
        </table>
      </div>
      ${aracHtml}
      <h4 class="mf-subh">${esc(t("notes_h"))}</h4>
      <ul class="fv-caveats">${caveats}</ul>
    </section>`;
  }

  function renderNotes(city) {
    const notes = city.notes || {};
    const named = city.named_not_calgary_specific || [];
    const presences = city.advocacy_presences || [];
    const namedSet = {};
    named.forEach(n => { namedSet[n] = true; });
    const namedItems = presences.filter(p => p.calgary_specific === false && namedSet[p.name]);
    const otherNational = presences.filter(p => p.calgary_specific === false && !namedSet[p.name]);

    const namedList = namedItems.map(p => `<li>${presenceLine(p)}</li>`).join("");
    const otherList = otherNational.map(p => `<li>${presenceLine(p)}</li>`).join("");

    const npf = city.no_public_financials || {};
    const npfBlocks = Object.keys(npf.by_side || {}).map(sid => {
      const side = sideOf(city, sid);
      const names = npf.by_side[sid] || [];
      const items = names.map(n => `<li>${esc(n)}</li>`).join("");
      return `<details class="mf-details"><summary>${esc(sideLabel(city, side))} (${esc(fmtCount(names.length))})</summary><ul class="mf-name-list">${items}</ul></details>`;
    }).join("");

    const excluded = (city.excluded || []).filter(x => !hideInsurer(x)).map(x => `<li>${listedLine(x, city)}</li>`).join("");
    const separate = (city.separately_listed || []).filter(x => !hideInsurer(x)).map(x => {
      const bits = [x.name];
      if (x.bn) bits.push("BN " + x.bn);
      if (hasSourcedAmount(x.revenue_local) || hasSourcedAmount(x.amount)) {
        bits.push(fmtMoney(x.revenue_local != null ? x.revenue_local : x.amount, city.currency));
      }
      if (x.amount_display) bits.push(x.amount_display);
      if (x.fiscal_year) bits.push(x.fiscal_year);
      if (x.note) bits.push(x.note);
      if (x.reason) bits.push(x.reason);
      return `<li>${esc(bits.join(" — "))}</li>`;
    }).join("");

    const listedGroups = {};
    (city.listed_not_totalled || []).forEach(x => {
      if (hideInsurer(x)) return;
      const key = scrub(x.reason) || t("listed_not_totalled_h");
      (listedGroups[key] = listedGroups[key] || []).push(x);
    });
    const listedHtml = Object.keys(listedGroups).map(reason => {
      const items = listedGroups[reason];
      const lis = items.map(x => `<li>${listedLine(x, city)}</li>`).join("");
      return `<details class="mf-details"><summary>${esc(reason)} (${esc(fmtCount(items.length))})</summary><ul class="mf-name-list">${lis}</ul></details>`;
    }).join("");

    const hq = (city.excluded_national_hqs || []).filter(x => !hideInsurer(x)).map(x => `<li>${listedLine(x, city)}</li>`).join("");
    const noRev = (city.no_revenue_reported || []).filter(x => !hideInsurer(x)).map(x => `<li>${listedLine(x, city)}</li>`).join("");

    const fedNote = notes.federation_advocacy_source_note || notes.federation_advocacy;
    let extraNotes = "";
    if (notes.muslim_double_count) extraNotes += `<li>${esc(notes.muslim_double_count)}</li>`;
    if (notes.ismaili && notes.ismaili.text) extraNotes += `<li>${esc(notes.ismaili.text)}</li>`;
    if (city.added_for_completeness && city.added_for_completeness_note) {
      extraNotes += `<li>${esc(city.added_for_completeness_note)}</li>`;
    }
    (notes.missing || []).forEach(function (m) {
      extraNotes += `<li>${esc(typeof m === "string" ? m : (m.name || m.reason || ""))}</li>`;
    });

    const footnote = notes.figure_footnote
      || (countryIs(city, "United States") ? (notes.form_990 || t("footnote_990")) : t("footnote_t3010"));

    const calgaryNotes = (namedList || otherList || fedNote && city.id === "calgary") ? `
      ${city.id === "calgary" && fedNote ? `<ul class="fv-caveats"><li>${esc(fedNote)}</li></ul>` : ""}
      ${namedList ? `<h4 class="mf-subh">${esc(t("not_calgary_h"))}</h4><p class="fv-desc">${esc(t("not_calgary_desc"))}</p><ul class="fv-caveats">${namedList}</ul>` : ""}
      ${otherList ? `<h4 class="mf-subh">${esc(t("other_national_h"))}</h4><ul class="fv-caveats">${otherList}</ul>` : ""}
    ` : "";

    return `<section class="fv-section" aria-labelledby="mf-notes-h">
      <h3 class="fv-h" id="mf-notes-h">${esc(t("notes_h"))}</h3>
      <ul class="fv-caveats">
        <li>${esc(footnote)}</li>
        <li>${esc(t("pool_note"))}</li>
      </ul>
      ${renderNationalScope(city)}
      ${calgaryNotes}
      ${hq ? `<h4 class="mf-subh">${esc(t("excluded_national_hqs_h"))}</h4><p class="fv-desc">${esc(t("excluded_national_hqs_desc"))}</p><ul class="fv-caveats">${hq}</ul>` : ""}
      ${city.exclusion_categories && city.exclusion_categories.length ? `<h4 class="mf-subh">${esc(t("excluded_categories_h"))}</h4><ul class="fv-caveats">${city.exclusion_categories.filter(c => !hideInsurer(c) && !/fraternal/i.test(c.reason || "")).map(c => `<li>${esc(scrub(c.reason))} (${esc(fmtCount(c.org_count))})</li>`).join("")}</ul>` : ""}
      ${listedHtml ? `<h4 class="mf-subh">${esc(t("listed_not_totalled_h"))}</h4><p class="fv-desc">${esc(t("listed_not_totalled_desc"))}</p>${listedHtml}` : ""}
      ${npfBlocks ? `<h4 class="mf-subh">${esc(t("no_public_financials_h"))}</h4><p class="fv-desc">${esc((npf.note || "") + "")}</p>${npfBlocks}` : ""}
      ${noRev ? `<h4 class="mf-subh">${esc(t("no_revenue_reported_h"))}</h4><ul class="fv-caveats">${noRev}</ul>` : ""}
      ${separate ? `<h4 class="mf-subh">${esc(t("separately_listed_h"))}</h4><ul class="fv-caveats">${separate}</ul>` : ""}
      ${excluded ? `<h4 class="mf-subh">${esc(t("excluded_h"))}</h4><ul class="fv-caveats">${excluded}</ul>` : ""}
      ${extraNotes ? `<h4 class="mf-subh">${esc(t("other_notes_h"))}</h4><ul class="fv-caveats">${extraNotes}</ul>` : ""}
    </section>`;
  }

  function renderCityPicker(city) {
    const countryList = countriesOf(data);
    const currentCountry = city ? countryOf(city) : (countryList[0] && countryList[0].id) || "";
    const inCountry = citiesInCountry(data, currentCountry);
    const countryOpts = countryList.map(c =>
      `<option value="${esc(c.id)}"${c.id === currentCountry ? " selected" : ""}>${esc(c.label)}</option>`
    ).join("");
    const cityOpts = inCountry.map(c =>
      `<option value="${esc(c.id)}"${city && c.id === city.id ? " selected" : ""}>${esc(cityLabel(c))}</option>`
    ).join("");
    return `<div class="mf-pickers">
      <div class="mf-picker">
        <label for="mf-country">${esc(t("country_picker"))}</label>
        <select id="mf-country" aria-label="${esc(t("country_picker_aria"))}">${countryOpts}</select>
      </div>
      <div class="mf-picker">
        <label for="mf-city">${esc(t("city_picker"))}</label>
        <select id="mf-city" aria-label="${esc(t("city_picker_aria"))}">${cityOpts}</select>
      </div>
    </div>`;
  }

  function renderPopulationsContext(city) {
    if (city.show_per_person !== false) return "";
    const pops = (city.populations || []).filter(p => p && (p.count != null || p.label));
    if (!pops.length) return "";
    const rows = pops.map(pop => {
      const side = sideOf(city, pop.side);
      return `<tr>
        <th scope="row">${esc(sideLabel(city, side) || pop.side || "")}</th>
        <td>${popLinks(pop, city)}</td>
      </tr>`;
    }).join("");
    return `<section class="fv-section" aria-labelledby="mf-pop-context-h">
      <h3 class="fv-h" id="mf-pop-context-h">${esc(t("populations_context_h"))}</h3>
      <p class="fv-desc">${esc(t("populations_context_desc"))}</p>
      <div class="fv-table-wrap">
        <table class="fv-table">
          <thead>
            <tr>
              <th>${esc(t("col_group"))}</th>
              <th>${esc(t("col_population"))}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }

  function renderMeasure(city) {
    if (!city || (!city.money_measure && !city.currency && !city.not_comparable && !city.amounts_only)) return "";
    const bits = [];
    if (city.money_measure) {
      bits.push(`<p class="mf-measure-line"><span class="mf-measure-k">${esc(t("money_measure_label"))}</span> ${esc(city.money_measure)}</p>`);
    }
    if (city.currency) {
      bits.push(`<p class="mf-measure-line"><span class="mf-measure-k">${esc(t("currency_label"))}</span> ${esc(city.currency)}</p>`);
    }
    if (city.amounts_only && city.show_per_person === false) bits.push(`<p class="fv-desc">${esc(t("amounts_only_note"))}</p>`);
    if (city.not_comparable) bits.push(`<p class="fv-desc">${esc(t("capital_not_comparable"))}</p>`);
    return `<section class="mf-measure" aria-label="${esc(t("money_measure_label"))}">${bits.join("")}</section>`;
  }


  function renderComparator(city) {
    if (!Cmp || !city) return "";
    const pair = Cmp.getPair();
    const present = Cmp.presentIdsFromSides(city.sides);
    const groups = Cmp.groupsFromEntity(city);
    const result = Cmp.compareEntity(city, pair.a, pair.b);
    const currency = city.currency || "CAD";
    const tr = (k, fb) => {
      const s = t(k);
      if (s && s !== k && s !== "municipal_finances." + k) return s;
      const fin = (typeof window !== "undefined" && window.t) ? window.t("finances." + k) : null;
      if (fin && fin !== "finances." + k && fin !== k) return fin;
      return fb;
    };
    const fmt = {
      t: tr,
      money: (n) => (n == null || !isFinite(Number(n))) ? "—" : fmtMoney(n, currency),
      per: (n) => (n == null || !isFinite(Number(n))) ? "—" : fmtPerCapita(n, 2, currency),
      ratio: (n) => {
        if (n == null || !isFinite(Number(n))) return "—";
        const v = Number(n);
        if (v >= 200) return grouped(Math.round(v), { maximumFractionDigits: 0 });
        return grouped(Math.round(v * 10) / 10, { minimumFractionDigits: 0, maximumFractionDigits: 1 });
      },
      locale: locale()
    };
    fmt.scheme = "thermometer";
    return Cmp.renderControls("mf-compare", pair, present, tr, groups) + Cmp.renderResult(result, fmt);
  }

  function pushMunicipalCities() {
    if (!data || !window.HarmMap || typeof window.HarmMap.setMunicipalCities !== "function") return;
    window.HarmMap.setMunicipalCities(cityFeatures(data, Cmp && Cmp.getPair()));
  }

  function updateCompareLegend() {
    const host = document.getElementById("finances-map-h");
    if (!host) return;
    let el = document.getElementById("finances-compare-legend");
    if (!el) {
      el = document.createElement("div");
      el.id = "finances-compare-legend";
      host.insertAdjacentElement("afterend", el);
    }
    if (!Cmp) {
      el.hidden = true;
      return;
    }
    const pair = Cmp.getPair();
    const aLabel = Cmp.knownLabel(pair.a);
    const bLabel = Cmp.knownLabel(pair.b);
    el.hidden = false;
    const htmlFn = (typeof window !== "undefined" && typeof window.mediaThermometerHtml === "function")
      ? window.mediaThermometerHtml : null;
    const title = (typeof window !== "undefined" && window.t)
      ? window.t("finances.scale_title")
      : "Antiwhite funding bias index";
    el.innerHTML = htmlFn
      ? htmlFn({ scale: "finance", title: title, compact: true })
      : `<div class="fv-map-legend" aria-label="${cityHigherEscape(title)}">
      ${cityHigherChip("no-data")}
      ${cityHigherChip("equal")}
      ${cityHigherChip("nonEuropeanHigher")}
      ${cityHigherChip("ethnicEuropeanHigher")}
    </div>`;
  }

  function render() {
    if (!data) return;
    const city = cityFromHash(data, location.hash);
    if (!city) {
      view.innerHTML = `<div class="fv-inner"><p class="pending-note">${esc(t("load_error"))}</p></div>`;
      return;
    }
    currentId = city.id;
    const partial = city.amounts_only || (city.status_note && /partial/i.test(city.status_note));
    const badge = (data.draft || city.status === "provisional")
      ? `<span class="badge fv-badge">${esc(t(partial ? "badge_provisional_partial" : "badge_provisional"))}</span>`
      : "";
    const geo = city.geography ? `<p class="mf-geo">${esc(city.geography)}</p>` : "";
    const source = city.source_dataset
      ? `<p class="fv-desc">${esc(city.source_dataset.name)}${city.source_dataset.url ? ` — <a href="${esc(city.source_dataset.url)}" target="_blank" rel="noopener">${esc(t("source_link"))}</a>` : ""}</p>`
      : "";
    view.innerHTML = `<div class="fv-inner">
      <div class="ex-head"><h2 id="mf-title">${esc(t("title"))}</h2>${badge}</div>
      <p class="ex-lede">${esc(t("lede"))}${enOnlyBadge()}</p>
      ${renderCityPicker(city)}
      <div class="mf-detail">
        <div class="ex-head"><h3 class="mf-city-title">${esc(cityLabel(city))}</h3></div>
        ${geo}
        ${source}
        ${city.added_for_completeness && city.added_for_completeness_note ? `<p class="fv-desc">${esc(city.added_for_completeness_note)}</p>` : ""}
        ${renderMeasure(city)}
        ${renderComparator(city)}
        ${renderCoverage(city)}
        ${renderCharts(city)}
        ${renderTotals(city)}
        ${renderPerCapita(city)}
        ${renderPopulationsContext(city)}
        ${renderAntiracism(city)}
        ${renderOrgs(city)}
        ${renderNotes(city)}
      </div>
    </div>`;
    bindPickers();
    if (Cmp) Cmp.bindControls("mf-compare");
    pushMunicipalCities();
    updateCompareLegend();
    if (window.refreshTermTips) window.refreshTermTips();
  }

  function bindPickers() {
    const countrySel = document.getElementById("mf-country");
    const citySel = document.getElementById("mf-city");
    if (countrySel) {
      countrySel.addEventListener("change", () => {
        const list = citiesInCountry(data, countrySel.value);
        const current = cityFromHash(data, location.hash);
        const next = (current && countryOf(current) === countrySel.value) ? current : list[0];
        if (next) go(next.id);
      });
    }
    if (citySel) {
      citySel.addEventListener("change", () => {
        if (citySel.value) go(citySel.value);
      });
    }
  }

  function go(cityId) {
    if (!data) return;
    const city = byId(cities(data), cityId) || defaultCity(data);
    const next = hashForCity(data, city);
    if (location.hash !== next) history.pushState(null, "", next);
    render();
  }

  view.addEventListener("click", e => {
    const btn = e.target.closest("button[data-city]");
    if (btn) go(btn.getAttribute("data-city"));
  });

  function onHash() {
    if (!data) return;
    if (sectionFromHash(location.hash) !== "municipalities") return;
    const next = cityFromHash(data, location.hash);
    if (next && next.id === currentId && view.querySelector(".mf-detail")) return;
    render();
  }
  window.addEventListener("hashchange", onHash);

  if (Cmp && typeof Cmp.onChange === "function") {
    Cmp.onChange(function () {
      if (!data || !view || view.hidden) return;
      render();
    });
  }

  window.addEventListener("popstate", onHash);

  function publishCities() {
    pushMunicipalCities();
  }

  function load() {
    if (data) {
      publishCities();
      return Promise.resolve(data);
    }
    if (loading) return loading;
    loading = fetch(DATA_URL)
      .then(r => { if (!r.ok) throw new Error(DATA_URL + ": HTTP " + r.status); return r.json(); })
      .then(json => { data = json; publishCities(); return data; })
      .catch(err => {
        console.error(err);
        loading = null;
        throw err;
      });
    return loading;
  }

  window.renderMunicipalFinancesView = function () {
    const show = () => { if (!view.hidden) render(); };
    if (data) return show();
    if (!view.hidden) {
      view.innerHTML = `<div class="fv-inner"><p class="ex-lede">${esc(t("loading"))}</p></div>`;
    }
    load().then(show).catch(() => {
      if (!view.hidden) {
        view.innerHTML = `<div class="fv-inner"><p class="pending-note">${esc(t("load_error"))}</p></div>`;
      }
    });
  };

  const ready = window.I18N_READY || Promise.resolve();
  ready.then(() => {
    load().catch(() => {});
    if (view && !view.hidden) window.renderMunicipalFinancesView();
  });
})(typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : this);
