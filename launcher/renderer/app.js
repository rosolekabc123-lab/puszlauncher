// PuszLauncher - interfejs (wersja 2)
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
function applyTheme(t) {
  document.body.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch {}
  const sel = document.querySelector('#themeSel'); if (sel) sel.value = t;
  if (S) render();
}
let S = null, runningId = null, selId = null, modCount = 0;

function go(page) {
  $$('.page').forEach((p) => p.classList.toggle('active', p.id === 'page-' + page));
  $$('.tab').forEach((t) => t.classList.toggle('active', t.dataset.page === page));
  if (page === 'mods') loadMods();
  if (page === 'wardrobe') loadWardrobe();
}
$$('.tab').forEach((t) => t.addEventListener('click', () => go(t.dataset.page)));

const ago = (t) => { if (!t) return 'jeszcze nie grano'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'przed chwilą' : m < 60 ? `${m} min temu` : m < 1440 ? `${Math.round(m / 60)} h temu` : `${Math.round(m / 1440)} d temu`; };
const sel = () => S.profiles.find((p) => p.id === selId) || S.profiles[0];

function cardsInto(box) {
  box.innerHTML = '';
  S.profiles.forEach((p) => {
    const el = document.createElement('div');
    el.className = 'card' + (p.id === sel().id ? ' sel' : '') + (p.id === runningId ? ' run' : '');
    el.innerHTML = '<div class="ico">▣</div><div><b></b><small></small></div>';
    el.querySelector('b').textContent = p.name;
    el.querySelector('small').textContent = `${p.loader} ${p.mc} · ${ago(p.lastPlayed)}`;
    el.onclick = () => { selId = p.id; render(); };
    box.appendChild(el);
  });
}
function render() {
  const p = sel(), name = S.account && S.account.name, running = runningId !== null;
  $('#accName').textContent = name || 'DODAJ KONTO';
  $('#accSub').textContent = name ? 'konto Microsoft' : 'konto Microsoft';
  $('#avatar').textContent = name ? name[0].toUpperCase() : '?';
  $('#heroTitle').textContent = p.name;
  $('#stageName').textContent = name ? name.toUpperCase() : 'BRAK KONTA';
  $('#instLabel').textContent = 'PROFILE: ' + S.profiles.length;
  $('#newsSrv').textContent = S.settings.server; $('#miniPlayers').textContent = S.settings.server;
  $('#chips').innerHTML = '';
  [`${p.loader} ${p.mc}`, `${S.settings.ramGb} GB RAM`, S.settings.autoJoin ? 'auto-dołączanie' : 'Java 21'].forEach((t) => { const c = document.createElement('span'); c.className = 'chip'; c.textContent = t; $('#chips').appendChild(c); });
  const ps = $('#profileSelect'); ps.innerHTML = '';
  S.profiles.forEach((x) => { const o = document.createElement('option'); o.value = x.id; o.textContent = x.name; o.selected = x.id === p.id; ps.appendChild(o); });
  const b = $('#playBig'); b.classList.toggle('stop', running); $('#playLabel').textContent = running ? 'STOP' : (document.body.dataset.theme === 'classic' ? 'PLAY' : 'LAUNCH');
  $('#lastPlayed').textContent = 'Ostatnio: ' + ago(p.lastPlayed);
  $('#srvName').textContent = S.settings.server; $('#srvInput').value = S.settings.server; $('#autoJoin').checked = !!S.settings.autoJoin;
  $('#ram').value = S.settings.ramGb; $('#ramVal').textContent = S.settings.ramGb; $('#javaPath').value = S.settings.javaPath || '';
  $('#stProfiles').textContent = S.profiles.length; $('#stRam').textContent = S.settings.ramGb; $('#stMods').textContent = modCount;
  cardsInto($('#cards')); cardsInto($('#cardsAll'));
}
async function start() {
  if (runningId) return api.stop();
  if (!S.account) { const r = await api.login(); if (!r.ok) return toast('Logowanie nieudane: ' + r.error, 4000); await refresh(); }
  runningId = sel().id; render();
  const r = await api.play(runningId);
  if (!r.ok) { runningId = null; render(); toast(r.error, 5000); }
}
let hideT;
function toast(text, ms, s = {}) {
  $('#sbText').textContent = text || 'Idle';
  const box = $('#status'); box.hidden = false; $('#statusText').textContent = text;
  $('#fill').style.width = s.total ? Math.round((s.current / s.total) * 100) + '%' : (s.state === 'running' ? '100%' : '15%');
  clearTimeout(hideT); if (ms) hideT = setTimeout(() => (box.hidden = true), ms);
}
async function refresh() { S = await api.state(); render(); }
async function loadMods() {
  const mods = await api.listMods(); modCount = mods.length; $('#stMods').textContent = modCount;
  $('#modList').innerHTML = mods.length ? '' : '<div class="mod"><small>Brak modów - wrzuć pliki .jar do folderu modów.</small></div>';
  mods.forEach((m) => { const d = document.createElement('div'); d.className = 'mod'; d.innerHTML = '<span></span><small></small>'; d.firstChild.textContent = m.name; d.lastChild.textContent = m.kb + ' KB'; $('#modList').appendChild(d); });
}

$('#loginBtn').onclick = async () => { const r = await api.login(); if (!r.ok) toast('Logowanie nieudane: ' + r.error, 4000); await refresh(); };
$('#logoutBtn').onclick = async () => { await api.logout(); await refresh(); };
$('#playBig').onclick = start;
$('#sbStop').onclick = () => api.stop();
$('#themeSel').onchange = (e) => applyTheme(e.target.value);
$('#profileSelect').onchange = (e) => { selId = e.target.value; render(); };
$('#addProfile').onclick = async () => { const n = prompt('Nazwa profilu:', 'Nowy profil'); if (n) { await api.saveProfile({ name: n }); await refresh(); } };
$('#openMods').onclick = () => api.openFolder('mods'); $('#openGame').onclick = () => api.openFolder('game');
$('#ram').oninput = (e) => ($('#ramVal').textContent = e.target.value);
$('#saveSettings').onclick = async () => { await api.saveSettings({ ramGb: +$('#ram').value, javaPath: $('#javaPath').value.trim() }); await refresh(); toast('Zapisano ustawienia', 2000); };
$('#saveServer').onclick = async () => { await api.saveSettings({ server: $('#srvInput').value.trim() || 'anarchia.gg', autoJoin: $('#autoJoin').checked }); await refresh(); checkServer(); toast('Zapisano serwer', 2000); };
api.on('status', (s) => { if (s.state === 'idle') runningId = null; toast(s.text, s.state === 'idle' || s.state === 'running' ? 3500 : 0, s); render(); });
api.on('log', (m) => console.log(m));

async function checkServer() {
  const st = await api.serverStatus(S.settings.server);
  $('#srvState').innerHTML = `<i class="dot ${st.online ? 'on' : 'off'}"></i> ${st.online ? 'Online' : 'Offline'}`;
  $('#newsState').textContent = st.online ? 'Online' + (st.players ? ` · ${st.players.online}/${st.players.max} graczy` : '') : 'Offline';
  const pl = st.players; $('#meterFill').style.width = pl && pl.max ? Math.min(100, (pl.online / pl.max) * 100) + '%' : '0';
  $('#meterLbl').textContent = pl ? `${pl.online} / ${pl.max} graczy` : '—';
}
let saved = 'retro'; try { saved = localStorage.getItem('theme') || 'retro'; } catch {}
applyTheme(saved);
refresh().then(async () => { await loadMods(); render(); checkServer(); loadHeroSkin(); });


// ===== Szafa =====
let viewer = null, heroViewer = null;
function show3d(url, slim) {
  if (!viewer) { try { viewer = new Skin3D.Viewer($('#skinPrev')); } catch { viewer = null; } }
  if (viewer && viewer.r) viewer.set(url, slim); else drawSkin($('#skinPrev'), url, slim);
}
async function loadHeroSkin() {
  if (!S || !S.account) return;
  const cur = await api.skinCurrent(); if (!cur.ok || !cur.skin) return;
  if (!heroViewer) { try { heroViewer = new Skin3D.Viewer($('#heroCv'), { autoSpin: true }); } catch { heroViewer = null; } }
  if (heroViewer && heroViewer.r) { heroViewer.set(cur.skin.dataUrl, cur.skin.variant === 'slim'); $('#heroCv').hidden = false; $('#heroSvg').style.display = 'none'; }
}
function drawSkin(cv, url, slim) {
  const img = new Image();
  img.onload = () => {
    const c = cv.getContext('2d'); c.clearRect(0, 0, 16, 32); c.imageSmoothingEnabled = false;
    const legacy = img.height === 32, aw = slim ? 3 : 4;
    const px = (sx, sy, sw, sh, dx, dy, flip) => {
      if (flip) { c.save(); c.translate(dx + sw, dy); c.scale(-1, 1); c.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh); c.restore(); }
      else c.drawImage(img, sx, sy, sw, sh, dx, dy, sw, sh);
    };
    px(8, 8, 8, 8, 4, 0); px(20, 20, 8, 12, 4, 8);
    px(44, 20, aw, 12, 4 - aw, 8); px(legacy ? 44 : 36, legacy ? 20 : 52, aw, 12, 12, 8, legacy);
    px(4, 20, 4, 12, 4, 20); px(legacy ? 4 : 20, legacy ? 20 : 52, 4, 12, 8, 20, legacy);
    px(40, 8, 8, 8, 4, 0);
    if (!legacy) { px(20, 36, 8, 12, 4, 8); px(44, 36, aw, 12, 4 - aw, 8); px(52, 52, aw, 12, 12, 8); px(4, 36, 4, 12, 4, 20); px(4, 52, 4, 12, 8, 20); }
  };
  img.src = url;
}
let skins = [], skinSel = null;
const skinMsg = (t, ok) => { const m = $('#skinMsg'); m.textContent = t || ''; m.className = 'muted ' + (t ? (ok ? 'okmsg' : 'err') : ''); };
function skinVariant() { return (document.querySelector('input[name=skinVar]:checked') || {}).value || 'classic'; }
function renderSkins() {
  const box = $('#skinList'); box.innerHTML = '';
  if (!skins.length) box.innerHTML = '<div class="muted">Szafa jest pusta - dodaj plik PNG albo pobierz skin z nicku.</div>';
  skins.forEach((s) => {
    const el = document.createElement('div'); el.className = 'skin' + (s.id === skinSel ? ' sel' : '');
    el.innerHTML = '<canvas width="16" height="32"></canvas><span></span>'; el.lastChild.textContent = s.name;
    drawSkin(el.firstChild, s.dataUrl, s.variant === 'slim');
    el.onclick = () => { skinSel = s.id; document.querySelector(`input[name=skinVar][value=${s.variant === 'slim' ? 'slim' : 'classic'}]`).checked = true; renderSkins(); previewSel(); };
    box.appendChild(el);
  });
}
function previewSel() {
  const s = skins.find((x) => x.id === skinSel); if (!s) return;
  show3d(s.dataUrl, skinVariant() === 'slim'); $('#skinPrevName').textContent = s.name;
}
async function loadWardrobe() {
  skins = await api.skinsList(); if (!skins.find((x) => x.id === skinSel)) skinSel = skins[0] ? skins[0].id : null;
  renderSkins(); previewSel();
  const cur = await api.skinCurrent();
  $('#skinPrevInfo').textContent = cur.ok ? (cur.skin ? 'Skin na koncie: ' + (cur.skin.variant === 'slim' ? 'smukły' : 'klasyczny') : 'Konto nie ma własnego skina.') : cur.error;
  if (cur.ok && cur.skin && !skinSel) { show3d(cur.skin.dataUrl, cur.skin.variant === 'slim'); $('#skinPrevName').textContent = 'Aktualny skin'; }
}
$('#skinAdd').onclick = async () => { const r = await api.skinPick(); if (!r.ok) return skinMsg(r.error, false); if (r.canceled) return; skinSel = r.skin.id; skinMsg('Dodano do szafy.', true); loadWardrobe(); };
$('#skinFromName').onclick = async () => { const r = await api.skinFromName($('#skinNick').value); if (!r.ok) return skinMsg(r.error, false); skinSel = r.skin.id; $('#skinNick').value = ''; skinMsg('Pobrano skin gracza ' + r.skin.name + '.', true); loadWardrobe(); };
$('#skinDel').onclick = async () => { if (skinSel) { await api.skinDelete(skinSel); skinSel = null; skinMsg('Usunięto z szafy.', true); loadWardrobe(); } };
$('#skinApply').onclick = async () => {
  if (!skinSel) return skinMsg('Najpierw wybierz skin z szafy.', false);
  skinMsg('Wysyłam skin do Mojangu…', true);
  const r = await api.skinApply(skinSel, skinVariant());
  skinMsg(r.ok ? 'Skin zmieniony na koncie. W grze zobaczysz go po ponownym wejściu na serwer.' : r.error, r.ok);
  if (r.ok) loadWardrobe();
};
$$('input[name=skinVar]').forEach((i) => (i.onchange = previewSel));

// ===== Import profili =====
let importItems = [];
function renderImport() {
  const box = $('#importList'); box.innerHTML = '';
  importItems.forEach((it) => {
    const el = document.createElement('div'); el.className = 'card';
    el.innerHTML = '<div class="ico">⤓</div><div class="grow"><b></b><small></small></div>';
    el.querySelector('b').textContent = it.name;
    el.querySelector('small').textContent = `${it.source} · ${it.loader} ${it.mc || '?'}${it.ramGb ? ' · ' + it.ramGb + ' GB' : ''}`;
    const b = document.createElement('button'); b.className = 'btn'; b.textContent = 'IMPORTUJ';
    b.onclick = async () => {
      const r = await api.importProfile(it, $('#importMods').checked);
      $('#importMsg').className = 'muted ' + (r.ok ? 'okmsg' : 'err');
      $('#importMsg').textContent = r.ok ? `Zaimportowano „${it.name}”${r.mods ? ', skopiowano modów: ' + r.mods : ''}. ${r.warn}` : r.error;
      if (r.ok) { b.disabled = true; b.textContent = 'GOTOWE'; await refresh(); }
    };
    el.appendChild(b); box.appendChild(el);
  });
}
$('#importScan').onclick = async () => {
  importItems = await api.importScan(); renderImport();
  $('#importMsg').className = 'muted'; $('#importMsg').textContent = importItems.length ? `Znalezione profile: ${importItems.length}.` : 'Nie znalazłem profili w typowych miejscach. Użyj „Wskaż folder…”.';
};
$('#importPick').onclick = async () => {
  const r = await api.importPick(); if (!r.ok) { $('#importMsg').className = 'muted err'; return ($('#importMsg').textContent = r.error); }
  if (r.canceled) return; importItems = r.items; renderImport(); $('#importMsg').className = 'muted'; $('#importMsg').textContent = `Znalezione profile: ${r.items.length}.`;
};
