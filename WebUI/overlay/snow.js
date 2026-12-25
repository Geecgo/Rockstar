/* Gentle snowfall on a canvas — used behind the overlay menus. */
(function () {
  'use strict';
  function startSnow(canvas) {
    const ctx = canvas.getContext('2d');
    let W = 0, H = 0, flakes = [], wind = 0, t = 0, raf = 0;
    const reduced = matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    function size() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const r = canvas.getBoundingClientRect();
      W = Math.round(r.width) || canvas.clientWidth || innerWidth;
      H = Math.round(r.height) || canvas.clientHeight || innerHeight;
      canvas.width = Math.max(1, W * dpr); canvas.height = Math.max(1, H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(W * H / 4200);
      flakes = Array.from({ length: n }, () => make(true));
    }
    function make(anywhere) {
      const depth = Math.random();                 // 0 far, 1 near
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * H : -4,
        r: 0.6 + depth * 2.1,
        vy: 8 + depth * 26,
        sway: 6 + depth * 16,
        phase: Math.random() * 6.283,
        spin: 0.4 + Math.random() * 1.1,
        alpha: 0.25 + depth * 0.6,
        depth
      };
    }

    const ro = new ResizeObserver(size); ro.observe(canvas); size();
    window.addEventListener('resize', size);
    requestAnimationFrame(size);                 // re-measure once layout settles

    let last = performance.now();
    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      wind = Math.sin(t * 0.25) * 10 + Math.sin(t * 0.07) * 6;   // slow drifting breeze
      ctx.clearRect(0, 0, W, H);
      for (const f of flakes) {
        if (!reduced) {
          f.phase += f.spin * dt;
          f.y += f.vy * dt;
          f.x += (wind * f.depth + Math.sin(f.phase) * f.sway) * dt;
          if (f.y > H + 4) Object.assign(f, make(false));
          if (f.x < -6) f.x = W + 6; else if (f.x > W + 6) f.x = -6;
        }
        const glow = f.depth > 0.72;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, 6.283);
        ctx.fillStyle = 'rgba(224,240,255,' + f.alpha.toFixed(3) + ')';
        if (glow) { ctx.shadowColor = 'rgba(190,220,255,.8)'; ctx.shadowBlur = 6; } else { ctx.shadowBlur = 0; }
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('resize', size); };
  }
  window.Snow = { startSnow };
})();
