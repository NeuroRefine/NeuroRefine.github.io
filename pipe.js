/* =====================================================================
   The scroll-through pipeline.  One concept, every real stage, told as
   a pinned stage: the picture changes while the words change beside it.
   Data: tools/web_pipe_assets.py  ->  web/img/pipe/*.png
   ===================================================================== */
(function () {
  const sec = document.getElementById('pipe');
  if (!sec) return;
  const pin = sec.querySelector('.pin');
  const layers = [...sec.querySelectorAll('.layer')];
  const steps = [...sec.querySelectorAll('.step')];
  const ticks = [...sec.querySelectorAll('.tick')];
  const counter = sec.querySelector('.pcount');
  const infos = [...sec.querySelectorAll('.pinfo')];
  const n = layers.length;
  let cur = -1, raf = 0;

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function frame() {
    raf = 0;
    const r = sec.getBoundingClientRect();
    const vh = window.innerHeight;
    const total = sec.offsetHeight - vh;
    const p = clamp(-r.top / Math.max(1, total), 0, 1);
    const t = p * (n - 1);
    // a layer is fully on within +-0.35 of its own index; neighbours fade through each other
    layers.forEach((el, i) => {
      const d = Math.abs(t - i);
      const o = clamp(1 - d / 0.75, 0, 1);
      el.style.opacity = o.toFixed(3);
      el.style.transform = `scale(${(1 + 0.045 * Math.min(1.6, d)).toFixed(4)})`;
      el.style.filter = d < 0.02 ? 'none' : `blur(${(2.2 * d).toFixed(2)}px)`;
      el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
    });
    // only one step's copy is on screen at a time: it holds, then dips for ~0.2 of a step
    // while the next one comes in, so two blocks are never superimposed and unreadable
    const kk = Math.round(t);
    steps.forEach((el, i) => {
      const d = Math.abs(t - i);
      const o = i === kk ? clamp((0.5 - d) / 0.12, 0, 1) : 0;
      el.style.opacity = o.toFixed(3);
      el.style.transform = `translateY(${((i - kk) * 22 + (i - t) * 6).toFixed(1)}px)`;
      el.style.visibility = o < 0.02 ? 'hidden' : 'visible';
    });
    infos.forEach(el => el.classList.toggle('on', Number(el.dataset.i) === kk));
    const k = kk;
    if (k !== cur) {
      cur = k;
      ticks.forEach((el, i) => el.classList.toggle('on', i <= k));
      if (counter) counter.textContent = String(k + 1).padStart(2, '0');
    }
  }
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  frame();
})();
