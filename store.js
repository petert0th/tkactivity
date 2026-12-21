/* Közös szólistatár: a játék (index.html) és a Szógyár (words.html) is ezt használja.
   Egyetlen localStorage kulcs: activity_custom_pool, séma: {kategória: [szavak]} (a régi exportokkal kompatibilis). */
(function () {
  'use strict';
  const KEY = 'activity_custom_pool';
  const defaults = window.ACTIVITY_DEFAULTS;
  const types = Object.keys(defaults);
  const lc = s => s.toLocaleLowerCase('hu');
  const cleanList = arr => { const seen = new Set(), out = []; for (const x of arr) { const v = String(x).trim(); if (!v || seen.has(lc(v))) continue; seen.add(lc(v)); out.push(v); } return out; };
  const valid = d => !!d && typeof d === 'object' && types.every(t => Array.isArray(d[t]));
  let pool = structuredClone(defaults), source = 'default'; // default | shared (csak memóriában) | local

  function loadLocal() {
    try {
      const raw = localStorage.getItem(KEY); if (!raw) return false;
      const s = JSON.parse(raw); if (!s || typeof s !== 'object') return false;
      pool = structuredClone(defaults);
      for (const t of types) if (Array.isArray(s[t])) pool[t] = cleanList(s[t]);
      source = 'local'; return true;
    } catch (e) { return false; }
  }
  loadLocal();
  window.addEventListener('storage', e => { if (e.key === KEY) loadLocal(); });

  async function fetchShared() {
    const r = await fetch(new URL('words.json', location.href).href, { cache: 'no-store' });
    if (!r.ok) throw Error('HTTP ' + r.status);
    const d = await r.json();
    if (!valid(d)) throw Error('A words.json formátuma nem megfelelő.');
    return d;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(pool)); source = 'local'; return true; } catch (e) { return false; } }
  function replace(d) { const next = {}; for (const t of types) next[t] = cleanList(d[t]); pool = next; return save(); }
  function merge(d) { let added = 0; for (const t of types) { const have = new Set(pool[t].map(lc)); for (const w of cleanList(d[t] || [])) if (!have.has(lc(w))) { pool[t].push(w); have.add(lc(w)); added++; } } if (added) save(); return added; }
  function download(name, data) { const url = URL.createObjectURL(new Blob([JSON.stringify(data || pool, null, 2)], { type: 'application/json' })), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url); }

  /* Friss böngésző (nincs helyi mentés): a repóban lévő words.json-t használjuk, de NEM mentjük el,
     így a repó későbbi bővítései is eljutnak ide, amíg a felhasználó nem szerkeszt saját listát. */
  async function init() {
    if (source === 'local' || !location.protocol.startsWith('http')) return source;
    try { const d = await fetchShared(); const next = {}; for (const t of types) next[t] = cleanList(d[t]); pool = next; source = 'shared'; } catch (e) { /* marad a beágyazott alaplista */ }
    return source;
  }

  window.WordStore = { types, defaults, valid, cleanList, get pool() { return pool; }, get source() { return source; }, hasLocal: () => !!localStorage.getItem(KEY), init, fetchShared, save, replace, merge, download, lc };
})();
