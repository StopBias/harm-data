// Shared Finances comparator: group A vs group B for Regional and
// Municipalities. Maths are mechanical sums and divisions of Oracle
// figures only. Default pair is ethnic Jewish vs ethnic European.
(function (root) {
  "use strict";

  const ALL_ID = "all";
  const DEFAULT_A = "jewish";
  const DEFAULT_B = "european";

  const NATIVE_GROUPS = [
    { id: "european", label: "ethnic European" },
    { id: "jewish", label: "ethnic Jewish" },
    { id: "muslim", label: "Muslim" },
    { id: "chinese", label: "Chinese" },
    { id: "japanese", label: "Japanese" },
    { id: "south-asian-hindu-sikh", label: "South Asian / Hindu / Sikh" },
    { id: "african", label: "African/Black" }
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
    { ids: ["armenian"], demographics: "Caucasus" },
    { ids: ["roma", "irish-traveller", "mixed"], demographics: null }
  ];

  const COLOR_NODATA = "#9aa3ad";
  const COLOR_ZERO = "#5c6b7a";
  const COLOR_ALL = "#5a4e8c";
  const COLOR_A_HIGH = "#c01010";
  const COLOR_MID = "#f4f1ea";
  const COLOR_B_HIGH = "#0b3a6e";

  const KNOWN = {};
  NATIVE_GROUPS.concat(EXTRA_GROUPS).forEach(g => { KNOWN[g.id] = g; });

  function hasAmount(value) {
    return value != null && value !== "" && isFinite(Number(value));
  }

  function hasDenom(value) {
    return value != null && value !== "" && isFinite(Number(value)) && Number(value) !== 0;
  }

  function normalizeAfricanLabel(id, label) {
    if (id === "african") return "African/Black";
    return label || (KNOWN[id] && KNOWN[id].label) || id;
  }

  function knownLabel(id) {
    if (id === ALL_ID) return "All";
    if (KNOWN[id]) return KNOWN[id].label;
    return id;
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
    return [
      "ethnic European → European descent",
      "ethnic Jewish and Muslim → Semitic / Middle East and North Africa",
      "Chinese and Japanese → East Asian",
      "South Asian / Hindu / Sikh → South Asian",
      "African/Black → Sub-Saharan African",
      "Armenian → Caucasus",
      "Roma, Irish Traveller and Mixed have no Demographics equivalent."
    ].join(" ");
  }

  function optionsFor(presentIds) {
    const present = {};
    (presentIds || []).forEach(id => { present[id] = true; });
    const extras = EXTRA_GROUPS.filter(g => present[g.id]);
    const rest = NATIVE_GROUPS.filter(g => PRESET_IDS.indexOf(g.id) === -1);
    const presets = [
      { id: "european", label: "ethnic European", preset: true },
      { id: "jewish", label: "ethnic Jewish", preset: true },
      { id: ALL_ID, label: "All", preset: true }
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
      } else {
        rec.amount = null;
        rec.status = "no-data";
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
      label: "All",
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

  function hexToRgb(hex) {
    const h = String(hex || "").replace("#", "");
    if (h.length !== 6) return [0, 0, 0];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function rgbToHex(r, g, b) {
    const c = (n) => ("0" + Math.max(0, Math.min(255, Math.round(n))).toString(16)).slice(-2);
    return "#" + c(r) + c(g) + c(b);
  }

  function lerpColor(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }

  function colorForRatio(ratio, aAmount, bAmount) {
    if (ratio != null && isFinite(Number(ratio)) && Number(ratio) > 0) {
      const log = Math.log(Number(ratio)) / Math.log(2);
      const t = (Math.max(-3, Math.min(3, log)) + 3) / 6;
      if (t < 0.5) return lerpColor(COLOR_B_HIGH, COLOR_MID, t * 2);
      return lerpColor(COLOR_MID, COLOR_A_HIGH, (t - 0.5) * 2);
    }
    if (hasAmount(aAmount) && Number(aAmount) > 0 && hasAmount(bAmount) && Number(bAmount) === 0) {
      return COLOR_A_HIGH;
    }
    if (hasAmount(bAmount) && Number(bAmount) > 0 && hasAmount(aAmount) && Number(aAmount) === 0) {
      return COLOR_B_HIGH;
    }
    return COLOR_ZERO;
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

    let mapStatus;
    if (aMissing || bMissing) mapStatus = "no-data";
    else if (Number(a.amount) === 0 && Number(b.amount) === 0) mapStatus = "zero";
    else mapStatus = (a.per_person != null && b.per_person != null) ? "ratio" : "amounts";

    const absoluteGap = (!aMissing && !bMissing) ? (Number(a.amount) - Number(b.amount)) : null;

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

    const color = mapStatus === "no-data" ? COLOR_NODATA
      : mapStatus === "zero" ? COLOR_ZERO
      : colorForRatio(perCapitaRatio != null ? perCapitaRatio
        : (bHas && Number(b.amount) !== 0 ? Number(a.amount) / Number(b.amount) : null),
        a.amount, b.amount);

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
      color: color
    };
  }

  function compareEntity(entity, aId, bId) {
    return compareGroups(groupsFromEntity(entity), aId, bId);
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

  function optionHtml(presentIds, selectedId, otherId) {
    return optionsFor(presentIds).map(o => {
      const disabled = o.id === otherId ? " disabled" : "";
      const sel = o.id === selectedId ? " selected" : "";
      return `<option value="${escapeHtml(o.id)}"${sel}${disabled}>${escapeHtml(o.label)}</option>`;
    }).join("");
  }

  function renderControls(prefix, pair, presentIds, t) {
    const tr = typeof t === "function" ? t : function (k, fb) { return fb || k; };
    const p = normalizePair(pair && pair.a, pair && pair.b);
    return `<section class="fv-comparator" data-cmp-prefix="${escapeHtml(prefix)}" aria-label="${escapeHtml(tr("compare_aria", "Compare funding groups"))}">
      <h3 class="fv-h fv-compare-h">${escapeHtml(tr("compare_h", "Compare groups"))}</h3>
      <div class="fv-comparator-row">
        <div class="fv-comparator-pick">
          <label for="${escapeHtml(prefix)}-a">${escapeHtml(tr("compare_a", "Group A"))}</label>
          <select id="${escapeHtml(prefix)}-a" aria-label="${escapeHtml(tr("compare_a", "Group A"))}">${optionHtml(presentIds, p.a, p.b)}</select>
        </div>
        <span class="fv-compare-vs">${escapeHtml(tr("compare_vs", "vs"))}</span>
        <div class="fv-comparator-pick">
          <label for="${escapeHtml(prefix)}-b">${escapeHtml(tr("compare_b", "Group B"))}</label>
          <select id="${escapeHtml(prefix)}-b" aria-label="${escapeHtml(tr("compare_b", "Group B"))}">${optionHtml(presentIds, p.b, p.a)}</select>
        </div>
      </div>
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
    if (cmp.perCapitaRatio != null) {
      bits.push("Per person " + pc(cmp.aPerPerson) + " vs " + pc(cmp.bPerPerson) + ", about " + (Math.round(cmp.perCapitaRatio * 10) / 10) + ":1");
    } else if (cmp.perCapitaReason) {
      bits.push(cmp.perCapitaReason);
    }
    if (cmp.mapStatus === "zero") bits.push("Oracle reports 0 for both groups.");
    return bits.filter(Boolean).join(" — ");
  }


  function renderResult(cmp, fmt) {
    const tr = (fmt && fmt.t) || function (k, fb) { return fb || k; };
    const money = (fmt && fmt.money) || String;
    const per = (fmt && fmt.per) || String;
    const ratio = (fmt && fmt.ratio) || function (n) {
      if (n == null || !isFinite(Number(n))) return "—";
      const v = Number(n);
      if (v >= 200) return String(Math.round(v));
      return String(Math.round(v * 10) / 10);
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
    const vsLine = aName + " " + money(cmp.aAmount) + " vs " + bName + " " + money(cmp.bAmount);
    let pcBlock;
    if (cmp.perCapitaGap != null || cmp.perCapitaRatio != null) {
      const ratioTxt = cmp.perCapitaRatio != null ? ("about " + ratio(cmp.perCapitaRatio) + ":1") : "";
      pcBlock = `<div>
        <div class="fv-gap-k">${escapeHtml(tr("compare_per_person", "Per-person gap"))}</div>
        <div class="fv-gap-v">${escapeHtml(per(cmp.perCapitaGap))}</div>
        <p>${escapeHtml(aName + " " + per(cmp.aPerPerson) + " vs " + bName + " " + per(cmp.bPerPerson) + (ratioTxt ? "; " + ratioTxt : ""))}</p>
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
    </div>`;
  }

  const api = {
    ALL_ID, DEFAULT_A, DEFAULT_B, NATIVE_GROUPS, EXTRA_GROUPS, PRESET_IDS,
    CROSSWALK, COLOR_NODATA, COLOR_ZERO, COLOR_ALL,
    hasAmount, hasDenom, normalizeAfricanLabel, knownLabel, normalizePair,
    isDefaultPair, crosswalkFor, crosswalkNote, optionsFor, presentIdsFromSides,
    groupsFromEntity, allGroup, resolveGroup, compareGroups, compareEntity,
    colorForRatio, getPair, setPair, onChange, escapeHtml, renderControls, bindControls, tooltipText, renderResult
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.HarmFinanceComparator = api;
})(typeof window !== "undefined" ? window : globalThis);
