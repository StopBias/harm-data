// Municipal finances data, routing, and Finances-tab wiring.
// Run: node municipal-finances.test.js
"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");
var api = require("./municipal-finances.js");

var root = __dirname;
var data = JSON.parse(fs.readFileSync(path.join(root, "data/municipal_finances.json"), "utf8"));

// Oracle's originals live on the box at /home/box/shared/stopbias-team/finance-data/.
// CI does not have that folder. Cross-checks against those files run only when
// the directory is present; override with FINANCE_DATA_DIR to point at another
// path (including a missing one) so the skip can be tested.
var FINANCE_DATA_DIR = process.env.FINANCE_DATA_DIR || "/home/box/shared/stopbias-team/finance-data";

function loadOracleSource(name) {
  var file = path.join(FINANCE_DATA_DIR, name);
  if (!fs.existsSync(file)) {
    console.log("Skipping Oracle cross-check for " + name + " (not found at " + file + ")");
    return null;
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

assert.strictEqual(data.version, "0.1.0-draft");
assert.strictEqual(data.draft, true);
assert.ok(data.source_files && data.source_files.indexOf("canada_cities.json") !== -1);
assert.ok(data.source_files.indexOf("calgary_v2.json") !== -1);
assert.ok(data.source_files.indexOf("calgary_antiracism_census.json") !== -1);
assert.ok(data.source_files.indexOf("us_cities.json") !== -1);
assert.ok(data.source_files.indexOf("europe_v2.json") !== -1);
assert.ok(data.source_files.indexOf("australia_v2.json") !== -1);
assert.ok(data.source_files.indexOf("capitals.json") !== -1);
assert.strictEqual(data.default_city, "calgary");
assert.ok(Array.isArray(data.cities) && data.cities.length === 46, "28 previous cities plus eighteen provisional capitals");

var calgary = api.byId(data.cities, "calgary");
assert.ok(calgary, "calgary city missing");
assert.strictEqual(calgary.status, "provisional");
assert.strictEqual(calgary.currency, "CAD");
assert.strictEqual(calgary.country, "Canada");
assert.strictEqual(calgary.lat, 51.053338);
assert.strictEqual(calgary.lon, -114.06444);
assert.ok(calgary.sides.length === 7, "seven sides");
assert.deepStrictEqual(calgary.sides.map(function (s) { return s.id; }), [
  "european", "jewish", "african", "chinese", "japanese", "south-asian-hindu-sikh", "muslim"
]);
assert.strictEqual(api.byId(calgary.sides, "european").color.toLowerCase(), "#ffffff");
assert.strictEqual(api.byId(calgary.sides, "jewish").color.toLowerCase(), "#bcad9f");
["african", "chinese", "japanese", "south-asian-hindu-sikh", "muslim"].forEach(function (id) {
  var c = api.byId(calgary.sides, id).color.toLowerCase();
  assert.ok(c && c !== "#ffffff" && c !== "#bcad9f" && c !== "#0cc0df" && c !== "#a455fe", id + " needs a distinct taupe shade");
});
assert.ok(calgary.classes.length >= 3);
assert.ok(api.byId(calgary.classes, "heritage-cultural"));
assert.ok(api.byId(calgary.classes, "religious"));
assert.ok(api.byId(calgary.classes, "advocacy"));

// Routing
assert.strictEqual(api.defaultCity(data).id, "calgary");
assert.strictEqual(api.cityFromHash(data, "#finances/municipalities").id, "calgary");
assert.strictEqual(api.cityFromHash(data, "#finances/municipalities/calgary").id, "calgary");
assert.strictEqual(api.cityFromHash(data, "#finances/municipalities/unknown").id, "calgary");
assert.strictEqual(api.hashForCity(data, calgary), "#finances/municipalities");
assert.strictEqual(api.hashForCitySlug("calgary"), "#finances/municipalities/calgary");
assert.strictEqual(api.sectionFromHash("#finances/municipalities/calgary"), "municipalities");
assert.strictEqual(api.sectionFromHash("#finances/regional/north-america"), "regional");

var extra = {
  default_city: "calgary",
  cities: [calgary, { id: "halifax", label: "Halifax", country: "Canada", lat: 44.65, lon: -63.57 }]
};
assert.strictEqual(api.cityFromHash(extra, "#finances/municipalities/halifax").id, "halifax");
assert.strictEqual(api.hashForCity(extra, { id: "halifax" }), "#finances/municipalities/halifax");
assert.strictEqual(api.countriesOf(extra).length, 1);
assert.strictEqual(api.countriesOf(extra)[0].id, "Canada");
assert.strictEqual(api.citiesInCountry(extra, "Canada").length, 2);

var twoCountries = {
  default_city: "calgary",
  cities: extra.cities.concat([{ id: "wellington", label: "Wellington", country: "New Zealand", lat: -41.29, lon: 174.78 }])
};
assert.deepStrictEqual(api.countriesOf(twoCountries).map(function (c) { return c.id; }), ["Canada", "New Zealand"]);
assert.strictEqual(api.citiesInCountry(twoCountries, "New Zealand").length, 1);

// Figures in data/municipal_finances.json are checked for internal consistency
// always. A line-by-line cross-check against Oracle's calgary_v2.json runs
// when that file is available.
assert.strictEqual(calgary.organizations.length, 152);
var calgaryV2 = loadOracleSource("calgary_v2.json");
if (calgaryV2) {
  assert.strictEqual(calgary.organizations.length, calgaryV2.organisations.length);
  var byBn = {};
  calgaryV2.organisations.forEach(function (o) { if (o.bn) byBn[o.bn] = o; });
  calgary.organizations.forEach(function (o) {
    if (!o.bn) return;
    var s = byBn[o.bn];
    assert.ok(s, "missing source org " + o.bn);
    var srcAmt = s.revenue_local === "" ? null : s.revenue_local;
    assert.strictEqual(o.amount, srcAmt, "amount mismatch " + o.bn);
    assert.strictEqual(o.fiscal_year, s.fiscal_year);
    assert.strictEqual(o.source_url, s.source_url);
    assert.strictEqual(o.name, s.name);
  });

  Object.keys(calgaryV2.totals_by_side).forEach(function (sideName) {
    var sid = calgary.sides.filter(function (s) { return s.source_side === sideName; })[0].id;
    var tot = api.sideTotal(calgary, sid);
    var srcTot = calgaryV2.totals_by_side[sideName];
    assert.strictEqual(tot.total, srcTot.total, sideName + " total");
    assert.strictEqual(tot.org_count, srcTot.org_count);
    assert.strictEqual(tot.per_person, srcTot.per_person);
    assert.strictEqual(tot.total_excl_religious, srcTot.total_excl_religious);
    var heritage = api.classCell(calgary, sid, "heritage-cultural");
    var religious = api.classCell(calgary, sid, "religious");
    var advocacy = api.classCell(calgary, sid, "advocacy");
    if (srcTot.heritage_cultural_count === 0) {
      assert.strictEqual(heritage.empty, true);
      assert.strictEqual(heritage.total, null);
    } else {
      assert.strictEqual(heritage.empty, false);
      assert.strictEqual(heritage.total, srcTot.heritage_cultural);
    }
    if (srcTot.advocacy_count === 0) {
      assert.strictEqual(advocacy.empty, true);
      assert.strictEqual(advocacy.total, null);
    } else {
      assert.strictEqual(advocacy.empty, false);
      assert.strictEqual(advocacy.total, srcTot.advocacy);
    }
    if (srcTot.religious_count === 0) {
      assert.strictEqual(religious.empty, true);
    } else {
      assert.strictEqual(religious.total, srcTot.religious);
    }
  });
}

// Only Calgary-specific advocacy with a T3010 figure is the UCCLF.
var advOrgs = calgary.organizations.filter(function (o) { return o.class === "advocacy" && api.hasSourcedAmount(o.amount); });
assert.strictEqual(advOrgs.length, 1);
assert.strictEqual(advOrgs[0].name, "UKRAINIAN CANADIAN CIVIL LIBERTIES FOUNDATION");
assert.strictEqual(advOrgs[0].amount, 89504);
assert.strictEqual(api.classCell(calgary, "european", "advocacy").total, 89504);
assert.strictEqual(api.classCell(calgary, "jewish", "advocacy").empty, true);

var named = calgary.named_not_calgary_specific;
["Centre for Israel and Jewish Affairs (CIJA)", "B'nai Brith Canada",
  "Friends of Simon Wiesenthal Center for Holocaust Studies (Simon Wiesenthal Centre Canada)",
  "National Council of Canadian Muslims (NCCM)"].forEach(function (n) {
  assert.ok(named.indexOf(n) !== -1, "missing named body " + n);
  var presence = calgary.advocacy_presences.filter(function (p) { return p.name === n; })[0];
  assert.ok(presence, n + " presence missing");
  assert.strictEqual(presence.calgary_specific, false);
});

assert.ok(calgary.notes.federation_advocacy_source_note);
assert.strictEqual(calgary.notes.federation_advocacy_amount, 3202590);

// Schema accepts further sides and classes without a code change.
var alt = JSON.parse(JSON.stringify(calgary));
alt.sides.push({ id: "other", label: "Other", color: "#888888" });
alt.classes.push({ id: "mixed", label: "Mixed" });
alt.totals.by_side.other = { total: 10, org_count: 1, per_person: 1, total_excl_religious: 10 };
alt.totals.by_side_class.other = { mixed: { total: 10, org_count: 1, per_person: 1 } };
assert.strictEqual(api.sideTotal(alt, "other").total, 10);
assert.strictEqual(api.classCell(alt, "other", "mixed").total, 10);
assert.strictEqual(api.pieSlices(alt, "total").length, 8);

var pies = api.pieSlices(calgary, "total");
assert.strictEqual(pies.length, 7);
var sum = pies.reduce(function (a, s) { return a + s.amount; }, 0);
assert.strictEqual(sum, 9438858 + 38763073 + 5032399 + 15381614 + 796915 + 23347446 + 29913352);

var fc = api.cityFeatures(data);
assert.strictEqual(fc.type, "FeatureCollection");
assert.strictEqual(fc.features.length, 46);
var calgFeat = fc.features.filter(function (f) { return f.properties.id === "calgary"; })[0];
assert.ok(calgFeat);
assert.deepStrictEqual(calgFeat.geometry.coordinates, [-114.06444, 51.053338]);
assert.strictEqual(api.cityFeatures({ cities: [{ id: "x", label: "X", country: "Y" }] }).features.length, 0);

// Wiring
var mediaJs = fs.readFileSync(path.join(root, "media.js"), "utf8");
assert.ok(mediaJs.indexOf('data-fin-sub="municipalities"') !== -1, "Municipalities sub-button missing");
assert.ok(mediaJs.indexOf('data-fin-sub="regional"') !== -1, "Regional sub-button missing");
assert.ok(mediaJs.indexOf("#finances/municipalities") !== -1);
assert.ok(mediaJs.indexOf("renderMunicipalFinancesView") !== -1);
assert.ok(mediaJs.indexOf("setMunicipalLayerVisible(municipalities)") !== -1, "city markers must follow the Municipalities sub-tab, not Regional");
assert.ok(/layout\.hidden = about \|\| demographics \|\| hollywood;/.test(mediaJs), "Regional shows the shared map layout");
assert.ok(mediaJs.indexOf('setMode("finances")') !== -1, "Finances tab sets map mode finances");
assert.ok(mediaJs.indexOf('document.body.classList.toggle("municipalities-active", municipalities)') !== -1);
assert.ok(mediaJs.indexOf("views.hidden = current !== \"municipalities\"") !== -1 || mediaJs.indexOf("views.hidden = current !== 'municipalities'") !== -1 || mediaJs.indexOf('views.hidden = current !== "municipalities"') !== -1, "continent buttons hidden off Municipalities");
assert.ok(mediaJs.indexOf("setMunicipalLayerVisible") !== -1);

var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(html.indexOf('id="municipal-finances-view"') !== -1);
assert.ok(html.indexOf("municipal-finances.js") !== -1);
assert.ok(html.indexOf("municipal-finances.css") !== -1);
assert.ok(html.indexOf('id: "municipal-cities"') !== -1, "municipal-cities layer missing");
assert.ok(html.indexOf('moveLayer("municipal-cities")') !== -1, "city circles must be moved above country fills");

assert.ok(html.indexOf("countries-line") !== -1);
assert.ok(/visibility:\s*municipalLayerWanted \? "visible" : "none"|visibility:\s*"none"/.test(html), "layer defaults to hidden");
assert.ok(html.indexOf('location.hash = "#finances/municipalities/"') !== -1, "map click must open the city hash");
assert.ok(html.indexOf("setMunicipalLayerVisible") !== -1);
assert.ok(html.indexOf("municipalLayerVisible") !== -1);
assert.ok(html.indexOf("cityFeatureAt") !== -1, "city hits must be checked before country click");
assert.ok(html.indexOf("if (cityFeatureAt(e.point)) return;") !== -1, "country hover must yield to city hover");

var js = fs.readFileSync(path.join(root, "finances.js"), "utf8");
assert.ok(js.indexOf('parts[1] === "regional"') !== -1 || js.indexOf('=== "regional"') !== -1);
var mfJs = fs.readFileSync(path.join(root, "municipal-finances.js"), "utf8");
assert.ok(mfJs.indexOf("data/municipal_finances.json") !== -1);
assert.ok(mfJs.indexOf("mf-country") !== -1 && mfJs.indexOf("mf-city") !== -1, "country then city drop-downs required");
assert.ok(mfJs.indexOf("No sourced advocacy organizations yet") === -1, "empty-class copy belongs in i18n");

var labels = {
  en: "Ethnic organization funding by city",
  de: "Finanzierung ethnischer Organisationen nach Stadt",
  es: "Financiación de organizaciones étnicas por ciudad",
  fr: "Financement des organisations ethniques par ville",
  it: "Finanziamento delle organizzazioni etniche per città",
  pt: "Financiamento de organizações étnicas por cidade",
  ru: "Финансирование этнических организаций по городам",
  uk: "Фінансування етнічних організацій за містами",
  pl: "Finansowanie organizacji etnicznych według miast",
  hu: "Etnikai szervezetek finanszírozása városonként",
  sv: "Finansiering av etniska organisationer per stad"
};
var regional = {
  en: "Regional", de: "Regional", es: "Regional", fr: "Régional",
  it: "Regionale", pt: "Regional", ru: "Регионы", uk: "Регіони",
  pl: "Regionalne", hu: "Regionális", sv: "Regionalt"
};
var enMf = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8")).municipal_finances;
var enKeys = Object.keys(enMf);
Object.keys(labels).forEach(function (lang) {
  var i18n = JSON.parse(fs.readFileSync(path.join(root, "i18n", lang + ".json"), "utf8"));
  assert.strictEqual(i18n.finances.sub_municipalities, labels[lang], "municipalities label for " + lang);
  assert.strictEqual(i18n.finances.sub_regional, regional[lang], "regional label for " + lang);
  assert.ok(i18n.municipal_finances, "municipal_finances missing in " + lang);
  enKeys.forEach(function (key) {
    assert.ok(i18n.municipal_finances[key], lang + " missing municipal_finances." + key);
  });
});
assert.ok(/Ethnic Jewish/.test(enMf.side_jewish));
assert.ok(/Ethnic European/.test(enMf.side_european));
assert.strictEqual(enMf.empty_advocacy, "No sourced advocacy organizations yet");
assert.ok(/T3010/.test(enMf.footnote_t3010));
assert.ok(/lobbying spend/.test(enMf.footnote_t3010));


// Six Canadian, twelve US, five UK and five Australian cities; all provisional with coordinates.
var byIdCity = function (id) { return api.byId(data.cities, id); };
["toronto","montreal","vancouver","edmonton","ottawa-gatineau","calgary"].forEach(function (id) {
  var c = byIdCity(id);
  assert.ok(c, id + " missing");
  assert.strictEqual(c.country, "Canada");
  assert.strictEqual(c.status, "provisional");
  assert.ok(isFinite(c.lat) && isFinite(c.lon));
  assert.strictEqual(c.currency, "CAD");
});
["new-york","los-angeles","chicago","houston","phoenix","philadelphia","san-antonio","san-diego","dallas","jacksonville","fort-worth","austin"].forEach(function (id) {
  var c = byIdCity(id);
  assert.ok(c, id + " missing");
  assert.strictEqual(c.country, "United States");
  assert.strictEqual(c.status, "provisional");
  assert.ok(isFinite(c.lat) && isFinite(c.lon));
  assert.strictEqual(c.currency, "USD");
});
["london","greater-manchester","leeds","birmingham","glasgow"].forEach(function (id) {
  var c = byIdCity(id);
  assert.ok(c, id + " missing");
  assert.strictEqual(c.country, "United Kingdom");
  assert.strictEqual(c.status, "provisional");
  assert.ok(isFinite(c.lat) && isFinite(c.lon));
  assert.strictEqual(c.currency, "GBP");
});
["sydney","melbourne","brisbane","perth","adelaide","canberra"].forEach(function (id) {
  var c = byIdCity(id);
  assert.ok(c, id + " missing");
  assert.strictEqual(c.country, "Australia");
  assert.strictEqual(c.status, "provisional");
  assert.ok(isFinite(c.lat) && isFinite(c.lon));
  assert.strictEqual(c.currency, "AUD");
});
["wellington","canberra","oslo","copenhagen","berlin","bucharest","vienna","madrid","warsaw","stockholm","helsinki","budapest","amsterdam","prague","paris","brussels","dublin","lisbon"].forEach(function (id) {
  var c = byIdCity(id);
  assert.ok(c, id + " missing");
  assert.strictEqual(c.status, "provisional");
  assert.ok(c.is_capital);
  assert.strictEqual(c.caveats_kind, "capital");
  assert.ok(isFinite(c.lat) && isFinite(c.lon));
  assert.ok(c.money_measure);
  assert.ok(c.not_comparable);
});
["rome","athens"].forEach(function (id) {
  assert.ok(!byIdCity(id), id + " is not covered and must be omitted");
});

var tor = byIdCity("toronto");
var canadaCitiesJson = loadOracleSource("canada_cities.json");
if (canadaCitiesJson) {
  assert.strictEqual(tor.totals.by_side.jewish.total, canadaCitiesJson.cities.Toronto.totals.Jewish.total);
}
assert.strictEqual(tor.national_scope_name_amount, 300851647);
assert.strictEqual(tor.totals.by_side.african.african_only, 22614618);
assert.strictEqual(tor.totals.by_side.african.caribbean_haitian_black, 13913622);
assert.strictEqual(byIdCity("ottawa-gatineau").national_scope_name_amount, 14390552);
assert.strictEqual(byIdCity("ottawa-gatineau").added_for_completeness, true);

var ny = byIdCity("new-york");
var usCitiesJson = loadOracleSource("us_cities.json");
if (usCitiesJson) {
  assert.strictEqual(ny.totals.by_side.jewish.total, usCitiesJson.cities["New York"].sides.Jewish.total);
}
assert.strictEqual(ny.totals.by_side.jewish.per_person, 2059.79);
assert.strictEqual(ny.totals.by_side.european.per_person, 33.04);
assert.strictEqual(byIdCity("los-angeles").totals.by_side.jewish.per_person, null);
assert.strictEqual(byIdCity("los-angeles").totals.by_side.muslim.per_person, null);
assert.strictEqual(byIdCity("philadelphia").totals.by_side.jewish.per_person, 664.99);
assert.ok(ny.excluded_national_hqs && ny.excluded_national_hqs.length === 26);
assert.ok(ny.organizations[0].source_url.indexOf("propublica.org") !== -1);

var census = calgary.antiracism_census;
assert.ok(census, "Calgary anti-racism census missing");
assert.strictEqual(census.antiwhite_mentions.orgs_using_exact_terms, 0);
var cats = {};
census.categories.forEach(function (c) { cats[c.id] = c; });
assert.strictEqual(cats["antiwhite"].org_count, 0);
assert.strictEqual(cats["antiwhite"].sum_revenue, 0);
assert.strictEqual(cats["anti-indigenous"].sum_revenue, 3392640);
assert.strictEqual(cats["homophobia-transphobia"].sum_revenue, 3392640);
assert.strictEqual(cats["anti-indigenous"].org_count, 3);
assert.strictEqual(cats["homophobia-transphobia"].org_count, 4);
assert.strictEqual(census.totals.all.sum_revenue, 106005473);
assert.strictEqual(census.totals.excluding_settlement.sum_revenue, 10934604);
assert.strictEqual(census.totals.tighter_set.sum_revenue, 6671751);
assert.ok(census.city_committee && /Anti-Racism Action Committee/.test(census.city_committee.name));
assert.ok(census.antiwhite_mentions.related_discussion.url.indexOf("aclrc.com") !== -1);
assert.ok(/racial prejudice/i.test(census.antiwhite_mentions.related_discussion.quote));

var london = byIdCity("london");
assert.strictEqual(london.totals.by_side.jewish.total, 562456393);
assert.strictEqual(london.lat, 51.5074456);
assert.strictEqual(london.lon, -0.1277653);
assert.strictEqual(london.organizations.length, 1605);

var sydney = byIdCity("sydney");
assert.strictEqual(sydney.totals.by_side.european.total, 43513967);
assert.strictEqual(sydney.lat, -33.8698439);
assert.strictEqual(sydney.lon, 151.2082848);
assert.strictEqual(byIdCity("perth").totals.by_side.african.per_person, null);

assert.deepStrictEqual(api.countriesOf(data).map(function (c) { return c.id; }), [
  "Australia", "Austria", "Belgium", "Canada", "Czech Republic", "Denmark",
  "Finland", "France", "Germany", "Hungary", "Ireland", "Netherlands",
  "New Zealand", "Norway", "Poland", "Portugal", "Romania", "Spain", "Sweden",
  "United Kingdom", "United States"
]);
assert.strictEqual(api.citiesInCountry(data, "Australia").length, 6);
assert.ok(/antiwhite/.test(enMf.antiracism_headline_antiwhite));
assert.ok(enMf.intl_method_diff);
assert.ok(enMf.us_european_denom_note);
assert.ok(enMf.caveat_name_matching);
assert.ok(enMf.capital_european_heritage);
assert.ok(enMf.capital_national_bodies);
assert.ok(enMf.capital_muslim_name_tags);
assert.ok(enMf.capital_not_comparable);
assert.ok(enMf.badge_provisional_partial);

var wellington = byIdCity("wellington");
assert.strictEqual(wellington.country, "New Zealand");
assert.strictEqual(wellington.currency, "NZD");
assert.strictEqual(wellington.totals.by_side.jewish.total, 2279466);
assert.strictEqual(wellington.totals.by_side.jewish.per_person, 3362.04);
assert.strictEqual(wellington.totals.by_side.jewish.ratio_vs_european_per_person, 257.0);
assert.strictEqual(wellington.totals.by_side.european.total, 1912220);
assert.strictEqual(wellington.totals.by_side.european.per_person, 13.08);
assert.strictEqual(wellington.totals.by_side.japanese.per_person, null);
assert.strictEqual(wellington.lat, -41.2527531);
assert.strictEqual(wellington.lon, 174.7184709);

var canberra = byIdCity("canberra");
assert.strictEqual(canberra.totals.by_side.european.per_person, null);
assert.strictEqual(canberra.totals.by_side.european.ratio_vs_european_per_person, null);
assert.strictEqual(canberra.totals.by_side.jewish.per_person, 4224.49);
assert.strictEqual(canberra.totals.by_side.jewish.ratio_vs_european_per_person, null);
assert.strictEqual(canberra.totals.by_side.jewish.total, 3742900);
assert.strictEqual(canberra.separately_listed[0].amount, 16505661);

var oslo = byIdCity("oslo");
assert.strictEqual(oslo.totals.by_side.european.total, 49878900);
assert.strictEqual(oslo.totals.by_side.european.per_person, 515.85);
assert.strictEqual(oslo.totals.by_side.jewish.total, 39844222);
assert.strictEqual(oslo.totals.by_side.jewish.per_person, null);
assert.strictEqual(oslo.totals.by_side.muslim.per_person, null);

var copenhagen = byIdCity("copenhagen");
assert.strictEqual(copenhagen.show_per_person, true);
assert.strictEqual(copenhagen.amounts_only, true);
assert.strictEqual(copenhagen.currency, "DKK");
assert.strictEqual(copenhagen.totals.by_side.european.total, 10003365);
assert.strictEqual(copenhagen.totals.by_side.european.per_person, 107.91);
assert.strictEqual(copenhagen.totals.by_side.european.ratio_vs_european_per_person, 1.0);
assert.strictEqual(copenhagen.totals.by_side.jewish.total, 44942041);
assert.ok(copenhagen.totals.by_side.jewish.per_person == null);
assert.strictEqual(copenhagen.totals.by_side.muslim.total, 41146148);
assert.ok(copenhagen.totals.by_side.muslim.per_person == null);
assert.strictEqual(copenhagen.totals.by_side["south-asian-hindu-sikh"].per_person, 75.65);
assert.strictEqual(copenhagen.totals.by_side["south-asian-hindu-sikh"].ratio_vs_european_per_person, 0.7);
assert.strictEqual(copenhagen.totals.by_side.african.ratio_vs_european_per_person, 0.0);
assert.strictEqual(copenhagen.organizations.length, 21);
assert.strictEqual(copenhagen.listed_not_totalled.length, 9);
assert.strictEqual(copenhagen.organizations.filter(function (o) { return o.side === "jewish"; })[0].amount, 43846980);

var berlin = byIdCity("berlin");
assert.strictEqual(berlin.show_per_person, true);
assert.strictEqual(berlin.currency, "EUR");
assert.strictEqual(berlin.money_measure, "Berlin Land grants (Zuwendungen) 2024, summed per recipient");
assert.strictEqual(berlin.totals.by_side.european.total, 3050587);
assert.strictEqual(berlin.totals.by_side.european.per_person, 6.46);
assert.strictEqual(berlin.totals.by_side.european.ratio_vs_european_per_person, 1.0);
assert.strictEqual(berlin.totals.by_side.jewish.total, 9151774);
assert.ok(berlin.totals.by_side.jewish.per_person == null);
assert.strictEqual(berlin.totals.by_side.african.total, 928958);
assert.strictEqual(berlin.totals.by_side.african.per_person, 17.5);
assert.strictEqual(berlin.totals.by_side.african.ratio_vs_european_per_person, 2.71);
assert.strictEqual(berlin.totals.by_side.african.ratio_vs_european_per_person_excl_religious, 2.8);
assert.strictEqual(berlin.totals.by_side.muslim.total, 7819322);
assert.ok(berlin.totals.by_side.muslim.per_person == null);
assert.strictEqual(berlin.organizations.length, 68);
assert.ok(berlin.notes.jewish_treaty_context.indexOf("25,935,726.14") !== -1);
assert.ok(berlin.separately_listed.some(function (o) { return o.amount === 8877130.41; }));
assert.ok(!berlin.organizations.some(function (o) { return o.amount === 25935726.14; }));

var bucharest = byIdCity("bucharest");
assert.strictEqual(bucharest.show_per_person, false);
assert.strictEqual(bucharest.total_ron, 296365000);
assert.strictEqual(bucharest.totals.by_side.european.total, 209226840);
assert.strictEqual(bucharest.totals.by_side.jewish.total, 9841680);
assert.strictEqual(bucharest.totals.by_side["roma-classification-problem"].total, 41000000);

var vienna = byIdCity("vienna");
assert.strictEqual(vienna.show_per_person, true);
assert.strictEqual(vienna.currency, "EUR");
assert.ok(/City of Vienna grants paid 2024/.test(vienna.money_measure));
assert.strictEqual(vienna.totals.by_side.european.total, 220188);
assert.strictEqual(vienna.totals.by_side.european.per_person, 0.42);
assert.strictEqual(vienna.totals.by_side.european.ratio_vs_european_per_person, 1.0);
assert.strictEqual(vienna.totals.by_side.jewish.total, 2882391.22);
assert.ok(vienna.totals.by_side.jewish.per_person == null);
assert.strictEqual(vienna.totals.by_side.african.per_person, 1.04);
assert.strictEqual(vienna.totals.by_side.african.ratio_vs_european_per_person, 2.48);
assert.strictEqual(vienna.organizations.length, 41);
assert.strictEqual(vienna.separately_listed[0].amount, 4000000);
assert.ok(/NOT included|not included|Federal funding/i.test(vienna.separately_listed[0].reason + " " + vienna.coverage));

var madrid = byIdCity("madrid");
assert.strictEqual(madrid.show_per_person, true);
assert.strictEqual(madrid.currency, "EUR");
assert.ok(/Comunidad de Madrid/.test(madrid.money_measure));
assert.strictEqual(madrid.totals.by_side.european.total, 144289.14);
assert.strictEqual(madrid.totals.by_side.european.per_person, 0.441);
assert.strictEqual(madrid.totals.by_side.european.denominator, 326909);
assert.strictEqual(madrid.totals.by_side.european.ratio_vs_european_per_person, 1.0);
assert.strictEqual(madrid.totals.by_side.jewish.total, 55596);
assert.ok(madrid.totals.by_side.jewish.per_person == null);
assert.ok(madrid.totals.by_side.jewish.ratio_vs_european_per_person == null);
assert.strictEqual(madrid.totals.by_side.muslim.total, 55596);
assert.ok(madrid.totals.by_side.muslim.per_person == null);
assert.ok(madrid.totals.by_side.muslim.ratio_vs_european_per_person == null);
assert.strictEqual(madrid.totals.by_side.roma.total, 756985.24);
assert.ok(madrid.totals.by_side.african.ratio_vs_european_per_person == null);
assert.ok(madrid.totals.by_side.chinese.ratio_vs_european_per_person == null);
assert.strictEqual(madrid.organizations.filter(function (o) { return o.side === "jewish"; })[0].amount, 55596);
assert.strictEqual(madrid.organizations.filter(function (o) { return o.name.indexOf("UCIDE") !== -1 || o.name.indexOf("Islámicas") !== -1; })[0].amount, 55596);
assert.ok(madrid.separately_listed.some(function (o) { return o.amount === 433340.02; }));
assert.ok(madrid.separately_listed.some(function (o) { return o.amount === 216000; }));
assert.ok(madrid.separately_listed.some(function (o) { return o.amount === 540000; }));
assert.ok(madrid.populations.some(function (p) { return p.side === "european" && p.count === 326909; }));
assert.ok(/0\.44/.test(madrid.notes.per_person_note));

var warsaw = byIdCity("warsaw");
assert.strictEqual(warsaw.country, "Poland");
assert.strictEqual(warsaw.currency, "PLN");
assert.strictEqual(warsaw.show_per_person, true);
assert.strictEqual(warsaw.money_measure, "Total revenue 2025 per OPP report");
assert.strictEqual(warsaw.totals.by_side.jewish.total, 9200192.52);
assert.strictEqual(warsaw.totals.by_side.jewish.per_person, 2402.77);
assert.strictEqual(warsaw.totals.by_side.jewish.ratio_vs_european_per_person, 10.24);
assert.strictEqual(warsaw.totals.by_side.jewish.denominator, 3829);
assert.strictEqual(warsaw.totals.by_side.european.total, 8831801.8);
assert.strictEqual(warsaw.totals.by_side.european.per_person, 234.74);
assert.strictEqual(warsaw.totals.by_side.european.ratio_vs_european_per_person, 1.0);
assert.strictEqual(warsaw.totals.by_side.african.total, 105278.51);
assert.strictEqual(warsaw.totals.by_side.african.per_person, 71.18);
assert.strictEqual(warsaw.totals.by_side.african.ratio_vs_european_per_person, 0.3);
assert.strictEqual(warsaw.totals.by_side.chinese.ratio_vs_european_per_person, 0.0);
assert.strictEqual(warsaw.lat, 52.2319581);
assert.strictEqual(warsaw.lon, 21.0067249);
assert.strictEqual(warsaw.organizations.length, 6);
assert.ok(warsaw.populations.some(function (p) { return p.side === "jewish" && p.count === 3829 && p.also && p.also[0].count === 490; }));

var stockholm = byIdCity("stockholm");
assert.strictEqual(stockholm.currency, "SEK");
assert.strictEqual(stockholm.show_per_person, false);
assert.ok(/MUCF/.test(stockholm.money_measure));
assert.strictEqual(stockholm.totals.by_side.muslim.total, 11310393);
assert.strictEqual(stockholm.totals.by_side.european.total, 7902088);
assert.strictEqual(stockholm.totals.by_side.jewish.total, 928315);
assert.strictEqual(stockholm.totals.by_side.roma.total, 215892);
assert.strictEqual(stockholm.organizations.length, 24);
assert.ok(stockholm.totals.by_side.european.per_person == null);
assert.ok(stockholm.totals.by_side.european.ratio_vs_european_per_person == null);
assert.ok(stockholm.totals.by_side.muslim.ratio_vs_european_per_person == null);
assert.ok(stockholm.populations.some(function (p) { return p.side === "european" && p.count === 100997 && p.context_only; }));

var helsinki = byIdCity("helsinki");
assert.strictEqual(helsinki.currency, "EUR");
assert.strictEqual(helsinki.show_per_person, false);
assert.ok(/OKM/.test(helsinki.money_measure));
assert.strictEqual(helsinki.totals.by_side.jewish.total, 6591);
assert.strictEqual(helsinki.totals.by_side.muslim.total, 26234);
assert.strictEqual(helsinki.totals.by_side.african.total, 2978);
assert.strictEqual(helsinki.organizations.length, 5);
assert.ok(helsinki.totals.by_side.african.per_person == null);
assert.ok(helsinki.totals.by_side.african.ratio_vs_european_per_person == null);
assert.ok(helsinki.totals.by_side.european.ratio_vs_european_per_person == null);
assert.ok(helsinki.populations.some(function (p) { return p.side === "european" && p.count === 55562 && p.context_only; }));
assert.ok(helsinki.populations.some(function (p) { return p.side === "african" && p.count === 29607 && p.context_only; }));

var budapest = byIdCity("budapest");
assert.strictEqual(budapest.currency, "HUF");
assert.strictEqual(budapest.show_per_person, true);
assert.ok(/1%/.test(budapest.money_measure));
assert.strictEqual(budapest.totals.by_side.jewish.total, 14711387);
assert.strictEqual(budapest.totals.by_side.jewish.total_excl_religious, 7942948);
assert.strictEqual(budapest.totals.by_side.jewish.per_person, 2944.04);
assert.strictEqual(budapest.totals.by_side.jewish.per_person_excl_religious, 1589.54);
assert.strictEqual(budapest.totals.by_side.jewish.ratio_vs_european_per_person, 11.25);
assert.strictEqual(budapest.totals.by_side.jewish.ratio_vs_european_per_person_excl_religious, 6.91);
assert.strictEqual(budapest.totals.by_side.jewish.denominator, 4997);
assert.strictEqual(budapest.totals.by_side.european.total, 13506418);
assert.strictEqual(budapest.totals.by_side.european.per_person, 261.59);
assert.strictEqual(budapest.totals.by_side.european.ratio_vs_european_per_person, 1.0);
assert.strictEqual(budapest.totals.by_side.roma.total, 1120838);
assert.ok(budapest.totals.by_side.roma.per_person == null);
assert.strictEqual(budapest.totals.by_side.armenian.total, 491698);
assert.strictEqual(budapest.organizations.length, 72);
assert.strictEqual(budapest.separately_listed[0].amount, 2882541);
assert.ok(budapest.sides.some(function (s) { return s.label === "Ethnic Jewish"; }));
assert.ok(budapest.sides.some(function (s) { return s.label === "Ethnic European"; }));
assert.ok(/7\.9/.test(budapest.ratio_range_note) && /15\.9/.test(budapest.ratio_range_note));
assert.ok(/6\.91|6\.9/.test(String(budapest.totals.by_side.jewish.ratio_vs_european_per_person_excl_religious)));
assert.ok(budapest.populations.some(function (p) { return p.side === "jewish" && p.count === 4997 && p.range && p.range[0] === 4164 && p.range[1] === 5829; }));

var amsterdam = byIdCity("amsterdam");
assert.strictEqual(amsterdam.country, "Netherlands");
assert.strictEqual(amsterdam.currency, "EUR");
assert.strictEqual(amsterdam.show_per_person, false);
assert.ok(/subsid/i.test(amsterdam.money_measure));
assert.strictEqual(amsterdam.totals.by_side.european.total, 0);
assert.ok(amsterdam.totals.by_side.european.ratio_vs_european_per_person == null);
assert.strictEqual(amsterdam.totals.by_side.jewish.total, 980824.99);
assert.strictEqual(amsterdam.totals.by_side.african.total, 877836.74);
assert.strictEqual(amsterdam.totals.by_side.muslim.total, 3900349.33);
assert.strictEqual(amsterdam.totals.by_side.roma.total, 3750);
assert.strictEqual(amsterdam.organizations.length, 34);
assert.strictEqual(amsterdam.lat, 52.3745403);
assert.strictEqual(amsterdam.lon, 4.8979755);
assert.ok(amsterdam.coord_source && /47811/.test(amsterdam.coord_source.osm));

var prague = byIdCity("prague");
assert.strictEqual(prague.country, "Czech Republic");
assert.strictEqual(prague.currency, "CZK");
assert.strictEqual(prague.show_per_person, false);
assert.ok(/428\/2025/.test(prague.money_measure));
assert.strictEqual(prague.totals.by_side.european.total, 3207600);
assert.strictEqual(prague.totals.by_side.jewish.total, 292000);
assert.strictEqual(prague.totals.by_side.roma.total, 2483000);
assert.ok(prague.totals.by_side.european.per_person == null);
assert.ok(prague.totals.by_side.jewish.ratio_vs_european_per_person == null);
assert.strictEqual(prague.organizations.length, 40);
assert.strictEqual(prague.lat, 50.0874654);
assert.strictEqual(prague.lon, 14.4212535);
assert.ok(prague.coord_source && /435514/.test(prague.coord_source.osm));

var paris = byIdCity("paris");
assert.strictEqual(paris.country, "France");
assert.strictEqual(paris.currency, "EUR");
assert.strictEqual(paris.show_per_person, false);
assert.ok(/Ville\/Département de Paris|montant_vote/.test(paris.money_measure));
assert.strictEqual(paris.totals.by_side.european.total, 48000);
assert.strictEqual(paris.totals.by_side.jewish.total, 3293692);
assert.strictEqual(paris.totals.by_side.african.total, 127300);
assert.strictEqual(paris.totals.by_side.muslim.total, 1688850);
assert.strictEqual(paris.totals.by_side.chinese.total, 85600);
assert.strictEqual(paris.totals.by_side.roma.total, 115200);
assert.strictEqual(paris.totals.by_side.armenian.total, 1000);
assert.ok(paris.totals.by_side.jewish.per_person == null);
assert.ok(paris.totals.by_side.european.ratio_vs_european_per_person == null);
assert.strictEqual(paris.organizations.length, 46);
assert.strictEqual(paris.separately_listed[0].name, "OEUVRE DE SECOURS AUX ENFANTS (OSE)");
assert.strictEqual(paris.separately_listed[0].amount, 2391030);
assert.ok(/hospital/i.test(paris.separately_listed[0].reason));
assert.ok(/no religion or ethnicity/i.test(paris.notes.per_person_note));
assert.ok(/1905/.test(String(paris.notes.missing)));
assert.strictEqual(paris.lat, 48.8588897);
assert.strictEqual(paris.lon, 2.3200410);
assert.ok(paris.coord_source && /7444/.test(paris.coord_source.osm));

var brussels = byIdCity("brussels");
assert.strictEqual(brussels.country, "Belgium");
assert.strictEqual(brussels.currency, "EUR");
assert.strictEqual(brussels.show_per_person, false);
assert.ok(/Ville de Bruxelles/.test(brussels.money_measure));
assert.ok(/one of 19 communes/.test(brussels.geography + " " + brussels.coverage));
assert.strictEqual(brussels.totals.by_side.european.total, 28000);
assert.strictEqual(brussels.totals.by_side.jewish.total, 135000);
assert.strictEqual(brussels.totals.by_side.african.total, 1500);
assert.strictEqual(brussels.totals.by_side.muslim.total, 153800);
assert.strictEqual(brussels.totals.by_side["south-asian-hindu-sikh"].total, 15000);
assert.ok(brussels.totals.by_side.jewish.per_person == null);
assert.ok(brussels.totals.by_side.european.ratio_vs_european_per_person == null);
assert.strictEqual(brussels.organizations.length, 7);
assert.strictEqual(brussels.lat, 50.8467372);
assert.strictEqual(brussels.lon, 4.3524930);
assert.ok(brussels.coord_source && /58274/.test(brussels.coord_source.osm));

var dublin = byIdCity("dublin");
assert.strictEqual(dublin.country, "Ireland");
assert.strictEqual(dublin.currency, "EUR");
assert.strictEqual(dublin.show_per_person, true);
assert.ok(/[Gg]ross income/.test(dublin.money_measure));
assert.ok(/County Dublin/.test(dublin.geography));
assert.strictEqual(dublin.totals.by_side.european.total, 4656956);
assert.strictEqual(dublin.totals.by_side.european.per_person, 27.029);
assert.strictEqual(dublin.totals.by_side.european.denominator, 172297);
assert.strictEqual(dublin.totals.by_side.european.ratio_vs_european_per_person, 1.0);
assert.strictEqual(dublin.totals.by_side.jewish.total, 1505141);
assert.ok(dublin.totals.by_side.jewish.per_person == null);
assert.ok(dublin.totals.by_side.jewish.ratio_vs_european_per_person == null);
assert.strictEqual(dublin.totals.by_side.african.total, 961610);
assert.strictEqual(dublin.totals.by_side.african.per_person, 29.928);
assert.strictEqual(dublin.totals.by_side.african.ratio_vs_european_per_person, 1.11);
assert.strictEqual(dublin.totals.by_side.muslim.total, 2987695);
assert.strictEqual(dublin.totals.by_side.muslim.per_person, 81.212);
assert.strictEqual(dublin.totals.by_side.muslim.ratio_vs_european_per_person, 3.0);
assert.strictEqual(dublin.totals.by_side["irish-traveller"].total, 8910724);
assert.ok(dublin.totals.by_side["irish-traveller"].ratio_vs_european_per_person == null);
assert.ok(dublin.sides.some(function (s) { return s.label === "Irish Traveller"; }));
assert.ok(dublin.sides.some(function (s) { return s.label === "Ethnic Jewish"; }));
assert.ok(dublin.sides.some(function (s) { return s.label === "Ethnic European"; }));
assert.ok(/extra line, not compared/.test(dublin.notes.irish_traveller_note));
assert.strictEqual(dublin.organizations.length, 63);
assert.ok(dublin.separately_listed.some(function (o) { return /Stratford/.test(o.name) && o.amount_display; }));
assert.ok(dublin.separately_listed.some(function (o) { return /Islamic National School/.test(o.name); }));
assert.strictEqual(dublin.lat, 53.4065148);
assert.strictEqual(dublin.lon, -6.2866677);
assert.ok(dublin.coord_source && /282800/.test(dublin.coord_source.osm));

var lisbon = byIdCity("lisbon");
assert.strictEqual(lisbon.country, "Portugal");
assert.strictEqual(lisbon.currency, "EUR");
assert.strictEqual(lisbon.show_per_person, false);
assert.ok(/1,203/.test(lisbon.money_measure + " " + lisbon.coverage + " " + lisbon.geography));
assert.strictEqual(lisbon.totals.by_side.european.total, 0);
assert.strictEqual(lisbon.totals.by_side.jewish.total, 0);
assert.strictEqual(lisbon.totals.by_side.muslim.total, 0);
assert.strictEqual(lisbon.totals.by_side.african.total, 0);
assert.ok(lisbon.totals.by_side.european.ratio_vs_european_per_person == null);
assert.strictEqual(lisbon.organizations.length, 0);
assert.strictEqual(lisbon.separately_listed[0].name, "Fundação Aga Khan Portugal");
assert.strictEqual(lisbon.separately_listed[0].amount, 432016.43);
assert.ok(/regeneration|not counted/i.test(lisbon.separately_listed[0].reason));
assert.strictEqual(lisbon.lat, 38.7077507);
assert.strictEqual(lisbon.lon, -9.1365919);
assert.ok(lisbon.coord_source && /5400890/.test(lisbon.coord_source.osm));


var capitalsJson = loadOracleSource("capitals.json");
if (capitalsJson) {
  assert.strictEqual(wellington.organizations.length, capitalsJson.cities.Wellington.organisations.filter(function (o) { return o.counted !== false; }).length);
  assert.strictEqual(wellington.totals.by_side.jewish.total, capitalsJson.cities.Wellington.totals_by_side.Jewish.total);
  assert.strictEqual(warsaw.totals.by_side.jewish.total, capitalsJson.cities.Warsaw.totals_by_side.Jewish.total_local);
  assert.strictEqual(stockholm.totals.by_side.muslim.total, capitalsJson.cities.Stockholm.totals_by_side.Muslim.total_local);
  assert.strictEqual(helsinki.totals.by_side.jewish.total, capitalsJson.cities.Helsinki.totals_by_side.Jewish.total_local);
  assert.strictEqual(budapest.totals.by_side.jewish.total, capitalsJson.cities.Budapest.totals_by_side.Jewish.total_local);
  assert.strictEqual(warsaw.totals.by_side.jewish.per_person, capitalsJson.cities.Warsaw.totals_by_side.Jewish.per_person_local);
  assert.strictEqual(warsaw.totals.by_side.jewish.ratio_vs_european_per_person, capitalsJson.cities.Warsaw.totals_by_side.Jewish.ratio_vs_european);
  assert.strictEqual(budapest.totals.by_side.jewish.ratio_vs_european_per_person_excl_religious, capitalsJson.cities.Budapest.totals_by_side.Jewish.ratio_vs_european_excl_rel);
  assert.strictEqual(berlin.totals.by_side.jewish.total, capitalsJson.cities.Berlin.totals_by_side.Jewish.total_local);
  assert.strictEqual(copenhagen.totals.by_side.jewish.total, capitalsJson.cities.Copenhagen.totals_by_side.Jewish.total_local);
  assert.strictEqual(vienna.totals.by_side.jewish.total, capitalsJson.cities.Vienna.totals_by_side.Jewish.total_local);
  assert.strictEqual(amsterdam.totals.by_side.muslim.total, capitalsJson.cities.Amsterdam.totals_by_side.Muslim.total_local);
  assert.strictEqual(prague.totals.by_side.european.total, capitalsJson.cities.Prague.totals_by_side.European.total_local);
  assert.strictEqual(madrid.totals.by_side.jewish.total, capitalsJson.cities.Madrid.totals_by_side.Jewish.total_local);
  assert.strictEqual(madrid.totals.by_side.european.per_person, capitalsJson.cities.Madrid.totals_by_side.European.per_person_local);
  assert.strictEqual(paris.totals.by_side.jewish.total, capitalsJson.cities.Paris.totals_by_side.Jewish.total_local);
  assert.strictEqual(brussels.totals.by_side.jewish.total, capitalsJson.cities.Brussels.totals_by_side.Jewish.total_local);
  assert.strictEqual(dublin.totals.by_side.european.total, capitalsJson.cities.Dublin.totals_by_side.European.total_local);
  assert.strictEqual(dublin.totals.by_side.european.per_person, capitalsJson.cities.Dublin.totals_by_side.European.per_person_local);
  assert.strictEqual(dublin.totals.by_side["irish-traveller"].total, capitalsJson.cities.Dublin.totals_by_side["Irish Traveller"].total_local);
  assert.strictEqual(lisbon.totals.by_side.european.total, capitalsJson.cities.Lisbon.totals_by_side.European.total_local);
}

console.log("All municipal-finances checks passed.");

var cmpApi = require("./finance-comparator.js");
var feats = api.cityFeatures(data);
assert.strictEqual(feats.features.length, 46);
var lisbonF = feats.features.filter(function (f) { return f.properties.id === "lisbon"; })[0];
var dublinF = feats.features.filter(function (f) { return f.properties.id === "dublin"; })[0];
assert.ok(lisbonF && lisbonF.properties.compareStatus === "zero");
assert.ok(dublinF && dublinF.properties.compareStatus === "pooled"); // jewish has no denom; colour uses groups that do
assert.ok(/official population figures/.test(dublinF.properties.compareTooltip));
var romaF = api.cityFeatures(data, { a: "jewish", b: "roma" }).features.filter(function (f) { return f.properties.id === "dublin"; })[0];
assert.ok(romaF && romaF.properties.compareStatus === "no-data");
assert.ok(romaF.properties.compareColor === api.cityHigherColor("no-european") || romaF.properties.compareColor === cmpApi.COLOR_NODATA, romaF.properties.compareColor);

(function cityHigherColors() {
  const api = require("./municipal-finances.js");
  const colors = api.CITY_HIGHER_COLORS;
  assert.ok(colors && colors.ethnicEuropeanHigher && colors.nonEuropeanHigher, "single mapping constant");
  const scale = require("./finance-scale.js");
  assert.strictEqual(colors.ethnicEuropeanHigher, scale.FINANCE_ANTINONWHITE);
  assert.strictEqual(colors.nonEuropeanHigher, scale.FINANCE_ANTIWHITE);
  assert.notStrictEqual(colors.ethnicEuropeanHigher, colors.nonEuropeanHigher);
  // Swap-safety: both keys live on one object.
  const keys = Object.keys(colors);
  assert.deepStrictEqual(keys.sort(), ["ethnicEuropeanHigher", "nonEuropeanHigher"].sort());

  const jewHigher = {
    mapStatus: "ratio",
    aGroup: { id: "jewish", per_person: 50, amount: 50, status: "ok" },
    bGroup: { id: "european", per_person: 2, amount: 2, status: "ok" }
  };
  assert.strictEqual(api.cityHigherKind(jewHigher), "nonEuropeanHigher");
  assert.strictEqual(api.cityHigherColor("nonEuropeanHigher"), colors.nonEuropeanHigher);
  const eurHigher = {
    mapStatus: "ratio",
    aGroup: { id: "jewish", per_person: 1, amount: 1, status: "ok" },
    bGroup: { id: "european", per_person: 8, amount: 8, status: "ok" }
  };
  assert.strictEqual(api.cityHigherKind(eurHigher), "ethnicEuropeanHigher");
  assert.strictEqual(api.cityHigherColor("ethnicEuropeanHigher"), colors.ethnicEuropeanHigher);
  const noEur = {
    mapStatus: "ratio",
    aGroup: { id: "jewish", per_person: 5, amount: 5, status: "ok" },
    bGroup: { id: "muslim", per_person: 1, amount: 1, status: "ok" }
  };
  assert.strictEqual(api.cityHigherKind(noEur), "ethnicEuropeanHigher");
  const noEurSwapped = {
    mapStatus: "ratio",
    aGroup: noEur.bGroup,
    bGroup: noEur.aGroup
  };
  assert.strictEqual(api.cityHigherKind(noEurSwapped), api.cityHigherKind(noEur));
  assert.notStrictEqual(api.cityHigherColor("no-european"), colors.ethnicEuropeanHigher);
  assert.notStrictEqual(api.cityHigherColor("no-european"), colors.nonEuropeanHigher);
  const chip = api.cityHigherChip("ethnicEuropeanHigher");
  assert.ok(/Antinonwhite/.test(chip) && /mf-higher-chip/.test(chip), chip);
  assert.ok(new RegExp("background:" + scale.FINANCE_ANTINONWHITE, "i").test(chip), "chip pairs colour with label: " + chip);
  const media = require("./media-scale.js");
  assert.strictEqual(colors.ethnicEuropeanHigher, media.MEDIA_ANTINONWHITE);
  assert.strictEqual(colors.nonEuropeanHigher, media.MEDIA_ANTIWHITE);
  console.log("OK city higher colours");
})();
