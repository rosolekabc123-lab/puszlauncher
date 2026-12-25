// PuszLauncher - proces główny (Electron)
const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { Client } = require('minecraft-launcher-core');
const { Auth } = require('msmc');
const lib = require('./lib');

const DATA = path.join(app.getPath('userData'));
const GAME = path.join(DATA, 'game');
const CFG = path.join(DATA, 'launcher.json');
// Mody użytkownika: w .exe trzymamy je w trwałym folderze danych (nie w tymczasowym katalogu wersji portable)
const MODS_DIR = app.isPackaged ? path.join(DATA, 'mods') : path.join(__dirname, 'mods');
const MC_VERSION = '1.21.4';
const DEFAULT_SERVER = 'anarchia.gg';

const defaults = {
  settings: { ramGb: 4, javaPath: '', server: DEFAULT_SERVER, autoJoin: false },
  profiles: [{ id: 'main', name: 'Puszek 1.21.4', mc: MC_VERSION, loader: 'Fabric', lastPlayed: null }],
  account: null, // { name, uuid, refresh } - zapisujemy tylko token odświeżania
};
let cfg = load();
let win, running = null, mclcAuth = null;

function load() {
  try { return { ...defaults, ...JSON.parse(fs.readFileSync(CFG, 'utf8')) }; } catch { return structuredClone(defaults); }
}
function save() { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2)); }
const send = (ch, ...a) => win && !win.isDestroyed() && win.webContents.send(ch, ...a);
const log = (m) => send('log', String(m));

async function getJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'PuszLauncher/1.0 (PUSZEKPLYT)' } });
  if (!r.ok) throw new Error(url + ' -> HTTP ' + r.status);
  return r.json();
}
async function download(url, dest) {
  const r = await fetch(url, { headers: { 'User-Agent': 'PuszLauncher/1.0 (PUSZEKPLYT)' } });
  if (!r.ok) throw new Error(url + ' -> HTTP ' + r.status);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
}

// 1) Fabric Loader: pobieramy gotowy profil wersji z API Fabrica i zapisujemy go w folderze versions.
async function ensureFabric(mc) {
  const loaders = await getJson(`https://meta.fabricmc.net/v2/versions/loader/${mc}`);
  const l = (loaders.find((x) => x.loader.stable) || loaders[0]).loader.version;
  const id = `fabric-loader-${l}-${mc}`;
  const file = path.join(GAME, 'versions', id, `${id}.json`);
  if (!fs.existsSync(file)) {
    log(`Instaluję Fabric Loader ${l}...`);
    const prof = await getJson(`https://meta.fabricmc.net/v2/versions/loader/${mc}/${l}/profile/json`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(prof));
  }
  return id;
}

// 2) Fabric API z Modrinth (wymagane przez mody) + Twoje mody z folderu "mods" launchera.
async function syncMods(mc) {
  const dir = path.join(GAME, 'mods');
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.readdirSync(dir).some((f) => /^fabric-api/i.test(f))) {
    log('Pobieram Fabric API...');
    const v = await getJson(`https://api.modrinth.com/v2/project/fabric-api/version?game_versions=${encodeURIComponent(JSON.stringify([mc]))}&loaders=${encodeURIComponent('["fabric"]')}`);
    const f = v[0].files.find((x) => x.primary) || v[0].files[0];
    await download(f.url, path.join(dir, f.filename));
  }
  const src = MODS_DIR;
  if (fs.existsSync(src)) {
    for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.jar'))) {
      fs.copyFileSync(path.join(src, f), path.join(dir, f));
      log('Mod: ' + f);
    }
  }
}

async function play(profileId) {
  if (running) return { ok: false, error: 'Gra już działa.' };
  if (!mclcAuth) return { ok: false, error: 'Najpierw zaloguj się kontem Microsoft.' };
  const p = cfg.profiles.find((x) => x.id === profileId) || cfg.profiles[0];
  try {
    send('status', { state: 'prepare', text: 'Przygotowuję grę...' });
    const custom = await ensureFabric(p.mc);
    await syncMods(p.mc);
    const launcher = new Client();
    const opts = {
      authorization: mclcAuth, root: GAME,
      version: { number: p.mc, type: 'release', custom },
      memory: { max: `${p.ramGb || cfg.settings.ramGb}G`, min: '1G' },
    };
    if (cfg.settings.javaPath) opts.javaPath = cfg.settings.javaPath;
    if (cfg.settings.autoJoin) opts.quickPlay = { type: 'multiplayer', identifier: cfg.settings.server };
    launcher.on('progress', (e) => send('status', { state: 'download', text: `Pobieranie: ${e.type}`, current: e.task, total: e.total }));
    launcher.on('debug', (m) => log(m));
    launcher.on('data', (m) => log(m));
    launcher.on('close', (code) => { running = null; p.lastPlayed = Date.now(); save(); send('status', { state: 'idle', text: `Gra zamknięta (${code})` }); });
    running = await launcher.launch(opts);
    if (!running) throw new Error('Nie udało się uruchomić gry (sprawdź Javę 21).');
    send('status', { state: 'running', text: 'Gra działa' });
    return { ok: true };
  } catch (e) {
    running = null; log('BŁĄD: ' + e.message);
    send('status', { state: 'idle', text: 'Błąd: ' + e.message });
    return { ok: false, error: e.message };
  }
}

ipcMain.handle('state', () => ({ settings: cfg.settings, profiles: cfg.profiles, account: cfg.account && { name: cfg.account.name, uuid: cfg.account.uuid }, running: !!running, version: MC_VERSION }));
ipcMain.handle('login', async () => {
  try {
    const manager = await new Auth('select_account').launch('electron');
    const mc = await manager.getMinecraft();
    mclcAuth = mc.mclc();
    cfg.account = { name: mc.profile.name, uuid: mc.profile.id };
    save();
    return { ok: true, account: cfg.account };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
});
ipcMain.handle('logout', () => { mclcAuth = null; cfg.account = null; save(); return true; });
ipcMain.handle('play', (_e, id) => play(id));
ipcMain.handle('stop', () => { try { running && running.kill(); } catch {} running = null; return true; });
ipcMain.handle('saveSettings', (_e, s) => { cfg.settings = { ...cfg.settings, ...s }; save(); return cfg.settings; });
ipcMain.handle('saveProfile', (_e, p) => {
  const i = cfg.profiles.findIndex((x) => x.id === p.id);
  if (i >= 0) cfg.profiles[i] = { ...cfg.profiles[i], ...p }; else cfg.profiles.push({ id: 'p' + Date.now(), mc: MC_VERSION, loader: 'Fabric', lastPlayed: null, ...p });
  save(); return cfg.profiles;
});
ipcMain.handle('deleteProfile', (_e, id) => { if (cfg.profiles.length > 1) cfg.profiles = cfg.profiles.filter((x) => x.id !== id); save(); return cfg.profiles; });
ipcMain.handle('openFolder', (_e, what) => {
  const dir = what === 'mods' ? (MODS_DIR) : GAME;
  fs.mkdirSync(dir, { recursive: true }); return shell.openPath(dir);
});
ipcMain.handle('listMods', () => {
  const dir = MODS_DIR;
  try { return fs.readdirSync(dir).filter((f) => f.endsWith('.jar')).map((f) => ({ name: f, kb: Math.round(fs.statSync(path.join(dir, f)).size / 1024) })); } catch { return []; }
});
ipcMain.handle('serverStatus', async (_e, host) => {
  try { const j = await getJson('https://api.mcsrvstat.us/3/' + encodeURIComponent(host)); return { online: !!j.online, players: j.players || null, motd: j.motd && j.motd.clean && j.motd.clean[0] }; }
  catch { return { online: false }; }
});


// ===== SZAFA (skiny) =====
const SKINS = path.join(DATA, 'skins');
const SKIN_INDEX = path.join(SKINS, 'index.json');
const skinList = () => { try { return JSON.parse(fs.readFileSync(SKIN_INDEX, 'utf8')); } catch { return []; } };
const skinSave = (l) => { fs.mkdirSync(SKINS, { recursive: true }); fs.writeFileSync(SKIN_INDEX, JSON.stringify(l, null, 2)); };
const toUrl = (id) => 'data:image/png;base64,' + fs.readFileSync(path.join(SKINS, id + '.png')).toString('base64');
const skinView = (e) => ({ ...e, dataUrl: toUrl(e.id) });
function skinStore(buf, name, variant) {
  const info = lib.pngInfo(buf); if (!info.ok) throw new Error(info.error);
  fs.mkdirSync(SKINS, { recursive: true });
  const id = 's' + Date.now() + Math.floor(Math.random() * 1000);
  fs.writeFileSync(path.join(SKINS, id + '.png'), buf);
  const l = skinList(); const e = { id, name, variant: variant || 'classic' }; l.push(e); skinSave(l);
  return skinView(e);
}
async function fetchBuf(url, opts) { const r = await fetch(url, opts); if (!r.ok) throw new Error(url.split('?')[0] + ' -> HTTP ' + r.status); return Buffer.from(await r.arrayBuffer()); }
const bearer = () => { if (!mclcAuth || !mclcAuth.access_token) throw new Error('Najpierw zaloguj się kontem Microsoft.'); return { Authorization: 'Bearer ' + mclcAuth.access_token }; };
const wrap = (fn) => async (...a) => { try { return { ok: true, ...(await fn(...a)) }; } catch (e) { return { ok: false, error: String((e && e.message) || e) }; } };

ipcMain.handle('skinsList', () => skinList().filter((e) => fs.existsSync(path.join(SKINS, e.id + '.png'))).map(skinView));
ipcMain.handle('skinCurrent', wrap(async () => {
  const prof = await (await fetch('https://api.minecraftservices.com/minecraft/profile', { headers: bearer() })).json();
  const s = (prof.skins || []).find((x) => x.state === 'ACTIVE'); if (!s) return { skin: null };
  const buf = await fetchBuf(s.url);
  return { skin: { dataUrl: 'data:image/png;base64,' + buf.toString('base64'), variant: String(s.variant || 'CLASSIC').toLowerCase() === 'slim' ? 'slim' : 'classic' } };
}));
ipcMain.handle('skinPick', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Wybierz skin (PNG 64x64)', properties: ['openFile'], filters: [{ name: 'Skin PNG', extensions: ['png'] }] });
  if (r.canceled || !r.filePaths[0]) return { canceled: true };
  return { skin: skinStore(fs.readFileSync(r.filePaths[0]), path.basename(r.filePaths[0], '.png'), 'classic') };
}));
ipcMain.handle('skinFromName', wrap(async (_e, name) => {
  name = String(name || '').trim(); if (!/^\w{3,16}$/.test(name)) throw new Error('Nieprawidłowy nick (3-16 znaków: litery, cyfry, _).');
  const idj = await (await fetch('https://api.minecraftservices.com/minecraft/profile/lookup/name/' + encodeURIComponent(name))).json();
  if (!idj.id) throw new Error('Nie znaleziono gracza ' + name);
  const sp = await (await fetch('https://sessionserver.mojang.com/session/minecraft/profile/' + idj.id)).json();
  const tex = JSON.parse(Buffer.from(sp.properties.find((p) => p.name === 'textures').value, 'base64').toString('utf8')).textures;
  if (!tex.SKIN) throw new Error('Ten gracz nie ma własnego skina.');
  const variant = tex.SKIN.metadata && tex.SKIN.metadata.model === 'slim' ? 'slim' : 'classic';
  return { skin: skinStore(await fetchBuf(tex.SKIN.url), idj.name, variant) };
}));
ipcMain.handle('skinDelete', (_e, id) => { skinSave(skinList().filter((e) => e.id !== id)); try { fs.unlinkSync(path.join(SKINS, id + '.png')); } catch {} return true; });
ipcMain.handle('skinApply', wrap(async (_e, id, variant) => {
  const e = skinList().find((x) => x.id === id); if (!e) throw new Error('Nie ma takiego skina w szafie.');
  const v = variant === 'slim' ? 'slim' : 'classic';
  const fd = new FormData(); fd.append('variant', v);
  fd.append('file', new Blob([fs.readFileSync(path.join(SKINS, id + '.png'))], { type: 'image/png' }), 'skin.png');
  const r = await fetch('https://api.minecraftservices.com/minecraft/profile/skins', { method: 'POST', headers: bearer(), body: fd });
  if (!r.ok) throw new Error('Mojang odrzucił zmianę skina (HTTP ' + r.status + '). Spróbuj za chwilę.');
  const l = skinList(); const i = l.findIndex((x) => x.id === id); if (i >= 0) { l[i].variant = v; skinSave(l); }
  return {};
}));

// ===== IMPORT PROFILI Z INNYCH LAUNCHERÓW =====
ipcMain.handle('importScan', () => lib.scanKnown());
ipcMain.handle('importPick', wrap(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Wskaż folder launchera lub instancji', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return { canceled: true, items: [] };
  const items = lib.scanFolder(r.filePaths[0]);
  if (!items.length) throw new Error('W tym folderze nie znalazłem profili (szukam launcher_profiles.json albo instancji Prism/MultiMC).');
  return { items };
}));
ipcMain.handle('importProfile', wrap(async (_e, item, copyMods) => {
  const p = { id: 'i' + Date.now(), name: item.name, mc: item.mc || MC_VERSION, loader: 'Fabric', lastPlayed: null, importedFrom: item.source };
  if (item.ramGb) p.ramGb = item.ramGb;
  cfg.profiles.push(p); save();
  const mods = copyMods && item.gameDir ? lib.copyJars(item.gameDir, MODS_DIR) : 0;
  const warn = item.loader && item.loader !== 'Fabric' ? `Uwaga: oryginalny profil używa ${item.loader}. PuszLauncher uruchamia grę z Fabricem, więc mody ${item.loader} nie zadziałają.` : '';
  return { profiles: cfg.profiles, mods, warn };
}));

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1180, height: 720, minWidth: 980, minHeight: 620, backgroundColor: '#0c0c0f',
    title: 'PuszLauncher', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
});
app.on('window-all-closed', () => app.quit());
