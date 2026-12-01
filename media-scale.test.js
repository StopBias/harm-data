// Endpoint checks for the Media map purple-to-cyan scale.
// Run: node media-scale.test.js
"use strict";

var fs = require("fs");
var assert = require("assert");
var api = require("./media-scale.js");

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    console.error("FAIL " + label + ": expected " + expected + ", got " + actual);
    process.exitCode = 1;
  }
}

assertEqual(api.colorForL(2), "#0cc0df", "antiwhite end");
assertEqual(api.colorForL(-2), "#a455fe", "antinonwhite end");
assertEqual(api.colorForL(0), "#f7f7f7", "centre");
assertEqual(api.MEDIA_ANTIWHITE, "#0cc0df", "MEDIA_ANTIWHITE");
assertEqual(api.MEDIA_ANTINONWHITE, "#a455fe", "MEDIA_ANTINONWHITE");
assertEqual(api.leanL(1, 4), 2, "european less 4x → L=2 cyan");
assertEqual(api.leanL(4, 1), -2, "european more 4x → L=-2 purple");
assertEqual(api.leanL(1, 1), 0, "equal → midpoint");

var html = fs.readFileSync("index.html", "utf8");
assertEqual(html.indexOf("HarmMediaScale.colorForL") !== -1, true, "index.html reuses HarmMediaScale");
assertEqual(/const MEDIA_SCALE = \[/.test(html), false, "index.html does not redefine MEDIA_SCALE");

var css = fs.readFileSync("media.css", "utf8");
assertEqual(css.indexOf("#fdb863") === -1 && css.indexOf("#e08214") === -1 && css.indexOf("#b35806") === -1, true, "legend bar has no brown stops");
assertEqual(css.indexOf("#9fe3ef") === -1 && css.indexOf("#2bb4cc") === -1 && css.indexOf("#077183") === -1, true, "legend bar has no previous cyan stops");
assertEqual(css.indexOf("#542788") === -1 && css.indexOf("#8073ac") === -1 && css.indexOf("#b2abd2") === -1, true, "legend bar has no previous purple stops");
assertEqual(css.indexOf("#6e0cdf") === -1 && css.indexOf("#a769e9") === -1 && css.indexOf("#d2b0f1") === -1, true, "legend bar has no option-3 purple stops");
assertEqual(css.indexOf("#a455fe, #c68dfd, #e1c2fb") !== -1, true, "legend bar purple stops");
assertEqual(css.indexOf("#a9e5ef, #5ad2e7, #0cc0df") !== -1, true, "legend bar cyan stops");

if (!process.exitCode) console.log("media-scale: endpoint checks passed");
