/* Britain Predicts page: seat tiles with editable vote shares, majority bar, map and seat list.
   The model and its data are in predicts-model.js; colours, names and the base map come from the style guide
   (be.js, be-basemap.js). The map library and the seat boundaries load only when the map is near the screen. */
(function () {
  'use strict';
  const BE = window.BE, SITE = window.BE_SITE, MODEL = window.BE_PREDICTS, PARTIES = MODEL.parties, REGIONS = MODEL.regions;
  const BENMA = 'https://raw.githubusercontent.com/glasgow46239/benma/main/';
  const MAPLIBRE = 'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl';
  const GB = 'GB-wide', ALL_SEATS = 650, MAJORITY = 326, NI_SEATS = 18;
  const GB_TOTAL = ['con', 'lab', 'ldem', 'grn', 'ref', 'oth'];               // SNP and Plaid shares are of Scotland and Wales
  const BAR_ORDER = ['grn', 'lab', 'ldem', 'snp', 'pc', 'oth', 'ni', 'con', 'ref'];   // ni: Northern Ireland, not projected
  const TIGHT = 2;                                                            // points; usually a thousand votes or fewer
  const HOME = { snp: 'Scotland', pc: 'Wales' };
  const SPEAKER = 'Chorley';                                                  // counted as Labour in the 2024 totals
  const IN = { Scotland: 'in Scotland', Wales: 'in Wales', 'Northern England': 'in Northern England', Midlands: 'in the Midlands', 'Southern England': 'in Southern England', London: 'in London' };
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MINUS = '\u2212';

  const R = {};
  document.querySelectorAll('#predicts [data-r]').forEach(el => { R[el.dataset.r] = el; });

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const f1 = n => n.toFixed(1);
  const signed = (v, d) => (+v.toFixed(d) > 0 ? '+' : +v.toFixed(d) < 0 ? MINUS : '') + Math.abs(v).toFixed(d);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const fill = p => BE.fill(p), on = p => SITE.on(BE.fill(p));
  const name = p => BE.name(p, 'general'), the = p => BE.name(p, 'analysis'), short = p => BE.name(p, 'short');
  const copy = o => JSON.parse(JSON.stringify(o));
  const lead = m => (m < 0.1 ? 'under 0.1' : f1(m));
  const getJSON = url => fetch(url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status + ' ' + url); return r.json(); });

  let seats = [], byCode = {}, live = null;
  let own = null, polls = null;   // own: the reader's vote shares; polls: the set in use, either own or live
  let region = GB, tactical = true, mode = 'winner', party = 'lab', which = 'close', pinned = null, order = null, map = null;

  const inRegion = s => region === GB || s.region === region;
  const shown = () => seats.filter(inRegion);
  const holder = s => (s.name === SPEAKER ? 'lab' : s.defender);
  const isGain = s => s.winner !== s.defender;
  const tally = (list, key) => { const c = {}; PARTIES.forEach(p => { c[p] = 0; }); list.forEach(s => { c[key(s)]++; }); return c; };
  const changed = (r, p) => Math.abs(polls[r][p] - live[r][p]) > 0.04;
  const editedIn = () => [GB].concat(REGIONS).filter(r => PARTIES.some(p => changed(r, p)));

  /* ---- the forecast -------------------------------------------------------------------------- */
  function update() {
    MODEL.run(polls, tactical);
    renderTiles(); renderText(); renderBar(); renderList(); renderSeat(); paint();
  }

  /* A Britain-wide change moves the party by the same number of points in every nation and region. */
  function setShare(p, v) {
    v = Math.max(0, Math.min(100, v));
    if (region === GB) {
      if (HOME[p]) polls[HOME[p]][p] = v;
      else REGIONS.forEach(r => { polls[r][p] = Math.max(0, live[r][p] + v - live[GB][p]); });
    } else if (HOME[p] === region) polls[GB][p] = v;
    polls[region][p] = v;
  }

  /* ---- tiles ----------------------------------------------------------------------------------- */
  function buildTiles() {
    const where = p => (region === GB && HOME[p] ? IN[HOME[p]] : '');
    R.tiles.className = 'tr-card-grid pr-tiles n' + order.length;
    R.tiles.style.setProperty('--n', order.length);
    R.tiles.innerHTML = order.map(p => '<div class="pr-tile" data-p="' + p + '"><div class="tr-card" style="--fill:' + fill(p) + ';--on:' + on(p) + '"><div class="num">&hellip;</div><div class="chg">&nbsp;</div><div class="rule"></div><div class="nm">' + short(p) + '</div></div>' +
      '<div class="pr-share"><label for="pr-' + p + '">' + where(p) + '</label><button type="button" data-step="-1" aria-label="' + name(p) + ' down one point">' + MINUS + '</button>' +
      '<span class="val"><input id="pr-' + p + '" inputmode="decimal" autocomplete="off" aria-label="' + name(p) + ' vote share' + (where(p) ? ' ' + where(p) : '') + ', per cent"' + (live ? '' : ' disabled') + '><span aria-hidden="true">%</span></span><button type="button" data-step="1" aria-label="' + name(p) + ' up one point">+</button></div>' +
      (region === GB ? '<div class="pr-where">' + where(p) + '</div>' : '') + '</div>').join('');
  }
  function renderTiles() {
    const list = shown(), now = tally(list, s => s.winner), then = tally(list, holder);
    if (!order) {
      order = PARTIES.filter(p => now[p] || then[p] || polls[region][p] > 0).sort((a, b) => now[b] - now[a] || polls[region][b] - polls[region][a]);
      buildTiles();
    }
    order.forEach(p => {
      const el = R.tiles.querySelector('[data-p="' + p + '"]'), input = el.querySelector('input');
      el.querySelector('.num').textContent = now[p];
      el.querySelector('.chg').textContent = signed(now[p] - then[p], 0);
      el.querySelector('.pr-share').classList.toggle('edited', changed(region, p));
      if (document.activeElement !== input) input.value = f1(polls[region][p]);
    });
    const edits = editedIn(), sum = (region === GB ? GB_TOTAL : PARTIES).reduce((t, p) => t + polls[region][p], 0), off = Math.abs(sum - 100) >= 0.5;
    const here = region === GB ? GB_TOTAL.some(p => changed(GB, p)) : edits.includes(region), others = edits.filter(r => r !== region && r !== GB);
    R.total.className = here && off ? 'off' : '';
    if (here) R.total.innerHTML = 'Your vote shares add up to <b>' + f1(sum) + '%</b>';
    else if (region === GB && others.length) R.total.textContent = 'Includes your changes ' + others.map(r => IN[r]).join(', ');
    else R.total.textContent = 'Type over any vote share';
    R.hint.hidden = polls !== own;
    R.tiles.classList.toggle('editing', polls === own);
    R.fit.hidden = !(here && off);
    R.reset.hidden = !edits.length;
  }
  const partyOf = el => el.closest('.pr-tile').dataset.p;
  R.tiles.addEventListener('input', e => {
    const v = parseFloat(e.target.value.replace(',', '.'));
    if (!isNaN(v)) { setShare(partyOf(e.target), v); update(); }
  });
  function step(p, by) { setShare(p, polls[region][p] + by); update(); R.tiles.querySelector('#pr-' + p).value = f1(polls[region][p]); }
  R.tiles.addEventListener('click', e => { const b = e.target.closest('button'); if (b && live) step(partyOf(b), +b.dataset.step); });
  R.tiles.addEventListener('keydown', e => {
    if (e.target.tagName !== 'INPUT') return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step(partyOf(e.target), e.key === 'ArrowUp' ? 1 : -1); }
    if (e.key === 'Enter') e.target.blur();
  });
  R.tiles.addEventListener('focusin', e => { if (e.target.tagName === 'INPUT') e.target.select(); });
  R.tiles.addEventListener('focusout', e => { if (e.target.tagName === 'INPUT' && polls) e.target.value = f1(polls[region][partyOf(e.target)]); });
  R.fit.addEventListener('click', () => {
    const list = region === GB ? GB_TOTAL : PARTIES, sum = list.reduce((t, p) => t + polls[region][p], 0);
    if (!sum) return;
    list.map(p => [p, polls[region][p] / sum * 100]).forEach(x => setShare(x[0], x[1]));
    update();
  });
  R.reset.addEventListener('click', () => { own = polls = copy(live); order = null; update(); });

  /* ---- summary and majority bar ------------------------------------------------------------------ */
  function renderText() {
    const list = shown(), c = tally(list, s => s.winner), rank = PARTIES.slice().sort((a, b) => c[b] - c[a]), a = rank[0], b = rank[1], mine = editedIn().length > 0;
    const bold = (p, first) => '<b style="color:' + BE.text(p) + '">' + (first && !mine ? cap(the(p)) : the(p)) + '</b>';
    let text;
    if (c[a] === c[b]) text = bold(a, true) + ' and ' + bold(b) + ' would be level on ' + c[a] + ' seats' + (region === GB ? '' : ' ' + IN[region]);
    else if (region !== GB) text = bold(a, true) + ' would win ' + c[a] + ' of the ' + list.length + ' seats ' + IN[region];
    else if (c[a] >= MAJORITY) text = bold(a, true) + ' would win ' + c[a] + ' seats, a majority of ' + (2 * c[a] - ALL_SEATS);
    else text = bold(a, true) + ' would be the largest party with ' + c[a] + ' seats, ' + (MAJORITY - c[a]) + ' short of a majority';
    R.dek.innerHTML = mine ? 'On your numbers, ' + text + '.' : text + ', if the polls today were the result of a general election.';
    const flips = list.filter(isGain).length, tight = list.filter(s => s.margin < TIGHT).length;
    R.mapdek.innerHTML = '<strong><b>' + tight + '</b> of ' + list.length + ' seats' + (region === GB ? '' : ' ' + IN[region]) + ' would be won by a few hundred votes</strong> <b>' + flips + '</b> would change hands';
  }
  function renderBar() {
    R.majority.hidden = region !== GB;
    if (region !== GB) return;
    const pc = n => (n / 650 * 100).toFixed(3) + '%';
    const bar = (c, figures) => {
      let end = 0;
      return BAR_ORDER.filter(p => p === 'ni' || c[p]).map(p => {
        const n = p === 'ni' ? NI_SEATS : c[p], label = p === 'ni' ? 'Northern Ireland' : name(p);
        // where the majority line crosses a block, its figure sits in the wider part, clear of the line
        const before = 326 - end, after = (end += n) - 326;
        const clear = before > 0 && after > 0 ? ';padding-' + (after > before ? 'left:' + pc(before) : 'right:' + pc(after)) : '';
        return '<i style="width:' + pc(n) + clear + ';background:' + (p === 'ni' ? '#DDDDDD' : fill(p) + ';color:' + on(p)) + '" title="' + label + ' ' + n + '">' + (figures && p !== 'ni' && n >= 20 ? n : '') + '</i>';
      }).join('');
    };
    R.bar.innerHTML = bar(tally(seats, s => s.winner), true);
    R.bar24.innerHTML = bar(tally(seats, holder), false);
  }

  /* ---- seat list and seat card ---------------------------------------------------------------------- */
  function renderList() {
    const q = R.find.value.trim().toLowerCase();
    let list = q ? seats.filter(s => s.name.toLowerCase().includes(q)) : shown();
    if (!q && which === 'changes') list = list.filter(isGain);
    list = list.slice().sort((a, b) => (q ? a.name.localeCompare(b.name) : a.margin - b.margin));
    R.list.innerHTML = list.map(s => '<button type="button" data-code="' + s.code + '" aria-current="' + (s.code === pinned) + '"' + (isGain(s) ? ' class="gain" style="--fill:' + fill(s.winner) + ';--on:' + on(s.winner) + '"' : '') + '><i style="background:' + fill(s.defender) + '"></i>' +
      '<span class="who"><b>' + esc(s.name) + '</b><small>' + short(s.winner) + (isGain(s) ? ' gain from ' + short(s.defender) : ' hold') + '</small></span><span class="f">' + (s.margin < 0.1 ? '&lt;0.1' : f1(s.margin)) + '</span></button>').join('') || '<p>No seats match.</p>';
  }
  function renderSeat() {
    const s = byCode[pinned];
    R.seat.hidden = !s;
    if (!s) return;
    const list = PARTIES.filter(p => s.shares[p] > 0.005 || s.votes[p] > 0.005).sort((a, b) => s.shares[b] - s.shares[a]), top = s.shares[list[0]];
    const chip = p => '<s style="background:' + fill(p) + '"></s>' + name(p);
    R.seat.style.setProperty('--win', fill(s.winner));
    R.seat.innerHTML = '<div class="res">' + chip(s.winner) + (isGain(s) ? ' <em>gain from</em> ' + chip(s.defender) : ' <em>hold</em>') + '</div><h3>' + esc(s.name) + '</h3><div class="reg">' + esc(s.region) + ', lead of ' + lead(s.margin) + ' points</div>' +
      '<button type="button" class="x" aria-label="Close">\u00d7</button><table><thead><tr><th>Party</th><th></th><th>Vote %</th><th>Change</th></tr></thead><tbody>' + list.map(p => {
        const d = (s.shares[p] - s.votes[p]) * 100;
        return '<tr><td><span style="background:' + fill(p) + '"></span>' + short(p) + '</td><td class="b"><i style="width:' + (s.shares[p] / top * 100).toFixed(1) + '%;background:' + fill(p) + '"></i></td><td class="n">' + f1(s.shares[p] * 100) + '</td><td class="n ' + (d >= 0.05 ? 'up' : d <= -0.05 ? 'down' : '') + '">' + signed(d, 1) + '</td></tr>';
      }).join('') + '</tbody></table>';
  }
  function pin(code, zoom) {
    if (map && pinned) map.setFeatureState({ source: 'seats', id: pinned }, { pinned: false });
    pinned = code;
    if (map && code) map.setFeatureState({ source: 'seats', id: code }, { pinned: true });
    renderSeat();
    R.list.querySelectorAll('button').forEach(b => b.setAttribute('aria-current', b.dataset.code === code));
    if (!code) return;
    if (zoom && map) fit([byCode[code]], { padding: 80, maxZoom: 12 });
    R.seat.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
  }
  R.find.addEventListener('input', renderList);
  R.list.addEventListener('click', e => { const b = e.target.closest('button'); if (b) pin(b.dataset.code, true); });
  R.seat.addEventListener('click', e => { if (e.target.closest('.x')) pin(null); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && pinned) pin(null); });

  /* ---- map ------------------------------------------------------------------------------------------- */
  const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SWING = [-20, -15, -10, -5, 5, 10, 15, 20];
  const tint = (hex, t) => 'rgb(' + [1, 3, 5].map(i => Math.round(245 + (parseInt(hex.slice(i, i + 2), 16) - 245) * t)).join(',') + ')';
  const SWING_COLOURS = SWING.concat(Infinity).map((max, i) => {
    const mid = i === 0 ? -20 : i === SWING.length ? 20 : (SWING[i - 1] + max) / 2;
    return tint(mid < 0 ? BE.signal('negative') : BE.signal('positive'), Math.min(Math.abs(mid) / 20, 1));
  });
  function look(s) {
    if (!inRegion(s)) return { fill: '#FFFFFF', opacity: 0.6 };
    if (mode === 'share') return { fill: BE.shareColour(party, s.shares[party] * 100), opacity: 0.85 };
    if (mode === 'swing') { const d = (s.shares[party] - s.votes[party]) * 100, i = SWING.findIndex(b => d < b); return { fill: SWING_COLOURS[i < 0 ? SWING.length : i], opacity: 0.85 }; }
    return { fill: fill(s.winner), opacity: mode === 'changes' ? (isGain(s) ? 0.85 : 0.15) : 0.66 };
  }
  function paint() {
    if (map) seats.forEach(s => map.setFeatureState({ source: 'seats', id: s.code }, look(s)));
    const byParty = mode === 'share' || mode === 'swing', bins = (colours, a, b) => '<div class="bins">' + colours.map(c => '<i style="background:' + c + '"></i>').join('') + '</div><div class="ticks"><span>' + a + '</span><span>' + b + '</span></div>';
    R.partywrap.hidden = !byParty;
    R.legend.hidden = mode === 'winner';
    if (mode === 'changes') R.legend.textContent = 'Seats that change hands, in the winner\u2019s colour. Faint seats are holds.';
    if (mode === 'share') R.legend.innerHTML = name(party) + ' vote share' + bins(BE.shareColours(party), '0%', '60%+');
    if (mode === 'swing') R.legend.innerHTML = name(party) + ' share, change on 2024' + bins(SWING_COLOURS, MINUS + '20pt', '+20pt');
  }
  function fit(list, opt) {
    const b = [[180, 90], [-180, -90]];
    list.forEach(s => { if (!s.box) return; [0, 1].forEach(i => { b[0][i] = Math.min(b[0][i], s.box[0][i]); b[1][i] = Math.max(b[1][i], s.box[1][i]); }); });
    if (b[0][0] <= b[1][0]) map.fitBounds(b, Object.assign({ padding: 20, duration: calm() ? 0 : 700 }, opt));
  }
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('could not load ' + src)); document.head.appendChild(s); });

  async function startMap() {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = MAPLIBRE + '.css';
    document.head.appendChild(css);
    const [geo] = await Promise.all([getJSON(SITE.root + 'assets/constituencies-2024.geojson'), script(MAPLIBRE + '.js'), script(SITE.style + 'be-basemap.js')]);
    geo.features.forEach(f => { const s = byCode[f.properties.PCON24CD]; if (s) s.box = BE.basemap.bounds(f); });
    const pinnedState = ['boolean', ['feature-state', 'pinned'], false], hover = ['boolean', ['feature-state', 'hover'], false], line = BE.basemap.boundary();
    const m = new window.maplibregl.Map({
      container: R.map, attributionControl: false, cooperativeGestures: true, dragRotate: false, pitchWithRotate: false,
      bounds: [[-8.2, 49.8], [1.8, 60.9]], fitBoundsOptions: { padding: 10 },
      style: BE.basemap.style({
        sources: { seats: { type: 'geojson', data: geo, promoteId: 'PCON24CD' } },
        layers: [
          { id: 'seats-fill', type: 'fill', source: 'seats', paint: { 'fill-color': ['to-color', ['feature-state', 'fill'], '#C8C5BE'], 'fill-opacity': BE.basemap.fillOpacity(['number', ['feature-state', 'opacity'], 0.66]) } },
          { id: 'seats-line', type: 'line', source: 'seats', paint: line },
          { id: 'seats-top', type: 'line', source: 'seats', paint: { 'line-color': '#111111', 'line-width': ['case', pinnedState, 2.5, 1.5], 'line-opacity': ['case', ['any', pinnedState, hover], 1, 0] } }
        ]
      })
    });
    m.touchZoomRotate.disableRotation();
    m.keyboard.disableRotation();
    m.addControl(new window.maplibregl.NavigationControl({ showCompass: false }), 'top-left');
    m.addControl({
      onAdd: () => {
        const box = document.createElement('div'), b = document.createElement('button');
        box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
        b.type = 'button'; b.className = 'pr-home'; b.textContent = 'All'; b.setAttribute('aria-label', 'Show the whole area');
        b.addEventListener('click', () => fit(shown()));
        box.appendChild(b);
        return box;
      },
      onRemove: () => {}
    }, 'top-left');
    m.on('error', e => console.warn('Map:', (e.error && e.error.message) || e));

    let over = null;
    const setHover = code => {
      if (over === code) return;
      if (over) m.setFeatureState({ source: 'seats', id: over }, { hover: false });
      over = code;
      if (over) m.setFeatureState({ source: 'seats', id: over }, { hover: true });
      const s = byCode[over];
      m.getCanvas().style.cursor = s ? 'pointer' : '';
      R.hover.hidden = !over;
      if (s) R.hover.innerHTML = '<s style="background:' + fill(s.winner) + '"></s><b>' + esc(s.name) + '</b> ' + short(s.winner) + (isGain(s) ? ' gain from ' + short(s.defender) : ' hold');
      else if (over) R.hover.textContent = 'Northern Ireland, not projected';
    };
    m.on('mousemove', 'seats-fill', e => setHover(e.features[0].properties.PCON24CD));
    m.on('mouseleave', 'seats-fill', () => setHover(null));
    m.on('click', 'seats-fill', e => { const code = e.features[0].properties.PCON24CD; if (byCode[code]) pin(code, false); });

    await new Promise(ok => m.once('style.load', ok));
    map = m;
    R.mapstatus.hidden = true;
    paint();
    if (pinned) { const code = pinned; pinned = null; pin(code, true); } else if (region !== GB) fit(shown());
  }
  function mapWhenNear() {
    const go = () => startMap().catch(e => { console.error(e); R.mapstatus.textContent = 'The map could not be loaded. The seat list still works.'; });
    if (!('IntersectionObserver' in window)) return go();
    const io = new IntersectionObserver(entries => { if (entries.some(x => x.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '600px' });
    io.observe(R.map);
  }

  /* ---- controls ---------------------------------------------------------------------------------------- */
  function segment(el, fn) {
    el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || !live) return;
      el.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      fn(b.dataset.v);
    });
  }
  segment(R.tactical, v => { tactical = v === 'on'; update(); });
  segment(R.source, v => {
    if (!own) own = copy(live);
    polls = v === 'own' ? own : live;
    order = null;
    update();
  });
  segment(R.mode, v => { mode = v; paint(); });
  segment(R.which, v => { which = v; R.find.value = ''; renderList(); });
  R.party.addEventListener('change', () => { party = R.party.value; paint(); });
  R.region.addEventListener('change', () => { region = R.region.value; order = null; pin(null); update(); if (map) fit(shown()); });
  R.csv.addEventListener('click', () => {
    const label = { con: 'Con', lab: 'Lab', ldem: 'LDem', grn: 'Grn', snp: 'SNP', pc: 'PC', ref: 'Reform', oth: 'Other' }, quote = s => '"' + String(s).replace(/"/g, '""') + '"';
    const rows = [['PCON24CD', 'Constituency', 'Region', 'Projected Winner'].concat(PARTIES.map(p => label[p] + ' %'), PARTIES.map(p => label[p] + ' 2024 %')).join(',')];
    seats.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach(s => {
      rows.push([s.code, quote(s.name), quote(s.region), s.winner.toUpperCase()].concat(PARTIES.map(p => f1(s.shares[p] * 100)), PARTIES.map(p => f1(s.votes[p] * 100))).join(','));
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv' }));
    a.download = 'britain_predicts_' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  /* ---- start ----------------------------------------------------------------------------------------------- */
  order = ['lab', 'con', 'ldem', 'snp', 'ref', 'oth', 'grn', 'pc'];
  buildTiles();
  R.tiles.classList.add('loading');
  order = null;

  MODEL.load().then(d => {
    seats = d.seats;
    seats.forEach(s => { byCode[s.code] = s; });
    live = d.polls;
    live[GB].snp = live.Scotland.snp;
    live[GB].pc = live.Wales.pc;
    polls = live;
    R.region.innerHTML = [GB].concat(REGIONS).map(r => '<option value="' + r + '">' + (r === GB ? 'All of Britain' : r) + '</option>').join('');
    R.region.value = GB;
    R.region.disabled = R.csv.disabled = false;
    R.party.innerHTML = ['lab', 'con', 'ref', 'ldem', 'grn', 'snp', 'pc'].map(p => '<option value="' + p + '">' + name(p) + '</option>').join('');
    update();
    mapWhenNear();
    /* The sheet carries no date, so show the Poll Tracker's, and only while the two agree. */
    getJSON(BENMA + 'trackers/vi_westminster_24/data/page.json').then(index => {
      const g = index.groups.find(x => x.id === 'overall'), day = new Date(g.end * 864e5);
      if (Object.keys(g.latest).every(k => { const p = BE.key(k); return p in live[GB] && Math.abs(live[GB][p] - g.latest[k]) < 0.11; }))
        R.updated.textContent = 'Latest data: ' + day.getUTCDate() + ' ' + MONTH[day.getUTCMonth()] + ' ' + day.getUTCFullYear();
    }).catch(() => {});
  }).catch(e => {
    console.error(e);
    R.dek.textContent = 'The forecast could not be loaded. Refresh the page to try again.';
    R.mapstatus.textContent = '';
  });

  getJSON(BENMA + 'site/articles.json').then(feed => {
    const items = (feed.items || []).filter(a => a.title && a.url), related = a => /model|predict|tactical|by-election|polls/i.test(a.title + ' ' + a.desc);
    const list = items.filter(related).slice(0, 4).concat(items.filter(a => !related(a))).slice(0, 4);
    if (!list.length) return;
    R.arts.innerHTML = list.map(a => {
      const d = a.date ? a.date.split('-') : null;
      return '<article><div class="tr-label">' + (related(a) ? 'Related' : 'Latest') + (d ? ' · ' + +d[2] + ' ' + MONTH[d[1] - 1].slice(0, 3) + ' ' + d[0] : '') + '</div><h3><a href="' + esc(a.url) + '">' + esc(a.title) + '</a></h3><p>' + esc(a.desc) + '</p></article>';
    }).join('');
    R.artsec.hidden = false;
  }).catch(() => {});
})();
