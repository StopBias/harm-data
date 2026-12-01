"use strict";

const assert = require("assert");
const api = require("./finances.js");
const pie = require("./population-pie.js");
const trend = require("./demographics-trend.js");
const data = require("./data/finances.json");
const demo = require("./data/demographics.json");
const origin = require("./data/demographics/origin_series_FR_DE_ES.json");
const pre = require("./data/demographics/baseline_pre1950.json");

function region(id) { return data.regions.filter(r => r.id === id)[0]; }

(function residualMath() {
  ["north-america", "united-kingdom", "australia", "new-zealand", "spain", "france", "germany"].forEach(id => {
    const r = region(id);
    assert.strictEqual(r.european_denominator_method, "residual", id);
    const basis = api.residualBasis(r);
    assert.ok(basis, id);
    const sum = basis.used.reduce((s, p) => s + Number(p.count), 0);
    assert.strictEqual(basis.european, basis.total - sum, id);
    assert.ok(basis.european > 0, id);
    if (id === "north-america") assert.strictEqual(basis.european, 360605967);
    const model = api.populationSlices(r);
    const euro = model.slices.filter(s => s.id === "european")[0];
    assert.strictEqual(euro.count, basis.european, id + " pie matches the map denominator");
    assert.strictEqual(euro.badge, "residual");
  });
  const de = region("germany");
  const jewish = de.populations.filter(p => p.id === "ethnic_jewish_de")[0];
  assert.strictEqual(jewish.count, 83430);
  assert.ok(/Zensus 2011/.test(jewish.source));
  assert.strictEqual(de.populations.filter(p => p.use_in_residual === false).length, 2);
  const fr = region("france");
  const frj = fr.populations.filter(p => p.id === "ethnic_jewish_fr")[0];
  assert.strictEqual(frj.count, 438500);
  assert.strictEqual(frj.source_type, "demographer_estimate");
  assert.strictEqual(fr.show_per_person, true);
  assert.strictEqual(de.show_per_person, true);
  assert.strictEqual(fr.totals.by_side.jewish.total, 79653805);
  assert.strictEqual(de.totals.by_side.jewish.total, 36687229);
  console.log("OK residual denominators");
  ["united-kingdom", "australia", "new-zealand", "north-america", "spain", "france", "germany"].forEach(id => {
    const r = region(id);
    const basis = api.residualBasis(r);
    console.log(id, "old", api.storedDirectEuropean(r), "new", basis.european, "omitted", basis.omitted.map(o => o.id).join(","));
  });
})();

(function pieColours() {
  const model = api.populationSlices(region("united-kingdom"));
  const html = pie.render(model, n => String(Math.round(n)));
  assert.ok(html.indexOf("#FFFFFF") !== -1 || html.indexOf("#ffffff") !== -1);
  assert.ok(html.indexOf("#BCAD9F") !== -1 || html.indexOf("#bcad9f") !== -1, html.slice(0, 400));
  assert.ok(html.indexOf("residual") !== -1);
  console.log("UK slices", model.slices.map(s => s.id + ":" + s.count).join(" | "));
  console.log("FR slices", api.populationSlices(region("france")).slices.map(s => s.id + ":" + s.count).join(" | "));
  console.log("DE slices", api.populationSlices(region("germany")).slices.map(s => s.id + ":" + s.count).join(" | "));
})();

(function germanyTrend() {
  const deu = demo.countries.filter(c => c.iso3 === "DEU")[0];
  const row = pre.rows.filter(r => r.iso3 === "DEU")[0];
  const extra = [{
    year: row.baseline_year,
    share: row.founding_share_pct,
    source: row.sources[0].title,
    definition: "pre1950",
    type: "pre1950"
  }].concat(origin.countries.DEU.series.filter(p => p.ethnic_european_founding_pct != null).map(p => ({
    year: p.year,
    share: p.working_estimate && p.working_estimate.provisional ? p.working_estimate.working_pct : p.ethnic_european_founding_pct,
    source: p.source_table,
    definition: /2011/.test(String(p.frame || "")) && !/2022/.test(String(p.frame || "")) ? "origin-2011" : "origin",
    type: "origin"
  })));
  const model = trend.buildTrend(deu, extra);
  assert.ok(model.points.some(p => p.year === 1933 && p.share === 99.98));
  assert.ok(model.points.some(p => p.year === 2024 && p.share === 86.03 && /Mikrozensus/.test(p.source)));
  assert.ok(model.projection, "Germany has at least 3 official points so the projection is not skipped");
  const y2050 = model.projection.points.filter(p => p.year === 2050)[0];
  assert.ok(y2050.share > 0 && y2050.share < 100);
  console.log("OK Germany trend points", model.points.length, "2050", Math.round(y2050.share * 10) / 10);
})();

(function panelOrderMarkers() {
  const html = ["snapshot", "trend", "pie", "explanation"].map(id => `<section data-sec="${id}"></section>`).join("");
  const order = ["snapshot", "trend", "pie", "explanation"].map(id => html.indexOf('data-sec="' + id + '"'));
  assert.deepStrictEqual(order, order.slice().sort((a, b) => a - b));
  assert.ok(order[0] < order[1] && order[1] < order[2] && order[2] < order[3]);
  const src = require("fs").readFileSync(require("path").join(__dirname, "demographics.js"), "utf8");
  const snap = src.indexOf('data-sec="snapshot"');
  const tr = src.indexOf('data-sec="trend"');
  const pi = src.indexOf('data-sec="pie"');
  const ex = src.indexOf('data-sec="explanation"');
  assert.ok(snap < tr && tr < pi && pi < ex, [snap, tr, pi, ex].join(","));
  console.log("OK panel section order");
})();
