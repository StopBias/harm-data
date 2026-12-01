"use strict";
const { describe, it } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const api = require("./finance-scale.js");

describe("HarmFinanceScale", () => {
  it("uses Media cyan for antiwhite (European funded less) and Media purple for antinonwhite", () => {
    const media = require("./media-scale.js");
    assert.strictEqual(api.FINANCE_ANTIWHITE, media.MEDIA_ANTIWHITE);
    assert.strictEqual(api.FINANCE_ANTINONWHITE, media.MEDIA_ANTINONWHITE);
    assert.strictEqual(api.FINANCE_ANTIWHITE, "#0cc0df");
    assert.strictEqual(api.FINANCE_ANTINONWHITE, "#a455fe");
    assert.strictEqual(api.FINANCE_MID, "#f7f7f7");
    assert.strictEqual(api.FINANCE_PENDING_COLOR, "#e6e8eb");
    assert.strictEqual(api.colorForL(2), media.colorForL(2));
    assert.strictEqual(api.colorForL(-2), media.colorForL(-2));
    assert.strictEqual(api.colorForL(0), "#f7f7f7");
    assert.strictEqual(api.colorForL(null), "#e6e8eb");
    assert.strictEqual(api.barCssGradient(), "linear-gradient(to right, #a455fe, #c68dfd, #e1c2fb, #f7f7f7, #a9e5ef, #5ad2e7, #0cc0df)");
  });

  it("leans blue when Ethnic European is funded less", () => {
    const L = api.leanL(1, 4);
    assert.ok(L > 0);
    assert.strictEqual(L, 2);
    assert.strictEqual(api.colorForL(L), "#0cc0df");
    assert.strictEqual(api.markerLeftPercent(L), 100);
    assert.strictEqual(api.markerLeftPercent(-2), 0);
    assert.strictEqual(api.markerLeftPercent(0), 50);
  });

  it("colours Ethnic European cyan and other groups purple shades around the Media purple", () => {
    assert.strictEqual(api.colorForGroup("european"), "#0CC0DF");
    assert.strictEqual(api.colorForGroup("european_heritage_gross"), "#0CC0DF");
    assert.strictEqual(api.colorForGroup("heritage_narrow"), "#0CC0DF");
    assert.strictEqual(api.colorForGroup("jewish"), "#A455FE");
    assert.strictEqual(api.colorForGroup("jewish_communal_gross"), "#A455FE");
    assert.strictEqual(api.colorForGroup("jfna_unrestricted"), "#A455FE");
    assert.strictEqual(api.colorForGroup("african"), "#C68DFD");
    assert.strictEqual(api.colorForGroup("japanese"), "#E1C2FB");
    assert.strictEqual(api.colorForGroup("chinese"), "#8A3FE0");
    assert.notStrictEqual(api.colorForGroup("muslim"), api.colorForGroup("african"));
    assert.notStrictEqual(api.colorForGroup("chinese"), api.colorForGroup("european"));
    assert.notStrictEqual(api.colorForGroup("chinese"), api.colorForGroup("jewish"));
    assert.ok(/^#/.test(api.colorForGroup("unknown-non-european")));
    assert.strictEqual(api.colorForGroup("unknown-non-european"), "#A455FE");
  });

  it("takes the bias stops from the Media scale file", () => {
    const media = fs.readFileSync(path.join(__dirname, "media-scale.js"), "utf8");
    const finance = fs.readFileSync(path.join(__dirname, "finance-scale.js"), "utf8");
    assert.ok(media.indexOf("#0cc0df") !== -1);
    assert.ok(finance.indexOf("media-scale.js") !== -1);
    assert.ok(finance.indexOf("#2563EB") === -1 && finance.indexOf("#2563eb") === -1);
    assert.ok(finance.indexOf("#8B2FC9") === -1 && finance.indexOf("#8b2fc9") === -1);
    const css = fs.readFileSync(path.join(__dirname, "finances.css"), "utf8");
    assert.ok(css.indexOf("#a455fe, #c68dfd, #e1c2fb, #f7f7f7, #a9e5ef, #5ad2e7, #0cc0df") !== -1);
    assert.ok(css.indexOf("#2563EB") === -1 && css.indexOf("#8B2FC9") === -1);
  });
});
