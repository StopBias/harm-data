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
assert.strictEqual(api.hashForRegion(extra, { id: "europe", default_comparison: "main", comparisons: [{ id: "main" }] }), "#finances/europe");
assert.strictEqual(api.regionFromHash(extra, "#finances").id, "north-america");
assert.strictEqual(api.hashForRegion(extra, na), "#finances");
assert.strictEqual(api.regionFromHash(extra, "#finances/unknown").id, "north-america");
assert.strictEqual(api.routeFromHash(data, "#finances/north-america/jfna").comparison.id, "jfna");
assert.strictEqual(api.hashForRoute(data, na, api.byId(na.comparisons, "jfna")), "#finances/north-america/jfna");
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
      if (rounded[0] !== 15.3 || rounded[1] !== 84.7) {
        flag("communal gross pie percents are " + rounded.join(" / ") + " but expected 15.3 / 84.7");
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
      if (rounded[0] !== 1.2 || rounded[1] !== 98.8) {
        flag("broad pie percents are " + rounded.join(" / ") + " but expected 1.2 / 98.8");
      }
    }
  });
});

// Headline rounded totals
var headlines = {
  jewish_communal_gross: 4453402230,
  jewish_communal_adjusted: 2956636517,
  european_heritage_gross: 806661632,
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
assert.strictEqual(na.organizations.filter(function (o) { return o.bucket === "european_heritage"; }).length, 36);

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
});
assert.ok(JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).finances.title);


var requiredRegions = [
  { id: "united-kingdom", label: "United Kingdom", currency: "GBP" },
  { id: "australia", label: "Australia", currency: "AUD" },
  { id: "new-zealand", label: "New Zealand", currency: "NZD" },
  { id: "france", label: "France", currency: "EUR" },
  { id: "germany", label: "Germany", currency: "EUR" }
];
requiredRegions.forEach(function (spec) {
  var region = api.byId(data.regions, spec.id);
  assert.ok(region, spec.id + " region missing");
  assert.strictEqual(region.label, spec.label);
  assert.strictEqual(region.currency, spec.currency);
  assert.ok(region.comparisons && region.comparisons.length >= 1, spec.id + " needs a comparison");
  var communal = api.byId(region.comparisons, region.default_comparison) || region.comparisons[0];
  assert.ok(communal && communal.pies && communal.pies.length >= 2, spec.id + " needs broad and adjusted pies");
  assert.strictEqual(communal.pies[0].slices[0].color, "#ffffff", spec.id + " first slice must be white (ethnic European)");
  assert.strictEqual(communal.pies[1].slices[1].color, "#e01010", spec.id + " Jewish slice must be red");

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

// Official headline rounded per-person figures (local currency).
function headlinePc(regionId, groupId, popId, expected, decimals) {
  var region = api.byId(data.regions, regionId);
  var sum = api.sumGroup(region, groupId).sum;
  var pop = api.population(region, popId).count;
  var got = api.roundTo(sum / pop, decimals);
  if (got !== expected) flag(regionId + " " + groupId + " headline per capita is " + got + " expected " + expected);
  else console.log("OK headline per capita " + regionId + " " + groupId + " = " + got);
}
headlinePc("united-kingdom", "jewish_communal_gross", "ethnic_jewish_uk", 937, 0);
headlinePc("united-kingdom", "jewish_communal_adjusted", "ethnic_jewish_uk", 767, 0);
headlinePc("united-kingdom", "european_heritage_gross", "ethnic_european_uk", 0.75, 2);
headlinePc("united-kingdom", "european_heritage_adjusted", "ethnic_european_uk", 0.20, 2);
headlinePc("australia", "jewish_communal_gross", "ethnic_jewish_aus", 4772, 0);
headlinePc("australia", "jewish_communal_adjusted", "ethnic_jewish_aus", 3710, 0);
headlinePc("australia", "european_heritage_gross", "aus_total_persons", 21.51, 2);
headlinePc("australia", "european_heritage_adjusted", "aus_total_persons", 19.66, 2);
headlinePc("new-zealand", "jewish_communal_gross", "ethnic_jewish_nz", 737, 0);
headlinePc("new-zealand", "jewish_communal_adjusted", "ethnic_jewish_nz", 554, 0);
headlinePc("new-zealand", "european_heritage_gross", "ethnic_european_nz", 2.54, 2);
headlinePc("new-zealand", "european_heritage_adjusted", "ethnic_european_nz", 0.70, 2);

assert.strictEqual(mismatches.length, 0, "data mismatches:\n" + mismatches.join("\n"));
console.log("All finances checks passed.");
