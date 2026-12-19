// Racism coverage view (under the Media tab). Reads data/racism_concepts.json.
// User-facing chrome lives in i18n/*.json under racism_concepts.*
// (the Media sub-button is media.tab_racism_concepts).
// Counts are shown only when a country has a numeric n; missing n is
// "no data yet", never an invented or placeholder figure.
(function (root) {
  "use strict";

  const DATA_URL = "data/racism_concepts.json";
  const HASH_BASE = "#media/racism-concepts";

  function byId(list, id) {
    if (!Array.isArray(list)) return null;
    for (let i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function countries(data) {
    return (data && Array.isArray(data.countries)) ? data.countries : [];
  }

  function defaultCountry(data) {
    const list = countries(data);
    return byId(list, data && data.default_country) || list[0] || null;
  }

  function countryFromHash(data, hash) {
    const raw = String(hash || "").replace(/^#/, "");
    const parts = raw.split("/").filter(Boolean);
    const list = countries(data);
    if (parts[0] === "media" && parts[1] === "racism-concepts" && parts[2]) {
      const found = byId(list, decodeURIComponent(parts[2]));
      if (found) return found;
    }
    return defaultCountry(data);
  }

  function hashForCountry(data, country) {
    const def = defaultCountry(data);
    if (!country || !country.id || (def && country.id === def.id)) return HASH_BASE;
    return HASH_BASE + "/" + encodeURIComponent(country.id);
  }

  function numericN(block) {
    if (!block || block.n == null || block.n === "") return null;
    const n = Number(block.n);
    return isFinite(n) ? n : null;
  }

  function countryI18nKey(id) {
    return "country_" + String(id || "").replace(/-/g, "_");
  }

  function hasCounts(country) {
    if (!country) return false;
    return numericN(country.news) != null || numericN(country.opinion) != null;
  }

  function isDraft(data, country) {
    if (data && (data.draft || data.finding_published === false)) return true;
    if (country && country.draft) return true;
    return false;
  }

  function roundTo(n, decimals) {
    const f = Math.pow(10, decimals);
    return Math.round(Number(n) * f) / f;
  }

  function slicePercents(amounts) {
    const total = amounts.reduce((a, b) => a + b, 0);
    if (!total) return amounts.map(() => 0);
    return amounts.map(a => (a / total) * 100);
  }

  function catalog(data, key) {
    return (data && Array.isArray(data[key])) ? data[key] : [];
  }

  // Theme slices for news or opinion. Returns null when that side has no n.
  function themeSlices(data, country, side) {
    if (!country) return null;
    const block = country[side];
    const n = numericN(block);
    if (n == null) return null;
    const counts = (block && block.themes) || {};
    const items = catalog(data, "themes");
    const slices = items.map(theme => {
      const raw = counts[theme.id];
      const count = (raw == null || raw === "") ? 0 : Number(raw);
      return {
        id: theme.id,
        count: isFinite(count) ? count : 0,
        color: theme.color
      };
    });
    const amounts = slices.map(s => s.count);
    const pcts = slicePercents(amounts);
    return { n, slices: slices.map((s, i) => Object.assign({}, s, { pct: pcts[i] })) };
  }

  // Opinion-example rows. Shares can sum to more than 100%.
  function exampleRows(data, country) {
    if (!country || !country.opinion) return null;
    const block = country.opinion;
    let denom = numericN({ n: block.examples_n });
    if (denom == null) denom = numericN(block);
    if (denom == null) return null;
    const counts = block.examples || {};
    const items = catalog(data, "example_groups");
    const rows = items.map(group => {
      const raw = counts[group.id];
      const count = (raw == null || raw === "") ? 0 : Number(raw);
      const safe = isFinite(count) ? count : 0;
      return {
        id: group.id,
        count: safe,
        color: group.color,
        share: denom === 0 ? 0 : (safe / denom) * 100
      };
    });
    return { n: denom, rows };
  }

  // White-as-perpetrator framing. Null when the country has no flag
  // data, or when n is missing or zero (nothing to show).
  function frameBlock(country) {
    if (!country || !country.frame_white_as_perpetrator) return null;
    const block = country.frame_white_as_perpetrator;
    const n = numericN(block);
    if (n == null || n <= 0) return null;
    return block;
  }

  // Map fill: antiwhite share of news and opinion pieces combined.
  // Null means the country has not been measured (pending) — never a 0.
  const RACISM_PENDING_COLOR = "#e6e8eb";
  const RACISM_SCALE_MAX = 0.5;
  const RACISM_SCALE = [
    [0, [0x5b, 0x9b, 0xd5]],
    [RACISM_SCALE_MAX, [0x0d, 0x3b, 0x66]]
  ];

  function rgbHex(rgb) {
    return "#" + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
  }

  function themeCount(block, themeId) {
    if (!block || !block.themes) return 0;
    const raw = block.themes[themeId];
    const n = Number(raw);
    return isFinite(n) && n > 0 ? n : 0;
  }

  function antiwhiteShare(country) {
    if (!country || !hasCounts(country)) return null;
    const newsN = numericN(country.news) || 0;
    const opinionN = numericN(country.opinion) || 0;
    const total = newsN + opinionN;
    const count = themeCount(country.news, "antiwhite") + themeCount(country.opinion, "antiwhite");
    return {
      count,
      total,
      share: total === 0 ? 0 : count / total,
      provisional: country.provisional !== false
    };
  }

  function racismColorForShare(share) {
    if (share == null || !isFinite(share)) return RACISM_PENDING_COLOR;
    const t = Math.max(0, Math.min(1, share / RACISM_SCALE_MAX));
    const c0 = RACISM_SCALE[0][1];
    const c1 = RACISM_SCALE[1][1];
    return rgbHex(c0.map((v, j) => v + (c1[j] - v) * t));
  }

  function racismCountryState(data, iso) {
    const country = byId(countries(data), iso);
    if (!country || !hasCounts(country)) {
      return { iso: iso, status: "pending", color: RACISM_PENDING_COLOR };
    }
    const metric = antiwhiteShare(country);
    return {
      iso: iso,
      status: "coded",
      color: racismColorForShare(metric.share),
      metric: metric,
      provisional: metric.provisional,
      country: country
    };
  }

  function racismCodedIsos(data) {
    return countries(data).filter(hasCounts).map(c => c.id);
  }

  const api = {
    byId, countries, defaultCountry, countryFromHash, hashForCountry,
    countryI18nKey, numericN, hasCounts, isDraft, roundTo, slicePercents, themeSlices, exampleRows,
    formatList, coverageOf, frameBlock,
    antiwhiteShare, racismColorForShare, racismCountryState, racismCodedIsos,
    RACISM_PENDING_COLOR, RACISM_SCALE_MAX
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.HarmRacismConcepts = api;

  if (typeof document === "undefined") return;

  const t = (key, vars) => (window.t ? window.t("racism_concepts." + key, vars) : key);
  const locale = () => (window.currentLocale ? window.currentLocale() : (document.documentElement.lang || "en"));
  const grouped = (n, opts) => window.HarmNumberFormat.formatNumber(n, locale(), opts);
  const esc = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const view = document.getElementById("racism-concepts-view");
  if (!view) return;

  let data = null, loading = null, currentId = null;

  function enOnlyBadge() {
    const lang = (document.documentElement.lang || "en").slice(0, 2).toLowerCase();
    if (lang === "en") return "";
    const label = window.t ? window.t("shown_in_english") : "Shown in English";
    return ` <span class="en-only">${esc(label)}</span>`;
  }

  function fmtCount(n) {
    if (n == null || !isFinite(Number(n))) return "—";
    return grouped(n, { maximumFractionDigits: 20 });
  }

  function fmtPct(n) {
    if (n == null || !isFinite(Number(n))) return "—";
    return grouped(roundTo(n, 1), {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    }) + "%";
  }

  function countryLabel(country) {
    if (!country) return "";
    const key = countryI18nKey(country.id);
    const translated = t(key);
    if (translated && translated !== key && translated !== "racism_concepts." + key) return translated;
    return country.label || country.id;
  }

  function themeLabel(id) {
    const key = "theme_" + id;
    const translated = t(key);
    return (translated && translated !== key) ? translated : id;
  }

  function exampleLabel(id) {
    const key = "example_" + id;
    const translated = t(key);
    return (translated && translated !== key) ? translated : id;
  }

  function periodOf(country) {
    return (country && country.period) || (data && data.period) || null;
  }

  function formatYearMonth(ym) {
    const m = String(ym || "").match(/^(\d{4})-(\d{2})$/);
    if (!m) return ym || "";
    const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
    return date.toLocaleDateString(locale(), { month: "long", year: "numeric", timeZone: "UTC" });
  }

  function formatDay(ymd) {
    const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return formatYearMonth(ymd) || ymd || "";
    const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return date.toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }

  function formatList(items) {
    const list = (items || []).map(v => String(v == null ? "" : v).trim()).filter(Boolean);
    if (!list.length) return "";
    if (list.length === 1) return list[0];
    if (list.length === 2) return list[0] + " and " + list[1];
    return list.slice(0, -1).join(", ") + " and " + list[list.length - 1];
  }

  function coverageOf(country) {
    return (country && country.coverage) || null;
  }

  function formatPeriod(period) {
    if (!period || !period.start || !period.end) return "";
    return t("period_note", { start: formatYearMonth(period.start), end: formatYearMonth(period.end) });
  }

  function polar(cx, cy, r, deg) {
    const rad = (deg * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function piePath(cx, cy, r, startDeg, sweepDeg) {
    if (sweepDeg >= 360 - 1e-9) {
      return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
    }
    const endDeg = startDeg + sweepDeg;
    const s = polar(cx, cy, r, startDeg);
    const e = polar(cx, cy, r, endDeg);
    const large = sweepDeg > 180 ? 1 : 0;
    return `M ${cx} ${cy} L ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y} Z`;
  }

  function renderPie(title, subtitle, pack, ariaLabel) {
    if (!pack) return "";
    const cx = 120, cy = 120, r = 100;
    let angle = 0;
    const paths = pack.slices.map(s => {
      const sweep = (s.pct / 100) * 360;
      const d = piePath(cx, cy, r, angle, sweep);
      angle += sweep;
      return `<path d="${esc(d)}" fill="${esc(s.color || "#9aa0a6")}"></path>`;
    }).join("");
    const legend = pack.slices.map(s => {
      const color = (s.color || "#9aa0a6").toLowerCase();
      const swatchBorder = (color === "#ffffff" || color === "#fff") ? " rc-swatch-white" : "";
      return `<li><span class="rc-swatch${swatchBorder}" style="background:${esc(s.color || "#9aa0a6")}"></span>` +
        `<span>${esc(themeLabel(s.id))} ${esc(fmtCount(s.count))} (${esc(fmtPct(s.pct))})</span></li>`;
    }).join("");
    return `<figure class="rc-pie">
      <figcaption class="rc-pie-sub">${esc(title)}</figcaption>
      ${subtitle ? `<p class="rc-pie-n">${esc(subtitle)}</p>` : ""}
      <svg class="rc-pie-svg" viewBox="0 0 240 240" width="240" height="240" role="img" aria-label="${esc(ariaLabel || title)}">
        <circle cx="120" cy="120" r="100.6" fill="none" stroke="#2a2a2a" stroke-width="1.2"></circle>
        ${paths}
      </svg>
      <ul class="rc-legend">${legend}</ul>
    </figure>`;
  }

  function renderBars(pack) {
    if (!pack) return "";
    const max = Math.max(100, ...pack.rows.map(r => r.share));
    const items = pack.rows.map(r => {
      const pct = max ? Math.max(0, (r.share / max) * 100) : 0;
      const color = (r.color || "#9aa0a6").toLowerCase();
      const border = (color === "#ffffff" || color === "#fff") ? " rc-swatch-white" : "";
      return `<li class="rc-bar-item">
        <div class="rc-bar-label">${esc(exampleLabel(r.id))}</div>
        <div class="rc-bar-row">
          <span class="rc-bar-track"><span class="rc-bar" style="width:${pct}%;background:${esc(r.color || "#9aa0a6")}"></span></span>
          <span class="rc-bar-n">${esc(fmtPct(r.share))}</span>
          <span class="rc-bar-count">${esc(fmtCount(r.count))}</span>
        </div>
      </li>`;
    }).join("");
    return `<ul class="rc-bars" aria-label="${esc(t("opinion_examples_h"))}">${items}</ul>`;
  }

  function renderSwitcher(country) {
    const list = countries(data);
    const buttons = list.map(c => {
      const on = c.id === country.id;
      return `<button type="button" data-country="${esc(c.id)}" aria-pressed="${on ? "true" : "false"}">${esc(countryLabel(c))}</button>`;
    }).join("");
    return `<div class="rc-switcher-wrap">
      <div class="rc-switcher" role="group" aria-label="${esc(t("countries_label"))}">${buttons}</div>
    </div>`;
  }

  function renderCoverage(country) {
    const cov = coverageOf(country);
    if (!cov) return "";
    const parts = [];
    if (cov.label) {
      parts.push(`<p class="rc-coverage-label" role="status">${esc(cov.label)}${enOnlyBadge()}</p>`);
    }
    const fileDates = (cov.date_start && cov.date_end)
      ? t("date_range_file", { start: formatDay(cov.date_start), end: formatDay(cov.date_end) })
      : "";
    const window = formatPeriod(periodOf(country));
    if (fileDates || window) {
      parts.push(`<p class="rc-desc">${esc([fileDates, window].filter(Boolean).join(" "))}</p>`);
    }
    const newsN = numericN(country.news);
    const opinionN = numericN(country.opinion);
    const counts = [];
    if (newsN != null) counts.push(t("n_news", { n: fmtCount(newsN) }));
    if (opinionN != null) counts.push(t("n_opinion", { n: fmtCount(opinionN) }));
    if (counts.length === 2) {
      parts.push(`<p class="rc-desc">${esc(t("n_summary", { news: counts[0], opinion: counts[1] }))}</p>`);
    } else if (counts.length === 1) {
      parts.push(`<p class="rc-desc">${esc(counts[0])}</p>`);
    }
    if (Array.isArray(cov.outlets) && cov.outlets.length) {
      let outlets = t("coverage_outlets", { list: formatList(cov.outlets) });
      if (cov.show_outlet_comparisons === false) {
        outlets += " " + t("coverage_no_outlet_compare");
      }
      parts.push(`<p class="rc-desc">${esc(outlets)}</p>`);
    }
    if (!parts.length) return "";
    return `<section class="rc-coverage" aria-label="${esc(cov.label || t("method_h"))}">${parts.join("")}</section>`;
  }

  function renderEmpty(country) {
    const period = formatPeriod(periodOf(country));
    const bodyKey = country.status === "pending" ? "pending_body" : "in_progress_body";
    return `<section class="rc-empty" aria-labelledby="rc-empty-h">
      <h3 class="rc-h" id="rc-empty-h">${esc(t("in_progress"))}</h3>
      <p class="rc-desc">${esc(t(bodyKey))}</p>
      ${period ? `<p class="rc-desc">${esc(period)}</p>` : ""}
    </section>`;
  }

  function renderCharts(country) {
    const news = themeSlices(data, country, "news");
    const opinionThemes = themeSlices(data, country, "opinion");
    const examples = exampleRows(data, country);
    if (!news && !opinionThemes && !examples) return renderEmpty(country);

    let pies = "";
    if (news) {
      pies += renderPie(
        t("news_h"),
        t("n_news", { n: fmtCount(news.n) }),
        news,
        t("news_h")
      );
    }
    if (opinionThemes) {
      pies += renderPie(
        t("opinion_themes_h"),
        t("n_opinion", { n: fmtCount(opinionThemes.n) }),
        opinionThemes,
        t("opinion_themes_h")
      );
    }

    const pieBlock = pies
      ? `<section class="rc-charts" aria-labelledby="rc-chart-title">
          <h3 id="rc-chart-title" class="rc-chart-title">${esc(t("themes_h"))}</h3>
          <p class="rc-chart-lead">${esc(t("themes_desc"))}</p>
          <div class="rc-pies">${pies}</div>
        </section>`
      : "";

    const exampleBlock = examples
      ? `<section class="rc-section rc-examples" aria-labelledby="rc-examples-h">
          <h3 class="rc-h" id="rc-examples-h">${esc(t("opinion_examples_h"))}</h3>
          <p class="rc-desc">${esc(t((coverageOf(country) && coverageOf(country).examples_are_defended_or_cited) ? "opinion_examples_desc_defended_or_cited" : "opinion_examples_desc"))}</p>
          <p class="rc-desc">${esc(t("n_opinion", { n: fmtCount(examples.n) }))}</p>
          ${renderBars(examples)}
        </section>`
      : "";

    return pieBlock + exampleBlock;
  }

  function methodNote(country) {
    const cov = coverageOf(country);
    if (!cov) return "";
    const methods = cov.coding_methods || {};
    const hand = Number(methods.hand || 0);
    const rule = Number(methods.rule_v1 || 0);
    if (hand > 0) {
      return " " + t("method_mixed", {
        method: cov.method || "rule_v1",
        rule_n: fmtCount(rule),
        hand_n: fmtCount(hand)
      });
    }
    if (cov.method && !cov.hand_checked) {
      return " " + t("method_machine", { method: cov.method });
    }
    return "";
  }

  function renderFrame(country) {
    const block = frameBlock(country);
    if (!block) return "";
    const n = numericN(block);
    const newsN = (block.news == null || block.news === "") ? null : Number(block.news);
    const opinionN = (block.opinion == null || block.opinion === "") ? null : Number(block.opinion);
    const counts = [t("frame_n", { n: fmtCount(n) })];
    if (newsN != null && isFinite(newsN)) counts.push(t("frame_news", { n: fmtCount(newsN) }));
    if (opinionN != null && isFinite(opinionN)) counts.push(t("frame_opinion", { n: fmtCount(opinionN) }));
    const countLine = counts.length === 3
      ? t("frame_summary", { total: counts[0], news: counts[1], opinion: counts[2] })
      : counts.join("; ") + ".";
    let voiceLine = "";
    const authorN = (block.author_voice == null || block.author_voice === "") ? null : Number(block.author_voice);
    const quotedN = (block.quoted_source == null || block.quoted_source === "") ? null : Number(block.quoted_source);
    if (authorN != null && isFinite(authorN) && quotedN != null && isFinite(quotedN)) {
      voiceLine = `<p class="rc-desc">${esc(t("frame_voice_summary", {
        author: t("frame_author_voice", { n: fmtCount(authorN) }),
        quoted: t("frame_quoted_source", { n: fmtCount(quotedN) })
      }))}</p>`;
    }
    const caveat = block.opinion_not_hand_checked
      ? `<p class="rc-desc rc-frame-caveat" role="note">${esc(t("frame_caveat"))}${enOnlyBadge()}</p>`
      : "";
    return `<section class="rc-section rc-frame" aria-labelledby="rc-frame-h">
      <h3 class="rc-h" id="rc-frame-h">${esc(t("frame_h"))}</h3>
      <p class="rc-desc">${esc(t("frame_desc"))}</p>
      <p class="rc-desc">${esc(countLine)}</p>
      ${voiceLine}
      ${caveat}
    </section>`;
  }

  function currentCountry() {
    return countryFromHash(data, location.hash);
  }

  function render() {
    if (!data) return;
    const country = currentCountry();
    if (!country) {
      view.innerHTML = `<div class="rc-inner"><p class="pending-note">${esc(t("load_error"))}</p></div>`;
      return;
    }
    currentId = country.id;
    const badge = isDraft(data, country)
      ? `<span class="badge rc-badge">${esc(t("badge_draft"))}</span>`
      : "";
    const charts = hasCounts(country) ? renderCharts(country) : renderEmpty(country);
    view.innerHTML = `<div class="rc-inner">
      <div class="ex-head"><h2 id="rc-title">${esc(t("title"))}</h2>${badge}</div>
      <p class="ex-lede">${esc(t("lede"))}</p>
      <p class="rc-draft-note" role="note">${esc(t("draft_note"))}</p>
      ${renderSwitcher(country)}
      ${hasCounts(country) ? renderCoverage(country) : ""}
      ${charts}
      ${hasCounts(country) ? renderFrame(country) : ""}
      <section class="rc-section" aria-labelledby="rc-method-h">
        <h3 class="rc-h" id="rc-method-h">${esc(t("method_h"))}</h3>
        <p class="rc-desc">${esc(t("method_desc"))}${methodNote(country)}${enOnlyBadge()}</p>
        <p class="rc-desc">${esc(t("pool_note"))}</p>
      </section>
    </div>`;
    if (window.refreshTermTips) window.refreshTermTips();
  }

  function go(countryId) {
    if (!data) return;
    const country = byId(countries(data), countryId) || currentCountry();
    const next = hashForCountry(data, country);
    if (location.hash !== next) history.pushState(null, "", next);
    render();
  }

  view.addEventListener("click", e => {
    const btn = e.target.closest("button[data-country]");
    if (btn) go(btn.getAttribute("data-country"));
  });

  function onHash() {
    if (!data) return;
    if (!/^#media\/racism-concepts(?:\/|$)/.test(location.hash || "#")) return;
    const next = currentCountry();
    if ((next && next.id) === currentId) return;
    render();
  }
  window.addEventListener("hashchange", onHash);
  window.addEventListener("popstate", onHash);

  function load() {
    if (data) return render();
    if (loading) return;
    view.innerHTML = `<div class="rc-inner"><p class="ex-lede">${esc(t("loading"))}</p></div>`;
    loading = fetch(DATA_URL)
      .then(r => { if (!r.ok) throw new Error(DATA_URL + ": HTTP " + r.status); return r.json(); })
      .then(json => { data = json; render(); syncRacismMap(); })
      .catch(err => {
        console.error(err);
        loading = null;
        view.innerHTML = `<div class="rc-inner"><p class="pending-note">${esc(t("load_error"))}</p></div>`;
      });
  }

  function fmtSharePct(share) {
    if (share == null || !isFinite(Number(share))) return "—";
    const pct = Number(share) * 100;
    const digits = (pct > 0 && pct < 0.1) ? 3 : 1;
    return grouped(roundTo(pct, digits), {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    }) + "%";
  }

  function racismColorFor(iso) {
    return racismCountryState(data, iso).color;
  }

  window.racismColorFor = racismColorFor;
  window.racismPendingColor = function () { return RACISM_PENDING_COLOR; };
  window.racismCodedIsos = function () { return data ? racismCodedIsos(data) : []; };
  window.racismCountryState = function (iso) { return racismCountryState(data, iso); };

  window.racismTooltipHtml = function (iso, display) {
    const st = racismCountryState(data, iso);
    const name = esc(display || iso);
    if (st.status !== "coded" || !st.metric) {
      return `<div class="tt-title">${name}</div><div class="tt-sub">${esc(t("tt_pending"))}</div>`;
    }
    const m = st.metric;
    const line = t("tt_share", {
      pct: fmtSharePct(m.share),
      count: fmtCount(m.count),
      n: fmtCount(m.total)
    });
    const note = m.provisional ? ` <span class="tt-sub">${esc(t("map_h_note"))}</span>` : "";
    return `<div class="tt-title">${name}</div><div class="tt-sub"><span class="swatch" style="background:${st.color}"></span>${esc(line)}</div>${note}`;
  };

  window.renderRacismLegend = function () {
    const el = document.getElementById("legend");
    if (!el || !document.body.classList.contains("racism-concepts-active")) return;
    const low = racismColorForShare(0);
    const high = racismColorForShare(RACISM_SCALE_MAX);
    const hTitle = document.getElementById("racism-map-h-title");
    const hNote = document.getElementById("racism-map-h-note");
    if (hTitle) hTitle.textContent = t("map_h");
    if (hNote) hNote.textContent = t("map_h_note");
    const thermo = (typeof window.mediaThermometerHtml === "function")
      ? window.mediaThermometerHtml({
          title: t("thermometer_title"),
          draft: true,
          notMeasured: true,
          notMeasuredText: t("thermometer_not_measured")
        })
      : `<div class="legend-title">${esc(t("thermometer_title"))} <span class="badge mv-badge mv-badge-draft">${esc(t("badge_draft"))}</span></div>
         <div class="legend-scale"><span class="ex-small">${esc(window.t ? window.t("media.legend_minus") : "Antinonwhite lean")}</span>
         <span class="legend-scale-bar" aria-hidden="true"><span class="legend-scale-purple term-def" tabindex="0" role="button" data-tip="media.bias_antinonwhite_tip"></span></span>
         <span class="ex-small">${esc(window.t ? window.t("media.legend_plus") : "Antiwhite lean")}</span></div>
         <div class="legend-note">${esc(t("thermometer_not_measured"))}</div>`;
    el.innerHTML =
      thermo +
      `<div class="legend-title" style="margin-top:10px">${esc(t("legend_title"))}` +
      ` <span class="rc-map-prov">${esc(t("map_h_note"))}</span></div>` +
      `<div class="legend-items">` +
      `<span class="legend-item"><span class="swatch" style="background:${RACISM_PENDING_COLOR}; box-shadow: inset 0 0 0 1px #d5d8da"></span>${esc(t("legend_pending"))}</span>` +
      `<span class="legend-item rc-map-scale">` +
      `<span class="rc-map-bar" style="background:linear-gradient(90deg, ${low}, ${high})"></span>` +
      `<span class="rc-map-scale-ends"><span>${esc(t("legend_low"))}</span><span>${esc(t("legend_high"))}</span></span>` +
      `</span></div>`;
  };

  window.renderRacismCountry = function (iso, display) {
    const title = document.getElementById("panel-title");
    const content = document.getElementById("panel-content");
    const panel = document.getElementById("panel");
    if (!title || !content) return;
    const st = racismCountryState(data, iso);
    title.textContent = display || iso;
    if (st.status === "coded" && st.metric) {
      const line = t("tt_share", {
        pct: fmtSharePct(st.metric.share),
        count: fmtCount(st.metric.count),
        n: fmtCount(st.metric.total)
      });
      const note = st.provisional
        ? `<p class="hint"><em>${esc(t("map_h_note"))}</em></p>`
        : "";
      content.innerHTML =
        `<div class="badge"><span class="swatch" style="background:${st.color}"></span>${esc(line)}</div>${note}`;
      if (data) go(iso);
    } else {
      content.innerHTML =
        `<p>${esc(t("tt_pending"))}</p><p class="hint">${esc(t("panel_pending_body"))}</p>`;
    }
    if (panel && window.matchMedia && window.matchMedia("(max-width: 700px)").matches) {
      panel.classList.add("open");
    }
  };

  window.clearRacismCountry = function () {
    const title = document.getElementById("panel-title");
    const content = document.getElementById("panel-content");
    if (title) title.textContent = window.t ? window.t("panel.select_country") : "Select a country";
    if (content) content.innerHTML = "";
  };

  function syncRacismMap() {
    if (!document.body.classList.contains("racism-concepts-active")) return;
    if (window.HarmMap && typeof window.HarmMap.setMode === "function") {
      window.HarmMap.setMode("racism");
    } else if (typeof window.renderRacismLegend === "function") {
      window.renderRacismLegend();
    }
    if (window.HarmMap && typeof window.HarmMap.resize === "function") {
      requestAnimationFrame(function () {
        window.HarmMap.resize();
        window.dispatchEvent(new Event("resize"));
      });
    }
  }

  window.renderRacismConceptsView = function () {
    if (data && !view.hidden) render();
    else if (!view.hidden) load();
    if (data) syncRacismMap();
  };

  const ready = window.I18N_READY || Promise.resolve();
  ready.then(() => {
    if (view && !view.hidden) load();
  });
})(typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : this);
