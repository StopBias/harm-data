// Shared Finances comparator: group A vs group B for Regional and
// Municipalities. Maths are mechanical sums and divisions of Oracle
// figures only. Default pair is ethnic Jewish vs ethnic European.
(function (root) {
  "use strict";

  function harmNumbers() {
    if (typeof window !== "undefined" && window.HarmNumberFormat) return window.HarmNumberFormat;
    return require("./number-format.js");
  }

  const ALL_ID = "all";
  const DEFAULT_A = "jewish";
  const DEFAULT_B = "european";

  const NATIVE_GROUPS = [
    { id: "european", label: "Ethnic European" },
    { id: "jewish", label: "Ethnic Jewish" },
    { id: "muslim", label: "Muslim" },
    { id: "chinese", label: "Chinese" },
    { id: "japanese", label: "Japanese" },
    { id: "south-asian-hindu-sikh", label: "South Asian / Hindu / Sikh" },
    { id: "african", label: "African/Black (Sub-Saharan African)" },
    { id: "pacific", label: "Pacific Islander (not yet available)" }
  ];

  const EXTRA_GROUPS = [
    { id: "roma", label: "Roma" },
    { id: "armenian", label: "Armenian" },
    { id: "irish-traveller", label: "Irish Traveller" },
    { id: "mixed", label: "Mixed" }
  ];

  const PRESET_IDS = ["european", "jewish", ALL_ID];

  const CROSSWALK = [
    { ids: ["european"], demographics: "European descent" },
    { ids: ["jewish", "muslim"], demographics: "Semitic / Middle East and North Africa" },
    { ids: ["chinese", "japanese"], demographics: "East Asian" },
    { ids: ["south-asian-hindu-sikh"], demographics: "South Asian" },
    { ids: ["african"], demographics: "Sub-Saharan African" },
    { ids: ["pacific"], demographics: "Pacific Islander" },
    { ids: ["armenian"], demographics: "Caucasus" },
    { ids: ["roma", "irish-traveller", "mixed"], demographics: null }
  ];

  const COLOR_NODATA = "#9aa3ad";
  const COLOR_ZERO = "#5c6b7a";
  const COLOR_ALL = "#5a4e8c";

  function financeScale() {
    if (typeof require === "function" && typeof document === "undefined") {
      try { return require("./finance-scale.js"); } catch (err) { return null; }
    }
    return (typeof globalThis !== "undefined" && globalThis.HarmFinanceScale) || null;
  }

  const KNOWN = {};
  NATIVE_GROUPS.concat(EXTRA_GROUPS).forEach(g => { KNOWN[g.id] = g; });

  function isFraternalInsurerRecord(item) {
    if (!item || typeof item !== "object") return false;
    const tags = item.tags || [];
    if (tags.indexOf("ins") !== -1) return true;
    return /fraternal\s+insurer/i.test(String(item.reason || ""));
  }

  // Drop fraternal-insurer clauses from display copy. The underlying record stays.
  function scrubFraternalText(text) {
    if (typeof text !== "string" || !/fraternal/i.test(text)) return text;
    const sentences = text.split(/(?<=[.!?])\s+/);
    const kept = [];
    sentences.forEach(sentence => {
      if (!/fraternal/i.test(sentence)) {
        kept.push(sentence);
        return;
      }
      const clauses = sentence.split(/;\s*/).filter(c => !/fraternal/i.test(c) && c.trim());
      if (!clauses.length) return;
      let rebuilt = clauses.join("; ").trim();
      if (!/[.!?]$/.test(rebuilt)) rebuilt += ".";
      kept.push(rebuilt);
    });
    return kept.join(" ").replace(/\s{2,}/g, " ").trim();
  }

  function hasAmount(value) {
    return value != null && value !== "" && isFinite(Number(value));
  }

  function hasDenom(value) {
    return value != null && value !== "" && isFinite(Number(value)) && Number(value) !== 0;
  }

  function titleCaseEthnicLabel(label) {
    if (label == null || label === "") return label;
    return String(label)
      .replace(/\bethnic Europeans\b/gi, "Ethnic Europeans")
      .replace(/\bethnic European\b/gi, "Ethnic European")
      .replace(/\bethnic Jewish\b/gi, "Ethnic Jewish");
  }

  function normalizeAfricanLabel(id, label) {
    if (id === "african") return "African/Black (Sub-Saharan African)";
    if (id === "pacific") return "Pacific Islander (not yet available)";
    return titleCaseEthnicLabel(label || (KNOWN[id] && KNOWN[id].label) || id);
  }

  function knownLabel(id) {
    if (id === ALL_ID) return "All other groups";
    if (KNOWN[id]) return titleCaseEthnicLabel(KNOWN[id].label);
    return titleCaseEthnicLabel(id);
  }

  function normalizePair(a, b) {
    const aid = a || DEFAULT_A;
    const bid = b || DEFAULT_B;
    if (aid === bid) {
      if (aid === DEFAULT_A) return { a: DEFAULT_A, b: DEFAULT_B };
      return { a: aid, b: DEFAULT_A };
    }
    return { a: aid, b: bid };
  }

  function isDefaultPair(pair) {
    const p = normalizePair(pair && pair.a, pair && pair.b);
    return p.a === DEFAULT_A && p.b === DEFAULT_B;
  }

  function crosswalkFor(id) {
    if (id === ALL_ID) return { id, demographics: null, hasEquivalent: false, all: true };
    for (let i = 0; i < CROSSWALK.length; i++) {
      const row = CROSSWALK[i];
      if (row.ids.indexOf(id) !== -1) {
        return {
          id,
          demographics: row.demographics,
          hasEquivalent: row.demographics != null
        };
      }
    }
    return { id, demographics: null, hasEquivalent: false };
  }

  function crosswalkNote() {
    return "Ethnic European → European descent; Ethnic Jewish and Muslim → Semitic / Middle East and North Africa; Chinese and Japanese → East Asian; South Asian / Hindu / Sikh → South Asian; African/Black → Sub-Saharan African; North Africans count in Semitic / Middle East and North Africa, not under Sub-Saharan African. Ethnic Jewish stays a separate comparison side. Armenian → Caucasus; Pacific Islander funding is not yet available: no official organization total is published for that pool, so it is not shown as zero. Roma, Irish Traveller and Mixed have no Demographics equivalent.";
  }

  function optionsFor(presentIds) {
    const present = {};
    (presentIds || []).forEach(id => { present[id] = true; });
    const extras = EXTRA_GROUPS.filter(g => present[g.id]);
    const rest = NATIVE_GROUPS.filter(g => PRESET_IDS.indexOf(g.id) === -1);
    const presets = [
      { id: "european", label: "Ethnic European", preset: true },
      { id: "jewish", label: "Ethnic Jewish", preset: true },
      { id: ALL_ID, label: "All other groups", preset: true }
    ];
    return presets.concat(rest).concat(extras);
  }

  function presentIdsFromSides(sides) {
    return (sides || []).map(s => s && s.id).filter(Boolean);
  }

  // Build a normalized group list from a city or a sides-layout region.
  // A finite total (including 0) is Oracle data. A missing total is no data,
  // never a typed zero.
  function groupsFromEntity(entity) {
    const sides = (entity && entity.sides) || [];
    const bySide = entity && entity.totals && entity.totals.by_side || {};
    const groups = [];
    sides.forEach(side => {
      if (!side || !side.id) return;
      const tot = bySide[side.id] || {};
      const rec = {
        id: side.id,
        label: normalizeAfricanLabel(side.id, side.label),
        color: side.color || null
      };
      if (hasAmount(tot.total)) {
        rec.amount = Number(tot.total);
        rec.status = Number(tot.total) === 0 ? "zero" : "ok";
        rec.currency = tot.currency || entity.currency || null;
      } else if (hasAmount(tot.total_usd) && Array.isArray(tot.currencies) && tot.currencies.length > 1) {
        // Converted USD display amount for mixed-currency sides (e.g. Germany European).
        // Currency is USD, so it will not be ratioed against a local-currency side.
        rec.amount = Number(tot.total_usd);
        rec.status = "ok";
        rec.currency = "USD";
        rec.amountIsConverted = true;
      } else {
        rec.amount = null;
        rec.status = "no-data";
        rec.currency = tot.currency || entity.currency || null;
      }
      rec.per_person = hasAmount(tot.per_person) ? Number(tot.per_person) : null;
      rec.denominator = hasDenom(tot.denominator) ? Number(tot.denominator) : null;
      groups.push(rec);
    });
    return groups;
  }

  function byId(groups, id) {
    for (let i = 0; i < (groups || []).length; i++) {
      if (groups[i] && groups[i].id === id) return groups[i];
    }
    return null;
  }

  // 'All' is the mechanical sum of every non-selected group present in the
  // record. Per-capita is shown only when every summed group has a denominator.
  function allGroup(groups, excludeId) {
    const parts = (groups || []).filter(g => g && g.id !== excludeId);
    const missingAmount = parts.filter(g => !hasAmount(g.amount));
    const missingDenom = parts.filter(g => !hasDenom(g.denominator));
    const summed = parts.filter(g => hasAmount(g.amount));
    const amount = missingAmount.length ? null : summed.reduce((s, g) => s + Number(g.amount), 0);
    // If some present groups have no amount (no-data sides), All cannot be
    // a complete sum; still sum the sourced amounts and flag incompleteness?
    // Rule: All is the sum of every non-selected group. A no-data side is not
    // a number, so All is amounts-only incomplete — we treat All as the sum
    // of groups that have an Oracle amount (including 0) and, for per-capita,
    // require every summed group (those in the sum) to have a denominator.
    // Groups with no-data are omitted from the sum, not counted as 0, and
    // listed in the reason if we cannot include them.
    const complete = missingAmount.length === 0;
    const used = complete ? parts : summed;
    const usedAmount = used.reduce((s, g) => s + Number(g.amount), 0);
    const allHaveDenom = used.length > 0 && used.every(g => hasDenom(g.denominator));
    let perPerson = null;
    let denominator = null;
    let perCapitaReason = null;
    if (allHaveDenom && complete) {
      denominator = used.reduce((s, g) => s + Number(g.denominator), 0);
      perPerson = denominator ? usedAmount / denominator : null;
    } else {
      const lacked = (complete ? missingDenom : missingAmount.concat(missingDenom))
        .map(g => g.label || g.id);
      const unique = [];
      lacked.forEach(n => { if (unique.indexOf(n) === -1) unique.push(n); });
      if (!complete && missingAmount.length) {
        perCapitaReason = "All is amounts only because some non-selected groups have no sourced amount (" +
          missingAmount.map(g => g.label || g.id).join(", ") + ").";
      } else if (missingDenom.length) {
        perCapitaReason = "All is amounts only because these non-selected groups have no Oracle denominator: " +
          missingDenom.map(g => g.label || g.id).join(", ") + ".";
      } else if (!used.length) {
        perCapitaReason = "All has no sourced amounts to sum.";
      }
    }
    const status = !used.length && !complete ? "no-data"
      : (hasAmount(usedAmount) && Number(usedAmount) === 0 && complete ? "zero" : (complete ? "ok" : "ok"));
    return {
      id: ALL_ID,
      label: "All other groups",
      color: COLOR_ALL,
      amount: used.length ? usedAmount : null,
      status: used.length ? status : "no-data",
      per_person: perPerson,
      denominator: denominator,
      perCapitaReason: perCapitaReason,
      parts: used.map(g => g.id),
      omitted_no_data: missingAmount.map(g => g.id),
      complete: complete
    };
  }

  function resolveGroup(groups, id, otherId) {
    if (id === ALL_ID) return allGroup(groups, otherId);
    const g = byId(groups, id);
    if (!g) {
      return {
        id,
        label: knownLabel(id),
        color: null,
        amount: null,
        status: "no-data",
        per_person: null,
        denominator: null
      };
    }
    return g;
  }

  function hasEuropeanSide(a, b) {
    const scale = financeScale();
    if (scale && typeof scale.isEuropeanGroupId === "function") {
      return scale.isEuropeanGroupId(a && a.id) || scale.isEuropeanGroupId(b && b.id);
    }
    return !!(a && a.id === "european") || !!(b && b.id === "european");
  }

  function currenciesClash(a, b) {
    return !!(a && b && a.currency && b.currency && a.currency !== b.currency);
  }

  const POOLED_BASIS_NOTE = "Per person, using groups with official population figures";

  function perPersonValue(group) {
    if (!group || group.per_person == null || group.per_person === "") return null;
    const n = Number(group.per_person);
    return isFinite(n) ? n : null;
  }

  function isEuropeanId(id) {
    const scale = financeScale();
    if (scale && typeof scale.isEuropeanGroupId === "function") return scale.isEuropeanGroupId(id);
    const raw = String(id == null ? "" : id).toLowerCase();
    return raw === "european" || raw.startsWith("european_") || raw.startsWith("heritage_");
  }

  // Sum of funding / sum of population for every non-European group that has
  // both an amount and an official denominator. A missing amount is not zero.
  // A group in another currency is left out.
  function pooledNonEuropean(groups, european) {
    const euroCur = european && european.currency;
    const parts = (groups || []).filter(g => {
      if (!g || isEuropeanId(g.id) || g.id === ALL_ID) return false;
      if (g.status === "no-data" || !hasAmount(g.amount)) return false;
      if (!hasDenom(g.denominator)) return false;
      if (euroCur && g.currency && g.currency !== euroCur) return false;
      return true;
    });
    if (!parts.length) return null;
    const amount = parts.reduce((s, g) => s + Number(g.amount), 0);
    const den = parts.reduce((s, g) => s + Number(g.denominator), 0);
    if (!den) return null;
    return { perPerson: amount / den, ids: parts.map(g => g.id) };
  }

  function leanFromPerPerson(euroPc, otherPc, roles) {
    const scale = financeScale();
    const pending = (scale && scale.FINANCE_PENDING_COLOR) || "#e6e8eb";
    if (euroPc == null || otherPc == null || !isFinite(Number(euroPc)) || !isFinite(Number(otherPc))) {
      return { applies: false, color: pending, L: null, reason: "no-per-person", roles: roles || null, europeanValue: null, otherValue: null };
    }
    const L = scale && typeof scale.leanL === "function" ? scale.leanL(euroPc, otherPc) : 0;
    const color = scale && typeof scale.colorForL === "function" ? scale.colorForL(L) : pending;
    return { applies: true, color: color, L: L, reason: null, roles: roles || null, europeanValue: Number(euroPc), otherValue: Number(otherPc) };
  }

  // Map colour never comes from raw totals.
  // 1. Both selected groups have per-person values → L = log2(other / european).
  // 2. The selected comparison group has no denominator → pooled per-capita of
  //    every non-European group that does, against Ethnic European per-capita.
  // 3. Otherwise no per-person comparison is possible (grey).
  function mapColourBasis(groups, a, b) {
    const scale = financeScale();
    const roles = scale && typeof scale.assignComparisonRoles === "function"
      ? scale.assignComparisonRoles(a, b)
      : null;
    const euroPc = perPersonValue(roles && roles.europeanRole);
    const otherPc = perPersonValue(roles && roles.nonEuropeanRole);
    if (euroPc != null && otherPc != null) {
      return { basis: "pair", europeanPerPerson: euroPc, otherPerPerson: otherPc, note: "", pooledIds: null, roles: roles };
    }
    const euroGroup = (groups || []).filter(g => g && isEuropeanId(g.id) && perPersonValue(g) != null)[0] || null;
    const pool = euroGroup ? pooledNonEuropean(groups, euroGroup) : null;
    if (euroGroup && pool) {
      return {
        basis: "pooled",
        europeanPerPerson: perPersonValue(euroGroup),
        otherPerPerson: pool.perPerson,
        note: POOLED_BASIS_NOTE,
        pooledIds: pool.ids,
        roles: roles
      };
    }
    return { basis: "none", europeanPerPerson: null, otherPerPerson: null, note: "", pooledIds: null, roles: roles };
  }

  // Finances scale (HarmFinanceScale) uses Media's colours: purple antinonwhite, cyan antiwhite.
  // Ethnic European receives less per person → antiwhite (cyan, L > 0).
  // Ethnic European receives more per person → antinonwhite (purple, L < 0).
  // Raw totals never colour the scale.
  function europeanLean(a, b) {
    const scale = financeScale();
    const pending = (scale && scale.FINANCE_PENDING_COLOR) || "#e6e8eb";
    if (!a || !b) return { applies: false, color: COLOR_NODATA, L: null, reason: "no-data", roles: null };
    const roles = scale && typeof scale.assignComparisonRoles === "function"
      ? scale.assignComparisonRoles(a, b)
      : null;
    if (currenciesClash(a, b)) {
      return { applies: false, color: pending, L: null, reason: "currency", roles: roles };
    }
    const aMissing = a.status === "no-data" || !hasAmount(a.amount);
    const bMissing = b.status === "no-data" || !hasAmount(b.amount);
    if (aMissing || bMissing) {
      return { applies: false, color: COLOR_NODATA, L: null, reason: "no-data", roles: roles };
    }
    if (Number(a.amount) === 0 && Number(b.amount) === 0) {
      return { applies: false, color: COLOR_ZERO, L: 0, reason: "zero", roles: roles };
    }
    const basis = mapColourBasis([a, b], a, b);
    if (basis.basis === "none") {
      return { applies: false, color: pending, L: null, reason: "no-per-person", roles: roles };
    }
    return leanFromPerPerson(basis.europeanPerPerson, basis.otherPerPerson, roles);
  }

  function colorForRatio(a, b) {
    return europeanLean(a, b).color;
  }

  function compareGroups(groups, aId, bId) {
    const pair = normalizePair(aId, bId);
    const a = resolveGroup(groups, pair.a, pair.b);
    const b = resolveGroup(groups, pair.b, pair.a);
    const aHas = hasAmount(a.amount);
    const bHas = hasAmount(b.amount);
    const aNo = a.status === "no-data" || !aHas;
    const bNo = b.status === "no-data" || !bHas;
    // True zero is hasAmount 0, status zero — not no-data.
    const aMissing = a.status === "no-data";
    const bMissing = b.status === "no-data";

    const clash = currenciesClash(a, b);
    const basis = (!aMissing && !bMissing && !clash && !(Number(a.amount) === 0 && Number(b.amount) === 0))
      ? mapColourBasis(groups, a, b)
      : null;
    let mapStatus;
    if (aMissing || bMissing) mapStatus = "no-data";
    else if (Number(a.amount) === 0 && Number(b.amount) === 0) mapStatus = "zero";
    else if (clash) mapStatus = "currency";
    else if (basis && basis.basis === "pair") mapStatus = "ratio";
    else if (basis && basis.basis === "pooled") mapStatus = "pooled";
    else mapStatus = "no-per-person";

    const absoluteGap = (!aMissing && !bMissing && !clash) ? (Number(a.amount) - Number(b.amount)) : null;

    let perCapitaGap = null;
    let perCapitaRatio = null;
    let perCapitaReason = null;
    const aPc = a.per_person;
    const bPc = b.per_person;
    if (aMissing || bMissing) {
      perCapitaReason = (aMissing && bMissing)
        ? "No data for either selected group."
        : (aMissing
          ? "No data for " + a.label + "."
          : "No data for " + b.label + ".");
    } else if (clash) {
      perCapitaReason = "No cross-currency ratio is shown.";
    } else if (a.id === ALL_ID && a.perCapitaReason && aPc == null) {
      perCapitaReason = a.perCapitaReason;
    } else if (b.id === ALL_ID && b.perCapitaReason && bPc == null) {
      perCapitaReason = b.perCapitaReason;
    } else if (aPc == null || bPc == null) {
      const lacked = [];
      if (aPc == null) lacked.push(a.label);
      if (bPc == null) lacked.push(b.label);
      perCapitaReason = "Per-person figures and ratios are shown only where both groups have Oracle denominators. Missing for: " +
        lacked.join(", ") + ".";
    } else {
      perCapitaGap = aPc - bPc;
      perCapitaRatio = Number(bPc) === 0 ? null : aPc / bPc;
    }

    const pending = (financeScale() && financeScale().FINANCE_PENDING_COLOR) || "#e6e8eb";
    const lean = (basis && basis.basis !== "none")
      ? leanFromPerPerson(basis.europeanPerPerson, basis.otherPerPerson, basis.roles)
      : europeanLean(a, b);
    const color = mapStatus === "no-data" ? COLOR_NODATA
      : mapStatus === "zero" ? COLOR_ZERO
      : mapStatus === "no-per-person" ? pending
      : lean.color;
    const roles = lean.roles || (financeScale() && financeScale().assignComparisonRoles
      ? financeScale().assignComparisonRoles(a, b) : null);
    const swatch = (group) => (financeScale() && financeScale().roleColorFor)
      ? financeScale().roleColorFor(group, roles) : (group && group.color);

    return {
      a: pair.a,
      b: pair.b,
      aGroup: a,
      bGroup: b,
      aAmount: aMissing ? null : a.amount,
      bAmount: bMissing ? null : b.amount,
      aPerPerson: aPc,
      bPerPerson: bPc,
      aDenominator: a.denominator,
      bDenominator: b.denominator,
      absoluteGap: absoluteGap,
      perCapitaGap: perCapitaGap,
      perCapitaRatio: perCapitaRatio,
      perCapitaReason: perCapitaReason,
      mapStatus: mapStatus,
      color: color,
      roles: roles,
      aSwatch: swatch(a),
      bSwatch: swatch(b),
      thermoApplies: mapStatus === "no-per-person" ? false : lean.applies,
      thermoL: mapStatus === "no-per-person" ? null : lean.L,
      thermoReason: mapStatus === "no-per-person" ? "no-per-person" : lean.reason,
      perCapitaBasis: basis ? basis.basis : null,
      perCapitaBasisNote: basis && basis.note ? basis.note : "",
      pooledGroupIds: basis && basis.pooledIds ? basis.pooledIds : null
    };
  }

  function compareEntity(entity, aId, bId) {
    const groups = groupsFromEntity(entity);
    if (entity && entity.currency) {
      groups.forEach(g => { if (g && !g.currency) g.currency = entity.currency; });
    }
    return compareGroups(groups, aId, bId);
  }

  let currentPair = { a: DEFAULT_A, b: DEFAULT_B };
  const listeners = [];

  function getPair() {
    return { a: currentPair.a, b: currentPair.b };
  }

  function setPair(a, b) {
    const next = normalizePair(a, b);
    const prev = currentPair;
    currentPair = next;
    if (prev.a !== next.a || prev.b !== next.b) {
      listeners.slice().forEach(fn => {
        try { fn(next); } catch (err) { /* keep other listeners */ }
      });
    }
    return next;
  }

  function onChange(fn) {
    if (typeof fn === "function") listeners.push(fn);
    return function unsubscribe() {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }


  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function optionHtml(presentIds, selectedId, otherId, noDataIds) {
    const noData = noDataIds || {};
    return optionsFor(presentIds).map(o => {
      const isNoData = o.id !== ALL_ID && !!noData[o.id];
      const disabled = (o.id === otherId || isNoData) ? " disabled" : "";
      const sel = o.id === selectedId ? " selected" : "";
      const cls = isNoData ? ' class="fv-option-nodata"' : "";
      return `<option value="${escapeHtml(o.id)}"${sel}${disabled}${cls}>${escapeHtml(o.label)}</option>`;
    }).join("");
  }

  function allGroupNote(groups, excludeId, tr) {
    const tfn = typeof tr === "function" ? tr : function (k, fb) { return fb || k; };
    const all = allGroup(groups, excludeId);
    const included = (all.parts || []).map(id => knownLabel(id));
    const omitted = [knownLabel(excludeId)].concat((all.omitted_no_data || []).map(id => knownLabel(id)));
    const omittedTxt = omitted.filter(Boolean).join(", ");
    if (!included.length) {
      let s = tfn("compare_all_note_none", "All other groups has no sourced amounts to include. It omits {omitted}.");
      return s.split("{omitted}").join(omittedTxt);
    }
    let s = tfn("compare_all_note", "All other groups includes {included}. It omits {omitted}.");
    return s.split("{included}").join(included.join(", ")).split("{omitted}").join(omittedTxt);
  }

  function renderControls(prefix, pair, presentIds, t, groups) {
    const tr = typeof t === "function" ? t : function (k, fb) { return fb || k; };
    const p = normalizePair(pair && pair.a, pair && pair.b);
    const noData = {};
    (groups || []).forEach(g => {
      if (g && g.id && (g.status === "no-data" || !hasAmount(g.amount))) noData[g.id] = true;
    });
    const pacificAmount = (groups || []).some(g => g && g.id === "pacific" && hasAmount(g.amount));
    if (!pacificAmount) noData.pacific = true;
    const allSelected = p.a === ALL_ID || p.b === ALL_ID;
    const excludeId = p.a === ALL_ID ? p.b : p.a;
    const note = (allSelected && groups && groups.length)
      ? `<p class="fv-all-note">${escapeHtml(allGroupNote(groups, excludeId, tr))}</p>`
      : "";
    return `<section class="fv-comparator" data-cmp-prefix="${escapeHtml(prefix)}" aria-label="${escapeHtml(tr("compare_aria", "Compare funding groups"))}">
      <h3 class="fv-h fv-compare-h">${escapeHtml(tr("compare_h", "Compare groups"))}</h3>
      <div class="fv-comparator-row">
        <div class="fv-comparator-pick">
          <label for="${escapeHtml(prefix)}-a">${escapeHtml(tr("compare_a", "Group A"))}</label>
          <select id="${escapeHtml(prefix)}-a" aria-label="${escapeHtml(tr("compare_a", "Group A"))}">${optionHtml(presentIds, p.a, p.b, noData)}</select>
        </div>
        <span class="fv-compare-vs">${escapeHtml(tr("compare_vs", "vs"))}</span>
        <div class="fv-comparator-pick">
          <label for="${escapeHtml(prefix)}-b">${escapeHtml(tr("compare_b", "Group B"))}</label>
          <select id="${escapeHtml(prefix)}-b" aria-label="${escapeHtml(tr("compare_b", "Group B"))}">${optionHtml(presentIds, p.b, p.a, noData)}</select>
        </div>
      </div>
      ${note}
      <p class="fv-crosswalk"><span class="fv-crosswalk-k">${escapeHtml(tr("crosswalk_h", "Demographics crosswalk"))}.</span> ${escapeHtml(tr("crosswalk_note", crosswalkNote()))}</p>
    </section>`;
  }

  function bindControls(prefix, onPick) {
    const a = document.getElementById(prefix + "-a");
    const b = document.getElementById(prefix + "-b");
    if (!a || !b) return;
    function apply() {
      const next = setPair(a.value, b.value);
      if (typeof onPick === "function") onPick(next);
    }
    a.addEventListener("change", apply);
    b.addEventListener("change", apply);
  }


  const EN_CURRENCY = {
    USD: { one: "dollar", other: "dollars" },
    EUR: { one: "euro", other: "euros" },
    GBP: { one: "pound", other: "pounds" },
    CAD: { one: "Canadian dollar", other: "Canadian dollars" },
    AUD: { one: "Australian dollar", other: "Australian dollars" },
    NZD: { one: "New Zealand dollar", other: "New Zealand dollars" }
  };

  function pluralCategory(n, loc) {
    const lang = String(loc || "en").toLowerCase().slice(0, 2);
    const value = Math.abs(Number(n));
    if (!isFinite(value)) return "other";
    const i = Math.floor(value + 1e-9);
    const mod10 = i % 10;
    const mod100 = i % 100;
    if (lang === "ru" || lang === "uk") {
      if (mod10 === 1 && mod100 !== 11) return "one";
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "few";
      return "many";
    }
    if (lang === "pl") {
      if (i === 1) return "one";
      if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "few";
      return "many";
    }
    if (lang === "fr") return (i === 0 || i === 1) ? "one" : "other";
    return i === 1 ? "one" : "other";
  }

  function roundedRatio(rawRatio) {
    const n = Number(rawRatio);
    if (!isFinite(n) || n <= 0) return n;
    if (n >= 10) {
      const exp = Math.floor(Math.log10(n));
      const factor = Math.pow(10, exp - 2);
      return Math.round(n / factor) * factor;
    }
    return Math.round(n * 10) / 10;
  }

  function currencyUnit(code, n, loc, tfn) {
    const c = String(code || "USD").toUpperCase();
    const cat = pluralCategory(n, loc);
    const en = EN_CURRENCY[c] || { one: c, other: c };
    const fb = en[cat] || en.other || c;
    const key = "currency_" + c.toLowerCase() + "_" + cat;
    let s = tfn(key, fb);
    if (!s || s === key) {
      const otherKey = "currency_" + c.toLowerCase() + "_other";
      s = tfn(otherKey, en.other || c);
      if (!s || s === otherKey) s = fb;
    }
    return s;
  }

  function comparisonCurrency(cmp) {
    const a = cmp && cmp.aGroup && cmp.aGroup.currency;
    const b = cmp && cmp.bGroup && cmp.bGroup.currency;
    return String(a || b || "USD").toUpperCase();
  }

  function fillTpl(template, vars) {
    let s = template;
    Object.keys(vars || {}).forEach(k => {
      s = s.split("{" + k + "}").join(vars[k] == null ? "" : String(vars[k]));
    });
    return s;
  }

  function renderRatioHtml(text, term) {
    const phrase = term || "";
    if (!phrase || String(text).indexOf(phrase) === -1) return escapeHtml(text);
    const parts = String(text).split(phrase);
    const tip = `<span class="term-def" tabindex="0" role="button" data-tip="finances.preservation_tip">${escapeHtml(phrase)}</span>`;
    return parts.map(escapeHtml).join(tip);
  }

  function formatSigRatio(value, loc) {
    const n = Number(value);
    if (!isFinite(n) || n <= 0) return null;
    if (n >= 10) {
      const exp = Math.floor(Math.log10(n));
      const factor = Math.pow(10, exp - 2);
      const rounded = Math.round(n / factor) * factor;
      const locName = loc || "en";
      if (rounded >= 100) return harmNumbers().formatNumber(Math.round(rounded), locName, { maximumFractionDigits: 0 });
      return harmNumbers().formatNumber(Number(rounded.toPrecision(3)), locName);
    }
    return harmNumbers().formatNumber(n, loc || "en", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }

  // Build the Compare Groups per-person ratio line and sentence from live
  // figures. The higher-spending group always leads, regardless of A/B slot.
  // Same-group, missing, or zero values produce an empty state and no ratio.
  function formatCompareRatio(cmp, tr, loc, perFmt) {
    const tfn = typeof tr === "function" ? tr : function (k, fb) { return fb || k; };
    const per = typeof perFmt === "function" ? perFmt : String;
    const empty = (key, fb, vars) => {
      let s = tfn(key, fb);
      if (vars) Object.keys(vars).forEach(k => { s = s.split("{" + k + "}").join(vars[k]); });
      return { empty: true, line: s, sentence: "", tooltip: "", text: s };
    };
    if (!cmp || !cmp.aGroup || !cmp.bGroup) {
      return empty("cmp_ratio_same", "Pick two different groups to compare.");
    }
    if (cmp.aGroup.id === cmp.bGroup.id) {
      return empty("cmp_ratio_same", "Pick two different groups to compare.");
    }
    const aPc = cmp.aPerPerson;
    const bPc = cmp.bPerPerson;
    const aBad = !cmp.aGroup || cmp.aGroup.status === "no-data" || cmp.aGroup.status === "zero" ||
      aPc == null || !isFinite(Number(aPc)) || Number(aPc) === 0;
    const bBad = !cmp.bGroup || cmp.bGroup.status === "no-data" || cmp.bGroup.status === "zero" ||
      bPc == null || !isFinite(Number(bPc)) || Number(bPc) === 0;
    if (aBad || bBad) {
      const names = [];
      if (aBad) names.push(cmp.aGroup.label);
      if (bBad) names.push(cmp.bGroup.label);
      return empty("cmp_ratio_no_data", "No funding data recorded yet for {group}.", { group: names.join(" and ") });
    }
    const aName = cmp.aGroup.label;
    const bName = cmp.bGroup.label;
    const dollars = aName + " " + per(aPc) + " vs " + bName + " " + per(bPc);
    const aHigh = Number(aPc) > Number(bPc);
    const high = aHigh ? cmp.aGroup : cmp.bGroup;
    const low = aHigh ? cmp.bGroup : cmp.aGroup;
    const highPc = aHigh ? Number(aPc) : Number(bPc);
    const lowPc = aHigh ? Number(bPc) : Number(aPc);
    const rawRatio = (Number(aPc) === Number(bPc) || lowPc === 0) ? 1 : (highPc / lowPc);
    const ratioTxt = formatSigRatio(rawRatio, loc);
    const roundsToOne = !isFinite(rawRatio) || rawRatio <= 0 ? false
      : (rawRatio >= 10 ? false : Math.abs(Math.round(rawRatio * 10) / 10 - 1) < 1e-9)
        || Number(aPc) === Number(bPc);
    if (roundsToOne) {
      const line = tfn("cmp_ratio_equal", "1 to 1");
      return { empty: false, line: line, sentence: "", tooltip: dollars, text: line };
    }
    const shown = roundedRatio(rawRatio);
    const code = comparisonCurrency(cmp);
    const units = currencyUnit(code, shown, loc, tfn);
    const unit = currencyUnit(code, 1, loc, tfn);
    const preservation = tfn("ethnocultural_preservation", "ethnocultural preservation");
    const vars = {
      high: high.label,
      low: low.label,
      ratio: ratioTxt,
      units: units,
      unit: unit,
      preservation: preservation
    };
    const line = fillTpl(
      tfn("cmp_ratio_line", "{high} vs {low}: {ratio} {units} to 1 {unit} per person spent on {preservation}"),
      vars
    );
    const sentence = fillTpl(
      tfn("cmp_ratio_sentence", "For every {ratio} {units} spent by the {high} community on {preservation}, the {low} community spends 1 {unit}."),
      vars
    );
    return {
      empty: false, line: line, sentence: sentence, tooltip: dollars, text: line,
      ratioDisplay: ratioTxt, high: high, low: low, preservation: preservation
    };
  }

  function tooltipText(cmp, name, moneyFmt, perFmt) {
    const title = name || "";
    if (!cmp || cmp.mapStatus === "no-data") {
      const who = [];
      if (cmp && cmp.aGroup && cmp.aGroup.status === "no-data") who.push(cmp.aGroup.label);
      if (cmp && cmp.bGroup && cmp.bGroup.status === "no-data") who.push(cmp.bGroup.label);
      const detail = who.length ? "No data for " + who.join(", ") + "." : "No data.";
      return title + (title ? " — " : "") + detail + " That is not a zero.";
    }
    const money = typeof moneyFmt === "function" ? moneyFmt : String;
    const pc = typeof perFmt === "function" ? perFmt : String;
    const bits = [title, (cmp.aGroup.label) + " " + money(cmp.aAmount) + " vs " + cmp.bGroup.label + " " + money(cmp.bAmount)];
    const ratio = formatCompareRatio(cmp, null, undefined, pc);
    if (ratio && ratio.tooltip) bits.push("Per person " + ratio.tooltip);
    if (ratio && !ratio.empty && ratio.line) bits.push(ratio.line);
    else if (ratio && ratio.empty) bits.push(ratio.line);
    else if (cmp.perCapitaReason) bits.push(cmp.perCapitaReason);
    if (cmp.mapStatus === "zero") bits.push("Oracle reports 0 for both groups.");
    if (cmp.perCapitaBasis === "pooled" && cmp.perCapitaBasisNote) bits.push(cmp.perCapitaBasisNote);
    if (cmp.mapStatus === "no-per-person") bits.push("No per-person data");
    return bits.filter(Boolean).join(" — ");
  }


  function renderCompareThermometer(cmp, tr) {
    const htmlFn = (typeof window !== "undefined" && typeof window.mediaThermometerHtml === "function")
      ? window.mediaThermometerHtml
      : null;
    const title = (typeof window !== "undefined" && window.t)
      ? window.t("finances.scale_title")
      : "Antiwhite funding bias index";
    const note = (!cmp || !cmp.thermoApplies)
      ? (cmp && cmp.thermoReason === "no-per-person"
        ? tr("map_no_per_person", "No per-person data")
        : tr("thermo_note", "Thermometer applies to comparisons with Ethnic European."))
      : "";
    if (!htmlFn) {
      return note ? `<p class="fv-thermo-note">${escapeHtml(note)}</p>` : "";
    }
    const scale = financeScale();
    const ends = (cmp && cmp.roles && scale && typeof scale.thermometerEndLabels === "function")
      ? scale.thermometerEndLabels(cmp.roles, (k, fb, vars) => fillTpl(tr(k, fb), vars))
      : { namedEnds: false };
    return htmlFn({
      scale: "finance",
      title: title,
      compact: true,
      draft: false,
      L: (cmp && cmp.thermoApplies) ? cmp.thermoL : null,
      notMeasured: !(cmp && cmp.thermoApplies),
      notMeasuredText: note || undefined,
      plainEnds: !!ends.namedEnds,
      minusLabel: ends.minus || undefined,
      plusLabel: ends.plus || undefined
    });
  }

  function renderResult(cmp, fmt) {
    const tr = (fmt && fmt.t) || function (k, fb) { return fb || k; };
    const money = (fmt && fmt.money) || String;
    const per = (fmt && fmt.per) || String;
    const ratioLoc = (fmt && fmt.locale) || (typeof window !== "undefined" && typeof window.currentLocale === "function" ? window.currentLocale() : "en");
    const ratio = (fmt && fmt.ratio) || function (n) {
      if (n == null || !isFinite(Number(n))) return "—";
      const v = Number(n);
      if (v >= 200) return harmNumbers().formatNumber(Math.round(v), ratioLoc, { maximumFractionDigits: 0 });
      return harmNumbers().formatNumber(Math.round(v * 10) / 10, ratioLoc, { minimumFractionDigits: 0, maximumFractionDigits: 1 });
    };
    if (!cmp) return "";
    if (cmp.mapStatus === "no-data") {
      return `<div class="fv-compare-result fv-compare-nodata">
        <p class="fv-compare-status">${escapeHtml(tr("compare_no_data", "No data"))}</p>
        <p class="fv-desc">${escapeHtml(cmp.perCapitaReason || tr("compare_no_data_detail", "A missing group is not shown as zero."))}</p>
      </div>`;
    }
    const aName = cmp.aGroup.label;
    const bName = cmp.bGroup.label;
    const moneyFor = (fmt && fmt.moneyFor) || function (g, n) { return money(n); };
    const vsLine = aName + " " + moneyFor(cmp.aGroup, cmp.aAmount) + " vs " + bName + " " + moneyFor(cmp.bGroup, cmp.bAmount);
    if (cmp.mapStatus === "currency") {
      return `<div class="fv-compare-result fv-gap">
        <h4>${escapeHtml(aName)} ${escapeHtml(tr("compare_vs", "vs"))} ${escapeHtml(bName)}</h4>
        <div class="fv-gap-pair">
          <div>
            <div class="fv-gap-k">${escapeHtml(tr("compare_absolute", "Absolute gap"))}</div>
            <p>${escapeHtml(vsLine)}</p>
          </div>
          <div>
            <div class="fv-gap-k">${escapeHtml(tr("compare_per_person", "Per-person gap"))}</div>
            <p class="fv-ratio-empty" id="fv-compare-ratio">${escapeHtml(tr("no_cross_currency_ratio", "No cross-currency ratio is shown."))}</p>
          </div>
        </div>
      </div>`;
    }
    const loc = (fmt && fmt.locale) || undefined;
    const ratioInfo = formatCompareRatio(cmp, tr, loc, per);
    let pcBlock;
    const scheme = (fmt && fmt.scheme) || "thermometer";
    const thermoHtml = (scheme === "thermometer") ? renderCompareThermometer(cmp, tr) : (fmt && fmt.higherChip) || "";
    if (ratioInfo && !ratioInfo.empty) {
      const tip = ratioInfo.tooltip ? ` title="${escapeHtml(ratioInfo.tooltip)}"` : "";
      const sentence = ratioInfo.sentence
        ? `<p class="fv-ratio-sentence">${renderRatioHtml(ratioInfo.sentence, ratioInfo.preservation)}</p>`
        : "";
      pcBlock = `<div>
        <div class="fv-gap-k">${escapeHtml(tr("compare_per_person", "Per-person gap"))}</div>
        ${thermoHtml}
        <div class="fv-gap-v" id="fv-compare-ratio"${tip}>${renderRatioHtml(ratioInfo.line, ratioInfo.preservation)}</div>
        ${sentence}
      </div>`;
    } else if (ratioInfo && ratioInfo.empty) {
      const showThermo = cmp.perCapitaBasis === "pooled" || cmp.mapStatus === "no-per-person";
      pcBlock = `<div>
        <div class="fv-gap-k">${escapeHtml(tr("compare_per_person", "Per-person gap"))}</div>
        ${showThermo ? thermoHtml : ""}
        <p class="fv-ratio-empty" id="fv-compare-ratio">${escapeHtml(ratioInfo.line)}</p>
      </div>`;
    } else {
      pcBlock = `<div>
        <div class="fv-gap-k">${escapeHtml(tr("compare_amounts_only", "Amounts only"))}</div>
        <p>${escapeHtml(cmp.perCapitaReason || "")}</p>
      </div>`;
    }
    const zeroNote = cmp.mapStatus === "zero"
      ? `<p class="fv-desc">${escapeHtml(tr("compare_zero", "Oracle reports 0 for both groups."))}</p>`
      : "";
    const pooledFallback = cmp.perCapitaBasisNote || "Per person, using groups with official population figures";
    const pooledText = tr("map_per_person_pooled", pooledFallback);
    const pooledNote = cmp.perCapitaBasis === "pooled"
      ? `<p class="fv-desc">${escapeHtml(pooledText && pooledText.indexOf("map_per_person_pooled") === -1 ? pooledText : pooledFallback)}</p>`
      : "";
    return `<div class="fv-compare-result fv-gap">
      <h4>${escapeHtml(aName)} ${escapeHtml(tr("compare_vs", "vs"))} ${escapeHtml(bName)}</h4>
      ${zeroNote}
      <div class="fv-gap-pair">
        <div>
          <div class="fv-gap-k">${escapeHtml(tr("compare_absolute", "Absolute gap"))}</div>
          <div class="fv-gap-v">${escapeHtml(money(cmp.absoluteGap))}</div>
          <p>${escapeHtml(vsLine)}</p>
        </div>
        ${pcBlock}
      </div>
      ${pooledNote}
    </div>`;
  }

  const api = {
    ALL_ID, DEFAULT_A, DEFAULT_B, NATIVE_GROUPS, EXTRA_GROUPS, PRESET_IDS,
    CROSSWALK, COLOR_NODATA, COLOR_ZERO, COLOR_ALL,
    hasAmount, hasDenom, titleCaseEthnicLabel, normalizeAfricanLabel, knownLabel, normalizePair,
    formatSigRatio, formatCompareRatio, renderRatioHtml, pluralCategory, currencyUnit, europeanLean, mapColourBasis, allGroupNote,
    isFraternalInsurerRecord, scrubFraternalText,
    isDefaultPair, crosswalkFor, crosswalkNote, optionsFor, presentIdsFromSides,
    groupsFromEntity, allGroup, resolveGroup, compareGroups, compareEntity,
    colorForRatio, getPair, setPair, onChange, escapeHtml, renderControls, bindControls, tooltipText, renderResult
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.HarmFinanceComparator = api;
})(typeof window !== "undefined" ? window : globalThis);
