// Finances tab. Reads data/finances.json.
// User-facing chrome lives in i18n/*.json under finances.* (tab labels
// are media.tab_finances, with the other site tabs). Region lists,
// comparison views, pies, tables and caveats come from the data file so
// a new region or comparison can be added without changing this file.
(function (root) {
  "use strict";

  const Cmp = root.HarmFinanceComparator || (typeof require !== "undefined" ? require("./finance-comparator.js") : null);
  const Scale = root.HarmFinanceScale || (typeof require !== "undefined" ? require("./finance-scale.js") : null);
  const DATA_URL = "data/finances.json";

  function groupColor(id, fallback) {
    if (Scale && typeof Scale.colorForGroup === "function") return Scale.colorForGroup(id);
    return fallback || (Scale && Scale.FINANCE_ANTIWHITE) || "#0cc0df";
  }

  function applyPairRoleColors(slices) {
    if (!slices || slices.length !== 2 || !Scale || typeof Scale.assignComparisonRoles !== "function") return slices;
    const roles = Scale.assignComparisonRoles(slices[0], slices[1]);
    slices.forEach(s => {
      s.color = Scale.roleColorFor(s, roles);
    });
    return slices;
  }

  function byId(list, id) {
    if (!Array.isArray(list)) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function orgMap(region) {
    const map = {};
    (region.organizations || []).forEach(o => { if (o && o.id) map[o.id] = o; });
    return map;
  }

  function groupOrgIds(region, group) {
    if (!group) return [];
    if (Array.isArray(group.org_ids) && group.org_ids.length) return group.org_ids.slice();
    if (group.bucket) {
      return (region.organizations || [])
        .filter(o => o && o.bucket === group.bucket)
        .map(o => o.id);
    }
    return [];
  }

  function sumGroup(region, groupId) {
    const group = byId(region.groups, groupId);
    if (!group) return null;
    const orgs = orgMap(region);
    const exclude = {};
    (group.exclude_tags || []).forEach(t => { exclude[t] = true; });
    let sum = 0;
    let sumUsd = 0;
    let usdComplete = true;
    const missing = [];
    groupOrgIds(region, group).forEach(id => {
      const o = orgs[id];
      if (!o || o.amount == null || !isFinite(Number(o.amount))) {
        missing.push(id);
        return;
      }
      const tags = o.tags || [];
      if (tags.some(t => exclude[t])) return;
      sum += Number(o.amount);
      const usd = amountUsd(o, region);
      if (usd == null) usdComplete = false;
      else sumUsd += usd;
    });
    (group.subtract_series || []).forEach(sid => {
      const s = seriesAmount(region, sid);
      if (!s) missing.push("series:" + sid);
      else {
        sum -= s.amount;
        const usd = amountUsd(s.series, region);
        if (usd == null) usdComplete = false;
        else sumUsd -= usd;
      }
    });
    return { group, sum, sumUsd: usdComplete ? sumUsd : null, missing };
  }

  function regionCurrency(region) {
    return (region && region.currency) || "USD";
  }

  function amountUsd(item, region) {
    if (!item) return null;
    if (item.amount_usd != null && isFinite(Number(item.amount_usd))) return Number(item.amount_usd);
    const cur = item.currency || regionCurrency(region);
    if (cur === "USD" && item.amount != null && isFinite(Number(item.amount))) return Number(item.amount);
    return null;
  }

  function seriesAmount(region, seriesId) {
    const s = byId(region.series, seriesId);
    if (!s || s.amount == null || !isFinite(Number(s.amount))) return null;
    return { series: s, amount: Number(s.amount) };
  }

  function resolveAmount(region, ref) {
    if (!ref) return null;
    if (ref.type === "group") {
      const g = sumGroup(region, ref.id);
      if (!g || g.missing.length) return null;
      return { amount: g.sum, amount_usd: g.sumUsd, label: g.group.label, source: g };
    }
    if (ref.type === "series") {
      const s = seriesAmount(region, ref.id);
      if (!s) return null;
      return { amount: s.amount, amount_usd: amountUsd(s.series, region), label: s.series.name, source: s };
    }
    return null;
  }

  function population(region, id) {
    const p = byId(region.populations, id);
    if (!p) return null;
    if (Array.isArray(p.parts_ids) && p.parts_ids.length && (p.count == null || p.count === "")) {
      let sum = 0;
      for (let i = 0; i < p.parts_ids.length; i++) {
        const part = byId(region.populations, p.parts_ids[i]);
        if (!part || part.count == null || !isFinite(Number(part.count))) return p;
        sum += Number(part.count);
      }
      return Object.assign({}, p, { count: sum });
    }
    return p;
  }

  function perCapitaValue(amount, popCount) {
    if (amount == null || popCount == null || !isFinite(Number(amount)) || !isFinite(Number(popCount)) || Number(popCount) === 0) {
      return null;
    }
    return Number(amount) / Number(popCount);
  }

  function roundTo(n, decimals) {
    const f = Math.pow(10, decimals);
    return Math.round(Number(n) * f) / f;
  }

  function slicePercents(amounts) {
    const total = amounts.reduce((a, b) => a + b, 0);
    if (!total) return amounts.map(() => 0);
    return amounts.map(a => (a / total) * 100);
  }

  function computeGap(region, spec) {
    if (!region || !spec) return null;
    const jewish = resolveAmount(region, spec.jewish_from);
    const european = resolveAmount(region, spec.european_from);
    const jPop = population(region, spec.jewish_population_id);
    const ePop = population(region, spec.european_population_id);
    if (!jewish || !european || !jPop || !ePop) return null;
    const jPc = perCapitaValue(jewish.amount, jPop.count);
    const ePc = perCapitaValue(european.amount, ePop.count);
    const ratio = (jPc != null && ePc != null && Number(ePc) !== 0) ? (jPc / ePc) : null;
    return {
      spec,
      jewishTotal: jewish.amount,
      europeanTotal: european.amount,
      absoluteGap: jewish.amount - european.amount,
      jewishPerCapita: jPc,
      europeanPerCapita: ePc,
      perCapitaGap: (jPc != null && ePc != null) ? (jPc - ePc) : null,
      perCapitaRatio: ratio
    };
  }

  function formatRatio(ratio) {
    if (ratio == null || !isFinite(Number(ratio))) return null;
    const n = Number(ratio);
    if (n >= 200) return Math.round(n);
    return roundTo(n, 1);
  }

  function defaultRegion(data) {
    const regions = (data && Array.isArray(data.regions)) ? data.regions : [];
    return byId(regions, data && data.default_region) || regions[0] || null;
  }

  function defaultComparison(region) {
    const list = (region && Array.isArray(region.comparisons)) ? region.comparisons : [];
    return byId(list, region && region.default_comparison) || list[0] || null;
  }

  function sectionFromHash(hash) {
    const raw = String(hash || "").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean);
    if (parts[0] === "finances" && parts[1] === "municipalities") return "municipalities";
    if (parts[0] === "finances") return "regional";
    return null;
  }

  // What the Regional vs Municipalities sub-tab should show. Regional is the
  // gap view only; the map heading, continent buttons, city picker and city
  // markers belong exclusively to Municipalities.
  function tabChrome(section) {
    const municipalities = section === "municipalities";
    const regional = section === "regional" || section === "finances";
    return {
      showFinSubviews: municipalities || regional,
      pressedSub: municipalities ? "municipalities" : "regional",
      showRegionalView: !municipalities && regional,
      showMunicipalView: municipalities,
      showLayoutMap: municipalities,
      showMunicipalHeading: municipalities,
      showRegionButtons: municipalities,
      showCityPicker: municipalities,
      municipalLayerVisible: municipalities
    };
  }

  function routeFromHash(data, hash) {
    const raw = String(hash || "").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean);
    const regions = (data && Array.isArray(data.regions)) ? data.regions : [];
    let regionPart = null, comparisonPart = null;
    if (parts[0] === "finances") {
      if (parts[1] === "regional") {
        regionPart = parts[2] || null;
        comparisonPart = parts[3] || null;
      } else if (parts[1] && parts[1] !== "municipalities") {
        regionPart = parts[1];
        comparisonPart = parts[2] || null;
      }
    }
    const region = (regionPart && byId(regions, decodeURIComponent(regionPart))) || defaultRegion(data);
    const comparison = (comparisonPart && region && byId(region.comparisons, decodeURIComponent(comparisonPart))) || defaultComparison(region);
    return { section: sectionFromHash(hash) || "regional", region, comparison };
  }

  function regionFromHash(data, hash) {
    return routeFromHash(data, hash).region;
  }

  function hashForRoute(data, region, comparison) {
    if (!region || !region.id) return "#finances";
    const defR = defaultRegion(data);
    const defC = defaultComparison(region);
    const isDefR = defR && region.id === defR.id;
    const isDefC = !comparison || (defC && comparison.id === defC.id);
    if (isDefR && isDefC) return "#finances";
    const base = "#finances/regional/" + encodeURIComponent(region.id);
    if (isDefC) return base;
    return base + "/" + encodeURIComponent(comparison.id);
  }

  function hashForRegion(data, region) {
    return hashForRoute(data, region, defaultComparison(region));
  }

  const REGION_ISOS = {
    "north-america": ["USA", "CAN"],
    "united-kingdom": ["GBR"],
    "australia": ["AUS"],
    "new-zealand": ["NZL"],
    "france": ["FRA"],
    "germany": ["DEU"],
    "spain": ["ESP"]
  };

  function regionIdForIso(iso) {
    const code = String(iso || "").toUpperCase();
    for (const id of Object.keys(REGION_ISOS)) {
      if (REGION_ISOS[id].indexOf(code) !== -1) return id;
    }
    return null;
  }

  // One Compare Groups row: an amount already in the region, divided by a
  // population already in the region. No new figures.
  function amountGroup(region, id, ref, popId) {
    const resolved = resolveAmount(region, ref);
    if (!resolved) return null;
    const pop = popId ? population(region, popId) : null;
    const den = pop && pop.count != null && isFinite(Number(pop.count)) && Number(pop.count) !== 0
      ? Number(pop.count) : null;
    const amount = resolved.amount;
    const pp = den != null ? amount / den : null;
    return {
      id: id,
      label: resolved.label,
      color: null,
      amount: amount,
      status: Number(amount) === 0 ? "zero" : "ok",
      per_person: pp,
      denominator: den,
      currency: regionCurrency(region)
    };
  }

  // JFNA-only mode. Narrow is the unrestricted campaign against heritage_narrow.
  // Broad is total fundraising against heritage_broad. Both use the North
  // America ethnic Jewish and ethnic European population bases.
  function jfnaGapScenarios(region) {
    if (!region) return [];
    const specs = [
      {
        id: "narrow",
        aId: "jfna_unrestricted",
        aRef: { type: "series", id: "jfna_unrestricted" },
        bId: "heritage_narrow",
        bRef: { type: "group", id: "heritage_narrow" }
      },
      {
        id: "broad",
        aId: "jfna_total",
        aRef: { type: "series", id: "jfna_total" },
        bId: "heritage_broad",
        bRef: { type: "group", id: "heritage_broad" }
      }
    ];
    return specs.map(spec => ({
      id: spec.id,
      a: amountGroup(region, spec.aId, spec.aRef, "ethnic_jewish_na"),
      b: amountGroup(region, spec.bId, spec.bRef, "ethnic_european_na")
    })).filter(s => s.a && s.b);
  }

  function isEuropeanSide(id) {
    const raw = String(id || "").toLowerCase();
    return raw === "european" || raw.indexOf("european") !== -1 || raw.indexOf("heritage_") === 0;
  }

  function isAlternativePopulation(pop) {
    return !!(pop && (pop.use_in_residual === false || pop.role === "alternative"));
  }

  // Ethnic European = official total minus every non-European group that has
  // a count. Groups with no figure are listed and not subtracted.
  function residualBasis(region) {
    if (!region || region.european_denominator_method !== "residual") return null;
    const meta = region.total_population;
    const total = meta && Number(meta.count);
    if (!isFinite(total) || total <= 0) return null;
    const used = [];
    const omitted = [];
    const seen = {};
    (region.populations || []).forEach(pop => {
      if (!pop || isAlternativePopulation(pop)) return;
      const side = pop.side || pop.id;
      if (isEuropeanSide(side)) return;
      seen[side] = true;
      if (pop.count == null || !isFinite(Number(pop.count))) {
        omitted.push({ id: side, label: pop.label || side });
        return;
      }
      used.push(pop);
    });
    (region.sides || []).forEach(side => {
      if (!side || isEuropeanSide(side.id) || seen[side.id]) return;
      omitted.push({ id: side.id, label: side.label || side.id });
    });
    if (!seen.pacific) {
      omitted.push({ id: "pacific", label: "Pacific Islander (not yet available)" });
    }
    const subtracted = used.reduce((sum, pop) => sum + Number(pop.count), 0);
    return {
      total: total,
      european: total - subtracted,
      subtracted: subtracted,
      used: used,
      omitted: omitted,
      totalMeta: meta
    };
  }

  function storedDirectEuropean(region) {
    const pops = region && region.populations || [];
    for (let i = 0; i < pops.length; i++) {
      const pop = pops[i];
      if (!pop || isAlternativePopulation(pop)) continue;
      const side = pop.side || pop.id;
      if (isEuropeanSide(side) && pop.count != null && isFinite(Number(pop.count))) return Number(pop.count);
    }
    return null;
  }

  // When one side was already stored as a converted USD total, compare both
  // sides in that stored USD total. No new exchange rate is applied.
  function storedUsdAmount(region, groupId) {
    const side = region && region.totals && region.totals.by_side && region.totals.by_side[groupId];
    if (!side || side.total_usd == null || !isFinite(Number(side.total_usd))) return null;
    const mixed = Object.keys(region.totals.by_side).some(id => {
      const row = region.totals.by_side[id];
      return row && Array.isArray(row.currencies) && row.currencies.length > 1;
    });
    return mixed ? Number(side.total_usd) : null;
  }

  function withResidualDenominators(region, groups) {
    const basis = residualBasis(region);
    if (!basis || !groups) return groups || [];
    return groups.map(group => {
      const next = Object.assign({}, group);
      const usd = storedUsdAmount(region, group.id);
      if (usd != null) {
        next.amount = usd;
        next.currency = "USD";
      }
      if (isEuropeanSide(group.id)) {
        next.denominator = basis.european;
        if (next.amount != null && basis.european) next.per_person = Number(next.amount) / basis.european;
        return next;
      }
      const pop = basis.used.filter(item => (item.side || item.id) === group.id)[0];
      if (pop) {
        next.denominator = Number(pop.count);
        if (next.amount != null && next.denominator) next.per_person = Number(next.amount) / next.denominator;
      }
      return next;
    });
  }

  function populationSlices(region) {
    const basis = residualBasis(region);
    if (!basis) return null;
    const slices = [{
      id: "european",
      label: "Ethnic European",
      count: basis.european,
      badge: "residual",
      source: (basis.totalMeta && basis.totalMeta.label) || "",
      proxy: false
    }];
    basis.used.forEach(pop => {
      slices.push({
        id: pop.side || pop.id,
        label: pop.label || pop.side || pop.id,
        count: Number(pop.count),
        badge: pop.proxy ? (pop.source_type === "demographer_estimate" ? "estimate" : "proxy") : "",
        source: pop.source || pop.label || "",
        sourceType: pop.source_type || "",
        proxy: !!pop.proxy
      });
    });
    return { slices: slices, omitted: basis.omitted, total: basis.total };
  }

  const api = {
    byId, orgMap, groupOrgIds, sumGroup, seriesAmount, resolveAmount, population,
    regionCurrency, amountUsd,
    perCapitaValue, roundTo, slicePercents, defaultRegion, defaultComparison,
    routeFromHash, regionFromHash, hashForRoute, hashForRegion,
    sectionFromHash,
    tabChrome, computeGap, formatRatio, regionPresentIds, regionGroupsForComparator,
    jfnaGapScenarios,
    residualBasis, storedDirectEuropean, withResidualDenominators, populationSlices,
    REGION_ISOS, regionIdForIso
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.HarmFinances = api;

  if (typeof document === "undefined") return;

  function financeScale() {
    return (typeof window !== "undefined" && window.HarmFinanceScale) || null;
  }

  function regionForIso(iso) {
    if (!data) return null;
    const id = regionIdForIso(iso);
    return id ? byId(data.regions, id) : null;
  }

  function comparisonForRegion(region) {
    const route = currentRoute();
    if (route && route.region && region && route.region.id === region.id && route.comparison) return route.comparison;
    return defaultComparison(region);
  }

  function leanForRegion(region) {
    if (!region || !Cmp) return null;
    // Use regionGroupsForComparator so North America / New Zealand
    // (group totals, not sides) colour the same way as Compare Groups.
    const groups = regionGroupsForComparator(region);
    const pair = Cmp.getPair();
    return Cmp.compareGroups(groups, pair.a, pair.b);
  }

  function financesColorFor(iso) {
    const scale = financeScale();
    const pending = (scale && scale.FINANCE_PENDING_COLOR) || "#e6e8eb";
    const region = regionForIso(iso);
    if (!region) return pending;
    const cmp = leanForRegion(region);
    if (!cmp) return pending;
    return cmp.color || pending;
  }

  function financesCodedIsos() {
    const out = [];
    Object.keys(REGION_ISOS).forEach(id => {
      REGION_ISOS[id].forEach(iso => out.push(iso));
    });
    return out;
  }

  function financesTooltipHtml(iso, display) {
    const escT = (v) => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const scale = financeScale();
    const region = regionForIso(iso);
    const name = display || iso;
    if (!region) {
      return `<div class="tt-title">${escT(name)}</div><div class="tt-status">${escT(t("scale_center") || "Parity or no data")}</div>`;
    }
    const cmp = leanForRegion(region);
    const color = (cmp && cmp.color) || (scale && scale.FINANCE_PENDING_COLOR) || "#e6e8eb";
    let label = t("scale_center") || "Parity or no data";
    if (cmp && cmp.thermoApplies && cmp.roles && cmp.roles.namedEnds && Scale && typeof Scale.thermometerEndLabels === "function") {
      const ends = Scale.thermometerEndLabels(cmp.roles, (k, fb, vars) => {
        let s = t(k);
        if (!s || s === k) s = fb;
        if (vars) Object.keys(vars).forEach(key => { s = s.split("{" + key + "}").join(vars[key]); });
        return s;
      });
      label = (cmp.thermoL > 0) ? ends.plus : (cmp.thermoL < 0) ? ends.minus : (t("scale_center") || "Parity or no data");
    } else if (cmp && cmp.thermoApplies) {
      label = (cmp.thermoL > 0) ? (t("scale_antiwhite") || "Antiwhite") : (cmp.thermoL < 0) ? (t("scale_antinonwhite") || "Antinonwhite") : (t("scale_center") || "Parity or no data");
    } else if (cmp && cmp.mapStatus === "currency") {
      label = t("no_cross_currency_ratio") || "No cross-currency ratio is shown.";
    } else if (cmp && cmp.mapStatus === "no-per-person") {
      label = t("map_no_per_person") || "No per-person data";
    } else if (cmp && !cmp.thermoApplies && cmp.thermoReason === "no-european") {
      label = t("thermo_note") || "Thermometer applies to comparisons with Ethnic European.";
    }
    const ratio = cmp && Cmp.formatCompareRatio ? Cmp.formatCompareRatio(cmp, (k, fb) => {
      const s = t(k);
      return (s && s !== k) ? s : fb;
    }, locale()) : null;
    const basisNote = cmp && cmp.perCapitaBasis === "pooled"
      ? `<div style="margin-top:4px">${escT(t("map_per_person_pooled") || cmp.perCapitaBasisNote || "Per person, using groups with official population figures")}</div>`
      : "";
    const extra = (ratio && !ratio.empty && ratio.sentence ? `<div style="margin-top:4px">${escT(ratio.sentence)}</div>` : "") + basisNote;
    return `<div class="tt-title">${escT(name)}</div><div class="tt-status"><span class="swatch" style="background:${escT(color)}"></span>${escT(region.label || region.id)} — ${escT(label)}</div>${extra}`;
  }

  function renderFinancesLegend() {
    const host = document.getElementById("legend");
    if (!host) return;
    const htmlFn = (typeof window.mediaThermometerHtml === "function") ? window.mediaThermometerHtml : null;
    if (!htmlFn) {
      host.innerHTML = "";
      return;
    }
    host.innerHTML = htmlFn({
      scale: "finance",
      title: t("scale_title") || "Antiwhite funding bias index",
      compact: false
    });
  }

  function renderFinancesCountry(iso, display) {
    const region = regionForIso(iso);
    const panel = document.getElementById("panel");
    const title = document.getElementById("panel-title");
    const content = document.getElementById("panel-content");
    if (title) title.textContent = display || iso;
    if (content) content.innerHTML = financesTooltipHtml(iso, display);
    if (panel && window.matchMedia && window.matchMedia("(max-width: 768px)").matches) panel.classList.add("open");
    if (region && data) {
      const next = hashForRoute(data, region, comparisonForRegion(region));
      if ((location.hash || "") !== next) {
        history.pushState(null, "", next);
        render();
      }
    }
  }

  function clearFinancesCountry() {
    const panel = document.getElementById("panel");
    const title = document.getElementById("panel-title");
    const content = document.getElementById("panel-content");
    if (title) title.textContent = t("map_hint_title") || "Select a country";
    if (content) {
      content.innerHTML = `<p class="hint">${esc(t("map_hint") || "Click a coloured country to open that region's funding comparison.")}</p>`;
    }
    if (panel) panel.classList.remove("open");
  }

  function refreshFinancesMap() {
    if (typeof window === "undefined" || !window.HarmMap) return;
    if (typeof window.HarmMap.refreshFill === "function") window.HarmMap.refreshFill();
    if (window.HarmMap.getMode && window.HarmMap.getMode() === "finances") renderFinancesLegend();
  }

  window.financesColorFor = financesColorFor;
  window.financesCodedIsos = financesCodedIsos;
  window.financesTooltipHtml = financesTooltipHtml;
  window.renderFinancesLegend = renderFinancesLegend;
  window.renderFinancesCountry = renderFinancesCountry;
  window.clearFinancesCountry = clearFinancesCountry;
  window.refreshFinancesMap = refreshFinancesMap;


  const t = (key, vars) => (window.t ? window.t("finances." + key, vars) : key);
  const locale = () => (window.currentLocale ? window.currentLocale() : (document.documentElement.lang || "en"));
  const grouped = (n, opts) => window.HarmNumberFormat.formatNumber(n, locale(), opts);
  function groupedRatio(n) {
    const rounded = formatRatio(n);
    if (rounded == null) return "—";
    const whole = Math.abs(rounded - Math.round(rounded)) < 1e-9;
    return grouped(rounded, { minimumFractionDigits: whole ? 0 : 1, maximumFractionDigits: whole ? 0 : 1 });
  }
  const esc = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const view = document.getElementById("finances-view");
  if (!view) return;

  let data = null, loading = null, currentKey = null;

  function enOnlyBadge() {
    const lang = (document.documentElement.lang || "en").slice(0, 2).toLowerCase();
    if (lang === "en") return "";
    const label = window.t ? window.t("shown_in_english") : "Shown in English";
    return ` <span class="en-only">${esc(label)}</span>`;
  }

  function fmtMoney(n, opts) {
    if (n == null || !isFinite(Number(n))) return "—";
    const options = (typeof opts === "string") ? { currency: opts } : (opts || {});
    return grouped(n, Object.assign({
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0
    }, options));
  }

  function fmtPerCapita(n, decimals, currency) {
    if (n == null || !isFinite(Number(n))) return "—";
    const d = decimals == null ? 2 : decimals;
    return grouped(n, {
      style: "currency",
      currency: currency || "USD",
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

  function fmtCount(n, decimals) {
    if (n == null || !isFinite(Number(n))) return "—";
    const d = decimals == null ? 0 : decimals;
    return grouped(n, {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function polar(cx, cy, r, deg) {
    // 0° is 3 o'clock. In SVG (y down) this traces clockwise, so the
    // heritage slice starting at 0° sits as a wedge on the right.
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

  function resolveSlice(region, slice) {
    const resolved = resolveAmount(region, slice.from);
    if (!resolved) return null;
    const label = slice.legend || (resolved.label + (slice.legend_suffix || ""));
    const fromId = slice.from && slice.from.id;
    return {
      amount: resolved.amount,
      label,
      color: groupColor(fromId, slice.color)
    };
  }

  function renderPie(region, pie) {
    const slices = applyPairRoleColors((pie.slices || []).map(s => resolveSlice(region, s)).filter(Boolean));
    const amounts = slices.map(s => s.amount);
    const pcts = slicePercents(amounts);
    const style = region.pie_style || {};
    const start0 = style.heritage_start_deg != null ? Number(style.heritage_start_deg) : 0;
    const cx = 120, cy = 120, r = 100;
    let angle = start0;
    const paths = slices.map((s, i) => {
      const sweep = (pcts[i] / 100) * 360;
      const d = piePath(cx, cy, r, angle, sweep);
      angle += sweep;
      return `<path d="${esc(d)}" fill="${esc(s.color)}"></path>`;
    }).join("");
    const legend = slices.map((s, i) => {
      const swatchBorder = s.color.toLowerCase() === "#ffffff" || s.color.toLowerCase() === "#fff"
        ? " fv-swatch-white" : "";
      return `<li><span class="fv-swatch${swatchBorder}" style="background:${esc(s.color)}"></span>` +
        `<span>${esc(s.label)} ${esc(fmtMoney(s.amount, { currency: regionCurrency(region) }))} (${esc(fmtPct(pcts[i]))})</span></li>`;
    }).join("");
    return `<figure class="fv-pie">
      <figcaption class="fv-pie-sub">${esc(displayCopy(pie.subtitle || ""))}</figcaption>
      <svg class="fv-pie-svg" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="${esc(pie.subtitle || region.title || "")}">
        <circle cx="120" cy="120" r="100.6" fill="none" stroke="#2a2a2a" stroke-width="1.2"></circle>
        ${paths}
      </svg>
      <ul class="fv-legend">${legend}</ul>
    </figure>`;
  }

  function renderCharts(region, comparison) {
    const title = (comparison && comparison.title) || region.title || "";
    const pies = ((comparison && comparison.pies) || region.pies || []).map(p => renderPie(region, p)).join("");
    const footer = displayCopy((comparison && comparison.chart_footer) || region.chart_footer);
    return `<section class="fv-charts" aria-labelledby="fv-chart-title">
      <h3 id="fv-chart-title" class="fv-chart-title">${esc(title)}</h3>
      <div class="fv-pies">${pies}</div>
      ${footer ? `<p class="fv-chart-footer">${esc(footer)}</p>` : ""}
    </section>`;
  }

  function popDisplay(pop) {
    if (!pop) return "—";
    if (pop.display) return pop.display;
    return pop.label + " (" + fmtCount(pop.count) + ")";
  }

  function popLinks(pop) {
    const urls = (pop && pop.urls && pop.urls.length) ? pop.urls : (pop && pop.url ? [pop.url] : []);
    if (!urls.length) return esc(popDisplay(pop));
    const name = esc(popDisplay(pop));
    const labels = (pop && pop.url_labels) || [];
    const links = urls.map((u, i) => {
      const label = labels[i] || t("source_link", { n: String(i + 1) });
      return `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(label)}</a>`;
    }).join("; ");
    return name + " — " + links;
  }

  function descText(region, comparison, field, i18nKey) {
    if (comparison && comparison[field]) return comparison[field];
    if (region && region[field]) return region[field];
    return t(i18nKey);
  }

  function renderPerCapita(region, comparison) {
    const rowSrc = (comparison && comparison.per_capita_rows) || region.per_capita_rows || [];
    if (!rowSrc.length) return "";
    const currency = regionCurrency(region);
    const showUsd = currency !== "USD" && rowSrc.some(row => row.show_usd !== false);
    const rows = rowSrc.map(row => {
      const resolved = resolveAmount(region, row.amount_from);
      const pop = population(region, row.population_id);
      const raw = resolved && pop ? perCapitaValue(resolved.amount, pop.count) : null;
      const display = raw == null ? "—" : fmtPerCapita(raw, row.decimals, currency);
      const usdRaw = (showUsd && resolved && pop && resolved.amount_usd != null)
        ? perCapitaValue(resolved.amount_usd, pop.count) : null;
      const usdDisplay = usdRaw == null ? "—" : fmtPerCapita(usdRaw, row.decimals, "USD");
      const popBits = [];
      if (row.population_note) popBits.push(esc(row.population_note));
      if (pop) popBits.push(popLinks(pop));
      return `<tr>
        <th scope="row">${esc(row.label)}</th>
        <td class="num">${esc(display)}</td>
        ${showUsd ? `<td class="num">${esc(usdDisplay)}</td>` : ""}
        <td>${popBits.join(" — ")}</td>
      </tr>`;
    }).join("");
    return `<section class="fv-section" aria-labelledby="fv-per-capita-h">
      <h3 class="fv-h" id="fv-per-capita-h">${esc(t("per_capita_h"))}</h3>
      <p class="fv-desc">${esc(descText(region, comparison, "per_capita_desc", "per_capita_desc"))}</p>
      <div class="fv-table-wrap">
        <table class="fv-table">
          <thead>
            <tr>
              <th>${esc(t("col_measure"))}</th>
              <th class="num">${esc(t("col_per_capita"))}</th>
              ${showUsd ? `<th class="num">${esc(t("col_per_capita_usd"))}</th>` : ""}
              <th>${esc(t("col_population"))}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }

  function sourceLink(item) {
    if (!item || !item.source_url) return esc(item && item.source_label ? item.source_label : "—");
    const label = item.source_label || item.source_url;
    return `<a href="${esc(item.source_url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
  }

  function figureCell(item, region) {
    const cur = item.currency || regionCurrency(region);
    const money = (n, c) => fmtMoney(n, { currency: c || "USD" });
    if (item.related_figures && item.related_figures.length) {
      const main = `${esc(t("figure_revenue"))} ${esc(money(item.amount, cur))}`;
      const extra = item.related_figures.map(f => `${esc(f.label)} ${esc(money(f.amount, f.currency || cur))}`).join("; ");
      return main + "; " + extra;
    }
    let main;
    if (item.native_currency && item.amount_native != null && item.native_currency !== cur) {
      main = money(item.amount_native, item.native_currency) + " (" + money(item.amount, cur) + ")";
      if (item.amount_usd != null && cur !== "USD") main += " (" + money(item.amount_usd, "USD") + ")";
    } else if (item.currency === "CAD" && item.amount_cad != null) {
      main = money(item.amount_cad, "CAD") + " (" + money(item.amount, "USD") + ")";
    } else if (item.amount_usd != null && cur !== "USD") {
      main = money(item.amount, cur) + " (" + money(item.amount_usd, "USD") + ")";
    } else {
      main = money(item.amount, cur);
    }
    const note = item.notes ? ` (${esc(item.notes)})` : "";
    return esc(main) + note;
  }

  function tagNote(item) {
    const tags = item.tags || [];
    const bits = [];
    if (tags.indexOf("daf") !== -1) bits.push(t("tag_daf"));
    if (tags.indexOf("affil") !== -1) bits.push(t("tag_affil"));
    if (tags.indexOf("political") !== -1) bits.push(t("tag_political"));
    if (tags.indexOf("excluded") !== -1) bits.push(t("tag_excluded"));
    if (tags.indexOf("not_adjusted") !== -1) bits.push(t("tag_not_adjusted"));
    if (item.notes) bits.push(item.notes);
    if (item.note) bits.push(item.note);
    if (item.source_table_note) bits.push(item.source_table_note);
    return bits;
  }

  function nameCell(item) {
    let name = esc(item.name);
    if (item.legal_name && item.legal_name !== item.name) {
      name += `<span class="fv-legal"> ${esc(t("legal_name", { name: item.legal_name }))}</span>`;
    }
    if (item.ein) {
      name += `<span class="fv-ein"> EIN ${esc(item.ein)}</span>`;
    }
    const notes = tagNote(item);
    if (notes.length) {
      name += notes.map(n => `<div class="fv-row-note">${esc(n)}</div>`).join("");
    }
    return name;
  }

  function itemRow(item, region) {
    return `<tr>
      <th scope="row">${nameCell(item)}</th>
      <td class="num">${figureCell(item, region)}</td>
      <td>${esc(item.year || "—")}</td>
      <td>${sourceLink(item)}</td>
    </tr>`;
  }


  function displayCopy(text) {
    if (!Cmp || typeof Cmp.scrubFraternalText !== "function") return text || "";
    return Cmp.scrubFraternalText(text || "");
  }

  function renderExcludedOrganizations(region) {
    const list = (region.excluded_organizations || []).filter(item => !(Cmp && Cmp.isFraternalInsurerRecord && Cmp.isFraternalInsurerRecord(item)));
    if (!list.length) return "";
    const rows = list.map(item => {
      const tagged = Object.assign({}, item);
      if (item.reason && !(item.notes || item.note)) tagged.notes = item.reason;
      return itemRow(tagged, region);
    }).join("");
    return `<section class="fv-section" aria-labelledby="fv-excluded-h">
      <h3 class="fv-h" id="fv-excluded-h">${esc(t("excluded_orgs_h"))}</h3>
      <p class="fv-desc">${esc(t("excluded_orgs_desc"))}</p>
      <div class="fv-table-wrap">
        <table class="fv-table">
          <thead>
            <tr>
              <th>${esc(t("col_organization"))}</th>
              <th class="num">${esc(t("col_figure"))}</th>
              <th>${esc(t("col_year"))}</th>
              <th>${esc(t("col_source"))}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }

  function renderSources(region, comparison) {
    const sections = region.source_table_sections || [];
    const orgs = region.organizations || [];
    const series = (region.series || []).filter(s => s.in_source_table !== false);
    const groups = region.groups || [];
    let body = "";
    sections.forEach(sec => {
      let rows = [];
      if (sec.id === "populations") {
        rows = (region.populations || []).map(p => {
          const figure = p.display ? esc(p.display) : esc(fmtCount(p.count));
          let src;
          if (p.parts && p.parts.length) {
            src = p.parts.map(part => {
              const label = esc(part.label) + " (" + esc(fmtCount(part.count)) + ")";
              return part.url ? `<a href="${esc(part.url)}" target="_blank" rel="noopener">${label}</a>` : label;
            }).join("; ");
          } else if (p.parts_ids) {
            src = p.parts_ids.map(id => {
              const part = byId(region.populations, id);
              return part ? popLinks(part) : esc(id);
            }).join("; ");
          } else {
            src = popLinks(p);
          }
          return `<tr>
            <th scope="row">${esc(p.label)}</th>
            <td class="num">${figure}</td>
            <td>${esc(t("population_year_note"))}</td>
            <td>${src}</td>
          </tr>`;
        });
      } else if (sec.id === "jfna_campaign") {
        rows = series.filter(s => s.bucket === "jfna_campaign").map(s => itemRow(s, region));
      } else if (sec.id === "identity_advocacy") {
        const g = byId(groups, "identity_advocacy");
        const map = orgMap(region);
        const ids = g ? groupOrgIds(region, g) : [];
        rows = ids.map(id => map[id]).filter(Boolean).map(o => itemRow(o, region));
      } else {
        rows = orgs.filter(o => o.bucket === sec.id && o.in_source_table !== false).map(o => itemRow(o, region));
      }
      if (!rows.length) return;
      body += `<tr class="fv-section-row"><th colspan="4">${esc(sec.label)}</th></tr>` + rows.join("");
    });
    return `<section class="fv-section" aria-labelledby="fv-sources-h">
      <h3 class="fv-h" id="fv-sources-h">${esc(t("sources_h"))}</h3>
      <p class="fv-desc">${esc(descText(region, comparison, "sources_desc", "sources_desc"))}</p>
      <div class="fv-table-wrap">
        <table class="fv-table">
          <thead>
            <tr>
              <th>${esc(t("col_organization"))}</th>
              <th class="num">${esc(t("col_figure"))}</th>
              <th>${esc(t("col_year"))}</th>
              <th>${esc(t("col_source"))}</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </section>`;
  }

  function regionSideTotal(region, id) {
    return region && region.totals && region.totals.by_side && region.totals.by_side[id] || null;
  }

  function regionPieSlices(region, kind) {
    const sides = (region && region.sides) || [];
    const slices = [];
    sides.forEach(side => {
      const tot = regionSideTotal(region, side.id);
      if (!tot) return;
      const amount = kind === "total_excl_religious" ? tot.total_excl_religious : tot.total;
      if (amount == null || !isFinite(Number(amount)) || Number(amount) <= 0) return;
      slices.push({ id: side.id, amount: Number(amount), color: groupColor(side.id, side.color), label: side.label });
    });
    return applyPairRoleColors(slices);
  }

  function renderSidePie(region, kind, subtitle) {
    const slices = regionPieSlices(region, kind);
    if (!slices.length) return "";
    const amounts = slices.map(s => s.amount);
    const pcts = slicePercents(amounts);
    const currency = regionCurrency(region);
    const cx = 120, cy = 120, r = 100;
    let angle = 0;
    const paths = slices.map((s, i) => {
      const sweep = (pcts[i] / 100) * 360;
      const d = piePath(cx, cy, r, angle, sweep);
      angle += sweep;
      return `<path d="${esc(d)}" fill="${esc(s.color)}"></path>`;
    }).join("");
    const legend = slices.map((s, i) => {
      const swatchBorder = String(s.color).toLowerCase() === "#ffffff" || String(s.color).toLowerCase() === "#fff" ? " fv-swatch-white" : "";
      return `<li><span class="fv-swatch${swatchBorder}" style="background:${esc(s.color)}"></span>` +
        `<span>${esc(s.label)} ${esc(fmtMoney(s.amount, { currency: currency }))} (${esc(fmtPct(pcts[i]))})</span></li>`;
    }).join("");
    return `<figure class="fv-pie">
      <figcaption class="fv-pie-sub">${esc(subtitle || "")}</figcaption>
      <svg class="fv-pie-svg" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="${esc(subtitle || "")}">
        <circle cx="120" cy="120" r="100.6" fill="none" stroke="#2a2a2a" stroke-width="1.2"></circle>
        ${paths}
      </svg>
      <ul class="fv-legend">${legend}</ul>
    </figure>`;
  }

  function renderSideCharts(region, comparison) {
    const kinds = (comparison && comparison.pies_from_sides) || (region.pies_from_sides) || [];
    if (!kinds.length) return "";
    const labels = { total: t("pie_totals") || "Totals", total_excl_religious: t("pie_excl_religious") || "Excluding religious" };
    const pies = kinds.map(k => renderSidePie(region, k, labels[k] || k)).join("");
    const title = (comparison && comparison.title) || region.title || "";
    const footer = displayCopy((comparison && comparison.chart_footer) || region.chart_footer);
    return `<section class="fv-charts" aria-labelledby="fv-chart-title">
      <h3 id="fv-chart-title" class="fv-chart-title">${esc(title)}</h3>
      <div class="fv-pies">${pies}</div>
      ${footer ? `<p class="fv-chart-footer">${esc(footer)}</p>` : ""}
    </section>`;
  }

  function renderSideTotals(region) {
    const sides = region.sides || [];
    if (!sides.length) return "";
    const currency = regionCurrency(region);
    const showPp = region.show_per_person !== false;
    const head = `<tr>
      <th>${esc(t("col_group") || "Group")}</th>
      <th class="num">${esc(t("col_total") || "Total")}</th>
      <th class="num">${esc(t("col_excl_religious") || "Excluding religious")}</th>
      ${showPp ? `<th class="num">${esc(t("col_per_capita") || "Per person")}</th>
      <th class="num">${esc(t("col_per_capita_excl_religious") || "Per person excl. religious")}</th>
      <th class="num">${esc(t("col_ratio") || "× European")}</th>
      <th class="num">${esc(t("col_ratio_excl") || "× European excl. religious")}</th>` : ""}
      <th>${esc(t("col_population") || "Population")}</th>
    </tr>`;
    const rows = sides.map(side => {
      const tot = regionSideTotal(region, side.id) || {};
      const pop = tot.denominator_label
        ? `${tot.denominator_label}${tot.denominator != null ? " (" + grouped(tot.denominator, { maximumFractionDigits: 0 }) + ")" : ""}`
        : (tot.per_person_note || "—");
      const amountCell = (val, cur) => (val == null || !isFinite(Number(val))) ? "—" : fmtMoney(val, { currency: cur || currency });
      const pc = (val) => (val == null || !isFinite(Number(val))) ? "—" : fmtPerCapita(val, 2, currency);
      const ratio = (val) => (val == null || !isFinite(Number(val))) ? "—" : (groupedRatio(val) + ":1");
      let totalDisplay = amountCell(tot.total);
      if (region.id === "germany" && side.id === "european" && tot.total_usd != null) {
        totalDisplay = esc(fmtMoney(tot.total_usd, { currency: "USD" }))
          + `<div class="fv-row-note">${esc(t("germany_european_usd_note"))}</div>`;
      } else if (tot.total == null && tot.total_usd != null) {
        const local = (tot.currencies && tot.currencies.length > 1)
          ? esc((tot.currencies || []).join(" + ")) + " — "
          : "";
        totalDisplay = local + esc(fmtMoney(tot.total_usd, { currency: "USD" })) + " (USD total in the source file)";
      } else if (tot.total_usd != null && currency !== "USD") {
        totalDisplay = esc(amountCell(tot.total)) + `<div class="fv-row-note">${esc(fmtMoney(tot.total_usd, { currency: "USD" }))}</div>`;
        // amountCell already escaped? no, we used it as text. Fix below in return.
      }
      const orgNote = tot.org_count != null ? `<div class="fv-row-note">${esc((t("org_count") || "{n} organizations").replace("{n}", grouped(tot.org_count, { maximumFractionDigits: 0 })))}</div>` : "";
      return `<tr>
        <th scope="row">${esc(side.label)}</th>
        <td class="num">${typeof totalDisplay === "string" && totalDisplay.indexOf("<") !== -1 ? totalDisplay : esc(typeof totalDisplay === "string" ? totalDisplay : amountCell(tot.total))}${orgNote}</td>
        <td class="num">${esc(amountCell(tot.total_excl_religious))}</td>
        ${showPp ? `<td class="num">${esc(pc(tot.per_person))}</td>
        <td class="num">${esc(pc(tot.per_person_excl_religious))}</td>
        <td class="num">${esc(ratio(tot.ratio_vs_european_per_person))}</td>
        <td class="num">${esc(ratio(tot.ratio_vs_european_per_person_excl_religious))}</td>` : `<td>${esc(tot.per_person_note || t("no_per_person") || "No per-person figure")}</td>`}
        <td>${esc(pop)}</td>
      </tr>`;
    }).join("");
    return `<section class="fv-section" aria-labelledby="fv-sides-h">
      <h3 class="fv-h" id="fv-sides-h">${esc(t("totals_h") || "Totals")}</h3>
      <div class="fv-table-wrap"><table class="fv-table"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
    </section>`;
  }

  function renderAlternatives(region) {
    const sens = region.sensitivities || {};
    const currency = regionCurrency(region);
    const money = (n, c) => (n == null || !isFinite(Number(n))) ? "—" : fmtMoney(n, { currency: c || currency });
    const pc = (n) => (n == null || !isFinite(Number(n))) ? "—" : fmtPerCapita(n, 2, currency);
    const ratio = (n) => (n == null || !isFinite(Number(n))) ? "—" : (groupedRatio(n) + ":1");
    const blocks = [];
    const dia = sens.european_diaspora_only;
    if (dia) {
      const d = dia.on_white_minority_denominator || {};
      blocks.push(`<div class="mf-total-card">
        <div class="fv-gap-k">${esc(t("alt_uk_diaspora") || "UK diaspora-only European base")}</div>
        <p>${esc(d.note || "")}</p>
        <p>${esc(money(dia.total))} · ${esc(pc(d.per_person))} · Jewish ratio vs this base ${esc(ratio(d.jewish_ratio_vs_this))}</p>
        <p>${esc(d.label || "")}${d.denominator != null ? " (" + grouped(d.denominator, { maximumFractionDigits: 0 }) + ")" : ""}</p>
      </div>`);
    }
    const jh = sens.japanese_excluding_japan_house;
    const jall = (region.totals && region.totals.by_side && region.totals.by_side.japanese) || {};
    if (jh) {
      blocks.push(`<div class="mf-total-card">
        <div class="fv-gap-k">${esc(t("alt_uk_japan_house") || "UK Japanese, with and without Japan House")}</div>
        <p>${esc(t("alt_uk_japan_house_with") || "With Japan House (England and Wales registers)")}: ${esc(money(jall.total))} · ${esc(pc(jall.per_person))} (${esc(jall.org_count != null ? grouped(jall.org_count, { maximumFractionDigits: 0 }) : "—")} organizations)</p>
        <p>${esc(t("alt_uk_japan_house_without") || "Excluding Japan House London")}: ${esc(money(jh.total))} · ${esc(pc(jh.per_person))} (${esc(jh.org_count != null ? grouped(jh.org_count, { maximumFractionDigits: 0 }) : "—")} organizations)</p>
      </div>`);
    }
    const cont = sens.ratios_vs_continental_European_ancestry_per_person;
    if (cont) {
      const ratioLines = Object.keys(cont.ratios || {}).map(k => {
        const v = cont.ratios[k];
        return `${k}: ${v == null ? "—" : groupedRatio(v) + ":1"}`;
      }).join("; ");
      blocks.push(`<div class="mf-total-card">
        <div class="fv-gap-k">${esc(t("alt_au_continental") || "Australia continental-only European base")}</div>
        <p>${esc(cont.label || "")}${cont.denominator != null ? " (" + grouped(cont.denominator, { maximumFractionDigits: 0 }) + ")" : ""}</p>
        <p>${esc("European per person on this base")}: ${esc(pc(cont.European_per_person))}</p>
        <p>${esc(ratioLines)}</p>
      </div>`);
    }
    const gov = sens.excluding_government_revenue;
    if (gov) {
      const lines = Object.keys(gov).map(k => {
        const b = gov[k] || {};
        return `${k}: ${money(b.non_government_revenue)} · ${pc(b.per_person)} · ${b.ratio_vs_european == null ? "—" : groupedRatio(b.ratio_vs_european) + ":1"}`;
      }).join("<br>");
      blocks.push(`<div class="mf-total-card">
        <div class="fv-gap-k">${esc(t("alt_au_nongov") || "Australia, non-government revenue only")}</div>
        <p>${lines}</p>
      </div>`);
    }
    if (!blocks.length) return "";
    return `<section class="fv-section" aria-labelledby="fv-alt-h">
      <h3 class="fv-h" id="fv-alt-h">${esc(t("alternatives_h") || "Alternative bases")}</h3>
      <div class="mf-total-cards">${blocks.join("")}</div>
    </section>`;
  }

  function renderFgOrgs(region) {
    const orgs = region.organizations || [];
    if (!orgs.length || region.layout !== "sides") return "";
    const rows = orgs.map(o => {
      const amt = (o.amount == null || !isFinite(Number(o.amount))) ? "—" : fmtMoney(o.amount, { currency: o.currency || regionCurrency(region) });
      const usd = (o.amount_usd == null) ? "" : `<div class="fv-row-note">${esc(fmtMoney(o.amount_usd, { currency: "USD" }))}</div>`;
      const src = o.source_url ? `<a href="${esc(o.source_url)}" target="_blank" rel="noopener">${esc(t("source_link") || "Source")}</a>` : "—";
      return `<tr>
        <th scope="row">${esc(o.name)}</th>
        <td>${esc(o.source_side || o.side || "")}</td>
        <td class="num">${esc(amt)}${usd}</td>
        <td>${esc(o.fiscal_year || "—")}</td>
        <td>${src}</td>
      </tr>`;
    }).join("");
    return `<section class="fv-section" aria-labelledby="fv-orgs-h">
      <h3 class="fv-h" id="fv-orgs-h">${esc(t("orgs_h") || "Organizations")}</h3>
      <div class="fv-table-wrap"><table class="fv-table">
        <thead><tr><th>${esc(t("col_organization") || "Organization")}</th><th>${esc(t("col_group") || "Group")}</th><th class="num">${esc(t("col_figure") || "Amount")}</th><th>${esc(t("col_year") || "Year")}</th><th>${esc(t("col_source") || "Source")}</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </section>`;
  }

  function renderCaveats(region) {
    const items = (region.caveats || []).map(c => displayCopy(c)).filter(Boolean).map(c => `<li>${esc(c)}</li>`).join("");
    const pool = `<li>${esc(t("pool_note"))}</li>`;
    return `<section class="fv-section" aria-labelledby="fv-caveats-h">
      <h3 class="fv-h" id="fv-caveats-h">${esc(t("caveats_h"))}</h3>
      <ul class="fv-caveats">${items}${pool}</ul>
    </section>`;
  }


  function gapThermometer(gap) {
    if (!Cmp || typeof Cmp.europeanLean !== "function") return "";
    const lean = Cmp.europeanLean(
      { id: "jewish", amount: gap.jewishTotal, per_person: gap.jewishPerCapita, status: "ok" },
      { id: "european", amount: gap.europeanTotal, per_person: gap.europeanPerCapita, status: "ok" }
    );
    const htmlFn = (typeof window !== "undefined" && typeof window.mediaThermometerHtml === "function")
      ? window.mediaThermometerHtml : null;
    if (!htmlFn) return "";
    const title = window.t ? window.t("finances.scale_title") : "Antiwhite funding bias index";
    return htmlFn({
      scale: "finance",
      title: title,
      compact: true,
      L: lean.applies ? lean.L : null,
      notMeasured: !lean.applies,
      notMeasuredText: lean.applies ? "" : t("thermo_note")
    });
  }

  function renderGaps(region, comparison) {
    const specs = (comparison && comparison.gaps) || region.gaps || [];
    if (!specs.length) return "";
    const currency = regionCurrency(region);
    const blocks = specs.map(spec => {
      const gap = computeGap(region, spec);
      if (!gap) return "";
      const jDec = spec.jewish_pc_decimals != null ? spec.jewish_pc_decimals : 2;
      const eDec = spec.european_pc_decimals != null ? spec.european_pc_decimals : 4;
      const ratio = formatRatio(gap.perCapitaRatio);
      const vsAbs = t("gap_vs", {
        jewish: fmtMoney(gap.jewishTotal, { currency: currency }),
        european: fmtMoney(gap.europeanTotal, { currency: currency })
      });
      const vsPc = t("gap_vs", {
        jewish: fmtPerCapita(gap.jewishPerCapita, jDec, currency),
        european: fmtPerCapita(gap.europeanPerCapita, eDec, currency)
      });
      const ratioCmp = Cmp ? Cmp.formatCompareRatio({
        aGroup: { id: "jewish", label: Cmp.knownLabel("jewish") },
        bGroup: { id: "european", label: Cmp.knownLabel("european") },
        aPerPerson: gap.jewishPerCapita,
        bPerPerson: gap.europeanPerCapita
      }, (k, fb) => {
        const s = t(k);
        return (s && s !== k) ? s : fb;
      }, locale(), (n) => fmtPerCapita(n, n != null && Number(n) < 1 ? eDec : jDec, currency)) : null;
      return `<article class="fv-gap">
        <h4>${esc(spec.label || "")}</h4>
        ${displayCopy(spec.definition) ? `<p class="fv-gap-def">${esc(displayCopy(spec.definition))}</p>` : ""}
        <div class="fv-gap-pair">
          <div>
            <div class="fv-gap-k">${esc(t("gap_absolute"))}</div>
            <div class="fv-gap-v">${esc(fmtMoney(gap.absoluteGap, { currency: currency }))}</div>
            <p>${esc(vsAbs)}</p>
          </div>
          <div>
            <div class="fv-gap-k">${esc(t("gap_per_person"))}</div>
            ${gapThermometer(gap)}
            ${ratioCmp && !ratioCmp.empty ? `<div class="fv-gap-v" title="${esc(ratioCmp.tooltip || vsPc)}">${esc(ratioCmp.line)}</div>
            ${ratioCmp.sentence ? `<p class="fv-ratio-sentence">${esc(ratioCmp.sentence)}</p>` : ""}` : `<div class="fv-gap-v">${esc(fmtPerCapita(gap.perCapitaGap, eDec, currency))}</div>
            <p>${esc((ratioCmp && ratioCmp.line) || vsPc)}</p>`}
          </div>
        </div>
      </article>`;
    }).join("");
    if (!blocks) return "";
    return `<section class="fv-gaps" aria-labelledby="fv-gaps-h">
      <h3 class="fv-h" id="fv-gaps-h">${esc(t("gap_h"))}</h3>
      <p class="fv-desc">${esc(t("gap_desc"))}</p>
      <div class="fv-gap-blocks">${blocks}</div>
    </section>`;
  }

  function switcher(items, currentId, attr, ariaKey) {
    const list = items || [];
    const buttons = list.map(r => {
      const on = r.id === currentId;
      return `<button type="button" ${attr}="${esc(r.id)}" aria-pressed="${on ? "true" : "false"}">${esc(r.label)}</button>`;
    }).join("");
    return `<div class="fv-switcher" role="group" aria-label="${esc(t(ariaKey))}">${buttons}</div>`;
  }


  function regionPresentIds(region) {
    if (!Cmp || !region) return [];
    if (region.sides && region.sides.length) return Cmp.presentIdsFromSides(region.sides);
    const map = {
      jewish_communal_gross: "jewish",
      jewish_communal_adjusted: "jewish",
      european_heritage_gross: "european",
      european_heritage_adjusted: "european",
      armenian: "armenian"
    };
    const ids = [];
    (region.groups || []).forEach(g => {
      const id = g && map[g.id];
      if (id && ids.indexOf(id) === -1) ids.push(id);
    });
    return ids;
  }

  function regionGroupsForComparator(region) {
    if (!Cmp || !region) return [];
    if (region.layout === "sides" || (region.totals && region.totals.by_side)) {
      return withResidualDenominators(region, Cmp.groupsFromEntity(region));
    }
    const popIds = {
      "north-america": { jewish: "ethnic_jewish_na", european: "ethnic_european_na" },
      "new-zealand": { jewish: "ethnic_jewish_nz", european: "ethnic_european_nz" }
    };
    const mapping = [
      { id: "jewish", groupId: "jewish_communal_gross", popKey: "jewish" },
      { id: "european", groupId: "european_heritage_gross", popKey: "european" },
      { id: "armenian", groupId: "armenian", popKey: null }
    ];
    const groups = [];
    const pops = popIds[region.id] || {};
    mapping.forEach(m => {
      const g = sumGroup(region, m.groupId);
      if (!g || (g.missing && g.missing.length)) return;
      const pop = m.popKey && pops[m.popKey] ? population(region, pops[m.popKey]) : null;
      const amount = g.sum;
      const den = pop && pop.count != null && isFinite(Number(pop.count)) && Number(pop.count) !== 0
        ? Number(pop.count) : null;
      const pp = den != null ? amount / den : null;
      groups.push({
        id: m.id,
        label: Cmp.knownLabel(m.id),
        color: null,
        amount: amount,
        status: Number(amount) === 0 ? "zero" : "ok",
        per_person: pp,
        denominator: den
      });
    });
    return withResidualDenominators(region, groups);
  }

  function renderComparator(region, comparison) {
    if (!Cmp || !region) return "";
    const currency = regionCurrency(region);
    const tr = (k, fb) => {
      const s = t(k);
      return (s && s !== k) ? s : fb;
    };
    const fmt = {
      t: tr,
      money: (n) => (n == null || !isFinite(Number(n))) ? "—" : fmtMoney(n, { currency: currency }),
      moneyFor: (g, n) => (n == null || !isFinite(Number(n))) ? "—" : fmtMoney(n, { currency: (g && g.currency) || currency }),
      per: (n) => (n == null || !isFinite(Number(n))) ? "—" : fmtPerCapita(n, 2, currency),
      ratio: (n) => formatRatio(n) != null ? groupedRatio(n) : "—",
      locale: locale()
    };
    if (comparison && comparison.id === "jfna") {
      return jfnaGapScenarios(region).map(s => {
        const result = Cmp.compareGroups([s.a, s.b], s.a.id, s.b.id);
        const pie = byId(comparison.pies, s.id);
        const head = pie && pie.subtitle ? `<p class="fv-desc">${esc(pie.subtitle)}</p>` : "";
        return head + Cmp.renderResult(result, fmt);
      }).join("");
    }
    const pair = Cmp.getPair();
    const present = regionPresentIds(region);
    const groups = regionGroupsForComparator(region);
    const result = Cmp.compareGroups(groups, pair.a, pair.b);
    return Cmp.renderControls("fv-compare", pair, present, tr, groups) + Cmp.renderResult(result, fmt);
  }

  function renderPopulationSection(region) {
    const Pie = (typeof window !== "undefined" && window.HarmPopulationPie) || null;
    const model = populationSlices(region);
    if (!Pie || !model) return "";
    const Tip = window.HarmSourceTip;
    const slices = model.slices.map(sl => {
      const figure = grouped(sl.count, { maximumFractionDigits: 0 });
      const tip = Tip ? Tip.describe({
        figure: figure,
        year: (sl.id === "european" ? (region.total_population && region.total_population.year) : "") || "",
        source: sl.source || "",
        sourceType: sl.sourceType || (sl.badge === "estimate" ? "demographer_estimate" : "")
      }, type => {
        const s = t("source_type_" + type);
        return s && s !== "source_type_" + type ? s : "";
      }) : (sl.label + " " + figure);
      return Object.assign({}, sl, { tip: tip });
    });
    return Pie.render({
      title: t("pop_pie_title") || "Population used for per-person figures",
      explainer: t("pop_pie_explainer") || "Ethnic European is the official total minus every non-European group that has a population figure.",
      empty: t("pop_pie_empty") || "No population data",
      tinyLabel: t("pop_pie_tiny") || "Small slices:",
      omittedLabel: t("pop_pie_omitted") || "Not subtracted, no population figure:",
      slices: slices,
      omitted: model.omitted
    }, n => grouped(n, { maximumFractionDigits: 0 }));
  }

  function renderSwitchers(region, comparison) {
    return `<div class="fv-switcher-wrap">
      ${switcher(data.regions, region.id, "data-region", "regions_label")}
      ${(region.comparisons || []).length > 1 ? switcher(region.comparisons, comparison && comparison.id, "data-comparison", "comparisons_label") : ""}
    </div>`;
  }

  function currentRoute() {
    return routeFromHash(data, location.hash);
  }

  function routeKey(route) {
    return (route.region && route.region.id) + "::" + (route.comparison && route.comparison.id);
  }

  function render() {
    if (!data) return;
    const route = currentRoute();
    const region = route.region;
    const comparison = route.comparison;
    if (!region) {
      view.innerHTML = `<div class="fv-inner"><p class="pending-note">${esc(t("load_error"))}</p></div>`;
      return;
    }
    currentKey = routeKey(route);
    const badge = data.provisional || region.provisional
      ? `<span class="badge fv-badge">${esc(t("badge_provisional"))}</span>`
      : "";
    view.innerHTML = `<div class="fv-inner">
      <div class="ex-head"><h2 id="fv-title">${esc(t("title"))}</h2>${badge}</div>
      <p class="ex-lede">${esc(t("lede"))}${enOnlyBadge()}</p>
      ${renderSwitchers(region, comparison)}
      ${renderPopulationSection(region)}
      ${renderComparator(region, comparison)}
      ${region.layout === "sides" ? renderSideCharts(region, comparison) : renderCharts(region, comparison)}
      ${renderGaps(region, comparison)}
      ${region.layout === "sides" ? renderSideTotals(region) + renderAlternatives(region) + renderFgOrgs(region) : renderPerCapita(region, comparison) + renderSources(region, comparison) + renderExcludedOrganizations(region)}
      ${renderCaveats(region)}
    </div>`;
    if (Cmp) Cmp.bindControls("fv-compare");
    if (window.refreshTermTips) window.refreshTermTips();
  }

  function go(regionId, comparisonId) {
    if (!data) return;
    const region = byId(data.regions, regionId) || currentRoute().region;
    const comparison = (region && byId(region.comparisons, comparisonId)) || defaultComparison(region);
    const next = hashForRoute(data, region, comparison);
    if (location.hash !== next) history.pushState(null, "", next);
    render();
  }

  view.addEventListener("click", e => {
    const regionBtn = e.target.closest("button[data-region]");
    if (regionBtn) {
      go(regionBtn.getAttribute("data-region"), null);
      return;
    }
    const cmpBtn = e.target.closest("button[data-comparison]");
    if (cmpBtn) {
      const route = currentRoute();
      go(route.region && route.region.id, cmpBtn.getAttribute("data-comparison"));
    }
  });

  function onHash() {
    if (!data) return;
    if (!/^#finances(?:\/|$)/.test(location.hash || "#")) return;
    if (sectionFromHash(location.hash) === "municipalities") return;
    const next = currentRoute();
    if (routeKey(next) === currentKey) return;
    render();
  }
  window.addEventListener("hashchange", onHash);
  window.addEventListener("popstate", onHash);

  if (Cmp && typeof Cmp.onChange === "function") {
    Cmp.onChange(function () {
      if (!data || !view || view.hidden) {
        if (typeof refreshFinancesMap === "function") refreshFinancesMap();
        return;
      }
      render();
      refreshFinancesMap();
    });
  }


  function load() {
    if (data) return render();
    if (loading) return;
    view.innerHTML = `<div class="fv-inner"><p class="ex-lede">${esc(t("loading"))}</p></div>`;
    loading = fetch(DATA_URL)
      .then(r => { if (!r.ok) throw new Error(DATA_URL + ": HTTP " + r.status); return r.json(); })
      .then(json => { data = json; window.HarmFinancesData = json; render(); })
      .catch(err => {
        console.error(err);
        loading = null;
        view.innerHTML = `<div class="fv-inner"><p class="pending-note">${esc(t("load_error"))}</p></div>`;
      });
  }

  window.renderFinancesView = function () {
    if (data && !view.hidden) render();
    else if (!view.hidden) load();
    refreshFinancesMap();
  };

  const ready = window.I18N_READY || Promise.resolve();
  ready.then(() => {
    if (view && !view.hidden) load();
  });
})(typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : this);
