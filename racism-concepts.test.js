// Racism concepts data loader and Media-tab wiring.
// Run: node racism-concepts.test.js
"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");
var api = require("./racism-concepts.js");

var root = __dirname;
var data = JSON.parse(fs.readFileSync(path.join(root, "data/racism_concepts.json"), "utf8"));

assert.strictEqual(data.version, "0.1.0-draft");
assert.strictEqual(data.draft, true);
assert.strictEqual(data.finding_published, false);
assert.strictEqual(data.default_country, "CAN");
assert.ok(Array.isArray(data.countries) && data.countries.length >= 1, "countries[] required");
assert.ok(Array.isArray(data.themes) && data.themes.length >= 1, "themes[] required");
assert.ok(Array.isArray(data.example_groups) && data.example_groups.length >= 1, "example_groups[] required");

var expectedOrder = [
  "CAN", "USA", "AUS", "NZL", "GBR", "ESP", "FRA", "DEU", "ITA", "eastern-europe"
];
assert.deepStrictEqual(data.countries.map(function (c) { return c.id; }), expectedOrder);
assert.ok(data.countries.every(function (c) { return c && c.id && c.label && c.status; }));

// Other countries still have no counts; a missing n is "no data", not zero.
data.countries.slice(1).forEach(function (c) {
  assert.strictEqual(api.hasCounts(c), false, c.id + " should have no counts yet");
  assert.strictEqual(api.numericN(c.news), null, c.id + " news.n must be absent");
  assert.strictEqual(api.numericN(c.opinion), null, c.id + " opinion.n must be absent");
  assert.strictEqual(api.themeSlices(data, c, "news"), null);
  assert.strictEqual(api.themeSlices(data, c, "opinion"), null);
  assert.strictEqual(api.exampleRows(data, c), null);
  var blob = JSON.stringify(c);
  assert.ok(!/"n"\s*:/.test(blob), c.id + " must not include count fields");
});

var canData = data.countries[0];
assert.strictEqual(canData.id, "CAN");
assert.strictEqual(canData.status, "coded", "Canada has coded provisional counts");
assert.strictEqual(canData.provisional, true);
assert.deepStrictEqual(canData.period, { start: "2021-01", end: "2026-11" });
assert.ok(api.hasCounts(canData));
assert.strictEqual(canData.coverage.label,
  "PROVISIONAL, partial: 3 of 7 outlets, machine rule-coded, not hand-checked");
assert.strictEqual(canData.coverage.partial, true);
assert.strictEqual(canData.coverage.hand_checked, false);
assert.strictEqual(canData.coverage.method, "rule_v1");
assert.strictEqual(canData.coverage.show_outlet_comparisons, false);
assert.strictEqual(canData.coverage.examples_are_defended_or_cited, true);
assert.strictEqual(canData.coverage.outlets_included, 3);
assert.strictEqual(canData.coverage.outlets_planned, 7);
assert.deepStrictEqual(canData.coverage.outlets,
  ["Global News", "National Post", "Toronto Sun"]);
assert.strictEqual(canData.coverage.date_start, "2021-01-12");
assert.strictEqual(canData.coverage.date_end, "2026-11-27");

// Counts come from the aggregator; do not invent or "round" them.
assert.strictEqual(canData.news.n, 923);
assert.deepStrictEqual(canData.news.themes, {
  antiwhite: 0,
  anti_ethnic_jewish: 300,
  anti_black: 54,
  anti_asian: 50,
  other: 519
});
assert.strictEqual(
  Object.keys(canData.news.themes).reduce(function (s, k) { return s + canData.news.themes[k]; }, 0),
  canData.news.n
);
assert.strictEqual(canData.opinion.n, 629);
assert.deepStrictEqual(canData.opinion.themes, {
  antiwhite: 0,
  anti_ethnic_jewish: 407,
  anti_black: 11,
  anti_asian: 10,
  other: 201
});
assert.strictEqual(
  Object.keys(canData.opinion.themes).reduce(function (s, k) { return s + canData.opinion.themes[k]; }, 0),
  canData.opinion.n
);
assert.strictEqual(canData.opinion.examples_n, 629);
assert.deepStrictEqual(canData.opinion.examples, {
  ethnic_european: 5,
  ethnic_jewish: 461,
  black: 62,
  asian: 39,
  other: 191
});

var newsSlices = api.themeSlices(data, canData, "news");
assert.strictEqual(newsSlices.n, 923);
assert.strictEqual(newsSlices.slices[0].id, "antiwhite");
assert.strictEqual(newsSlices.slices[0].count, 0);
assert.strictEqual(newsSlices.slices[1].count, 300);
var opinionSlices = api.themeSlices(data, canData, "opinion");
assert.strictEqual(opinionSlices.n, 629);
var examples = api.exampleRows(data, canData);
assert.strictEqual(examples.n, 629);
assert.strictEqual(examples.rows[0].count, 5);
assert.ok(Math.abs(examples.rows[0].share - (5 / 629) * 100) < 1e-9);
assert.ok(examples.rows.reduce(function (a, r) { return a + r.share; }, 0) > 100);

assert.strictEqual(
  api.formatList(["Global News", "National Post", "Toronto Sun"]),
  "Global News, National Post and Toronto Sun"
);

var can = api.defaultCountry(data);
assert.strictEqual(can.id, "CAN");
assert.strictEqual(api.countryFromHash(data, "#media/racism-concepts").id, "CAN");
assert.strictEqual(api.countryFromHash(data, "#media/racism-concepts/USA").id, "USA");
assert.strictEqual(api.countryFromHash(data, "#media/racism-concepts/eastern-europe").id, "eastern-europe");
assert.strictEqual(api.countryFromHash(data, "#media/racism-concepts/unknown").id, "CAN");
assert.strictEqual(api.hashForCountry(data, can), "#media/racism-concepts");
assert.strictEqual(api.hashForCountry(data, api.byId(data.countries, "USA")), "#media/racism-concepts/USA");
assert.strictEqual(
  api.hashForCountry(data, api.byId(data.countries, "eastern-europe")),
  "#media/racism-concepts/eastern-europe"
);

assert.strictEqual(api.countryI18nKey("eastern-europe"), "country_eastern_europe");
assert.strictEqual(api.countryI18nKey("CAN"), "country_CAN");
var enRc = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).racism_concepts;
data.countries.forEach(function (c) {
  var key = api.countryI18nKey(c.id);
  assert.ok(enRc[key], "missing i18n key " + key);
  assert.ok(enRc[key].indexOf("racism_concepts.") === -1);
});

// A country that exists only in data is routable with no code change.
var extra = {
  default_country: "CAN",
  countries: data.countries.concat([{ id: "IRL", label: "Ireland", status: "pending" }])
};
assert.strictEqual(api.countryFromHash(extra, "#media/racism-concepts/IRL").id, "IRL");
assert.strictEqual(api.hashForCountry(extra, { id: "IRL" }), "#media/racism-concepts/IRL");

// Loader arithmetic, using a fixture only (not the committed file).
var fixture = {
  default_country: "CAN",
  themes: data.themes,
  example_groups: data.example_groups,
  countries: [{
    id: "CAN",
    label: "Canada",
    status: "coded",
    news: {
      n: 100,
      themes: {
        antiwhite: 10,
        anti_ethnic_jewish: 20,
        anti_black: 50,
        anti_asian: 15,
        other: 5
      }
    },
    opinion: {
      n: 40,
      themes: {
        antiwhite: 4,
        anti_ethnic_jewish: 8,
        anti_black: 16,
        anti_asian: 8,
        other: 4
      },
      examples_n: 40,
      examples: {
        ethnic_european: 8,
        ethnic_jewish: 20,
        black: 16,
        asian: 4,
        other: 2
      }
    }
  }]
};

assert.strictEqual(api.hasCounts(fixture.countries[0]), true);
var news = api.themeSlices(fixture, fixture.countries[0], "news");
assert.strictEqual(news.n, 100);
assert.deepStrictEqual(news.slices.map(function (s) { return s.id; }), data.themes.map(function (t) { return t.id; }));
assert.deepStrictEqual(news.slices.map(function (s) { return api.roundTo(s.pct, 1); }), [10, 20, 50, 15, 5]);

var opinion = api.themeSlices(fixture, fixture.countries[0], "opinion");
assert.strictEqual(opinion.n, 40);
assert.deepStrictEqual(opinion.slices.map(function (s) { return s.count; }), [4, 8, 16, 8, 4]);
assert.deepStrictEqual(opinion.slices.map(function (s) { return api.roundTo(s.pct, 1); }), [10, 20, 40, 20, 10]);

var examples = api.exampleRows(fixture, fixture.countries[0]);
assert.strictEqual(examples.n, 40);
assert.deepStrictEqual(examples.rows.map(function (r) { return api.roundTo(r.share, 1); }), [20, 50, 40, 10, 5]);
var exampleSum = examples.rows.reduce(function (a, r) { return a + r.share; }, 0);
assert.ok(exampleSum > 100, "example shares may exceed 100%");

// Missing theme keys on a coded country count as zero, not as missing data.
var partial = JSON.parse(JSON.stringify(fixture));
delete partial.countries[0].news.themes.other;
var partialNews = api.themeSlices(partial, partial.countries[0], "news");
assert.strictEqual(partialNews.slices[4].count, 0);

// Zero is a real coded result, not "no data".
var zeroed = {
  id: "CAN",
  status: "coded",
  news: { n: 0, themes: {} },
  opinion: { n: 0, themes: {}, examples_n: 0, examples: {} }
};
assert.strictEqual(api.hasCounts(zeroed), true);
assert.strictEqual(api.themeSlices(fixture, zeroed, "news").n, 0);

// Colours: antiwhite / ethnic European white; anti-ethnic-Jewish / ethnic Jewish red.
function colorOf(list, id) {
  var item = api.byId(list, id);
  return item && String(item.color).toLowerCase();
}
assert.strictEqual(colorOf(data.themes, "antiwhite"), "#ffffff");
assert.strictEqual(colorOf(data.themes, "anti_ethnic_jewish"), "#e01010");
assert.strictEqual(colorOf(data.example_groups, "ethnic_european"), "#ffffff");
assert.strictEqual(colorOf(data.example_groups, "ethnic_jewish"), "#e01010");

// Wiring
var mediaJs = fs.readFileSync(path.join(root, "media.js"), "utf8");
assert.ok(mediaJs.indexOf('data-sub="racism-concepts"') !== -1, "Racism concepts sub-button missing in media.js");
assert.ok(mediaJs.indexOf("#media/racism-concepts") !== -1, "racism-concepts hash route missing");
assert.ok(mediaJs.indexOf("renderRacismConceptsView") !== -1, "renderRacismConceptsView hook missing");
assert.ok(mediaJs.indexOf("tab_racism_concepts") !== -1, "sub-button must use media.tab_racism_concepts");

var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(html.indexOf('id="racism-concepts-view"') !== -1, "racism-concepts-view section missing");
assert.ok(html.indexOf("racism-concepts.js") !== -1, "racism-concepts.js script tag missing");
assert.ok(html.indexOf("racism-concepts.css") !== -1, "racism-concepts.css link missing");
assert.ok(html.indexOf("renderRacismConceptsView") !== -1, "setLang should re-render the view");

var js = fs.readFileSync(path.join(root, "racism-concepts.js"), "utf8");
assert.ok(js.indexOf("data/racism_concepts.json") !== -1, "view must load data/racism_concepts.json");
assert.ok(js.indexOf("Data collection in progress") === -1, "in-progress copy belongs in i18n, not hard-coded");

var labels = {
  en: "Racism concepts",
  de: "Rassismuskonzepte",
  es: "Conceptos de racismo",
  fr: "Concepts de racisme",
  it: "Concetti di razzismo",
  pt: "Conceitos de racismo",
  ru: "Концепции расизма",
  uk: "Концепції расизму",
  pl: "Pojęcia rasizmu",
  hu: "Rasszizmusfogalmak",
  sv: "Rasismbegrepp"
};
var enKeys = Object.keys(JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).racism_concepts);
Object.keys(labels).forEach(function (lang) {
  var i18n = JSON.parse(fs.readFileSync(path.join(root, "i18n", lang + ".json"), "utf8"));
  assert.strictEqual(i18n.media.tab_racism_concepts, labels[lang], "tab label for " + lang);
  assert.ok(i18n.racism_concepts, "racism_concepts strings missing in " + lang);
  enKeys.forEach(function (key) {
    assert.ok(i18n.racism_concepts[key], lang + " missing racism_concepts." + key);
  });
});
assert.ok(/antiwhite/.test(JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).racism_concepts.theme_antiwhite));
assert.ok(/ethnic Jewish|ethnic Jews/.test(
  JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).racism_concepts.example_ethnic_jewish
));
assert.ok(/ethnic European/.test(
  JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).racism_concepts.example_ethnic_european
));

var readme = fs.readFileSync(path.join(root, "data/racism_concepts.md"), "utf8");
assert.ok(readme.indexOf("pieces.csv") !== -1, "README should describe the drop-in CSV");
assert.ok(readme.indexOf("example_ethnic_european") !== -1);
assert.ok(readme.indexOf("antiwhite") !== -1);

var script = fs.readFileSync(path.join(root, "scripts/aggregate_racism_concepts.py"), "utf8");
assert.ok(script.indexOf("theme_hand") !== -1, "aggregator must honour a theme_hand override");
assert.ok(script.indexOf("antiwhite_hand") !== -1 || script.indexOf("_hand") !== -1);
assert.ok(script.indexOf("canada.csv") !== -1);
assert.ok(!fs.existsSync(path.join(root, "data/racism_concepts/canada.csv")), "do not commit the full CSV");
assert.ok(!fs.existsSync(path.join(root, "data/racism_concepts/pieces.csv")), "do not commit the full CSV");

assert.ok(js.indexOf("coverage.label") !== -1 || js.indexOf("cov.label") !== -1, "view must show the coverage label");
assert.ok(js.indexOf("show_outlet_comparisons") !== -1, "view must be able to suppress outlet comparisons");
assert.ok(js.indexOf("coverage_no_outlet_compare") !== -1);
assert.ok(readme.indexOf("aggregate_racism_concepts.py") !== -1, "schema should document the aggregator");
assert.ok(readme.indexOf("theme_hand") !== -1, "schema should document hand-code overrides");
assert.ok(readme.indexOf("defended") !== -1);

console.log("All racism-concepts checks passed.");
