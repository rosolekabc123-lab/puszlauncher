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
refresh().then(async () => { await loadMods(); render(); checkServer(); });
