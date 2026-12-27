// Podgląd skina 3D (Three.js): model gracza z sześcianów, tekstura z pliku skina, obrót myszką.
(function () {
  if (typeof THREE === 'undefined') return;
  // prostokąty tekstury dla jednej bryły o rozmiarze w,h,d i początku (u,v)
  function rects(w, h, d, u, v) {
    return {
      left: [u + d + w, v + d, d, h], right: [u, v + d, d, h], top: [u + d, v, w, d],
      bottom: [u + d + w, v, w, d], front: [u + d, v + d, w, h], back: [u + d + w + d, v + d, w, h],
    };
  }
  function makeBox(w, h, d, u, v, mirror, grow, mat) {
    const g = new THREE.BoxGeometry(w + grow * 2, h + grow * 2, d + grow * 2), uv = g.attributes.uv, R = rects(w, h, d, u, v);
    // kolejność ścian w BoxGeometry: +x, -x, +y, -y, +z, -z
    const order = mirror ? ['right', 'left', 'top', 'bottom', 'front', 'back'] : ['left', 'right', 'top', 'bottom', 'front', 'back'];
    order.forEach((name, f) => {
      let [x, y, fw, fh] = R[name], x0 = x / 64, x1 = (x + fw) / 64;
      if (mirror) [x0, x1] = [x1, x0];
      const t = 1 - y / 64, b = 1 - (y + fh) / 64;
      uv.setXY(f * 4, x0, t); uv.setXY(f * 4 + 1, x1, t); uv.setXY(f * 4 + 2, x0, b); uv.setXY(f * 4 + 3, x1, b);
    });
    uv.needsUpdate = true;
    return new THREE.Mesh(g, mat);
  }
  function Viewer(canvas, opts) {
    opts = opts || {};
    this.cv = canvas; this.yaw = 0.6; this.drag = false; this.t = 0; this.parts = {};
    try {
      this.r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false });
      this.r.setPixelRatio(window.devicePixelRatio || 1);
      this.r.setSize(canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height, false);
    } catch (e) { this.r = null; return; }
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(28, (canvas.clientWidth || canvas.width) / (canvas.clientHeight || canvas.height), 1, 300);
    this.cam.position.set(0, 17, 78); this.cam.lookAt(0, 16, 0);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.autoSpin = opts.autoSpin !== false; this.walk = opts.walk !== false;
    const down = (e) => { this.drag = true; this.lastX = e.clientX; canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', (e) => { if (this.drag) { this.yaw += (e.clientX - this.lastX) * 0.012; this.lastX = e.clientX; } });
    const up = () => (this.drag = false);
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    const loop = () => { requestAnimationFrame(loop); if (canvas.offsetParent !== null) this.frame(); };
    loop();
  }
  Viewer.prototype.set = function (dataUrl, slim) {
    if (!this.r) return false;
    const img = new Image();
    img.onload = () => this.build(img, !!slim);
    img.src = dataUrl; return true;
  };
  Viewer.prototype.build = function (img, slim) {
    while (this.root.children.length) { const o = this.root.children[0]; this.root.remove(o); o.traverse && o.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }
    const legacy = img.height === 32;
    // tekstura zawsze 64x64 (starszy format 64x32 dorysowujemy na górze)
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; c.getContext('2d').drawImage(img, 0, 0);
    const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
    const base = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5 });
    const over = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.01 });
    const aw = slim ? 3 : 4, P = this.parts = {};
    const add = (key, w, h, d, u, v, x, y, mirror, overlay, ou, ov) => {
      const piv = new THREE.Group(); piv.position.set(x, y, 0); // oś obrotu na górze kończyny
      const m = makeBox(w, h, d, u, v, mirror, 0, base); m.position.y = -h / 2; piv.add(m);
      if (overlay) { const o = makeBox(w, h, d, ou, ov, false, 0.5, over); o.position.y = -h / 2; piv.add(o); }
      this.root.add(piv); P[key] = piv; return piv;
    };
    // głowa i tułów
    const head = makeBox(8, 8, 8, 0, 0, false, 0, base); head.position.y = 28; this.root.add(head);
    const hat = makeBox(8, 8, 8, 32, 0, false, 0.5, over); hat.position.y = 28; this.root.add(hat);
    const body = makeBox(8, 12, 4, 16, 16, false, 0, base); body.position.y = 18; this.root.add(body);
    if (!legacy) { const j = makeBox(8, 12, 4, 16, 32, false, 0.5, over); j.position.y = 18; this.root.add(j); }
    // kończyny (prawa strona gracza = -x)
    add('rArm', aw, 12, 4, 40, 16, -(4 + aw / 2), 24, false, !legacy, 40, 32);
    add('lArm', aw, 12, 4, legacy ? 40 : 32, legacy ? 16 : 48, 4 + aw / 2, 24, legacy, !legacy, 48, 48);
    add('rLeg', 4, 12, 4, 0, 16, -2, 12, false, !legacy, 0, 32);
    add('lLeg', 4, 12, 4, legacy ? 0 : 16, legacy ? 16 : 48, 2, 12, legacy, !legacy, 0, 48);
    this.ready = true;
  };
  Viewer.prototype.frame = function () {
    if (!this.ready) return;
    if (this.autoSpin && !this.drag) this.yaw += 0.008;
    this.t += 0.05;
    this.root.rotation.y = this.yaw;
    const s = this.walk ? Math.sin(this.t) * 0.55 : 0, P = this.parts;
    if (P.rArm) { P.rArm.rotation.x = s; P.lArm.rotation.x = -s; P.rLeg.rotation.x = -s; P.lLeg.rotation.x = s; }
    this.r.render(this.scene, this.cam);
  };
  window.Skin3D = { Viewer };
})();
