"use strict";

// Nine-pool list (ethnic-pools v1.1.0): MENA in the founding filter, Pacific
// Islander present where categories are listed, and no invented PAC figures.
// Run: node test/ethnic-pools-v110.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = rel => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));

const demo = read("data/demographics.json");
const en = read("i18n/en.json");
const cmp = require("../finance-comparator.js");
const finances = require("../finances.js");
const menu = require("../crime-menu.js");
const byId = Object.fromEntries(demo.countries.map(c => [c.iso3, c]));

assert.strictEqual(en.demographics.pool_EUR, "European descent");
assert.strictEqual(demo.pools.find(p => p.id === "EUR").label, "European descent");

const founding = demo.views.find(v => v.id === "founding");
const filterIds = founding.groups.map(g => g.id);
assert.deepStrictEqual(filterIds, ["all", "EUR", "MENA", "SAS", "EAS", "SEA", "SSA", "PAC", "AMI", "NAI", "anglosphere"]);
assert.ok(!filterIds.includes("CAU"), "Caucasus stays out of the Show filter");

const mena = founding.groups.find(g => g.id === "MENA");
assert.strictEqual(mena.label_key, "group_founding_MENA");
assert.strictEqual(en.demographics.group_founding_MENA, "All countries founded by Semitic / Middle East and North Africa populations");
for (const iso of ["EGY", "LBY", "TUN", "DZA", "MAR", "ISR"]) {
  assert.strictEqual(byId[iso].primary_pool, "MENA", iso + " primary pool");
  assert.ok(mena.members.includes(iso), iso + " in the MENA founding filter");
  assert.ok(!founding.groups.find(g => g.id === "SSA").members.includes(iso), iso + " is not in SSA");
}

const pac = founding.groups.find(g => g.id === "PAC");
assert.strictEqual(pac.label_key, "group_founding_PAC");
assert.ok(pac.members.includes("FJI"));
assert.ok(pac.members.includes("TON"));
assert.strictEqual(byId.FJI.primary_pool, "PAC");
const pacCountries = demo.countries.filter(c => c.primary_pool === "PAC").map(c => c.iso3);
for (const iso of pacCountries) assert.ok(pac.members.includes(iso), iso);
assert.strictEqual(pac.members.length, pacCountries.length);

const ami = founding.groups.find(g => g.id === "AMI");
assert.ok(ami.members.includes("BOL") && ami.members.includes("MEX"));
const nai = founding.groups.find(g => g.id === "NAI");
assert.deepStrictEqual(nai.members, ["GRL"]);
assert.strictEqual(byId.GRL.primary_pool, "NAI");
assert.strictEqual(byId.MRT.primary_pool, "SSA");

assert.ok(/Pacific Islander/.test(en.demographics.pool_nine_note));
assert.ok(/not yet available/i.test(en.demographics.pool_nine_note));
assert.ok(/North Africa/.test(en.demographics.pool_nine_note));
assert.strictEqual(en.demographics.pac_omitted, "Not yet available:");

const opts = cmp.optionsFor(["european", "jewish"]);
const pacificOpt = opts.find(o => o.id === "pacific");
assert.ok(pacificOpt, "Pacific Islander is in the finances group list");
assert.ok(/Pacific Islander/.test(pacificOpt.label));
assert.ok(/not yet available/i.test(pacificOpt.label));
assert.strictEqual(cmp.crosswalkFor("pacific").demographics, "Pacific Islander");
assert.strictEqual(cmp.crosswalkFor("african").demographics, "Sub-Saharan African");
const note = cmp.crosswalkNote();
assert.strictEqual(note, en.finances.crosswalk_note);
assert.ok(/North Africans count in Semitic \/ Middle East and North Africa/.test(note));
assert.ok(/not shown as zero/.test(note));
assert.ok(/Ethnic Jewish stays a separate comparison side/.test(note));
assert.ok(/Sub-Saharan African/.test(cmp.normalizeAfricanLabel("african", "African")));

const na = read("data/finances.json").regions.find(r => r.id === "north-america");
const basis = finances.residualBasis(na);
assert.strictEqual(basis.european, 360605967);
assert.ok(basis.omitted.some(o => o.id === "pacific"));
assert.ok(!basis.used.some(p => (p.side || p.id) === "pacific"));
const pacCmp = cmp.compareGroups(
  [{ id: "european", label: "Ethnic European", amount: 10, per_person: 1, denominator: 10, status: "ok" }],
  "european",
  "pacific"
);
assert.strictEqual(pacCmp.bGroup.status, "no-data");
assert.strictEqual(pacCmp.bGroup.amount, null);
const html = cmp.renderControls("fv", { a: "jewish", b: "european" }, ["european", "jewish"], (k, fb) => fb, [
  { id: "european", amount: 1, status: "ok" },
  { id: "jewish", amount: 2, status: "ok" }
]);
assert.ok(/value="pacific"[^>]*disabled/.test(html), html);

assert.strictEqual(menu.hasPacificCategory([{ id: "nhpi", label: "Native Hawaiian or Pacific Islander" }]), true);
assert.strictEqual(menu.hasPacificCategory([{ id: "pacific", label: "Pacific peoples" }]), true);
assert.strictEqual(menu.hasPacificCategory(read("data/gbr.json").groups), false);
assert.strictEqual(menu.hasPacificCategory(read("data/usa.json").groups), true);
assert.strictEqual(menu.hasPacificCategory(read("data/nzl.json").groups), true);
assert.ok(fs.readFileSync(path.join(root, "index.html"), "utf8").includes("explorer.pacific_unavailable"));

const locales = fs.readdirSync(path.join(root, "i18n")).filter(f => f.endsWith(".json"));
assert.strictEqual(locales.length, 11);
for (const file of locales) {
  const copy = read("i18n/" + file);
  for (const key of [
    "pool_nine_note", "pac_omitted"
  ]) {
    assert.ok(copy.demographics[key], file + " demographics." + key);
  }
  assert.ok(copy.explorer.pacific_unavailable, file);
  assert.ok(copy.explorer.pool_note, file);
  assert.ok(copy.age.pacific_unavailable, file);
  assert.ok(copy.age.ssa_note, file);
  assert.ok(copy.media.pool_note, file);
  assert.ok(copy.racism_concepts.pool_note, file);
  assert.ok(copy.hollywood.pool_note, file);
  assert.ok(/sub-?sahar|subsahar|subsari|sahara|сахар|szubszahar/i.test(copy.hollywood.subject_a), file + " " + copy.hollywood.subject_a);
  assert.ok(copy.finances.pool_note, file);
  assert.ok(copy.municipal_finances.pacific_row, file);
  assert.ok(copy.municipal_finances.pacific_cell, file);
  assert.ok(copy.municipal_finances.side_african, file);
  assert.ok(/Pacific|Pazif|Pacíf|Pacifique|Pacifico|Pacífico|Pacyfiku|óceáni|тихоокеан|Тихоокеан|Stillahav/i.test(copy.explorer.pacific_unavailable), file);
}

console.log("ethnic-pools v1.1.0 checks passed");
