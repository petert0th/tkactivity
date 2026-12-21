/* Szógyár: szólista-kezelő oldal. Ugyanazt a WordStore-t (és localStorage kulcsot) használja, mint a játék. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const store = window.WordStore, TYPES = store.types, pool = () => store.pool;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lc = store.lc;
  let filter = 'all', leaving = false, unlocked = false;

  const dirtyRows = () => $('wordRows').querySelectorAll('.wordrow.dirty');
  const hasDirty = () => dirtyRows().length > 0;
  const stamp = () => new Date().toLocaleTimeString('hu-HU');
  function saved() { const ok = store.save(); $('saveStatus').textContent = ok ? '💾 Elmentve ezen a böngészőn. ' + stamp() : '⚠️ A böngésző nem engedte a mentést. Exportáld JSON-ba!'; return ok; }

  const rowHTML = (ti, i, w) => `<div class="wordrow" data-ti="${ti}" data-i="${i}"><input value="${esc(w)}" data-orig="${esc(w)}" aria-label="Szó ${i + 1}"><button class="blue" data-save disabled title="Mentés" aria-label="Mentés">💾</button><button class="pink" data-del title="Törlés" aria-label="Törlés">🗑️</button></div>`;

  /* alapból csak olvasható: véletlen módosítás ellen. A módosítások amúgy is csak a saját böngészőben maradnak (a repó words.json-ját nem érintik). */
  function applyLock() {
    $('wordsPanel').classList.toggle('ro', !unlocked);
    $('wordRows').querySelectorAll('.wordrow input').forEach(i => { i.readOnly = !unlocked; });
    $('lockText').textContent = unlocked ? '🔓 Szerkesztés feloldva. Újratöltéskor újra zárolódik.' : '🔒 Csak olvasható. Böngészhetsz, kereshetsz és exportálhatsz; a szerkesztéshez fel kell oldanod.';
    $('unlockWords').textContent = unlocked ? '🔒 Zárolás' : '🔓 Szerkesztés feloldása';
  }
  $('unlockWords').onclick = () => {
    if (unlocked && hasDirty()) { alert('Előbb mentsd vagy told vissza a módosított szavakat, aztán zárolhatsz.'); return; }
    unlocked = !unlocked; applyLock();
  };

  function renderAll() {
    $('wordCategory').innerHTML = TYPES.map(t => `<option>${esc(t)}</option>`).join('');
    $('wordRows').innerHTML = TYPES.map((t, ti) => `<section class="catgroup" data-ti="${ti}"><h3>${esc(t)}</h3><div class="rows">${pool()[t].map((w, i) => rowHTML(ti, i, w)).join('')}</div></section>`).join('');
    renderFilters(); applyFilter(); applyLock();
  }
  function renderFilters() {
    const btn = (key, label, n) => `<button class="${filter === key ? 'on' : ''}" data-f="${key}" aria-pressed="${filter === key}">${esc(label)} (${n})</button>`;
    $('filters').innerHTML = btn('all', 'Mind', TYPES.reduce((a, t) => a + pool()[t].length, 0)) + TYPES.map((t, ti) => btn(String(ti), t, pool()[t].length)).join('');
  }
  function applyFilter() {
    const q = lc($('search').value.trim()); let shown = 0;
    $('wordRows').querySelectorAll('.catgroup').forEach(g => {
      const on = filter === 'all' || filter === g.dataset.ti; let any = false;
      g.querySelectorAll('.wordrow').forEach(r => { const v = r.querySelector('input').value; const hit = !q || lc(v).includes(q) || lc(r.querySelector('input').dataset.orig).includes(q); r.classList.toggle('hidden', !hit); if (hit) any = true; if (hit && on) shown++; });
      g.classList.toggle('hidden', !on || !any);
    });
    $('wordCount').textContent = shown + ' szó / kifejezés';
  }
  function setFilter(f) {
    filter = f; renderFilters(); applyFilter();
    if (f !== 'all') $('wordCategory').selectedIndex = +f;
  }

  function saveRow(row) {
    if (!unlocked) return;
    const input = row.querySelector('input'), t = TYPES[+row.dataset.ti], i = +row.dataset.i, v = input.value.trim();
    if (!v || v === input.dataset.orig) return;
    if (pool()[t].some((w, k) => k !== i && lc(w) === lc(v))) { alert('Ez már benne van!'); return; }
    pool()[t][i] = v; saved();
    input.value = v; input.dataset.orig = v; row.classList.remove('dirty'); row.querySelector('[data-save]').disabled = true;
  }
  function deleteRow(row) {
    if (!unlocked) return;
    if (!window.confirm('Biztosan törlöd ezt a szót?')) return;
    const group = row.parentElement, t = TYPES[+row.dataset.ti], i = +row.dataset.i;
    pool()[t].splice(i, 1); saved(); row.remove();
    group.querySelectorAll('.wordrow').forEach((r, k) => { r.dataset.i = k; r.querySelector('input').setAttribute('aria-label', 'Szó ' + (k + 1)); });
    renderFilters(); applyFilter();
  }
  function addWord() {
    if (!unlocked) return;
    const v = $('newWord').value.trim(), ti = $('wordCategory').selectedIndex, t = TYPES[ti];
    if (!v) return;
    if (pool()[t].some(w => lc(w) === lc(v))) { alert('Ez már benne van!'); return; }
    pool()[t].push(v); saved();
    const rows = $('wordRows').querySelector(`.catgroup[data-ti="${ti}"] .rows`);
    rows.insertAdjacentHTML('beforeend', rowHTML(ti, pool()[t].length - 1, v)); applyLock();
    $('newWord').value = ''; $('search').value = ''; if (filter !== 'all' && filter !== String(ti)) filter = String(ti);
    renderFilters(); applyFilter();
    const row = rows.lastElementChild; row.classList.add('flash'); row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  /* szerkesztés / törlés / mentés (eseménydelegálás) */
  $('wordRows').addEventListener('input', e => { const row = e.target.closest('.wordrow'); if (!row) return; const input = row.querySelector('input'), d = input.value.trim() !== input.dataset.orig; row.classList.toggle('dirty', d); row.querySelector('[data-save]').disabled = !d; });
  $('wordRows').addEventListener('click', e => { const row = e.target.closest('.wordrow'); if (!row) return; if (e.target.closest('[data-save]')) saveRow(row); else if (e.target.closest('[data-del]')) deleteRow(row); });
  $('wordRows').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('.wordrow input')) saveRow(e.target.closest('.wordrow')); });
  $('filters').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) setFilter(b.dataset.f); });
  $('search').addEventListener('input', applyFilter);
  $('addWord').onclick = addWord;
  $('newWord').onkeydown = e => { if (e.key === 'Enter') addWord(); };

  /* export / import */
  $('exportWords').onclick = () => store.download('activity-szolista.json');
  $('exportSharedWords').onclick = () => { store.download('words.json'); $('sharedStatus').textContent = 'words.json exportálva. Töltsd fel a GitHub repóba a HTML mellé (a régi helyére).'; };
  $('importWords').onchange = async e => {
    const f = e.target.files[0]; if (!f || !unlocked) { e.target.value = ''; return; }
    try {
      const data = JSON.parse(await f.text());
      if (!store.valid(data)) throw Error('Nem megfelelő szólista JSON');
      if (window.confirm('Az importálás felülírja a jelenlegi helyi szólistát. Folytatod?')) { store.replace(data); renderAll(); $('saveStatus').textContent = '💾 Importálva és elmentve. ' + stamp(); alert('Szólista betöltve!'); }
    } catch (err) { alert('Nem sikerült betölteni: ' + err.message); }
    e.target.value = '';
  };

  /* közös words.json */
  $('loadSharedWords').onclick = async () => {
    if (!unlocked) return;
    let data; try { data = await store.fetchShared(); } catch (e) { $('sharedStatus').textContent = 'A közös words.json most nem érhető el (' + e.message + '). A helyi szólistád ettől még megmarad.'; return; }
    if (!window.confirm('A betöltés felülírja a jelenlegi szólistát. Folytatod?')) return;
    store.replace(data); renderAll(); $('sharedStatus').textContent = '🌲 Közös szólista betöltve. ' + stamp();
  };
  $('mergeSharedWords').onclick = async () => {
    if (!unlocked) return;
    let data, from = 'a közös words.json-ból';
    try { data = await store.fetchShared(); } catch (e) { data = store.defaults; from = 'a beépített alaplistából (a words.json nem érhető el)'; }
    if (hasDirty() && !window.confirm('Mentetlen módosításaid vannak, ezek elvesznek. Folytatod?')) return;
    const n = store.merge(data); renderAll(); $('sharedStatus').textContent = n ? '➕ ' + n + ' új szó került a listádba ' + from + '. A saját szavaid érintetlenek.' : 'Nincs új szó: ' + from + ' minden szó már megvan nálad.';
  };

  /* mentetlen szerkesztés védelme navigációkor (egy kérdés: vagy a saját, vagy a böngészős) */
  document.querySelectorAll('.topnav a').forEach(a => a.addEventListener('click', e => {
    if (hasDirty() && !window.confirm('Mentetlen szómódosításaid vannak. Eldobod őket?')) { e.preventDefault(); return; }
    leaving = true;
  }));
  window.addEventListener('beforeunload', e => { if (!leaving && hasDirty()) { e.preventDefault(); e.returnValue = ''; } });

  const openFromHash = () => { if (location.hash === '#szogyar') { $('wordsPanel').open = true; $('szogyar').scrollIntoView(); } };
  openFromHash(); window.addEventListener('hashchange', openFromHash);

  renderAll();
  if (store.source === 'default') $('saveStatus').textContent = '💾 Még nincs saját mentés: az alaplista látszik. Az első módosítással ebben a böngészőben létrejön a saját listád.';
  store.init().then(() => { if (!hasDirty()) { renderAll(); if (store.source === 'shared') $('saveStatus').textContent = '💾 Még nincs saját mentés: a repóban lévő közös words.json látszik. Az első módosítással létrejön a saját helyi listád.'; } });
})();
