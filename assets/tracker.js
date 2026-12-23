/* Britain Elects tracker template.
 *
 * A page holds <main id="tracker"></main> and a <script type="application/json" id="tracker-config">
 * with its editorial settings (headline, labels, ranges). The data comes from benma: page.json
 * (index) and page-<group>.json (one per group), written nightly by pipeline/export_page.py.
 * Colours, party names and type come from the style guide's be.js (window.BE).
 *
 * Types: "vi" (party voting intention), "leader" (positive / negative views of one person,
 * with an optional comparison with predecessors by day in office) and "leaders" (several leaders
 * ranked side by side, read from the combined export in benma's site/leaders/).
 *
 * Chart heights are set in site.css (.tr-plot and .tr-plot.cmp); the charts draw to whatever height
 * the CSS gives them.
 *
 * What a page displays is set by "show" in its config, e.g. "show": { "groups": false, "cards": false }.
 * Everything is on unless switched off:
 *   groups       the "among" dropdown. false = the default group only; a list of group ids = only those.
 *                It also hides itself when a tracker has just one group.
 *   cards        the boxes above the chart
 *   changes      the change figures in the boxes
 *   uncertainty  the shaded range around each line
 *   polls        the dots for individual polls
 *   ranges       the time-range buttons (the chart stays on defaultRange)
 *   articles     the Substack stories at the foot
 * Off unless switched on:
 *   table        a table of the latest polls under the chart (true, or how many to list at first; 10 if true)
 * The "leaders" page takes groups, cards, ranges and articles. The lead chart, comparison and "asked as"
 * dropdown appear only when the config has a "lead", "compare" or "askedAs" block.
 *
 * "axis" sets the vertical axis of the main chart. Leave it out to start at zero, "fit" to close in on the
 * lines and polls, or give the ends yourself, e.g. [30, 60].
 */
(function () {
  'use strict';
  var BE = window.BE;
  var CFG = JSON.parse(document.getElementById('tracker-config').textContent);
  var ROOT_EL = document.getElementById('tracker');
  var DATA = (CFG.dataBase || 'https://raw.githubusercontent.com/glasgow46239/benma/main/') ;
  var params0 = new URLSearchParams(location.search);
  var ASKED = (CFG.askedAs || []).filter(function (a) { return a.id === params0.get('asked'); })[0] || (CFG.askedAs || [])[0];
  var TRACKER_URL = DATA + (CFG.source || ('trackers/' + (ASKED ? ASKED.tracker : CFG.tracker) + '/data/'));
  var ARTICLES_URL = DATA + 'site/articles.json';
  var CHART_H = 480, CMP_H = 420;
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var INK = BE.neutral('ink'), MUTED = BE.neutral('inkMuted'), GRID = BE.neutral('grid'), BASE = BE.neutral('baseline'), HALO = BE.neutral('halo');
  var MINUS = '−';

  /* ---------- what this page displays (see the top of this file) ------------------------ */
  var SHOW = { groups: true, cards: true, changes: true, uncertainty: true, polls: true, ranges: true, articles: true, table: false };
  Object.keys(CFG.show || {}).forEach(function (k) {
    if (k in SHOW) SHOW[k] = CFG.show[k]; else console.warn('tracker-config: unknown "show" setting "' + k + '"');
  });
  /* the groups this page offers: all, a chosen few, or just the default one */
  function offered(groups) {
    var home = CFG.defaultGroup || 'overall';
    var keep = Array.isArray(SHOW.groups) ? SHOW.groups : SHOW.groups ? null : [home];
    var out = keep ? groups.filter(function (g) { return keep.indexOf(g.id) >= 0; }) : groups;
    return out.length ? out : groups.slice(0, 1);
  }
  /* once the data is in: a dropdown with one choice is no use, so take it away */
  function trimGroups(root, groups) {
    if (groups.length > 1) return;
    root.querySelectorAll('[data-group-control]').forEach(function (el) { el.hidden = true; });
    var box = root.querySelector('.tr-controls');
    if (box && !box.querySelector(':scope > :not([hidden])')) box.hidden = true;
  }
  function groupControl(icon) {
    return SHOW.groups === false ? '' : '<label for="tr-group" data-group-control>' + esc(CFG.among) + '</label><div class="tr-select" data-group-control><select id="tr-group" data-r="select"></select>' + icon + '</div>';
  }
  function latestLine(day) { return 'Latest data: ' + longDate(day); }
  var ARTICLES_HTML = !SHOW.articles ? '' : '<section class="tr-section arts-sec" aria-labelledby="arts-h" data-r="artsec" hidden><div class="arts-head"><h2 id="arts-h">From Britain Elects</h2><a href="https://britainelects.substack.com">All articles on Substack</a></div><div class="arts" data-r="arts"></div></section>';
  function rangesHTML() { return SHOW.ranges ? '<div class="tr-seg" role="group" aria-label="Time range" data-r="ranges"></div>' : ''; }

  /* ---------- helpers ------------------------------------------------------------------ */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function dayOf(y, m, d) { return Math.round(Date.UTC(y, m, d) / 864e5); }
  function isoDay(s) { var p = s.split('-'); return dayOf(+p[0], +p[1] - 1, +p[2]); }
  function parts(day) { var x = new Date(day * 864e5); return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() }; }
  function longDate(day) { var p = parts(day); return p.d + ' ' + MONTH[p.m] + ' ' + p.y; }
  function shortDate(day) { var p = parts(day); return p.d + ' ' + MON[p.m] + ' ' + p.y; }
  function signed(v) { return Math.abs(v) < 0.05 ? '0.0' : (v > 0 ? '+' : MINUS) + Math.abs(v).toFixed(1); }
  /* the cards show the bare change; the 'Latest data' line says what it is measured against */
  function change(c) { return Math.abs(c) < 0.05 ? '+0.0' : signed(c); }
  function f1(n) { return n.toFixed(1); }
  /* a Britain Predicts-style tile: figure, change, rule, label */
  function card(fill, num, unit, chg, label) {
    return '<div class="tr-card" style="--fill:' + fill + ';--on:' + window.BE_SITE.on(fill) + '"><div class="num">' + num + (unit ? '<small>' + unit + '</small>' : '') + '</div>' +
      (SHOW.changes ? '<div class="chg">' + chg + '</div>' : '') + '<div class="rule"></div><div class="nm">' + esc(label) + '</div></div>';
  }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function pathOf(pts) { var o = ''; for (var i = 0; i < pts.length; i++) o += (i ? 'L' : 'M') + pts[i][0].toFixed(1) + ',' + pts[i][1].toFixed(1); return o; }
  function getJSON(url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
  function spread(items, gap, lo, hi) {
    var s = items.slice().sort(function (a, b) { return a.y0 - b.y0; }), i;
    s.forEach(function (it) { it.y = Math.max(lo, it.y0); });
    for (i = 1; i < s.length; i++) if (s[i].y < s[i - 1].y + gap) s[i].y = s[i - 1].y + gap;
    if (s.length && s[s.length - 1].y > hi) {
      s[s.length - 1].y = hi;
      for (i = s.length - 2; i >= 0; i--) if (s[i].y > s[i + 1].y - gap) s[i].y = s[i + 1].y - gap;
    }
  }

  /* Series styling: parties come from the style guide; leader pages use the positive / negative pair. */
  var SIGNAL_NAMES = { Positive: ['Positive', 'Pos'], Negative: ['Negative', 'Neg'] };
  function series(k) {
    // a page can name and colour series that aren't parties (Yes / No, Remain / Leave)
    if (CFG.series && CFG.series[k]) { var o = CFG.series[k]; return { name: o.name, the: o.the || o.name, short: o.short || o.name, fill: o.fill, ink: o.ink || o.fill }; }
    if (SIGNAL_NAMES[k]) return { name: SIGNAL_NAMES[k][0], the: SIGNAL_NAMES[k][0].toLowerCase(), short: SIGNAL_NAMES[k][1], fill: BE.signal(k, 'fill'), ink: BE.signal(k, 'text') };
    if (k === 'Oth') k = 'oth';
    return { name: BE.name(k, 'general'), the: BE.name(k, 'analysis'), short: BE.name(k, 'short'), fill: BE.fill(k) || '#A9ACA8', ink: BE.text(k) || INK };
  }

  function decodeGroup(raw) {
    Object.keys(raw).forEach(function (p) {
      var P = raw[p];
      P.segs = P.segs.map(function (s) {
        var ds = [s.d0]; s.dd.forEach(function (d) { ds.push(ds[ds.length - 1] + d); });
        return { ds: ds, m: s.m.map(function (v) { return v / 10; }), lo: s.lo.map(function (v, i) { return (s.m[i] - v) / 10; }), hi: s.hi.map(function (v, i) { return (s.m[i] + v) / 10; }), first: s.d0, last: ds[ds.length - 1] };
      });
      P.polls = P.polls.map(function (q) { return [q[0], q[1] / 10]; });
    });
    return raw;
  }
  function valAt(P, day) {
    for (var k = P.segs.length - 1; k >= 0; k--) {
      var s = P.segs[k];
      if (day >= s.first && day <= s.last) {
        var lo = 0, hi = s.ds.length - 1;
        while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (s.ds[mid] <= day) lo = mid; else hi = mid; }
        var span = s.ds[hi] - s.ds[lo], u = span ? (day - s.ds[lo]) / span : 0;
        return s.m[lo] + (s.m[hi] - s.m[lo]) * u;
      }
    }
    return null;
  }

  function plotHeight(el, fallback) { var h = Math.round(el.getBoundingClientRect().height); return h > 100 ? h : fallback; }
  /* Hover marker: white centre, coloured ring, white halo (as on the line ends elsewhere) */
  function ring(x, y, colour, r) {
    r = r || 5;
    return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (r + 3) + '" fill="' + HALO + '"/>' +
      '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + r + '" fill="' + HALO + '" stroke="' + colour + '" stroke-width="' + (r * 0.6).toFixed(1) + '"/>';
  }

  if (CFG.type === 'leaders') { leadersPage(); return; }

  /* ---------- skeleton ------------------------------------------------------------------ */
  var isLeader = CFG.type === 'leader';
  var chev = '<svg aria-hidden="true" viewBox="0 0 10 14"><path d="M1 5.5 5 1.5 9 5.5M1 8.5 5 12.5 9 8.5" fill="none" stroke="' + INK + '" stroke-width="1.6"/></svg>';
  ROOT_EL.className = 'tr wrap';
  var controls = !CFG.askedAs && SHOW.groups === false ? '' : '<div class="tr-controls">' +
      (CFG.askedAs ? '<label for="tr-asked">' + esc(CFG.askedLabel || 'Asked as') + '</label><div class="tr-select"><select id="tr-asked" data-r="asked">' +
        CFG.askedAs.map(function (a) { return '<option value="' + esc(a.id) + '"' + (a === ASKED ? ' selected' : '') + '>' + esc(a.label) + '</option>'; }).join('') +
        '</select>' + chev + '</div>' : '') +
      groupControl(chev) + '</div>';
  ROOT_EL.innerHTML =
    '<section class="tr-head">' +
      '<div class="tr-meta" data-r="updated">&nbsp;</div>' +
      '<h1 class="tr-title" data-r="title">' + esc(CFG.headline || '') + '</h1>' +
      '<p class="tr-dek" data-r="dek">&nbsp;</p>' +
      (CFG.lead ? '' : controls) +
    '</section>' +
    (CFG.lead ? leadSkeleton() + '<section class="tr-sub"><h2>' + esc(CFG.mainTitle || '') + '</h2>' + controls + '</section>' : '') +
    (!SHOW.cards && !CFG.seeAlso ? '' : '<section class="tr-cards"' + (SHOW.cards ? ' aria-label="Latest figures"' : '') + '>' +
      (SHOW.cards ? '<div class="tr-asof" data-r="asof">&nbsp;</div><div class="tr-card-grid' + (isLeader ? ' n3' : '') + '" data-r="cards"></div>' : '') +
      (isLeader && SHOW.cards ? '<div class="tr-rest" data-r="rest"></div>' : '') +
      (CFG.seeAlso ? '<p class="tr-see"><a href="' + esc(CFG.seeAlso.href) + '">' + esc(CFG.seeAlso.label) + ' →</a></p>' : '') + '</section>') +
    '<section class="tr-chart' + (SHOW.cards ? '' : ' no-cards') + '" aria-label="Trend chart">' +
      '<div class="tr-plot" data-r="plot" role="img" aria-label="Chart"><div class="tr-status">Loading polling data…</div></div>' +
      '<div class="tr-under"><div class="tr-key">' +
        '<span><i style="width:20px;height:2.5px;background:' + INK + '"></i>Average</span>' +
        (SHOW.uncertainty ? '<span><i style="width:20px;height:10px;background:#DDDDDD"></i>Range of uncertainty</span>' : '') +
        (SHOW.polls ? '<span><i style="width:6px;height:6px;border-radius:50%;background:#A9ACA8"></i>Individual poll</span>' : '') +
      '</div>' + rangesHTML() + '</div>' +
      '<div class="tr-note" data-r="note"></div><div class="tr-source">Source: Britain Elects poll aggregate.</div>' +
    '</section>' +
    (SHOW.table ? tableSkeleton() : '') +
    (isLeader && CFG.compare ? compareSkeleton() : '') +
    ARTICLES_HTML;

  function leadSkeleton() {
    var L = CFG.lead;
    return '<section class="tr-lead" aria-labelledby="lead-h"><header class="tr-lead-head"><h2 id="lead-h">' + esc(L.title) + '</h2>' +
      '<div class="tr-key">' + L.series.map(function (x) {
        return '<span><svg width="28" height="8" aria-hidden="true"><line x1="0" x2="28" y1="4" y2="4" stroke="' + INK + '" stroke-width="2.5"' + (x.dash ? ' stroke-dasharray="6 4"' : '') + '/></svg>' + esc(x.label) + '</span>';
      }).join('') + '</div></header>' +
      '<div class="tr-plot lead" data-r="lplot" role="img" aria-label="Chart of the lead"><div class="tr-status">Loading polling data…</div></div>' +
      '<div class="tr-note">' + esc(L.note || '') + '</div></section>';
  }
  function tableSkeleton() {
    return '<section class="tr-polls" aria-labelledby="polls-h" data-r="pollsec" hidden><h2 id="polls-h">Latest polls</h2>' +
      '<table><thead data-r="phead"></thead><tbody data-r="pbody"></tbody></table>' +
      '<div class="tr-more"><button type="button" data-r="pmore" hidden></button></div>' +
      '<p class="tr-note">Dates are the middle of the fieldwork.</p></section>';
  }
  function compareSkeleton() {
    return '<section class="tr-section" aria-labelledby="cmp-h"><header><h2 id="cmp-h">' + esc(CFG.compare.title) + '</h2><p>' + esc(CFG.compare.dek) + '</p></header>' +
      '<div class="cmp-body"><div class="cmp-chart"><div class="tr-plot cmp" data-r="cplot" role="img" aria-label="Comparison chart"></div>' +
      '<div class="tr-seg-wrap"><div class="tr-seg" role="group" aria-label="Compare over" data-r="cranges"></div></div></div>' +
      '<div class="cmp-table"><h3 data-r="ctitle"></h3><div class="cmp-row cmp-th"><span></span><span>' + esc(CFG.compare.whoLabel || 'Prime minister') + '</span><span>Net</span><span>Pos</span><span>Neg</span></div>' +
      '<div class="cmp-rows" data-r="crows"></div><p class="cmp-foot">' + esc(CFG.compare.foot || '') + '</p></div></div></section>';
  }
  var R = {};
  ROOT_EL.querySelectorAll('[data-r]').forEach(function (el) { R[el.getAttribute('data-r')] = el; });

  /* ---------- state ------------------------------------------------------------------- */
  var params = new URLSearchParams(location.search);
  var S = {
    index: null, groups: {}, group: params.get('group') || CFG.defaultGroup || 'overall',
    range: CFG.defaultRange != null ? CFG.defaultRange : CFG.ranges.length - 1, hover: null, width: 0,
    cmpRange: CFG.compare ? (CFG.compare.defaultRange || 0) : 0, cmpHover: null, cmpWidth: 0, focus: null, pinned: null
  };

  /* ---------- top: headline, dek, cards (always the latest data) ---------------------- */
  /* ' among over-65s', or nothing on a page that only ever shows one group */
  function amongText(g) { return S.index.groups.length > 1 ? ' among ' + g.short : ''; }
  function groupMeta() { return S.index.groups.filter(function (g) { return g.id === S.group; })[0] || S.index.groups[0]; }

  function renderTop() {
    var g = groupMeta(), days = S.index.changeDays || 60;
    var changes = SHOW.cards && SHOW.changes;
    // the date leads the page. Where a lead chart comes first, that chart sets it (loadLead) and the boxes keep their own
    if (!CFG.lead) R.updated.textContent = latestLine(g.end);
    if (R.asof) R.asof.textContent = CFG.lead ? 'Latest data, ' + longDate(g.end) + (changes ? ' \u00b7 changes on ' + days + ' days ago' : '')
      : changes ? 'Changes on ' + days + ' days ago' : 'Latest averages';
    var html = '';
    if (!isLeader) {
      var sumNow = 0, sumAgo = 0;
      var cards = g.cards.map(function (p) {
        var st = series(p), now = g.latest[p], ago = g.ago[p];
        sumNow += now; sumAgo += ago;
        return { st: st, v: now, chg: now - ago };
      }).sort(function (a, b) { return b.v - a.v; });
      var top = cards[0], second = cards[1];
      if (g.cards.length === 5 && !CFG.noOthers) cards.push({ st: series('oth'), v: Math.max(0, 100 - sumNow), chg: Math.max(0, 100 - sumNow) - Math.max(0, 100 - sumAgo) });
      cards.forEach(function (c) {
        html += card(c.st.fill, f1(c.v), '%', change(c.chg), c.st.short);
      });
      var gap = Math.round(+f1(top.v) * 10 - +f1(second.v) * 10) / 10;
      R.dek.innerHTML = '<b style="color:' + top.st.ink + '">' + esc(cap(top.st.the)) + '</b> ' + (gap === 0 ? 'and' : 'lead') + ' <b style="color:' + second.st.ink + '">' + esc(second.st.the) + '</b> ' +
        (gap === 0 ? 'are level' : 'by ' + f1(gap) + (gap === 1 ? ' point' : ' points')) + esc(amongText(g)) + '. ' + esc(CFG.dekTail || '') +
        (CFG.method ? ' <a href="' + esc(CFG.method) + '">How this works</a>' : '');
    } else {
      var pos = g.latest.Positive, neg = g.latest.Negative, net = pos - neg, netAgo = g.ago.Positive - g.ago.Negative;
      var P = series('Positive'), N = series('Negative'), hiInk = net >= 0 ? P.ink : N.ink;
      R.title.innerHTML = 'How <span style="color:' + hiInk + '">' + (net >= 0 ? 'popular' : 'unpopular') + '</span> is ' + esc(CFG.person) + '?';
      R.dek.innerHTML = '<b style="color:' + P.ink + '">' + f1(pos) + '%</b> of ' + esc(g.short) + ' have a positive view of ' + esc(CFG.role) + ' and <b style="color:' + N.ink + '">' + f1(neg) + '%</b> a negative one, a net rating of <b style="color:' + hiInk + '">' + signed(net) + '</b>. ' + esc(CFG.dekTail || '') +
        (CFG.method ? ' <a href="' + esc(CFG.method) + '">How this works</a>' : '');
      [['Positive', f1(pos), '%', pos - g.ago.Positive, P.fill], ['Negative', f1(neg), '%', neg - g.ago.Negative, N.fill], ['Net', signed(net), '', net - netAgo, INK]].forEach(function (c) {
        html += card(c[4], c[1], c[2], change(c[3]), c[0]);
      });
      if (R.rest) R.rest.textContent = 'The remaining ' + f1(Math.max(0, 100 - pos - neg)) + '% have no view either way or don’t know.';
    }
    if (R.cards) R.cards.innerHTML = html;
    if (R.cards && !isLeader) {   // the grid fits the number of tiles (5 parties without Others, or a 2-way question)
      var nt = R.cards.children.length;
      R.cards.className = 'tr-card-grid' + (nt <= 3 ? ' n3' : '');
      R.cards.style.setProperty('--n', nt);
    }
    R.note.textContent = (CFG.note || '').replace('{bw}', g.bandwidthDays || '') + (changes ? ' Changes are measured against the average ' + days + ' days before the latest data.' : '') + (CFG.axis && CFG.axis[0] !== 0 ? ' The vertical axis does not start at zero.' : '');
  }

  /* ---------- main chart -------------------------------------------------------------------- */
  var main = null;   // geometry cache for hover
  function rangeStart() { var r = CFG.ranges[S.range]; return r.from ? isoDay(r.from) : r.days ? groupMeta().end - r.days : -1e9; }

  function buildMain() {
    if (!S.index) return;
    var g = groupMeta(), data = S.groups[g.id], W = S.width;
    if (!data || !W) return;
    var narrow = W < 640, H = plotHeight(R.plot, CHART_H), ML = narrow ? 30 : 40, MR = narrow ? 104 : 160, MT = 44, MB = 34;
    var start = Math.max(rangeStart(), g.start), end = g.end, span = end - start, plotW = W - ML - MR;
    function X(d) { return ML + (d - start) / span * plotW; }
    var vmax = 0, raw = {};
    g.lines.forEach(function (p) {
      raw[p] = data[p].segs.map(function (s) {
        var idx = [];
        for (var i = 0; i < s.ds.length; i++) if (s.ds[i] >= start && s.ds[i] <= end) idx.push(i);
        var stride = Math.max(1, Math.ceil(idx.length / (plotW / 2)));
        var keep = idx.filter(function (_, j) { return j % stride === 0 || j === idx.length - 1; });
        keep.forEach(function (i) { vmax = Math.max(vmax, SHOW.uncertainty ? s.hi[i] : s.m[i]); });
        return { s: s, idx: keep };
      }).filter(function (o) { return o.idx.length > 1; });
    });
    var yMin = 0, yMax = Math.max(isLeader ? 40 : 30, Math.ceil((vmax + 4) / 10) * 10);
    if (CFG.axis) { var ax = closeAxis(g, data, raw, start, end); yMin = ax[0]; yMax = ax[1]; }
    var yStep = yMax - yMin <= 30 ? 5 : 10;
    function Y(v) { return MT + (yMax - v) / (yMax - yMin) * (H - MT - MB); }
    var R0 = narrow ? 1.8 : 2.4, svg = '', ov = '';
    for (var v = yMin; v <= yMax; v += yStep) {
      svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + GRID + '"/>';
      ov += '<div class="yl" style="top:' + (Y(v) - 7).toFixed(1) + 'px;width:' + (ML - 6) + 'px">' + (v === yMax ? v + '%' : v) + '</div>';
    }
    var markers = (CFG.markers || []).map(function (m) { return [isoDay(m[0]), m[1], m[2]]; }).filter(function (m) { return m[0] > start + 20 && m[0] < end; });
    var lastX = -1e9;
    markers.forEach(function (m, k) {
      var x = X(m[0]);
      svg += '<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + MT + '" y2="' + (H - MB) + '" stroke="#A9ACA8" stroke-dasharray="3 3"/>';
      if (x - lastX > (narrow ? 44 : 60)) {
        var txt = narrow && m[2] ? m[2] : m[1], right = x - txt.length * 7.5 - 5 < ML;   // no room on the left: label the other side
        if (right && m[2] && markers[k + 1] && X(markers[k + 1][0]) - x < txt.length * 7.5 + 8) txt = m[2];
        ov += '<div class="ml' + (right ? ' right' : '') + '" style="left:' + x.toFixed(1) + 'px;top:' + (MT + 2) + 'px">' + esc(txt) + '</div>';
        lastX = right ? x + txt.length * 7.5 : x;
      }
    });
    var bands = '', dots = '', lines = '';
    g.lines.forEach(function (p) {
      var st = series(p);
      raw[p].forEach(function (o) {
        var up = o.idx.map(function (i) { return [X(o.s.ds[i]), Y(Math.min(yMax, o.s.hi[i]))]; });
        var dn = o.idx.slice().reverse().map(function (i) { return [X(o.s.ds[i]), Y(Math.max(yMin, o.s.lo[i]))]; });
        if (SHOW.uncertainty) bands += '<path d="' + pathOf(up.concat(dn)) + 'Z" fill="' + st.fill + '" fill-opacity="0.15"/>';
        var ln = pathOf(o.idx.map(function (i) { return [X(o.s.ds[i]), Y(o.s.m[i])]; }));
        lines += '<path d="' + ln + '" fill="none" stroke="' + HALO + '" stroke-width="8.5" stroke-linejoin="round" stroke-linecap="round"/>' +
                 '<path d="' + ln + '" fill="none" stroke="' + st.fill + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
      });
      var d = '', r2 = (2 * R0).toFixed(1), rs = R0.toFixed(1);
      if (SHOW.polls) data[p].polls.forEach(function (q) {
        if (q[0] < start || q[0] > end || q[1] > yMax || q[1] < yMin) return;
        d += 'M' + (X(q[0]) - R0).toFixed(1) + ',' + Y(q[1]).toFixed(1) + 'a' + rs + ',' + rs + ' 0 1,0 ' + r2 + ',0a' + rs + ',' + rs + ' 0 1,0 -' + r2 + ',0';
      });
      if (d) dots += '<path d="' + d + '" fill="' + st.fill + '" fill-opacity="' + (isLeader ? 0.3 : 0.26) + '"/>';
    });
    svg += bands + dots + lines;
    svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + (H - MB) + '" y2="' + (H - MB) + '" stroke="' + BASE + '" stroke-width="1.25"/>';
    var xt = xTicks(start, end, plotW, narrow);
    xt.forEach(function (t) {
      var x = X(t[0]).toFixed(1);
      svg += '<line x1="' + x + '" x2="' + x + '" y1="' + (H - MB) + '" y2="' + (H - MB + 6) + '" stroke="' + BASE + '"/>';
      ov += '<div class="xl" style="left:' + x + 'px;top:' + (H - MB + 11) + 'px">' + t[1] + '</div>';
    });
    main = { g: g, data: data, W: W, H: H, ML: ML, MR: MR, MT: MT, MB: MB, start: start, end: end, span: span, plotW: plotW, narrow: narrow, X: X, Y: Y };
    R.plot.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + svg + '</svg><div class="ov">' + ov + '</div>' +
      '<svg class="cursor" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"></svg><div class="ov labels"></div>';
    renderCursor();
  }

  /* the ends of a vertical axis that doesn't start at zero: set in the config, or "fit" for the nearest
     fives around the lines and polls in view (the shaded range is cut off at the ends) */
  function closeAxis(g, data, raw, start, end) {
    if (Array.isArray(CFG.axis)) return CFG.axis;
    var lo = 100, hi = 0;
    function see(v) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    g.lines.forEach(function (p) {
      raw[p].forEach(function (o) { o.idx.forEach(function (i) { see(o.s.m[i]); }); });
      if (SHOW.polls) data[p].polls.forEach(function (q) { if (q[0] >= start && q[0] <= end) see(q[1]); });
    });
    return [Math.max(0, Math.floor((lo - 1) / 5) * 5), Math.min(100, Math.ceil((hi + 1) / 5) * 5)];
  }

  function xTicks(start, end, plotW, narrow) {
    var out = [], years = (end - start) / 365.25;
    if (years > 3) {
      var ppy = plotW / years, every = ppy >= 52 ? 1 : ppy >= 26 ? 2 : 4;
      for (var yr = parts(start).y + 1; dayOf(yr, 0, 1) <= end; yr++) if (yr % every === 0) out.push([dayOf(yr, 0, 1), (every > 1 || narrow) ? "'" + String(yr).slice(2) : String(yr)]);
    } else {
      var p0 = parts(start), months = (end - start) / 30.4, step = months > 20 ? (narrow ? 6 : 3) : months > 10 ? (narrow ? 4 : 2) : 1;
      for (var mi = p0.y * 12 + p0.m + 1; ; mi++) {
        var yy = Math.floor(mi / 12), mm = mi % 12, d = dayOf(yy, mm, 1);
        if (d > end) break;
        if (mm % step === 0) out.push([d, mm === 0 ? String(yy) : MON[mm]]);
      }
    }
    return out;
  }

  function renderCursor() {
    var c = main; if (!c) return;
    var hovering = S.hover !== null;
    var dC = hovering ? Math.max(c.start, Math.min(c.end, Math.round(S.hover))) : c.end;
    var xC = c.X(dC), flip = hovering && xC > c.ML + c.plotW * (c.narrow ? 0.45 : 0.62);
    var labels = [], vals = {};
    c.g.lines.forEach(function (p) {
      var v = valAt(c.data[p], dC); vals[p] = v;
      if (v == null) return;
      var st = series(p);
      labels.push({ st: st, v: v, cy: c.Y(v), y0: c.Y(v) });
    });
    spread(labels, c.narrow ? 26 : 31, c.MT + 12, c.H - c.MB - 12);
    var svg = '<line x1="' + xC.toFixed(1) + '" x2="' + xC.toFixed(1) + '" y1="' + (c.MT - 12) + '" y2="' + (c.H - c.MB) + '" stroke="' + INK + '" stroke-dasharray="2 3"/>';
    var ov = '';
    labels.forEach(function (l) {
      svg += ring(xC, l.cy, l.st.fill);
      ov += '<div class="lab" style="left:' + (flip ? xC - 10 : xC + 10).toFixed(1) + 'px;top:' + l.y.toFixed(1) + 'px;transform:' + (flip ? 'translate(-100%,-50%)' : 'translate(0,-50%)') + ';color:' + l.st.ink + '">' +
        '<b>' + f1(l.v) + '<small>%</small></b><span>' + esc(c.narrow ? l.st.short : l.st.name) + '</span></div>';
    });
    var date = shortDate(dC);
    if (isLeader && vals.Positive != null && vals.Negative != null) date += ' · Net ' + signed(vals.Positive - vals.Negative);
    ov += '<div class="cur" style="left:' + xC.toFixed(1) + 'px;top:' + (c.MT - 32) + 'px;transform:' + ((hovering && !flip) ? 'translateX(-50%)' : 'translateX(-100%)') + '">' + date + '</div>';
    R.plot.querySelector('svg.cursor').innerHTML = svg;
    R.plot.querySelector('.labels').innerHTML = ov;
    R.plot.setAttribute('aria-label', 'Line chart of ' + (isLeader ? 'views of ' + CFG.person : (CFG.chartNoun || 'voting intention')) + amongText(c.g) + '. On ' + longDate(dC) + ': ' +
      labels.map(function (l) { return l.st.name + ' ' + f1(l.v) + '%'; }).join(', ') + '.');
  }

  function renderRanges() {
    if (!R.ranges) return;
    R.ranges.innerHTML = CFG.ranges.map(function (r, i) { return '<button type="button" data-i="' + i + '" aria-pressed="' + (i === S.range) + '">' + esc(r.label) + '</button>'; }).join('');
  }

  /* ---------- latest polls table ------------------------------------------------------------ */
  var PT = { rows: null, first: SHOW.table === true ? 10 : +SHOW.table || 10, all: false };
  /* polls-<group>.json is written by benma beside the group's own file; without it the table stays hidden */
  function loadTable(g) {
    if (!R.pollsec) return;
    var url = TRACKER_URL + 'polls-' + g.id + '.json';
    PT.url = url; PT.all = false;
    getJSON(url).then(function (rows) { if (PT.url === url) { PT.rows = rows; renderTable(g); } })
      .catch(function () { if (PT.url === url) R.pollsec.hidden = true; });
  }
  function renderTable(g) {
    var rows = PT.all ? PT.rows : PT.rows.slice(0, PT.first), cols = isLeader ? ['Positive', 'Negative'] : g.cards;
    var sizes = rows.some(function (r) { return r.n; });
    function size(r) { return r.n ? r.n.toLocaleString('en-GB') : '\u2013'; }
    R.pollsec.hidden = !rows.length;
    R.phead.innerHTML = '<tr><th scope="col">Pollster</th><th scope="col" class="wide">Date</th>' + (sizes ? '<th scope="col" class="wide r">Sample</th>' : '') +
      cols.map(function (p) { var st = series(p); return '<th scope="col" class="r" style="color:' + st.ink + '">' + esc(st.short) + '</th>'; }).join('') +
      '<th scope="col" class="r">' + (isLeader ? 'Net' : 'Lead') + '</th></tr>';
    R.pbody.innerHTML = rows.map(function (r) {
      var vals = cols.map(function (p) { return { p: p, v: r.v[p] == null ? null : r.v[p] / 10 }; });
      var seen = vals.filter(function (x) { return x.v != null; }).sort(function (a, b) { return b.v - a.v; }), last = '\u2013', ink = INK;
      if (isLeader && seen.length === 2) { var net = (r.v.Positive - r.v.Negative) / 10; last = signed(net); ink = series(net >= 0 ? 'Positive' : 'Negative').ink; }
      else if (seen.length > 1) {
        var gap = Math.round(seen[0].v * 10 - seen[1].v * 10) / 10;
        last = gap === 0 ? 'Tie' : esc(series(seen[0].p).short) + ' +' + num(gap);
        if (gap) ink = series(seen[0].p).ink;
      }
      return '<tr><th scope="row">' + esc(r.who) + '<small>' + shortDate(r.d) + (r.n && cols.length < 4 ? ' <span>\u00b7 ' + size(r) + ' people</span>' : '') + '</small></th><td class="wide">' + shortDate(r.d) + '</td>' +
        (sizes ? '<td class="wide r f">' + size(r) + '</td>' : '') +
        vals.map(function (x) { return '<td class="r f">' + (x.v == null ? '\u2013' : num(x.v)) + '</td>'; }).join('') +
        '<td class="r lead" style="color:' + ink + '">' + last + '</td></tr>';
    }).join('');
    R.pmore.hidden = PT.rows.length <= PT.first;
    R.pmore.textContent = PT.all ? 'Show fewer' : 'Show the last ' + PT.rows.length + ' polls';
  }
  function num(v) { return v % 1 ? v.toFixed(1) : String(v); }   // as published: 44, or 28.8

  /* ---------- leader comparison ------------------------------------------------------------ */
  var cmp = null;
  function cmpDays() { return CFG.compare.ranges[S.cmpRange].days; }
  function leaderAt(L, d) {
    if (d < L.first || d > L.last) return null;
    var i = d - L.first; if (L.netv[i] == null) return null;
    return { pos: L.posv[i], neg: L.negv[i], net: L.netv[i] };
  }
  function buildCompare() {
    var W = S.cmpWidth, L0 = S.index.compare; if (!W || !L0) return;
    var maxDay = cmpDays(), lit = S.focus || S.pinned || '';
    var narrow = W < 520, H = plotHeight(R.cplot, CMP_H), ML = 36, MR = narrow ? 64 : 78, MT = 34, MB = 46, plotW = W - ML - MR;
    function X(d) { return ML + d / maxDay * plotW; }
    var lo = 0, hi = 0;
    L0.forEach(function (L) { for (var d = Math.max(0, L.first); d <= Math.min(L.last, maxDay); d++) { var v = L.netv[d - L.first]; if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } } });
    var yMin = Math.floor((lo - 4) / 10) * 10, yMax = Math.ceil((hi + 4) / 10) * 10;
    function Y(v) { return MT + (yMax - v) / (yMax - yMin) * (H - MT - MB); }
    var svg = '', ov = '', stepY = (yMax - yMin) > 100 ? 20 : 10;
    for (var v = yMin; v <= yMax; v += stepY) {
      svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + (v === 0 ? BASE : GRID) + '" stroke-width="' + (v === 0 ? 1.25 : 1) + '"/>';
      ov += '<div class="yl" style="top:' + (Y(v) - 7).toFixed(1) + 'px;width:' + (ML - 6) + 'px;' + (v === 0 ? 'color:' + INK : '') + '">' + (v > 0 ? '+' + v : v < 0 ? MINUS + Math.abs(v) : '0') + '</div>';
    }
    var grey = '', litp = '', ends = [];
    L0.forEach(function (L) {
      var a = Math.max(0, L.first), b = Math.min(L.last, maxDay); if (b <= a) return;
      // one path piece per run of days with data, so the line breaks where there were no polls
      var stride = Math.max(1, Math.floor((b - a) / (plotW / 1.5))), runs = [], run = null;
      for (var d = a; d <= b; d++) {
        var vv = L.netv[d - L.first];
        if (vv == null) { run = null; continue; }
        if (!run) { run = { s: d, pts: [] }; runs.push(run); }
        if ((d - run.s) % stride === 0 || d === b || L.netv[d + 1 - L.first] == null) run.pts.push([X(d), Y(vv)]);
      }
      var dp = runs.filter(function (r) { return r.pts.length > 1; }).map(function (r) { return pathOf(r.pts); }).join(' '), isLit = L.current || L.surname === lit;
      if (isLit) litp += '<path d="' + dp + '" fill="none" stroke="' + HALO + '" stroke-width="8.5" stroke-linejoin="round" stroke-linecap="round"/><path d="' + dp + '" fill="none" stroke="' + L.fill + '" stroke-width="' + (L.current ? 3 : 2.5) + '" stroke-linejoin="round" stroke-linecap="round"/>';
      else grey += '<path d="' + dp + '" fill="none" stroke="#CBCDCA" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      var lastRun = runs[runs.length - 1]; if (!lastRun) return;
      var endPt = lastRun.pts[lastRun.pts.length - 1];
      ends.push({ L: L, lit: isLit, edge: b >= maxDay - 1 && endPt[0] >= X(b) - 0.5, x0: endPt[0] + 6, y0: endPt[1] });
    });
    // the current leader's line goes on top
    svg += grey + litp;
    svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + (H - MB) + '" y2="' + (H - MB) + '" stroke="' + BASE + '" stroke-width="1.25"/>';
    var step = maxDay <= 100 ? 10 : maxDay <= 365 ? (narrow ? 100 : 50) : 365;
    for (var t = 0; t <= maxDay + 0.1; t += step) {
      var x = X(t).toFixed(1);
      svg += '<line x1="' + x + '" x2="' + x + '" y1="' + (H - MB) + '" y2="' + (H - MB + 6) + '" stroke="' + BASE + '"/>';
      ov += '<div class="xl" style="left:' + x + 'px;top:' + (H - MB + 11) + 'px">' + (maxDay > 365 ? (t === 0 ? '0' : (t / 365) + (t === 365 ? ' year' : ' years')) : t) + '</div>';
    }
    ov += '<div class="xl" style="left:' + (W - MR) + 'px;top:' + (H - 14) + 'px;transform:translateX(-100%);text-transform:uppercase">' + esc(CFG.compare.axis || 'Days in office') + '</div>';
    var edge = ends.filter(function (e) { return e.edge; }), inner = ends.filter(function (e) { return !e.edge; });
    spread(edge, 16, MT, H - MB - 4);
    edge.forEach(function (e) { e.x = W - MR + 6; });
    inner.forEach(function (e) { e.x = e.x0; e.y = e.y0; });
    edge.concat(inner).forEach(function (e) {
      ov += '<div class="end" style="left:' + e.x.toFixed(1) + 'px;top:' + e.y.toFixed(1) + 'px;color:' + (e.lit ? e.L.ink : MUTED) + ';font-weight:' + (e.lit ? 700 : 400) + '">' + esc(e.L.surname) + '</div>';
    });
    cmp = { W: W, H: H, ML: ML, MR: MR, MT: MT, MB: MB, plotW: plotW, maxDay: maxDay, X: X, Y: Y, lit: lit };
    R.cplot.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + svg + '</svg><div class="ov">' + ov + '</div><svg class="cursor" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"></svg><div class="ov labels"></div>';
    renderCompareCursor();
  }
  function renderCompareCursor() {
    var c = cmp; if (!c) return;
    var L0 = S.index.compare, current = L0.filter(function (L) { return L.current; })[0];
    var day = S.cmpHover != null ? Math.max(0, Math.min(c.maxDay, Math.round(S.cmpHover))) : Math.min(current.last, c.maxDay);
    var x = c.X(day), flip = x > c.ML + c.plotW * 0.7, svg = '<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + (c.MT - 10) + '" y2="' + (c.H - c.MB) + '" stroke="' + INK + '" stroke-dasharray="2 3"/>';
    var rows = L0.map(function (L) {
      var at = leaderAt(L, day), isLit = L.current || L.surname === c.lit, note = '';
      if (!at) note = (L.officeDays != null && day >= L.officeDays) ? (CFG.compare.left || 'Left office') + ' on day ' + L.officeDays : day < L.first ? 'No polling until day ' + L.first : L.current ? 'Not yet reached' : 'No data';
      return { L: L, at: at, lit: isLit, note: note, key: at ? at.net : -1e9 };
    });
    rows.filter(function (r) { return r.at; }).sort(function (a, b) { return a.lit - b.lit; }).forEach(function (r) {
      svg += r.lit ? ring(x, c.Y(r.at.net), r.L.fill)
        : '<circle cx="' + x.toFixed(1) + '" cy="' + c.Y(r.at.net).toFixed(1) + '" r="3.5" fill="#A9ACA8" stroke="' + HALO + '" stroke-width="1.5"/>';
    });
    R.cplot.querySelector('svg.cursor').innerHTML = svg;
    R.cplot.querySelector('.labels').innerHTML = '<div class="cur" style="left:' + x.toFixed(1) + 'px;top:' + (c.MT - 30) + 'px;transform:' + (flip ? 'translateX(-100%)' : 'translateX(-50%)') + '">Day ' + day + '</div>';
    rows.sort(function (a, b) { return b.key - a.key; });
    var n = 0, P = series('Positive'), N = series('Negative');
    R.crows.innerHTML = rows.map(function (r) {
      var cells = r.at
        ? '<span class="f net" style="color:' + (r.at.net >= 0 ? P.ink : N.ink) + '">' + signed(r.at.net) + '</span><span class="f">' + f1(r.at.pos) + '</span><span class="f">' + f1(r.at.neg) + '</span>'
        : '<span class="none">' + r.note + '</span>';
      return '<button type="button" class="cmp-row' + (r.lit ? ' lit' : '') + '" data-who="' + esc(r.L.surname) + '" aria-pressed="' + (S.pinned === r.L.surname) + '">' +
        '<span class="rk">' + (r.at ? ++n : '') + '</span><span class="who"><i style="background:' + r.L.fill + '"></i><span style="font-weight:' + (r.L.current ? 700 : 400) + '">' + esc(r.L.name) + '</span></span>' + cells + '</button>';
    }).join('');
    R.ctitle.textContent = 'Net rating on day ' + day + ' ' + (CFG.compare.dayPhrase || 'in office');
    var b = leaderAt(current, day);
    R.cplot.setAttribute('aria-label', 'Net ratings of ' + (CFG.compare.whoPlural || 'prime ministers') + ' by days ' + (CFG.compare.dayPhrase || 'in office') + '. On day ' + day + ', ' + current.surname + ' ' + (b ? signed(b.net) : 'not yet reached') + '.');
  }
  function renderCompareRanges() {
    R.cranges.innerHTML = CFG.compare.ranges.map(function (r, i) { return '<button type="button" data-i="' + i + '" aria-pressed="' + (i === S.cmpRange) + '">' + esc(r.label) + '</button>'; }).join('');
  }

  /* ---------- articles ---------------------------------------------------------------------- */
  function renderArticles(feed, artsEl, secEl) {
    artsEl = artsEl || R.arts; secEl = secEl || R.artsec;
    var items = (feed && feed.items) || [], A = CFG.articles || {}, re = A.match ? new RegExp(A.match, 'i') : null, out = [];
    if (re) items.forEach(function (a) { if (re.test(a.title + ' ' + a.desc) && out.length < 4) out.push([a, A.kicker || 'Related', A.party ? series(A.party).ink : INK]); });
    items.forEach(function (a) { if (out.length < 4 && !(re && re.test(a.title + ' ' + a.desc))) out.push([a, 'Latest', MUTED]); });
    if (!out.length) return;
    artsEl.innerHTML = out.map(function (o) {
      var a = o[0];
      return '<article><div class="tr-label" style="color:' + o[2] + '">' + esc(o[1]) + (a.date ? ' · ' + shortDate(isoDay(a.date)) : '') + '</div>' +
        '<h3><a href="' + esc(a.url) + '">' + esc(a.title) + '</a></h3><p>' + esc(a.desc) + '</p></article>';
    }).join('');
    secEl.hidden = false;
  }

  /* ---------- "leaders": several leaders ranked side by side ----------------------------------- */
  function leadersPage() {
    var SITE_ROOT = (window.BE_SITE && window.BE_SITE.root) || '';
    var METRICS = [{ id: 'net', label: 'Net rating' }, { id: 'pos', label: 'Positive' }, { id: 'neg', label: 'Negative' }];
    ROOT_EL.className = 'tr wrap';
    ROOT_EL.innerHTML =
      '<section class="tr-head"><div class="tr-meta" data-r="updated">&nbsp;</div>' +
        '<h1 class="tr-title">' + esc(CFG.headline || '') + '</h1><p class="tr-dek" data-r="dek">&nbsp;</p>' +
        (SHOW.groups === false ? '' : '<div class="tr-controls">' + groupControl(chevron()) + '</div>') + '</section>' +
      (SHOW.cards ? '<section class="tr-cards" aria-label="Latest figures"><div class="tr-asof" data-r="asof">&nbsp;</div><div class="ld-grid" data-r="cards"></div></section>' : '') +
      '<section class="tr-chart' + (SHOW.cards ? '' : ' no-cards') + '" aria-label="Trend chart"><div class="tr-plot" data-r="plot" role="img" aria-label="Chart"><div class="tr-status">Loading polling data…</div></div>' +
        '<div class="tr-under"><div class="tr-seg" role="group" aria-label="Measure" data-r="metrics"></div>' + rangesHTML() + '</div>' +
        '<div class="tr-note" data-r="note"></div><div class="tr-source">Source: Britain Elects poll aggregate.</div></section>' +
      ARTICLES_HTML;
    var E = {};
    ROOT_EL.querySelectorAll('[data-r]').forEach(function (el) { E[el.getAttribute('data-r')] = el; });
    var params = new URLSearchParams(location.search);
    var T = { index: null, data: {}, group: params.get('group') || CFG.defaultGroup || 'overall', metric: 'net',
      range: CFG.defaultRange != null ? CFG.defaultRange : 0, hover: null, width: 0, height: 0 };
    var geo = null;

    function chevron() { return '<svg aria-hidden="true" viewBox="0 0 10 14"><path d="M1 5.5 5 1.5 9 5.5M1 8.5 5 12.5 9 8.5" fill="none" stroke="' + INK + '" stroke-width="1.6"/></svg>'; }
    function gm() { return T.index.groups.filter(function (g) { return g.id === T.group; })[0] || T.index.groups[0]; }
    function who(surname) { return T.index.leaders.filter(function (L) { return L.surname === surname; })[0]; }
    function fmt(v) { return T.metric === 'net' ? signed(v) : f1(v) + '%'; }
    function decodeLines(raw) {
      Object.keys(raw).forEach(function (k) {
        ['net', 'pos', 'neg'].forEach(function (m) {
          raw[k][m] = { segs: raw[k][m].map(function (s) {
            var ds = [s.d0]; s.dd.forEach(function (d) { ds.push(ds[ds.length - 1] + d); });
            return { ds: ds, m: s.m.map(function (v) { return v / 10; }), first: s.d0, last: ds[ds.length - 1] };
          }) };
        });
      });
      return raw;
    }
    function ranked() {
      var g = gm();
      return Object.keys(g.leaders).map(function (k) {
        var m = g.leaders[k], L = who(k);
        return { k: k, L: L, net: m.pos - m.neg, pos: m.pos, neg: m.neg, chg: (m.pos - m.neg) - (m.posAgo - m.negAgo), fill: BE.fill(L.party), ink: BE.text(L.party) };
      }).sort(function (a, b) { return b.net - a.net; });
    }

    function renderTop() {
      var g = gm(), rows = ranked(), data = T.data[g.id];
      var P = series('Positive'), N = series('Negative');
      E.updated.textContent = latestLine(g.end);
      if (E.asof) E.asof.textContent = 'Ranked by net rating';
      var top = rows[0], next = rows[1];
      E.dek.innerHTML = '<b style="color:' + top.ink + '">' + esc(top.L.name) + '</b> is the most popular party leader' + (T.index.groups.length > 1 ? ' among ' + esc(g.short) : '') + ', with a net rating of <b style="color:' + (top.net >= 0 ? P.ink : N.ink) + '">' + signed(top.net) + '</b>' +
        (next ? '; <b style="color:' + next.ink + '">' + esc(next.L.name) + '</b> is next on <b style="color:' + (next.net >= 0 ? P.ink : N.ink) + '">' + signed(next.net) + '</b>' : '') + '. ' + esc(CFG.dekTail || '');
      // sparklines share one scale so the cards can be compared
      var lo = 0, hi = 0, from = g.end - 365, lines = {};
      if (data) rows.forEach(function (r) {
        var pts = [];
        data[r.k].net.segs.forEach(function (s) { for (var i = 0; i < s.ds.length; i++) if (s.ds[i] >= from) { pts.push([s.ds[i], s.m[i]]); lo = Math.min(lo, s.m[i]); hi = Math.max(hi, s.m[i]); } });
        lines[r.k] = pts;
      });
      if (E.cards) E.cards.innerHTML = rows.map(function (r, i) {
        var spark = '';
        if (lines[r.k] && lines[r.k].length > 1) {
          var sx = function (d) { return (d - from) / 365 * 200; }, sy = function (v) { return 4 + (hi - v) / ((hi - lo) || 1) * 28; };
          spark = '<svg viewBox="0 0 200 36" preserveAspectRatio="none" aria-hidden="true"><line x1="0" x2="200" y1="' + sy(0).toFixed(1) + '" y2="' + sy(0).toFixed(1) + '" stroke="currentColor" stroke-opacity="0.5" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/>' +
            '<path d="' + pathOf(lines[r.k].map(function (p) { return [sx(p[0]), sy(p[1])]; })) + '" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>';
        }
        return '<a class="ld-card" href="' + esc(SITE_ROOT + r.L.url.replace(/^leaders\//, 'polls/leaders/')) + '" style="--fill:' + r.fill + ';--on:' + window.BE_SITE.on(r.fill) + '">' +
          '<span class="num">' + signed(r.net) + '<small>net</small></span>' +
          '<span class="pn">Positive <b>' + f1(r.pos) + '%</b><br>Negative <b>' + f1(r.neg) + '%</b></span>' + spark +
          '<span class="rule"></span><span class="lab"><span class="rk">' + (i + 1) + '</span><span class="nm">' + esc(r.L.surname || r.L.name.split(' ').pop()) + '</span></span>' +
          '<span class="role">' + esc(r.L.role) + '</span></a>';
      }).join('');
      E.note.textContent = CFG.note || '';
    }

    function build() {
      if (!T.index) return;
      var g = gm(), data = T.data[g.id], W = T.width; if (!data || !W) return;
      var narrow = W < 640, H = plotHeight(E.plot, CHART_H), ML = narrow ? 32 : 40, MR = narrow ? 104 : 150, MT = 44, MB = 34;
      var r = CFG.ranges[T.range], start = Math.max(r.from ? isoDay(r.from) : r.days ? g.end - r.days : -1e9, g.start), end = g.end, span = end - start, plotW = W - ML - MR;
      function X(d) { return ML + (d - start) / span * plotW; }
      var keys = ranked().map(function (x) { return x.k; }), lo = 0, hi = 0, paths = [];
      keys.forEach(function (k) {
        data[k][T.metric].segs.forEach(function (s) {
          var idx = []; for (var i = 0; i < s.ds.length; i++) if (s.ds[i] >= start && s.ds[i] <= end) idx.push(i);
          var stride = Math.max(1, Math.ceil(idx.length / (plotW / 2)));
          idx = idx.filter(function (_, j) { return j % stride === 0 || j === idx.length - 1; });
          idx.forEach(function (i) { lo = Math.min(lo, s.m[i]); hi = Math.max(hi, s.m[i]); });
          if (idx.length > 1) paths.push({ k: k, s: s, idx: idx });
        });
      });
      var yMin = T.metric === 'net' ? Math.floor((lo - 4) / 10) * 10 : 0, yMax = Math.max(T.metric === 'net' ? 10 : 30, Math.ceil((hi + 4) / 10) * 10);
      function Y(v) { return MT + (yMax - v) / (yMax - yMin) * (H - MT - MB); }
      var svg = '', ov = '', step = (yMax - yMin) > 100 ? 20 : 10;
      for (var v = yMin; v <= yMax; v += step) {
        var zero = T.metric === 'net' && v === 0;
        if (!(T.metric !== 'net' && v === 0)) svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + (zero ? BASE : GRID) + '" stroke-width="' + (zero ? 1.25 : 1) + '"/>';
        var lab = T.metric === 'net' ? (v > 0 ? '+' + v : v < 0 ? MINUS + Math.abs(v) : '0') : (v === yMax ? v + '%' : v);
        ov += '<div class="yl" style="top:' + (Y(v) - 7).toFixed(1) + 'px;width:' + (ML - 6) + 'px;' + (zero ? 'color:' + INK : '') + '">' + lab + '</div>';
      }
      var halos = '', strokes = '';
      paths.forEach(function (p) {
        var d = pathOf(p.idx.map(function (i) { return [X(p.s.ds[i]), Y(p.s.m[i])]; }));
        halos += '<path d="' + d + '" fill="none" stroke="' + HALO + '" stroke-width="8.5" stroke-linejoin="round" stroke-linecap="round"/>';
        strokes += '<path d="' + d + '" fill="none" stroke="' + BE.fill(who(p.k).party) + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>';
      });
      svg += halos + strokes;
      var baseY = T.metric === 'net' ? H - MB : Y(0);
      svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + baseY.toFixed(1) + '" y2="' + baseY.toFixed(1) + '" stroke="' + BASE + '" stroke-width="1.25"/>';
      xTicksFor(start, end, plotW, narrow).forEach(function (t) {
        var x = X(t[0]).toFixed(1);
        svg += '<line x1="' + x + '" x2="' + x + '" y1="' + baseY.toFixed(1) + '" y2="' + (baseY + 6).toFixed(1) + '" stroke="' + BASE + '"/>';
        ov += '<div class="xl" style="left:' + x + 'px;top:' + (baseY + 11).toFixed(1) + 'px">' + t[1] + '</div>';
      });
      geo = { g: g, data: data, keys: keys, W: W, H: H, ML: ML, MR: MR, MT: MT, MB: MB, start: start, end: end, span: span, plotW: plotW, narrow: narrow, X: X, Y: Y };
      E.plot.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + svg + '</svg><div class="ov">' + ov + '</div><svg class="cursor" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"></svg><div class="ov labels"></div>';
      cursor();
    }
    function xTicksFor(start, end, plotW, narrow) {
      var out = [], years = (end - start) / 365.25;
      if (years > 3) {
        for (var yr = parts(start).y + 1; dayOf(yr, 0, 1) <= end; yr++) out.push([dayOf(yr, 0, 1), narrow ? "'" + String(yr).slice(2) : String(yr)]);
      } else {
        var p0 = parts(start), months = (end - start) / 30.4, st = months > 20 ? (narrow ? 6 : 3) : months > 10 ? (narrow ? 4 : 2) : 1;
        for (var mi = p0.y * 12 + p0.m + 1; ; mi++) { var yy = Math.floor(mi / 12), mm = mi % 12, d = dayOf(yy, mm, 1); if (d > end) break; if (mm % st === 0) out.push([d, mm === 0 ? String(yy) : MON[mm]]); }
      }
      return out;
    }
    function cursor() {
      var c = geo; if (!c) return;
      var hovering = T.hover !== null, dC = hovering ? Math.max(c.start, Math.min(c.end, Math.round(T.hover))) : c.end;
      var xC = c.X(dC), flip = hovering && xC > c.ML + c.plotW * (c.narrow ? 0.45 : 0.62), labels = [];
      c.keys.forEach(function (k) {
        var v = valAt(c.data[k][T.metric], dC); if (v == null) return;
        var L = who(k); labels.push({ L: L, v: v, cy: c.Y(v), y0: c.Y(v), fill: BE.fill(L.party), ink: BE.text(L.party) });
      });
      spread(labels, c.narrow ? 26 : 31, c.MT + 12, c.H - c.MB - 12);
      var svg = '<line x1="' + xC.toFixed(1) + '" x2="' + xC.toFixed(1) + '" y1="' + (c.MT - 12) + '" y2="' + (c.H - c.MB) + '" stroke="' + INK + '" stroke-dasharray="2 3"/>', ov = '';
      labels.forEach(function (l) {
        svg += ring(xC, l.cy, l.fill);
        ov += '<div class="lab" style="left:' + (flip ? xC - 10 : xC + 10).toFixed(1) + 'px;top:' + l.y.toFixed(1) + 'px;transform:' + (flip ? 'translate(-100%,-50%)' : 'translate(0,-50%)') + ';color:' + l.ink + '">' +
          '<b>' + (T.metric === 'net' ? signed(l.v) : f1(l.v) + '<small>%</small>') + '</b><span>' + esc(l.L.surname) + '</span></div>';
      });
      ov += '<div class="cur" style="left:' + xC.toFixed(1) + 'px;top:' + (c.MT - 32) + 'px;transform:' + ((hovering && !flip) ? 'translateX(-50%)' : 'translateX(-100%)') + '">' + shortDate(dC) + '</div>';
      E.plot.querySelector('svg.cursor').innerHTML = svg;
      E.plot.querySelector('.labels').innerHTML = ov;
      E.plot.setAttribute('aria-label', 'Line chart of party leaders’ ' + METRICS.filter(function (m) { return m.id === T.metric; })[0].label.toLowerCase() + (T.index.groups.length > 1 ? ' among ' + c.g.short : '') + '. On ' + longDate(dC) + ': ' +
        labels.map(function (l) { return l.L.name + ' ' + fmt(l.v); }).join(', ') + '.');
    }
    function segs() {
      E.metrics.innerHTML = METRICS.map(function (m) { return '<button type="button" data-m="' + m.id + '" aria-pressed="' + (m.id === T.metric) + '">' + m.label + '</button>'; }).join('');
      if (E.ranges) E.ranges.innerHTML = CFG.ranges.map(function (r, i) { return '<button type="button" data-i="' + i + '" aria-pressed="' + (i === T.range) + '">' + esc(r.label) + '</button>'; }).join('');
    }
    var raf = 0, pend = null;
    function hoverAt(e) {
      var c = geo; if (!c) return;
      var rect = E.plot.getBoundingClientRect(), vx = (e.clientX - rect.left) / rect.width * c.W;
      pend = (vx < c.ML - 10 || vx > c.W - c.MR + 20) ? null : c.start + Math.max(0, Math.min(1, (vx - c.ML) / c.plotW)) * c.span;
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; T.hover = pend; cursor(); });
    }
    E.plot.addEventListener('pointermove', hoverAt);
    E.plot.addEventListener('pointerdown', hoverAt);
    E.plot.addEventListener('pointerleave', function () { T.hover = null; cursor(); });
    E.metrics.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; T.metric = b.dataset.m; T.hover = null; segs(); build(); });
    if (E.ranges) E.ranges.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; T.range = +b.dataset.i; T.hover = null; segs(); build(); });
    if (E.select) E.select.addEventListener('change', function () { pick(E.select.value); });
    if (window.ResizeObserver) new ResizeObserver(function () {
      var r = E.plot.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
      if (w && (w !== T.width || h !== T.height)) { T.width = w; T.height = h; build(); }
    }).observe(ROOT_EL);

    function pick(id) {
      var g = T.index.groups.filter(function (x) { return x.id === id; })[0]; if (!g) return;
      T.group = id; T.hover = null;
      var u = new URL(location.href); if (id === (CFG.defaultGroup || 'overall')) u.searchParams.delete('group'); else u.searchParams.set('group', id);
      history.replaceState(null, '', u);
      renderTop();
      if (T.data[id]) { build(); return; }
      getJSON(TRACKER_URL + g.file).then(function (raw) { T.data[id] = decodeLines(raw); if (T.group === id) { renderTop(); build(); } })
        .catch(function () { E.plot.innerHTML = '<div class="tr-status">Polling data could not be loaded</div>'; });
    }
    getJSON(TRACKER_URL + 'page.json').then(function (index) {
      index.groups = offered(index.groups);
      T.index = index;
      trimGroups(ROOT_EL, index.groups);
      if (!index.groups.some(function (g) { return g.id === T.group; })) T.group = index.groups[0].id;
      var html = '', section = null;
      index.groups.forEach(function (g) {
        if (g.section !== section) { if (section) html += '</optgroup>'; section = g.section; if (section) html += '<optgroup label="' + esc(section) + '">'; }
        html += '<option value="' + esc(g.id) + '"' + (g.id === T.group ? ' selected' : '') + '>' + esc(g.label) + '</option>';
      });
      if (E.select) E.select.innerHTML = html + (section ? '</optgroup>' : '');
      segs();
      T.width = Math.round(E.plot.getBoundingClientRect().width);
      pick(T.group);
    }).catch(function () { E.plot.innerHTML = '<div class="tr-status">Polling data could not be loaded</div>'; });
    if (SHOW.articles) getJSON(ARTICLES_URL).then(function (f) { renderArticles(f, E.arts, E.artsec); }).catch(function () {});
  }


  /* ---------- lead chart: one party's lead over another, one line per question wording -------- */
  var LD = { series: null, hover: null, width: 0, geo: null };
  function loadLead() {
    var L = CFG.lead;
    Promise.all(L.series.map(function (x) {
      var base = DATA + 'trackers/' + x.tracker + '/data/';
      return getJSON(base + 'page.json').then(function (idx) {
        var g = idx.groups.filter(function (gg) { return gg.id === (L.group || 'overall'); })[0];
        return getJSON(base + g.file).then(function (raw) { return { cfg: x, g: g, data: decodeGroup(raw) }; });
      });
    })).then(function (all) {
      LD.series = all;
      R.updated.textContent = latestLine(Math.max.apply(null, all.map(function (x) { return x.g.end; })));
      LD.width = Math.round(R.lplot.getBoundingClientRect().width);
      buildLead();
    }).catch(function () { R.lplot.innerHTML = '<div class="tr-status">Polling data could not be loaded</div>'; });
  }
  function leadPolls(A, B) {
    var byDay = {};
    B.polls.forEach(function (q) { (byDay[q[0]] = byDay[q[0]] || []).push(q[1]); });
    var out = [];
    A.polls.forEach(function (q) { var l = byDay[q[0]]; if (l && l.length) out.push([q[0], q[1] - l.shift()]); });
    return out;
  }
  function buildLead() {
    if (!LD.series || !LD.width) return;
    var L = CFG.lead, a = L.a, b = L.b, W = LD.width, narrow = W < 640, H = plotHeight(R.lplot, 360);
    var ML = narrow ? 30 : 40, MR = narrow ? 124 : 215, MT = 44, MB = 34;
    var start = isoDay(L.from), end = Math.max.apply(null, LD.series.map(function (x) { return x.g.end; }));
    var span = end - start, plotW = W - ML - MR, lo = 0, hi = 0;
    LD.series.forEach(function (x) {
      var A = x.data[a], B = x.data[b], runs = [], run = null;
      var first = Math.max(start, x.g.start);
      for (var d = first; d <= x.g.end; d += 2) {
        var va = valAt(A, d), vb = valAt(B, d);
        if (va == null || vb == null) { run = null; continue; }
        if (!run) { run = []; runs.push(run); }
        run.push([d, va - vb]); lo = Math.min(lo, va - vb); hi = Math.max(hi, va - vb);
      }
      var last = [x.g.end, valAt(A, x.g.end) - valAt(B, x.g.end)];
      if (run && !isNaN(last[1]) && run[run.length - 1][0] !== last[0]) run.push(last);
      x.runs = runs; x.dots = leadPolls(A, B).filter(function (q) { return q[0] >= start; });
      x.dots.forEach(function (q) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); });
    });
    var yMin = Math.floor((lo - 2) / 10) * 10, yMax = Math.ceil((hi + 2) / 10) * 10;
    function X(d) { return ML + (d - start) / span * plotW; }
    function Y(v) { return MT + (yMax - v) / (yMax - yMin) * (H - MT - MB); }
    var svg = '', ov = '', A0 = series(a), B0 = series(b);
    for (var v = yMin; v <= yMax; v += 10) {
      if (v !== 0) svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + GRID + '"/>';
      ov += '<div class="yl" style="top:' + (Y(v) - 7).toFixed(1) + 'px;width:' + (ML - 6) + 'px">' + (v === 0 ? '0' : signed(v).replace('.0', '')) + '</div>';
    }
    svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + Y(0).toFixed(1) + '" y2="' + Y(0).toFixed(1) + '" stroke="' + BASE + '" stroke-width="1.25"/>';
    ov += '<div class="lead-side" style="left:' + (ML + 6) + 'px;top:' + (MT - 4) + 'px;color:' + A0.ink + '">&uarr; ' + esc(cap(A0.the)) + ' ahead</div>';
    ov += '<div class="lead-side" style="left:' + (ML + 6) + 'px;top:' + (H - MB - 22) + 'px;color:' + B0.ink + '">&darr; ' + esc(cap(B0.the)) + ' ahead</div>';
    var dots = '', lines = '', R0 = narrow ? 1.8 : 2.4;
    LD.series.forEach(function (x) {
      x.dots.forEach(function (q) {
        dots += x.cfg.dash ? '<circle cx="' + X(q[0]).toFixed(1) + '" cy="' + Y(q[1]).toFixed(1) + '" r="' + (R0 + 0.6) + '" fill="none" stroke="' + INK + '" stroke-opacity="0.35" stroke-width="1.2"/>'
                           : '<circle cx="' + X(q[0]).toFixed(1) + '" cy="' + Y(q[1]).toFixed(1) + '" r="' + R0 + '" fill="' + INK + '" fill-opacity="0.18"/>';
      });
      x.runs.forEach(function (r) {
        var ln = pathOf(r.map(function (q) { return [X(q[0]), Y(q[1])]; }));
        lines += '<path d="' + ln + '" fill="none" stroke="' + HALO + '" stroke-width="8.5" stroke-linejoin="round" stroke-linecap="round"/>' +
                 '<path d="' + ln + '" fill="none" stroke="' + INK + '" stroke-width="2.5" stroke-linejoin="round"' + (x.cfg.dash ? ' stroke-dasharray="7 5"' : ' stroke-linecap="round"') + '/>';
      });
    });
    svg += dots + lines;
    svg += '<line x1="' + ML + '" x2="' + (W - MR) + '" y1="' + (H - MB) + '" y2="' + (H - MB) + '" stroke="' + GRID + '"/>';
    xTicks(start, end, plotW, narrow).forEach(function (t) {
      var x = X(t[0]).toFixed(1);
      svg += '<line x1="' + x + '" x2="' + x + '" y1="' + (H - MB) + '" y2="' + (H - MB + 6) + '" stroke="' + BASE + '"/>';
      ov += '<div class="xl" style="left:' + x + 'px;top:' + (H - MB + 11) + 'px">' + t[1] + '</div>';
    });
    LD.geo = { W: W, H: H, ML: ML, MR: MR, MT: MT, MB: MB, start: start, end: end, span: span, plotW: plotW, narrow: narrow, X: X, Y: Y };
    R.lplot.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + svg + '</svg><div class="ov">' + ov + '</div>' +
      '<svg class="cursor" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"></svg><div class="ov labels"></div>';
    renderLeadCursor();
  }
  function renderLeadCursor() {
    var c = LD.geo; if (!c) return;
    var hovering = LD.hover !== null, dC = hovering ? Math.max(c.start, Math.min(c.end, Math.round(LD.hover))) : c.end;
    var xC = c.X(dC), flip = hovering && xC > c.ML + c.plotW * (c.narrow ? 0.45 : 0.62), labels = [];
    LD.series.forEach(function (x) {
      var va = valAt(x.data[CFG.lead.a], Math.min(dC, x.g.end)), vb = valAt(x.data[CFG.lead.b], Math.min(dC, x.g.end));
      if (va == null || vb == null || dC < x.g.start) return;
      var at = hovering ? dC : x.g.end;
      labels.push({ v: va - vb, x: c.X(at), cy: c.Y(va - vb), y0: c.Y(va - vb), name: c.narrow ? (x.cfg.short || x.cfg.label) : x.cfg.label });
    });
    spread(labels, c.narrow ? 30 : 36, c.MT + 12, c.H - c.MB - 12);
    var svg = hovering ? '<line x1="' + xC.toFixed(1) + '" x2="' + xC.toFixed(1) + '" y1="' + (c.MT - 12) + '" y2="' + (c.H - c.MB) + '" stroke="' + INK + '" stroke-dasharray="2 3"/>' : '';
    var ov = '';
    labels.forEach(function (l) {
      svg += ring(l.x, l.cy, INK);
      var left = hovering ? (flip ? l.x - 10 : l.x + 10) : l.x + 10;
      ov += '<div class="lab" style="left:' + left.toFixed(1) + 'px;top:' + l.y.toFixed(1) + 'px;transform:' + (hovering && flip ? 'translate(-100%,-50%)' : 'translate(0,-50%)') + ';color:' + INK + '">' +
        '<b>' + signed(l.v) + '</b><span>' + esc(l.name) + '</span></div>';
    });
    if (hovering) ov += '<div class="cur" style="left:' + xC.toFixed(1) + 'px;top:' + (c.MT - 32) + 'px;transform:' + (flip ? 'translateX(-100%)' : 'translateX(-50%)') + '">' + shortDate(dC) + '</div>';
    R.lplot.querySelector('svg.cursor').innerHTML = svg;
    R.lplot.querySelector('.labels').innerHTML = ov;
    R.lplot.setAttribute('aria-label', esc(CFG.lead.title) + '. On ' + longDate(dC) + ': ' + labels.map(function (l) { return l.name + ' ' + signed(l.v); }).join(', ') + '.');
  }

  /* ---------- events ------------------------------------------------------------------------ */
  var raf = 0, pending = {};
  function schedule(patch, fn) {
    Object.assign(pending, patch);
    if (!raf) raf = requestAnimationFrame(function () { raf = 0; Object.assign(S, pending); pending = {}; fn(); });
  }
  function pointer(el, geo, key, fn) {
    function at(e) {
      var g = geo(); if (!g) return;
      var rect = el.getBoundingClientRect(), vx = (e.clientX - rect.left) / rect.width * g.W;
      var p = {}; p[key] = (vx < g.ML - 10 || vx > g.W - g.MR + 20) ? null : (key === 'hover' ? g.start + Math.max(0, Math.min(1, (vx - g.ML) / g.plotW)) * g.span : Math.max(0, Math.min(1, (vx - g.ML) / g.plotW)) * g.maxDay);
      schedule(p, fn);
    }
    el.addEventListener('pointermove', at);
    el.addEventListener('pointerdown', at);
    el.addEventListener('pointerleave', function () { var p = {}; p[key] = null; schedule(p, fn); });
  }
  pointer(R.plot, function () { return main; }, 'hover', renderCursor);
  if (R.pmore) R.pmore.addEventListener('click', function () { PT.all = !PT.all; renderTable(groupMeta()); });
  if (R.ranges) R.ranges.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; S.range = +b.dataset.i; S.hover = null; renderRanges(); buildMain(); });
  if (R.select) R.select.addEventListener('change', function () { selectGroup(R.select.value); });
  if (R.lplot) {
    var leadAt = function (e) {
      var c = LD.geo; if (!c) return;
      var rect = R.lplot.getBoundingClientRect(), vx = (e.clientX - rect.left) / rect.width * c.W;
      var h = (vx < c.ML - 10 || vx > c.W - c.MR + 20) ? null : c.start + Math.max(0, Math.min(1, (vx - c.ML) / c.plotW)) * c.span;
      if (h !== LD.hover) { LD.hover = h; requestAnimationFrame(renderLeadCursor); }
    };
    R.lplot.addEventListener('pointermove', leadAt);
    R.lplot.addEventListener('pointerdown', leadAt);
    R.lplot.addEventListener('pointerleave', function () { LD.hover = null; requestAnimationFrame(renderLeadCursor); });
  }
  if (R.asked) R.asked.addEventListener('change', function () {
    ASKED = CFG.askedAs.filter(function (a) { return a.id === R.asked.value; })[0];
    TRACKER_URL = DATA + 'trackers/' + ASKED.tracker + '/data/';
    var u = new URL(location.href); if (ASKED === CFG.askedAs[0]) u.searchParams.delete('asked'); else u.searchParams.set('asked', ASKED.id);
    history.replaceState(null, '', u);
    S.index = null; S.groups = {}; S.hover = null;
    R.plot.innerHTML = '<div class="tr-status">Loading polling data…</div>';
    loadIndex();
  });
  if (R.cplot) {
    pointer(R.cplot, function () { return cmp; }, 'cmpHover', renderCompareCursor);
    R.cranges.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; S.cmpRange = +b.dataset.i; S.cmpHover = null; renderCompareRanges(); buildCompare(); });
    R.crows.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var w = b.dataset.who; if (current() === w) return; S.pinned = S.pinned === w ? null : w; buildCompare(); });
    R.crows.addEventListener('mouseover', function (e) { var b = e.target.closest('button'); if (!b || b.dataset.who === S.focus || current() === b.dataset.who) return; S.focus = b.dataset.who; buildCompare(); });
    R.crows.addEventListener('mouseleave', function () { if (S.focus) { S.focus = null; buildCompare(); } });
  }
  function current() { var c = S.index.compare.filter(function (L) { return L.current; })[0]; return c && c.surname; }

  if (window.ResizeObserver) {
    new ResizeObserver(function () {
      var r = R.plot.getBoundingClientRect(), w = Math.round(r.width), h = Math.round(r.height);
      var cr = R.cplot ? R.cplot.getBoundingClientRect() : { width: 0, height: 0 }, cw = Math.round(cr.width), ch = Math.round(cr.height);
      if (w && (w !== S.width || h !== S.height)) { S.width = w; S.height = h; buildMain(); }
      if (R.lplot) { var lw = Math.round(R.lplot.getBoundingClientRect().width); if (lw && lw !== LD.width) { LD.width = lw; buildLead(); } }
      if (cw && (cw !== S.cmpWidth || ch !== S.cmpHeight)) { S.cmpWidth = cw; S.cmpHeight = ch; if (S.index) buildCompare(); }
    }).observe(ROOT_EL);
  }

  /* ---------- loading ---------------------------------------------------------------------- */
  function selectGroup(id) {
    var g = S.index.groups.filter(function (x) { return x.id === id; })[0]; if (!g) return;
    S.group = id; S.hover = null;
    var u = new URL(location.href); if (id === (CFG.defaultGroup || 'overall')) u.searchParams.delete('group'); else u.searchParams.set('group', id);
    history.replaceState(null, '', u);
    renderTop();
    loadTable(g);
    if (S.groups[id]) { buildMain(); return; }
    getJSON(TRACKER_URL + g.file).then(function (raw) { S.groups[id] = decodeGroup(raw); if (S.group === id) buildMain(); })
      .catch(function () { R.plot.innerHTML = '<div class="tr-status">Polling data could not be loaded</div>'; });
  }

  function loadIndex() { getJSON(TRACKER_URL + 'page.json').then(function (index) {
    index.groups = offered(index.groups);
    S.index = index;
    trimGroups(ROOT_EL, index.groups);
    if (!index.groups.some(function (g) { return g.id === S.group; })) S.group = index.groups[0].id;
    var html = '', section = null;
    index.groups.forEach(function (g) {
      if (g.section !== section) { if (section) html += '</optgroup>'; section = g.section; if (section) html += '<optgroup label="' + esc(section) + '">'; }
      html += '<option value="' + esc(g.id) + '"' + (g.id === S.group ? ' selected' : '') + '>' + esc(g.label) + '</option>';
    });
    if (R.select) R.select.innerHTML = html + (section ? '</optgroup>' : '');
    renderRanges();
    if (index.compare && R.cplot) {
      index.compare.forEach(function (L) {
        L.posv = L.pos.map(function (v) { return v == null ? null : v / 10; });
        L.negv = L.neg.map(function (v) { return v == null ? null : v / 10; });
        L.netv = L.posv.map(function (v, i) { return v == null || L.negv[i] == null ? null : v - L.negv[i]; });
        L.fill = BE.fill(L.party); L.ink = BE.text(L.party); L.current = !L.to;
      });
      renderCompareRanges();
      S.cmpWidth = Math.round(R.cplot.getBoundingClientRect().width);
      buildCompare();
    }
    S.width = Math.round(R.plot.getBoundingClientRect().width);
    selectGroup(S.group);
  }).catch(function () {
    R.plot.innerHTML = '<div class="tr-status">Polling data could not be loaded</div>';
  }); }
  loadIndex();
  if (CFG.lead) loadLead();
  if (SHOW.articles) getJSON(ARTICLES_URL).then(function (f) { renderArticles(f); }).catch(function () {});
})();
