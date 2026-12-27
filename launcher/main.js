// PuszLauncher - proces główny (Electron)
const { app, BrowserWindow, ipcMain, shell, dialog, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Client, Authenticator } = require('minecraft-launcher-core');
const { Auth } = require('msmc');
const lib = require('./lib');
const mr = require('./modrinth');
const presets = require('./presets');

const DATA = path.join(app.getPath('userData'));
const GAME = path.join(DATA, 'game');
const CFG = path.join(DATA, 'launcher.json');
// Mody użytkownika: w .exe trzymamy je w trwałym folderze danych (nie w tymczasowym katalogu wersji portable)
const MODS_DIR = app.isPackaged ? path.join(DATA, 'mods') : path.join(__dirname, 'mods');
const MC_VERSION = '1.21.4';
const DEFAULT_SERVER = 'anarchia.gg';
const UA = { 'User-Agent': 'PuszLauncher/1.1 (PUSZEKPLYT)' };

const defaults = {
  settings: { ramGb: 4, javaPath: '', server: DEFAULT_SERVER, autoJoin: false, fpsBoost: false, offline: false, offlineName: '', discordId: '', lowResource: false, hideWhilePlaying: false, musicUrl: '' },
  profiles: [{ id: 'main', name: 'Puszek 1.21.4', mc: MC_VERSION, loader: 'Fabric', lastPlayed: null }],
  account: null, // { name, uuid, token } - token odświeżania szyfrowany przez safeStorage
};
let cfg = load();
let win, musicWin, running = null, mclcAuth = null, runningProfile = null;

function load() {
  try { const s = JSON.parse(fs.readFileSync(CFG, 'utf8')); return { ...defaults, ...s, settings: { ...defaults.settings, ...(s.settings || {}) } }; }
  catch { return structuredClone(defaults); }
}
function save() { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(CFG, JSON.stringify(cfg, null, 2)); }
// Tryb oszczędny: wyłączamy akcelerację sprzętową (mniej pamięci i procesów GPU) - musi być przed startem aplikacji.
if (cfg.settings.lowResource) app.disableHardwareAcceleration();

const send = (ch, ...a) => win && !win.isDestroyed() && win.webContents.send(ch, ...a);
const log = (m) => send('log', String(m));
const instDir = (id) => (id === 'main' ? GAME : path.join(GAME, 'instances', id)); // 'main' zachowuje dawne światy i mody
const profileOf = (id) => cfg.profiles.find((x) => x.id === id) || cfg.profiles[0];

async function getJson(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(url.split('?')[0] + ' -> HTTP ' + r.status);
  return r.json();
}
async function downloadVerified(url, dest, sha512) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(url.split('?')[0] + ' -> HTTP ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (sha512 && crypto.createHash('sha512').update(buf).digest('hex') !== sha512) throw new Error('Suma kontrolna się nie zgadza: ' + path.basename(dest));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
}

// Zapamiętane logowanie: token odświeżania trzymamy zaszyfrowany (safeStorage), nigdy jawnym tekstem.
const tokenPut = (t) => { try { return safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(t).toString('base64') : null; } catch { return null; } };
const tokenGet = (b) => { try { return safeStorage.decryptString(Buffer.from(b, 'base64')); } catch { return null; } };
async function ensureAuth() {
  if (cfg.settings.offline) {
    const name = (cfg.settings.offlineName || '').trim();
    if (!/^\w{3,16}$/.test(name)) throw new Error('Tryb offline: wpisz nick (3-16 znaków) w ustawieniach.');
    return Authenticator.getAuth(name);
  }
  if (mclcAuth) return mclcAuth;
  if (cfg.account && cfg.account.token) {
    const t = tokenGet(cfg.account.token);
    if (t) { try { const x = await new Auth('select_account').refresh(t); const mc = await x.getMinecraft(); mclcAuth = mc.mclc(); return mclcAuth; } catch { /* wymagane ponowne logowanie */ } }
  }
  throw new Error('Najpierw zaloguj się kontem Microsoft (albo włącz tryb offline w ustawieniach).');
}

// 1) Fabric Loader: gotowy profil wersji z API Fabrica zapisujemy w folderze versions (współdzielonym).
async function ensureFabric(mc) {
  let id = null;
  try {
    const loaders = await getJson(`https://meta.fabricmc.net/v2/versions/loader/${mc}`);
    const l = (loaders.find((x) => x.loader.stable) || loaders[0]).loader.version;
    id = `fabric-loader-${l}-${mc}`;
    const file = path.join(GAME, 'versions', id, `${id}.json`);
    if (!fs.existsSync(file)) {
      log(`Instaluję Fabric Loader ${l}...`);
      const prof = await getJson(`https://meta.fabricmc.net/v2/versions/loader/${mc}/${l}/profile/json`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(prof));
    }
  } catch (e) { // bez internetu: użyj już zainstalowanego Fabrica
    const dir = path.join(GAME, 'versions');
    const have = fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.startsWith('fabric-loader-') && n.endsWith('-' + mc)) : [];
    if (!have.length) throw new Error('Brak internetu i brak zainstalowanego Fabrica dla ' + mc + '.');
    id = have.sort().pop(); log('Tryb bez internetu: używam ' + id);
  }
  return id;
}

// 2) Fabric API (z Modrinth) + wspólne mody użytkownika kopiowane do folderu danej instalacji.
async function syncMods(mc, gameDir) {
  const dir = path.join(gameDir, 'mods');
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.readdirSync(dir).some((f) => /^fabric-api/i.test(f))) {
    try {
      log('Pobieram Fabric API...');
      const v = await getJson(mr.versionsUrl('fabric-api', { type: 'mod', mc, loader: 'fabric' }));
      const f = mr.pickFile(mr.pickVersion(v));
      await downloadVerified(f.url, path.join(dir, mr.safeName(f.filename)), f.hashes && f.hashes.sha512);
    } catch (e) { log('Pominięto Fabric API: ' + e.message); }
  }
  if (fs.existsSync(MODS_DIR)) {
    for (const f of fs.readdirSync(MODS_DIR).filter((x) => x.endsWith('.jar'))) { fs.copyFileSync(path.join(MODS_DIR, f), path.join(dir, f)); log('Mod: ' + f); }
  }
}

// Aikar-owe argumenty JVM ograniczające zacięcia (FPS booster).
const FPS_ARGS = ['-XX:+UseG1GC', '-XX:+ParallelRefProcEnabled', '-XX:MaxGCPauseMillis=200', '-XX:+UnlockExperimentalVMOptions', '-XX:+DisableExplicitGC',
  '-XX:G1NewSizePercent=30', '-XX:G1MaxNewSizePercent=40', '-XX:G1HeapRegionSize=8M', '-XX:G1ReservePercent=20', '-XX:G1HeapWastePercent=5',
  '-XX:G1MixedGCCountTarget=4', '-XX:InitiatingHeapOccupancyPercent=15', '-XX:G1MixedGCLiveThresholdPercent=90', '-XX:G1RSetUpdatingPauseTimePercent=5',
  '-XX:SurvivorRatio=32', '-XX:+PerfDisableSharedMem', '-XX:MaxTenuringThreshold=1'];

// Discord Rich Presence (wymaga Application ID z discord.com/developers wpisanego w ustawieniach).
let rpc = null;
async function presence(details, state) {
  const id = (cfg.settings.discordId || '').trim();
  if (!/^\d{15,25}$/.test(id)) return;
  try {
    if (!rpc) { const { Client: RpcClient } = require('@xhayper/discord-rpc'); rpc = new RpcClient({ clientId: id }); await rpc.login(); }
    if (details === null) return void (await rpc.user.clearActivity());
    await rpc.user.setActivity({ details, state, startTimestamp: new Date(), instance: false });
  } catch (e) { log('Discord: ' + e.message); rpc = null; }
}

async function play(profileId) {
  if (running) return { ok: false, error: 'Gra już działa.' };
  const p = profileOf(profileId), gameDir = instDir(p.id);
  try {
    const auth = await ensureAuth();
    send('status', { state: 'prepare', text: 'Przygotowuję grę...' });
    const custom = await ensureFabric(p.mc);
    await syncMods(p.mc, gameDir);
    const launcher = new Client();
    const ram = p.ramGb || cfg.settings.ramGb;
    const opts = {
      authorization: auth, root: GAME, overrides: { gameDirectory: gameDir },
      version: { number: p.mc, type: 'release', custom },
      memory: { max: `${ram}G`, min: cfg.settings.fpsBoost ? `${ram}G` : '1G' },
    };
    if (cfg.settings.fpsBoost) opts.customArgs = FPS_ARGS;
    if (cfg.settings.javaPath) opts.javaPath = cfg.settings.javaPath;
    if (cfg.settings.autoJoin) opts.quickPlay = { type: 'multiplayer', identifier: cfg.settings.server };
    launcher.on('progress', (e) => send('status', { state: 'download', text: `Pobieranie: ${e.type}`, current: e.task, total: e.total }));
    launcher.on('debug', (m) => log(m));
    launcher.on('data', (m) => log(m));
    launcher.on('close', (code) => {
      running = null; runningProfile = null; p.lastPlayed = Date.now(); save(); presence(null);
      if (!win || win.isDestroyed()) createWindow();
      send('status', { state: 'idle', text: `Gra zamknięta (${code})` });
    });
    running = await launcher.launch(opts);
    if (!running) throw new Error('Nie udało się uruchomić gry (sprawdź Javę 21).');
    runningProfile = p.id;
    presence('Gra w Minecrafta ' + p.mc, cfg.settings.autoJoin ? cfg.settings.server : p.name);
    send('status', { state: 'running', text: 'Gra działa' });
    if (cfg.settings.hideWhilePlaying && win && !win.isDestroyed()) setTimeout(() => win && win.close(), 1500); // zwalnia pamięć na czas gry
    return { ok: true };
  } catch (e) {
    running = null; log('BŁĄD: ' + e.message);
    send('status', { state: 'idle', text: 'Błąd: ' + e.message });
    return { ok: false, error: e.message };
  }
}

// ===== Instalacje, sklep (Modrinth), dodatki =====
const fetchJsonMr = (u) => getJson(u);
function destFor(p, type, world) {
  const gd = instDir(p.id);
  if (type === 'datapack') {
    const saves = path.join(gd, 'saves');
    if (!world || path.basename(world) !== world || !fs.existsSync(path.join(saves, world))) throw new Error('Wybierz istniejący świat dla datapacka.');
    return path.join(saves, world, 'datapacks');
  }
  return path.join(gd, mr.TYPES[type]);
}
async function installProject(p, project, type, world) {
  const dest = destFor(p, type, world);
  const plan = await mr.resolveInstall(fetchJsonMr, { project, type, mc: p.mc, loader: 'fabric' });
  for (const it of plan.items) await downloadVerified(it.url, path.join(dest, it.filename), it.sha512);
  return { files: plan.items.map((i) => i.filename), warnings: plan.warnings };
}
async function resolveSlug(entry) { // slug albo (gdy brak projektu) wyszukanie po nazwie
  try { return (await getJson(`${mr.API}/project/${encodeURIComponent(entry.slug)}`)).id; }
  catch { if (!entry.query) throw new Error('Nie znaleziono projektu ' + entry.slug + ' na Modrinth.'); }
  const r = await getJson(mr.searchUrl({ query: entry.query, type: 'mod', limit: 3 }));
  if (!r.hits || !r.hits.length) throw new Error('Nie znaleziono: ' + entry.name);
  return r.hits[0].project_id;
}
const wrapE = (fn) => async (...a) => { try { return { ok: true, ...(await fn(...a)) }; } catch (e) { return { ok: false, error: String((e && e.message) || e) }; } };
const listDir = (d, ext) => { try { return fs.readdirSync(d).filter((f) => !ext || f.toLowerCase().endsWith(ext)); } catch { return []; } };

ipcMain.handle('versions', wrapE(async () => {
  const g = await getJson('https://meta.fabricmc.net/v2/versions/game');
  return { versions: g.filter((v) => v.stable).slice(0, 40).map((v) => v.version) };
}));
ipcMain.handle('profileCreate', (_e, { name, mc, ramGb }) => {
  const p = { id: 'p' + Date.now(), name: String(name || 'Nowa instalacja').slice(0, 40), mc: mc || MC_VERSION, loader: 'Fabric', lastPlayed: null };
  if (ramGb) p.ramGb = Math.max(1, Math.min(32, +ramGb | 0));
  cfg.profiles.push(p); save(); return cfg.profiles;
});
ipcMain.handle('mrSearch', wrapE(async (_e, { query, type, profileId, offset }) => {
  const p = profileOf(profileId);
  const r = await getJson(mr.searchUrl({ query, type, mc: p.mc, offset: offset || 0 }));
  return { total: r.total_hits, hits: r.hits.map((h) => ({ id: h.project_id, slug: h.slug, title: h.title, description: h.description, icon: h.icon_url, downloads: h.downloads, author: h.author })) };
}));
ipcMain.handle('mrInstall', wrapE(async (_e, { profileId, project, type, world }) => installProject(profileOf(profileId), project, type, world)));
ipcMain.handle('presets', () => presets);
ipcMain.handle('addonInstall', wrapE(async (_e, { profileId, entry }) => {
  const known = [...presets.fps, ...presets.lunar].find((x) => x.slug === entry.slug); // tylko wpisy z naszych zestawów
  if (!known) throw new Error('Nieznany dodatek.');
  return installProject(profileOf(profileId), await resolveSlug(known), 'mod');
}));
ipcMain.handle('instList', (_e, profileId) => {
  const gd = instDir(profileOf(profileId).id), saves = path.join(gd, 'saves');
  return {
    mods: listDir(path.join(gd, 'mods'), '.jar'), resourcepacks: listDir(path.join(gd, 'resourcepacks')), shaderpacks: listDir(path.join(gd, 'shaderpacks')),
    worlds: listDir(saves).filter((w) => fs.existsSync(path.join(saves, w, 'level.dat'))).map((w) => ({ name: w, datapacks: listDir(path.join(saves, w, 'datapacks')) })),
  };
});
ipcMain.handle('instRemove', wrapE(async (_e, { profileId, kind, name, world }) => {
  const gd = instDir(profileOf(profileId).id);
  const base = kind === 'datapack' ? path.join(gd, 'saves', String(world || ''), 'datapacks') : path.join(gd, { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' }[kind] || '?');
  const target = path.join(base, String(name));
  if (path.basename(name) !== name || path.dirname(target) !== base) throw new Error('Nieprawidłowa nazwa pliku.');
  fs.rmSync(target, { recursive: true, force: true }); return {};
}));
ipcMain.handle('openInstance', (_e, id) => { const d = instDir(profileOf(id).id); fs.mkdirSync(d, { recursive: true }); return shell.openPath(d); });

// ===== Muzyka (YouTube / Spotify) w osobnym małym oknie - nie obciąża launchera, gdy nie gra =====
ipcMain.handle('musicOpen', wrapE(async (_e, input) => {
  const emb = lib.musicEmbed(input); if (!emb) throw new Error('Wklej link do playlisty z YouTube lub Spotify.');
  cfg.settings.musicUrl = String(input).trim(); save();
  if (musicWin && !musicWin.isDestroyed()) musicWin.close();
  musicWin = new BrowserWindow({ width: 420, height: emb.kind === 'spotify' ? 540 : 300, title: 'PuszLauncher - Muzyka', autoHideMenuBar: true, backgroundColor: '#000',
    webPreferences: { partition: 'persist:music', contextIsolation: true, nodeIntegration: false, sandbox: true } });
  musicWin.setMenu(null);
  musicWin.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  await musicWin.loadURL(emb.url, { httpReferrer: 'https://www.youtube.com/' });
  return { kind: emb.kind };
}));
ipcMain.handle('musicClose', () => { if (musicWin && !musicWin.isDestroyed()) musicWin.close(); return true; });

ipcMain.handle('state', () => ({ settings: cfg.settings, profiles: cfg.profiles, account: cfg.account && { name: cfg.account.name, uuid: cfg.account.uuid }, running: !!running, version: MC_VERSION, userData: DATA }));
ipcMain.handle('login', async () => {
  try {
    const manager = await new Auth('select_account').launch('electron');
    const mc = await manager.getMinecraft();
    mclcAuth = mc.mclc();
    cfg.account = { name: mc.profile.name, uuid: mc.profile.id, token: typeof manager.save === 'function' ? tokenPut(manager.save()) : null };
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

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 720, minWidth: 980, minHeight: 620, backgroundColor: '#0c0c0f',
    title: 'PuszLauncher', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}
app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (!running) app.quit(); }); // gdy gra działa, a okno launchera zamknięto (tryb oszczędny), proces zostaje
