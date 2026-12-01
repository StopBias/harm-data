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
assert.ok(/private-household/.test(en.demographics.working_estimate_note));
const noteBits = {
  method_notes_h: [],
  method_note_turkey: ["3.06", "3.08"],
  method_note_working: ["86.13", "86.03", "88.29", "89.41", "87.7", "83,430"],
  method_note_generation: []
};
Object.keys(noteBits).forEach(key => {
  langs.forEach(lang => {
    const loc = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n", lang + ".json"), "utf8"));
    const text = loc.demographics[key];
    assert.ok(text && text.length > 8, key + " missing in " + lang);
    noteBits[key].forEach(bit => {
      assert.ok(text.indexOf(bit) !== -1, lang + " " + key + " missing " + bit);
    });
  });
});
assert.ok(/third generation|dritte Generation|tercera generación|troisième génération|terza generazione|terceira geração|Третье поколение|Третє покоління|Trzecie pokolenie|harmadik nemzedék|tredje generationen/i.test(
  ["en", "de", "es", "fr", "it", "pt", "ru", "uk", "pl", "hu", "sv"].map(lang => {
    return JSON.parse(fs.readFileSync(path.join(__dirname, "i18n", lang + ".json"), "utf8")).demographics.method_note_generation;
  }).join("\n")
));
const sens = y2024.working_estimate.method_sensitivity;
assert.deepStrictEqual(sens.map(s => s.pct), [87.75, 87.4, 86.13]);
assert.ok(sens.every(s => s.displayed === false && s.official === false && s.rule));
assert.strictEqual(y2024.working_estimate.official_range.migration_background_pct, 88.29);
assert.strictEqual(y2024.working_estimate.official_range.einwanderungsgeschichte_pct, 89.41);
const pop = 82777;
const nonEu = 9694;
const unknown = 994 + 796;
assert.strictEqual(unknown, 1790);
assert.strictEqual(Math.round((pop - nonEu - unknown) / pop * 10000) / 100, 86.13);
const allocated = Math.round((pop - nonEu - unknown * nonEu / (25387 - unknown)) / pop * 10000) / 100;
assert.strictEqual(allocated, 87.4);
assert.strictEqual(y2024.origin_thousands.turkey, 3062);
assert.strictEqual(origin.countries.DEU.series.filter(p => p.year === 2025)[0].origin_thousands.turkey, 3081);
const demoSrc = fs.readFileSync(path.join(__dirname, "demographics.js"), "utf8");
assert.ok(demoSrc.indexOf('class="dv-method-notes"') !== -1);
assert.ok(demoSrc.indexOf("germanyMethodNoteText") !== -1);
assert.ok(demoSrc.indexOf("method_note_turkey") !== -1);

console.log("OK Germany 86.03 working estimate, declines 13.95 and 13.17");
