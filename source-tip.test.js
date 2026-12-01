"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const tip = require("./source-tip.js");
const trend = require("./demographics-trend.js");
const data = require("./data/demographics.json");
const origin = require("./data/demographics/origin_series_FR_DE_ES.json");

(function germany2024() {
  const pt = origin.countries.DEU.series.filter(p => p.year === 2024)[0];
  assert.strictEqual(pt.ethnic_european_founding_pct, 88.29);
  assert.strictEqual(pt.working_estimate.working_pct, 86.03);
  assert.strictEqual(pt.working_estimate.provisional, true);
  const text = tip.describe({
    figure: "86.03%",
    year: 2024,
    source: pt.source_table,
    sourceType: tip.inferType(pt.source_table)
  }) + " Working estimate (provisional): Mikrozensus 2024 migration background, with people of unknown origin counted as non-European and Ethnic Jewish people (Zensus 2011) subtracted.";
  assert.ok(/86\.03/.test(text), text);
  assert.ok(/2024/.test(text), text);
  assert.ok(/Mikrozensus/.test(text), text);
  assert.ok(!/88\.29%/.test(text));
  assert.strictEqual(tip.inferType(pt.source_table), "official_survey");
  console.log("OK Germany 2024 source tip");
})();

(function unProxy() {
  const c = data.countries.filter(row => !row.census && row.un_source && /UN DESA/i.test(row.un_source))[0];
  assert.ok(c, "need a UN-proxy country");
  const points = trend.pointsFromCountry(c);
  assert.ok(points.length >= 1, c.iso3);
  points.forEach(p => {
    const text = tip.describe({
      figure: String(p.share),
      year: p.year,
      source: p.source,
      sourceType: "un_estimate"
    });
    assert.ok(/UN DESA/i.test(text), c.iso3 + " " + text);
  });
  console.log("OK UN proxy source tip", c.iso3);
})();

(function germanyJewish() {
  const deu = data.countries.filter(c => c.iso3 === "DEU")[0];
  const jewish = (deu.population_proxies || []).filter(p => p.id === "jewish")[0];
  assert.ok(jewish, "Germany Ethnic Jewish proxy missing");
  assert.strictEqual(jewish.count, 83430);
  const text = tip.describe({
    figure: "83,430",
    year: jewish.year,
    source: jewish.source,
    sourceType: jewish.source_type
  });
  assert.ok(/Zensus 2011/.test(text), text);
  assert.ok(/2011/.test(text), text);
  assert.ok(/83,430/.test(text), text);
  console.log("OK Germany Jewish proxy tip");
})();

(function everyPointHasASource() {
  const missing = [];
  data.countries.forEach(c => {
    trend.pointsFromCountry(c).forEach(p => {
      if (!p.source || !String(p.source).trim()) missing.push((c.iso3 || c.id) + " " + p.year + " " + (p.type || ""));
    });
  });
  Object.keys(origin.countries).forEach(iso => {
    (origin.countries[iso].series || []).forEach(p => {
      if (p.ethnic_european_founding_pct == null) return;
      if (!p.source_table || !String(p.source_table).trim()) missing.push(iso + " origin " + p.year);
    });
  });
  assert.deepStrictEqual(missing, [], "founding-share points with no source:\n" + missing.join("\n"));
  console.log("OK every founding-share point has a recorded source");
})();

(function typeLabels() {
  ["en", "de", "es", "fr", "it", "pt", "ru", "uk", "pl", "hu", "sv"].forEach(lang => {
    const loc = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n", lang + ".json"), "utf8"));
    ["source_type_official_census", "source_type_official_survey", "source_type_un_estimate",
      "source_type_community_register", "source_type_demographer_estimate", "source_not_recorded"].forEach(key => {
      assert.ok(loc.demographics[key], key + " missing in " + lang);
    });
  });
  const blank = tip.describe({ figure: "1%", year: 2000, source: "" });
  assert.ok(/source not recorded/.test(blank), blank);
  console.log("OK source type labels");
})();
