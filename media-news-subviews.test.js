// News coverage sub-views and police pilot figures.
// Run: node --test media-news-subviews.test.js
"use strict";

var fs = require("fs");
var path = require("path");
var assert = require("assert");
var { describe, it } = require("node:test");
var cp = require("child_process");

var root = __dirname;
var js = fs.readFileSync(path.join(root, "media.js"), "utf8");
var css = fs.readFileSync(path.join(root, "media.css"), "utf8");
var jsonPath = path.join(root, "data/media/police_pilot_2020.json");
var langs = ["en", "de", "es", "fr", "it", "pt", "ru", "uk", "pl", "hu", "sv"];

describe("news coverage sub-menus", function () {
  it("renames News to News coverage and adds homicide and police custody subs", function () {
    var en = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8"));
    assert.strictEqual(en.media.sub_news, "News coverage");
    assert.strictEqual(en.media.sub_homicide, "Homicide");
    assert.strictEqual(en.media.sub_police, "Deaths in police custody");
  });

  it("routes #media to homicide and #media/news/police-custody to the police view", function () {
    assert.ok(js.indexOf('hash === "#media/news/police-custody"') !== -1);
    assert.ok(js.indexOf('if (tab === "police-custody") return "#media/news/police-custody"') !== -1);
    assert.ok(js.indexOf('hash === "#media" || hash === "#media/news" || hash === "#media/news/homicide"') !== -1);
    assert.ok(js.indexOf('id="media-news-subs"') !== -1);
    assert.ok(js.indexOf('data-news-sub="homicide"') !== -1);
    assert.ok(js.indexOf('data-news-sub="police-custody"') !== -1);
    assert.ok(js.indexOf('function labelNewsSubs') !== -1);
  });

  it("keeps the homicide view as the current news audit and draft-grey map", function () {
    assert.ok(js.indexOf("summary_audit_homicide_draft.json") !== -1);
    assert.ok(js.indexOf("DRAFT_MAP_COLOR") !== -1);
    assert.ok(js.indexOf('t("fbi_race_caveat")') !== -1);
    assert.ok(js.indexOf('t("sign_clarifier")') !== -1);
  });

  it("translates new news strings in all 11 language files", function () {
    langs.forEach(function (lang) {
      var pack = JSON.parse(fs.readFileSync(path.join(root, "i18n", lang + ".json"), "utf8")).media;
      ["sub_homicide", "sub_police", "sign_clarifier", "fbi_race_caveat", "news_white_definition",
        "bias_antinonwhite_tip", "index_antinonwhite", "police_badge", "police_scope",
        "legend_minus"].forEach(function (key) {
        assert.ok(typeof pack[key] === "string" && pack[key].length > 0, lang + " " + key);
      });
      if (lang === "en") {
        assert.strictEqual(pack.legend_minus, "Antinonwhite lean");
        assert.ok(pack.bias_antinonwhite_tip.indexOf("Antinonwhite bias:") === 0);
        assert.ok(pack.sign_clarifier.indexOf("antinonwhite lean") !== -1);
      }
    });
  });
});

describe("police pilot 2020 JSON", function () {
  var policeIndexCsv = "/workspace/stopbias/police/police_index.csv";
  it("is rebuilt from the aggregate CSVs and matches committed figures", {
    skip: fs.existsSync(policeIndexCsv)
      ? false
      : policeIndexCsv + " is not present; skipping rebuild from the aggregate CSVs"
  }, function () {
    var before = fs.readFileSync(jsonPath, "utf8");
    var built = cp.spawnSync("python3", ["data/media/build_police_pilot_2020.py"], { encoding: "utf8", cwd: root });
    assert.strictEqual(built.status, 0, built.stderr || built.stdout);
    assert.strictEqual(fs.readFileSync(jsonPath, "utf8"), before);
  });

  it("stores only the specified aggregates and no victim names", function () {
    var d = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    assert.strictEqual(d.pilot, true);
    assert.strictEqual(d.finding_published, false);
    assert.strictEqual(d.year, 2020);
    assert.strictEqual(d.killings.white, 520);
    assert.strictEqual(d.killings.black, 288);
    assert.ok(Math.abs(d.all_sampled.white - 0.13581532416502945) < 1e-12);
    assert.ok(Math.abs(d.all_sampled.black - 0.41782456140350877) < 1e-12);
    assert.strictEqual(d.all_sampled.ratio_display, "+3.08×");
    assert.strictEqual(d.all_sampled.ci95, "1.90–5.79");
    assert.ok(Math.abs(d.all_sampled.white_mean_stories - 0.49212180746561884) < 1e-12);
    assert.ok(Math.abs(d.all_sampled.black_mean_stories - 98.68652631578946) < 1e-12);
    assert.ok(Math.abs(d.excluding_george_floyd.black_mean_stories - 28.523450704225347) < 1e-12);
    assert.strictEqual(d.random_stratum_only.white, 0.13);
    assert.strictEqual(d.random_stratum_only.black, 0.38);
    assert.strictEqual(d.random_stratum_only.ratio_display, "+2.92×");
    var blob = JSON.stringify(d);
    assert.ok(blob.indexOf("police_victims_coverage") === -1);
    assert.ok(!/Michael K\. Nelson|Breonna Taylor/.test(blob));
  });

  it("loads the JSON in the police sub-view and does not colour the map from the pilot", function () {
    assert.ok(js.indexOf("data/media/police_pilot_2020.json") !== -1);
    assert.ok(js.indexOf("function policeCardsHtml") !== -1);
    assert.ok(js.indexOf('tabFromHash() === "police-custody"') !== -1);
    assert.ok(js.indexOf('t("tt_pilot")') !== -1);
    assert.ok(js.indexOf("mediaThermometerHtml") !== -1);
  });
});

describe("racism coverage thermometer", function () {
  it("adds the news-style thermometer with no marker and not-yet-measured text", function () {
    var rc = fs.readFileSync(path.join(root, "racism-concepts.js"), "utf8");
    assert.ok(rc.indexOf("mediaThermometerHtml") !== -1);
    assert.ok(rc.indexOf("notMeasured: true") !== -1);
    assert.ok(rc.indexOf("thermometer_not_measured") !== -1);
    var en = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8"));
    assert.strictEqual(en.racism_concepts.thermometer_title, "Antiwhite media bias index");
    assert.strictEqual(en.racism_concepts.thermometer_not_measured, "Not yet measured");
  });
});

describe("bias tooltips and Hollywood thermometer", function () {
  it("keeps the exact antinonwhite tip and adds the antiwhite tip", function () {
    var en = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8"));
    assert.strictEqual(
      en.media.bias_antinonwhite_tip,
      "Antinonwhite bias: bias against all people who are not of ethnic European descent, including the ethnic Jewish community, Sub-Saharan Black people and other non-European groups."
    );
    assert.strictEqual(
      en.media.bias_antiwhite_tip,
      "Antiwhite bias: bias against people of ethnic European descent."
    );
    assert.ok(js.indexOf("media.bias_antiwhite_tip") !== -1);
    assert.ok(js.indexOf("legend-scale-cyan") !== -1);
  });
  it("adds a draft Antiwhite media bias index thermometer on Hollywood", function () {
    var hw = fs.readFileSync(path.join(root, "hollywood.js"), "utf8");
    assert.ok(hw.indexOf("mediaThermometerHtml") !== -1);
    assert.ok(hw.indexOf("thermometer_not_measured") !== -1);
    assert.ok(hw.indexOf("thermometer_needed") !== -1);
    var en = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8"));
    assert.strictEqual(en.hollywood.thermometer_not_measured, "Not yet measured");
    assert.ok(en.hollywood.thermometer_needed.length > 20);
  });
});
