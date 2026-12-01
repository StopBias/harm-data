"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const api = require("./finance-scale.js");

describe("HarmFinanceScale", () => {
  it("uses blue for antiwhite (European funded less) and purple for antinonwhite, matching Media", () => {
    assert.strictEqual(api.FINANCE_ANTIWHITE, "#2563EB");
    assert.strictEqual(api.FINANCE_ANTINONWHITE, "#8B2FC9");
    assert.strictEqual(api.FINANCE_MID, "#f7f7f7");
    assert.strictEqual(api.FINANCE_PENDING_COLOR, "#e6e8eb");
    assert.strictEqual(api.colorForL(2), "#2563eb");
    assert.strictEqual(api.colorForL(-2), "#8b2fc9");
    assert.strictEqual(api.colorForL(0), "#f7f7f7");
    assert.strictEqual(api.colorForL(null), "#e6e8eb");
    // Distinct from the Media cyan / purple pair.
    assert.notStrictEqual(api.FINANCE_ANTIWHITE, "#0cc0df");
    assert.notStrictEqual(api.FINANCE_ANTINONWHITE, "#0cc0df");
    assert.notStrictEqual(api.FINANCE_ANTIWHITE, "#a455fe");
    assert.notStrictEqual(api.FINANCE_ANTINONWHITE, "#a455fe");
  });

  it("leans blue when Ethnic European is funded less", () => {
    const L = api.leanL(1, 4);
    assert.ok(L > 0);
    assert.strictEqual(L, 2);
    assert.strictEqual(api.colorForL(L), "#2563eb");
    assert.strictEqual(api.markerLeftPercent(L), 100);
    assert.strictEqual(api.markerLeftPercent(-2), 0);
    assert.strictEqual(api.markerLeftPercent(0), 50);
  });

  it("colours Ethnic European blue and other groups purple shades", () => {
    assert.strictEqual(api.colorForGroup("european"), "#2563EB");
    assert.strictEqual(api.colorForGroup("european_heritage_gross"), "#2563EB");
    assert.strictEqual(api.colorForGroup("heritage_narrow"), "#2563EB");
    assert.strictEqual(api.colorForGroup("jewish"), "#8B2FC9");
    assert.strictEqual(api.colorForGroup("jewish_communal_gross"), "#8B2FC9");
    assert.strictEqual(api.colorForGroup("jfna_unrestricted"), "#8B2FC9");
    assert.strictEqual(api.colorForGroup("african"), "#A85ED9");
    assert.notStrictEqual(api.colorForGroup("muslim"), api.colorForGroup("african"));
    assert.notStrictEqual(api.colorForGroup("chinese"), api.colorForGroup("european"));
    assert.ok(/^#/.test(api.colorForGroup("unknown-non-european")));
  });

  it("does not share constants with the Media scale file", () => {
    const media = fs.readFileSync(path.join(__dirname, "media-scale.js"), "utf8");
    const finance = fs.readFileSync(path.join(__dirname, "finance-scale.js"), "utf8");
    assert.ok(media.indexOf("#0cc0df") !== -1);
    assert.ok(finance.indexOf("#0cc0df") === -1);
    assert.ok(finance.indexOf("#2563EB") !== -1 || finance.indexOf("#2563eb") !== -1);
    const css = fs.readFileSync(path.join(__dirname, "finances.css"), "utf8");
    assert.ok(css.indexOf("#8B2FC9") !== -1);
    assert.ok(css.indexOf("#2563EB") !== -1);
  });
});
