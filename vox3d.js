/* The 39,548 numbers, on the cortex they came from.
   Data: tools/web_vox_export.py -> data/vox.js  (per-vertex, fsaverage5, uint8 base64)
   Geometry: data/brain.js (same arrays the cortex section uses). */
(function () {
  const cv = document.getElementById('vox3d');
  if (!cv || !window.VOX || !window.THREE) return;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  } catch (e) { return; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  const group = new THREE.Group();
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
        vec3 grey = mix(vec3(0.95,0.95,0.96), vec3(0.72,0.72,0.76), s);
        vec3 col = mix(grey, vH, smoothstep(0.18, 0.85, vM));
        col *= mix(1.0, 0.88, s*0.5);
        gl_FragColor = vec4(col,1.0); }`,
  });

  // blue -> pale -> orange, so a high value reads as "this part is responding"
  const RAMP = [[0.16, 0.22, 0.36], [0.36, 0.52, 0.70], [0.95, 0.95, 0.96],
                [0.97, 0.72, 0.42], [0.80, 0.27, 0.11]];
  function ramp(t) {
    t = Math.min(1, Math.max(0, t)) * (RAMP.length - 1);
    const i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i;
    return [RAMP[i][0] + (RAMP[i + 1][0] - RAMP[i][0]) * f,
            RAMP[i][1] + (RAMP[i + 1][1] - RAMP[i][1]) * f,
            RAMP[i][2] + (RAMP[i + 1][2] - RAMP[i][2]) * f];
  }

  const H = {};
  function build(tag) {
    const pos = new Float32Array(window['BRAIN_' + tag.toUpperCase() + '_POS']);
    const idx = new Uint32Array(window['BRAIN_' + tag.toUpperCase() + '_INDEX']);
    const sulc = new Float32Array(window['BRAIN_' + tag.toUpperCase() + '_SULC']);
    const n = pos.length / 3;
    const u8 = new Uint8Array(window.__b64(window.VOX[tag]));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setAttribute('aCurv', new THREE.BufferAttribute(sulc, 1));
    const mask = new Float32Array(n);   // here aMask carries the value itself
    const heat = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      // 0 = grey cortex, only the top of the range turns warm, so the picture reads
      // as "here the response is high" against an anatomical grey brain
      const v = Math.max(0, (u8[i] / 255 - 0.10) / 0.90);
      const c = ramp(Math.pow(v, 0.8));
      heat[i * 3] = c[0]; heat[i * 3 + 1] = c[1]; heat[i * 3 + 2] = c[2];
      mask[i] = Math.min(1, Math.pow(v, 0.8));
    }
    g.setAttribute('aHeat', new THREE.BufferAttribute(heat, 3));
    g.setAttribute('aMask', new THREE.BufferAttribute(mask, 1));
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    group.add(mesh);
    H[tag] = { mesh, n };
  }
  ['lh', 'rh'].forEach(build);

  // same lateral placement as the cortex figure: two hemispheres side by side
  function place() {
    const off = 104, k = 0.90;
    ['lh', 'rh'].forEach(tag => {
      const s = tag === 'lh' ? 1 : -1;
      const Ry = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(s * 90));
      const Rz = new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(s * 90));
      const M = new THREE.Matrix4().multiplyMatrices(Rz, Ry);
      M.multiply(new THREE.Matrix4().makeScale(k, k, k));
      M.setPosition(tag === 'lh' ? -off : off, 0, 0);
      H[tag].mesh.matrix.copy(M);
      H[tag].mesh.matrixWorldNeedsUpdate = true;
      H[tag].mesh.matrixAutoUpdate = false;
    });
  }
  place();

  function resize() {
    const w = cv.clientWidth || 600, h = cv.clientHeight || 600;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const vHalf = camera.fov * Math.PI / 360;
    const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
    // fit both axes: the pair is wider than it is tall, and the panel can be narrow
    const needX = 360, needY = 220;
    const dist = Math.max(needX / (2 * Math.tan(hHalf)),
                          needY / (2 * Math.tan(vHalf))) * 1.06;
    camera.position.set(0, 0, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let last = 0;
  (function loop(t) {
    requestAnimationFrame(loop);
    // only draw while it is on screen: the section is tall, the canvas is pinned
    const r = cv.getBoundingClientRect();
    const vis = r.bottom > 0 && r.top < window.innerHeight;
    if (!vis) return;
    if (t - last < 40) return;          // ~25 fps is plenty for a slow turn
    last = t;
    group.rotation.y = 0.22 + Math.sin(t / 5200) * 0.20;
    group.rotation.x = Math.sin(t / 7300) * 0.05;
    renderer.render(scene, camera);
  })(0);
})();
