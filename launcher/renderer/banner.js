// Własny baner: wyspa z sześcianów w rzucie izometrycznym (rysowana na canvasie).
(function () {
  const cv = document.getElementById('world'); if (!cv) return;
  const W = 560, H = 330, dpr = window.devicePixelRatio || 1;
  cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
  const g = cv.getContext('2d'); g.scale(dpr, dpr);
  const N = 15, TW = 38, TH = 19, BH = 22, cx = W / 2, cy = 70;
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const vox = new Map(); const key = (i, j, z) => i + ',' + j + ',' + z;
  const set = (i, j, z, t) => vox.set(key(i, j, z), { i, j, z, t });
  const height = [];
  for (let i = 0; i < N; i++) { height[i] = []; for (let j = 0; j < N; j++) {
    const d = Math.hypot(i - 7, j - 7), hill = 4.4 * Math.exp(-((i - 7.5) ** 2 + (j - 6.5) ** 2) / 20) + 1.6 * Math.exp(-((i - 3) ** 2 + (j - 10.5) ** 2) / 6);
    height[i][j] = d > 7 ? 0 : Math.max(0, Math.round(hill + (rnd() - 0.5) * 0.9 - d * 0.08));
  } }
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const h = height[i][j];
    if (h <= 0) { set(i, j, 0, 'water'); continue; }
    for (let z = 0; z < h; z++) set(i, j, z, z === h - 1 ? (h === 1 ? 'sand' : 'grass') : (z < 1 ? 'stone' : 'dirt'));
  }
  function tree(i, j, leaf) {
    const h = height[i][j]; if (h < 2) return;
    for (let z = 0; z < 3; z++) set(i, j, h + z, 'wood');
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { set(i + a, j + b, h + 2, leaf); if (!a || !b) set(i + a, j + b, h + 3 - (a || b ? 1 : 0), leaf); }
    set(i, j, h + 3, leaf);
  }
  tree(7, 7, 'leaf'); tree(5, 8, 'pink'); tree(9, 6, 'leaf'); tree(3, 10, 'leaf'); tree(8, 9, 'pink');
  const base = { grass: '#5fbf3a', dirt: '#8b5a2b', sand: '#e6d38a', stone: '#8a8a90', wood: '#7a5230', leaf: '#3f9e34', pink: '#f4a3cb', water: '#3d8fe0' };
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const c = (s) => Math.min(255, Math.round(((n >> s) & 255) * f)); return `rgb(${c(16)},${c(8)},${c(0)})`; };
  const P = (i, j, z) => [cx + (i - j) * TW / 2, cy + (i + j) * TH / 2 - z * BH];
  function poly(pts, fill) { g.beginPath(); pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.stroke(); }
  const list = [...vox.values()].sort((a, b) => (a.i + a.j) - (b.i + b.j) || a.z - b.z);
  for (const v of list) {
    const c = base[v.t], zt = v.t === 'water' ? v.z + 0.85 : v.z + 1, zb = v.z;
    const top = [P(v.i, v.j, zt), P(v.i + 1, v.j, zt), P(v.i + 1, v.j + 1, zt), P(v.i, v.j + 1, zt)];
    if (v.t !== 'water') {
      const sideL = c, sideR = c;
      poly([P(v.i, v.j + 1, zt), P(v.i + 1, v.j + 1, zt), P(v.i + 1, v.j + 1, zb), P(v.i, v.j + 1, zb)], shade(v.t === 'grass' ? base.dirt : sideL, 0.82));
      poly([P(v.i + 1, v.j, zt), P(v.i + 1, v.j + 1, zt), P(v.i + 1, v.j + 1, zb), P(v.i + 1, v.j, zb)], shade(v.t === 'grass' ? base.dirt : sideR, 0.66));
      if (v.t === 'grass') { // zielony pasek na krawędzi
        const e = zt - 0.28;
        poly([P(v.i, v.j + 1, zt), P(v.i + 1, v.j + 1, zt), P(v.i + 1, v.j + 1, e), P(v.i, v.j + 1, e)], shade(base.grass, 0.85));
        poly([P(v.i + 1, v.j, zt), P(v.i + 1, v.j + 1, zt), P(v.i + 1, v.j + 1, e), P(v.i + 1, v.j, e)], shade(base.grass, 0.68));
      }
    }
    poly(top, v.t === 'water' ? 'rgba(61,143,224,.92)' : shade(c, 1 + (((v.i * 7 + v.j * 13) % 5) - 2) * 0.025));
  }
})();
