// Serwer licencji PuszKoparka - Cloudflare Worker.
// Bindingi: KEYS (KV namespace), PRIVATE_KEY (sekret: klucz prywatny Ed25519, PKCS8 base64), ADMIN_TOKEN (sekret: haslo admina).
const enc = new TextEncoder();
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const DAY = 86400000;

function randomKey() {
  const a = crypto.getRandomValues(new Uint8Array(12)), abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const s = [...a].map((x) => abc[x % abc.length]).join('');
  return `PK-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}
function safeEq(a, b) { // stale-czasowe porownanie
  a = enc.encode(String(a)); b = enc.encode(String(b)); let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a[i] || 0) ^ (b[i] || 0);
  return d === 0;
}
async function signKey(env) {
  const der = unb64(env.PRIVATE_KEY);
  for (const name of ['Ed25519', 'NODE-ED25519']) {
    try { return { k: await crypto.subtle.importKey('pkcs8', der, { name, namedCurve: 'Ed25519' }, false, ['sign']), name }; } catch (e) { /* kolejna nazwa */ }
  }
  throw new Error('Ed25519 niedostepny');
}
async function sign(env, text) {
  const { k, name } = await signKey(env);
  return b64(await crypto.subtle.sign({ name }, k, enc.encode(text)));
}

async function verify(req, env) {
  let b; try { b = await req.json(); } catch { return json({ ok: false, error: 'Zle zapytanie.' }, 400); }
  const key = String(b.key || '').trim().toUpperCase(), hwid = String(b.hwid || ''), nonce = String(b.nonce || '');
  if (!/^PK-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key) || !/^[0-9a-f]{16,128}$/.test(hwid) || !/^[0-9a-f]{16,64}$/.test(nonce)) return json({ ok: false, error: 'Nieprawidlowy klucz.' }, 400);
  const raw = await env.KEYS.get(key);
  if (!raw) return json({ ok: false, error: 'Nieprawidlowy klucz licencji.' }, 403);
  const rec = JSON.parse(raw);
  if (rec.revoked) return json({ ok: false, error: 'Licencja zostala zablokowana.' }, 403);
  if (rec.hwid && rec.hwid !== hwid) return json({ ok: false, error: 'Ta licencja jest przypisana do innego komputera.' }, 403);
  let changed = false;
  if (!rec.hwid) { rec.hwid = hwid; changed = true; }
  if (!rec.exp) { rec.exp = Date.now() + (rec.days || 30) * DAY; changed = true; } // odliczanie startuje przy aktywacji
  if (changed) await env.KEYS.put(key, JSON.stringify(rec));
  if (rec.exp < Date.now()) return json({ ok: false, error: 'Licencja wygasla.' }, 403);
  return json({ ok: true, exp: rec.exp, sig: await sign(env, `${key}|${hwid}|${rec.exp}|${nonce}`) });
}

async function admin(req, env, path) {
  if (!env.ADMIN_TOKEN || !safeEq((req.headers.get('authorization') || '').replace(/^Bearer /, ''), env.ADMIN_TOKEN)) return json({ error: 'brak dostepu' }, 401);
  if (req.method === 'GET' && path === '/admin/list') {
    const l = await env.KEYS.list({ prefix: 'PK-' }), out = [];
    for (const k of l.keys) { const r = JSON.parse(await env.KEYS.get(k.name)); out.push({ key: k.name, ...r, hwid: r.hwid ? r.hwid.slice(0, 8) + '…' : null, exp: r.exp ? new Date(r.exp).toISOString() : 'nieaktywowana' }); }
    return json(out);
  }
  let b = {}; try { b = await req.json(); } catch { /* puste */ }
  const key = String(b.key || '').toUpperCase();
  if (path === '/admin/create') {
    const out = [], n = Math.min(Math.max(+b.count || 1, 1), 50);
    for (let i = 0; i < n; i++) { const k = randomKey(); await env.KEYS.put(k, JSON.stringify({ days: Math.min(Math.max(+b.days || 30, 1), 366), note: String(b.note || '').slice(0, 80), exp: null, hwid: null, created: Date.now() })); out.push(k); }
    return json({ keys: out });
  }
  const raw = await env.KEYS.get(key); if (!raw) return json({ error: 'nie ma takiego klucza' }, 404);
  const rec = JSON.parse(raw);
  if (path === '/admin/revoke') rec.revoked = true;
  else if (path === '/admin/unrevoke') delete rec.revoked;
  else if (path === '/admin/reset') rec.hwid = null;                       // przeniesienie na inny komputer
  else if (path === '/admin/extend') rec.exp = Math.max(rec.exp || Date.now(), Date.now()) + Math.min(Math.max(+b.days || 30, 1), 366) * DAY; // odnowienie
  else return json({ error: 'nieznana akcja' }, 404);
  await env.KEYS.put(key, JSON.stringify(rec));
  return json({ ok: true, key, exp: rec.exp ? new Date(rec.exp).toISOString() : null });
}

// CORS tylko dla panelu admina i tylko z adresu z zmiennej ALLOWED_ORIGIN (np. https://twoj-panel.pages.dev). /verify (mod) nie potrzebuje CORS.
function withCors(res, req, env) {
  const o = req.headers.get('origin');
  if (!o || !env.ALLOWED_ORIGIN || o !== env.ALLOWED_ORIGIN) return res;
  const h = new Headers(res.headers);
  h.set('access-control-allow-origin', o); h.set('vary', 'origin');
  h.set('access-control-allow-headers', 'authorization, content-type'); h.set('access-control-allow-methods', 'GET, POST, OPTIONS');
  return new Response(res.body, { status: res.status, headers: h });
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    try {
      if (req.method === 'OPTIONS' && path.startsWith('/admin/')) return withCors(new Response(null, { status: 204 }), req, env);
      if (req.method === 'POST' && path === '/verify') return await verify(req, env);
      if (path.startsWith('/admin/')) return withCors(await admin(req, env, path), req, env);
      return json({ ok: true, service: 'puszkoparka-licencja' });
    } catch (e) { return json({ ok: false, error: 'Blad serwera.' }, 500); }
  },
};
