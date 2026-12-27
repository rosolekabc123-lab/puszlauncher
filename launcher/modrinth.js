// Klient Modrinth (czyste funkcje; fetchJson wstrzykiwany, żeby dało się testować bez sieci).
const API = 'https://api.modrinth.com/v2';
const TYPES = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks', datapack: null };
const q = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

function searchUrl({ query = '', type = 'mod', mc, loader = 'fabric', limit = 20, offset = 0 }) {
  if (!(type in TYPES)) throw new Error('Nieznany typ: ' + type);
  const facets = [[`project_type:${type}`]];
  if (mc) facets.push([`versions:${mc}`]);
  if (type === 'mod' && loader) facets.push([`categories:${loader}`]);
  return `${API}/search?` + q({ query, facets: JSON.stringify(facets), limit, offset, index: query ? 'relevance' : 'downloads' });
}
function versionsUrl(id, { type = 'mod', mc, loader = 'fabric' }) {
  const o = {};
  if (mc) o.game_versions = JSON.stringify([mc]);
  if (type === 'mod' && loader) o.loaders = JSON.stringify([loader]);
  return `${API}/project/${encodeURIComponent(id)}/version?` + q(o);
}
const pickVersion = (list) => (list || []).find((v) => v.version_type === 'release') || (list || [])[0] || null;
const pickFile = (v) => (v.files || []).find((f) => f.primary) || (v.files || [])[0] || null;
const safeName = (n) => String(n).replace(/[\\/:*?"<>|]/g, '_');

// Zwraca listę plików do pobrania (projekt + wymagane zależności) oraz ostrzeżenia.
async function resolveInstall(fetchJson, { project, type = 'mod', mc, loader = 'fabric' }, seen = new Set(), depth = 0, out = { items: [], warnings: [] }) {
  if (seen.has(project)) return out;
  seen.add(project);
  const versions = await fetchJson(versionsUrl(project, { type, mc, loader }));
  const v = pickVersion(versions);
  if (!v) { if (depth === 0) throw new Error(`Brak wersji dla Minecrafta ${mc}${type === 'mod' ? ' (' + loader + ')' : ''}.`); out.warnings.push(`Brak wymaganej zależności ${project} dla ${mc}.`); return out; }
  const f = pickFile(v);
  if (!f) { out.warnings.push(`Wersja ${v.version_number} nie ma pliku do pobrania.`); return out; }
  out.items.push({ project, type, version: v.version_number, filename: safeName(f.filename), url: f.url, sha512: f.hashes && f.hashes.sha512, size: f.size });
  if (type === 'mod' && depth < 5) {
    for (const d of v.dependencies || []) if (d.dependency_type === 'required' && d.project_id) await resolveInstall(fetchJson, { project: d.project_id, type: 'mod', mc, loader }, seen, depth + 1, out);
  }
  return out;
}
module.exports = { API, TYPES, searchUrl, versionsUrl, pickVersion, pickFile, resolveInstall, safeName };
