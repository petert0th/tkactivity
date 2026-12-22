/* rákrák pleplep!!! game logic. One game mode: forest trail + dice + stepping.
   The whole game state (S) is one object, saved to localStorage after every change,
   so a reload (or opening the word panel) resumes exactly where it was, and the die cannot be re-rolled. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const KEY = 'rakrak_game_state';
  const COLORS = ['#2f9e55', '#8756d1', '#d9453b', '#3b7fd9', '#f0c93a', '#f08a2b', '#f4f0e4', '#8a5a35'];
  const TEXTC = ['#fff', '#fff', '#fff', '#fff', '#14271d', '#14271d', '#14271d', '#fff'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = window.WordStore, TYPES = store.types;

  /* ---------- state ---------- */
  const fresh = () => ({ phase: 'setup', teams: [], duration: 60, steps: 40, duel: false, fin: [null, null], decider: false, pos: [], turn: 0, round: 1, roll: null, current: null, shown: false, seen: false, used: {}, remaining: 60, winner: null, msg: '' });

  function sanitize(r) {
    const d = fresh(); if (!r || typeof r !== 'object') return d;
    d.teams = Array.isArray(r.teams) ? r.teams.filter(x => typeof x === 'string').slice(0, 8) : [];
    d.duration = [0, 60, 90, 120].includes(r.duration) ? r.duration : 60;
    d.steps = [30, 40, 50].includes(r.steps) ? r.steps : 40;
    d.pos = d.teams.map((_, i) => Number.isInteger(r.pos && r.pos[i]) ? Math.min(d.steps - 1, Math.max(0, r.pos[i])) : 0);
    d.remaining = d.duration;
    d.duel = !!r.duel && d.teams.length === 2;
    if (d.duel) { d.decider = !!r.decider; if (Array.isArray(r.fin)) d.fin = [0, 1].map(i => Number.isInteger(r.fin[i]) && r.fin[i] >= 0 ? r.fin[i] : null); }
    if ((r.phase === 'play' || r.phase === 'over') && d.teams.length >= 2) {
      d.phase = r.phase;
      d.turn = Number.isInteger(r.turn) && r.turn >= 0 && r.turn < d.teams.length ? r.turn : 0;
      d.round = Number.isInteger(r.round) && r.round > 0 ? r.round : 1;
      d.roll = Number.isInteger(r.roll) && r.roll >= 1 && r.roll <= 6 ? r.roll : null;
      if (d.roll !== null) {
        if (r.current && typeof r.current.word === 'string' && typeof r.current.type === 'string') d.current = { type: r.current.type, word: r.current.word };
        else d.roll = null;
      }
      d.shown = d.roll !== null && !!r.shown; d.seen = d.roll !== null && (!!r.seen || d.shown);
      if (r.used && typeof r.used === 'object') for (const k of Object.keys(r.used)) if (Array.isArray(r.used[k])) d.used[k] = r.used[k].filter(x => typeof x === 'string');
      d.remaining = Number.isInteger(r.remaining) && r.remaining >= 0 && r.remaining <= d.duration ? r.remaining : d.duration;
      if (d.phase === 'over') { if (Number.isInteger(r.winner) && r.winner >= 0 && r.winner < d.teams.length) d.winner = r.winner; else d.phase = 'play'; }
      d.msg = typeof r.msg === 'string' ? r.msg : '';
    }
    return d;
  }
  function load() { try { return sanitize(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { return fresh(); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode: the game carries on in memory */ } }

  let S = load(), tick = null, busy = false, rolling = false, choosing = false, animToken = 0, layout = null;

  /* ---------- game rules ---------- */
  function pickWord() {
    const pool = store.pool, ok = TYPES.filter(t => pool[t] && pool[t].length);
    if (!ok.length) return { type: TYPES[0], word: 'Üres szólista!' };
    const type = ok[Math.floor(Math.random() * ok.length)], used = S.used[type] || (S.used[type] = []);
    let left = pool[type].filter(w => !used.includes(w));
    if (!left.length) { used.length = 0; left = pool[type]; }   // category exhausted: start over
    const word = left[Math.floor(Math.random() * left.length)]; used.push(word);   // a word is drawn only once per category per game
    return { type, word };
  }
  /* New turn = next team. This is the only place (besides starting a new game) where the die is released. */
  function advance() {
    S.turn = (S.turn + 1) % S.teams.length; S.round++; S.shown = false; S.seen = false; S.remaining = S.duration;
    if (S.duel && S.turn !== 0) S.current = pickWord();          // duel: the roll is shared within a round, the word is new
    else { S.roll = null; S.current = null; }
  }
  function resetRun() { S.pos = S.teams.map(() => 0); S.turn = 0; S.round = 1; S.roll = null; S.current = null; S.shown = false; S.seen = false; S.used = {}; S.winner = null; S.remaining = S.duration; S.msg = ''; S.fin = [null, null]; S.decider = false; }

  function rollDice() {
    if (busy || rolling || S.phase !== 'play' || S.roll !== null) return;   // once per round; the lock is synchronous, so a double click cannot get through
    S.roll = 1 + Math.floor(Math.random() * 6);
    S.current = pickWord(); S.shown = false; S.seen = false; S.remaining = S.duration; S.msg = '';
    save();
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { if (window.SFX) SFX.roll(450); renderTurn(); return; }
    rolling = true; renderTurn(); if (window.SFX) SFX.roll(1300); tumble(S.roll, () => { rolling = false; renderTurn(); });
  }
  /* Duel: the winner is decided at the end of the round (after the second player). The first player reaching the finish does not end the game. */
  function duelEnd(t, msg) {
    const [a, b] = S.fin;
    if (t === 0) {
      advance(); S.msg = a === null ? msg : (S.decider ? '✅ ' : '🏁 ') + S.teams[0] + (S.decider ? ' megoldotta a döntő kört.' : ' beért a célba!') + ' ' + S.teams[1] + ' még egy kört kap.';
      return;
    }
    if (a === null && b === null) { advance(); S.msg = msg; return; }
    if (a !== null && b !== null && a === b) {                  // tie: decider round, both stones stay on the finish
      S.fin = [null, null]; S.decider = true; S.pos = S.teams.map(() => S.steps - 1); advance();
      S.msg = '⚖️ Holtverseny! Döntő kör: az nyer, aki megoldja, miközben a másik nem.'; return;
    }
    const w = b === null ? 0 : a === null ? 1 : (a > b ? 0 : 1), both = a !== null && b !== null;
    S.phase = 'over'; S.winner = w;
    S.msg = '🏆 ' + S.teams[w] + ' nyert!' + (both ? ' Mindketten beértek, de neki több ideje maradt.' : '');
  }
  /* With 3+ teams (not duel), after a success we ask which team guessed the word. */
  function success() {
    if (busy || S.phase !== 'play' || !S.seen) return;
    if (S.teams.length >= 3 && !S.duel) { stopTimer(); choosing = true; renderTurn(); return; }
    settle(null);
  }
  function settle(g) {
    if (busy || S.phase !== 'play' || !S.seen) return;
    choosing = false; stopTimer();
    const t = S.turn, from = S.pos[t], to = Math.min(S.steps - 1, from + S.roll), before = S.pos.slice();
    const gt = g !== null && g !== t && g >= 0 && g < S.teams.length ? g : null, gfrom = gt === null ? 0 : S.pos[gt], gto = gt === null ? 0 : Math.min(S.steps - 1, gfrom + Math.ceil(S.roll / 2));
    S.pos[t] = to;                                                // the real position changes here; the stone is drawn from it
    if (gt !== null) S.pos[gt] = gto;                             // the guessing team moves half the roll, rounded up
    const w = S.teams[t], n = to - from, extra = gt === null ? '.' : ', ' + S.teams[gt] + ' pedig ' + (gto - gfrom) + ' mezőt, mert ő találta ki.';
    if (S.duel) { if (to === S.steps - 1) S.fin[t] = S.duration ? S.remaining : 0; duelEnd(t, '🏆 ' + w + (n ? ' ' + n + ' mezőt lépett előre.' : ' megoldotta.')); }
    else if (to === S.steps - 1) { S.phase = 'over'; S.winner = t; S.msg = '🏆 ' + w + ' nyert! Gratulálunk a kérdéses méltósághoz.'; }
    else if (gt !== null && gto === S.steps - 1) { S.phase = 'over'; S.winner = gt; S.msg = '🏆 ' + S.teams[gt] + ' nyert: a kitalálással ért célba! Gratulálunk a kérdéses méltósághoz.'; }
    else { advance(); S.msg = '🏆 ' + w + ' ' + n + ' mezőt lépett előre' + extra; }
    save();
    if (gt !== null && gto !== gfrom) { const mid = S.pos.slice(); mid[gt] = gfrom; moveStone(t, before, from, to, () => moveStone(gt, mid, gfrom, gto)); }
    else moveStone(t, before, from, to);
  }
  function pass() {
    if (busy || S.phase !== 'play') return;
    stopTimer();
    choosing = false; const w = S.teams[S.turn]; if (S.duel) duelEnd(S.turn, '⏭ ' + w + ' passzolt.'); else { advance(); S.msg = '⏭ ' + w + ' passzolt.'; }
    save(); renderTurn(); renderStones();
  }
  function startGame() {
    if (S.teams.length < 2) { alert('Adj hozzá legalább két csapatot!'); return; }
    S.duration = +$('duration').value; S.steps = +$('length').value; S.duel = S.teams.length === 2 && $('duel').checked;
    resetRun(); S.phase = 'play'; save(); renderAll();
  }
  function startNewGame() {
    if (S.phase === 'setup') {                                   // on the setup screen the logo clears everything: teams, settings
      const dirty = S.teams.length || $('teamName').value || $('duration').value !== '60' || $('length').value !== '40' || $('duel').checked;
      if (!dirty) return;
      if (!window.confirm('Biztosan törlöd a csapatokat és a beállításokat?')) return;
      S.teams = []; S.pos = []; S.duration = 60; S.steps = 40; S.duel = false; resetRun(); S.msg = ''; $('teamName').value = ''; save(); renderAll();
      return;
    }
    if (!window.confirm('Biztosan új játékot indítasz? A mostani játék állapota elveszik.')) return;
    stopTimer(); animToken++; busy = false; choosing = false;
    resetRun(); S.phase = 'setup'; S.msg = ''; save(); renderAll();
  }
  function deleteTeam(i) {
    if (S.phase !== 'setup' || !S.teams[i]) return;
    if (!window.confirm('Biztosan törlöd ezt a csapatot?')) return;
    S.teams.splice(i, 1); S.pos.splice(i, 1); save(); renderSetup();
  }
  function addTeam() {
    if (S.teams.length >= 8) { alert('Legfeljebb 8 csapat lehet.'); return; }
    const taken = n => S.teams.some(t => t.toLocaleLowerCase('hu') === n.toLocaleLowerCase('hu'));
    let name = $('teamName').value.trim();
    if (!name) { let k = 1; while (taken('Csapat ' + k)) k++; name = 'Csapat ' + k; }
    if (taken(name)) { alert('Ilyen nevű csapat már van!'); return; }
    S.teams.push(name); S.pos.push(0);
    $('teamName').value = ''; save(); renderSetup();
  }

  /* ---------- timer ---------- */
  const PIPS = [0, [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
  const fmt = () => S.duration ? String(Math.floor(S.remaining / 60)).padStart(2, '0') + ':' + String(S.remaining % 60).padStart(2, '0') : '∞';
  function stopTimer() { if (tick) { clearInterval(tick); tick = null; } }
  function toggleTimer() {
    if (busy || S.phase !== 'play' || !S.seen || !S.duration) return;
    if (tick) { stopTimer(); renderTurn(); return; }
    if (S.remaining <= 0) return;
    tick = setInterval(() => {
      S.remaining--;
      if (S.remaining <= 0) { S.remaining = 0; stopTimer(); S.msg = '⏰ Lejárt az idő! A csapat dönt.'; if (window.SFX) SFX.alarm(); }
      save(); renderTurn();
    }, 1000);
    renderTurn();
  }

  /* ---------- UI ---------- */
  function renderSetup() {
    $('teamList').innerHTML = S.teams.map((t, i) => `<div class="team"><span class="dot" style="--c:${COLORS[i]}"></span>${esc(t)}<button class="pink" data-del="${i}" title="Csapat törlése" aria-label="${esc(t)} törlése">✕</button></div>`).join('');
    $('duration').value = S.duration; $('length').value = S.steps;
    $('duelRow').classList.toggle('hidden', S.teams.length !== 2); $('duel').checked = S.duel && S.teams.length === 2;
  }
  /* Controls unfold in order: roll → reveal → timer + "Kitaláltuk". Whatever is not available yet is hidden. Restarts every turn. */
  /* 3D die: 6 faces; the rolled face is rotated to the top, viewed from above at an angle */
  const TILT = 'rotateX(-55deg)';
  const TOPROT = { 1: [0, 0], 2: [90, 0], 5: [-90, 0], 3: [0, -90], 4: [0, 90], 6: [180, 0] };   // [rotateX, rotateZ] that bring the given face to the top
  const dieT = (n, sy = 0, sx = 0) => { const r = TOPROT[n]; return `${TILT} rotateY(${sy}deg) rotateX(${sx}deg) rotateX(${r[0]}deg) rotateZ(${r[1]}deg)`; };
  function faceHTML(n, q) { return `<div class="face f${n}${q ? ' q' : ''}">` + (q ? '?' : Array.from({ length: 9 }, (_, i) => `<i${PIPS[n].includes(i) ? ' class="on"' : ''}></i>`).join('')) + '</div>'; }
  let dieShown;
  function setDie(n) {
    const cube = $('cube'); if (dieShown === n) return; dieShown = n;
    stopDieAnim();
    cube.innerHTML = [1, 2, 3, 4, 5, 6].map(k => faceHTML(k, n === null && k === 1)).join('');
    cube.style.transform = dieT(n === null ? 1 : n);
  }
  /* The tumble runs on requestAnimationFrame with an inline transform set every frame (not the Web Animations API),
     because iOS Safari handles that more reliably for 3D transforms. */
  let dieRaf = 0;
  function stopDieAnim() { if (dieRaf) cancelAnimationFrame(dieRaf); dieRaf = 0; $('die').style.transform = ''; }
  function tumble(n, done) {
    const cube = $('cube'), d = $('die'), T = 1300; dieShown = n; stopDieAnim();
    cube.innerHTML = [1, 2, 3, 4, 5, 6].map(k => faceHTML(k, false)).join('');
    const sy = (Math.random() < .5 ? -1 : 1) * (360 + Math.floor(Math.random() * 2) * 360), sx = (Math.random() < .5 ? -1 : 1) * (540 + Math.floor(Math.random() * 2) * 360);
    const ease = t => 1 - Math.pow(1 - t, 3);
    let fin = false;
    const end = () => { if (fin) return; fin = true; stopDieAnim(); cube.style.transform = dieT(n); done(); };
    const t0 = performance.now();
    cube.style.transform = dieT(n, sy, sx);
    const frame = now => {
      if (fin) return;
      const t = Math.min(1, (now - t0) / T), p = 1 - ease(t);
      cube.style.transform = dieT(n, sy * p, sx * p);
      const hop = t < .62 ? Math.sin(Math.PI * t / .62) : 0, hop2 = t >= .62 && t < 1 ? Math.sin(Math.PI * (t - .62) / .38) * .26 : 0;
      d.style.transform = `translateY(${(-34 * (hop + hop2)).toFixed(1)}px) scale(${(1 + .12 * hop).toFixed(3)})`;
      if (t < 1) dieRaf = requestAnimationFrame(frame); else end();
    };
    dieRaf = requestAnimationFrame(frame);
    setTimeout(end, T + 400);                                   // if the tab is in the background and rAF is paused, the finish still runs
  }
  function renderTurn() {
    const over = S.phase === 'over', has = S.roll !== null, seen = has && S.seen && !over, t = over ? S.winner : S.turn, hide = (id, on) => $(id).classList.toggle('hidden', on);
    $('turnBadge').innerHTML = `<span class="dot" style="--c:${COLORS[t]}"></span> ${esc(S.teams[t])}`;
    if (!rolling) { $('dice').textContent = has ? S.roll : ''; setDie(has ? S.roll : null); }
    $('roll').disabled = busy || rolling || over || has; hide('roll', over);
    hide('challenge', !has || rolling || over);
    if (has) { $('category').textContent = S.current.type; $('word').textContent = S.current.word; }
    $('word').classList.toggle('hiddenword', !has || !S.shown);
    $('reveal').textContent = S.shown ? '🙈 Szó elrejtése' : '👀 Szó felfedése';
    $('timer').textContent = fmt(); hide('timerBox', !seen || !S.duration);
    $('startTimer').textContent = tick ? '⏸ Szünet' : (S.duration && S.remaining < S.duration && S.remaining > 0 ? '⏱ Folytatás' : '⏱ Időzítő');
    hide('startTimer', !seen || !S.duration); $('startTimer').disabled = busy;
    const choose = choosing && seen && !over;
    hide('actions', choose); hide('guessBox', !choose);
    if (choose) $('guessBtns').innerHTML = S.teams.map((n, i) => `<button class="${i === S.turn ? 'green' : 'blue'}" data-g="${i}"><span class="dot" style="--c:${COLORS[i]}"></span>${esc(n)}${i === S.turn ? ' (a saját csapat)' : ''}</button>`).join('');
    hide('success', !seen); $('success').disabled = busy;
    hide('pass', over || !seen); $('pass').disabled = busy;
    $('feedback').textContent = S.msg || ''; hide('feedback', !S.msg);
  }
  function show() { $('setup').classList.toggle('hidden', S.phase !== 'setup'); $('play').classList.toggle('hidden', S.phase === 'setup'); }
  function renderAll() { renderSetup(); show(); if (S.phase !== 'setup') { renderTurn(); renderBoard(); } }

  /* ---------- board: layout ---------- */
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const colsFor = () => Math.min($('board').clientWidth || innerWidth, innerWidth) < 560 ? 5 : 8;

  /* Tiles sit on the trail in order (snaking): spots[i] = centre of tile i. A stone's position is always S.pos[team] → spots[...] coordinates. */
  function makeLayout(steps, cols) {
    const narrow = cols <= 5, u = narrow ? 1.2 : 1, gap = narrow ? 122 : 102, padX = narrow ? 90 : 92, rowH = 175, top = 100;
    const rows = Math.ceil(steps / cols), W = padX * 2 + gap * (cols - 1), H = top * 2 + rowH * (rows - 1) + 30;
    const rand = rng(steps * 131 + cols * 7);
    const spots = [];
    for (let i = 0; i < steps; i++) {
      const row = Math.floor(i / cols); let c = i % cols; if (row % 2) c = cols - 1 - c;
      const wave = Math.sin(c / (cols - 1) * Math.PI) * 24 * (row % 2 ? -1 : 1);
      spots.push({ x: padX + c * gap + (rand() - .5) * 6, y: top + row * rowH + wave + (rand() - .5) * 10 });
    }
    const samples = [], arrows = [];
    let d = `M ${spots[0].x.toFixed(1)} ${spots[0].y.toFixed(1)}`;
    for (let i = 0; i < steps - 1; i++) {
      const p0 = spots[i - 1] || spots[i], p1 = spots[i], p2 = spots[i + 1], p3 = spots[i + 2] || p2;
      const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }, c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
      d += ` C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
      const B = t => { const m = 1 - t; return { x: m * m * m * p1.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * p2.x, y: m * m * m * p1.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * p2.y }; };
      for (let k = 0; k <= 10; k++) samples.push(B(k / 10));
      const a = B(.46), b = B(.54);
      arrows.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI });
    }
    const L = { W, H, u, cols, steps, spots, d, arrows, rand };
    scenery(L, samples);
    return L;
  }

  /* ---------- board: forest scenery (deterministic, placed around the trail) ---------- */
  const KINDS = [
    { id: 'm-red', r: 22, cy: 20, w: 5, s: [.9, 1.25] }, { id: 'm-org', r: 16, cy: 14, w: 4, s: [.9, 1.3] }, { id: 'm-pale', r: 15, cy: 20, w: 3, s: [.9, 1.3] },
    { id: 'm-clu', r: 38, cy: 20, w: 3, s: [.9, 1.2] }, { id: 'm-red', r: 22, cy: 20, w: 1.4, s: [2.1, 2.8] },
    { id: 'bush', r: 38, cy: 20, w: 8, s: [.8, 1.25] }, { id: 'bush2', r: 38, cy: 20, w: 3, s: [.8, 1.1] }, { id: 'bush3', r: 30, cy: 16, w: 4, s: [.8, 1.2] },
    { id: 'fern', r: 34, cy: 24, w: 7, s: [.8, 1.3] }, { id: 'tree', r: 52, cy: 62, w: 2.4, s: [.7, .95] }, { id: 'pine', r: 40, cy: 52, w: 2.2, s: [.75, 1] },
    { id: 'grass', r: 14, cy: 8, w: 8, s: [.9, 1.5] }, { id: 'log', r: 44, cy: 12, w: 1.3, s: [.8, 1.1] }, { id: 'stone', r: 16, cy: 7, w: 3.5, s: [.8, 1.5] },
    { id: 'flw', r: 10, cy: 12, w: 5, s: [1, 1.6], col: ['#fff3d2', '#f4d35e', '#b9a2e6', '#f29f5c', '#cfe3ff'] }, { id: 'leaf', r: 9, cy: 6, w: 3, s: [1, 1.8], col: ['#d9a441', '#c9622f', '#b9d26a', '#7cb35c'], rot: 1 }
  ];
  const TOTALW = KINDS.reduce((a, k) => a + k.w, 0);
  function scenery(L, samples) {
    const { W, H, u, rand } = L, items = [];
    const near = (x, y, rr) => { const lim = rr * .9 + 30 * u; for (const p of samples) { const dx = p.x - x, dy = p.y - y; if (dx * dx + dy * dy < lim * lim) return true; } return false; };
    const place = (k, x, y) => {
      const s = k.s[0] + rand() * (k.s[1] - k.s[0]), rr = k.r * s, cx = x, cy = y - k.cy * s;
      if (near(cx, cy, rr)) return false;
      for (const it of items) { const dx = it.cx - cx, dy = it.cy - cy, m = (rr + it.rr) * .5; if (dx * dx + dy * dy < m * m) return false; }
      items.push({ k, x, y, s, rr, cx, cy, col: k.col ? k.col[Math.floor(rand() * k.col.length)] : null, rot: k.rot ? Math.floor(rand() * 360) : 0 }); return true;
    };
    const pickKind = () => { let v = rand() * TOTALW; for (const k of KINDS) { v -= k.w; if (v <= 0) return k; } return KINDS[0]; };
    // ground patches (flat, may lie under the trail) and glades
    let ground = '';
    const gp = ['#2f5d3a', '#3b6f43', '#4a8350', '#25492f', '#5b8b4a', '#6a8a45', '#4b3a26'];
    for (let n = 0, N = Math.round(W * H / 9000); n < N; n++) { const gx = (rand() * W).toFixed(0), gy = (rand() * H).toFixed(0); ground += `<ellipse cx="${gx}" cy="${gy}" rx="${(30 + rand() * 80).toFixed(0)}" ry="${(18 + rand() * 40).toFixed(0)}" fill="${gp[Math.floor(rand() * gp.length)]}" opacity="${(.25 + rand() * .3).toFixed(2)}" transform="rotate(${(rand() * 180).toFixed(0)} ${gx} ${gy})"/>`; }
    for (let n = 0, N = Math.round(W * H / 14000); n < N; n++) ground += `<use href="#moss" transform="translate(${(rand() * W).toFixed(0)} ${(rand() * H).toFixed(0)}) scale(${(.8 + rand() * 1.4).toFixed(2)})"/>`;
    const clears = [];
    for (let r = 0; r < Math.ceil(L.steps / L.cols) - 1; r++) {
      const cx = W * (.3 + rand() * .4), cy = 100 + (r + .5) * 175 + (r % 2 ? 0 : 10);
      clears.push({ x: cx, y: cy }); ground += `<ellipse cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" rx="${(W * .2).toFixed(0)}" ry="46" fill="url(#clearing)"/>`;
    }
    // canopy frame along the edges
    let back = '';
    const can = (x, y) => back += `<use href="#canopy" transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(1 + rand() * .55).toFixed(2)})"/>`;
    for (let x = -10; x < W + 50; x += 70 + rand() * 40) { can(x, -32 + rand() * 18); can(x + 30, H + 8 - rand() * 18); }
    for (let y = 40; y < H; y += 85 + rand() * 30) { can(-34 + rand() * 12, y); can(W + 34 - rand() * 12, y); }
    // scenery: glade flowers, then the general dense forest
    const flw = KINDS.find(k => k.id === 'flw'), stn = KINDS.find(k => k.id === 'stone'), clu = KINDS.find(k => k.id === 'm-clu');
    for (const c of clears) { for (let n = 0; n < 14; n++) place(flw, c.x + (rand() - .5) * W * .36, c.y + (rand() - .4) * 80); for (let n = 0; n < 3; n++) place(stn, c.x + (rand() - .5) * W * .3, c.y + (rand() - .3) * 70); place(clu, c.x + (rand() - .5) * W * .2, c.y + 30); }
    for (let n = 0, N = Math.round(W * H / 40), cap = Math.round(W * H / 4200); n < N && items.length < cap; n++) place(pickKind(), rand() * W, rand() * H);
    items.sort((a, b) => a.y - b.y);
    const decor = items.map(it => `<use href="#${it.k.id}" transform="translate(${it.x.toFixed(0)} ${it.y.toFixed(0)}) ${it.rot ? `rotate(${it.rot}) ` : ''}scale(${it.s.toFixed(2)})"${it.col ? ` fill="${it.col}"` : ''}/>`).join('');
    L.ground = ground; L.back = back; L.decor = decor;
  }

  const DEFS = `
<radialGradient id="ground" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#4a7a4b"/><stop offset=".6" stop-color="#325c3c"/><stop offset="1" stop-color="#1b3f2b"/></radialGradient>
<radialGradient id="clearing"><stop offset="0" stop-color="#bcd079" stop-opacity=".85"/><stop offset=".65" stop-color="#8fb560" stop-opacity=".45"/><stop offset="1" stop-color="#6aa04f" stop-opacity="0"/></radialGradient>
<radialGradient id="tg0" cx=".34" cy=".25" r=".85"><stop offset="0" stop-color="#fff6d2"/><stop offset=".7" stop-color="#d9c68c"/><stop offset="1" stop-color="#b59f5f"/></radialGradient>
<radialGradient id="tg1" cx=".35" cy=".2" r=".85"><stop offset="0" stop-color="#eaf5b4"/><stop offset=".74" stop-color="#93bc6b"/><stop offset="1" stop-color="#6f9a4e"/></radialGradient>
<radialGradient id="tg2" cx=".3" cy=".2" r=".85"><stop offset="0" stop-color="#f8dcaa"/><stop offset=".78" stop-color="#c58d5c"/><stop offset="1" stop-color="#a06c42"/></radialGradient>
<radialGradient id="tgF" cx=".35" cy=".2" r=".85"><stop offset="0" stop-color="#fbeeb5"/><stop offset=".8" stop-color="#d49a45"/><stop offset="1" stop-color="#b9822f"/></radialGradient>
<path id="frond" d="M0 0 C-7 -14 -6 -30 0 -50 C6 -30 7 -14 0 0Z" stroke="#1f4a2c" stroke-width="1.5"/>
<g id="frondL"><use href="#frond"/><path d="M0 -6 L-9 -11 M0 -12 L9 -18 M0 -19 L-8 -25 M0 -26 L8 -32 M0 -33 L-6 -38 M0 -39 L5 -43" stroke="#8cc874" stroke-width="2" fill="none" stroke-linecap="round"/></g>
<path id="moss" d="M-34 0 C-38 -14 -18 -22 0 -19 C20 -22 40 -12 34 2 C28 14 -4 16 -20 12 C-30 10 -34 6 -34 0Z" fill="#78b25a" opacity=".5"/>
<g id="m-red"><ellipse cx="0" cy="1" rx="15" ry="4" fill="#0a1f14" opacity=".35"/><path d="M-5 0 C-7 -8 -6 -15 -4 -19 L4 -19 C6 -15 7 -8 5 0Z" fill="#f3e8c9" stroke="#3b2a1d" stroke-width="1.6"/><path d="M-19 -18 C-19 -37 -8 -43 0 -43 C8 -43 19 -37 19 -18 C10 -13 -10 -13 -19 -18Z" fill="#d6402f" stroke="#3b2a1d" stroke-width="2"/><circle cx="-8" cy="-31" r="3.4" fill="#fff6e0"/><circle cx="5" cy="-36" r="2.8" fill="#fff6e0"/><circle cx="10" cy="-26" r="3.2" fill="#fff6e0"/><circle cx="-1" cy="-24" r="2.2" fill="#fff6e0"/><path d="M-14 -30 C-12 -36 -6 -40 -2 -40" stroke="#ff9a80" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/></g>
<g id="m-org"><ellipse cx="0" cy="1" rx="11" ry="3" fill="#0a1f14" opacity=".35"/><path d="M-4 0 C-5 -6 -4 -11 -3 -14 L3 -14 C4 -11 5 -6 4 0Z" fill="#f1e2bf" stroke="#3b2a1d" stroke-width="1.4"/><path d="M-15 -13 C-15 -27 -6 -31 0 -31 C6 -31 15 -27 15 -13 C8 -9 -8 -9 -15 -13Z" fill="#ec8d2f" stroke="#3b2a1d" stroke-width="1.8"/><circle cx="-5" cy="-23" r="2.2" fill="#ffd89a"/><circle cx="5" cy="-20" r="2" fill="#ffd89a"/><circle cx="0" cy="-27" r="1.6" fill="#ffd89a"/></g>
<g id="m-pale"><ellipse cx="0" cy="1" rx="10" ry="3" fill="#0a1f14" opacity=".35"/><path d="M-3 0 C-4 -12 -3 -22 -2 -28 L2 -28 C3 -22 4 -12 3 0Z" fill="#efe6cf" stroke="#3b2a1d" stroke-width="1.4"/><path d="M-13 -27 C-13 -38 -5 -42 0 -42 C5 -42 13 -38 13 -27 C6 -24 -6 -24 -13 -27Z" fill="#e3d5b0" stroke="#3b2a1d" stroke-width="1.6"/><path d="M-7 -30 C-4 -36 0 -37 3 -36" stroke="#fff7e0" stroke-width="2" fill="none" stroke-linecap="round" opacity=".8"/></g>
<g id="m-clu"><g transform="translate(-26 4) scale(.62)"><use href="#m-red"/></g><g transform="translate(26 5) scale(.8)"><use href="#m-org"/></g><g transform="translate(-6 -2) scale(.7)"><use href="#m-pale"/></g><g transform="translate(8 3)"><use href="#m-red"/></g></g>
<g id="bush"><ellipse cx="0" cy="2" rx="40" ry="8" fill="#0a1f14" opacity=".35"/><g stroke="#1d3e26" stroke-width="2"><circle cx="-22" cy="-12" r="19" fill="#2a5a34"/><circle cx="22" cy="-13" r="20" fill="#2d6137"/><circle cx="0" cy="-24" r="24" fill="#2f6a3a"/></g><circle cx="-10" cy="-10" r="17" fill="#3c7c45"/><circle cx="12" cy="-12" r="16" fill="#47894c"/><circle cx="-8" cy="-26" r="10" fill="#5c9c58"/><circle cx="12" cy="-24" r="8" fill="#6fae60"/><path d="M-24 -20 q6 -7 13 0 q-6 4 -13 0z M6 -30 q6 -7 13 0 q-6 4 -13 0z M-4 -8 q6 -7 13 0 q-6 4 -13 0z" fill="#9ccf72"/></g>
<g id="bush2"><use href="#bush"/><g fill="#d6402f" stroke="#5a1d17" stroke-width="1.2"><circle cx="-14" cy="-18" r="3.6"/><circle cx="6" cy="-30" r="3.6"/><circle cx="20" cy="-14" r="3.6"/><circle cx="-2" cy="-12" r="3.6"/><circle cx="-24" cy="-8" r="3.2"/></g></g>
<g id="bush3"><ellipse cx="0" cy="2" rx="32" ry="6" fill="#0a1f14" opacity=".35"/><g stroke="#2a5a24" stroke-width="2"><ellipse cx="-14" cy="-12" rx="17" ry="14" fill="#5d9a45"/><ellipse cx="14" cy="-12" rx="17" ry="14" fill="#6aa94c"/><ellipse cx="0" cy="-20" rx="19" ry="15" fill="#79b856"/></g><path d="M-18 -16 l6 -5 M2 -26 l6 -5 M12 -14 l6 -4 M-6 -10 l5 -5" stroke="#bfe28a" stroke-width="2.2" stroke-linecap="round"/></g>
<g id="fern"><ellipse cx="0" cy="2" rx="26" ry="5" fill="#0a1f14" opacity=".3"/><use href="#frondL" transform="rotate(-64)" fill="#2f7a42"/><use href="#frondL" transform="rotate(64)" fill="#2f7a42"/><use href="#frondL" transform="rotate(-38)" fill="#3a8a4a"/><use href="#frondL" transform="rotate(38)" fill="#3a8a4a"/><use href="#frondL" transform="rotate(-14)" fill="#4a9d55"/><use href="#frondL" transform="rotate(14)" fill="#4a9d55"/></g>
<g id="tree"><ellipse cx="0" cy="3" rx="36" ry="8" fill="#0a1f14" opacity=".35"/><path d="M-6 0 C-16 2 -24 2 -30 7 M6 0 C16 3 24 2 31 7" stroke="#5d3f28" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M-9 2 C-6 -18 -5 -34 -4 -52 L5 -52 C6 -34 7 -18 10 2Z" fill="#7a5237" stroke="#3b2a1d" stroke-width="2"/><path d="M-3 -4 C-2 -20 -2 -34 -1 -48 M3 -6 C4 -22 3 -34 3 -46" stroke="#4a3220" stroke-width="1.6" fill="none"/><g stroke="#1d3e26" stroke-width="2"><circle cx="-24" cy="-62" r="28" fill="#2a5a34"/><circle cx="24" cy="-62" r="28" fill="#2d6137"/><circle cx="0" cy="-84" r="32" fill="#2f6a3a"/></g><circle cx="-14" cy="-66" r="24" fill="#3f7f47"/><circle cx="16" cy="-70" r="24" fill="#47894c"/><circle cx="0" cy="-88" r="24" fill="#4f9553"/><circle cx="-6" cy="-94" r="12" fill="#67a95a"/><circle cx="16" cy="-80" r="9" fill="#7ab868"/></g>
<g id="pine"><ellipse cx="0" cy="3" rx="26" ry="6" fill="#0a1f14" opacity=".35"/><rect x="-5" y="-14" width="10" height="16" fill="#6b4a30" stroke="#3b2a1d" stroke-width="1.6"/><g stroke="#16301f" stroke-width="2" stroke-linejoin="round"><path d="M-30 -10 L0 -50 L30 -10Z" fill="#245238"/><path d="M-25 -34 L0 -74 L25 -34Z" fill="#2b6540"/><path d="M-19 -58 L0 -98 L19 -58Z" fill="#347a4a"/></g><path d="M-12 -20 L0 -40 M-9 -44 L0 -64 M-6 -68 L0 -86" stroke="#6fb26a" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/></g>
<g id="grass"><path d="M-8 0 C-8 -8 -10 -12 -13 -17 M3 0 C4 -9 7 -13 11 -17 M8 0 C9 -6 11 -9 14 -11" stroke="#4b8f4d" stroke-width="2.8" fill="none" stroke-linecap="round"/><path d="M-3 0 C-3 -10 -3 -15 -2 -21 M0 0 C1 -8 3 -12 5 -15 M-6 0 C-6 -6 -8 -9 -10 -11" stroke="#86c568" stroke-width="2.6" fill="none" stroke-linecap="round"/></g>
<path id="leaf" d="M0 0 C-7 -4 -7 -13 0 -18 C7 -13 7 -4 0 0Z" stroke="#3b2a1d" stroke-width="1.3"/>
<g id="log"><ellipse cx="0" cy="5" rx="46" ry="7" fill="#0a1f14" opacity=".35"/><path d="M-42 -4 C-42 -22 -38 -26 -30 -26 L30 -26 C38 -26 42 -22 42 -4 C42 4 38 6 30 6 L-30 6 C-38 6 -42 4 -42 -4Z" fill="#7b5638" stroke="#3b2a1d" stroke-width="2.4"/><path d="M-30 -18 C-12 -20 6 -16 26 -19 M-34 -6 C-14 -9 8 -5 30 -8" stroke="#55391f" stroke-width="2" fill="none"/><ellipse cx="40" cy="-10" rx="9" ry="15" fill="#d9ae70" stroke="#3b2a1d" stroke-width="2"/><ellipse cx="40" cy="-10" rx="5" ry="9" fill="none" stroke="#a97c45" stroke-width="1.6"/><path d="M-32 -25 C-26 -33 -12 -32 -4 -26Z M14 -26 C20 -31 28 -31 33 -26Z" fill="#6aa850" stroke="#3b6a31" stroke-width="1.4"/><g transform="translate(-16 -24) scale(.45)"><use href="#m-org"/></g></g>
<g id="stone"><ellipse cx="0" cy="2" rx="17" ry="4" fill="#0a1f14" opacity=".35"/><path d="M-15 0 C-17 -10 -9 -17 0 -17 C10 -17 17 -10 15 0Z" fill="#8f9a86" stroke="#34402f" stroke-width="2"/><path d="M-9 -11 C-6 -14 -2 -15 1 -14" stroke="#cdd6c2" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M-15 -2 C-10 -6 -4 -4 2 -5 L4 0 L-15 0Z" fill="#6aa850"/></g>
<g id="flw"><path d="M0 0 C1 -6 -1 -10 0 -14" stroke="#3f7f47" stroke-width="2" fill="none"/><g transform="translate(0 -16)"><circle cx="0" cy="-4.6" r="3.4"/><circle cx="4.4" cy="-1.4" r="3.4"/><circle cx="2.7" cy="3.7" r="3.4"/><circle cx="-2.7" cy="3.7" r="3.4"/><circle cx="-4.4" cy="-1.4" r="3.4"/><circle r="2.4" fill="#e0a227"/></g></g>
<g id="canopy"><circle cx="0" cy="0" r="46" fill="#1b4029"/><circle cx="-38" cy="14" r="34" fill="#1f4a2e"/><circle cx="40" cy="12" r="36" fill="#1d452c"/><circle cx="-8" cy="-14" r="30" fill="#2a5e38"/><circle cx="24" cy="-18" r="20" fill="#34733f"/><circle cx="-26" cy="-8" r="16" fill="#3e8247"/><circle cx="8" cy="-28" r="9" fill="#5d9d58"/></g>`;

  /* ---------- board: drawing ---------- */
  /* Stones sharing a tile get a layout and a size that fit it: 1-2 in a row at full size, 3 in a row, 4 as 2x2, 5-8 in two rows, shrinking as the crowd grows. */
  function slotOffset(idx, k, u) {
    if (k === 1) return { x: 0, y: 12 * u, sc: 1 };
    if (k === 2) return { x: (idx - .5) * 31 * u, y: 12 * u, sc: 1 };
    if (k === 3) return { x: (idx - 1) * 27 * u, y: 12 * u, sc: .86 };
    const sc = k === 4 ? .8 : k <= 6 ? .7 : .62, sp = (k === 4 ? 26 : k <= 6 ? 21 : 18) * u;
    const n0 = Math.ceil(k / 2), row = idx < n0 ? 0 : 1, cnt = row ? k - n0 : n0, i = row ? idx - n0 : idx;
    return { x: (i - (cnt - 1) / 2) * sp, y: (row ? 22 : 3) * u, sc };
  }
  /* Start and finish tiles are drawn larger (the start is where everyone begins, so it needs the room). */
  const tileK = (i, steps) => i === 0 || i === steps - 1 ? 1.18 : 1;
  function slotOf(team, posArr) {
    const same = []; posArr.forEach((p, i) => { if (p === posArr[team]) same.push(i); });
    const f = tileK(posArr[team], layout.steps), o = slotOffset(same.indexOf(team), same.length, layout.u * f), s = layout.spots[posArr[team]];
    return { x: s.x + o.x, y: s.y + o.y, sc: o.sc * (1 + (f - 1) * .7) };
  }
  function tilesSVG(L) {
    const { u, spots, steps } = L, rx = 42 * u, ry = 35 * u; let out = '';
    spots.forEach((s, i) => {
      const fin = i === steps - 1, g = fin ? 'tgF' : i % 4 === 0 && i ? 'tg2' : i % 3 === 0 ? 'tg1' : 'tg0', tilt = (i % 5) - 2, k = tileK(i, steps);
      out += `<g data-i="${i}" transform="translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) rotate(${tilt})"><ellipse cx="3" cy="7" rx="${rx * k}" ry="${ry * k}" fill="#0b1c11" opacity=".7"/><ellipse rx="${rx * k}" ry="${ry * k}" fill="url(#${g})" stroke="#142a1c" stroke-width="3.4"/><ellipse cx="${-rx * .25}" cy="${-ry * .5}" rx="${rx * .5}" ry="${ry * .16}" fill="#fff" opacity=".32"/>`;
      out += fin ? `<text class="tnum" y="${-ry * .12}" font-size="${14 * u}">${i + 1}</text><text class="tlabel" y="${-ry * k * .98}" font-size="${15 * u}">🏁 CÉL</text>` : `<text class="tnum" y="${-ry * .12}" font-size="${18 * u}">${i + 1}</text>`;
      if (i === 0) out += `<text class="tlabel" y="${-ry * k * .98}" font-size="${13 * u}">START</text>`;
      out += '</g>';
    });
    return out;
  }
  function renderBoard() {
    const b = $('board'); layout = makeLayout(S.steps, colsFor());
    const L = layout, path = `<path d="${L.d}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    b.innerHTML = `<svg viewBox="0 0 ${L.W} ${L.H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Erdei játéktábla, ${S.steps} mező"><defs>${DEFS}</defs>
<rect width="${L.W}" height="${L.H}" fill="url(#ground)"/><g>${L.ground}</g><g>${L.back}</g><g>${L.decor}</g>
<g>${path} stroke="#0b1c11" stroke-width="66" opacity=".6" transform="translate(0 5)"/>${path} stroke="#3f2d17" stroke-width="56"/>${path} stroke="#cfb277" stroke-width="46"/>${path} stroke="#e8d7a3" stroke-width="28" opacity=".6"/>${path} stroke="#8a7448" stroke-width="3.5" stroke-dasharray="1 15" opacity=".8"/></g>
<g fill="#6b4f2e" opacity=".7">${L.arrows.map(a => `<path d="M-7 -7 L6 0 L-7 7 Z" transform="translate(${a.x.toFixed(1)} ${a.y.toFixed(1)}) rotate(${a.ang.toFixed(0)}) scale(${L.u})"/>`).join('')}</g>
<g>${tilesSVG(L)}</g><g id="stones"></g></svg>`;
    renderStones();
  }
  /* Easter eggs: a few team names turn the round stone into an emoji (case and accent insensitive). */
  const plain = n => String(n).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const EGGS = { crab: new Set(['laura', 'laurak', 'rak', 'rakocska']), octo: new Set(['plep', 'pelep', 'pelepke', 'pleplep']) };
  const eggOf = name => { const k = plain(name); return EGGS.crab.has(k) ? 'crab' : EGGS.octo.has(k) ? 'octo' : null; };
  function eggStoneSVG(t, x, y, cur, egg, sc) {
    const r = 13 * layout.u * (sc || 1), ring = cur ? `<circle r="${r + 4.5}" fill="none" stroke="#f5df92" stroke-width="3" stroke-dasharray="5 3.5" class="ring"/>` : '';
    const shadow = `<ellipse cx="2" cy="${r * .85}" rx="${r}" ry="${r * .38}" fill="#0a1f14" opacity=".45"/>`;
    const glow = egg === 'octo' ? `<circle r="${r * 1.02}" fill="#d9c2ff" stroke="#8c6bd0" stroke-width="2.4" opacity=".92"/>` : '';
    const face = egg === 'crab' ? '\u{1F980}' : '\u{1F419}';
    const badge = `<g transform="translate(${r * .78} ${r * .78})"><circle r="${r * .5}" fill="${COLORS[t]}" stroke="#14271d" stroke-width="1.8"/><text y="${r * .2}" text-anchor="middle" font-size="${r * .6}" fill="${TEXTC[t]}">${t + 1}</text></g>`;
    return `<g class="stone egg-${egg}" data-team="${t}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${shadow}${ring}${glow}<text class="emoji" y="${r * .62}" text-anchor="middle" font-size="${r * (egg === 'crab' ? 2.1 : 1.75)}">${face}</text>${badge}<title>${esc(S.teams[t])}: ${posArrLabel(t)}</title></g>`;
  }
  function stoneSVG(t, x, y, cur, sc) {
    const egg = eggOf(S.teams[t]); if (egg) return eggStoneSVG(t, x, y, cur, egg, sc);
    const r = 13 * layout.u * (sc || 1);
    return `<g class="stone" data-team="${t}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><ellipse cx="2" cy="${r * .8}" rx="${r}" ry="${r * .38}" fill="#0a1f14" opacity=".45"/>${cur ? `<circle r="${r + 4.5}" fill="none" stroke="#f5df92" stroke-width="3" stroke-dasharray="5 3.5" class="ring"/>` : ''}<circle r="${r}" fill="${COLORS[t]}" stroke="#14271d" stroke-width="2.6"/><ellipse cx="${-r * .3}" cy="${-r * .38}" rx="${r * .42}" ry="${r * .24}" fill="#fff" opacity=".45"/><text y="${r * .38}" text-anchor="middle" font-size="${r * 1.1}" fill="${TEXTC[t]}">${t + 1}</text><title>${esc(S.teams[t])}: ${posArrLabel(t)}</title></g>`;
  }
  const posArrLabel = t => (S.pos[t] + 1) + '. mező';
  /* Stones are always drawn from the given position array (S.pos by default): a single source of truth. */
  function renderStones(posArr, animTeam) {
    const layer = $('board').querySelector('#stones'); if (!layer || !layout) return;
    posArr = posArr || S.pos; const anim = animTeam !== undefined && animTeam >= 0;
    let h = '', ring = '';
    if (!anim && S.phase === 'play') { const s = layout.spots[posArr[S.turn]], u = layout.u; ring = `<ellipse cx="${s.x}" cy="${s.y}" rx="${49 * u * tileK(posArr[S.turn], layout.steps)}" ry="${42 * u * tileK(posArr[S.turn], layout.steps)}" fill="none" stroke="#f5df92" stroke-width="4" class="ring"/>`; }
    S.teams.forEach((_, t) => { const p = slotOf(t, posArr); h += stoneSVG(t, p.x, p.y, !anim && S.phase === 'play' && t === S.turn, p.sc); });
    layer.innerHTML = ring + h;
  }
  const stoneEl = t => $('board').querySelector(`#stones [data-team="${t}"]`);

  /* Stepping with animation: the logical position is already written (S.pos); the animation is cosmetic, and we always redraw from state at the end. */
  function moveStone(t, before, from, to, then) {
    busy = true; const token = ++animToken; renderTurn();
    const finish = () => { if (token !== animToken) return; busy = false; if (then) { then(); return; } renderTurn(); renderStones(); };
    if (from !== to && window.SFX) { if (!layout || reduceMotion() || $('play').classList.contains('hidden')) SFX.boink(0); }
    if (!layout || reduceMotion() || from === to || $('play').classList.contains('hidden')) { finish(); return; }
    renderStones(before, t);
    const n = to - from, u = layout.u, seg = Math.min(230, 1500 / n), total = seg * n;
    let t0 = null, done = false, lastI = -1;
    const end = () => { if (done) return; done = true; finish(); };
    const frame = now => {
      if (done) return; if (token !== animToken) { done = true; return; }
      if (t0 === null) t0 = now; const e = now - t0, el = stoneEl(t); if (!el) { end(); return; }
      if (e >= total) { if (window.SFX) SFX.boink(n - 1); end(); return; }
      const i = Math.min(n - 1, Math.floor(e / seg));
      if (i !== lastI) { if (lastI >= 0 && window.SFX) SFX.boink(lastI); lastI = i; }
      const f = (e - i * seg) / seg, ease = f < .5 ? 2 * f * f : 1 - 2 * (1 - f) * (1 - f);
      const pt = k => k === 0 ? slotOf(t, before) : k === n ? slotOf(t, S.pos) : { x: layout.spots[from + k].x, y: layout.spots[from + k].y + 12 * u };
      const a = pt(i), c = pt(i + 1), x = a.x + (c.x - a.x) * ease, y = a.y + (c.y - a.y) * ease - Math.sin(Math.PI * f) * 16 * u;
      el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame); setTimeout(end, total + 500);
  }

  /* ---------- events ---------- */
  $('addTeam').onclick = addTeam;
  $('teamName').onkeydown = e => { if (e.key === 'Enter') addTeam(); };
  $('teamList').onclick = e => { const b = e.target.closest('[data-del]'); if (b) deleteTeam(+b.dataset.del); };
  $('duration').onchange = () => { S.duration = +$('duration').value; save(); };
  $('length').onchange = () => { S.steps = +$('length').value; save(); };
  $('start').onclick = startGame;
  $('roll').onclick = rollDice;
  $('reveal').onclick = () => { if (S.roll === null) return; S.shown = !S.shown; if (S.shown) S.seen = true; save(); renderTurn(); };
  $('startTimer').onclick = toggleTimer;
  $('success').onclick = success;
  $('guessBtns').onclick = e => { const b = e.target.closest('[data-g]'); if (b) settle(+b.dataset.g); };
  $('guessCancel').onclick = () => { choosing = false; renderTurn(); };
  $('pass').onclick = pass;
  $('newGame').onclick = startNewGame;
  window.addEventListener('pagehide', stopTimer);   // every change is already saved; nothing is overwritten here
  if (window.ResizeObserver) new ResizeObserver(() => { if (S.phase !== 'setup' && layout && colsFor() !== layout.cols) renderBoard(); }).observe($('board'));
  else window.addEventListener('resize', () => { if (S.phase !== 'setup' && layout && colsFor() !== layout.cols) renderBoard(); });

  renderAll();
  store.init();   // in a fresh browser it uses the shared words.json (without saving); the game reads the word list at draw time
})();
