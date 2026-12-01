// Population pie shared by the Finances regional view and the Demographics
// country panel. Slices are the denominators the per-person map already uses.
// Tiny slices stay in a list under the pie so they can be read and hovered.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.HarmPopulationPie = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TAUPE = ["#A99785", "#927C67", "#CFC3B8", "#7D6A57", "#DDD4CB", "#B7A690", "#8C7968"];

  function colorFor(id, index) {
    const key = String(id || "").toLowerCase();
    if (key === "european" || key.indexOf("european") === 0 || key.indexOf("heritage") === 0) return "#FFFFFF";
    if (key === "jewish" || key.indexOf("jewish") === 0) return "#BCAD9F";
    return TAUPE[index % TAUPE.length];
  }

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"]/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"
    }[c]));
  }

  function piePath(cx, cy, r, startDeg, sweepDeg) {
    if (sweepDeg >= 359.9) {
      return "M " + cx + " " + (cy - r) + " A " + r + " " + r + " 0 1 1 " + cx + " " + (cy + r) +
        " A " + r + " " + r + " 0 1 1 " + cx + " " + (cy - r) + " Z";
    }
    const rad = d => (d * Math.PI) / 180;
    const end = startDeg + sweepDeg;
    const sx = cx + r * Math.cos(rad(startDeg));
    const sy = cy + r * Math.sin(rad(startDeg));
    const ex = cx + r * Math.cos(rad(end));
    const ey = cy + r * Math.sin(rad(end));
    const large = sweepDeg > 180 ? 1 : 0;
    return "M " + cx + " " + cy + " L " + sx + " " + sy + " A " + r + " " + r + " 0 " + large + " 1 " + ex + " " + ey + " Z";
  }

  // model.slices: { id, label, count, source, badge, tip }
  function render(model, formatCount) {
    const slices = (model && model.slices) || [];
    const fmt = typeof formatCount === "function" ? formatCount : function (n) { return String(n); };
    if (!slices.length) {
      return `<section class="fv-pop-pie" data-pop-pie="1"><p class="fv-desc">${esc(model && model.empty || "No population data")}</p></section>`;
    }
    const total = slices.reduce((s, x) => s + Number(x.count || 0), 0);
    const cx = 120, cy = 120, r = 100;
    let angle = 0;
    const paths = [];
    const legend = [];
    let taupe = 0;
    slices.forEach(sl => {
      const count = Number(sl.count);
      const pct = total ? (count / total) * 100 : 0;
      const sweep = total ? (count / total) * 360 : 0;
      const color = sl.color || colorFor(sl.id, taupe++);
      if (color !== "#FFFFFF" && color !== "#BCAD9F") taupe += 0;
      const d = piePath(cx, cy, r, angle, Math.max(sweep, 0));
      angle += sweep;
      const tip = sl.tip || (sl.label + " " + fmt(count));
      paths.push(`<path d="${esc(d)}" fill="${esc(color)}"><title>${esc(tip)}</title></path>`);
      const border = String(color).toLowerCase() === "#ffffff" ? " fv-swatch-white" : "";
      const badge = sl.badge ? ` <span class="fv-badge">${esc(sl.badge)}</span>` : "";
      legend.push(`<li><span class="term-def" tabindex="0" role="button" data-tip="${esc(tip)}" title="${esc(tip)}" aria-describedby="term-tip">` +
        `<span class="fv-swatch${border}" style="background:${esc(color)}"></span>` +
        `${esc(sl.label)} ${esc(fmt(count))} (${esc(pct.toFixed(1))}%)</span>${badge}</li>`);
    });
    const tiny = slices.filter(sl => total && (Number(sl.count) / total) < 0.01);
    const callout = tiny.length
      ? `<p class="fv-desc">${esc(model.tinyLabel || "Small slices")} ${tiny.map(sl => esc(sl.label)).join(", ")}</p>`
      : "";
    const omitted = (model.omitted || []).length
      ? `<p class="fv-desc">${esc(model.omittedLabel || "Not subtracted")} ${esc((model.omitted || []).map(o => o.label || o.id).join(", "))}</p>`
      : "";
    return `<section class="fv-pop-pie" data-pop-pie="1">
      <h3 class="fv-h">${esc(model.title || "Population")}</h3>
      ${model.explainer ? `<p class="fv-desc">${esc(model.explainer)}</p>` : ""}
      <figure class="fv-pie">
        <svg class="fv-pie-svg" viewBox="0 0 240 240" width="240" height="240" role="img">
          <circle cx="120" cy="120" r="100.6" fill="none" stroke="#2a2a2a" stroke-width="1.2"></circle>
          ${paths.join("")}
        </svg>
        <ul class="fv-legend">${legend.join("")}</ul>
      </figure>
      ${callout}${omitted}
    </section>`;
  }

  return { colorFor: colorFor, render: render };
});
