// Founding-population share trend and a logit-space projection.
// Real census (or UN-proxy) points only. The dashed line is a linear fit of
// logit(share) on year, so the share stays between 0 and 100 and moves
// monotonically. It is not an official forecast.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.HarmDemographicsTrend = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MIN_POINTS = 3;
  const FORWARD = [2050, 2075];

  function finite(v) {
    if (v == null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }

  // logit is undefined at 0 and 100. The fit uses a tiny inset; the chart
  // still shows the recorded share.
  function logit(sharePct) {
    const p = Math.min(99.99, Math.max(0.01, Number(sharePct))) / 100;
    return Math.log(p / (1 - p));
  }

  function invLogit(z) {
    if (!Number.isFinite(z)) return null;
    const p = 1 / (1 + Math.exp(-z));
    const share = p * 100;
    if (share < 0) return 0;
    if (share > 100) return 100;
    return share;
  }

  function linearFit(points) {
    const n = points.length;
    if (n < MIN_POINTS) return null;
    let sx = 0, sy = 0, sxy = 0, sx2 = 0;
    for (let i = 0; i < n; i++) {
      const x = Number(points[i].year);
      const y = logit(points[i].share);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      sx += x;
      sy += y;
      sxy += x * y;
      sx2 += x * x;
    }
    const den = n * sx2 - sx * sx;
    if (!den) return null;
    const b = (n * sxy - sx * sy) / den;
    const a = (sy - b * sx) / n;
    return { a: a, b: b };
  }

  function projectShare(fit, year) {
    if (!fit) return null;
    return invLogit(fit.a + fit.b * Number(year));
  }

  function pointsFromCountry(country) {
    const out = [];
    const ce = country && country.census;
    const pool = (ce && ce.founding_pool) || country && country.primary_pool;
    const source = (ce && ce.source) || (country && country.un_source) || "";
    const rows = ce && ce.rows;
    if (rows && typeof rows === "object") {
      Object.keys(rows).forEach(key => {
        let year = finite(key);
        if (year == null && key === "latest") year = finite(ce.latest_year);
        const share = rows[key] && pool ? finite(rows[key][pool]) : null;
        if (year == null || share == null) return;
        out.push({
          year: year,
          share: share,
          source: (rows[key] && rows[key].source) || source,
          definition: (rows[key] && rows[key].definition) || "census",
          type: "census"
        });
      });
    }
    if (!out.length && country) {
      const y1990 = finite(country.cross_pool_fb_pct_1990);
      const y2020 = finite(country.cross_pool_fb_pct_2020);
      const y2024 = finite(country.cross_pool_fb_pct_2024);
      const unSource = country.un_source || "UN DESA migrant-origin proxy";
      if (y1990 != null) out.push({ year: 1990, share: 100 - y1990, source: unSource, definition: "un-proxy", type: "un-proxy" });
      if (y2020 != null) out.push({ year: 2020, share: 100 - y2020, source: unSource, definition: "un-proxy", type: "un-proxy" });
      if (y2024 != null) out.push({ year: 2024, share: 100 - y2024, source: "UN DESA estimate, mid-2024, foreign-born (first generation)", definition: "un-proxy", type: "un-proxy" });
    }
    const seen = {};
    const unique = [];
    out.sort((a, b) => a.year - b.year);
    out.forEach(p => {
      const k = p.definition + ":" + p.year;
      if (seen[k]) return;
      seen[k] = true;
      unique.push(p);
    });
    return unique;
  }

  // When the series itself says the definition changed, fit the latest
  // points only (at least 3). The chart still shows every real point.
  function chooseFit(points, conceptBreak) {
    const groups = {};
    points.forEach(p => {
      const key = p.definition || "census";
      if (!groups[key]) groups[key] = [];
      groups[key].push(p);
    });
    const keys = Object.keys(groups);
    if (keys.length > 1) {
      const ranked = keys.map(k => groups[k]).filter(g => g.length >= MIN_POINTS);
      ranked.sort((a, b) => a[a.length - 1].year - b[b.length - 1].year);
      const best = ranked[ranked.length - 1];
      if (best) return { points: best, recentOnly: best.length < points.length };
      return { points: points, recentOnly: false };
    }
    return fitPoints(points, conceptBreak);
  }

  function fitPoints(points, conceptBreak) {
    if (!conceptBreak || points.length <= MIN_POINTS) return { points: points, recentOnly: false };
    const latestDef = points[points.length - 1].definition;
    const same = points.filter(p => p.definition === latestDef);
    const use = same.length >= MIN_POINTS ? same.slice(-Math.max(MIN_POINTS, same.length)) : points.slice(-MIN_POINTS);
    // Prefer the tail of the latest definition. If concept_break is set and
    // every point shares one definition, the earlier years are the other
    // definition the file flagged, so keep the last 3+.
    if (conceptBreak && points.every(p => p.definition === points[0].definition) && points.length > MIN_POINTS) {
      return { points: points.slice(-MIN_POINTS), recentOnly: true };
    }
    return { points: use, recentOnly: use.length < points.length };
  }

  function buildTrend(country, extraPoints) {
    const points = pointsFromCountry(country);
    (extraPoints || []).forEach(p => {
      if (!p || p.year == null || p.share == null) return;
      points.push({
        year: Number(p.year),
        share: Number(p.share),
        source: p.source || "",
        definition: p.definition || p.type || "extra",
        type: p.type || p.definition || "extra",
        provisional: !!p.provisional
      });
    });
    points.sort((a, b) => a.year - b.year || String(a.definition).localeCompare(String(b.definition)));
    const seen = {};
    const unique = [];
    points.forEach(p => {
      const k = (p.definition || "") + ":" + p.year;
      if (seen[k]) return;
      seen[k] = true;
      unique.push(p);
    });
    points.length = 0;
    unique.forEach(p => points.push(p));
    const conceptBreak = !!(country && country.census && country.census.concept_break);
    const fitted = chooseFit(points, conceptBreak);
    const fit = linearFit(fitted.points);
    let projection = null;
    let skipReason = null;
    if (!fit) {
      skipReason = points.length < MIN_POINTS ? "too_few_points" : "no_fit";
    } else {
      const lastYear = fitted.points[fitted.points.length - 1].year;
      const years = FORWARD.filter(y => y > lastYear);
      projection = {
        fit: fit,
        recentOnly: fitted.recentOnly,
        points: years.map(year => ({ year: year, share: projectShare(fit, year) }))
      };
    }
    return {
      points: points,
      fitPoints: fitted.points,
      recentOnly: fitted.recentOnly,
      projection: projection,
      skipReason: skipReason
    };
  }

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"]/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"
    }[c]));
  }

  function typeColor(type) {
    if (type === "pre1950") return "#6A5848";
    if (type === "origin" || (type && String(type).indexOf("origin") === 0)) return "#a455fe";
    if (type === "un-proxy") return "#8a97a1";
    return "#0cc0df";
  }

  function snapshotNumbers(earliest, latest) {
    if (!earliest || !latest) return null;
    const points = Number(latest.share) - Number(earliest.share);
    const relative = Number(earliest.share) === 0 ? null : (points / Number(earliest.share)) * 100;
    return {
      earliest: earliest,
      latest: latest,
      points: points,
      relative: relative,
      direction: points < 0 ? "down" : (points > 0 ? "up" : "flat")
    };
  }

  function chartSvg(model, formatShare) {
    const fmt = typeof formatShare === "function" ? formatShare : function (n) {
      return (Math.round(Number(n) * 10) / 10).toFixed(1);
    };
    const observed = (model && model.points) || [];
    if (!observed.length) return "";
    const projected = (model.projection && model.projection.points) || [];
    const allShares = observed.map(p => p.share).concat(projected.map(p => p.share));
    const years = observed.map(p => p.year).concat(projected.map(p => p.year));
    const yMin = Math.max(0, Math.min.apply(null, allShares) - 2);
    const yMax = Math.min(100, Math.max.apply(null, allShares) + 2);
    const xMin = Math.min.apply(null, years);
    const xMax = Math.max.apply(null, years);
    const W = 320, H = 150, L = 36, R = 12, T = 12, B = 22;
    const xOf = x => L + ((x - xMin) / (xMax === xMin ? 1 : (xMax - xMin))) * (W - L - R);
    const yOf = y => T + (1 - (y - yMin) / (yMax === yMin ? 1 : (yMax - yMin))) * (H - T - B);
    const segments = [];
    let run = [];
    observed.forEach((p, i) => {
      if (i && p.definition !== observed[i - 1].definition) {
        if (run.length) segments.push(run);
        run = [];
      }
      if (model.recentOnly && i === observed.length - MIN_POINTS && run.length) {
        segments.push(run);
        run = [];
      }
      run.push(p);
    });
    if (run.length) segments.push(run);
    const solid = segments.filter(s => s.length > 1).map(s => {
      const d = s.map((p, i) => (i ? "L" : "M") + xOf(p.year).toFixed(1) + " " + yOf(p.share).toFixed(1)).join(" ");
      return `<path d="${d}" fill="none" stroke="#1d2a36" stroke-width="1.6"></path>`;
    }).join("");
    let dashed = "";
    if (projected.length) {
      const last = observed[observed.length - 1];
      const seq = [last].concat(projected);
      const d = seq.map((p, i) => (i ? "L" : "M") + xOf(p.year).toFixed(1) + " " + yOf(p.share).toFixed(1)).join(" ");
      dashed = `<path data-projection="1" d="${d}" fill="none" stroke="#1d2a36" stroke-width="1.4" stroke-dasharray="4 3"></path>`;
    }
    const dots = observed.map(p => {
      const tip = p.year + ": " + fmt(p.share) + "%" + (p.source ? " — " + p.source : "");
      return `<circle data-year="${esc(p.year)}" data-type="${esc(p.type || p.definition || "census")}" cx="${xOf(p.year).toFixed(1)}" cy="${yOf(p.share).toFixed(1)}" r="3.2" fill="${esc(typeColor(p.type || p.definition))}" stroke="#1d2a36" stroke-width="0.6"><title>${esc(tip)}</title></circle>`;
    }).join("");
    const projDots = projected.map(p => {
      const tip = p.year + ": " + fmt(p.share) + "%";
      return `<circle data-projection-year="${esc(p.year)}" cx="${xOf(p.year).toFixed(1)}" cy="${yOf(p.share).toFixed(1)}" r="2.6" fill="none" stroke="#1d2a36" stroke-width="1.2"><title>${esc(tip)}</title></circle>`;
    }).join("");
    const yearLabs = [];
    const labelYears = [observed[0].year, observed[observed.length - 1].year].concat(projected.map(p => p.year));
    const seenLab = {};
    labelYears.forEach(y => {
      if (seenLab[y]) return;
      seenLab[y] = true;
      yearLabs.push(`<text x="${xOf(y).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="#5c6b7a">${esc(y)}</text>`);
    });
    return `<svg class="dv-trend-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img">
      <line x1="${L}" y1="${yOf(yMin).toFixed(1)}" x2="${L}" y2="${yOf(yMax).toFixed(1)}" stroke="#d5dbe0"></line>
      <line x1="${L}" y1="${(H - B).toFixed(1)}" x2="${(W - R).toFixed(1)}" y2="${(H - B).toFixed(1)}" stroke="#d5dbe0"></line>
      ${solid}${dashed}${dots}${projDots}${yearLabs.join("")}
    </svg>`;
  }

  return {
    MIN_POINTS: MIN_POINTS,
    logit: logit,
    invLogit: invLogit,
    linearFit: linearFit,
    projectShare: projectShare,
    pointsFromCountry: pointsFromCountry,
    buildTrend: buildTrend,
    chartSvg: chartSvg,
    snapshotNumbers: snapshotNumbers,
    typeColor: typeColor
  };
});
