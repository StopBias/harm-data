// Racism coverage data loader and Media-tab wiring.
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
  "PROVISIONAL. Toronto Star blocked (2 rows only). 2,080 pieces machine rule-coded (rule_v1), 35 hand-coded. Rule-vs-hand agreement 92% on a fresh sample.");
assert.strictEqual(canData.coverage.partial, true);
assert.strictEqual(canData.coverage.hand_checked, false);
assert.strictEqual(canData.coverage.method, "rule_v1");
assert.deepStrictEqual(canData.coverage.coding_methods, { rule_v1: 2080, hand: 35 });
assert.strictEqual(canData.coverage.show_outlet_comparisons, false);
assert.strictEqual(canData.coverage.examples_are_defended_or_cited, true);
assert.strictEqual(canData.coverage.outlets_included, 7);
assert.strictEqual(canData.coverage.outlets_planned, 7);
assert.deepStrictEqual(canData.coverage.outlets, [
  "CBC", "Globe and Mail", "Toronto Star", "Global News",
  "CTV News", "National Post", "Toronto Sun"
]);
assert.deepStrictEqual(canData.coverage.outlets_effectively_missing, [
  { label: "Toronto Star", rows: 2 }
]);
assert.strictEqual(canData.coverage.rule_vs_hand_agreement, "92% on a fresh sample");
assert.strictEqual(canData.coverage.date_start, "2021-01-07");
assert.strictEqual(canData.coverage.date_end, "2026-11-28");
assert.ok(/PROVISIONAL/.test(canData.coverage.label));
assert.ok(/Toronto Star blocked \(2 rows only\)/.test(canData.coverage.label));
assert.ok(/92% on a fresh sample/.test(canData.coverage.label));

// Counts come from the aggregator; do not invent or "round" them.
assert.strictEqual(canData.news.n, 1442);
assert.deepStrictEqual(canData.news.themes, {
  antiwhite: 1,
  anti_ethnic_jewish: 450,
  anti_black: 99,
  anti_asian: 63,
  other: 829
});
assert.strictEqual(
  Object.keys(canData.news.themes).reduce(function (s, k) { return s + canData.news.themes[k]; }, 0),
  canData.news.n
);
assert.strictEqual(canData.opinion.n, 673);
assert.deepStrictEqual(canData.opinion.themes, {
  antiwhite: 0,
  anti_ethnic_jewish: 445,
  anti_black: 11,
  anti_asian: 12,
  other: 205
});
assert.strictEqual(
  Object.keys(canData.opinion.themes).reduce(function (s, k) { return s + canData.opinion.themes[k]; }, 0),
  canData.opinion.n
);
assert.strictEqual(canData.opinion.examples_n, 673);
assert.deepStrictEqual(canData.opinion.examples, {
  ethnic_european: 6,
  ethnic_jewish: 493,
  black: 66,
  asian: 39,
  other: 212
});

var newsSlices = api.themeSlices(data, canData, "news");
assert.strictEqual(newsSlices.n, 1442);
assert.strictEqual(newsSlices.slices[0].id, "antiwhite");
assert.strictEqual(newsSlices.slices[0].count, 1);
assert.strictEqual(newsSlices.slices[1].count, 450);
var opinionSlices = api.themeSlices(data, canData, "opinion");
assert.strictEqual(opinionSlices.n, 673);
var examples = api.exampleRows(data, canData);
assert.strictEqual(examples.n, 673);
assert.strictEqual(examples.rows[0].count, 6);
assert.ok(Math.abs(examples.rows[0].share - (6 / 673) * 100) < 1e-9);
assert.ok(examples.rows.reduce(function (a, r) { return a + r.share; }, 0) > 100);

var frame = canData.frame_white_as_perpetrator;
assert.ok(frame, "Canada should show white-as-perpetrator framing counts");
assert.strictEqual(frame.n, 17);
assert.strictEqual(frame.news, 17);
assert.strictEqual(frame.opinion, 0);
assert.strictEqual(frame.denominator, 2115);
assert.strictEqual(frame.author_voice, 10);
assert.strictEqual(frame.quoted_source, 7);
assert.strictEqual(frame.opinion_not_hand_checked, true);
assert.deepStrictEqual(api.frameBlock(canData), frame);
assert.strictEqual(api.frameBlock({ id: "USA", status: "pending" }), null);
assert.strictEqual(api.frameBlock({ frame_white_as_perpetrator: { n: 0 } }), null);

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
assert.ok(mediaJs.indexOf('data-sub="racism-concepts"') !== -1, "Racism coverage sub-button missing in media.js");
assert.ok(mediaJs.indexOf("#media/racism-concepts") !== -1, "racism-concepts hash route missing");
var subBlock = mediaJs.match(/id="media-subviews">[\s\S]*?<\/div>/);
assert.ok(subBlock, "media-subviews group missing");
var subOrder = [];
subBlock[0].replace(/data-sub="([^"]+)"/g, function (_, id) { subOrder.push(id); });
assert.deepStrictEqual(subOrder, ["news", "racism-concepts", "hollywood"],
  "Media sub-menu should be News, Racism coverage, Hollywood");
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
  en: "Racism coverage",
  de: "Rassismusberichterstattung",
  es: "Cobertura del racismo",
  fr: "Couverture du racisme",
  it: "Copertura del razzismo",
  pt: "Cobertura do racismo",
  ru: "Освещение расизма",
  uk: "Висвітлення расизму",
  pl: "Relacje o rasizmie",
  hu: "Rasszizmus a médiában",
  sv: "Rasismbevakning"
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
assert.ok(/Ethnic Jewish|Ethnic Jews|ethnic Jewish|ethnic Jews/.test(
  JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).racism_concepts.example_ethnic_jewish
));
assert.ok(/Ethnic European|ethnic European/.test(
  JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).racism_concepts.example_ethnic_european
));

var readme = fs.readFileSync(path.join(root, "data/racism_concepts.md"), "utf8");
assert.ok(readme.indexOf("pieces.csv") !== -1, "README should describe the drop-in CSV");
assert.ok(readme.indexOf("example_ethnic_european") !== -1);
assert.ok(readme.indexOf("antiwhite") !== -1);

var script = fs.readFileSync(path.join(root, "scripts/aggregate_racism_concepts.py"), "utf8");
assert.ok(script.indexOf("theme_hand") !== -1, "aggregator must honour a theme_hand override");
assert.ok(script.indexOf("antiwhite_hand") !== -1 || script.indexOf("_hand") !== -1);
assert.ok(script.indexOf("primary_theme") !== -1, "aggregator must use primary_theme when present");
assert.ok(script.indexOf("coding_method") !== -1, "aggregator must count coding_method");
assert.ok(script.indexOf("frame_white_as_perpetrator") !== -1, "aggregator must read the frame flag");
assert.ok(script.indexOf("anti_south_asian") !== -1);
assert.ok(script.indexOf("canada.csv") !== -1);
assert.ok(!fs.existsSync(path.join(root, "data/racism_concepts/canada.csv")), "do not commit the full CSV");
assert.ok(!fs.existsSync(path.join(root, "data/racism_concepts/pieces.csv")), "do not commit the full CSV");

assert.ok(js.indexOf("coverage.label") !== -1 || js.indexOf("cov.label") !== -1, "view must show the coverage label");
assert.ok(js.indexOf("show_outlet_comparisons") !== -1, "view must be able to suppress outlet comparisons");
assert.ok(js.indexOf("coverage_no_outlet_compare") !== -1);
assert.ok(js.indexOf("frame_white_as_perpetrator") !== -1, "view must be able to show the frame counts");
assert.ok(js.indexOf("frame_caveat") !== -1, "view must label the frame flag caveat");
assert.ok(js.indexOf("method_mixed") !== -1);
assert.ok(readme.indexOf("aggregate_racism_concepts.py") !== -1, "schema should document the aggregator");
assert.ok(readme.indexOf("theme_hand") !== -1, "schema should document hand-code overrides");
assert.ok(readme.indexOf("primary_theme") !== -1);
assert.ok(readme.indexOf("frame_white_as_perpetrator") !== -1);
assert.ok(readme.indexOf("defended") !== -1);
assert.ok(/antiwhite/.test(enRc.theme_antiwhite));
assert.strictEqual(enRc.frame_caveat, "Opinion rows not yet hand-checked for this flag.");

// Shared-map metric: antiwhite share of news and opinion combined.
var can = api.byId(api.countries(data), "CAN");
var usa = api.byId(api.countries(data), "USA");
var metric = api.antiwhiteShare(can);
assert.ok(metric, "Canada has a measured antiwhite share");
assert.strictEqual(metric.count, 1);
assert.strictEqual(metric.total, 2115);
assert.ok(Math.abs(metric.share - 1 / 2115) < 1e-15, "share is 1/2115, not a rounded zero");
assert.strictEqual(api.antiwhiteShare(usa), null, "pending countries are not a 0 share");
assert.strictEqual(api.antiwhiteShare({ id: "XXX" }), null);

var canState = api.racismCountryState(data, "CAN");
var usaState = api.racismCountryState(data, "USA");
var missingState = api.racismCountryState(data, "ZZZ");
assert.strictEqual(canState.status, "coded");
assert.strictEqual(usaState.status, "pending");
assert.strictEqual(missingState.status, "pending");
assert.strictEqual(usaState.color, api.RACISM_PENDING_COLOR);
assert.strictEqual(missingState.color, api.RACISM_PENDING_COLOR);
assert.notStrictEqual(canState.color, api.RACISM_PENDING_COLOR, "a tiny measured share must not use the pending grey");
assert.strictEqual(api.racismColorForShare(null), api.RACISM_PENDING_COLOR);
assert.deepStrictEqual(api.racismCodedIsos(data), ["CAN"]);

var enMap = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).racism_concepts;
assert.strictEqual(enMap.map_h_note, "PROVISIONAL");
assert.strictEqual(enMap.tt_pending, "Not yet measured");

var mediaJs = fs.readFileSync(path.join(root, "media.js"), "utf8");
assert.ok(/setMode\(racism \? "racism"/.test(mediaJs), "Racism coverage must set the shared map mode");
assert.ok(!/layout\.hidden = .*racism/.test(mediaJs), "Racism coverage must not hide the shared map layout");

var indexHtml = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(indexHtml.indexOf("racism-map-h") !== -1);
assert.ok(indexHtml.indexOf('mode === "racism"') !== -1 || indexHtml.indexOf("mode === 'racism'") !== -1);

console.log("All racism-coverage checks passed.");

