/* Voxel-matrix page: the same 39,548 numbers as a 26^3 matrix.
   The canvases contain PIXELS ONLY. Every axis, tick, unit, colour bar and label is HTML or SVG
   created here, positioned outside the canvases.

   Data: data/vox.js (per-vertex uint8, fsaverage5) + data/brain.js (positions, same arrays the
   cortical panel uses). No image is precomputed. */
(function () {
  const G = 26;                       // 26 x 26 x 26 bins
  const SLICE_PX = 234;               // 26 bins x 9 px
  const CUBE_PX = 380;
  const AZ = 125 * Math.PI / 180, EL = 20 * Math.PI / 180;

  const RAMP = [[0.16, 0.22, 0.36], [0.36, 0.52, 0.70], [0.95, 0.95, 0.96],
                [0.97, 0.72, 0.42], [0.80, 0.27, 0.11]];
  function ramp(t) {
    t = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
    const i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i;
    return [RAMP[i][0] + (RAMP[i + 1][0] - RAMP[i][0]) * f,
            RAMP[i][1] + (RAMP[i + 1][1] - RAMP[i][1]) * f,
            RAMP[i][2] + (RAMP[i + 1][2] - RAMP[i][2]) * f];
  }
  const rgb = c => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;

  if (!window.VOX || !(window.BRAIN_LH_PIAL || window.BRAIN_LH_POS)) {
    console.warn('voxel: data missing'); return;
  }
  const VOX = window.VOX;
  const p995 = { lh: VOX.lh_p995 || 2.0, rh: VOX.rh_p995 || 1.8 };

  // ------------------------------------------------------------------ decode + bin
  const P = [], Z = [];
  for (const h of ['lh', 'rh']) {
    const H = h.toUpperCase();
    const pial = window['BRAIN_' + H + '_PIAL'] || window['BRAIN_' + H + '_POS'];
    const pos = new Float32Array(pial);
    const u8 = new Uint8Array(window.__b64(VOX[h]));
    const n = Math.min(u8.length, pos.length / 3);
    for (let i = 0; i < n; i++) {
      P.push([pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]);
      Z.push(u8[i] / 255 * p995[h]);
    }
  }
  const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  for (const p of P) for (let k = 0; k < 3; k++) {
    if (p[k] < mn[k]) mn[k] = p[k];
    if (p[k] > mx[k]) mx[k] = p[k];
  }
  const ext = Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  const cell = ext / G;
  const origin = [0, 1, 2].map(k => (mn[k] + mx[k]) / 2 - ext / 2);   // cube-centred grid

  const acc = new Map();
  for (let i = 0; i < P.length; i++) {
    const b = [0, 1, 2].map(k => {
      let v = Math.floor((P[i][k] - origin[k]) / cell);
      return v < 0 ? 0 : (v >= G ? G - 1 : v);
    });
    const key = (b[0] * G + b[1]) * G + b[2];
    let a = acc.get(key);
    if (!a) { a = { s: 0, n: 0, b }; acc.set(key, a); }
    a.s += Z[i]; a.n += 1;
  }
  const val = new Float32Array(G * G * G).fill(NaN);
  let peak = { v: -1, b: [0, 0, 0] }, occupied = 0;
  for (const a of acc.values()) {
    const key = (a.b[0] * G + a.b[1]) * G + a.b[2];
    const v = a.s / a.n;
    val[key] = v;
    occupied++;
    if (v > peak.v) peak = { v, b: a.b };
  }
  // slice through the centroid of the top 2% bins, not through a single extreme bin
  (function recentre() {
    const occ = [...acc.values()].map(a => ({ a, v: a.s / a.n })).sort((x, y) => y.v - x.v);
    const k = Math.max(1, Math.round(occ.length * 0.02));
    const c = [0, 0, 0];
    for (let i = 0; i < k; i++) for (let j = 0; j < 3; j++) c[j] += occ[i].a.b[j];
    peak.b = c.map(x => Math.min(G - 1, Math.max(0, Math.round(x / k))));
  })();

  // the grid is forced to a cube, so the bin size is the longest extent / G
  const cellmm = cell;
  const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setTxt('cellLead', cellmm.toFixed(1));
  setTxt('cellA', cellmm.toFixed(2));
  setTxt('cellB', cellmm.toFixed(2) + ' mm');
  setTxt('slicePx', SLICE_PX);
  setTxt('slicePx2', SLICE_PX);

  const zmax = 2.0;                   // colour scale in z units (left p99.5)
  const norm = v => Math.min(1, Math.max(0, v / zmax));

  // ------------------------------------------------------------------ slices
  const axisInfo = {
    x: { i: 0, min: mn[0], max: mx[0] },
    y: { i: 1, min: mn[1], max: mx[1] },
    z: { i: 2, min: mn[2], max: mx[2] },
  };
  const panels = [
    { sel: 'axial',    fix: 2, h: 0, v: 1, hlab: 'x', vlab: 'y' },
    { sel: 'coronal',  fix: 1, h: 0, v: 2, hlab: 'x', vlab: 'z' },
    { sel: 'sagittal', fix: 0, h: 1, v: 2, hlab: 'y', vlab: 'z' },
  ];

  function px(mm, axis) {              // mm -> pixel inside a slice canvas
    return ((mm - origin[axis]) / (G * cell)) * SLICE_PX;
  }

  function drawSlice(panel, el) {
    const cv = el.querySelector('canvas');
    cv.width = cv.height = SLICE_PX;
    cv.style.width = cv.style.height = SLICE_PX + 'px';
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, SLICE_PX, SLICE_PX);
    const s = SLICE_PX / G;
    for (let u = 0; u < G; u++) {
      for (let v = 0; v < G; v++) {
        const b = [0, 0, 0]; b[panel.fix] = peak.b[panel.fix];
        b[panel.h] = u; b[panel.v] = G - 1 - v;
        const key = (b[0] * G + b[1]) * G + b[2];
        const value = val[key];
        if (Number.isNaN(value)) { ctx.fillStyle = '#f4f5f7'; }
        else { ctx.fillStyle = rgb(ramp(norm(value) ** 0.85)); }
        ctx.fillRect(u * s, v * s, Math.ceil(s), Math.ceil(s));
      }
    }
    // cross-hair at the peak bin, drawn as canvas pixels? No: a 1 px reference line is data, not text.
    ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 1;
    const cx = px(origin[panel.h] + (peak.b[panel.h] + 0.5) * cell, panel.h);
    const cy = px(origin[panel.v] + (peak.b[panel.v] + 0.5) * cell, panel.v);
    ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, SLICE_PX); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(SLICE_PX, cy); ctx.stroke();

    // ---- ticks: HTML divs placed outside the canvas
    const xax = el.querySelector('.xaxis'), yax = el.querySelector('.yaxis');
    xax.querySelectorAll('.tick,.gridline').forEach(n => n.remove());
    yax.querySelectorAll('.tick,.gridline').forEach(n => n.remove());
    const hInfo = axisInfo[panel.hlab], vInfo = axisInfo[panel.vlab];
    const step = (hInfo.max - hInfo.min > 120 || vInfo.max - vInfo.min > 120) ? 40 : 20;
    for (let mm = Math.ceil(hInfo.min / step) * step; mm <= hInfo.max; mm += step) {
      const x = px(mm, hInfo.i);
      const t = document.createElement('span');
      t.className = 'tick x'; t.style.left = x + 'px'; t.textContent = mm;
      xax.appendChild(t);
    }
    for (let mm = Math.ceil(vInfo.min / step) * step; mm <= vInfo.max; mm += step) {
      const y = SLICE_PX - px(mm, vInfo.i);      // canvas y is inverted
      const t = document.createElement('span');
      t.className = 'tick y'; t.style.top = y + 'px'; t.textContent = mm;
      yax.appendChild(t);
    }
  }

  document.querySelectorAll('.sl').forEach(el => {
    const panel = panels.find(p => p.sel === el.dataset.axis);
    drawSlice(panel, el);
  });

  // ------------------------------------------------------------------ colour bar (horizontal SVG)
  (function colorbar() {
    const host = document.getElementById('cbar');
    const W = 460, H = 15, padL = 40, padT = 6;
    const stops = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      stops.push(`<stop offset="${t * 100}%" stop-color="${rgb(ramp(t))}"/>`);
    }
    let ticks = '';
    for (let z = 0; z <= 2.0001; z += 0.5) {
      const x = padL + (z / zmax) * W;
      ticks += `<line x1="${x}" x2="${x}" y1="${padT + H}" y2="${padT + H + 4}" stroke="#9aa1ab"/>`
             + `<text x="${x}" y="${padT + H + 17}" text-anchor="middle" `
             + `font-family="ui-monospace,Menlo,monospace" font-size="10" fill="#5f6771">${z.toFixed(1)}</text>`;
    }
    host.innerHTML = `
      <svg width="${padL + W + 10}" height="${padT + H + 26}" viewBox="0 0 ${padL + W + 10} ${padT + H + 26}">
        <defs><linearGradient id="cb" x1="0" y1="0" x2="1" y2="0">${stops.join('')}</linearGradient></defs>
        <rect x="${padL}" y="${padT}" width="${W}" height="${H}" fill="url(#cb)" stroke="#d7dade"/>
        ${ticks}
        <text x="${padL - 6}" y="${padT + H - 4}" text-anchor="end" `
        + `font-family="ui-monospace,Menlo,monospace" font-size="10" fill="#5f6771">z</text>
      </svg>
      <span class="unit">per-bin mean z-score,<br>clipped at p99.5<br>(2.00 left, 1.82 right)</span>`;
  })();

  // ------------------------------------------------------------------ block labels
  // The block itself is drawn by voxcube.js (WebGL, sparse subset, slow orbit).
  // Here we only fill the margin: grid size, bin size, extent and occupancy.
  (function blockLabels() {
    document.getElementById('occHead').textContent =
      occupied.toLocaleString() + ' of ' + (G * G * G).toLocaleString() + ' bins are occupied';
    document.getElementById('ext').textContent =
      [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]].map(v => Math.round(v)).join(' × ') + ' mm';
    document.getElementById('occ').textContent = occupied.toLocaleString() + ' / ' + (G * G * G).toLocaleString();
  })();
})();
