/* The same 39,548 numbers as a sparse, slowly turning voxel matrix.
   Each cortical vertex is binned into a G x G x G cube; only a small, spatially
   even subset of the occupied bins is drawn, so the shell stays readable without
   turning the panel into a solid block. The cubes breathe gently.

   Data: data/vox.js (per-vertex uint8) + data/brain.js (pial positions). */
(function () {
  const cv = document.getElementById('voxcube');
  if (!cv || !window.VOX || !window.THREE) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  } catch (e) { return; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 8000);
  const group = new THREE.Group();
  scene.add(group);

  const G = 26;
  const MAX = Math.max(120, Number(cv.dataset.max) || 700);

  // ---------------------------------------------------------------- gather + bin
  const P = [], V = [];
  for (const h of ['lh', 'rh']) {
    const H = h.toUpperCase();
    const pos = new Float32Array(window['BRAIN_' + H + '_PIAL'] || window['BRAIN_' + H + '_POS']);
    const u8 = new Uint8Array(window.__b64(window.VOX[h]));
    const p995 = window.VOX[h + '_p995'] || 2.0;
    const n = Math.min(u8.length, pos.length / 3);
    for (let i = 0; i < n; i++) {
      P.push([pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]);
      V.push(u8[i] / 255 * p995);          // z units, same scale as the slices
    }
  }
  if (!P.length) return;

  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of P) for (let k = 0; k < 3; k++) {
    if (p[k] < mn[k]) mn[k] = p[k];
    if (p[k] > mx[k]) mx[k] = p[k];
  }
  const ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  const cell = ext / G;
  const origin = [0, 1, 2].map(k => (mn[k] + mx[k]) / 2 - ext / 2);

  const acc = new Map();
  for (let i = 0; i < P.length; i++) {
    const b = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      let v = Math.floor((P[i][k] - origin[k]) / cell);
      b[k] = v < 0 ? 0 : (v >= G ? G - 1 : v);
    }
    const key = (b[0] * G + b[1]) * G + b[2];
    let a = acc.get(key);
    if (!a) { a = { s: 0, n: 0, b, key }; acc.set(key, a); }
    a.s += V[i]; a.n += 1;
  }

  const occ = [];
  for (const a of acc.values()) {
    occ.push({ v: a.s / a.n, b: a.b, key: a.key });
  }
  occ.sort((a, b) => b.v - a.v);

  // Keep the strongest bins and an even spatial sample of the rest: the panel
  // reads as a shell with visible hot spots, not as a solid cube.
  const keep = new Set();
  const nTop = Math.min(occ.length, Math.floor(MAX * 0.55));
  for (let i = 0; i < nTop; i++) keep.add(occ[i].key);
  const rest = occ.filter(o => !keep.has(o.key)).sort((a, b) => a.key - b.key);
  const need = Math.max(0, MAX - keep.size);
  if (need > 0 && rest.length) {
    const step = rest.length / need;
    for (let j = 0; j < need; j++) keep.add(rest[Math.min(rest.length - 1, Math.floor(j * step))].key);
  }
  const shown = occ.filter(o => keep.has(o.key));

  // ---------------------------------------------------------------- colours
  const RAMP = [[0.16, 0.22, 0.36], [0.36, 0.52, 0.70], [0.95, 0.95, 0.96],
                [0.97, 0.72, 0.42], [0.80, 0.27, 0.11]];
  function ramp(t) {
    t = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
    const i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i;
    return [RAMP[i][0] + (RAMP[i + 1][0] - RAMP[i][0]) * f,
            RAMP[i][1] * (1 - f) + RAMP[Math.min(i + 1, RAMP.length - 1)][1] * f,
            RAMP[i][2] * (1 - f) + RAMP[Math.min(i + 1, RAMP.length - 1)][2] * f];
  }
  const ZMAX = 2.0;
  function heat(z) {
    return Math.pow(Math.min(1, Math.max(0, z / ZMAX)), 0.82);
  }

  const geo = new THREE.BoxGeometry(cell * 0.80, cell * 0.80, cell * 0.80);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, shown.length);
  const m4 = new THREE.Matrix4();
  const col = new THREE.Color();
  const base = [];
  const ctr = [0, 1, 2].map(k => (mn[k] + mx[k]) / 2);
  for (let j = 0; j < shown.length; j++) {
    const o = shown[j];
    const x = origin[0] + (o.b[0] + 0.5) * cell - ctr[0];
    const y = origin[1] + (o.b[1] + 0.5) * cell - ctr[1];
    const z = origin[2] + (o.b[2] + 0.5) * cell - ctr[2];
    base.push({ x, y, z, ph: (o.b[0] * 0.7 + o.b[1] * 1.1 + o.b[2] * 1.7) });
    m4.makeTranslation(x, y, z);
    mesh.setMatrixAt(j, m4);
    const c = ramp(heat(o.v));
    col.setRGB(c[0], c[1], c[2]);
    mesh.setColorAt(j, col);
  }
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  group.add(mesh);

  scene.add(new THREE.AmbientLight(0xffffff, 0.74));
  const d1 = new THREE.DirectionalLight(0xffffff, 0.55); d1.position.set(1, 1.4, 1.2); scene.add(d1);
  const d2 = new THREE.DirectionalLight(0xffffff, 0.28); d2.position.set(-1, 1, -0.9); scene.add(d2);

  // ---------------------------------------------------------------- camera
  function size() {
    const w = cv.clientWidth || 300, h = cv.clientHeight || 260;
    if (cv.width !== Math.round(w * renderer.getPixelRatio()) ||
        cv.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
    }
    const cp = document.getElementById('cubePx');
    if (cp) cp.textContent = Math.round(w) + ' × ' + Math.round(h) + ' px';
    camera.aspect = w / Math.max(1, h);
    let R = cell;
    for (const b of base) R = Math.max(R, Math.hypot(b.x, b.y, b.z));
    R += cell * 0.7;
    const vHalf = camera.fov * Math.PI / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
    const dist = Math.max(R / Math.sin(vHalf), R / Math.sin(hHalf)) * 1.02;
    const dir = new THREE.Vector3(-0.55, -1.65, 0.95).normalize();
    camera.position.copy(dir.multiplyScalar(dist));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  size();
  window.addEventListener('resize', size);

  // ---------------------------------------------------------------- animation
  let last = 0, t0 = 0;
  function loop(t) {
    requestAnimationFrame(loop);
    if (!t0) t0 = t;
    const r = cv.getBoundingClientRect();
    if (r.bottom < -20 || r.top > window.innerHeight + 20) return;
    if (t - last < 33) return;              // ~30 fps is enough for a slow turn
    last = t;
    size();
    const tt = t - t0;
    group.rotation.y = -0.55 + tt * 0.00011;
    group.rotation.x = 0.10 * Math.sin(tt * 0.00017);
    // gentle breathing, phase-shifted across the shell
    for (let j = 0; j < base.length; j++) {
      const b = base[j];
      const s = 1 + 0.075 * Math.sin(tt * 0.0016 + b.ph);
      m4.makeScale(s, s, s);
      m4.setPosition(b.x, b.y, b.z);
      mesh.setMatrixAt(j, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(loop);

  // labels that live outside the canvas
  document.querySelectorAll('[data-voxcell]').forEach(el => { el.textContent = cell.toFixed(2); });
  const sh = document.getElementById('shownCubes');
  if (sh) sh.textContent = shown.length.toLocaleString() + ' of ' + occ.length.toLocaleString();
})();
