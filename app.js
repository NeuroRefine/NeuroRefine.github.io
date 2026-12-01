/* NeuroRefine — drag-to-compare gallery, counters, and the two-axis cortical colormap.
   Assets are inlined (data/brain.js, data/current.js, data/gallery.js) so the page also
   works from file://. */

const G = window.GALLERY;
const CU = window.CURRENT;
const pad = i => String(i).padStart(3, '0');
const f3 = x => x.toFixed(3);

/* ------------------------------------------------------------- drag compare */
function bindCmp(el) {
  const rng = el.querySelector('input[type=range]');
  const set = () => el.style.setProperty('--p', rng.value + '%');
  const follow = e => {
    // mouse only: on touch, a moving finger is a scroll, not a hover
    if (e.pointerType && e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const pct = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    rng.value = pct;
    set();
  };
  el.addEventListener('pointermove', follow);
  rng.addEventListener('input', set);
  rng.addEventListener('change', set);
  set();
}

const cmpHTML = id => `
  <div class="cmp" data-id="${id}">
    <img class="ours" src="img/render/c${pad(id)}.jpg" alt="" draggable="false">
    <img class="gt" src="img/gt/c${pad(id)}.jpg" alt="" draggable="false">
    <span class="divider"></span><span class="knob">⇄</span>
    <input type="range" min="0" max="100" value="52" aria-label="compare GT and reconstruction">
  </div>`;

/* ---------------------------------------------------------------- gallery */
const grid = document.getElementById('grid');
const cap = document.getElementById('cap');
const RULE = {
  showcase: `Hover or drag: left is the real photograph, right is the reconstruction. Best ${G.rule.top} by CLIP image cosine among the ${G.n_reachable} of 930 renders that keep ` +
    `layout ≥ ${G.rule.min_layout}. Mean over all 930: ${f3(G.mean_clip_all)}.`,
  control: `Hover or drag: left is the real photograph, right is the reconstruction. ${G.rule.control} drawn at random from the same ${G.n_reachable} renders. ` +
    `Mean over all 930: ${f3(G.mean_clip_all)}.`,
};

function draw(group) {
  const items = G.items.filter(x => x.group === group);
  grid.innerHTML = items.map(it => `
    <article class="card">
      <div class="plate">
        <div class="mat">${cmpHTML(it.id)}</div>
        <div class="cmpcap"><span>GT · photograph</span><span>ours · render</span></div>
        <p class="meta"><b>#${it.id}</b><span>640 × 640 px</span><span>CLIP ${f3(it.clip)}</span></p>
      </div>
    </article>`).join('');
  grid.querySelectorAll('.card').forEach((c, i) => {
    c.style.transitionDelay = (i % 8) * 45 + 'ms';
    requestAnimationFrame(() => c.classList.add('in'));
  });
  grid.querySelectorAll('.cmp').forEach(bindCmp);
  cap.textContent = RULE[group];
}

const lb = document.getElementById('lb');
const cmpbig = document.getElementById('cmpbig');
const lbcap = document.getElementById('lbcap');
lb.onclick = e => { if (e.target === lb || e.target.id === 'lbx') lb.hidden = true; };
document.addEventListener('keydown', e => { if (e.key === 'Escape') lb.hidden = true; });

document.querySelectorAll('.toggle:not(#hemi):not(#vhead):not(#vsubj) button').forEach(b => {
  b.onclick = () => {
    document.querySelectorAll('.toggle:not(#hemi):not(#vhead):not(#vsubj) button')
      .forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    draw(b.dataset.g);
  };
});
document.querySelectorAll('#pairgrid .cmp').forEach(bindCmp);
draw('showcase');

/* ----------------------------------------------------------------- details */
const T = [
  ['Brain-IT semantic', 76.5, 60.8, 75.8, 51.3],
  ['this pipeline · best single arm', 98.7, 62.3, 72.5, 43.6],
  ['this pipeline · latent-init', 86.1, 57.3, 71.0, 44.2],
  ['this pipeline · + composite', 99.4, 62.7, 70.2, 43.7],
  ['test-time selection (no labels)', 95.5, 60.9, 73.8, 45.0],
];
document.getElementById('tbl').innerHTML = `
  <table><thead><tr><th>arm</th><th>layout→low %</th><th>layout→GT %</th>
  <th>CLIP %</th><th>DINO %</th></tr></thead><tbody>
  ${T.map(r => `<tr><td>${r[0]}</td>${r.slice(1).map(x => `<td>${x.toFixed(1)}</td>`).join('')}</tr>`).join('')}
  </tbody></table>
  <p class="cap" style="margin-top:8px">Cosine × 100, same 930 concepts, same instrument.</p>`;

const CAV = [
  'Not state of the art on content: 74% against Brain-IT 76%. The structure branch is ahead by a wide margin (99% layout retention vs 77%).',
  'The gallery is selected; the mean over all 930 is in the table above.',
  'Text cosine is saturated (human paraphrase 0.755, LLM rewrite vs human 0.672) and is never used as a gate.',
  'The six attribute heads are retired as a prompt source (object recall 0.0995). The cortex panel now shows the read-outs that are actually used: five per-subject CLIP decoders × text/image heads.',
  'Corrections to the paper draft: the 0.755 headline mixed an oracle condition and is withdrawn.',
];
document.getElementById('caveat').innerHTML = CAV.map(c => `<li>${c}</li>`).join('');

/* ------------------------------------------------- two-axis colormap + 3D */
const pretty = nm => nm.replace('_', ' ');
const NAMES = CU.names;
const AXIS = window.CLIPAXIS || null;

/* ---- the 2-D colour table -------------------------------------------------
   x = read-out intensity (0..1): red channel.
   y = CLIP-768 semantic axis (0..1): blue channel.
   The same function colours the brain and is painted into the square swatch,
   so every point in the swatch is literally a point on the cortex. */
const clamp01 = v => Math.min(1, Math.max(0, v));
function lut2(x, y) {
  x = Math.pow(clamp01(x), 0.85);
  y = clamp01(y);
  const r = 0.10 + 0.90 * x * (1 - 0.35 * y);
  const b = 0.12 + 0.88 * y;
  const g = 0.07 + 0.18 * Math.min(x, y) + 0.06 * y;
  return [r, g, b];
}

const mx = document.getElementById('mx2c');

function drawLUT() {
  if (!mx) return;
  const g = mx.getContext('2d'), W = mx.width, H = mx.height;
  for (let py = 0; py < H; py++) {
    const y = 1 - py / (H - 1);
    for (let px = 0; px < W; px++) {
      const c = lut2(px / (W - 1), y);
      g.fillStyle = `rgb(${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0})`;
      g.fillRect(px, py, 1, 1);
    }
  }
  // matplotlib-like grid and ticks on the colour block: 0.25 steps
  g.strokeStyle = 'rgba(16,18,20,.28)';
  g.lineWidth = 1;
  [0.25, 0.5, 0.75].forEach(f => {
    const x = Math.round(f * (W - 1)) + 0.5;
    const y = Math.round(f * (H - 1)) + 0.5;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke();
  });
  g.strokeStyle = 'rgba(16,18,20,.55)';
  [0, 0.25, 0.5, 0.75, 1].forEach(f => {
    const x = Math.round(f * (W - 1)) + 0.5;
    const y = Math.round(f * (H - 1)) + 0.5;
    g.beginPath(); g.moveTo(x, H); g.lineTo(x, H - 4); g.stroke();
    g.beginPath(); g.moveTo(0, y); g.lineTo(4, y); g.stroke();
  });
}

/* ---- CLIP space: one 768-d vector is a point in a rotating PCA cloud ---------- */
function vecColor(v) {
  const ST = [[0.10, 0.16, 0.30], [0.85, 0.89, 0.94], [0.98, 0.97, 0.95], [0.72, 0.24, 0.12]];
  const t = Math.min(1, Math.max(0, v)) * (ST.length - 1);
  const i = Math.min(ST.length - 2, Math.floor(t)), f = t - i;
  const a = ST[i], b = ST[i + 1];
  return [a[0] + (b[0] - a[0]) * f,
          a[1] + (b[1] - a[1]) * f,
          a[2] + (b[2] - a[2]) * f];
}

function clipSpace3D(id, maxPoints) {
  const cv = document.getElementById(id), SP = window.CLIPSPACE;
  if (!cv || !SP) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const pts = SP.points, cols = SP.pc1;
  const step = Math.max(1, Math.floor(pts.length / (maxPoints || pts.length)));
  const cur = SP.current, neigh = SP.neighbors || [];
  let last = 0;

  function project(x, y, z, ay, ax) {
    const cy = Math.cos(ay), sy = Math.sin(ay);
    const X = x * cy + z * sy;
    const Z = -x * sy + z * cy;
    const cx = Math.cos(ax), sx = Math.sin(ax);
    const Y = y * cx - Z * sx;
    const Z2 = y * sx + Z * cx;
    const p = 1 / (2.0 - Z2 * 0.55);
    return [W / 2 + X * p * W * 0.70, H / 2 - Y * p * H * 0.80, Z2];
  }

  function frame(t) {
    requestAnimationFrame(frame);
    const r = cv.getBoundingClientRect();
    if (r.bottom < -20 || r.top > window.innerHeight + 20) return;
    const layer = cv.closest('.layer');
    if (layer && parseFloat(getComputedStyle(layer).opacity) < 0.05) return;
    if (t - last < 50) return;
    last = t;
    g.clearRect(0, 0, W, H);
    const ay = 0.55 + t * 0.00010;
    const ax = 0.16 + 0.07 * Math.sin(t * 0.00018);

    for (let i = 0; i < pts.length; i += step) {
      const p = project(pts[i][0], pts[i][1], pts[i][2], ay, ax);
      const c = vecColor(cols[i] / 255);
      const a = 0.22 + 0.68 * ((p[2] + 1) / 2);
      g.fillStyle = `rgba(${c[0] * 255 | 0},${c[1] * 255 | 0},${c[2] * 255 | 0},${a.toFixed(2)})`;
      const s = (2.4 + 2.0 * (p[2] + 1)) * (W / 560);
      g.fillRect(p[0] - s / 2, p[1] - s / 2, s, s);
    }

    const cp = project(cur.x, cur.y, cur.z, ay, ax);
    g.strokeStyle = 'rgba(194,65,12,.42)';
    g.lineWidth = 1;
    for (const n of neigh) {
      const np = project(n.x, n.y, n.z, ay, ax);
      g.beginPath(); g.moveTo(cp[0], cp[1]); g.lineTo(np[0], np[1]); g.stroke();
      g.fillStyle = 'rgba(194,65,12,.85)';
      g.beginPath(); g.arc(np[0], np[1], 2.2, 0, 6.283); g.fill();
    }
    const pulse = 6 + 2 * Math.sin(t / 280);
    g.beginPath(); g.arc(cp[0], cp[1], pulse + 2, 0, 6.284);
    g.fillStyle = 'rgba(255,255,255,.95)'; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#b91c1c'; g.stroke();
    g.beginPath(); g.arc(cp[0], cp[1], 3.5, 0, 6.284);
    g.fillStyle = '#b91c1c';
    g.fill();
  }
  requestAnimationFrame(frame);
}
clipSpace3D('embflow', 4200);
clipSpace3D('clipflow', 1400);

const canvas = document.getElementById('c3d');
let renderer, scene, camera, group, ok = false;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); ok = true; }
catch (e) { console.error(e); }

try { if (ok) {
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  group = new THREE.Group();
  scene.add(group);

  const mat = new THREE.ShaderMaterial({
    vertexShader: `
      attribute vec3 aHeat; attribute float aCurv; attribute float aMask;
      varying vec3 vH; varying float vC; varying float vM;
      void main(){ vH=aHeat; vC=aCurv; vM=aMask;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      precision highp float;
      varying vec3 vH; varying float vC; varying float vM;
      void main(){
        float s = smoothstep(-0.30, 0.30, -vC);
        vec3 grey = mix(vec3(0.90,0.90,0.91), vec3(0.63,0.63,0.67), s);
        vec3 col = mix(grey, vH, vM);
        col *= mix(1.0, 0.84, s*0.6);
        gl_FragColor = vec4(col,1.0); }`,
  });

  const H = {};
  const heat = {};

  function build(tag) {
    const pos = new Float32Array(window['BRAIN_' + tag.toUpperCase() + '_POS']);
    const idx = new Uint32Array(window['BRAIN_' + tag.toUpperCase() + '_INDEX']);
    const sulc = new Float32Array(window['BRAIN_' + tag.toUpperCase() + '_SULC']);
    const n = pos.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setAttribute('aCurv', new THREE.BufferAttribute(sulc, 1));
    const m = (CU.mask && CU.mask[tag]) || [];
    const mask = new Float32Array(n);
    for (let i = 0; i < n; i++) mask[i] = m.length ? m[i] / 255 : 1;
    g.setAttribute('aMask', new THREE.BufferAttribute(mask, 1));
    g.setAttribute('aHeat', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    group.add(mesh);
    H[tag] = { mesh, g, n };
  }

  /* one number per vertex: mean of the two head read-outs, scaled to that map's
     own 99.5th percentile. Also records the agreement stats the caption quotes. */
  const NRM = {}, AX = {};
  const VAL = {}, STATS = {};
  function prep() {
    ['lh', 'rh'].forEach(tag => {
      NRM[tag] = {}; AX[tag] = {};
      NAMES.forEach(nm => {
        const q = CU[tag][nm], n = q.length;
        const sorted = Array.prototype.slice.call(q).sort((x, y) => x - y);
        const p = sorted[Math.floor(0.995 * (n - 1))] || 255;
        const arr = new Float32Array(n);
        for (let i = 0; i < n; i++) arr[i] = Math.min(1, q[i] / p);
        NRM[tag][nm] = arr;
      });
      CU.subjects.forEach(sub => {
        const src = AXIS && AXIS[tag] && AXIS[tag]['s' + sub];
        const n = H[tag].n, a = new Float32Array(n);
        for (let i = 0; i < n; i++) a[i] = src ? src[i] / 255 : 0.5;
        AX[tag]['s' + sub] = a;
      });
    });

    CU.subjects.forEach(sub => {
      const key = 's' + sub; VAL[key] = {};
      let n1 = 0, sxx = 0, sxy = 0, syy = 0, cov = 0;
      ['lh', 'rh'].forEach(tag => {
        const n = H[tag].n;
        const X = NRM[tag]['s' + sub + '_img'], Y = NRM[tag]['s' + sub + '_text'];
        const A = AX[tag]['s' + sub];
        const I = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          I[i] = (X[i] + Y[i]) / 2;
          if (X[i] + Y[i] > 0.05) cov++;
          n1++; const dx = X[i] - 0.5, dy = Y[i] - 0.5;
          sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
        }
        VAL[key][tag] = { i: I, a: A };
      });
      STATS[key] = { r: sxy / Math.sqrt(sxx * syy), cover: cov / n1 };
    });

    VAL.__mean = {};
    ['lh', 'rh'].forEach(tag => {
      const n = H[tag].n;
      const Xs = CU.subjects.map(sub => NRM[tag]['s' + sub + '_img']);
      const Ys = CU.subjects.map((sub) => NRM[tag]['s' + sub + '_text']);
      const As = CU.subjects.map(sub => AX[tag]['s' + sub]);
      const I = new Float32Array(n), Aa = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let v = 0, a = 0;
        for (let k = 0; k < Xs.length; k++) { v += (Xs[k][i] + Ys[k][i]) / 2; a += As[k][i]; }
        I[i] = v / Xs.length; Aa[i] = a / As.length;
      }
      VAL.__mean[tag] = { i: I, a: Aa };
    });
    drawLUT();
  }

  function redMap(t) {
    t = Math.pow(clamp01(t), 0.85);
    return [0.10 + 0.90 * t, 0.07 + 0.20 * t, 0.09 + 0.12 * t];
  }
  function blueMap(t) {
    t = clamp01(t);
    return [0.08 + 0.16 * t, 0.11 + 0.24 * t, 0.18 + 0.82 * t];
  }
  let curName = '__mean', curMode = 'both';
  function colorFor(x, a) {
    if (curMode === 'red') return redMap(x);
    if (curMode === 'blue') return blueMap(a);
    return lut2(x, a);
  }
  function paint(nm) {
    ['lh', 'rh'].forEach(tag => {
      const v = VAL[nm][tag], n = H[tag].n, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const c = colorFor(v.i[i], v.a[i]);
        arr[i * 3] = c[0]; arr[i * 3 + 1] = c[1]; arr[i * 3 + 2] = c[2];
      }
      const at = H[tag].g.getAttribute('aHeat');
      at.array.set(arr); at.needsUpdate = true;
    });
  }
  function setHeat(nm) {
    curName = nm;
    paint(nm);
    const vc = document.getElementById('vcap');
    if (nm === '__mean') {
      const r = CU.subjects.map(s => STATS['s' + s].r);
      vc.textContent = 'Mean of the five subjects. The strip is 15% of each hemisphere and it is '
        + 'the same strip in all five (Dice 0.98); the two heads read it almost identically '
        + '(r = ' + Math.min.apply(null, r).toFixed(3) + '–' + Math.max.apply(null, r).toFixed(4)
        + '). Red = read-out intensity; blue = the 768-d CLIP axis (PC1: indoor / room ↔ outdoor / animal).';
    } else {
      const st = STATS[nm];
      vc.textContent = 'Subject ' + nm.slice(1) + ' alone: red = read-out intensity, blue = '
        + 'the same CLIP-768 PC1 axis. ' + (st.cover * 100).toFixed(1)
        + '% of the hemisphere is read; the image and text heads agree at r = '
        + st.r.toFixed(3) + '. Switch subject — the strip barely moves.';
    }
  }

  const Rv = (tag, mode) => {
    const lat = mode !== 'medial';
    const s = tag === 'lh' ? 1 : -1;
    const Ry = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(s * (lat ? 90 : -90)));
    const Rz = new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(s * (lat ? 90 : -90)));
    return new THREE.Matrix4().multiplyMatrices(Rz, Ry);
  };

  let fitted = false;
  function view(mode) {
    const off = 104, k = 0.90;
    ['lh', 'rh'].forEach(tag => {
      const M = Rv(tag, mode);
      M.multiply(new THREE.Matrix4().makeScale(k, k, k));
      M.setPosition(tag === 'lh' ? -off : off, 0, 0);
      H[tag].mesh.matrix.copy(M);
      H[tag].mesh.matrixWorldNeedsUpdate = true;
    });
    group.rotation.set(0, 0, 0);
    fit();
  }

  function fit() {
    const box = new THREE.Box3();
    ['lh', 'rh'].forEach(tag => {
      H[tag].g.computeBoundingBox();
      box.union(H[tag].g.boundingBox.clone().applyMatrix4(H[tag].mesh.matrix));
    });
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    ['lh', 'rh'].forEach(tag => {
      const e = H[tag].mesh.matrix.elements;
      e[12] -= c.x; e[13] -= c.y; e[14] -= c.z;
      H[tag].mesh.matrixWorldNeedsUpdate = true;
    });
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const need = Math.max(s.y, s.x / Math.max(0.9, camera.aspect));
    camera.position.set(0, 0, (need / 2) / Math.tan(fov / 2) * 1.36);
    camera.lookAt(0, 0, 0);
    fitted = true;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const px = document.getElementById('c3dPx');
    if (px) px.textContent = Math.round(w) + ' × ' + Math.round(h) + ' px canvas';
    if (fitted) fit();
  }

  let drag = false, px = 0, py = 0, lastTouch = performance.now();
  canvas.addEventListener('pointerdown', e => {
    drag = true; px = e.clientX; py = e.clientY; lastTouch = performance.now();
  });
  canvas.addEventListener('pointerup', () => { drag = false; });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    group.rotation.y += (e.clientX - px) * 0.008;
    group.rotation.x = Math.max(-1.35, Math.min(1.35, group.rotation.x + (e.clientY - py) * 0.008));
    px = e.clientX; py = e.clientY;
  });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    camera.position.z = Math.max(140, Math.min(1400, camera.position.z * (1 + Math.sign(e.deltaY) * 0.08)));
  }, { passive: false });
  window.addEventListener('resize', resize);

  build('lh'); build('rh'); prep();
  resize(); view('lateral'); setHeat('__mean');

  document.querySelectorAll('#hemi button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#hemi button').forEach(x => x.classList.remove('on'));
    b.classList.add('on'); view(b.dataset.mode);
  });

  /* picker: the five-subject mean, or one subject's own two heads */
  const vh = document.getElementById('vhead'), vs = document.getElementById('vsubj');
  if (vh) vh.innerHTML = '';
  vs.innerHTML = `<button class="on" data-s="__mean">mean of five</button>`
    + CU.subjects.map(s => `<button data-s="s${s}">subject ${s}</button>`).join('');
  vs.querySelectorAll('button').forEach(b => b.onclick = () => {
    vs.querySelectorAll('button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    setHeat(b.dataset.s);
  });

  /* colour mode: both axes, intensity only (red), CLIP axis only (blue) */
  const cm = document.getElementById('cmode');
  if (cm) cm.querySelectorAll('button').forEach(b => b.onclick = () => {
    cm.querySelectorAll('button').forEach(x => x.classList.remove('on'));
    b.classList.add('on');
    curMode = b.dataset.cmode;
    paint(curName);
  });

  (function loop() {
    requestAnimationFrame(loop);
    const r = canvas.getBoundingClientRect();
    if (r.bottom < -20 || r.top > window.innerHeight + 40) return;
    renderer.render(scene, camera);
  })();
} } catch (e) {
  console.error('3D init failed', e);
  const st = document.querySelector('.stage');
  if (st) st.innerHTML = '<p style="padding:28px;color:#8a929c;font-size:13px">3D viewer unavailable in this browser.</p>';
}

/* ------------------------------------------------- scroll progress + parallax */
const prog = document.getElementById('prog');
const trip = document.querySelector('.triptych');
let tick = false;
window.addEventListener('scroll', () => {
  if (tick) return;
  tick = true;
  requestAnimationFrame(() => {
    const h = document.documentElement;
    const max = h.scrollHeight - h.clientHeight;
    if (prog) prog.style.width = (max > 0 ? (h.scrollTop / max) * 100 : 0) + '%';
    if (trip) {
      const k = Math.min(1, h.scrollTop / 700);
      trip.style.transform = `translateY(${k * 46}px) scale(${1 - k * 0.04})`;
      trip.style.opacity = String(1 - k * 0.35);
    }
    tick = false;
  });
}, { passive: true });

/* ------------------------------------------------------------- counters etc */
function count(el) {
  const to = +el.dataset.to;
  let t0 = null;
  const step = ts => {
    if (!t0) t0 = ts;
    const k = Math.min(1, (ts - t0) / 1200);
    el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

const rvs = [...document.querySelectorAll('.rv')];
rvs.forEach(el => el.classList.add('pre'));
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.classList.remove('pre'); e.target.classList.add('in');
  e.target.querySelectorAll('b[data-to]').forEach(count);
  io.unobserve(e.target);
}), { threshold: 0.16 });
rvs.forEach(el => io.observe(el));
setTimeout(() => rvs.forEach(el => el.classList.add('in')), 2400);
