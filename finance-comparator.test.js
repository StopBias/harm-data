"use strict";

const assert = require("assert");
const cmp = require("./finance-comparator.js");
const data = require("./data/municipal_finances.json");

function city(id) {
  return data.cities.find(c => c.id === id);
}

// --- defaults and options ---
assert.deepStrictEqual(cmp.normalizePair(), { a: "jewish", b: "european" });
assert.deepStrictEqual(cmp.normalizePair(null, null), { a: "jewish", b: "european" });
assert.deepStrictEqual(cmp.getPair(), { a: "jewish", b: "european" });
assert.ok(cmp.isDefaultPair(cmp.getPair()));
assert.deepStrictEqual(cmp.normalizePair("jewish", "jewish"), { a: "jewish", b: "european" });
assert.deepStrictEqual(cmp.normalizePair("muslim", "muslim"), { a: "muslim", b: "jewish" });

const opts = cmp.optionsFor(["european", "jewish", "muslim", "roma", "irish-traveller"]);
assert.strictEqual(opts[0].id, "european");
assert.strictEqual(opts[1].id, "jewish");
assert.strictEqual(opts[2].id, "all");
assert.ok(opts[0].preset && opts[1].preset && opts[2].preset);
assert.ok(opts.some(o => o.id === "muslim") && opts.some(o => o.id === "roma"));
assert.ok(opts.some(o => o.id === "irish-traveller"));
assert.ok(!opts.some(o => o.id === "mixed")); // not present
assert.ok(opts.findIndex(o => o.id === "roma") > opts.findIndex(o => o.id === "african"));

assert.strictEqual(cmp.normalizeAfricanLabel("african", "African"), "African/Black (Sub-Saharan African)");
assert.strictEqual(cmp.normalizeAfricanLabel("jewish", "ethnic Jewish"), "Ethnic Jewish");

// --- crosswalk ---
assert.strictEqual(cmp.crosswalkFor("european").demographics, "European descent");
assert.strictEqual(cmp.crosswalkFor("jewish").demographics, "Semitic / Middle East and North Africa");
assert.strictEqual(cmp.crosswalkFor("muslim").demographics, "Semitic / Middle East and North Africa");
assert.strictEqual(cmp.crosswalkFor("chinese").demographics, "East Asian");
assert.strictEqual(cmp.crosswalkFor("japanese").demographics, "East Asian");
assert.strictEqual(cmp.crosswalkFor("south-asian-hindu-sikh").demographics, "South Asian");
assert.strictEqual(cmp.crosswalkFor("african").demographics, "Sub-Saharan African");
assert.strictEqual(cmp.crosswalkFor("armenian").demographics, "Caucasus");
assert.strictEqual(cmp.crosswalkFor("roma").hasEquivalent, false);
assert.strictEqual(cmp.crosswalkFor("irish-traveller").hasEquivalent, false);
assert.strictEqual(cmp.crosswalkFor("mixed").hasEquivalent, false);
const note = cmp.crosswalkNote();
assert.ok(/European descent/.test(note));
assert.ok(/Semitic \/ Middle East and North Africa/.test(note));
assert.ok(/East Asian/.test(note));
assert.ok(/South Asian/.test(note));
assert.ok(/Sub-Saharan African/.test(note));
assert.ok(/Caucasus/.test(note));
assert.ok(/no Demographics equivalent/.test(note));

// --- Calgary: all seven native groups have amounts and denominators ---
const calgary = city("calgary");
assert.ok(calgary);
const calGroups = cmp.groupsFromEntity(calgary);
assert.strictEqual(calGroups.find(g => g.id === "african").label, "African/Black (Sub-Saharan African)");

const calJE = cmp.compareEntity(calgary, "jewish", "european");
assert.strictEqual(calJE.aAmount, calgary.totals.by_side.jewish.total);
assert.strictEqual(calJE.bAmount, calgary.totals.by_side.european.total);
assert.strictEqual(calJE.aPerPerson, calgary.totals.by_side.jewish.per_person);
assert.strictEqual(calJE.bPerPerson, calgary.totals.by_side.european.per_person);
assert.strictEqual(calJE.absoluteGap, calJE.aAmount - calJE.bAmount);
assert.ok(Math.abs(calJE.perCapitaGap - (calJE.aPerPerson - calJE.bPerPerson)) < 1e-9);
assert.ok(Math.abs(calJE.perCapitaRatio - (calJE.aPerPerson / calJE.bPerPerson)) < 1e-9);
assert.strictEqual(calJE.mapStatus, "ratio");
assert.ok(calJE.color && calJE.color !== cmp.COLOR_NODATA);

// All sum for Calgary, excluding jewish: the other six native groups
const calAll = cmp.allGroup(calGroups, "jewish");
const expectedAllAmt = ["european", "african", "chinese", "japanese", "south-asian-hindu-sikh", "muslim"]
  .reduce((s, id) => s + calgary.totals.by_side[id].total, 0);
const expectedAllDen = ["european", "african", "chinese", "japanese", "south-asian-hindu-sikh", "muslim"]
  .reduce((s, id) => s + calgary.totals.by_side[id].denominator, 0);
assert.strictEqual(calAll.amount, expectedAllAmt);
assert.strictEqual(calAll.denominator, expectedAllDen);
assert.ok(Math.abs(calAll.per_person - expectedAllAmt / expectedAllDen) < 1e-9);
assert.strictEqual(calAll.complete, true);
assert.ok(!calAll.perCapitaReason);

const calJAll = cmp.compareEntity(calgary, "jewish", "all");
assert.strictEqual(calJAll.bAmount, expectedAllAmt);
assert.ok(calJAll.bPerPerson != null);
assert.ok(calJAll.perCapitaRatio != null);
assert.ok(Math.abs(calJAll.perCapitaRatio - (calJAll.aPerPerson / calJAll.bPerPerson)) < 1e-9);
assert.strictEqual(calJAll.mapStatus, "ratio");

// --- Dublin: All cannot have per-capita (several groups lack denominators) ---
const dublin = city("dublin");
const dubGroups = cmp.groupsFromEntity(dublin);
const dubAll = cmp.allGroup(dubGroups, "jewish");
const dubExpectedAmt = ["european", "african", "chinese", "japanese", "south-asian-hindu-sikh", "muslim", "irish-traveller"]
  .reduce((s, id) => s + dublin.totals.by_side[id].total, 0);
assert.strictEqual(dubAll.amount, dubExpectedAmt);
assert.strictEqual(dubAll.per_person, null);
assert.strictEqual(dubAll.denominator, null);
assert.ok(/no Oracle denominator/.test(dubAll.perCapitaReason));
assert.ok(/Chinese/.test(dubAll.perCapitaReason));
assert.ok(/Irish Traveller/.test(dubAll.perCapitaReason));

const dubJAll = cmp.compareEntity(dublin, "jewish", "all");
assert.strictEqual(dubJAll.bAmount, dubExpectedAmt);
assert.ok(dubJAll.bPerPerson == null);
assert.ok(dubJAll.perCapitaRatio == null);
assert.ok(/denominat/.test(dubJAll.perCapitaReason));
assert.strictEqual(dubJAll.mapStatus, "pooled");
assert.ok(/official population figures/.test(dubJAll.perCapitaBasisNote));

// Dublin jewish vs european: jewish has no denominator, so no ratio
const dubJE = cmp.compareEntity(dublin, "jewish", "european");
assert.strictEqual(dubJE.aAmount, 1505141);
assert.strictEqual(dubJE.bAmount, 4656956);
assert.ok(dubJE.aPerPerson == null);
assert.strictEqual(dubJE.bPerPerson, 27.029);
assert.ok(dubJE.perCapitaRatio == null);
assert.ok(/both groups have Oracle denominators/.test(dubJE.perCapitaReason));
assert.strictEqual(dubJE.mapStatus, "pooled");
assert.ok(dubJE.thermoL > 0, "Dublin pool is antiwhite, not the raw-total colour");
assert.strictEqual(dubJE.color, require("./finance-scale.js").colorForL(dubJE.thermoL));

// Dublin european vs african: both have denominators (Oracle per-person)
const dubEA = cmp.compareEntity(dublin, "african", "european");
assert.strictEqual(dubEA.aPerPerson, 29.928);
assert.strictEqual(dubEA.bPerPerson, 27.029);
assert.ok(Math.abs(dubEA.perCapitaRatio - (29.928 / 27.029)) < 1e-9);
assert.strictEqual(dubEA.mapStatus, "ratio");

// Dublin vs Roma: Roma is not a side → no data, never 0
const dubRoma = cmp.compareEntity(dublin, "jewish", "roma");
assert.ok(dubRoma.bAmount == null);
assert.strictEqual(dubRoma.bGroup.status, "no-data");
assert.ok(dubRoma.absoluteGap == null);
assert.strictEqual(dubRoma.mapStatus, "no-data");
assert.strictEqual(dubRoma.color, cmp.COLOR_NODATA);
assert.ok(/No data for Roma/.test(dubRoma.perCapitaReason));

// Irish Traveller is present on Dublin
assert.ok(dubGroups.some(g => g.id === "irish-traveller"));
const dubTrav = cmp.compareEntity(dublin, "irish-traveller", "european");
assert.strictEqual(dubTrav.aAmount, 8910724);
assert.ok(dubTrav.aPerPerson == null);
assert.strictEqual(dubTrav.mapStatus, "pooled");
assert.strictEqual(dubTrav.aPerPerson, null);

// --- Lisbon: Oracle true zeros, not no-data ---
const lisbon = city("lisbon");
const lisJE = cmp.compareEntity(lisbon, "jewish", "european");
assert.strictEqual(lisJE.aAmount, 0);
assert.strictEqual(lisJE.bAmount, 0);
assert.strictEqual(lisJE.aGroup.status, "zero");
assert.strictEqual(lisJE.bGroup.status, "zero");
assert.strictEqual(lisJE.absoluteGap, 0);
assert.strictEqual(lisJE.mapStatus, "zero");
assert.strictEqual(lisJE.color, cmp.COLOR_ZERO);
assert.ok(lisJE.perCapitaRatio == null);

const lisAll = cmp.allGroup(cmp.groupsFromEntity(lisbon), "jewish");
assert.strictEqual(lisAll.amount, 0);
assert.strictEqual(lisAll.status, "zero");
assert.ok(lisAll.per_person == null); // no denominators

// --- Paris japanese is a reported 0, not missing ---
const paris = city("paris");
const parJap = cmp.compareEntity(paris, "jewish", "japanese");
assert.strictEqual(parJap.bAmount, 0);
assert.strictEqual(parJap.bGroup.status, "zero");
assert.strictEqual(parJap.mapStatus, "no-per-person");
assert.strictEqual(parJap.color, require("./finance-scale.js").FINANCE_PENDING_COLOR);
assert.strictEqual(parJap.thermoApplies, false);
assert.strictEqual(parJap.aAmount, paris.totals.by_side.jewish.total);

// Roma and Armenian extras present in Paris
const parOpts = cmp.optionsFor(cmp.presentIdsFromSides(paris.sides));
assert.ok(parOpts.some(o => o.id === "roma"));
assert.ok(parOpts.some(o => o.id === "armenian"));

// --- synthetic All / denom cases ---
const synthetic = [
  { id: "european", label: "Ethnic European", amount: 100, per_person: 10, denominator: 10, status: "ok" },
  { id: "jewish", label: "Ethnic Jewish", amount: 50, per_person: 25, denominator: 2, status: "ok" },
  { id: "muslim", label: "Muslim", amount: 20, per_person: null, denominator: null, status: "ok" }
];
const synAll = cmp.allGroup(synthetic, "jewish");
assert.strictEqual(synAll.amount, 120);
assert.ok(synAll.per_person == null);
assert.ok(/Muslim/.test(synAll.perCapitaReason));

const synAll2 = cmp.allGroup(synthetic.filter(g => g.id !== "muslim"), "jewish");
assert.strictEqual(synAll2.amount, 100);
assert.strictEqual(synAll2.denominator, 10);
assert.strictEqual(synAll2.per_person, 10);

const cmpSyn = cmp.compareGroups(synthetic, "jewish", "all");
assert.strictEqual(cmpSyn.bAmount, 120);
assert.ok(cmpSyn.perCapitaRatio == null);
assert.ok(cmpSyn.perCapitaReason);

console.log("All finance-comparator checks passed.");

(function compareRatioDisplay() {
  const cmp = require("./finance-comparator.js");
  const tr = (k, fb, vars) => {
    const map = {
      cmp_ratio_line: "{high} vs {low}: {ratio} {units} to 1 {unit} per person spent on {preservation}",
      cmp_ratio_sentence: "For every {ratio} {units} spent by the {high} community on {preservation}, the {low} community spends 1 {unit}.",
      ethnocultural_preservation: "ethnocultural preservation",
      cmp_ratio_same: "Pick two different groups to compare.",
      cmp_ratio_no_data: "No funding data recorded yet for {group}.",
      cmp_ratio_equal: "1 to 1"
    };
    let s = map[k] || fb || k;
    return s;
  };
  const jewishEur = {
    aGroup: { id: "jewish", label: "Ethnic Jewish" },
    bGroup: { id: "european", label: "Ethnic European" },
    aPerPerson: 377.35,
    bPerPerson: 0.2994
  };
  const a = cmp.formatCompareRatio(jewishEur, tr, "en-US", String);
  const swapped = cmp.formatCompareRatio({
    aGroup: jewishEur.bGroup,
    bGroup: jewishEur.aGroup,
    aPerPerson: 0.2994,
    bPerPerson: 377.35
  }, tr, "en-US", String);
  assert.strictEqual(a.line, swapped.line);
  assert.strictEqual(a.sentence, swapped.sentence);
  assert.strictEqual(a.line, "Ethnic Jewish vs Ethnic European: 1,260 dollars to 1 dollar per person spent on ethnocultural preservation");
  assert.strictEqual(a.sentence, "For every 1,260 dollars spent by the Ethnic Jewish community on ethnocultural preservation, the Ethnic European community spends 1 dollar.");
  const gbp = cmp.formatCompareRatio({
    aGroup: { id: "jewish", label: "Ethnic Jewish", currency: "GBP" },
    bGroup: { id: "european", label: "Ethnic European", currency: "GBP" },
    aPerPerson: 10,
    bPerPerson: 2
  }, tr, "en-GB", String);
  assert.ok(/5\.0 pounds to 1 pound per person spent on ethnocultural preservation/.test(gbp.line), gbp.line);
  const euroAsA = cmp.compareGroups([
    { id: "european", label: "Ethnic European", amount: 1, per_person: 1, denominator: 1, status: "ok" },
    { id: "jewish", label: "Ethnic Jewish", amount: 4, per_person: 4, denominator: 1, status: "ok" }
  ], "european", "jewish");
  const euroAsB = cmp.compareGroups([
    { id: "jewish", label: "Ethnic Jewish", amount: 4, per_person: 4, denominator: 1, status: "ok" },
    { id: "european", label: "Ethnic European", amount: 1, per_person: 1, denominator: 1, status: "ok" }
  ], "jewish", "european");
  assert.strictEqual(euroAsA.aSwatch, "#FFFFFF");
  assert.strictEqual(euroAsA.bSwatch, "#BCAD9F");
  assert.strictEqual(euroAsB.bSwatch, "#FFFFFF");
  assert.strictEqual(euroAsB.aSwatch, "#BCAD9F");
  assert.strictEqual(euroAsA.color, euroAsB.color);
  assert.strictEqual(euroAsA.thermoL, euroAsB.thermoL);
  const html = cmp.renderRatioHtml(a.line, a.preservation);
  assert.ok(html.indexOf('data-tip="finances.preservation_tip"') !== -1, html);
  assert.ok(html.indexOf('tabindex="0"') !== -1);
  assert.ok(html.indexOf("ethnocultural preservation") !== -1);
  assert.strictEqual(a.empty, false);

  const same = cmp.formatCompareRatio({
    aGroup: jewishEur.aGroup,
    bGroup: jewishEur.aGroup,
    aPerPerson: 377.35,
    bPerPerson: 377.35
  }, tr, "en-US", String);
  assert.strictEqual(same.empty, true);
  assert.strictEqual(same.line, "Pick two different groups to compare.");
  assert.strictEqual(same.sentence, "");

  const missing = cmp.formatCompareRatio({
    aGroup: { id: "jewish", label: "Ethnic Jewish", status: "ok" },
    bGroup: { id: "european", label: "Ethnic European", status: "no-data" },
    aPerPerson: 377.35,
    bPerPerson: null
  }, tr, "en-US", String);
  assert.strictEqual(missing.empty, true);
  assert.ok(/No funding data recorded yet for Ethnic European/.test(missing.line), missing.line);
  assert.strictEqual(missing.sentence, "");

  const zero = cmp.formatCompareRatio({
    aGroup: { id: "jewish", label: "Ethnic Jewish", status: "ok" },
    bGroup: { id: "european", label: "Ethnic European", status: "zero" },
    aPerPerson: 377.35,
    bPerPerson: 0
  }, tr, "en-US", String);
  assert.strictEqual(zero.empty, true);
  assert.ok(/No funding data recorded yet for Ethnic European/.test(zero.line), zero.line);

  const presets = cmp.optionsFor([]);
  assert.strictEqual(presets.filter(g => g.id === "european")[0].label, "Ethnic European");
  assert.strictEqual(presets.filter(g => g.id === "jewish")[0].label, "Ethnic Jewish");
  console.log("OK compare ratio display");
})();

(function europeanLeanDirection() {
  const cmp = require("./finance-comparator.js");
  const scale = require("./finance-scale.js");
  // Jewish higher than European → European receives less → antiwhite blue (L > 0)
  const jewishHigher = cmp.compareGroups([
    { id: "jewish", label: "Ethnic Jewish", amount: 377, per_person: 377, denominator: 1, status: "ok" },
    { id: "european", label: "Ethnic European", amount: 1, per_person: 0.3, denominator: 1, status: "ok" }
  ], "jewish", "european");
  assert.ok(jewishHigher.thermoApplies, "thermo applies when European is a side");
  assert.ok(jewishHigher.thermoL > 0, "European less → L > 0, " + jewishHigher.thermoL);
  assert.strictEqual(jewishHigher.color, scale.colorForL(jewishHigher.thermoL));
  assert.ok(jewishHigher.thermoL >= 2 - 1e-9, "ratio >> 4x saturates at or beyond the cyan antiwhite end");
  assert.strictEqual(scale.colorForL(2), "#0cc0df");

  // European higher → antinonwhite purple (L < 0)
  const eurHigher = cmp.compareGroups([
    { id: "jewish", label: "Ethnic Jewish", amount: 1, per_person: 1, denominator: 1, status: "ok" },
    { id: "european", label: "Ethnic European", amount: 100, per_person: 16, denominator: 1, status: "ok" }
  ], "jewish", "european");
  assert.ok(eurHigher.thermoL < 0, "European more → L < 0, " + eurHigher.thermoL);
  assert.strictEqual(eurHigher.color, scale.colorForL(eurHigher.thermoL));

  const equal = cmp.compareGroups([
    { id: "jewish", label: "Ethnic Jewish", amount: 10, per_person: 2, denominator: 5, status: "ok" },
    { id: "european", label: "Ethnic European", amount: 20, per_person: 2, denominator: 10, status: "ok" }
  ], "jewish", "european");
  assert.strictEqual(equal.thermoL, 0);
  assert.strictEqual(equal.color, scale.FINANCE_MID);

  const noEur = cmp.compareGroups([
    { id: "jewish", label: "Ethnic Jewish", amount: 10, per_person: 2, denominator: 5, status: "ok" },
    { id: "muslim", label: "Muslim", amount: 4, per_person: 1, denominator: 4, status: "ok" }
  ], "jewish", "muslim");
  const noEurSwap = cmp.compareGroups([
    { id: "muslim", label: "Muslim", amount: 4, per_person: 1, denominator: 4, status: "ok" },
    { id: "jewish", label: "Ethnic Jewish", amount: 10, per_person: 2, denominator: 5, status: "ok" }
  ], "muslim", "jewish");
  assert.strictEqual(noEur.thermoApplies, true);
  assert.strictEqual(noEur.roles.namedEnds, true);
  assert.strictEqual(noEur.thermoL, noEurSwap.thermoL);
  assert.strictEqual(noEur.color, noEurSwap.color);
  assert.strictEqual(noEur.aSwatch, "#FFFFFF");
  assert.strictEqual(noEur.bSwatch, "#BCAD9F");
  assert.strictEqual(noEurSwap.aSwatch, "#BCAD9F");
  assert.strictEqual(noEurSwap.bSwatch, "#FFFFFF");
  const ends = scale.thermometerEndLabels(noEur.roles, (k, fb, vars) => {
    let s = k === "cmp_favours" ? "favours {group}" : (fb || k);
    if (vars) Object.keys(vars).forEach(key => { s = s.split("{" + key + "}").join(vars[key]); });
    return s;
  });
  assert.strictEqual(ends.minus, "favours Ethnic Jewish");
  assert.strictEqual(ends.plus, "favours Muslim");
  assert.ok(!/Antiwhite|Antinonwhite/.test(ends.minus + ends.plus));

  const clash = cmp.europeanLean(
    { id: "jewish", amount: 10, per_person: 2, status: "ok", currency: "USD" },
    { id: "european", amount: 5, per_person: 1, status: "ok", currency: "CAD" }
  );
  assert.strictEqual(clash.applies, false);
  assert.strictEqual(clash.reason, "currency");
  assert.strictEqual(clash.color, scale.FINANCE_PENDING_COLOR);

  const tr = (k, fb) => ({
    cmp_ratio_equal: "1 to 1",
    cmp_ratio_line: "{high} vs {low}: {ratio} {units} to 1 {unit} per person spent on {preservation}",
    cmp_ratio_sentence: "For every {ratio} {units} spent by the {high} community on {preservation}, the {low} community spends 1 {unit}.",
    ethnocultural_preservation: "ethnocultural preservation"
  }[k] || fb || k);
  const almost = cmp.formatCompareRatio({
    aGroup: { id: "jewish", label: "Ethnic Jewish" },
    bGroup: { id: "european", label: "Ethnic European" },
    aPerPerson: 10.04,
    bPerPerson: 10
  }, tr, "en-US", String);
  assert.strictEqual(almost.line, "1 to 1");
  assert.strictEqual(almost.sentence, "");
  console.log("OK european lean direction");
})();

(function allOtherGroupsAndGermanyCurrency() {
  const cmp = require("./finance-comparator.js");
  const data = require("./data/finances.json");
  const allOpt = cmp.optionsFor(["european", "jewish"]).filter(o => o.id === "all")[0];
  assert.strictEqual(allOpt.label, "All other groups");
  assert.strictEqual(cmp.knownLabel("all"), "All other groups");

  const groups = [
    { id: "european", label: "Ethnic European", amount: 10, per_person: 1, denominator: 10, status: "ok" },
    { id: "jewish", label: "Ethnic Jewish", amount: 20, per_person: 10, denominator: 2, status: "ok" },
    { id: "muslim", label: "Muslim", amount: null, per_person: null, denominator: null, status: "no-data" }
  ];
  const note = cmp.allGroupNote(groups, "jewish", (k, fb) => ({
    compare_all_note: "All other groups includes {included}. It omits {omitted}."
  }[k] || fb));
  assert.ok(/Ethnic European/.test(note), note);
  assert.ok(/Ethnic Jewish/.test(note) && /Muslim/.test(note), note);
  assert.ok(!/, Muslim/.test(note.split("includes")[1].split("omits")[0]), "no-data Muslim is omitted, not included: " + note);

  const html = cmp.renderControls("fv-compare", { a: "jewish", b: "all" }, ["european", "jewish", "muslim"], (k, fb) => fb, groups);
  assert.ok(/All other groups includes/.test(html), html);
  assert.ok(/value="muslim"[^>]*disabled/.test(html), "no-data group is disabled");

  const germany = data.regions.find(r => r.id === "germany");
  const gGroups = cmp.groupsFromEntity(germany);
  const eur = gGroups.find(g => g.id === "european");
  const jew = gGroups.find(g => g.id === "jewish");
  assert.strictEqual(eur.amount, 105095710);
  assert.strictEqual(eur.currency, "USD");
  assert.strictEqual(eur.amountIsConverted, true);
  assert.strictEqual(jew.currency || germany.currency, "EUR");
  const gCmp = cmp.compareGroups(gGroups, "jewish", "european");
  assert.strictEqual(gCmp.mapStatus, "currency");
  assert.strictEqual(gCmp.absoluteGap, null);
  assert.strictEqual(gCmp.perCapitaRatio, null);
  assert.ok(/cross-currency/.test(gCmp.perCapitaReason || ""));
  const rendered = cmp.renderResult(gCmp, { t: (k, fb) => fb, money: String, moneyFor: (g, n) => String(n) });
  assert.ok(/No cross-currency ratio is shown/.test(rendered), rendered);
  console.log("OK all other groups and Germany currency");
})();
