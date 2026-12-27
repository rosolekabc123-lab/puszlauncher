// PuszLauncher - sklep, dodatki, muzyka, nowe instalacje, ustawienia rozszerzone
const _go = go;
go = function (page) {
  _go(page);
  if (page === 'store') storeOpen();
  if (page === 'addons') addonsOpen();
  if (page === 'music') $('#musicUrl').value = $('#musicUrl').value || (S.settings.musicUrl || '');
};
const setText = (el, t) => { el.textContent = t; };
const msg = (id, t) => setText($(id), t || '');
function applyLow(on) { document.body.classList.toggle('lowres', !!on); }

// ---------- Nowa instalacja ----------
$('#addProfile').onclick = async () => {
  $('#newProf').hidden = false;
  const r = await api.versions();
  const list = r.ok && r.versions.length ? r.versions : ['1.21.4'];
  $('#npVer').innerHTML = '';
  list.forEach((v) => { const o = document.createElement('option'); o.value = v; o.textContent = v; $('#npVer').appendChild(o); });
};
$('#npRam').oninput = (e) => setText($('#npRamVal'), e.target.value);
$('#npCancel').onclick = () => { $('#newProf').hidden = true; };
$('#npCreate').onclick = async () => {
  await api.profileCreate({ name: $('#npName').value.trim(), mc: $('#npVer').value, ramGb: +$('#npRam').value });
  $('#newProf').hidden = true; $('#npName').value = ''; await refresh();
  selId = S.profiles[S.profiles.length - 1].id; render();
};
$('#npDelete').onclick = async () => {
  if (S.profiles.length < 2) return toast('Musi zostać przynajmniej jedna instalacja', 3000);
  if (!confirm('Usunąć profil „' + sel().name + '” z listy? (pliki gry zostają na dysku)')) return;
  await api.deleteProfile(sel().id); selId = null; await refresh();
};

// ---------- Sklep ----------
const KIND = { mod: 'mod', resourcepack: 'resourcepack', shader: 'shader' };
async function storeOpen() {
  setText($('#stProf'), sel().name + ' (' + sel().mc + ')');
  await storeInstalled();
}
async function storeInstalled() {
  const l = await api.instList(sel().id), box = $('#stInst'); box.innerHTML = '';
  const worlds = l.worlds || [];
  $('#stWorld').innerHTML = ''; worlds.forEach((w) => { const o = document.createElement('option'); o.value = w.name; o.textContent = w.name; $('#stWorld').appendChild(o); });
  const rows = [];
  (l.mods || []).forEach((n) => rows.push(['Mod', n, { kind: 'mod', name: n }]));
  (l.resourcepacks || []).forEach((n) => rows.push(['Paczka zasobów', n, { kind: 'resourcepack', name: n }]));
  (l.shaderpacks || []).forEach((n) => rows.push(['Shader', n, { kind: 'shader', name: n }]));
  worlds.forEach((w) => (w.datapacks || []).forEach((n) => rows.push(['Datapack · ' + w.name, n, { kind: 'datapack', name: n, world: w.name }])));
  if (!rows.length) box.innerHTML = '<div class="mod"><small>Nic jeszcze nie zainstalowano.</small></div>';
  rows.forEach(([k, n, o]) => {
    const d = document.createElement('div'); d.className = 'store-item';
    d.innerHTML = '<div><b></b><small></small></div><button class="btn ghost sm">USUN</button>';
    setText(d.querySelector('b'), n); setText(d.querySelector('small'), k);
    d.querySelector('button').onclick = async () => { const r = await api.instRemove({ profileId: sel().id, ...o }); if (!r.ok) toast(r.error, 4000); storeInstalled(); };
    box.appendChild(d);
  });
}
$('#stType').onchange = () => { $('#stWorldRow').hidden = $('#stType').value !== 'datapack'; };
async function storeSearch() {
  msg('#stInfo', 'Szukam…'); $('#stList').innerHTML = '';
  const r = await api.mrSearch({ query: $('#stQuery').value.trim(), type: $('#stType').value, profileId: sel().id });
  if (!r.ok) return msg('#stInfo', 'Błąd: ' + r.error + ' (czy masz internet?)');
  msg('#stInfo', r.hits.length ? '' : 'Brak wyników dla wersji ' + sel().mc);
  r.hits.forEach((h) => {
    const d = document.createElement('div'); d.className = 'store-item';
    d.innerHTML = '<img alt=""><div><b></b><small></small></div><button class="btn sm">INSTALUJ</button>';
    if (h.icon && /^https:\/\/cdn\.modrinth\.com\//.test(h.icon)) d.querySelector('img').src = h.icon; else d.querySelector('img').style.visibility = 'hidden';
    setText(d.querySelector('b'), h.title); setText(d.querySelector('small'), h.description || '');
    const b = d.querySelector('button');
    b.onclick = async () => {
      const type = $('#stType').value;
      if (type === 'datapack' && !$('#stWorld').value) return toast('Najpierw utwórz świat w grze - datapack trafia do folderu świata', 5000);
      b.disabled = true; setText(b, '…');
      const x = await api.mrInstall({ profileId: sel().id, project: h.id, type, world: $('#stWorld').value });
      b.disabled = false; setText(b, x.ok ? 'GOTOWE ✓' : 'INSTALUJ');
      toast(x.ok ? 'Zainstalowano: ' + x.files.join(', ') : 'Błąd: ' + x.error, 5000);
      if (x.ok) storeInstalled();
    };
    $('#stList').appendChild(d);
  });
}
$('#stGo').onclick = storeSearch;
$('#stQuery').addEventListener('keydown', (e) => { if (e.key === 'Enter') storeSearch(); });
$('#stOpen').onclick = () => api.openInstance(sel().id);

// ---------- Dodatki ----------
let PRE = null;
async function installAddon(entry, btn) {
  setText(btn, '…'); btn.disabled = true;
  const r = await api.addonInstall({ profileId: sel().id, entry: { slug: entry.slug } });
  btn.disabled = false; setText(btn, r.ok ? 'GOTOWE ✓' : 'INSTALUJ');
  return r;
}
async function addonsOpen() {
  PRE = PRE || (await api.presets());
  $('#fpsBoost').checked = !!S.settings.fpsBoost;
  const box = $('#lunarList'); box.innerHTML = '';
  PRE.lunar.forEach((a) => {
    const d = document.createElement('div'); d.className = 'store-item';
    d.innerHTML = '<div><b></b><small></small></div><button class="btn sm">INSTALUJ</button>';
    setText(d.querySelector('b'), a.name); setText(d.querySelector('small'), a.desc);
    d.querySelector('button').onclick = async (e) => { const r = await installAddon(a, e.target); toast(r.ok ? 'Zainstalowano: ' + a.name : 'Błąd: ' + r.error, 5000); };
    box.appendChild(d);
  });
}
$('#fpsBoost').onchange = async (e) => { await api.saveSettings({ fpsBoost: e.target.checked }); await refresh(); };
$('#fpsInstall').onclick = async (e) => {
  PRE = PRE || (await api.presets()); const b = e.target; b.disabled = true; let ok = 0; const bad = [];
  for (const a of PRE.fps) { msg('#fpsMsg', 'Instaluję: ' + a.name + '…'); const r = await api.addonInstall({ profileId: sel().id, entry: { slug: a.slug } }); if (r.ok) ok++; else bad.push(a.name); }
  b.disabled = false; msg('#fpsMsg', `Zainstalowano ${ok}/${PRE.fps.length}` + (bad.length ? '. Niedostępne dla tej wersji: ' + bad.join(', ') : ''));
};

// ---------- Muzyka ----------
$('#musicPlay').onclick = async () => { const r = await api.musicOpen($('#musicUrl').value); msg('#musicMsg', r.ok ? 'Odtwarzacz otwarty (' + r.kind + ')' : r.error); };
$('#musicStop').onclick = async () => { await api.musicClose(); msg('#musicMsg', ''); };

// ---------- Ustawienia rozszerzone ----------
function loadSettingsExtra() {
  const s = S.settings;
  $('#offlineOn').checked = !!s.offline; $('#offlineName').value = s.offlineName || '';
  $('#discordId').value = s.discordId || ''; $('#lowRes').checked = !!s.lowResource; $('#hideWhilePlaying').checked = !!s.hideWhilePlaying;
  $('#langSel').value = (window.I18N && I18N.lang) || 'pl';
  applyLow(s.lowResource);
}
$('#saveSettings').addEventListener('click', async () => {
  await api.saveSettings({ offline: $('#offlineOn').checked, offlineName: $('#offlineName').value.trim(), discordId: $('#discordId').value.trim(), lowResource: $('#lowRes').checked, hideWhilePlaying: $('#hideWhilePlaying').checked });
  await refresh(); loadSettingsExtra();
});
$('#langSel').onchange = (e) => window.I18N && I18N.set(e.target.value);
// start() z app.js wymaga konta - w trybie offline pomijamy logowanie
start = async function () {
  if (runningId) return api.stop();
  if (!S.account && !S.settings.offline) { const r = await api.login(); if (!r.ok) return toast('Logowanie nieudane: ' + r.error, 4000); await refresh(); }
  runningId = sel().id; render();
  const r = await api.play(runningId);
  if (!r.ok) { runningId = null; render(); toast(r.error, 5000); }
};
$('#playBig').onclick = () => start();
const _render = render;
render = function () { _render(); if (S) { loadSettingsExtra(); if (S.settings.offline) { setText($('#accName'), S.settings.offlineName || 'OFFLINE'); setText($('#accSub'), 'tryb offline'); } } };
if (S) render();
$('#lowRes').onchange = (e) => applyLow(e.target.checked);
