"use strict";

// Official census-year counts used in ranked-table tooltips.
// Run: node test/demographics-count-splits.test.js

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const splits = require("../demographics-count-splits.js");
const pre1950 = require("../pre1950-baselines.js");

const root = path.join(__dirname, "..");
const read = rel => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const demo = read("data/demographics.json");
const origin = read("data/demographics/origin_series_FR_DE_ES.json");
const preBy = pre1950.indexRows(read("data/demographics/baseline_pre1950.json"));
const byId = {};
demo.countries.forEach(c => { byId[c.id] = c; });

function notesOf(id) {
  return String((byId[id].census && byId[id].census.notes) || "");
}

Object.keys(splits.CENSUS_LATEST).forEach(id => {
  const rec = splits.CENSUS_LATEST[id];
  assert.ok(notesOf(id).indexOf(rec.needle) !== -1, id + " notes still contain " + rec.needle);
  const got = splits.censusLatest(byId[id]);
  assert.ok(got, id + " latest split");
  assert.strictEqual(got.founding, rec.founding);
  assert.strictEqual(got.other, rec.other);
  assert.strictEqual(got.total, rec.total);
  assert.strictEqual(got.year, rec.year);
});

Object.keys(splits.CENSUS_FIRST).forEach(id => {
  const rec = splits.CENSUS_FIRST[id];
  assert.ok(notesOf(id).indexOf(rec.needle) !== -1, id + " first-year notes contain " + rec.needle);
  const got = splits.censusFirst(byId[id]);
  assert.ok(got, id + " first split");
  assert.strictEqual(got.founding, rec.founding);
  assert.strictEqual(got.total, rec.total);
});

assert.strictEqual(splits.CENSUS_LATEST.ZAF.founding + splits.CENSUS_LATEST.ZAF.other, splits.CENSUS_LATEST.ZAF.total);
assert.strictEqual(splits.CENSUS_LATEST.BOL.founding + splits.CENSUS_LATEST.BOL.other, splits.CENSUS_LATEST.BOL.total);
assert.strictEqual(splits.CENSUS_LATEST.KGZ.founding, 5379020 + 986881);
assert.strictEqual(splits.CENSUS_LATEST.KGZ.total, 6936156);

// These countries display the UN proxy on the ranked list, so census-year
// notes are not attached as latest-year counts.
assert.strictEqual(byId.ZWE.availability, "census_limited");
assert.strictEqual(byId.IDN.availability, "census_limited");
assert.strictEqual(splits.censusLatest(byId.ZWE), null);
assert.strictEqual(splits.censusLatest(byId.IDN), null);
assert.strictEqual(splits.censusLatest(byId.USA), null);
assert.strictEqual(splits.censusLatest(byId.CAN), null);
assert.strictEqual(splits.censusLatest(byId.NZL), null);

const fra = pre1950.originCountSplit("FRA", origin, 2021);
assert.ok(fra && fra.stored);
assert.strictEqual(fra.year, 2021);
assert.strictEqual(fra.total, 67626000);
assert.strictEqual(fra.other, 9153000);
assert.strictEqual(fra.founding, 58473000);

const deu = pre1950.originCountSplit("DEU", origin, 2024);
assert.ok(deu && deu.stored);
assert.strictEqual(deu.year, 2024);
assert.strictEqual(deu.total, 82777000);
assert.strictEqual(deu.other, 9694000);
assert.strictEqual(deu.founding, 73083000);

const esp = pre1950.originCountSplit("ESP", origin, 2026);
assert.ok(esp && esp.stored);
assert.strictEqual(esp.year, 2026);
assert.strictEqual(esp.total, 49618622);
assert.strictEqual(esp.other, 7626935);
assert.strictEqual(esp.founding, 49618622 - 7626935);

// A year that is not the displayed latest point is rejected.
assert.strictEqual(pre1950.originCountSplit("FRA", origin, 2011), null);
assert.strictEqual(pre1950.originCountSplit("DEU", origin, 2025), null);

const gbrFirst = pre1950.firstCountSplit(preBy.GBR);
assert.ok(gbrFirst);
assert.strictEqual(gbrFirst.founding, preBy.GBR.ethnic_european_count);
assert.strictEqual(gbrFirst.total, preBy.GBR.total);
assert.strictEqual(gbrFirst.other, preBy.GBR.total - preBy.GBR.ethnic_european_count);

console.log("demographics-count-splits.test.js: ok");
