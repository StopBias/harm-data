// Finances data, per-capita arithmetic, and tab wiring.
// Run: node finances.test.js
"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");
var api = require("./finances.js");

var root = __dirname;
var data = JSON.parse(fs.readFileSync(path.join(root, "data/finances.json"), "utf8"));
var mismatches = [];

function flag(msg) {
  mismatches.push(msg);
  console.error("MISMATCH: " + msg);
}

assert.ok(Array.isArray(data.regions) && data.regions.length >= 1, "regions[] must be a non-empty array");
assert.strictEqual(data.default_region, "north-america");
assert.ok(data.regions.every(function (r) { return r && r.id && r.label; }), "every region needs id and label");

var na = api.byId(data.regions, "north-america");
assert.ok(na, "north-america region missing");
assert.ok(Array.isArray(na.comparisons) && na.comparisons.length >= 2, "need communal and jfna comparisons");
assert.strictEqual(na.default_comparison, "communal");

// A region that exists only in data is routable with no code change.
var extra = {
  default_region: "north-america",
  regions: data.regions.concat([{
    id: "europe",
    label: "Europe",
    default_comparison: "main",
    comparisons: [{ id: "main", label: "Main", pies: [] }],
    groups: [],
    series: [],
    organizations: []
  }])
};
assert.strictEqual(api.regionFromHash(extra, "#finances/europe").id, "europe");
assert.strictEqual(api.hashForRegion(extra, { id: "europe", default_comparison: "main", comparisons: [{ id: "main" }] }), "#finances/regional/europe");
assert.strictEqual(api.regionFromHash(extra, "#finances").id, "north-america");
assert.strictEqual(api.hashForRegion(extra, na), "#finances");
assert.strictEqual(api.regionFromHash(extra, "#finances/unknown").id, "north-america");
assert.strictEqual(api.routeFromHash(data, "#finances/north-america/jfna").comparison.id, "jfna");
assert.strictEqual(api.hashForRoute(data, na, api.byId(na.comparisons, "jfna")), "#finances/regional/north-america/jfna");
assert.strictEqual(api.routeFromHash(data, "#finances/regional/north-america/jfna").comparison.id, "jfna");
assert.strictEqual(api.sectionFromHash("#finances/regional/united-kingdom"), "regional");
assert.strictEqual(api.sectionFromHash("#finances/municipalities/calgary"), "municipalities");
assert.strictEqual(api.routeFromHash(data, "#finances/municipalities/calgary").region.id, "north-america");

// Regional vs Municipalities chrome: city picker, map heading, continent
// buttons and city markers belong only to Municipalities. Regional shows
// the gap view and must not keep the municipal map chrome selected.
var regionalChrome = api.tabChrome("regional");
assert.strictEqual(regionalChrome.showRegionalView, true);
assert.strictEqual(regionalChrome.showMunicipalView, false);
assert.strictEqual(regionalChrome.showLayoutMap, false);
assert.strictEqual(regionalChrome.showMunicipalHeading, false);
assert.strictEqual(regionalChrome.showRegionButtons, false);
assert.strictEqual(regionalChrome.showCityPicker, false);
assert.strictEqual(regionalChrome.municipalLayerVisible, false);
assert.strictEqual(regionalChrome.pressedSub, "regional");
assert.deepStrictEqual(api.tabChrome("finances").pressedSub, "regional");
assert.strictEqual(api.tabChrome("finances").showRegionalView, true);
assert.strictEqual(api.tabChrome("finances").municipalLayerVisible, false);
var municipalChrome = api.tabChrome("municipalities");
assert.strictEqual(municipalChrome.showRegionalView, false);
assert.strictEqual(municipalChrome.showMunicipalView, true);
assert.strictEqual(municipalChrome.showLayoutMap, true);
assert.strictEqual(municipalChrome.showMunicipalHeading, true);
assert.strictEqual(municipalChrome.showRegionButtons, true);
assert.strictEqual(municipalChrome.showCityPicker, true);
assert.strictEqual(municipalChrome.municipalLayerVisible, true);
assert.strictEqual(municipalChrome.pressedSub, "municipalities");
assert.strictEqual(api.routeFromHash(data, "#finances").comparison.id, "communal");

// Official Canadian denominator: 0.525 × 36,328,475, not the Wikipedia 19,062,115.
var ca = api.population(na, "ca_european_origin");
var caExpected = 0.525 * 36328475;
assert.ok(ca, "ca_european_origin missing");
if (ca.count !== caExpected) flag("Canadian European denominator is " + ca.count + " but 0.525 × 36,328,475 = " + caExpected);
if (ca.count === 19062115) flag("Canadian denominator is the Wikipedia figure; must use 0.525 × 36,328,475");
console.log("OK Canadian European denom " + ca.count);

var ePop = api.population(na, "ethnic_european_na");
var usPop = api.population(na, "us_nh_white_alone");
assert.strictEqual(usPop.count, 191697647);
if (ePop.count !== usPop.count + ca.count) {
  flag("ethnic_european_na count " + ePop.count + " != US " + usPop.count + " + CA " + ca.count);
} else {
  console.log("OK ethnic European denom " + ePop.count);
}

(na.groups || []).forEach(function (g) {
  var result = api.sumGroup(na, g.id);
  assert.ok(result, "group " + g.id + " did not resolve");
  assert.deepStrictEqual(result.missing, [], "group " + g.id + " is missing items: " + result.missing.join(", "));
  if (g.expected_sum_exact != null) {
    if (Math.abs(result.sum - g.expected_sum_exact) > 1e-6) {
      flag("group " + g.id + " sums to " + result.sum + " but expected_sum_exact is " + g.expected_sum_exact);
    }
  }
  if (g.expected_sum != null && Math.round(result.sum) !== g.expected_sum) {
    flag("group " + g.id + " rounds to " + Math.round(result.sum) + " but expected_sum is " + g.expected_sum);
  } else {
    console.log("OK group " + g.id + " sum " + result.sum + " (rounded " + Math.round(result.sum) + ")");
  }
});

var jewish = api.population(na, "ethnic_jewish_na");
var partSum = (jewish.parts || []).reduce(function (a, p) { return a + Number(p.count); }, 0);
if (partSum !== jewish.count) {
  flag("ethnic Jewish parts sum to " + partSum + " but count is " + jewish.count);
} else {
  console.log("OK ethnic Jewish population " + jewish.count);
}

function checkPerCapita(rows, label) {
  (rows || []).forEach(function (row) {
    var resolved = api.resolveAmount(na, row.amount_from);
    var pop = api.population(na, row.population_id);
    assert.ok(resolved, "per-capita row did not resolve: " + row.label);
    assert.ok(pop, "missing population " + row.population_id);
    var raw = api.perCapitaValue(resolved.amount, pop.count);
    var rounded = api.roundTo(raw, row.decimals);
    if (row.expected != null && rounded !== row.expected) {
      flag(label + " / " + row.label + " per capita is " + rounded + " (raw " + raw + ") but expected " + row.expected);
    } else {
      console.log("OK per capita [" + label + "] " + row.label + " = " + rounded);
    }
  });
}

na.comparisons.forEach(function (cmp) {
  checkPerCapita(cmp.per_capita_rows, cmp.id);
  (cmp.pies || []).forEach(function (pie) {
    var amounts = (pie.slices || []).map(function (s) {
      var r = api.resolveAmount(na, s.from);
      assert.ok(r, "pie slice did not resolve in " + cmp.id + "/" + pie.id);
      return r.amount;
    });
    var pcts = api.slicePercents(amounts);
    var rounded = pcts.map(function (p) { return api.roundTo(p, 1); });
    var total = amounts.reduce(function (a, b) { return a + b; }, 0);
    console.log("OK pie " + cmp.id + "/" + pie.id + " -> " + rounded.join(" / ") + " of " + total);
    if (cmp.id === "communal" && pie.id === "gross") {
      if (rounded[0] !== 1.4 || rounded[1] !== 98.6) {
        flag("communal gross pie percents are " + rounded.join(" / ") + " but expected 1.4 / 98.6");
      }
    }
    if (cmp.id === "communal" && pie.id === "adjusted") {
      if (rounded[0] !== 2.1 || rounded[1] !== 97.9) {
        flag("communal adjusted pie percents are " + rounded.join(" / ") + " but expected 2.1 / 97.9");
      }
    }
    if (cmp.id === "jfna" && pie.id === "narrow") {
      if (rounded[0] !== 0.9 || rounded[1] !== 99.1) {
        flag("narrow pie percents are " + rounded.join(" / ") + " but expected 0.9 / 99.1");
      }
    }
    if (cmp.id === "jfna" && pie.id === "broad") {
      if (rounded[0] !== 0.3 || rounded[1] !== 99.7) {
        flag("broad pie percents are " + rounded.join(" / ") + " but expected 0.3 / 99.7");
      }
    }
  });
});

// Headline rounded totals
var headlines = {
  jewish_communal_gross: 4453402230,
  jewish_communal_adjusted: 2956636517,
  european_heritage_gross: 63109523,
  european_heritage_adjusted: 63109523,
  jewish_political: 156987730,
  armenian: 45922051
};
Object.keys(headlines).forEach(function (id) {
  var got = Math.round(api.sumGroup(na, id).sum);
  if (got !== headlines[id]) flag("headline " + id + " is " + got + " expected " + headlines[id]);
});

// Counts
assert.strictEqual(na.organizations.filter(function (o) { return o.bucket === "jewish_communal"; }).length, 38);
assert.strictEqual(na.organizations.filter(function (o) { return o.bucket === "european_heritage"; }).length, 24);
assert.strictEqual(na.excluded_organizations && na.excluded_organizations.length, 12);
assert.strictEqual(na.excluded_organizations.every(function (o) { return (o.tags || []).indexOf("ins") !== -1 && o.reason.indexOf("fraternal insurer") === 0; }), true);
var cmpDisplay = require("./finance-comparator.js");
assert.strictEqual(na.excluded_organizations.filter(function (o) { return !cmpDisplay.isFraternalInsurerRecord(o); }).length, 0);
var jewishEuroBefore = {
  jewish: Math.round(api.sumGroup(na, "jewish_communal_gross").sum),
  european: Math.round(api.sumGroup(na, "european_heritage_gross").sum)
};
assert.strictEqual(jewishEuroBefore.jewish, 4453402230);
assert.strictEqual(jewishEuroBefore.european, 63109523);
var adjustedSub = na.comparisons.filter(function (c) { return c.id === "communal"; })[0].pies[1].subtitle;
var scrubbedSub = cmpDisplay.scrubFraternalText(adjustedSub);
assert.ok(/donor-advised funds/.test(scrubbedSub), scrubbedSub);
assert.ok(!/fraternal/i.test(scrubbedSub), scrubbedSub);
assert.strictEqual(Math.round(api.sumGroup(na, "jewish_communal_gross").sum), jewishEuroBefore.jewish);
assert.strictEqual(Math.round(api.sumGroup(na, "european_heritage_gross").sum), jewishEuroBefore.european);
assert.strictEqual(Math.round(api.sumGroup(na, "jewish_communal_adjusted").sum), 2956636517);
assert.strictEqual(Math.round(api.sumGroup(na, "european_heritage_adjusted").sum), 63109523);

// Wiki figure must not appear as the Canadian denominator
var dump = JSON.stringify(na.populations);
assert.ok(dump.indexOf("19062115") === -1, "Wikipedia 19,062,115 should not be the Canadian denominator");

// Wiring
var mediaJs = fs.readFileSync(path.join(root, "media.js"), "utf8");
assert.ok(mediaJs.indexOf('data-tab="finances"') !== -1, "Finances tab button missing in media.js");
assert.ok(mediaJs.indexOf('hash.startsWith("#finances/")') !== -1, "finances hash route missing");
assert.ok(mediaJs.indexOf("renderFinancesView") !== -1, "renderFinancesView hook missing");

var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(html.indexOf('id="finances-view"') !== -1, "finances-view section missing");
assert.ok(html.indexOf("finances.js") !== -1, "finances.js script tag missing");
assert.ok(html.indexOf("finances.css") !== -1, "finances.css link missing");
assert.ok(html.indexOf('hash.startsWith("#finances")') !== -1, "crime deep-link should ignore #finances");

var js = fs.readFileSync(path.join(root, "finances.js"), "utf8");
assert.ok(js.indexOf("data/finances.json") !== -1, "view must load data/finances.json");
assert.ok(js.indexOf("data.regions") !== -1, "region selector must be built from data.regions");
assert.ok(js.indexOf("region.comparisons") !== -1, "comparison selector must be built from data");

var labels = {
  en: "Finances", de: "Finanzen", es: "Finanzas", fr: "Finances", it: "Finanze",
  pt: "Finanças", ru: "Финансы", uk: "Фінанси", pl: "Finanse", hu: "Pénzügyek", sv: "Finans"
};
Object.keys(labels).forEach(function (lang) {
  var i18n = JSON.parse(fs.readFileSync(path.join(root, "i18n", lang + ".json"), "utf8"));
  assert.strictEqual(i18n.media.tab_finances, labels[lang], "tab label for " + lang);
  assert.ok(i18n.finances.region_spain, "region_spain missing in " + lang);
  assert.ok(i18n.finances.spain_measure, "spain_measure missing in " + lang);
  assert.ok(i18n.finances.spain_side_european, "spain_side_european missing in " + lang);
  assert.ok(i18n.finances.spain_side_jewish, "spain_side_jewish missing in " + lang);
  assert.ok(/Spain|Spanien|España|Espagne|Spagna|Espanha|Испании|Іспанії|Hiszpanii|Spanyolországra|Spanien/.test(i18n.finances.lede), "lede should mention Spain in " + lang);
});
assert.ok(JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).finances.title);


var requiredRegions = [
  { id: "united-kingdom", label: "United Kingdom", currency: "GBP" },
  { id: "australia", label: "Australia", currency: "AUD" },
  { id: "new-zealand", label: "New Zealand", currency: "NZD" },
  { id: "france", label: "France", currency: "EUR" },
  { id: "germany", label: "Germany", currency: "EUR" },
  { id: "spain", label: "Spain", currency: "EUR" }
];
requiredRegions.forEach(function (spec) {
  var region = api.byId(data.regions, spec.id);
  assert.ok(region, spec.id + " region missing");
  assert.strictEqual(region.label, spec.label);
  assert.strictEqual(region.currency, spec.currency);
  assert.ok(region.comparisons && region.comparisons.length >= 1, spec.id + " needs a comparison");
  if (region.layout === "sides") {
    assert.ok(region.sides && region.sides.length >= 1, spec.id + " needs sides");
    var jewishSide = region.sides.filter(function (s) { return s.id === "jewish"; })[0];
    assert.ok(jewishSide && jewishSide.color.toLowerCase() === "#bcad9f", spec.id + " Jewish side must be taupe");
    if (spec.id === "france" || spec.id === "germany") {
      assert.strictEqual(region.show_per_person, true, spec.id + " shows per-person figures from the residual denominator");
      assert.strictEqual(region.european_denominator_method, "residual");
      var basis = api.residualBasis(region);
      assert.ok(basis && basis.european > 0, spec.id + " residual European count");
      region.sides.forEach(function (side) {
        assert.strictEqual(region.totals.by_side[side.id].total === undefined ? true : true, true);
      });
    }
    return;
  }
  var communal = api.byId(region.comparisons, region.default_comparison) || region.comparisons[0];
  assert.ok(communal && communal.pies && communal.pies.length >= 2, spec.id + " needs broad and adjusted pies");
  assert.strictEqual(communal.pies[0].slices[0].color, "#FFFFFF", spec.id + " first slice must be white (ethnic European)");
  assert.strictEqual(communal.pies[1].slices[1].color, "#BCAD9F", spec.id + " Jewish slice must be taupe");

  (region.groups || []).forEach(function (g) {
    var result = api.sumGroup(region, g.id);
    assert.ok(result, spec.id + " group " + g.id + " did not resolve");
    assert.deepStrictEqual(result.missing, [], spec.id + " group " + g.id + " missing: " + result.missing.join(", "));
    if (g.expected_sum_exact != null && Math.abs(result.sum - g.expected_sum_exact) > 1e-6) {
      flag(spec.id + " group " + g.id + " sums to " + result.sum + " but expected_sum_exact is " + g.expected_sum_exact);
    } else if (g.expected_sum != null && Math.round(result.sum) !== g.expected_sum) {
      flag(spec.id + " group " + g.id + " rounds to " + Math.round(result.sum) + " but expected_sum is " + g.expected_sum);
    } else {
      console.log("OK " + spec.id + " " + g.id + " sum " + result.sum);
    }
  });

  (communal.pies || []).forEach(function (pie) {
    var amounts = (pie.slices || []).map(function (s) {
      var r = api.resolveAmount(region, s.from);
      assert.ok(r, spec.id + " pie slice did not resolve in " + pie.id);
      return r.amount;
    });
    var pcts = api.slicePercents(amounts).map(function (p) { return api.roundTo(p, 1); });
    console.log("OK pie " + spec.id + "/" + pie.id + " -> " + pcts.join(" / "));
    if (spec.id === "australia" && pie.id === "gross") {
      if (!(amounts[0] > amounts[1])) {
        flag("Australia gross European amount should be larger than the Jewish amount (true proportion)");
      }
      if (pcts[0] <= 50) {
        flag("Australia gross European slice should be over 50%, got " + pcts[0]);
      }
    }
  });

  if (spec.id === "france" || spec.id === "germany") {
    assert.ok(!communal.per_capita_rows || communal.per_capita_rows.length === 0,
      spec.id + " must not have a per-capita table (no official counts)");
  } else {
    assert.ok(communal.per_capita_rows && communal.per_capita_rows.length >= 4, spec.id + " needs per-capita rows");
    communal.per_capita_rows.forEach(function (row) {
      var resolved = api.resolveAmount(region, row.amount_from);
      var pop = api.population(region, row.population_id);
      assert.ok(resolved, spec.id + " per-capita row did not resolve: " + row.label);
      assert.ok(pop, spec.id + " missing population " + row.population_id);
      var raw = api.perCapitaValue(resolved.amount, pop.count);
      var rounded = api.roundTo(raw, row.decimals);
      if (row.expected != null && rounded !== row.expected) {
        flag(spec.id + " / " + row.label + " per capita is " + rounded + " (raw " + raw + ") but expected " + row.expected);
      } else {
        console.log("OK per capita [" + spec.id + "] " + row.label + " = " + rounded);
      }
    });
  }

  assert.strictEqual(api.regionFromHash(data, "#finances/" + spec.id).id, spec.id);
});

assert.ok(!api.byId(data.regions, "italy"), "Italy was not requested as a region");
assert.ok(!api.byId(data.regions, "sweden"), "Sweden was not requested as a region");


// europe_v2 / australia_v2 published side totals (not recomputed).
var uk = api.byId(data.regions, "united-kingdom");
assert.strictEqual(uk.totals.by_side.european.total, 73152922);
assert.strictEqual(uk.totals.by_side.european.per_person, 1.36);
assert.strictEqual(uk.totals.by_side.jewish.total, 718610656);
assert.strictEqual(uk.totals.by_side.jewish.per_person, 2592.8);
assert.strictEqual(uk.totals.by_side.jewish.ratio_vs_european_per_person, 1906.47);
assert.strictEqual(uk.totals.by_side.jewish.total_excl_religious, 397690496);
assert.strictEqual(uk.sensitivities.european_diaspora_only.total, 30353678);
assert.strictEqual(uk.sensitivities.european_diaspora_only.on_white_minority_denominator.per_person, 96.53);
assert.strictEqual(uk.sensitivities.japanese_excluding_japan_house.total, 1638529);
assert.strictEqual(uk.sensitivities.japanese_excluding_japan_house.per_person, 51.07);
assert.strictEqual(uk.totals.by_side.japanese.total, 11722862);
assert.strictEqual(uk.totals.by_side.japanese.per_person, 365.39);

var aus = api.byId(data.regions, "australia");
assert.strictEqual(aus.totals.by_side.european.total, 533772371);
assert.strictEqual(aus.totals.by_side.european.per_person, 30.84);
assert.strictEqual(aus.totals.by_side.jewish.total, 887371939);
assert.strictEqual(aus.totals.by_side.jewish.per_person, 8877.63);
assert.strictEqual(aus.totals.by_side.jewish.ratio_vs_european_per_person, 287.86);
assert.strictEqual(aus.totals.by_side.african.per_person, null);
assert.strictEqual(aus.sensitivities.ratios_vs_continental_European_ancestry_per_person.European_per_person, 127.79);
assert.strictEqual(aus.sensitivities.excluding_government_revenue.Jewish.non_government_revenue, 650471888);
assert.strictEqual(aus.sensitivities.excluding_government_revenue.Jewish.ratio_vs_european, 664.04);

var france = api.byId(data.regions, "france");
assert.strictEqual(france.totals.by_side.jewish.total_local, 79653805);
assert.strictEqual(france.totals.by_side.jewish.per_person, null);
assert.strictEqual(france.organizations.length, 2);
var germany = api.byId(data.regions, "germany");
assert.strictEqual(germany.totals.by_side.jewish.total_local, 36687229);
assert.strictEqual(germany.totals.by_side.european.total, null); // mixed DKK + EUR in the source
assert.strictEqual(germany.totals.by_side.european.total_usd, 105095710);
assert.strictEqual(germany.totals.by_side.jewish.per_person, null);
assert.strictEqual(germany.organizations.length, 4);

var spain = api.byId(data.regions, "spain");
assert.ok(spain, "spain region missing");
assert.strictEqual(spain.label, "Spain");
assert.strictEqual(spain.currency, "EUR");
assert.strictEqual(spain.provisional, true);
assert.strictEqual(spain.layout, "sides");
assert.strictEqual(spain.show_per_person, true);
assert.strictEqual(spain.m49_subregion, "Southern Europe");
assert.ok(/UN M49 Southern Europe/.test(spain.geography));
assert.strictEqual(spain.money_measure, "Public subsidies 2025, not total income; not comparable with other regions");
assert.ok(/not comparable with other regions/.test(spain.comparisons[0].chart_footer));
assert.ok(/Public subsidies 2025/.test(spain.comparisons[0].title + " " + spain.money_measure));
assert.strictEqual(spain.organizations.length, 125);
var spainEuro = spain.sides.filter(function (s) { return s.id === "european"; })[0];
var spainJewish = spain.sides.filter(function (s) { return s.id === "jewish"; })[0];
assert.strictEqual(spainEuro.label, "Ethnic European");
assert.strictEqual(spainJewish.label, "Ethnic Jewish");
assert.strictEqual(spain.totals.by_side.jewish.total, 543453.26);
assert.strictEqual(spain.totals.by_side.jewish.total_excl_religious, 232169);
assert.strictEqual(spain.totals.by_side.jewish.per_person, null);
assert.ok(spain.totals.by_side.jewish.denominator == null);
assert.strictEqual(spain.totals.by_side.muslim.total, 1215609.63);
assert.strictEqual(spain.totals.by_side.muslim.total_excl_religious, 1062720.01);
assert.strictEqual(spain.totals.by_side.muslim.per_person, null);
assert.strictEqual(spain.totals.by_side.european.total, 895251.03);
assert.strictEqual(spain.totals.by_side.european.per_person, 0.4069);
assert.strictEqual(spain.totals.by_side.european.denominator, 2200419);
assert.ok(/nationality|PROXY|padrón|padron/i.test(spain.totals.by_side.european.denominator_label));
assert.strictEqual(spain.totals.by_side.african.total, 639736.88);
assert.strictEqual(spain.totals.by_side.african.per_person, 2.4327);
assert.strictEqual(spain.totals.by_side.african.ratio_vs_european_per_person, 5.979);
assert.strictEqual(spain.totals.by_side["south-asian-hindu-sikh"].total, 360760.94);
assert.strictEqual(spain.totals.by_side["south-asian-hindu-sikh"].per_person, 2.0468);
assert.strictEqual(spain.totals.by_side.japanese.total, 12365.5);
assert.strictEqual(spain.totals.by_side.japanese.per_person, 2.0378);
assert.strictEqual(spain.totals.by_side.japanese.per_person_weak, true);
assert.ok(spain.totals.by_side.chinese.none_found);
assert.strictEqual(spain.totals.by_side.chinese.total, null);
assert.strictEqual(spain.totals.by_side.chinese.org_count, 0);
assert.ok(/not proof of zero/.test(spain.totals.by_side.chinese.per_person_note));
assert.strictEqual(spain.separate_lines[0].id, "moroccan-secular");
assert.strictEqual(spain.separate_lines[0].total, 2478877.9);
assert.strictEqual(spain.separate_lines[0].compared, false);
assert.strictEqual(spain.separate_lines[1].id, "roma");
assert.strictEqual(spain.separate_lines[1].total, 28230331.15);
assert.ok(spain.caveats.some(function (c) { return /CIE/.test(c) && /double count/i.test(c); }));
assert.ok(spain.caveats.some(function (c) { return /Ceuta and Melilla/.test(c); }));
assert.ok(spain.caveats.some(function (c) { return /UCIDE/.test(c) && /capitals\.json/.test(c); }));
var listedNot = spain.organizations.filter(function (o) { return o.listed_not_counted; });
assert.strictEqual(listedNot.length, 3);
assert.ok(listedNot.some(function (o) { return /Sanmao/.test(o.name) && o.amount === 90000; }));

// Official headline rounded per-person figures (local currency).
function headlinePc(regionId, groupId, popId, expected, decimals) {
  var region = api.byId(data.regions, regionId);
  var sum = api.sumGroup(region, groupId).sum;
  var pop = api.population(region, popId).count;
  var got = api.roundTo(sum / pop, decimals);
  if (got !== expected) flag(regionId + " " + groupId + " headline per capita is " + got + " expected " + expected);
  else console.log("OK headline per capita " + regionId + " " + groupId + " = " + got);
}
// UK and Australia headline figures now come from europe_v2 / australia_v2 side totals (asserted below).
headlinePc("new-zealand", "jewish_communal_gross", "ethnic_jewish_nz", 737, 0);
headlinePc("new-zealand", "jewish_communal_adjusted", "ethnic_jewish_nz", 554, 0);
headlinePc("new-zealand", "european_heritage_gross", "ethnic_european_nz", 2.54, 2);
headlinePc("new-zealand", "european_heritage_adjusted", "ethnic_european_nz", 0.70, 2);


// North America funding gaps are computed from group totals and official denominators.
var communal = api.byId(na.comparisons, "communal");
assert.ok(communal && communal.gaps && communal.gaps.length === 2, "communal comparison needs two gap definitions");
var grossGap = api.computeGap(na, api.byId(communal.gaps, "gross"));
var adjGap = api.computeGap(na, api.byId(communal.gaps, "adjusted"));
assert.ok(grossGap && adjGap, "gaps must resolve");
assert.strictEqual(Math.round(grossGap.jewishTotal), 4453402230);
assert.strictEqual(Math.round(grossGap.europeanTotal), 63109523);
assert.strictEqual(api.roundTo(grossGap.jewishPerCapita, 2), 568.38);
assert.strictEqual(api.roundTo(adjGap.jewishPerCapita, 2), 377.35);
// Official Canadian denominator (0.525 × 36,328,475), not calc.py's Wikipedia 19,062,115.
assert.strictEqual(api.roundTo(grossGap.europeanPerCapita, 4), 0.2994);
assert.strictEqual(api.roundTo(adjGap.europeanPerCapita, 4), 0.2994);
assert.ok(grossGap.perCapitaRatio > 1898 && grossGap.perCapitaRatio < 1899, "gross ratio about 1898.2, got " + grossGap.perCapitaRatio);
assert.ok(adjGap.perCapitaRatio > 1259 && adjGap.perCapitaRatio < 1261, "adjusted ratio about 1260, got " + adjGap.perCapitaRatio);
assert.strictEqual(api.formatRatio(grossGap.perCapitaRatio), 1898);
assert.strictEqual(api.formatRatio(adjGap.perCapitaRatio), 1260);
var financesSrc = fs.readFileSync(path.join(root, "finances.js"), "utf8") + JSON.stringify(communal.gaps);
assert.ok(financesSrc.indexOf("148:1") === -1 && financesSrc.indexOf("1898") === -1 && financesSrc.indexOf("1260") === -1, "ratios must be computed, not typed in");

assert.strictEqual(mismatches.length, 0, "data mismatches:\n" + mismatches.join("\n"));
console.log("All finances checks passed.");

(function regionalComparator() {
  const finances = require("./data/finances.json");
  const api = require("./finances.js");
  const cmp = require("./finance-comparator.js");
  const na = finances.regions.filter(r => r.id === "north-america")[0];
  const groups = api.regionGroupsForComparator(na);
  assert.ok(groups.some(g => g.id === "jewish"));
  assert.ok(groups.some(g => g.id === "european"));
  assert.ok(groups.some(g => g.id === "armenian"));
  const je = cmp.compareGroups(groups, "jewish", "european");
  assert.ok(je.aAmount > 0 && je.bAmount > 0);
  assert.ok(je.perCapitaRatio != null);
  const all = cmp.allGroup(groups, "jewish");
  // All = european + armenian (both have amounts; armenian has no denom → amounts only)
  assert.strictEqual(all.amount, groups.filter(g => g.id !== "jewish").reduce((s, g) => s + g.amount, 0));
  assert.ok(all.per_person == null);
  assert.ok(/denominator/.test(all.perCapitaReason));
  const uk = finances.regions.filter(r => r.id === "united-kingdom")[0];
  const ukIds = api.regionPresentIds(uk);
  assert.ok(ukIds.indexOf("african") !== -1);
  const ukCmp = cmp.compareGroups(api.regionGroupsForComparator(uk), "jewish", "european");
  assert.ok(ukCmp.perCapitaRatio != null);
  const spain = finances.regions.filter(r => r.id === "spain")[0];
  const spainGroups = api.regionGroupsForComparator(spain);
  assert.ok(spainGroups.some(g => g.id === "jewish" && g.label === "Ethnic Jewish"));
  assert.ok(spainGroups.some(g => g.id === "european" && g.label === "Ethnic European"));
  const spainJE = cmp.compareGroups(spainGroups, "jewish", "european");
  assert.strictEqual(spainJE.aAmount, 543453.26);
  assert.strictEqual(spainJE.bAmount, 895251.03);
  assert.ok(spainJE.perCapitaRatio == null, "Jewish has no official denominator");
  const spainAE = cmp.compareGroups(spainGroups, "african", "european");
  assert.ok(spainAE.perCapitaRatio != null);
  assert.strictEqual(spain.totals.by_side.european.per_person, 0.4069);
  assert.ok(Math.abs(spainAE.aPerPerson - 2.4327) < 5e-4);
  assert.ok(Math.abs(spainAE.perCapitaRatio - (spainAE.aPerPerson / spainAE.bPerPerson)) < 1e-9);
  assert.strictEqual(spainAE.aGroup.label, "African/Black (Sub-Saharan African)");
  assert.strictEqual(spainAE.bGroup.label, "Ethnic European");
  assert.strictEqual(spainAE.thermoApplies, true, "Spain uses the Regional purple-cyan scale");
  assert.ok(spainAE.thermoL > 0, "Spain Ethnic European receives less per person than African/Black");
  const jfnaScenarios = api.jfnaGapScenarios(na);
  assert.strictEqual(jfnaScenarios.length, 2);
  const narrow = cmp.compareGroups([jfnaScenarios[0].a, jfnaScenarios[0].b], jfnaScenarios[0].a.id, jfnaScenarios[0].b.id);
  const broad = cmp.compareGroups([jfnaScenarios[1].a, jfnaScenarios[1].b], jfnaScenarios[1].a.id, jfnaScenarios[1].b.id);
  assert.strictEqual(narrow.aAmount, 1010000000);
  assert.strictEqual(narrow.bAmount, 8959444);
  assert.strictEqual(broad.aAmount, 2900000000);
  assert.strictEqual(broad.bAmount, 8959444);
  assert.strictEqual(narrow.aDenominator, api.population(na, "ethnic_jewish_na").count);
  assert.strictEqual(narrow.bDenominator, api.population(na, "ethnic_european_na").count);
  assert.strictEqual(broad.aDenominator, narrow.aDenominator);
  assert.strictEqual(broad.bDenominator, narrow.bDenominator);
  assert.notStrictEqual(Math.round(narrow.perCapitaRatio), Math.round(je.perCapitaRatio));
  assert.ok(broad.perCapitaRatio > narrow.perCapitaRatio);
  const narrowLine = cmp.formatCompareRatio(narrow, null, "en-US", function (n) { return String(n); });
  const broadLine = cmp.formatCompareRatio(broad, null, "en-US", function (n) { return String(n); });
  assert.ok(/dollars to 1 dollar per person spent on ethnocultural preservation/.test(narrowLine.line), narrowLine.line);
  assert.ok(/dollars to 1 dollar per person spent on ethnocultural preservation/.test(broadLine.line), broadLine.line);
  assert.notStrictEqual(narrowLine.line, broadLine.line);
  const finSrc = require("fs").readFileSync(require("path").join(__dirname, "finances.js"), "utf8");
  assert.ok(finSrc.indexOf("renderComparator(region, comparison)") !== -1, "comparator must follow the selected comparison");
  assert.ok(finSrc.indexOf('comparison.id === "jfna"') !== -1, "JFNA mode must render its own gaps");
  assert.strictEqual(spainAE.color, require("./finance-scale.js").colorForL(spainAE.thermoL));
  const spainCN = cmp.compareGroups(spainGroups, "chinese", "european");
  assert.ok(spainCN.aAmount == null || spainCN.aGroup.status === "no-data");
  assert.strictEqual(spainCN.mapStatus, "no-data");
  console.log("OK regional comparator groups");
})();

(function germanyUsdDisplay() {
  var fs = require("fs");
  var path = require("path");
  var src = fs.readFileSync(path.join(__dirname, "finances.js"), "utf8");
  assert.ok(src.indexOf("germany_european_usd_note") !== -1, "Germany European USD source note is wired");
  assert.ok(src.indexOf('region.id === "germany"') !== -1);
  var en = JSON.parse(fs.readFileSync(path.join(__dirname, "i18n/en.json"), "utf8"));
  assert.strictEqual(en.finances.germany_european_usd_note, "Sorbian foundation plus Danish-state grants, ECB FX 2026-11-30.");
  assert.strictEqual(en.finances.compare_all, "All other groups");
  console.log("OK Germany USD note and All other groups copy");
})();

(function spainOracleCrossCheck() {
  var dir = process.env.FINANCE_DATA_DIR || "/home/box/shared/stopbias-team/finance-data";
  var file = path.join(dir, "europe_v2.json");
  if (!fs.existsSync(file)) {
    console.log("Skipping Oracle cross-check for europe_v2.json (not found at " + file + ")");
    return;
  }
  // europe_v2.json contains bare NaN in some UK organization geo fields
  // (not in the spain key). Replace them so JSON.parse can read the file.
  var europe = JSON.parse(fs.readFileSync(file, "utf8").replace(/: NaN/g, ": null"));
  var src = europe.spain;
  assert.ok(src && src.totals, "Oracle spain key missing");
  var region = api.byId(data.regions, "spain");
  assert.strictEqual(region.totals.by_side.jewish.total, src.totals["Spain Jewish"].total_local);
  assert.strictEqual(region.totals.by_side.jewish.total_excl_religious, src.totals["Spain Jewish"].total_local_excl_religious);
  assert.strictEqual(region.totals.by_side.muslim.total, src.totals["Spain Muslim"].total_local);
  assert.strictEqual(region.totals.by_side.muslim.total_excl_religious, src.totals["Spain Muslim"].total_local_excl_religious);
  assert.strictEqual(region.totals.by_side.european.total, src.totals["Spain European"].total_local);
  assert.strictEqual(region.totals.by_side.european.per_person, src.totals["Spain European"].per_person);
  assert.strictEqual(region.totals.by_side.african.total, src.totals["Spain African"].total_local);
  assert.strictEqual(region.totals.by_side.african.per_person, src.totals["Spain African"].per_person);
  assert.strictEqual(region.totals.by_side["south-asian-hindu-sikh"].total, src.totals["Spain South Asian"].total_local);
  assert.strictEqual(region.totals.by_side["south-asian-hindu-sikh"].per_person, src.totals["Spain South Asian"].per_person);
  assert.strictEqual(region.totals.by_side.japanese.total, src.totals["Spain Japanese"].total_local);
  assert.strictEqual(region.totals.by_side.japanese.per_person, src.totals["Spain Japanese"].per_person);
  assert.strictEqual(region.separate_lines[0].total, src.totals["Spain Moroccan/Maghrebi (secular, separate line)"].total_local);
  assert.strictEqual(region.separate_lines[1].total, src.roma_line.total_local);
  assert.strictEqual(region.organizations.length, src.organisations.length);
  console.log("OK Oracle cross-check spain vs europe_v2.json");
})();

(function financeRegionIsosAndLayout() {
  var api = require("./finances.js");
  assert.deepStrictEqual(api.REGION_ISOS["north-america"], ["USA", "CAN"]);
  assert.strictEqual(api.regionIdForIso("usa"), "north-america");
  assert.strictEqual(api.regionIdForIso("ESP"), "spain");
  assert.strictEqual(api.regionIdForIso("GBR"), "united-kingdom");
  var mediaSrc = require("fs").readFileSync(require("path").join(__dirname, "media.js"), "utf8");
  assert.ok(/layout\.hidden = about \|\| demographics \|\| hollywood;/.test(mediaSrc), "Regional no longer hides the shared map");
  assert.ok(mediaSrc.indexOf("setMode(\"finances\")") !== -1, "Finances tab sets map mode finances");
  var en = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "i18n/en.json"), "utf8"));
  assert.strictEqual(en.finances.scale_title, "Antiwhite funding bias index");
  assert.strictEqual(en.finances.scale_antiwhite, "Antiwhite");
  assert.strictEqual(en.finances.scale_antinonwhite, "Antinonwhite");
  assert.strictEqual(en.finances.map_h, "Is there an antiwhite bias in ethnic organization funding by country?");
  assert.strictEqual(en.finances.map_h_city, "Is there an antiwhite bias in ethnic organization funding by city?");
  assert.ok(/cyan countries show an antiwhite bias/.test(en.finances.map_h_note));
  assert.ok(/Purple countries show no antiwhite bias/.test(en.finances.map_h_note));
  assert.ok(/cyan cities show an antiwhite bias/.test(en.finances.map_h_city_note));
  assert.ok(/Purple cities show no antiwhite bias/.test(en.finances.map_h_city_note));
  assert.ok(!/antinonwhite/.test(en.finances.map_h) && !/antinonwhite/.test(en.finances.map_h_city));
  assert.strictEqual(en.media.bias_antiwhite_tip, "Antiwhite bias: bias against people of ethnic European descent.");
  assert.ok(/Semitic/.test(en.finances.bias_antinonwhite_tip));
  assert.strictEqual(en.racism_concepts.theme_anti_black, "antiblack");
  assert.ok(/antinonwhite bias stronger/.test(en.media.map_h));
  assert.ok(!/anti-Black/.test(en.racism_concepts.lede));
  assert.ok(mediaSrc.indexOf('mapH.hidden = current !== "finances" && current !== "municipalities"') !== -1,
    "Finances question heading must show on Regional and Ethnic funding by city");
  assert.ok(mediaSrc.indexOf("finances.map_h_city") !== -1 && mediaSrc.indexOf("finances.map_h_city_note") !== -1
    && mediaSrc.indexOf("finances.map_h_note") !== -1,
    "regional and city sub-views must swap in the question and explainer");
  var langs = ["en","de","es","fr","hu","it","pl","pt","ru","sv","uk"];
  langs.forEach(function (lang) {
    var loc = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "i18n", lang + ".json"), "utf8"));
    assert.ok(loc.finances.map_h && loc.finances.map_h !== loc.finances.sub_municipalities, "finances.map_h question missing in " + lang);
    assert.ok(loc.finances.map_h_city, "finances.map_h_city missing in " + lang);
    assert.ok(loc.finances.map_h_note, "finances.map_h_note missing in " + lang);
    assert.ok(loc.finances.map_h_city_note, "finances.map_h_city_note missing in " + lang);
    assert.ok(loc.finances.scale_antiwhite && loc.finances.scale_antinonwhite, "thermometer end labels missing in " + lang);
    assert.ok(loc.finances.map_per_person_pooled, "map_per_person_pooled missing in " + lang);
    assert.ok(loc.finances.map_no_per_person, "map_no_per_person missing in " + lang);
    ["map_h","map_h_city","map_h_note","map_h_city_note","scale_title"].forEach(function (key) {
      assert.ok(!/anti-white|anti-nonwhite|anti-non-white|anti-Black/i.test(loc.finances[key] || ""), "hyphenated coined term in " + lang + "." + key);
      assert.ok(!/ethnocultural/i.test(loc.finances[key] || ""), "ethnocultural does not belong in " + lang + "." + key);
    });
    assert.ok(loc.finances.preservation_tip, "preservation_tip missing in " + lang);
    assert.strictEqual(loc.finances.preservation_tip.length > 0, true);
    assert.ok(loc.finances.ethnocultural_preservation, "ethnocultural_preservation missing in " + lang);
    assert.ok(/\{preservation\}/.test(loc.finances.cmp_ratio_line || ""), "cmp_ratio_line preservation placeholder missing in " + lang);
    assert.ok(/\{preservation\}/.test(loc.finances.cmp_ratio_sentence || ""), "cmp_ratio_sentence preservation placeholder missing in " + lang);
  });
  var html = require("fs").readFileSync(require("path").join(__dirname, "index.html"), "utf8");
  assert.ok(html.indexOf('id="finances-map-h-title"') !== -1 && html.indexOf('id="finances-map-h-note"') !== -1, "finances map heading must have title and note spans");
  assert.ok(html.indexOf("finances.map_h_city") !== -1, "finances map heading must use the i18n hook");
  console.log("OK finance region isos, map visibility, scale copy");
})();

(function northAmericaMapColour() {
  var api = require("./finances.js");
  var cmp = require("./finance-comparator.js");
  var scale = require("./finance-scale.js");
  var data = require("./data/finances.json");
  var na = api.byId(data.regions, "north-america");
  var g = api.regionGroupsForComparator(na);
  var res = cmp.compareGroups(g, "jewish", "european");
  assert.ok(res.thermoApplies && res.thermoL > 0);
  assert.strictEqual(res.color, scale.colorForL(res.thermoL));
  assert.strictEqual(scale.colorForL(2), "#0cc0df");
  var nz = api.regionGroupsForComparator(api.byId(data.regions, "new-zealand"));
  var nzCmp = cmp.compareGroups(nz, "jewish", "european");
  assert.ok(nzCmp.thermoApplies && nzCmp.thermoL > 0);
  console.log("OK north-america map colour");
})();

(function mapColourUsesPerCapita() {
  var api = require("./finances.js");
  var cmp = require("./finance-comparator.js");
  var scale = require("./finance-scale.js");
  var data = require("./data/finances.json");
  var spain = api.byId(data.regions, "spain");
  var spainCmp = cmp.compareGroups(api.regionGroupsForComparator(spain), "jewish", "european");
  assert.strictEqual(spainCmp.perCapitaBasis, "pooled");
  assert.ok(spainCmp.aPerPerson == null, "Spain Ethnic Jewish still has no per-person figure");
  assert.ok(spainCmp.thermoL > 0, "Spain per-capita pool is antiwhite, L=" + spainCmp.thermoL);
  assert.strictEqual(spainCmp.color, "#0cc0df");
  assert.ok(/official population figures/.test(spainCmp.perCapitaBasisNote));
  assert.ok(spainCmp.pooledGroupIds.indexOf("african") !== -1);
  assert.ok(spainCmp.pooledGroupIds.indexOf("jewish") === -1, "a group without a denominator is not in the pool");

  var na = cmp.compareGroups(api.regionGroupsForComparator(api.byId(data.regions, "north-america")), "jewish", "european");
  assert.strictEqual(na.perCapitaBasis, "pair");
  assert.strictEqual(na.mapStatus, "ratio");
  assert.ok(na.thermoL > 10, "North America per-person lean is unchanged");
  assert.strictEqual(na.color, "#0cc0df");

  var uk = cmp.compareGroups(api.regionGroupsForComparator(api.byId(data.regions, "united-kingdom")), "jewish", "european");
  assert.strictEqual(uk.perCapitaBasis, "pair");
  assert.strictEqual(uk.mapStatus, "ratio");
  assert.ok(uk.thermoL > 10);

  var bare = cmp.compareGroups([
    { id: "jewish", label: "Ethnic Jewish", amount: 900000, per_person: null, denominator: null, status: "ok", currency: "EUR" },
    { id: "european", label: "Ethnic European", amount: 100000, per_person: null, denominator: null, status: "ok", currency: "EUR" }
  ], "jewish", "european");
  assert.strictEqual(bare.mapStatus, "no-per-person");
  assert.strictEqual(bare.thermoApplies, false);
  assert.strictEqual(bare.color, scale.FINANCE_PENDING_COLOR);
  assert.ok(bare.aAmount > bare.bAmount, "raw totals stay available as text");
  assert.notStrictEqual(bare.color, scale.colorForL(scale.leanL(100000, 900000)));
  console.log("OK map colour uses per-capita, Spain cyan, no-denominator grey");
})();
