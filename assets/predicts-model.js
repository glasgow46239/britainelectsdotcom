/* Britain Predicts: the seat model and its data. No page code in here; assets/predicts.js draws the page.

   The model (optionC and applyTacticalVoting) and its constants are copied unchanged from
   glasgow46239/britainpredicts, iframe3_map.html. If the model changes in one place, change it in the other
   until the old page is retired.

   Inputs are the published tabs of the "Britain Predicts V.5" Google Sheet, plus results_2024.csv in
   glasgow46239/britainpredicts:
     headline            current vote shares, GB-wide and for each nation and region
     multipliers         each seat's swing multipliers and floors
     override            by-election and local-election results used in place of the 2024 result
     standing            which parties stand where
     tactical_*          party positions, hand-set transfers and per-seat intensity (all optional)

   BE_PREDICTS.load()    -> Promise of { seats, polls }; polls is { region: { party: share } }
   BE_PREDICTS.run(polls, tactical)   updates winner, margin (points) and shares (0 to 1) on every seat */
(function () {
  'use strict';
  const SHEET = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQW16UGOaAXAU_5uJMfFYEget3SV4u1qklugRW17lNCAIPUKoGLcqoJNGdXkQU6LqGluamK-EDq1eWQ/pub?single=true&output=csv&gid=';
  const RESULTS_URL = 'https://raw.githubusercontent.com/glasgow46239/britainpredicts/main/results_2024.csv';
  const TABS = { polls: 0, params: 1932049493, overrides: 322317408, standing: 804182419, positions: 2070464065, affinity: 789919651, intensity: 1557796036 };
  const REGIONS = ['Scotland', 'Wales', 'Northern England', 'Midlands', 'Southern England', 'London'];

  const WM = {Con:'con',Lab:'lab',LDem:'ldem',LD:'ldem',Grn:'grn',Green:'grn',SNP:'snp',PC:'pc',Reform:'ref',Ref:'ref',Ind:'oth',Other:'oth',Oth:'oth',Alba:'oth',Speaker:'oth',SDLP:'oth',UUP:'oth',DUP:'oth',SF:'oth',Alliance:'oth',APNI:'oth',TUV:'oth',RSTR:'oth'};
  const MP = ['con','lab','ldem','grn','snp','pc','ref','oth'];
  const FRESH = {con:12,lab:10,ldem:8,grn:5,snp:18,pc:12,ref:16,oth:3};
  const BASELINE_2024 = {
    'GB-wide':         {con:23.7,lab:33.7,ldem:12.2,grn:6.4, snp:2.5, pc:0.7, ref:14.3,oth:6.2},
    'Scotland':        {con:12.7,lab:35.3,ldem:9.7, grn:3.8, snp:30.0,pc:0,   ref:7.0, oth:1.5},
    'Wales':           {con:18.2,lab:37.0,ldem:6.5, grn:4.7, snp:0,   pc:14.8,ref:16.9,oth:1.9},
    'Northern England':{con:19.6,lab:43.6,ldem:6.9, grn:7.2, snp:0,   pc:0,   ref:17.4,oth:5.3},
    'Southern England':{con:29.7,lab:26.5,ldem:19.4,grn:7.1, snp:0,   pc:0,   ref:15.1,oth:2.1},
    'Midlands':        {con:27.7,lab:35.2,ldem:7.3, grn:6.4, snp:0,   pc:0,   ref:18.6,oth:4.8},
    'London':          {con:20.6,lab:43.0,ldem:11.0,grn:10.0,snp:0,   pc:0,   ref:8.7, oth:6.7},
  };

  // Seed party positions — used until POSITIONS_URL is set, and as the
  // fallback for any party missing a row in that sheet.
  const DEFAULT_POSITIONS = {
    con:  { econ: 0.6,  temper: 0.2,  willingness: 0.45, abstain: 0.35 },
    ref:  { econ: 0.5,  temper: 0.9,  willingness: 0.25, abstain: 0.10 },
    lab:  { econ: -0.5, temper: 0.15, willingness: 0.40, abstain: 0.20 },
    ldem: { econ: -0.2, temper: 0.15, willingness: 0.70, abstain: 0.10 },
    grn:  { econ: -0.8, temper: 0.35, willingness: 0.75, abstain: 0.10 },
    snp:  { econ: -0.4, temper: 0.30, willingness: 0.30, abstain: 0.15 },
    pc:   { econ: -0.4, temper: 0.30, willingness: 0.30, abstain: 0.15 },
    oth:  { econ: 0,    temper: 0.5,  willingness: 0.20, abstain: 0.30 },
  };

  // Manual affinity overrides (fractions 0-1) — sparse by design. Only pairs
  // listed here skip the compass calculation; everything else is derived.
  const DEFAULT_AFFINITY = {};

  // Squeeze shape.
  const D_SCALE               = 1.0;  // compass-distance normaliser
  const PROTEST_FLOOR         = 0.12; // small "anyone but them" weight even for ideologically distant allies
  const CLOSENESS_SCALE       = 0.30; // squeeze fades to 0 once the leader is >30pts clear of the strongest trailing party
  const MAX_SQUEEZE_FRACTION  = 0.65; // hard ceiling: no donor party ever loses more than 65% of its vote tactically

  let PARAMS = {}, OVERRIDES = {}, STANDING = {}, POLL_MAP = {}, SEATS = [];
  let POSITIONS = DEFAULT_POSITIONS, AFFINITY = DEFAULT_AFFINITY, SEAT_INTENSITY = {};
  let TACTICAL_ENABLED = true;
  const GLOBAL_INTENSITY = 1;

  function optionC(seat) {
    const code = seat.code;
    const p    = PARAMS[code] || {};
    const ovr  = OVERRIDES[code] || {};
    const std  = STANDING[code];
    const base = seat.votes;
    const regPoll = POLL_MAP[seat.region] || POLL_MAP['GB-wide'] || {};
    const regBase = BASELINE_2024[seat.region] || BASELINE_2024['GB-wide'];
    const raw = {};

    MP.forEach(party => {
      // If no standing row: only parties who stood in 2024 are standing by default
      const isStanding = std ? std[party] : (base[party] > 0);
      if (!isStanding) { raw[party] = 0; return; }

      const override = ovr[party];
      let local, refLevel;
      if (override) {
        // A by-election/local-election override: local baseline is the
        // recorded result, and — when a reference poll was recorded — swing
        // is measured from that snapshot instead of the 2024 baseline, so
        // the seat rides current polling instead of freezing at the result.
        // No reference poll recorded -> old behaviour, a flat pin (swing 0).
        local    = override.result / 100;
        refLevel = override.refPoll != null ? override.refPoll / 100 : (regPoll[party] || 0) / 100;
      } else {
        local    = base[party] || 0;
        if (local === 0) local = (FRESH[party] || 3) / 100; // standing but didn't contest 2024
        refLevel = (regBase[party] || 0) / 100;
      }

      const poll  = (regPoll[party] || 0) / 100;
      const swing = poll - refLevel;
      const hd    = Math.max(0, 1 - local);
      const mult  = Math.min(1.7, Math.max(0.25, parseFloat(p[party + '_multiplier'] || 1) || 1));
      const frac  = parseFloat(p[party + '_fraction'] || 0.2) || 0.2;
      const floor = local * frac;
      raw[party]  = Math.max(floor, Math.max(0, local + swing * hd * 2 * mult));
    });

    // Hard pins (override present, no reference poll recorded) keep their
    // exact entered value untouched by normalisation; everything else —
    // ordinary seats and poll-tracking overrides alike — is scaled to fill
    // whatever's left, same as the rest of the model.
    const hardPinned = MP.filter(party => ovr[party] && ovr[party].refPoll == null);
    if (hardPinned.length > 0) {
      const pinnedTotal = hardPinned.reduce((s, party) => s + (raw[party] || 0), 0);
      const free        = MP.filter(party => !hardPinned.includes(party));
      const freeTotal   = free.reduce((s, party) => s + (raw[party] || 0), 0);
      const scale       = freeTotal > 0 ? Math.max(0, 1 - pinnedTotal) / freeTotal : 0;
      free.forEach(party => raw[party] = (raw[party] || 0) * scale);
    } else {
      const tot = MP.reduce((s, party) => s + (raw[party] || 0), 0);
      if (tot > 0) MP.forEach(party => raw[party] = (raw[party] || 0) / tot);
    }

    // Tactical voting — second pass on top of Option C's own swung shares.
    // Runs even in seats with an override: applyTacticalVoting protects the
    // specific overridden parties from moving, but leaves everyone else in
    // the seat free to squeeze against each other normally.
    const tactical = applyTacticalVoting(seat, raw);

    const sorted = MP.slice().sort((a, b) => (tactical[b] || 0) - (tactical[a] || 0));
    return { winner: sorted[0], margin: ((tactical[sorted[0]] || 0) - (tactical[sorted[1]] || 0)) * 100, shares: tactical };
  }

  // ============================================================
  // TACTICAL VOTING
  // ============================================================
  // Compass model: each party sits on an (econ, temper) position. For a donor
  // party "from" considering a trailing rival "to" as somewhere to lend votes,
  // its weight is how much closer "to" is to "from" than the seat's leader is
  // (relCloseness), plus a small flat "anyone but them" floor scaled by how
  // repugnant the leader is to "from" (so a little always leaks toward a
  // viable ally even when it's not the ideologically closest one — this is
  // what lets, say, a Con voter send a smidge to Labour specifically in a
  // Lab/Reform marginal, without it happening in a Lab/Con marginal). A
  // manual "Tactical Affinity" sheet entry overrides the computed weight for
  // that specific pair.
  //
  // A party only ever lends "up" to a rival that's at least as strong as
  // itself in that seat — never down to a weaker one. The total fraction of
  // a party's vote that can leak at all is capped by its own willingness and
  // by how attractive its best available option is (maxWeight) — not by
  // summing affinities across every possible recipient, which would let a
  // party with several so-so options leak an implausibly large share. Some
  // of what leaks doesn't transfer anywhere (per-party "abstain" share) —
  // it just evaporates, and the seat is renormalised back to 100% after.
  function relCloseness(from, to, leader) {
    const pf = POSITIONS[from], pt = POSITIONS[to], pl = POSITIONS[leader];
    if (!pf || !pt || !pl || from === leader) return 0;
    const distTo     = Math.hypot(pf.econ - pt.econ, pf.temper - pt.temper);
    const distLeader = Math.hypot(pf.econ - pl.econ, pf.temper - pl.temper);
    if (distLeader <= 0) return 0;
    return Math.max(0, Math.min(1, (distLeader - distTo) / distLeader));
  }

  function repugnance(from, leader) {
    const pf = POSITIONS[from], pl = POSITIONS[leader];
    if (!pf || !pl) return 0;
    return Math.max(0, Math.min(1, Math.hypot(pf.econ - pl.econ, pf.temper - pl.temper) / D_SCALE));
  }

  function candidateWeight(from, to, leader) {
    const manual = AFFINITY[from] && AFFINITY[from][to];
    if (manual != null) return manual; // hand-set override, used as-is
    const w = relCloseness(from, to, leader) + PROTEST_FLOOR * repugnance(from, leader);
    return Math.max(0, Math.min(1, w));
  }

  function applyTacticalVoting(seat, shares) {
    if (!TACTICAL_ENABLED) return shares;

    // Only TRUE hard pins (an override with no reference poll — an explicit
    // "don't touch this number") are protected from tactical voting. A
    // poll-tracking override (has a reference poll) is just a better
    // baseline, same role a party's 2024 result plays normally — it fully
    // participates as a donor and recipient like anyone else. In practice
    // this means a seat with several poll-tracking overrides (the common
    // case — overriding most of a seat's parties at once from a by-election
    // or local election) still squeezes normally; only genuinely frozen
    // parties sit out.
    const seatOvr = OVERRIDES[seat.code] || {};
    const protectedParties = new Set(
      Object.keys(seatOvr).filter(party => seatOvr[party].refPoll == null)
    );

    const sorted = MP.slice().sort((a, b) => (shares[b] || 0) - (shares[a] || 0));
    const leader = sorted[0];
    const trailing = sorted.slice(1).filter(p => (shares[p] || 0) > 0.001);
    if (trailing.length < 2) return shares; // nothing to squeeze between

    const margin = (shares[leader] || 0) - (shares[trailing[0]] || 0);
    const closeness = Math.max(0, 1 - margin / CLOSENESS_SCALE);
    if (closeness <= 0) return shares;

    const seatIntensity = SEAT_INTENSITY[seat.code] != null ? SEAT_INTENSITY[seat.code] : 1;
    const intensity = seatIntensity * GLOBAL_INTENSITY;
    if (intensity <= 0) return shares;

    const adjusted = Object.assign({}, shares);
    trailing.forEach(from => {
      if (protectedParties.has(from)) return; // overridden parties never donate
      // Only lend "up" — to a rival at least as strong as yourself in this seat.
      const candidates = trailing.filter(to =>
        to !== from && !protectedParties.has(to) && (shares[to] || 0) >= (shares[from] || 0)
      );
      if (!candidates.length) return;

      const weights = {};
      let totalWeight = 0, maxWeight = 0;
      candidates.forEach(to => {
        const w = candidateWeight(from, to, leader);
        if (w > 0) { weights[to] = w; totalWeight += w; maxWeight = Math.max(maxWeight, w); }
      });
      if (totalWeight <= 0) return;

      const willingness = (POSITIONS[from] && POSITIONS[from].willingness) || 0;
      const leakFraction = Math.min(MAX_SQUEEZE_FRACTION, willingness * maxWeight * closeness * intensity);
      const totalLeak = (shares[from] || 0) * leakFraction;
      if (totalLeak <= 0) return;

      const abstainShare = (POSITIONS[from] && POSITIONS[from].abstain) || 0;
      const transferPool = totalLeak * (1 - abstainShare);
      candidates.forEach(to => {
        const w = weights[to]; if (!w) return;
        adjusted[to] = (adjusted[to] || 0) + transferPool * (w / totalWeight);
      });
      adjusted[from] = Math.max(0, (adjusted[from] || 0) - totalLeak);
    });

    // Abstention removes votes without handing them to anyone — renormalise
    // the seat back to 100%. Overridden parties are held exact, same as in
    // optionC(): everyone else absorbs the renormalisation instead.
    if (protectedParties.size > 0) {
      const protectedTotal = [...protectedParties].reduce((s, p) => s + (adjusted[p] || 0), 0);
      const free = MP.filter(p => !protectedParties.has(p));
      const freeTotal = free.reduce((s, p) => s + (adjusted[p] || 0), 0);
      const scale = freeTotal > 0 ? Math.max(0, 1 - protectedTotal) / freeTotal : 0;
      free.forEach(p => adjusted[p] = (adjusted[p] || 0) * scale);
    } else {
      const tot = MP.reduce((s, p) => s + (adjusted[p] || 0), 0);
      if (tot > 0) MP.forEach(p => adjusted[p] = (adjusted[p] || 0) / tot);
    }
    return adjusted;
  }

  /* ---- loading ------------------------------------------------------------------------------- */
  function parseCSV(text) {
    const rows = [];
    let row = [], cur = '', quoted = false;
    text = text.replace(/\r/g, '') + '\n';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',') { row.push(cur.trim()); cur = ''; }
      else if (ch === '\n') { row.push(cur.trim()); if (row.some(Boolean)) rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    const head = rows.shift() || [];
    return rows.map(r => Object.fromEntries(head.map((k, i) => [k, r[i] || ''])));
  }
  async function getCSV(url) {
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout(15000) });
        if (!r.ok) throw new Error(r.status + ' ' + url);
        return parseCSV(await r.text());
      } catch (e) {
        if (attempt === 3) throw e;
        await new Promise(done => setTimeout(done, 800 * (attempt + 1)));
      }
    }
  }
  const tab = name => getCSV(SHEET + TABS[name]);
  const optional = name => tab(name).catch(e => { console.warn('Britain Predicts: using defaults for ' + name, e); return []; });
  const num = v => { const n = parseFloat(v); return isNaN(n) ? null : n; };
  const byCode = (rows, fn) => { const out = {}; rows.forEach(r => { const v = r.PCON24CD && fn(r); if (v != null) out[r.PCON24CD] = v; }); return out; };

  async function load() {
    const [results, polls, params, overrides, standing, positions, affinity, intensity] = await Promise.all([
      getCSV(RESULTS_URL), tab('polls'), tab('params'), tab('overrides'), tab('standing'),
      optional('positions'), optional('affinity'), optional('intensity')]);

    PARAMS = byCode(params, r => r);
    STANDING = byCode(standing, r => Object.fromEntries(MP.map(p => [p, r[p] !== '0'])));
    SEAT_INTENSITY = byCode(intensity, r => num(r.intensity));
    /* {party}_ref is the regional poll level when the result was recorded: with it the seat moves with the
       polls from there; without it the result is held fixed. */
    OVERRIDES = byCode(overrides, r => {
      const o = {};
      MP.forEach(p => { const v = num(r[p]); if (v > 0) o[p] = { result: v, refPoll: num(r[p + '_ref']) }; });
      return Object.keys(o).length ? o : null;
    });
    if (positions.length) POSITIONS = Object.fromEntries(positions.map(r => [r.party.toLowerCase(), {
      econ: num(r.econ) || 0, temper: num(r.temper) == null ? 0.5 : num(r.temper), willingness: num(r.willingness) || 0, abstain: num(r.abstain) || 0 }]));
    if (affinity.length) AFFINITY = Object.fromEntries(affinity.map(r => {
      const to = {};
      MP.forEach(p => { const v = num(r[p]); if (v > 0) to[p] = v / 100; });
      return [Object.values(r)[0].toLowerCase(), to];
    }));

    const pollMap = {};
    polls.forEach(r => {
      if (!r.region) return;
      pollMap[r.region] = Object.fromEntries(MP.map(p => [p, (num(r[p + '_pct']) || 0) + (p === 'oth' ? num(r.rstr_pct) || 0 : 0)]));
    });
    if (!['GB-wide', ...REGIONS].every(r => pollMap[r])) throw new Error('Britain Predicts: a region is missing from the polling tab');

    SEATS = results.filter(r => REGIONS.includes(r.region)).map(r => ({
      code: r.PCON24CD, name: r['Constituency name'], region: r.region, defender: WM[r.Winner] || 'oth',
      votes: Object.fromEntries(MP.map(p => [p, ((num(r[p + '_pct']) || 0) + (p === 'oth' ? (num(r.rstr_pct) || 0) + (num(r.ind_pct) || 0) : 0)) / 100])),
      winner: null, margin: 0, shares: {},
    }));
    return { seats: SEATS, polls: pollMap };
  }

  function run(polls, tactical) {
    POLL_MAP = polls;
    TACTICAL_ENABLED = tactical;
    SEATS.forEach(seat => Object.assign(seat, optionC(seat)));
  }

  const api = { load, run, parties: MP, regions: REGIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.BE_PREDICTS = api;
})();
