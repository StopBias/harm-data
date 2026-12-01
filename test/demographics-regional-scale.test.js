"use strict";

// Regional UN-estimate D colour scale.
// Run: node test/demographics-regional-scale.test.js

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const scale = require("../demographics-regional-scale.js");

const root = path.join(__dirname, "..");
const demo = JSON.parse(fs.readFileSync(path.join(root, "data/demographics.json"), "utf8"));
const byName = {};
(demo.regional_averages || []).forEach(r => { byName[r.region] = r; });

// Colour follows the 1-decimal figure the table shows.
assert.strictEqual(scale.colorForD(0), "#1b5e20");
assert.strictEqual(scale.colorForD(0.04), "#1b5e20");
assert.strictEqual(scale.colorForD(0.1), "#2e7d32");
assert.strictEqual(scale.colorForD(0.2), "#2e7d32");
assert.strictEqual(scale.colorForD(0.24), "#2e7d32");
assert.strictEqual(scale.colorForD(0.25), "#4caf50");
assert.strictEqual(scale.colorForD(0.44), "#4caf50");
assert.strictEqual(scale.colorForD(0.5), "#fdd835");
assert.strictEqual(scale.colorForD(0.94), "#fdd835");
assert.strictEqual(scale.colorForD(1), "#fb8c00");
assert.strictEqual(scale.colorForD(1.89), "#fb8c00");
assert.strictEqual(scale.colorForD(1.94), "#fb8c00");
assert.strictEqual(scale.colorForD(2), "#c62828");
assert.strictEqual(scale.colorForD(2.0), "#c62828");
assert.strictEqual(scale.colorForD(2.42), "#c62828");
assert.strictEqual(scale.colorForD(100), "#c62828");
assert.strictEqual(scale.BANDS.length, 6);
assert.strictEqual(scale.BANDS[4].color, "#fb8c00");
assert.strictEqual(scale.BANDS[5].color, "#c62828");
assert.ok(scale.BANDS[5].openEnded);

const mena = byName.MENA;
const europe = byName.Europe;
const cac = byName["Central Asia & Caucasus"];
const na = byName["North America"];
const oceania = byName.Oceania;
assert.strictEqual(mena.D_1990_2020_popweighted, 1.89);
assert.strictEqual(europe.D_1990_2020_popweighted, 2.42);
assert.strictEqual(cac.D_1990_2020_popweighted, 5.78);
assert.ok(na && oceania);
assert.strictEqual(scale.colorForD(mena.D_1990_2020_popweighted), "#fb8c00", "MENA 1.89 is orange");
assert.strictEqual(scale.colorForD(europe.D_1990_2020_popweighted), "#c62828", "Europe 2.42 is red");
assert.strictEqual(scale.colorForD(cac.D_1990_2020_popweighted), "#c62828", "Central Asia & Caucasus 5.78 is red");
assert.strictEqual(scale.colorForD(na.D_1990_2020_popweighted), "#c62828", "North America is red");
assert.strictEqual(scale.colorForD(oceania.D_1990_2020_popweighted), "#c62828", "Oceania is red");
assert.ok(scale.isFlaggedRegion("Central Asia & Caucasus"));
assert.ok(!scale.isFlaggedRegion("Europe"));
assert.strictEqual(cac.xshare_1990_popweighted, 8.67);
assert.strictEqual(cac.xshare_2020_popweighted, 2.9);

const en = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).demographics;
assert.ok(en.regional_explainer.indexOf("population-weighted") !== -1);
assert.ok(en.regional_explainer.indexOf("either direction") !== -1);
assert.ok(en.regional_flag_cac.indexOf("8.7%") !== -1);
assert.ok(en.regional_flag_cac.indexOf("2.9%") !== -1);
assert.ok(en.regional_scale_note.indexOf("red 2 or over") !== -1);

console.log("demographics-regional-scale.test.js: ok");
