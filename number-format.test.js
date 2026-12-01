"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const NF = require("./number-format.js");

function ungrouped(text) {
  return NF.ungroupedRuns(text);
}

(function locales() {
  assert.strictEqual(NF.formatNumber(1234567, "en"), "1,234,567");
  assert.strictEqual(NF.formatNumber(1234567, "de"), "1.234.567");
  assert.strictEqual(NF.formatNumber(1234567, "fr").replace(/\s/g, " "), "1 234 567");
  assert.strictEqual(NF.formatYear(2021), "2021");
  assert.strictEqual(NF.formatNumber(12.34, "en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), "12.34");
  assert.strictEqual(NF.formatNumber(12.34, "de", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), "12,34");
  assert.deepStrictEqual(ungrouped(NF.formatNumber(1505141, "en")), []);
  assert.deepStrictEqual(ungrouped("cited 2021"), []);
  assert.deepStrictEqual(ungrouped("1505141"), ["1505141"]);
  console.log("OK number format locales");
})();

(function financesDublin() {
  const data = require("./data/municipal_finances.json");
  const dublin = data.cities.filter(c => c.id === "dublin")[0];
  const jewish = dublin.totals.by_side.jewish.total;
  assert.strictEqual(jewish, 1505141);
  const en = NF.formatMoney(jewish, "en", "EUR", 0);
  const de = NF.formatMoney(jewish, "de", "EUR", 0);
  assert.ok(en.indexOf("1,505,141") !== -1, en);
  assert.ok(de.indexOf("1.505.141") !== -1, de);
  assert.ok(en.indexOf("1505141") === -1 && de.indexOf("1505141") === -1);

  const parts = [];
  data.cities.forEach(city => {
    const sides = (city.totals && city.totals.by_side) || {};
    Object.keys(sides).forEach(id => {
      const row = sides[id] || {};
      ["total", "total_excl_religious", "per_person", "population"].forEach(key => {
        if (row[key] != null && isFinite(Number(row[key]))) {
          const digits = String(row[key]).indexOf(".") === -1 ? 0 : String(row[key]).length - String(row[key]).indexOf(".") - 1;
          parts.push(NF.formatNumber(row[key], "en", {
            minimumFractionDigits: Math.min(digits, 2),
            maximumFractionDigits: Math.min(digits, 20)
          }));
        }
      });
    });
    (city.populations || []).forEach(p => {
      if (p && p.count != null) parts.push(NF.formatNumber(p.count, "en", { maximumFractionDigits: 0 }));
    });
    (city.organizations || []).forEach(org => {
      if (org && org.amount != null && isFinite(Number(org.amount))) {
        parts.push(NF.formatMoney(org.amount, "en", city.currency || "USD", 0));
      }
    });
  });
  const rendered = parts.join("\n");
  const hits = ungrouped(rendered);
  assert.deepStrictEqual(hits, [], "ungrouped finances numbers: " + hits.slice(0, 8).join(", "));
  console.log("OK finances numbers grouped, including Dublin");
})();

(function perTab() {
  const root = __dirname;
  const files = [
    "index.html",
    "demographics.js",
    "demographics-rank.js",
    "demographics-supplements.js",
    "media.js",
    "hollywood.js",
    "racism-concepts.js",
    "age.js",
    "finances.js",
    "municipal-finances.js",
    "finance-comparator.js"
  ];
  files.forEach(name => {
    const src = fs.readFileSync(path.join(root, name), "utf8");
    assert.ok(src.indexOf("HarmNumberFormat") !== -1, name + " must use the shared formatter");
  });
  assert.ok(fs.readFileSync(path.join(root, "demographics.js"), "utf8").indexOf("function fmtYear") !== -1);
  const yearSrc = fs.readFileSync(path.join(root, "demographics.js"), "utf8");
  assert.ok(/function fmtYear[\s\S]*?String\(Math\.round/.test(yearSrc), "years stay ungrouped");

  assert.strictEqual(NF.formatNumber(12345678, "en", { maximumFractionDigits: 0 }), "12,345,678");
  assert.strictEqual(NF.formatNumber(0.42, "de", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), "0,42");
  assert.strictEqual(NF.formatNumber(84521, "en", { maximumFractionDigits: 0 }), "84,521");
  assert.strictEqual(NF.formatNumber(2400, "sv", { maximumFractionDigits: 0 }).replace(/\s/g, " "), "2 400");
  console.log("OK per-tab number formatter wiring");
})();
