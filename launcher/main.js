// PuszLauncher - proces główny (Electron)
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { Client } = require('minecraft-launcher-core');
const { Auth } = require('msmc');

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
      memory: { max: `${cfg.settings.ramGb}G`, min: '1G' },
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

app.whenReady().then(() => {
  win = new BrowserWindow({
    width: 1180, height: 720, minWidth: 980, minHeight: 620, backgroundColor: '#0c0c0f',
    title: 'PuszLauncher', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
});
app.on('window-all-closed', () => app.quit());
