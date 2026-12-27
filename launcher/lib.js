// Funkcje czyste (bez Electrona) - skanowanie innych launcherów i sprawdzanie plików PNG skinów.
const fs = require('fs');
const path = require('path');
const os = require('os');

const exists = (p) => { try { return fs.existsSync(p); } catch { return false; } };
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
// Wersja gry to pierwszy numer typu 1.x lub 1.x.y (omija wersje loaderów, np. 0.16.10 albo 47.2.0)
const parseMc = (id) => { const m = String(id || '').match(/\d+\.\d+(?:\.\d+)?/g) || []; return m.find((v) => /^1\.\d+(\.\d+)?$/.test(v)) || null; };
const loaderOf = (s) => { s = String(s || '').toLowerCase(); return s.includes('neoforge') ? 'NeoForge' : s.includes('forge') ? 'Forge' : s.includes('quilt') ? 'Quilt' : s.includes('fabric') ? 'Fabric' : 'Vanilla'; };
const xmx = (args) => { const m = /-Xmx(\d+)([GgMm])/.exec(args || ''); return m ? Math.max(1, Math.round(+m[1] / (/[Mm]/.test(m[2]) ? 1024 : 1))) : null; };

// Oficjalny launcher Mojangu i TLauncher: plik launcher_profiles.json
function scanOfficial(dir, source) {
  const j = readJson(path.join(dir, 'launcher_profiles.json'));
  if (!j || !j.profiles) return [];
  return Object.values(j.profiles).filter((p) => p.name || !/^latest-/.test(p.lastVersionId || '')).map((p) => ({
    source, name: p.name || p.lastVersionId || 'Profil',
    mc: parseMc(p.lastVersionId) , loader: loaderOf(p.lastVersionId),
    ramGb: xmx(p.javaArgs), gameDir: p.gameDir || dir,
  })).filter((p) => p.name);
}
// Prism / MultiMC: folder instancji z instance.cfg i mmc-pack.json
function scanInstance(dir, source) {
  const cfgFile = path.join(dir, 'instance.cfg');
  if (!exists(cfgFile)) return null;
  const cfg = {};
  for (const line of fs.readFileSync(cfgFile, 'utf8').split(/\r?\n/)) { const i = line.indexOf('='); if (i > 0) cfg[line.slice(0, i)] = line.slice(i + 1); }
  const pack = readJson(path.join(dir, 'mmc-pack.json')) || { components: [] };
  let mc = null, loader = 'Vanilla';
  for (const c of pack.components || []) {
    if (c.uid === 'net.minecraft') mc = c.version;
    else if (/fabric-loader/.test(c.uid)) loader = 'Fabric';
    else if (/neoforge/.test(c.uid)) loader = 'NeoForge';
    else if (/minecraftforge/.test(c.uid)) loader = 'Forge';
    else if (/quilt-loader/.test(c.uid)) loader = 'Quilt';
  }
  const gameDir = ['.minecraft', 'minecraft'].map((d) => path.join(dir, d)).find(exists) || dir;
  const ram = cfg.OverrideMemory === 'true' && cfg.MaxMemAlloc ? Math.max(1, Math.round(+cfg.MaxMemAlloc / 1024)) : null;
  return { source, name: cfg.name || path.basename(dir), mc, loader, ramGb: ram, gameDir };
}
function scanInstancesDir(dir, source) {
  if (!exists(dir)) return [];
  let out = [];
  try { for (const n of fs.readdirSync(dir)) { const full = path.join(dir, n); try { if (fs.statSync(full).isDirectory()) { const i = scanInstance(full, source); if (i) out.push(i); } } catch {} } } catch {}
  return out;
}
// Folder wskazany ręcznie przez użytkownika - rozpoznajemy, co to jest.
function scanFolder(dir) {
  if (exists(path.join(dir, 'launcher_profiles.json'))) return scanOfficial(dir, 'Wskazany folder');
  const one = scanInstance(dir, 'Wskazany folder'); if (one) return [one];
  const sub = scanInstancesDir(path.join(dir, 'instances'), 'Wskazany folder'); if (sub.length) return sub;
  return scanInstancesDir(dir, 'Wskazany folder');
}
function knownLocations(env = process.env, home = os.homedir()) {
  const app = env.APPDATA || path.join(home, '.local', 'share');
  return [
    () => scanOfficial(path.join(app, '.minecraft'), 'Oficjalny launcher / TLauncher'),
    () => scanInstancesDir(path.join(app, 'PrismLauncher', 'instances'), 'Prism Launcher'),
    () => scanInstancesDir(path.join(app, 'MultiMC', 'instances'), 'MultiMC'),
    () => scanInstancesDir(path.join(home, 'MultiMC', 'instances'), 'MultiMC'),
    () => scanOfficial(path.join(home, '.minecraft'), 'Oficjalny launcher'),
  ];
}
function scanKnown(env, home) {
  const seen = new Set(), out = [];
  for (const f of knownLocations(env, home)) { let r = []; try { r = f(); } catch {} for (const p of r) { const k = p.source + '|' + p.name + '|' + p.gameDir; if (!seen.has(k)) { seen.add(k); out.push(p); } } }
  return out;
}
function copyJars(from, to) {
  const src = path.join(from, 'mods'); let n = 0;
  if (!exists(src)) return 0;
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(src)) if (f.toLowerCase().endsWith('.jar')) { fs.copyFileSync(path.join(src, f), path.join(to, f)); n++; }
  return n;
}
// Skin musi być PNG 64x64 lub 64x32.
function pngInfo(buf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf || buf.length < 24 || !buf.subarray(0, 8).equals(sig)) return { ok: false, error: 'To nie jest plik PNG.' };
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  if (w !== 64 || (h !== 64 && h !== 32)) return { ok: false, error: `Skin musi mieć 64x64 lub 64x32 piksele (ten ma ${w}x${h}).` };
  return { ok: true, w, h };
}
// Linki YouTube/Spotify -> adres osadzonego odtwarzacza (tylko zaufane domeny, ścisła walidacja identyfikatorów).
function musicEmbed(input) {
  let u; try { u = new URL(String(input).trim()); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  const h = u.hostname.replace(/^(www|m|music)\./, '');
  const id11 = /^[\w-]{11}$/, listId = /^[\w-]{10,64}$/;
  if (h === 'youtube.com' || h === 'youtu.be') {
    const list = u.searchParams.get('list'), v = h === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v');
    if (list && listId.test(list)) return { kind: 'youtube', url: `https://www.youtube.com/embed/videoseries?list=${list}&autoplay=1` };
    if (v && id11.test(v)) return { kind: 'youtube', url: `https://www.youtube.com/embed/${v}?autoplay=1` };
    return null;
  }
  if (h === 'open.spotify.com') {
    const m = /^\/(?:intl-[a-z]+\/)?(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]{10,30})/.exec(u.pathname);
    if (m) return { kind: 'spotify', url: `https://open.spotify.com/embed/${m[1]}/${m[2]}` };
  }
  return null;
}
module.exports = { musicEmbed, scanOfficial, scanInstance, scanInstancesDir, scanFolder, scanKnown, copyJars, pngInfo, parseMc, loaderOf, xmx };
