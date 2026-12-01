// Geographic filter groups for the Demographics drop-down.
// Run: node test/geographic-groups.test.js
"use strict";

var assert = require("assert");
var fs = require("fs");
var path = require("path");

var root = path.join(__dirname, "..");
var data = JSON.parse(fs.readFileSync(path.join(root, "data/demographics.json"), "utf8"));
var geo = data.views.filter(function (v) { return v.id === "geographic"; })[0];
assert.ok(geo, "geographic view missing");

function group(id) {
  return geo.groups.filter(function (g) { return g.id === id; })[0];
}

var oceania = group("oceania");
assert.ok(oceania, "oceania group must stay");
assert.strictEqual(oceania.level, "continent");
assert.strictEqual(oceania.members.length, 23);
assert.strictEqual(oceania.label, "Australia, New Zealand and Pacific Islands");

["australia_and_new_zealand", "melanesia", "micronesia", "polynesia"].forEach(function (id) {
  var g = group(id);
  assert.ok(g, id + " stays in the data file");
  assert.strictEqual(g.parent, "oceania");
});

// UN M49 Western / Southern Europe are unchanged.
assert.deepStrictEqual(group("western_europe").members, [
  "LUX", "BEL", "DEU", "AUT", "NLD", "CHE", "FRA", "LIE", "MCO"
]);
assert.ok(group("southern_europe").members.indexOf("ESP") !== -1);
assert.ok(group("western_europe").members.indexOf("ESP") === -1);

var js = fs.readFileSync(path.join(root, "demographics.js"), "utf8");
assert.ok(js.indexOf("HIDDEN_GEO_SUBGROUPS") !== -1);
assert.ok(js.indexOf("australia_and_new_zealand") !== -1);
assert.ok(js.indexOf('resolveGroupId') !== -1);

var en = JSON.parse(fs.readFileSync(path.join(root, "i18n/en.json"), "utf8"));
assert.strictEqual(
  en.demographics.geo_oceania,
  "Australia, New Zealand and Pacific Islands"
);

console.log("All geographic-groups checks passed.");
