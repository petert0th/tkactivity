/* Sounds: every sound is synthesised in the browser with the Web Audio API. No audio files, no downloads, no licensing.
   iOS/Safari only allows audio after a user gesture, so the first click/touch "unlocks" it. */
(function () {
  'use strict';
  const KEY = 'rakrak_muted';
  let ctx = null, master = null, noiseBuf = null, muted = false, ambTimer = 0, windStarted = false;
  const stats = { sounds: 0 };
  try { muted = localStorage.getItem(KEY) === '1'; } catch (e) { /* works without storage too */ }

  const AC = window.AudioContext || window.webkitAudioContext;
  function ensure() {
    if (!AC) return null;
    if (!ctx) {
      try { ctx = new AC(); } catch (e) { return null; }
      master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ctx.destination);
      const len = ctx.sampleRate * 2; noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  const live = () => ensure() && !muted && ctx.state !== 'closed';
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* building blocks */
  function noise(t, dur, type, freq, q, peak, attack) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (attack || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random()); src.stop(t + dur + 0.05); stats.sounds++;
  }
  function tone(t, dur, f0, f1, peak, type, attack, out) {
    const o = ctx.createOscillator(); o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + Math.min(dur, 0.12));
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || master); o.start(t); o.stop(t + dur + 0.05); stats.sounds++;
  }

  /* soft, muffled button click */
  function click() {
    if (!live()) return; const t = ctx.currentTime;
    noise(t, 0.045, 'lowpass', 900, 0.7, 0.16, 0.002);
    tone(t, 0.06, 150, 95, 0.12, 'sine', 0.002);
  }

  /* dice roll: dense clacks that thin out as it slows down, ending in a dull thud */
  function roll(dur) {
    if (!live()) return; dur = (dur || 1300) / 1000; const t0 = ctx.currentTime + 0.02, N = 15;
    for (let k = 0; k < N; k++) {
      const x = k / N, t = t0 + dur * 0.9 * Math.pow(x, 1.8), v = 0.05 + 0.08 * (1 - x * 0.5) * rnd(0.6, 1);
      noise(t, 0.035, 'bandpass', rnd(1600, 3400), 3, v, 0.001);
      tone(t, 0.05, rnd(190, 320), rnd(120, 180), v * 0.9, 'triangle', 0.001);
    }
    noise(t0 + dur * 0.93, 0.12, 'lowpass', 500, 0.7, 0.16, 0.003);
    tone(t0 + dur * 0.93, 0.14, 110, 70, 0.16, 'sine', 0.003);
  }

  /* "boink": one note per step, rising along a pentatonic scale */
  const SCALE = [0, 2, 4, 7, 9];
  function boink(k) {
    if (!live()) return; k = k | 0; const t = ctx.currentTime, semi = SCALE[k % 5] + 12 * Math.floor(k / 5 % 2), f = 262 * Math.pow(2, semi / 12);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.6; lp.connect(master);   // rounds off the top end
    tone(t, 0.22, f * 1.7, f, 0.12, 'sine', 0.004, lp);
    tone(t, 0.12, f * 2.01 * 1.5, f * 2.01, 0.03, 'triangle', 0.004, lp);
  }

  /* time is up: a low, raspy G (G3 saws, slightly detuned, plus G4) hard-clipped into four sharp, loud pulses */
  let clipCurve = null;
  function clipper() {
    if (clipCurve) return clipCurve; const n = 2048, k = 30; clipCurve = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; clipCurve[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
    return clipCurve;
  }
  function alarm() {
    if (!live()) return; const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const s = t + i * 0.2, sh = ctx.createWaveShaper(); sh.curve = clipper(); sh.oversample = '2x';
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200; f.Q.value = 1.4;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.24, s + 0.006);
      g.gain.setValueAtTime(0.24, s + 0.115); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.15);
      sh.connect(f); f.connect(g); g.connect(master);
      [['sawtooth', 196, 1], ['sawtooth', 198.4, 1], ['square', 392, 0.4]].forEach(([type, hz, amp]) => {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz;
        const og = ctx.createGain(); og.gain.value = amp; o.connect(og); og.connect(sh); o.start(s); o.stop(s + 0.18); stats.sounds++;
      });
    }
  }

  /* forest background: very quiet wind plus random bird song, rustling, owl, cricket */
  function startWind() {
    if (windStarted || !ctx) return; windStarted = true;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 0.4;
    const g = ctx.createGain(); g.gain.value = 0.006;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 0.004; lfo.connect(lg); lg.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(master); src.start(); lfo.start();
  }
  function bird() {
    const t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), f = rnd(2200, 4200), v = rnd(0.012, 0.03), gap = rnd(0.09, 0.16);
    for (let i = 0; i < n; i++) tone(t + i * gap, 0.07, f * rnd(0.9, 1.1), f * rnd(1.15, 1.4), v, 'sine', 0.008);
  }
  function rustle() { const t = ctx.currentTime; noise(t, rnd(0.35, 0.7), 'bandpass', rnd(2500, 4500), 0.8, 0.012, 0.12); }
  function owl() { const t = ctx.currentTime; tone(t, 0.4, 340, 280, 0.022, 'sine', 0.08); tone(t + 0.6, 0.5, 330, 265, 0.022, 'sine', 0.08); }
  function cricket() { const t = ctx.currentTime; for (let i = 0; i < 6; i++) tone(t + i * 0.07, 0.04, 4300, 4300, 0.008, 'sine', 0.004); }
  function nextAmbient() {
    clearTimeout(ambTimer); if (muted || !ctx) return;
    ambTimer = setTimeout(() => {
      if (!muted && ctx && ctx.state === 'running' && !document.hidden) { const r = Math.random(); (r < 0.5 ? bird : r < 0.75 ? rustle : r < 0.88 ? cricket : owl)(); }
      nextAmbient();
    }, rnd(5000, 15000));
  }
  function startAmbience() { if (!ensure()) return; startWind(); nextAmbient(); }

  /* mute */
  function setMuted(m) {
    muted = !!m; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) { /* not a problem */ }
    if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.03);
    if (muted) clearTimeout(ambTimer); else if (ctx) nextAmbient();
    paint();
  }
  function paint() {
    const b = document.getElementById('mute'); if (!b) return;
    b.textContent = muted ? '🔇' : '🔊'; b.setAttribute('aria-pressed', String(muted));
    b.title = muted ? 'Hang bekapcsolása' : 'Hang elnémítása'; b.setAttribute('aria-label', b.title);
  }

  /* the first touch unlocks audio (iOS); the ambience starts from then on */
  let unlocked = false;
  function unlock() {
    if (unlocked) return; if (!ensure()) { unlocked = true; return; }
    try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) { /* not a problem */ }
    unlocked = true; startAmbience();
  }
  ['pointerdown', 'touchend', 'keydown', 'click'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (!muted) ctx.resume().catch(() => {}); });

  /* click sound for every enabled button (the mute button too, when turning sound on) */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.id === 'mute') return;
    click();
  });
  function bind() {
    paint(); const b = document.getElementById('mute');
    if (b && !b.dataset.bound) { b.dataset.bound = '1'; b.addEventListener('click', () => { setMuted(!muted); if (!muted) click(); }); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind); else bind();

  window.SFX = { click, roll, boink, alarm, setMuted, isMuted: () => muted, stats, _ctx: () => ctx };
})();
