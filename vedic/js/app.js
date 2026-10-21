/* UI layer. All rendering is local; user-entered text is always HTML-escaped. */
(function () {
  'use strict';
  const J = window.Jyotish, D = window.JyotishData, I = window.JyotishInterpret, C = window.JyotishCharts, V = window.Vault, AI = window.JyotishAI, GD = window.JyotishGuidance, W = window.Western;
  const { esc } = C;
  const { ord, list, fmtDate, fmtMonth } = I;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const app = $('#app');

  // Questions typed into the app (askText) are kept in memory only and never saved.
  const state = { profileId: null, tab: 'overview', editing: null, varga: 'D9', cache: new Map(), wcache: new Map(), aiOut: '', aiBusy: false, aiPreview: false, askText: '' };
  const settings = () => V.data.settings;

  /* ---------------- utilities ---------------- */
  function toast(msg) {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }
  const toneOf = (score) => (score >= 6.2 ? 'good' : score >= 4.4 ? 'mixed' : 'hard');
  const scoreBar = (score, max) => `<div class="score"><div class="bar ${toneOf(score * 10 / (max || 10))}"><i data-w="${(score / (max || 10) * 100).toFixed(0)}"></i></div><b>${score}/${max || 10}</b></div>`;
  function applyBars() { document.querySelectorAll('[data-w]').forEach((el) => { el.style.width = el.getAttribute('data-w') + '%'; }); }
  const ageStr = (a) => `${Math.floor(a)}`;
  function applyTheme() { const t = V.isUnlocked() && settings().theme; if (t && t !== 'auto') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); }

  function timeZones() {
    // Some browsers list legacy IDs (e.g. Asia/Calcutta), so merge in the gazetteer's zones too.
    let zs = [];
    try { zs = Intl.supportedValuesOf('timeZone'); } catch (e) { /* older browser */ }
    return [...new Set([...zs, ...D.CITIES.map((c) => c[3]), 'UTC'])].sort();
  }

  /* ---------------- auto-lock ---------------- */
  let lastActive = Date.now();
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { lastActive = Date.now(); }, { passive: true }));
  setInterval(() => {
    if (!V.isUnlocked()) return;
    const mins = +(settings().autoLock || 10);
    if (mins > 0 && Date.now() - lastActive > mins * 60000) lock('Locked after inactivity');
  }, 15000);
  function lock(msg) {
    V.lock();
    state.cache.clear(); state.wcache.clear(); state.aiOut = ''; state.askText = ''; state.profileId = null; state.editing = null;
    applyTheme();
    renderLock();
    if (msg) toast(msg);
  }

  /* ---------------- lock screen ---------------- */
  function renderLock() {
    const exists = V.exists();
    app.innerHTML = `
    <div class="lock"><div class="lock-card">
      <div class="brand"><div class="brand-mark">✦</div><div><h1>Jyotish Vault</h1><div class="muted small">Private Vedic astrology</div></div></div>
      ${exists ? `
        <p>Enter your passphrase to decrypt your vault on this device.</p>
        <form id="unlockForm" autocomplete="off">
          <label for="pass">Passphrase</label>
          <input id="pass" type="password" autocomplete="current-password" required autofocus/>
          <div class="err" id="err"></div>
          <div class="lock-actions"><button class="primary" type="submit">Unlock</button></div>
        </form>
        <details><summary class="small muted">Other options</summary>
          <div class="lock-actions">
            <button type="button" id="importBtn">Restore from backup file</button>
            <button type="button" id="wipeBtn" class="danger">Erase vault from this device</button>
          </div>
        </details>` : `
        <p>Your data never leaves this device. Before adding anyone’s birth details, create a passphrase:</p>
        <ul class="small muted">
          <li>Everything is encrypted with AES-256-GCM using a key derived from your passphrase (PBKDF2, 600,000 rounds).</li>
          <li>No accounts, no server, no analytics. The app makes no network requests (the optional AI tab is off unless you turn it on).</li>
          <li>There is no recovery. If you forget the passphrase, nobody — including the developer — can open the vault.</li>
        </ul>
        <form id="createForm" autocomplete="off">
          <label for="p1">New passphrase (min. 10 characters — a short sentence works well)</label>
          <input id="p1" type="password" autocomplete="new-password" minlength="10" required autofocus/>
          <label for="p2">Repeat passphrase</label>
          <input id="p2" type="password" autocomplete="new-password" minlength="10" required/>
          <div class="err" id="err"></div>
          <div class="lock-actions"><button class="primary" type="submit">Create encrypted vault</button><button type="button" id="importBtn">Restore from backup file</button></div>
        </form>`}
      <input type="file" id="importFile" accept=".json,.jvault,application/json" class="hidden"/>
    </div></div>`;
    const err = $('#err');
    const busy = (f, on) => { const b = f.querySelector('button[type=submit]'); b.disabled = on; b.innerHTML = on ? '<span class="spinner"></span> Working…' : b.dataset.label || b.textContent; };
    const uf = $('#unlockForm');
    if (uf) uf.addEventListener('submit', async (e) => {
      e.preventDefault();
      uf.querySelector('button[type=submit]').dataset.label = 'Unlock';
      busy(uf, true); err.textContent = '';
      try { await V.unlock($('#pass').value); $('#pass').value = ''; afterUnlock(); } catch (x) { err.textContent = x.message; busy(uf, false); }
    });
    const cf = $('#createForm');
    if (cf) cf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = $('#p1').value, b = $('#p2').value;
      if (a.length < 10) { err.textContent = 'Use at least 10 characters.'; return; }
      if (a !== b) { err.textContent = 'Passphrases do not match.'; return; }
      cf.querySelector('button[type=submit]').dataset.label = 'Create encrypted vault';
      busy(cf, true);
      try { await V.create(a); $('#p1').value = $('#p2').value = ''; state.editing = 'new'; afterUnlock(); } catch (x) { err.textContent = x.message; busy(cf, false); }
    });
    $('#importBtn').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const text = await f.text();
      const pass = prompt('Passphrase for this backup:');
      if (!pass) return;
      if (V.exists() && !confirm('This replaces the vault currently stored on this device. Continue?')) return;
      try { await V.unlock(pass, text); afterUnlock(); toast('Backup restored'); } catch (x) { err.textContent = x.message; }
    });
    const wb = $('#wipeBtn');
    if (wb) wb.addEventListener('click', () => {
      if (confirm('Permanently erase the encrypted vault from this browser? Without a backup file this cannot be undone.') && prompt('Type ERASE to confirm') === 'ERASE') { V.wipe(); renderLock(); toast('Vault erased'); }
    });
  }

  function afterUnlock() {
    lastActive = Date.now();
    applyTheme();
    const ps = V.data.profiles;
    if (!state.editing && ps.length) state.profileId = ps[0].id;
    if (!ps.length) state.editing = 'new';
    render();
  }

  /* ---------------- chart computation ---------------- */
  function birthUtc(p) {
    const [y, m, d] = p.date.split('-').map(Number);
    const [hh, mm] = (p.time || '12:00').split(':').map(Number);
    if (p.tzMode === 'offset') return J.localToUtc(y, m, d, hh, mm, Math.round(parseFloat(p.offset) * 60));
    return J.localToUtc(y, m, d, hh, mm, p.tz);
  }
  function analysisFor(p) {
    const key = p.id + '|' + p.updated;
    if (state.cache.has(key)) return state.cache.get(key);
    const utc = birthUtc(p);
    const [y, m, d] = p.date.split('-').map(Number);
    const chart = J.computeChart({ utc, lat: +p.lat, lon: +p.lon, weekday: new Date(Date.UTC(y, m - 1, d)).getUTCDay() });
    const an = I.analyze(chart, { gender: p.gender });
    state.cache.set(key, an);
    return an;
  }
  const current = () => V.data.profiles.find((x) => x.id === state.profileId);

  /* ---------------- shell ---------------- */
  function render() {
    if (!V.isUnlocked()) return renderLock();
    const ps = V.data.profiles;
    const p = current();
    app.innerHTML = `
    <div class="shell">
      <aside class="side" id="side">
        <div class="brand"><div class="brand-mark">✦</div><div><b>Jyotish Vault</b><div class="muted small">🔒 encrypted · offline</div></div></div>
        <button class="primary" data-act="new">+ Add person</button>
        <nav class="plist">${ps.map((x) => `<button data-act="open" data-id="${esc(x.id)}" class="${x.id === state.profileId && !state.editing ? 'active' : ''}">${esc(x.name || 'Unnamed')}<span class="sub">${esc(x.date)}${x.place ? ' · ' + esc(x.place) : ''}</span></button>`).join('') || '<p class="muted small">No one added yet.</p>'}</nav>
        <div class="side-foot">
          <button data-act="settings">⚙ Settings & backup</button>
          <button data-act="lock">🔒 Lock now</button>
        </div>
      </aside>
      <main class="main" id="main"></main>
    </div>`;
    const main = $('#main');
    if (state.editing === 'settings') renderSettings(main);
    else if (state.editing) renderForm(main, state.editing === 'new' ? null : ps.find((x) => x.id === state.editing));
    else if (p) renderProfile(main, p);
    else main.innerHTML = '<div class="empty"><h2>Add someone to begin</h2><button class="primary" data-act="new">+ Add person</button></div>';
    applyBars();
  }

  app.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const side = $('#side');
    if (side) side.classList.remove('open');
    if (act === 'new') { state.editing = 'new'; render(); }
    else if (act === 'open') { state.profileId = b.dataset.id; state.editing = null; state.aiOut = ''; render(); }
    else if (act === 'settings') { state.editing = 'settings'; render(); }
    else if (act === 'lock') lock('Vault locked');
    else if (act === 'menu') { side.classList.add('open'); }
    else if (act === 'tab') { state.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }
    else if (act === 'edit') { state.editing = state.profileId; render(); }
    else if (act === 'cancel') { state.editing = null; render(); }
    else if (act === 'delete') {
      const p = current();
      if (p && confirm(`Delete ${p.name || 'this person'} from the vault?`)) {
        V.data.profiles = V.data.profiles.filter((x) => x.id !== p.id);
        await V.save(); state.profileId = V.data.profiles[0] ? V.data.profiles[0].id : null; render(); toast('Deleted');
      }
    }
    else if (act === 'print') window.print();
    else if (act === 'ai-preview') { state.aiPreview = !state.aiPreview; render(); }
    else if (act === 'ai-ask') askAI();
    else if (act === 'ask-chip') { state.askText = b.dataset.q; render(); }
  });
  app.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'vargaSel') { state.varga = t.value; render(); }
    if (t.id === 'styleSel') { settings().chartStyle = t.value; await V.save(); render(); }
  });

  /* ---------------- add / edit form ---------------- */
  function renderForm(main, p) {
    p = p || { gender: '', tzMode: 'zone', tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
    const zones = timeZones();
    if (p.tz && !zones.includes(p.tz)) zones.unshift(p.tz);
    main.innerHTML = `
    <div class="topbar"><button class="menu-btn" data-act="menu" aria-label="Menu">☰</button><h1>${p.id ? 'Edit details' : 'Add a person'}</h1></div>
    <div class="card form-card">
      <form id="pform" autocomplete="off">
        <div class="notice">These details are encrypted on this device the moment you save. Use a nickname if you prefer — the name is never used in calculations.</div>
        <div class="row">
          <div><label for="f-name">Name or nickname</label><input id="f-name" maxlength="80" value="${esc(p.name || '')}"/></div>
          <div><label for="f-gender">Gender (used for the spouse significator)</label>
            <select id="f-gender"><option value="">Prefer not to say</option><option value="female" ${p.gender === 'female' ? 'selected' : ''}>Female</option><option value="male" ${p.gender === 'male' ? 'selected' : ''}>Male</option><option value="other" ${p.gender === 'other' ? 'selected' : ''}>Other</option></select></div>
        </div>
        <div class="row">
          <div><label for="f-date">Date of birth</label><input id="f-date" type="date" required value="${esc(p.date || '')}" min="1800-01-01" max="2100-12-31"/></div>
          <div><label for="f-time">Time of birth (local clock time, 24h)</label><input id="f-time" type="time" step="60" required value="${esc(p.time || '')}"/></div>
        </div>
        <label for="f-city">Birth place — pick from the offline list, or type coordinates below</label>
        <input id="f-city" list="cities" placeholder="Start typing a city…" value="${esc(p.place || '')}"/>
        <datalist id="cities">${D.CITIES.map((c) => `<option value="${esc(c[0])}"></option>`).join('')}</datalist>
        <div class="row">
          <div><label for="f-lat">Latitude (° north +, south −)</label><input id="f-lat" type="number" step="0.0001" min="-90" max="90" required value="${esc(p.lat ?? '')}"/></div>
          <div><label for="f-lon">Longitude (° east +, west −)</label><input id="f-lon" type="number" step="0.0001" min="-180" max="180" required value="${esc(p.lon ?? '')}"/></div>
        </div>
        <div class="row">
          <div><label for="f-tzmode">Time zone</label>
            <select id="f-tzmode"><option value="zone" ${p.tzMode !== 'offset' ? 'selected' : ''}>Region (handles historical & daylight-saving changes)</option><option value="offset" ${p.tzMode === 'offset' ? 'selected' : ''}>Fixed UTC offset</option></select></div>
          <div id="tzZoneWrap"><label for="f-tz">Region</label><select id="f-tz">${zones.map((z) => `<option ${z === p.tz ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></div>
          <div id="tzOffWrap"><label for="f-off">UTC offset in hours (e.g. 5.5)</label><input id="f-off" type="number" step="0.25" min="-14" max="14" value="${esc(p.offset ?? '')}"/></div>
        </div>
        <p class="small muted" id="utcPreview"></p>
        <label for="f-notes">Private notes (optional, encrypted)</label>
        <textarea id="f-notes" rows="2" maxlength="2000">${esc(p.notes || '')}</textarea>
        <div class="notice small">Tip: the Ascendant changes sign roughly every two hours, so an exact birth time matters. Coordinates can come from any map; to keep things private, you can look up the town rather than an address.</div>
        <div class="err" id="ferr"></div>
        <div class="lock-actions"><button class="primary" type="submit">${p.id ? 'Save changes' : 'Save & generate reading'}</button>${V.data.profiles.length ? '<button type="button" data-act="cancel">Cancel</button>' : ''}${p.id ? '<button type="button" class="danger" data-act="delete">Delete</button>' : ''}</div>
      </form>
    </div>`;
    const f = $('#pform');
    const syncTz = () => { const off = $('#f-tzmode').value === 'offset'; $('#tzZoneWrap').classList.toggle('hidden', off); $('#tzOffWrap').classList.toggle('hidden', !off); preview(); };
    const preview = () => {
      try {
        const q = collect(true);
        if (!q.date || !q.time) { $('#utcPreview').textContent = ''; return; }
        const u = birthUtc(q);
        if (isNaN(u)) throw new Error('bad');
        $('#utcPreview').textContent = `= ${u.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
      } catch (x) { $('#utcPreview').textContent = ''; }
    };
    const collect = () => ({
      ...p, name: $('#f-name').value.trim(), gender: $('#f-gender').value, date: $('#f-date').value, time: $('#f-time').value,
      place: $('#f-city').value.trim(), lat: $('#f-lat').value, lon: $('#f-lon').value, tzMode: $('#f-tzmode').value, tz: $('#f-tz').value, offset: $('#f-off').value, notes: $('#f-notes').value,
    });
    $('#f-city').addEventListener('change', () => {
      const c = D.CITIES.find((x) => x[0].toLowerCase() === $('#f-city').value.trim().toLowerCase());
      if (c) { $('#f-lat').value = c[1]; $('#f-lon').value = c[2]; $('#f-tzmode').value = 'zone'; $('#f-tz').value = c[3]; syncTz(); }
    });
    ['f-date', 'f-time', 'f-tz', 'f-off'].forEach((id) => $('#' + id).addEventListener('input', preview));
    $('#f-tzmode').addEventListener('change', syncTz);
    syncTz();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = collect();
      const err = $('#ferr');
      if (q.lat === '' || q.lon === '' || isNaN(+q.lat) || isNaN(+q.lon)) { err.textContent = 'Please choose a city or enter latitude and longitude.'; return; }
      if (q.tzMode === 'offset' && (q.offset === '' || isNaN(+q.offset))) { err.textContent = 'Please enter the UTC offset.'; return; }
      if (Math.abs(+q.lat) > 66) { err.textContent = 'Latitudes beyond ±66° make the Ascendant unreliable; please double-check.'; }
      q.id = q.id || crypto.randomUUID();
      q.updated = Date.now();
      const i = V.data.profiles.findIndex((x) => x.id === q.id);
      if (i >= 0) V.data.profiles[i] = q; else V.data.profiles.push(q);
      await V.save();
      state.profileId = q.id; state.editing = null; state.tab = 'overview'; state.aiOut = '';
      render();
      toast('Saved (encrypted)');
    });
  }

  /* ---------------- settings ---------------- */
  function renderSettings(main) {
    const s = settings();
    main.innerHTML = `
    <div class="topbar"><button class="menu-btn" data-act="menu" aria-label="Menu">☰</button><h1>Settings & backup</h1><button data-act="cancel">Close</button></div>
    <div class="grid2">
      <div class="card"><h2>Security</h2>
        <label for="s-lock">Auto-lock after inactivity</label>
        <select id="s-lock">${[[2, '2 minutes'], [5, '5 minutes'], [10, '10 minutes'], [30, '30 minutes'], [0, 'Never']].map(([v, t]) => `<option value="${v}" ${+(s.autoLock ?? 10) === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <form id="pwForm" autocomplete="off">
          <label for="np1">Change passphrase</label><input id="np1" type="password" autocomplete="new-password" placeholder="New passphrase (min. 10)"/>
          <label for="np2" class="hidden">Repeat</label><input id="np2" type="password" autocomplete="new-password" placeholder="Repeat new passphrase"/>
          <div class="lock-actions"><button type="submit">Change passphrase</button></div>
        </form>
      </div>
      <div class="card"><h2>Backup</h2>
        <p class="small muted">The backup file is the same encrypted blob stored in this browser. It can only be opened with your passphrase. Keep a copy somewhere safe — clearing browser data deletes the vault.</p>
        <div class="lock-actions"><button id="exportBtn">Download encrypted backup</button></div>
      </div>
      <div class="card"><h2>Display</h2>
        <label for="s-theme">Theme</label>
        <select id="s-theme">${[['auto', 'Match system'], ['light', 'Light'], ['dark', 'Dark']].map(([v, t]) => `<option value="${v}" ${(s.theme || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <label for="s-style">Chart style</label>
        <select id="s-style">${[['north', 'North Indian (diamond)'], ['south', 'South Indian (square)']].map(([v, t]) => `<option value="${v}" ${(s.chartStyle || 'north') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      </div>
      <div class="card"><h2>Optional AI commentary</h2>
        <p class="small muted">Off by default. When on, an <b>Ask Claude</b> tab appears. Pressing it sends an <b>anonymised</b> chart (no name, birth date, time, place or coordinates; degrees rounded; periods shown as ages) directly from your browser to Anthropic’s API using your own API key. Nothing is sent until you press the button, and you can preview exactly what goes out.</p>
        <label class="check"><input type="checkbox" id="s-ai" ${s.aiEnabled ? 'checked' : ''}/> Enable the Ask Claude tab</label>
        <label for="s-key">Anthropic API key (stored encrypted in the vault)</label>
        <input id="s-key" type="password" autocomplete="off" placeholder="sk-ant-…" value="${esc(s.apiKey || '')}"/>
        <label for="s-model">Model</label>
        <select id="s-model">${[['claude-opus-5-5', 'Claude Opus 5.5 (default)'], ['claude-sonnet-5-5', 'Claude Sonnet 5.5'], ['claude-haiku-5-5', 'Claude Haiku 5.5']].map(([v, t]) => `<option value="${v}" ${(s.model || 'claude-opus-5-5') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <div class="lock-actions"><button id="saveAi" class="primary">Save AI settings</button></div>
      </div>
    </div>`;
    $('#s-lock').addEventListener('change', async (e) => { s.autoLock = +e.target.value; await V.save(); toast('Saved'); });
    $('#s-theme').addEventListener('change', async (e) => { s.theme = e.target.value; await V.save(); applyTheme(); });
    $('#s-style').addEventListener('change', async (e) => { s.chartStyle = e.target.value; await V.save(); toast('Saved'); });
    $('#saveAi').addEventListener('click', async () => { s.aiEnabled = $('#s-ai').checked; s.apiKey = $('#s-key').value.trim(); s.model = $('#s-model').value; await V.save(); toast('AI settings saved (encrypted)'); render(); });
    $('#exportBtn').addEventListener('click', () => {
      const blob = new Blob([V.exportBlob()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `jyotish-vault-${new Date().toISOString().slice(0, 10)}.jvault`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });
    $('#pwForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = $('#np1').value, b = $('#np2').value;
      if (a.length < 10) return toast('Use at least 10 characters');
      if (a !== b) return toast('Passphrases do not match');
      await V.changePassphrase(a); $('#np1').value = $('#np2').value = ''; toast('Passphrase changed — download a fresh backup');
    });
  }

  /* ---------------- profile views ---------------- */
  const TABS = [['overview', 'Overview'], ['today', 'Today & now'], ['ask', 'Questions'], ['life', 'Life story'], ['areas', 'Life areas'], ['remedies', 'Remedies'], ['spirit', 'Spiritual path'], ['charts', 'Charts & planets'], ['yogas', 'Yogas'], ['dashas', 'Dashas'], ['western', 'Western'], ['ai', 'Ask Claude']];

  function renderProfile(main, p) {
    let an;
    try { an = analysisFor(p); } catch (x) {
      main.innerHTML = `<div class="card"><h2>Could not compute this chart</h2><p>${esc(x.message)}</p><button data-act="edit">Edit details</button></div>`;
      return;
    }
    const tabs = TABS.filter(([k]) => k !== 'ai' || settings().aiEnabled);
    if (!tabs.find(([k]) => k === state.tab)) state.tab = 'overview';
    main.innerHTML = `
      <div class="topbar"><button class="menu-btn" data-act="menu" aria-label="Menu">☰</button>
        <h1>${esc(p.name || 'Unnamed')}</h1>
        <button data-act="edit">Edit</button><button data-act="print">Print</button></div>
      <nav class="tabs">${tabs.map(([k, t]) => `<button data-act="tab" data-tab="${k}" class="${state.tab === k ? 'active' : ''}">${t}</button>`).join('')}</nav>
      <div id="view"></div>`;
    const view = $('#view');
    const fn = { overview: vOverview, today: vToday, ask: vAsk, life: vLife, areas: vAreas, remedies: vRemedies, spirit: vSpirit, charts: vCharts, yogas: vYogas, dashas: vDashas, western: vWestern, ai: vAI }[state.tab];
    view.innerHTML = fn(an, p);
    if (state.tab === 'ask') bindAsk();
  }

  const chartSvg = (an, key, title) => {
    const c = an.ctx.chart;
    const signs = c.vargas[key];
    const extra = key === 'D1' ? Object.fromEntries(J.PLANETS.map((x) => [x, { deg: c.planets[x].deg, retro: c.planets[x].retro }])) : Object.fromEntries(J.PLANETS.map((x) => [x, { retro: c.planets[x].retro }]));
    return (settings().chartStyle === 'south' ? C.southIndian(signs, extra, title) : C.northIndian(signs, extra));
  };

  function vOverview(an, p) {
    const c = an.ctx.chart, P = c.planets;
    const pr = I.present(an);
    const da = pr.dasha;
    const birth = birthUtc(p);
    return `
    <div class="grid2">
      <div class="card">
        <h2>Birth chart (D1 Rashi)</h2>
        <div class="chart-box">${chartSvg(an, 'D1', 'Rashi')}</div>
      </div>
      <div class="card">
        <h2>Key placements</h2>
        <dl class="kv">
          <dt>Ascendant</dt><dd>${J.SIGNS[c.lagna.sign]} ${J.fmtDeg(c.lagna.deg)} · ${c.lagna.nakshatra.name} ${c.lagna.nakshatra.pada}</dd>
          <dt>Moon sign (Rashi)</dt><dd>${J.SIGNS[P.Moon.sign]} (${J.SIGNS_SA[P.Moon.sign]})</dd>
          <dt>Birth star</dt><dd>${P.Moon.nakshatra.name}, pada ${P.Moon.nakshatra.pada} (lord ${P.Moon.nakshatra.lord})</dd>
          <dt>Sun sign</dt><dd>${J.SIGNS[P.Sun.sign]}</dd>
          <dt>Birth tithi</dt><dd>${c.panchanga.tithi.paksha} ${c.panchanga.tithi.name} · ${c.panchanga.vara.name}</dd>
          <dt>Yoga / Karana</dt><dd>${c.panchanga.yoga.name} / ${c.panchanga.karana.name}</dd>
          <dt>Ayanamsa</dt><dd>Lahiri ${J.fmtDeg(c.ayanamsa)}</dd>
          <dt>Birth (UTC)</dt><dd>${birth.toISOString().replace('T', ' ').slice(0, 16)}</dd>
          <dt>Age now</dt><dd>${ageStr(pr.age)} years</dd>
          <dt>Current dasha</dt><dd>${da.md ? `${da.md.lord} / ${da.ad.lord} / ${da.pd.lord}` : '—'}</dd>
        </dl>
      </div>
    </div>
    <div class="card"><h2>Chart summary</h2><ul class="points">${an.overview.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></div>
    <div class="grid2">
      <div class="card"><h2>Navamsa (D9)</h2><p class="small muted">The ‘fruit’ of the chart: marriage, dharma and inner strength.</p><div class="chart-box">${chartSvg(an, 'D9', 'Navamsa')}</div></div>
      <div class="card"><h2>Life areas at a glance</h2>
        ${an.areas.map((a) => `<div class="small">${a.icon} ${esc(a.title)} <span class="pill ${toneOf(a.score)}">${a.rating}</span></div>${scoreBar(a.score)}`).join('')}
        <button class="link" data-act="tab" data-tab="areas">Read detailed commentary →</button>
      </div>
    </div>
    <div class="card tone-${toneOf(pr.dayScore)}"><h2>Right now</h2>
      <p>${esc(pr.periods[0] || '')}</p><p>${esc(pr.periods[1] || '')}</p>
      ${pr.sadeSati ? `<p><b>${esc(pr.sadeSati)}</b></p>` : ''}
      <p class="muted">${esc(pr.moonText)}</p>
      <button class="link" data-act="tab" data-tab="today">Full present-day forecast →</button>
    </div>
    <p class="small muted">Astrology describes tendencies according to tradition, not certainties. Use it for reflection, not for medical, legal or financial decisions.</p>`;
  }

  function vToday(an) {
    const pr = I.present(an);
    const pa = pr.panchanga;
    const now = pr.now;
    const fmtP = (x) => (x ? `${x.lord} <span class="muted small">${fmtDate(x.start)} – ${fmtDate(x.end)}</span>` : '—');
    return `
    <div class="grid3">
      <div class="card tone-${toneOf(pr.dayScore)}"><div class="muted small">${now.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</div>
        <div class="big-score">${pr.dayScore}<span class="muted small">/10</span></div>
        <div class="small">Personal day rating · age ${ageStr(pr.age)}</div></div>
      <div class="card"><h3>Running periods</h3><dl class="kv small"><dt>Mahadasha</dt><dd>${fmtP(pr.dasha.md)}</dd><dt>Antardasha</dt><dd>${fmtP(pr.dasha.ad)}</dd><dt>Pratyantar</dt><dd>${fmtP(pr.dasha.pd)}</dd></dl></div>
      <div class="card"><h3>Today’s panchanga</h3><dl class="kv small">
        <dt>Tithi</dt><dd>${pa.tithi.paksha} ${pa.tithi.name}</dd><dt>Nakshatra</dt><dd>${pa.nakshatra.name}</dd>
        <dt>Yoga</dt><dd>${pa.yoga.name} ${pa.yoga.auspicious ? '' : '<span class="pill hard">inauspicious</span>'}</dd>
        <dt>Karana</dt><dd>${pa.karana.name}</dd><dt>Vara</dt><dd>${pa.vara.name}</dd>
        <dt>Tara bala</dt><dd>${pr.tara.name} <span class="pill ${pr.tara.quality === 'good' ? 'good' : pr.tara.quality === 'bad' ? 'hard' : 'mixed'}">${pr.tara.quality}</span></dd></dl></div>
    </div>
    <div class="card"><h2>Today</h2>
      <p>${esc(pr.moonText)}</p><p>${esc(pr.tara.text)}</p>
      ${pr.sadeSati ? `<p><b>Saturn:</b> ${esc(pr.sadeSati)}</p>` : ''}
    </div>
    <div class="card"><h2>What the current period means</h2>${pr.periods.map((x) => `<p>${esc(x)}</p>`).join('')}</div>
    <div class="card"><h2>Present situation by area</h2><dl class="kv">${Object.entries(pr.areaNow).map(([k, v]) => `<dt><b>${esc(k)}</b></dt><dd>${esc(v)}</dd>`).join('')}</dl></div>
    <div class="card"><h2>Current transits (gochara)</h2><div class="tbl-wrap"><table>
      <tr><th>Planet</th><th>Sign</th><th>Nakshatra</th><th class="num">From Lagna</th><th class="num">From Moon</th><th class="num">Bindus</th><th>Verdict</th></tr>
      ${pr.transits.map((t) => `<tr><td>${t.planet}${t.retro && t.planet !== 'Rahu' && t.planet !== 'Ketu' ? ' ℞' : ''}</td><td>${J.SIGNS[t.sign]} ${Math.floor(t.deg)}°</td><td>${t.nakshatra.name}</td><td class="num">${ord(t.fromLagna)}</td><td class="num">${ord(t.fromMoon)}</td><td class="num">${t.bav ?? '–'} / ${t.sav}</td><td><span class="pill ${t.good ? 'good' : /mixed/.test(t.verdict) ? 'mixed' : 'hard'}">${t.verdict}</span></td></tr>`).join('')}
    </table></div><p class="small muted">Bindus = the planet’s own Ashtakavarga points / Sarvashtakavarga points in the transited sign. 4+ own bindus or 28+ total soften a difficult transit.</p></div>
    <div class="card"><h2>Next 12 months</h2><div class="tbl-wrap"><table><tr><th>Month</th><th>Outlook</th><th>Notes</th></tr>
      ${pr.months.map((m) => `<tr><td>${fmtMonth(m.date)}</td><td>${scoreBar(m.score)}</td><td class="small">${esc(m.text)}</td></tr>`).join('')}</table></div></div>
    <div class="card"><h2>Coming up (next 2 years)</h2><ul class="points">${pr.upcoming.map((u) => `<li><b>${fmtDate(u.date)}</b> — ${esc(u.text)}</li>`).join('') || '<li>No major changes.</li>'}</ul></div>`;
  }

  function vLife(an) {
    const now = Date.now();
    const tl = an.timeline;
    const tr = an.transitsLife;
    const sat = tr.sadeSati.map((s) => `<li><b>${fmtMonth(s.start)} – ${fmtMonth(s.end)}</b> (age ${ageStr(I.ageAt(an.ctx.birth, s.start))}–${ageStr(I.ageAt(an.ctx.birth, s.end))})${s.start <= now && now < s.end ? ' <span class="pill mixed">now</span>' : ''}</li>`).join('');
    return `
    <div class="card"><h2>Your life, chapter by chapter</h2>
      <p class="muted">Vimshottari dasha divides life into planetary chapters. Each chapter is read from the ruling planet’s strength, the houses it rules and occupies, and your life stage. Sub-periods (antardashas) fine-tune timing. Expand any chapter for year-by-year detail.</p>
      ${tl.map((m) => {
        const isNow = m.start <= now && now < m.end;
        return `<details ${isNow ? 'open' : ''}><summary><b>${m.lord} Mahadasha</b> <span class="muted">${fmtMonth(m.start)} – ${fmtMonth(m.end)} · age ${ageStr(m.ageStart)}–${ageStr(m.ageEnd)}</span> <span class="pill ${m.toneClass}">${m.tone}</span>${isNow ? '<span class="pill">you are here</span>' : ''}</summary>
          <p>${esc(m.text)}</p>
          ${m.ads.map((a) => `<div class="ad tone-${a.toneClass} ${a.start <= now && now < a.end ? 'now' : ''}">
            <b>${m.lord}–${a.lord}</b> <span class="muted small">${fmtMonth(a.start)} – ${fmtMonth(a.end)} · age ${a.ageStart.toFixed(1)}–${a.ageEnd.toFixed(1)}</span> <span class="pill ${a.toneClass}">${a.tone}</span>
            <div class="small">${esc(a.text)}</div>
            ${a.flags.length ? `<div>${a.flags.map((f) => `<span class="pill" title="${esc(f[1])}">${esc(f[0])}</span>`).join('')}</div><div class="small muted">${esc(a.flags.map((f) => f[0] + ': ' + f[1]).join(' · '))}</div>` : ''}
          </div>`).join('')}
        </details>`;
      }).join('')}
    </div>
    <div class="grid2">
      <div class="card"><h2>Sade Sati periods</h2><p class="small muted">Saturn’s 7½-year transit over the 12th, 1st and 2nd from your Moon — times of pressure, maturity and restructuring.</p><ul class="points">${sat || '<li>None within 100 years.</li>'}</ul></div>
      <div class="card"><h2>Saturn & Jupiter returns</h2>
        <p class="small muted">Saturn returns (~every 29½ yrs) mark life-stage resets; Jupiter returns (~every 12 yrs) bring renewal of growth and faith.</p>
        <ul class="points">${tr.satReturns.slice(0, 3).map((s) => `<li>Saturn return: <b>${fmtMonth(s.start)}</b> (age ${ageStr(I.ageAt(an.ctx.birth, s.start))})</li>`).join('')}
        ${tr.jupReturns.filter((s, i, a) => !i || s.start - a[i - 1].start > 3 * 365 * J.DAY_MS).slice(0, 7).map((s) => `<li>Jupiter return: <b>${fmtMonth(s.start)}</b> (age ${ageStr(I.ageAt(an.ctx.birth, s.start))})</li>`).join('')}</ul></div>
    </div>`;
  }

  function vAreas(an) {
    return an.areas.map((a) => `
      <div class="card tone-${toneOf(a.score)}"><h2>${a.icon} ${esc(a.title)} <span class="pill ${toneOf(a.score)}">${a.rating}</span></h2>
        ${scoreBar(a.score)}
        <ul class="points">${a.points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        ${a.advice.length ? `<h3>Guidance</h3><ul class="points">${a.advice.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      </div>`).join('') + '<p class="small muted">Scores combine house strength, lord placement, occupants, aspects, Ashtakavarga and karaka strength on a 0–10 scale.</p>';
  }

  function vCharts(an) {
    const c = an.ctx.chart;
    const keys = Object.keys(J.VARGAS);
    const av = c.ashtakavarga;
    const L = c.lagna.sign;
    return `
    <div class="card"><div class="row">
      <div><label for="vargaSel">Divisional chart</label><select id="vargaSel">${keys.map((k) => `<option value="${k}" ${state.varga === k ? 'selected' : ''}>${k} ${J.VARGAS[k].name} — ${J.VARGAS[k].topic}</option>`).join('')}</select></div>
      <div><label for="styleSel">Style</label><select id="styleSel"><option value="north" ${settings().chartStyle !== 'south' ? 'selected' : ''}>North Indian</option><option value="south" ${settings().chartStyle === 'south' ? 'selected' : ''}>South Indian</option></select></div>
    </div></div>
    <div class="grid2">
      <div class="card"><h2>D1 Rashi</h2><div class="chart-box">${chartSvg(an, 'D1', 'Rashi')}</div></div>
      <div class="card"><h2>${state.varga} ${J.VARGAS[state.varga].name}</h2><p class="small muted">${J.VARGAS[state.varga].topic}</p><div class="chart-box">${chartSvg(an, state.varga, J.VARGAS[state.varga].name)}</div></div>
    </div>
    <div class="card"><h2>Planets</h2><div class="tbl-wrap"><table>
      <tr><th>Planet</th><th>Sign</th><th>Degree</th><th>Nakshatra</th><th class="num">House</th><th>Dignity</th><th>Rules</th><th>Functional</th><th class="num">Strength</th></tr>
      <tr><td>Lagna</td><td>${J.SIGNS[L]}</td><td>${J.fmtDeg(c.lagna.deg)}</td><td>${c.lagna.nakshatra.name} ${c.lagna.nakshatra.pada}</td><td class="num">1</td><td colspan="4"></td></tr>
      ${J.PLANETS.map((x) => { const o = an.planets[x]; return `<tr><td>${x}${o.retro && x !== 'Rahu' && x !== 'Ketu' ? ' ℞' : ''}${o.combust ? ' <span class="pill hard">combust</span>' : ''}</td><td>${J.SIGNS[o.sign]}</td><td>${J.fmtDeg(o.deg)}</td><td>${o.nakshatra.name} ${o.nakshatra.pada} <span class="muted small">(${o.nakshatra.lord})</span></td><td class="num">${o.house}</td><td>${o.dignity}${o.vargottama ? ' · vargottama' : ''}</td><td>${o.owns.map(ord).join(', ') || '—'}</td><td>${o.functional.label}</td><td class="num" title="${esc(o.reasons.join('; '))}">${o.strength}</td></tr>`; }).join('')}
    </table></div><p class="small muted">Strength (0–100) blends dignity, house, directional strength, combustion, retrogression, Navamsa dignity, paksha bala and aspects. Hover a value for the reasons.</p></div>
    <div class="card"><h2>Houses</h2><div class="tbl-wrap"><table><tr><th class="num">#</th><th>Sign</th><th>Lord</th><th>Occupants</th><th>Aspected by</th><th class="num">SAV</th><th>Score</th></tr>
      ${an.houses.map((h) => `<tr><td class="num">${h.num}</td><td>${J.SIGNS[h.sign]}</td><td>${h.lord}</td><td>${h.occupants.join(', ') || '—'}</td><td>${h.aspectedBy.join(', ') || '—'}</td><td class="num">${h.sav}</td><td>${scoreBar(h.score)}</td></tr>`).join('')}</table></div></div>
    <div class="card"><h2>Ashtakavarga</h2><div class="tbl-wrap"><table>
      <tr><th></th>${J.SIGNS.map((s) => `<th class="num">${s.slice(0, 3)}</th>`).join('')}<th class="num">Total</th></tr>
      ${J.SEVEN.map((x) => `<tr><td>${x}</td>${av.bav[x].map((v) => `<td class="num ${v >= 5 ? 'av-hi' : v <= 2 ? 'av-lo' : ''}">${v}</td>`).join('')}<td class="num">${av.bav[x].reduce((a, b) => a + b, 0)}</td></tr>`).join('')}
      <tr class="now"><td>SAV</td>${av.sav.map((v) => `<td class="num ${v >= 30 ? 'av-hi' : v < 25 ? 'av-lo' : ''}">${v}</td>`).join('')}<td class="num">${av.sav.reduce((a, b) => a + b, 0)}</td></tr>
    </table></div><p class="small muted">Columns are signs (Aries…Pisces). Signs with 28+ SAV points are supportive for the houses they fall in and for transits through them.</p></div>`;
  }

  function vYogas(an) {
    const groups = [['raja', 'Raja (power & status) yogas'], ['wealth', 'Wealth yogas'], ['career', 'Career yogas'], ['intellect', 'Intellect yogas'], ['personality', 'Personality yogas'], ['spiritual', 'Spiritual yogas'], ['strength', 'Strengthening factors'], ['mixed', 'Mixed yogas'], ['dosha', 'Doshas & afflictions']];
    return groups.map(([k, t]) => {
      const ys = an.yogas.filter((y) => y.kind === k);
      if (!ys.length) return '';
      return `<div class="card"><h2>${t}</h2>${ys.map((y) => `<p><b>${esc(y.name)}</b> <span class="pill ${k === 'dosha' ? (y.strength === 'active' ? 'hard' : 'mixed') : 'good'}">${esc(y.strength)}</span><br/>${esc(y.text)}</p>`).join('')}</div>`;
    }).join('') || '<div class="card">No classical yogas detected.</div>';
  }

  function vDashas(an) {
    const now = Date.now();
    const md = an.ctx.chart.dasha.maha.filter((m) => m.end > an.ctx.birth);
    return `<div class="card"><h2>Vimshottari dasha</h2><p class="small muted">Balance at birth: ${an.ctx.chart.dasha.balance.lord} ${an.ctx.chart.dasha.balance.years.toFixed(2)} years. Year = 365.2425 days.</p>
      ${md.map((m) => `<details ${m.start <= now && now < m.end ? 'open' : ''}><summary><b>${m.lord}</b> <span class="muted">${fmtDate(m.start)} → ${fmtDate(m.end)}</span></summary>
        ${m.sub.map((a) => `<details ${a.start <= now && now < a.end ? 'open' : ''} class="ad ${a.start <= now && now < a.end ? 'now' : ''}"><summary>${m.lord}–${a.lord} <span class="muted small">${fmtDate(a.start)} → ${fmtDate(a.end)}</span></summary>
          <div class="tbl-wrap"><table>${a.sub.map((x) => `<tr class="${x.start <= now && now < x.end ? 'now' : ''}"><td>${m.lord}–${a.lord}–${x.lord}</td><td>${fmtDate(x.start)}</td><td>${fmtDate(x.end)}</td></tr>`).join('')}</table></div></details>`).join('')}
      </details>`).join('')}</div>`;
  }


  /* ---------------- Questions ---------------- */
  const ASK_ROUTES = [
    [/marr|wedding|spouse|husband|wife|partner|relationship|love/, 0], [/child|baby|pregnan|kids|son|daughter/, 1], [/career|job|promot|work|business|profession/, 2],
    [/retire/, 3], [/money|wealth|rich|income|finance|savings/, 4], [/house|home|property|land|flat|apartment/, 5], [/abroad|foreign|settle|relocat|visa|migrat|overseas/, 6],
    [/educat|study|degree|exam|college|university/, 7], [/health periods|when.*(ill|sick|health)/, 8], [/best (time|phase|period)|golden/, 9],
  ];
  function vAsk(an, p) {
    const pr = I.present(an);
    const qs = GD.lifeQuestions(an, pr, p.gender);
    const t = state.askText.trim();
    let result = '';
    if (t) {
      const low = t.toLowerCase();
      const h = GD.healthQuestion(an, pr, low);
      const spiritual = /enlighten|awaken|liberat|moksha|meditat|spiritual|somatic|kundalini|breathwork|retreat|practice/.test(low);
      const remedy = /remed|mantra|gem|stone|crystal|chant|wear|ring/.test(low);
      const route = ASK_ROUTES.find(([re]) => re.test(low));
      if (h.matched && !route) result = healthHtml(h);
      else if (route) result = qaHtml([qs[route[1]]]);
      else if (spiritual) result = `<div class="card"><p>Your question is about spiritual practice — see the <button class="link" data-act="tab" data-tab="spirit">Spiritual path</button> tab for liberation indicators, suitable paths and a month-by-month “ramp up / ground” guide.</p></div>`;
      else if (remedy) result = `<div class="card"><p>See the <button class="link" data-act="tab" data-tab="remedies">Remedies</button> tab for mantras, gemstones, crystals and charity tailored to this chart and the current period.</p></div>`;
      else result = `<div class="card"><p>I couldn’t match that to a built-in answer. Try naming a topic (marriage, career, retirement, money, property, abroad, children, education) or a body part/symptom.${settings().aiEnabled ? ' For free-form questions use the <button class="link" data-act="tab" data-tab="ai">Ask Claude</button> tab.' : ''}</p></div>`;
    }
    const chips = ['When will I get married?', 'When is retirement likely?', 'Career peaks?', 'Why am I having foot pain right now?', 'Knee pain', 'Trouble sleeping', 'Anxiety', 'Will I settle abroad?'];
    return `
    <div class="card"><h2>Ask a question</h2>
      <p class="small muted">Answered on this device from the chart — no AI, nothing sent anywhere, and the question isn’t saved.</p>
      <form id="askForm" autocomplete="off"><div class="row"><div><input id="askIn" maxlength="300" placeholder="e.g. Why am I having foot pain right now?" value="${esc(state.askText)}"/></div><div class="ask-btn"><button class="primary" type="submit">Answer</button></div></div></form>
      <div>${chips.map((q) => `<button class="pill chip" data-act="ask-chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    </div>
    ${result}
    <h2>Common life questions</h2>
    ${qaHtml(qs)}`;
  }
  function qaHtml(qs) {
    return qs.map((q) => `<div class="card"><h3>${esc(q.q)}</h3><p>${q.a.replace(/<(?!\/?b>)/g, '&lt;')}</p>${q.list.length ? `<ul class="points">${q.list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${q.note ? `<p class="small muted">${esc(q.note)}</p>` : ''}</div>`).join('');
  }
  function healthHtml(h) {
    return h.results.map((r) => `<div class="card tone-${r.factors.length >= 4 ? 'hard' : r.factors.length >= 2 ? 'mixed' : 'good'}">
      <h3>Body area: ${esc(r.area)} <span class="muted small">(${r.houses.map(ord).join(' & ')} house · ${esc(r.sign)} in the cosmic body)</span></h3>
      <p><b>${esc(r.verdict)}</b></p>
      ${r.factors.length ? `<h4>Astrological factors active now</h4><ul class="points">${r.factors.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.support.length ? `<h4>Supportive factors</h4><ul class="points">${r.support.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${r.remedies.length ? `<h4>Traditional remedies</h4><ul class="points">${r.remedies.map((m) => `<li><b>${m.planet}</b>: chant <i>${esc(m.beej)}</i> (108× daily on ${m.fast}s); ${esc(m.act)}; crystal: ${esc(m.crystal)}.</li>`).join('')}</ul>` : ''}
    </div>`).join('') + `<p class="notice warn small">${esc(h.disclaimer)}</p>`;
  }
  function bindAsk() {
    const f = $('#askForm');
    if (f) f.addEventListener('submit', (e) => { e.preventDefault(); state.askText = $('#askIn').value; render(); });
  }

  /* ---------------- Remedies ---------------- */
  function vRemedies(an) {
    const pr = I.present(an);
    const r = GD.remedies(an, pr);
    const row = (p) => { const m = GD.REMEDY[p]; return `<tr><td><b>${p}</b></td><td><i>${esc(m.beej)}</i><div class="small muted">${m.count.toLocaleString()} japa total (e.g. 108× daily) · ${m.fast}</div></td><td>${esc(m.deity)}</td><td>${esc(m.gem)}<div class="small muted">alt: ${esc(m.alt)}</div></td><td>${esc(m.crystal)}</td><td>${esc(m.colour)}</td><td class="small">${esc(m.charity)}</td></tr>`; };
    return `
    <div class="card"><h2>Priority remedies right now</h2>
      ${r.needs.length ? `<ul class="points">${r.needs.map((n) => { const m = GD.REMEDY[n.planet]; return `<li><b>${n.planet}</b> — ${esc(list(n.why))}.<br/>Mantra: <i>${esc(m.beej)}</i> (108× daily, ideally on ${m.fast}s; ${m.count.toLocaleString()} total for a full anushthana). Deity: ${esc(m.deity)}. Charity: ${esc(m.charity)}. Daily conduct: ${esc(m.act)}.</li>`; }).join('')}</ul>` : '<p>No planet stands out as needing remedies at present. Keep a simple daily practice.</p>'}
    </div>
    <div class="grid2">
      <div class="card"><h2>Gemstones suitable for this chart</h2>
        <ul class="points">${r.stones.map((s) => `<li><b>${esc(s.gem)}</b> for ${s.planet} — ${esc(s.role)}. Wear in ${esc(s.metal)} on the ${esc(s.finger)}, first on a ${s.fast} morning after chanting its mantra. Affordable alternatives: ${esc(s.alt)}. Crystal: ${esc(s.crystal)}.</li>`).join('')}</ul>
        ${r.avoid.length ? `<p><b>Avoid</b> the stones of: ${r.avoid.map((p) => `${p} (${esc(GD.REMEDY[p].gem.split(' —')[0])})`).join(', ')} — they rule difficult houses for your Ascendant.</p>` : ''}
        <p class="small muted">${esc(r.note)}</p>
      </div>
      <div class="card"><h2>Lifestyle remedies</h2>
        <ul class="points">${r.needs.slice(0, 3).map((n) => `<li><b>${n.planet}</b>: wear ${esc(GD.REMEDY[n.planet].colour)} on ${GD.REMEDY[n.planet].fast}s; ${esc(GD.REMEDY[n.planet].act)}.</li>`).join('') || '<li>Maintain balance; honour all nine grahas with Navagraha stotra on Saturdays.</li>'}
        <li>Navagraha stotra or Hanuman Chalisa daily is a safe, general remedy for all planets.</li></ul>
      </div>
    </div>
    <div class="card"><h2>All planetary remedies</h2><div class="tbl-wrap"><table><tr><th>Planet</th><th>Beej mantra</th><th>Deity</th><th>Gemstone</th><th>Crystal</th><th>Colour</th><th>Charity</th></tr>${J.PLANETS.map(row).join('')}</table></div></div>`;
  }

  /* ---------------- Spiritual path ---------------- */
  function vSpirit(an) {
    const pr = I.present(an);
    const s = GD.spiritual(an, pr);
    const cls = (m) => (m === 'Ramp up' ? 'good' : m === 'Steady' ? 'mixed' : 'hard');
    return `
    <div class="grid2">
      <div class="card"><h2>Liberation (moksha) potential</h2>${scoreBar(s.score)}
        <p>Atmakaraka <b>${s.ak}</b>, Karakamsa <b>${s.karakamsa}</b>.</p>
        <ul class="points">${s.indicators.map((x) => `<li>${esc(x)}</li>`).join('') || '<li>Few classical moksha signatures — this life emphasises dharma and worldly fulfilment, with spirituality as a supporting thread.</li>'}</ul></div>
      <div class="card"><h2>Right now</h2><p class="big-score"><span class="pill ${cls(s.now)}">${s.now}</span></p><p>${esc(s.months[0].why.join('; ') || 'No strong triggers either way.')}</p><p><b>Today:</b> ${esc(s.todayMode)}</p></div>
    </div>
    <div class="card"><h2>Paths that suit this chart</h2><ul class="points">${s.paths.map((x) => `<li><b>${esc(x.name)}</b> — ${esc(x.how)}</li>`).join('')}</ul></div>
    <div class="card"><h2>Somatic & intensive practice — when to push, when to ground</h2>
      <ul class="points">${s.cautions.map((x) => `<li>${esc(x)}</li>`).join('') || '<li>The chart shows a reasonably stable base for both gentle and intensive practice.</li>'}</ul>
      <div class="tbl-wrap"><table><tr><th>Month</th><th>Mode</th><th>Why</th></tr>${s.months.map((m) => `<tr><td>${fmtMonth(m.date)}</td><td><span class="pill ${cls(m.mode)}">${m.mode}</span></td><td class="small">${esc(m.why.join('; ') || '—')}</td></tr>`).join('')}</table></div>
      <p class="small muted"><b>Ramp up</b>: good time for retreats, longer sits, intensive breath or somatic work. <b>Steady</b>: keep your regular practice. <b>Ground & integrate</b>: favour regulating practices (walking, gentle yoga, yoga nidra, time in nature, therapy/integration) and postpone intense techniques.</p></div>
    <div class="card"><h2>Life windows for deepening practice</h2><ul class="points">${s.deepen.map((x) => `<li>${esc(x)}</li>`).join('') || '<li>—</li>'}</ul>
      <p class="small muted">Practices that destabilise sleep, mood or daily functioning are a signal to slow down, whatever the chart says. Work with a qualified teacher for advanced techniques.</p></div>`;
  }

  /* ---------------- Western ---------------- */
  function westernFor(p) {
    const key = p.id + '|' + p.updated;
    if (!state.wcache.has(key)) { const n = W.natal(birthUtc(p), +p.lat, +p.lon); state.wcache.set(key, { n, ms: W.milestones(n) }); }
    return state.wcache.get(key);
  }
  function vWestern(an, p) {
    const { n, ms } = westernFor(p);
    const it = W.interpret(n);
    const now = new Date();
    const tr = W.transitsNow(n, now);
    const pg = W.progressions(n, now);
    const ageNow = I.ageAt(n.utc, now);
    const pts = [...W.BODIES, 'Node', 'Ascendant', 'Midheaven'];
    return `
    <div class="notice small">Modern Western astrology uses the <b>tropical</b> zodiac (tied to the seasons), so signs here are usually one sign ahead of the Vedic (sidereal) chart. Houses: ${esc(n.system)}.</div>
    <div class="grid2">
      <div class="card"><h2>Big three & balance</h2>${it.lines.slice(0, 4).map((l) => `<p><b>${esc(l.title)}</b><br/>${esc(l.text)}</p>`).join('')}<p class="small">${esc(it.balance)}</p></div>
      <div class="card"><h2>Now</h2><p><b>Progressions:</b> ${esc(pg.sunText)} ${esc(pg.moonText)} Lunation cycle: ${esc(pg.phase)}.</p>
        <h3>Major transits to your chart</h3><ul class="points">${tr.list.slice(0, 8).map((t) => `<li>${esc(t.text)} <span class="muted small">(${t.orb.toFixed(1)}°)</span></li>`).join('') || '<li>No major outer-planet transits are exact right now — a consolidating period.</li>'}</ul></div>
    </div>
    <div class="card"><h2>Positions</h2><div class="tbl-wrap"><table><tr><th>Point</th><th>Sign</th><th>Degree</th><th class="num">House</th></tr>
      ${pts.map((k) => { const x = n.pts[k] || W.positions(n.utc)[k]; return `<tr><td>${W.GLYPH[k] || ''} ${k}${x.retro && k !== 'Node' ? ' ℞' : ''}</td><td>${J.SIGNS[x.sign]}</td><td>${J.fmtDeg(x.deg)}</td><td class="num">${x.house || '—'}</td></tr>`; }).join('')}</table></div></div>
    <div class="card"><h2>Planets</h2>${it.lines.slice(4).map((l) => `<p><b>${esc(l.title)}</b><br/>${esc(l.text)}</p>`).join('')}</div>
    <div class="card"><h2>Key aspects</h2>${it.aspectText.map((l) => `<p><b>${esc(l.title)}</b> — ${esc(l.text)}</p>`).join('')}</div>
    <div class="card"><h2>Life-cycle milestones</h2><div class="tbl-wrap"><table><tr><th>When</th><th class="num">Age</th><th>Cycle</th><th>Meaning</th></tr>
      ${ms.map((m) => `<tr class="${Math.abs(m.age - ageNow) < 1 ? 'now' : ''}"><td>${fmtMonth(m.date)}</td><td class="num">${m.age.toFixed(1)}</td><td>${esc(m.name)}</td><td class="small">${esc(m.meaning)}</td></tr>`).join('')}</table></div></div>`;
  }

  /* ---------------- AI ---------------- */
  function mdToHtml(md) {
    const lines = esc(md).split('\n');
    let html = '', inList = false;
    const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
    for (const raw of lines) {
      const l = raw.trimEnd();
      const li = /^\s*(?:[-*]|\d+\.)\s+(.*)/.exec(l);
      if (li) { if (!inList) { html += '<ul class="points">'; inList = true; } html += `<li>${inline(li[1])}</li>`; continue; }
      if (inList) { html += '</ul>'; inList = false; }
      const h = /^(#{1,4})\s+(.*)/.exec(l);
      if (h) { const n = Math.min(h[1].length + 1, 4); html += `<h${n}>${inline(h[2])}</h${n}>`; continue; }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(l)) { html += '<hr/>'; continue; }
      if (l.trim()) html += `<p>${inline(l)}</p>`;
    }
    if (inList) html += '</ul>';
    return html;
  }

  function vAI(an, p) {
    const s = settings();
    const payload = AI.anonymisedChart(an, new Date(), { includeGender: true, gender: p.gender });
    return `
    <div class="card"><h2>Ask Claude (optional)</h2>
      <div class="notice warn small">Privacy trade-off: this tab sends an <b>anonymised</b> chart to Anthropic’s API. It never includes the name, birth date, time, place, coordinates or notes. Degrees are rounded and periods are given as ages. Someone determined could still estimate a birth date range from planetary positions, so only use this if you are comfortable with that.</div>
      ${s.apiKey ? '' : '<p class="err">Add your API key in Settings first.</p>'}
      <label for="aiQ">Your question (optional — leave blank for a full reading)</label>
      <textarea id="aiQ" rows="3" maxlength="2000" placeholder="e.g. What does the next two years look like for my career?"></textarea>
      <label class="check"><input type="checkbox" id="aiGender" ${p.gender ? 'checked' : ''}/> Include gender (helps with spouse significators)</label>
      <div class="lock-actions"><button class="primary" data-act="ai-ask" ${s.apiKey && !state.aiBusy ? '' : 'disabled'}>${state.aiBusy ? '<span class="spinner"></span> Asking…' : 'Ask Claude'}</button><button data-act="ai-preview">${state.aiPreview ? 'Hide' : 'Preview'} exactly what will be sent</button></div>
      ${state.aiPreview ? `<pre class="payload">${esc(JSON.stringify(payload, null, 1))}</pre>` : ''}
    </div>
    ${state.aiOut ? `<div class="card ai-out">${state.aiOut}</div>` : ''}`;
  }
  async function askAI() {
    const p = current();
    const an = analysisFor(p);
    const s = settings();
    const q = $('#aiQ') ? $('#aiQ').value.trim() : '';
    const includeGender = $('#aiGender') && $('#aiGender').checked;
    if (!confirm('Send the anonymised chart to Anthropic’s API now?')) return;
    state.aiBusy = true; render();
    try {
      const payload = AI.anonymisedChart(an, new Date(), { includeGender, gender: p.gender });
      const r = await AI.ask({ apiKey: s.apiKey, model: s.model, payload, question: q });
      state.aiOut = mdToHtml(r.text) + (r.truncated ? '<p class="muted">(Response was cut off at the length limit.)</p>' : '');
    } catch (x) {
      state.aiOut = `<p class="err">${esc(x.message)}</p>`;
    } finally {
      state.aiBusy = false;
      if (V.isUnlocked()) render();
    }
  }

  /* ---------------- boot ---------------- */
  if (!window.crypto || !crypto.subtle) {
    app.innerHTML = '<div class="lock"><div class="lock-card"><h1>Secure context required</h1><p>Open this app from a local file, from localhost, or over HTTPS so the browser’s encryption API is available.</p></div></div>';
  } else {
    renderLock();
  }
})();
