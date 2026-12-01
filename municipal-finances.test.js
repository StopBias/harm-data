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
assert.ok(Array.isArray(data.cities) && data.cities.length === 40, "28 previous cities plus twelve provisional capitals");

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
assert.strictEqual(api.byId(calgary.sides, "jewish").color.toLowerCase(), "#e01010");
["african", "chinese", "japanese", "south-asian-hindu-sikh", "muslim"].forEach(function (id) {
  var c = api.byId(calgary.sides, id).color.toLowerCase();
  assert.ok(c && c !== "#ffffff" && c !== "#e01010", id + " needs a distinct colour");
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
assert.strictEqual(fc.features.length, 40);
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
assert.ok(mediaJs.indexOf("setMunicipalLayerVisible(financesSection)") !== -1, "layer visibility must follow the Finances section");
assert.ok(mediaJs.indexOf("setMunicipalLayerVisible") !== -1);

var html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.ok(html.indexOf('id="municipal-finances-view"') !== -1);
assert.ok(html.indexOf("municipal-finances.js") !== -1);
assert.ok(html.indexOf("municipal-finances.css") !== -1);
assert.ok(html.indexOf('id: "municipal-cities"') !== -1, "municipal-cities layer missing");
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
  en: "Municipalities", de: "Kommunen", es: "Municipios", fr: "Municipalités",
  it: "Municipalità", pt: "Municípios", ru: "Муниципалитеты", uk: "Муніципалітети",
  pl: "Gminy", hu: "Önkormányzatok", sv: "Kommuner"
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
assert.ok(/ethnic Jewish/.test(enMf.side_jewish));
assert.ok(/ethnic European/.test(enMf.side_european));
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
["wellington","canberra","oslo","copenhagen","berlin","bucharest","vienna","madrid","warsaw","stockholm","helsinki","budapest"].forEach(function (id) {
  var c = byIdCity(id);
  assert.ok(c, id + " missing");
  assert.strictEqual(c.status, "provisional");
  assert.ok(c.is_capital);
  assert.strictEqual(c.caveats_kind, "capital");
  assert.ok(isFinite(c.lat) && isFinite(c.lon));
  assert.ok(c.money_measure);
  assert.ok(c.not_comparable);
});
["dublin","amsterdam","prague","paris","brussels","rome","lisbon","athens"].forEach(function (id) {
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
  "Australia", "Austria", "Canada", "Denmark", "Finland", "Germany", "Hungary",
  "New Zealand", "Norway", "Poland", "Romania", "Spain", "Sweden",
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
assert.strictEqual(copenhagen.show_per_person, false);
assert.strictEqual(copenhagen.amounts_only, true);
assert.ok(!copenhagen.totals.by_side.jewish);
assert.strictEqual(copenhagen.organizations.filter(function (o) { return o.side === "jewish"; })[0].amount, 43846980);
assert.strictEqual(copenhagen.organizations.filter(function (o) { return o.side === "muslim"; })[0].amount, 5858733);

var berlin = byIdCity("berlin");
assert.strictEqual(berlin.show_per_person, false);
assert.strictEqual(berlin.totals.by_side.jewish.total, 25935726.14);
assert.strictEqual(berlin.currency, "EUR");

var bucharest = byIdCity("bucharest");
assert.strictEqual(bucharest.show_per_person, false);
assert.strictEqual(bucharest.total_ron, 296365000);
assert.strictEqual(bucharest.totals.by_side.european.total, 209226840);
assert.strictEqual(bucharest.totals.by_side.jewish.total, 9841680);
assert.strictEqual(bucharest.totals.by_side["roma-classification-problem"].total, 41000000);

var vienna = byIdCity("vienna");
assert.strictEqual(vienna.show_per_person, false);
assert.strictEqual(vienna.organizations[0].amount, 4000000);

var madrid = byIdCity("madrid");
assert.strictEqual(madrid.show_per_person, false);
assert.strictEqual(madrid.organizations.filter(function (o) { return o.side === "jewish"; })[0].amount, 216000);
assert.strictEqual(madrid.organizations.filter(function (o) { return o.side === "muslim"; })[0].amount, 444000);
assert.strictEqual(madrid.separately_listed[0].amount, 540000);

var warsaw = byIdCity("warsaw");
assert.strictEqual(warsaw.country, "Poland");
assert.strictEqual(warsaw.currency, "PLN");
assert.strictEqual(warsaw.show_per_person, false);
assert.strictEqual(warsaw.money_measure, "Total revenue 2025 per OPP report");
assert.strictEqual(warsaw.totals.by_side.jewish.total, 9200192.52);
assert.strictEqual(warsaw.totals.by_side.european.total, 8831801.8);
assert.strictEqual(warsaw.totals.by_side.african.total, 105278.51);
assert.ok(warsaw.totals.by_side.jewish.per_person == null);
assert.ok(warsaw.totals.by_side.jewish.ratio_vs_european_per_person == null);
assert.strictEqual(warsaw.lat, 52.2319581);
assert.strictEqual(warsaw.lon, 21.0067249);
assert.strictEqual(warsaw.organizations.length, 6);

var stockholm = byIdCity("stockholm");
assert.strictEqual(stockholm.currency, "SEK");
assert.strictEqual(stockholm.show_per_person, false);
assert.ok(/MUCF/.test(stockholm.money_measure));
assert.strictEqual(stockholm.totals.by_side.muslim.total, 11310393);
assert.strictEqual(stockholm.totals.by_side.european.total, 7902088);
assert.strictEqual(stockholm.totals.by_side.jewish.total, 928315);
assert.strictEqual(stockholm.totals.by_side.roma.total, 215892);
assert.strictEqual(stockholm.organizations.length, 24);

var helsinki = byIdCity("helsinki");
assert.strictEqual(helsinki.currency, "EUR");
assert.strictEqual(helsinki.show_per_person, false);
assert.ok(/OKM/.test(helsinki.money_measure));
assert.strictEqual(helsinki.totals.by_side.jewish.total, 6591);
assert.strictEqual(helsinki.totals.by_side.muslim.total, 26234);
assert.strictEqual(helsinki.totals.by_side.african.total, 2978);
assert.strictEqual(helsinki.organizations.length, 5);

var budapest = byIdCity("budapest");
assert.strictEqual(budapest.currency, "HUF");
assert.strictEqual(budapest.show_per_person, false);
assert.strictEqual(budapest.totals.by_side.jewish.total, 14711387);
assert.strictEqual(budapest.totals.by_side.european.total, 13506418);
assert.strictEqual(budapest.totals.by_side.roma.total, 1120838);
assert.strictEqual(budapest.totals.by_side.armenian.total, 491698);
assert.strictEqual(budapest.organizations.length, 72);
assert.strictEqual(budapest.separately_listed[0].amount, 2882541);
assert.ok(budapest.sides.some(function (s) { return s.label === "ethnic Jewish"; }));
assert.ok(budapest.sides.some(function (s) { return s.label === "ethnic European"; }));

var capitalsJson = loadOracleSource("capitals.json");
if (capitalsJson) {
  assert.strictEqual(wellington.organizations.length, capitalsJson.cities.Wellington.organisations.filter(function (o) { return o.counted !== false; }).length);
  assert.strictEqual(wellington.totals.by_side.jewish.total, capitalsJson.cities.Wellington.totals_by_side.Jewish.total);
  assert.strictEqual(warsaw.totals.by_side.jewish.total, capitalsJson.cities.Warsaw.totals_by_side.Jewish.total_local);
  assert.strictEqual(stockholm.totals.by_side.muslim.total, capitalsJson.cities.Stockholm.totals_by_side.Muslim.total_local);
  assert.strictEqual(helsinki.totals.by_side.jewish.total, capitalsJson.cities.Helsinki.totals_by_side.Jewish.total_local);
  assert.strictEqual(budapest.totals.by_side.jewish.total, capitalsJson.cities.Budapest.totals_by_side.Jewish.total_local);
}

console.log("All municipal-finances checks passed.");
