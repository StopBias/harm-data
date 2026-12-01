"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const trend = require("./demographics-trend.js");
const data = require("./data/demographics.json");

(function logitFit() {
  const rising = [
    { year: 1980, share: 10 },
    { year: 2000, share: 20 },
    { year: 2020, share: 30 }
  ];
  const fit = trend.linearFit(rising);
  const y2050 = trend.projectShare(fit, 2050);
  const y2075 = trend.projectShare(fit, 2075);
  assert.ok(y2050 > 30 && y2050 < 100, y2050);
  assert.ok(y2075 > y2050 && y2075 < 100, y2075);
  assert.ok(trend.projectShare(fit, 1970) < 10);

  const extreme = trend.linearFit([
    { year: 1900, share: 99 },
    { year: 1950, share: 99.5 },
    { year: 2000, share: 99.9 }
  ]);
  const hi = trend.projectShare(extreme, 2050);
  assert.ok(hi > 99.9 && hi <= 100, hi);
  const lo = trend.projectShare(trend.linearFit([
    { year: 1900, share: 5 },
    { year: 1950, share: 1 },
    { year: 2000, share: 0.2 }
  ]), 2075);
  assert.ok(lo >= 0 && lo < 0.2, lo);

  const few = trend.buildTrend({ census: { founding_pool: "EUR", rows: { "2000": { EUR: 40 }, "2020": { EUR: 30 } } } });
  assert.strictEqual(few.projection, null);
  assert.strictEqual(few.skipReason, "too_few_points");
  const fewSvg = trend.chartSvg(few, n => String(n));
  assert.ok(fewSvg.indexOf('data-year="2020"') !== -1);
  assert.ok(fewSvg.indexOf("data-projection=") === -1);
  console.log("OK logit projection bounds and skip");
})();

(function southAfrica() {
  const zaf = data.countries.filter(c => c.iso3 === "ZAF")[0];
  const model = trend.buildTrend(zaf);
  assert.ok(model.points.length >= 3, "South Africa needs a series");
  assert.ok(model.points.some(p => p.year === 1946 && p.share === 20.8));
  assert.ok(model.points.some(p => p.year === 2022 && p.share === 7.3));
  assert.ok(model.projection);
  const y2050 = model.projection.points.filter(p => p.year === 2050)[0];
  const y2075 = model.projection.points.filter(p => p.year === 2075)[0];
  assert.ok(y2050 && y2050.share > 0 && y2050.share < 7.3, y2050 && y2050.share);
  assert.ok(y2075.share < y2050.share);
  const svg = trend.chartSvg(model, n => (Math.round(n * 10) / 10).toFixed(1));
  assert.ok(svg.indexOf('data-year="1946"') !== -1);
  assert.ok(svg.indexOf('data-year="2022"') !== -1);
  assert.ok(svg.indexOf('data-projection-year="2050"') !== -1);
  assert.ok(svg.indexOf("<title>") !== -1);
  assert.ok(/Stats SA/.test(svg));
  const sparse = data.countries.filter(c => trend.pointsFromCountry(c).length > 0 && trend.pointsFromCountry(c).length < 3)[0];
  assert.ok(sparse, "need a country with fewer than 3 points");
  const sparseModel = trend.buildTrend(sparse);
  assert.strictEqual(sparseModel.projection, null);
  const sparseSvg = trend.chartSvg(sparseModel, n => String(n));
  assert.ok(sparseSvg.indexOf("data-year=") !== -1);
  assert.ok(sparseSvg.indexOf("data-projection=") === -1);
  console.log("OK South Africa trend; 2050 share", Math.round(y2050.share * 10) / 10, "sparse", sparse.iso3, sparseModel.points.length);

  const langs = ["en", "de", "es", "fr", "it", "pt", "ru", "uk", "pl", "hu", "sv"];
  langs.forEach(lang => {
    const loc = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n", lang + ".json"), "utf8"));
    ["trend_h", "trend_projection", "trend_2050", "trend_2075", "trend_skip", "trend_fit_recent"].forEach(key => {
      assert.ok(loc.demographics[key], key + " missing in " + lang);
    });
  });
})();

(function classify() {
  const withProj = [];
  const trendOnly = [];
  data.countries.forEach(c => {
    const model = trend.buildTrend(c);
    if (!model.points.length) return;
    if (model.projection) withProj.push(c.iso3 + ":" + model.points.length);
    else trendOnly.push(c.iso3 + ":" + model.points.length + ":" + model.skipReason);
  });
  console.log("PROJECTION", withProj.length, withProj.join(" "));
  console.log("TREND ONLY", trendOnly.length, trendOnly.join(" "));
})();
