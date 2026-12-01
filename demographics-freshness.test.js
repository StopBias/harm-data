"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const demo = require("./data/demographics.json");
const origin = require("./data/demographics/origin_series_FR_DE_ES.json");
const pre = require("./data/demographics/baseline_pre1950.json");
const baselines = require("./pre1950-baselines.js");
const scale = require("./demographics-scale.js");
const fresh = require("./demographics-freshness.js");

const preBy = {};
pre.rows.forEach(r => { preBy[r.iso3] = r; });

const notUpdated = [];
const current = [];
demo.countries.forEach(c => {
  const iso = c.iso3 || c.id;
  const resolved = preBy[iso] ? baselines.resolve(preBy[iso], c, origin, scale) : null;
  const row = fresh.assess(c, resolved);
  assert.ok(row.latest.year != null, iso + " latest year");
  assert.ok(row.latest.source, iso + " latest source");
  if (row.latest.year < 2023) {
    assert.ok(row.reason && row.reason.length > 20, iso + " needs a not-updated reason");
    notUpdated.push(row);
  } else {
    current.push(row);
  }
});

assert.ok(notUpdated.length > 0);
assert.ok(current.some(r => r.iso === "DEU" && r.latest.year === 2024));
const usa = demo.countries.filter(c => c.iso3 === "USA")[0];
const nor = demo.countries.filter(c => c.iso3 === "NOR")[0];
const ita = demo.countries.filter(c => c.iso3 === "ITA")[0];
assert.strictEqual(usa.cross_pool_fb_pct_2024, 11.274);
assert.strictEqual(nor.cross_pool_fb_pct_2024, 7.513);
assert.strictEqual(ita.cross_pool_fb_pct_2024, 5.003);
assert.strictEqual(ita.istat_citizenship_2025.total, 58943464);
assert.strictEqual(ita.istat_citizenship_2025.non_european_citizenship, 2955276);
assert.strictEqual(ita.istat_citizenship_2025.share_pct, 94.986);
assert.strictEqual(ita.istat_citizenship_2025.provisional_variant, null);
demo.countries.forEach(c => {
  if (c.cross_pool_fb_pct_2020 == null) return;
  assert.ok(c.cross_pool_fb_pct_2024 != null, (c.iso3 || c.id) + " missing 2024");
});
assert.ok(notUpdated.some(r => r.iso === "FRA" && r.latest.generations === "two generations"));
assert.ok(current.some(r => r.iso === "ITA" && r.latest.year === 2025 && r.latest.type === "population register"));
assert.ok(current.some(r => r.iso === "DEU" && r.latest.generations === "two generations"));
assert.ok(current.some(r => r.iso === "ESP" && r.latest.generations === "first generation"));
assert.ok(notUpdated.some(r => r.iso === "GBR"));
assert.ok(notUpdated.some(r => r.iso === "CAN"));

const langs = ["en", "de", "es", "fr", "it", "pt", "ru", "uk", "pl", "hu", "sv"];
langs.forEach(lang => {
  const loc = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n", lang + ".json"), "utf8"));
  assert.ok(loc.demographics.freshness_policy, "freshness_policy missing in " + lang);
});

console.log("CURRENT", current.map(r => r.iso + " " + r.latest.year).join(", "));
console.log("NOT UPDATED", notUpdated.length);
console.log("OK freshness policy: no silent estimates; old points kept with a reason");
