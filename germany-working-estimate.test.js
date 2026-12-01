"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const G = require("./germany-working-estimate.js");
const origin = require("./data/demographics/origin_series_FR_DE_ES.json");

const y2024 = origin.countries.DEU.series.filter(p => p.year === 2024)[0];
assert.strictEqual(y2024.ethnic_european_founding_pct, 88.29);
assert.strictEqual(y2024.working_estimate.unadjusted_pct, 88.29);
assert.strictEqual(y2024.working_estimate.after_unknown_origin_pct, 86.13);
assert.strictEqual(y2024.working_estimate.working_pct, 86.03);
assert.strictEqual(y2024.working_estimate.provisional, true);
assert.strictEqual(G.displayedShare(y2024), 86.03);

const h = G.headline();
assert.strictEqual(h.points, 13.95);
assert.strictEqual(h.alternative_points, 13.17);
assert.strictEqual(h.alternative_share, 99.2);
assert.strictEqual(h.jewish_1933, 499682);
assert.strictEqual(G.alternative1933().official, true);

const y2021 = origin.countries.DEU.series.filter(p => p.year === 2021)[0];
assert.strictEqual(G.adjust(y2021), null);
assert.strictEqual(y2021.ethnic_european_founding_pct, 89.71);

["2023", "2025"].forEach(year => {
  const pt = origin.countries.DEU.series.filter(p => String(p.year) === year)[0];
  assert.ok(pt.working_estimate && pt.working_estimate.provisional, year);
  assert.strictEqual(pt.working_estimate.unadjusted_pct, pt.ethnic_european_founding_pct);
});

const langs = ["en", "de", "es", "fr", "it", "pt", "ru", "uk", "pl", "hu", "sv"];
["working_estimate_note", "working_provisional_badge", "working_about", "headline_decline", "headline_decline_alt", "headline_decline_range"].forEach(key => {
  langs.forEach(lang => {
    const loc = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n", lang + ".json"), "utf8"));
    assert.ok(loc.demographics[key], key + " missing in " + lang);
  });
});
const en = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n/en.json"), "utf8"));
assert.ok(en.demographics.headline_decline.indexOf("{points}") !== -1);
assert.ok(/third-generation/.test(en.demographics.working_estimate_note));

console.log("OK Germany 86.03 working estimate, declines 13.95 and 13.17");
