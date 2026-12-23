/* ROCKSTAR — shared effects: wordmark, star physics, comet impact, dust + comet sky */
(function () {
  'use strict';
  let uid = 0;
  const reduced = () => document.body.classList.contains('no-motion') ||
    (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- the star ---------- */
  function starPoints(cx, cy, R, r) {
    const p = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r : R;
      p.push((cx + rad * Math.cos(a)).toFixed(2) + ',' + (cy + rad * Math.sin(a)).toFixed(2));
    }
    return p.join(' ');
  }
  function starSVG() {
    const id = 'rs-star-' + (uid++);
    return `<svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfcfd6"/>
      </linearGradient></defs>
      <polygon points="${starPoints(50, 52, 50, 20)}" fill="url(#${id})" stroke="url(#${id})" stroke-width="2" stroke-linejoin="round"/>
    </svg>`;
  }

  /* ---------- ROCKST★R wordmark ---------- */
  function wordmark(el, { intro = false } = {}) {
    el.classList.add('wordmark');
    if (intro) el.classList.add('intro');
    el.setAttribute('aria-label', 'ROCKSTAR');
    el.innerHTML = [...'ROCKSTAR'].map((c, i) => i === 6
      ? `<span class="slot" style="--i:${i}">${starSVG()}</span>`
      : `<span class="ch" style="--i:${i}">${c}</span>`).join('');
    return el.querySelector('.slot svg');
  }
  function mountAll(root = document) {
    root.querySelectorAll('[data-wordmark]').forEach(el => wordmark(el, { intro: el.hasAttribute('data-intro') }));
  }

  /* ---------- rigid-body-ish spin: impulse + exponential friction toward a cruise speed ---------- */
  class StarBody {
    constructor(el) {
      this.el = el; this.angle = 0; this.omega = 0; this.cruise = 0; this.tau = 1.15;
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.s = 1; this.vs = 0;
      this.drive = 0; this.sTarget = 1;
      this.last = performance.now();
      this.step = this.step.bind(this);
      requestAnimationFrame(this.step);
    }
    hit(dx, dy, strength = 1) {
      // tangential component decides spin direction; comet from the left spins clockwise
      this.omega += 1250 * strength * (dx >= 0 ? 1 : -1);
      this.cruise = 42 * (dx >= 0 ? 1 : -1);
      const m = Math.hypot(dx, dy) || 1;
      this.vx += dx / m * 1.6 * strength; this.vy += dy / m * 1.6 * strength;
      this.vs += 3.2 * strength;
    }
    /* winds the star up toward a high spin speed (deg/s) and swells it slightly */
    spinUp(speed = 1700) { this.drive = speed; this.sTarget = 1.45; }
    /* releases the spin and recoils away from the direction it fires in */
    fire(dx, dy, kick = 5) {
      this.drive = 0; this.sTarget = 1;
      this.vx -= dx * kick; this.vy -= dy * kick; this.vs -= 4;
    }
    step(t) {
      const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t;
      if (this.drive) this.omega += (this.drive - this.omega) * (1 - Math.exp(-dt / .3));
      else this.omega = this.cruise + (this.omega - this.cruise) * Math.exp(-dt / this.tau);
      this.angle = (this.angle + this.omega * dt) % 360;
      // damped springs for recoil (em units) and squash
      const K = 260, C = 17;
      this.vx += (-K * this.x - C * this.vx) * dt; this.x += this.vx * dt;
      this.vy += (-K * this.y - C * this.vy) * dt; this.y += this.vy * dt;
      this.vs += (-K * (this.s - this.sTarget) - C * this.vs) * dt; this.s += this.vs * dt;
      this.el.style.transform = `translate(${this.x.toFixed(4)}em,${this.y.toFixed(4)}em) rotate(${this.angle.toFixed(2)}deg) scale(${this.s.toFixed(4)})`;
      requestAnimationFrame(this.step);
    }
  }

  /* ---------- one shared overlay canvas + render loop for every effect ---------- */
  const FX = (() => {
    let c, ctx, running = false, last = 0;
    const layers = new Set();
    function size() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      c.width = innerWidth * dpr; c.height = innerHeight * dpr;
      c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function ensure() {
      if (c) return;
      c = document.getElementById('fx');
      if (!c) { c = document.createElement('canvas'); c.id = 'fx'; document.body.appendChild(c); }
      ctx = c.getContext('2d'); size(); addEventListener('resize', size);
    }
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const f of Array.from(layers)) {
        let keep; try { keep = f(ctx, dt, now); } catch (e) { keep = false; }
        if (keep === false) layers.delete(f);
      }
      if (layers.size) requestAnimationFrame(loop);
      else { ctx.clearRect(0, 0, innerWidth, innerHeight); running = false; }
    }
    return { add(f) { ensure(); layers.add(f); if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop); } } };
  })();

  /* A comet streaks in and strikes (tx, ty). Resolves at the moment of impact with its direction. */
  function cometTo(tx, ty, { duration = 820, from = null } = {}) {
    return new Promise(resolve => {
      let resolved = false;
      const done = dir => { if (!resolved) { resolved = true; resolve(dir); } };
      if (reduced() || document.hidden) return done({ dx: 1, dy: 1 });
      setTimeout(() => done({ dx: 1, dy: 1 }), duration + 600);   // never hang if frames are throttled
      const sx = from ? from.x : tx - Math.min(innerWidth * 0.62, 900), sy = from ? from.y : ty - Math.min(innerHeight * 0.62, 520);
      const len = Math.hypot(tx - sx, ty - sy) || 1;
      const cx = (sx + tx) / 2 + (ty - sy) / len * len * .16, cy = (sy + ty) / 2 - (tx - sx) / len * len * .16;   // bows to one side
      const muzzle = [];
      if (from) for (let i = 0; i < 18; i++) {
        const ang = Math.atan2(ty - sy, tx - sx) + (Math.random() - .5) * 1.8, sp = 60 + Math.random() * 220;
        muzzle.push({ x: sx, y: sy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1, s: Math.random() * 1.4 + .5 });
      }
      const bez = (a, b, c, k) => (1 - k) * (1 - k) * a + 2 * (1 - k) * k * b + k * k * c;
      const trail = [], sparks = [], dust = [];
      let t0 = null, impactAt = 0;
      FX.add((ctx, dt, now) => {
        if (t0 === null) t0 = now;
        if (from && now - t0 < 380) {                                 // flash where the comet leaves the star
          const a = 1 - (now - t0) / 380, R = 10 + (now - t0) / 380 * 34;
          const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, R);
          g.addColorStop(0, `rgba(255,246,225,${.9 * a})`); g.addColorStop(1, 'rgba(255,246,225,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, R, 0, 6.283); ctx.fill();
        }
        for (const m of muzzle) {
          m.vx *= .92; m.vy *= .92; m.x += m.vx * dt; m.y += m.vy * dt; m.life -= dt * 1.8;
          if (m.life > 0) { ctx.fillStyle = `rgba(232,189,106,${m.life})`; ctx.fillRect(m.x, m.y, m.s, m.s); }
        }
        if (!impactAt) {
          const k = Math.min(1, (now - t0) / duration), e = Math.pow(k, 1.7);   // accelerating in
          const x = bez(sx, cx, tx, e), y = bez(sy, cy, ty, e);
          trail.push({ x, y }); if (trail.length > 34) trail.shift();
          if (Math.random() < .8) dust.push({ x, y, vx: (Math.random() - .5) * 30, vy: (Math.random() - .5) * 30, a: .7, s: Math.random() * 1.4 + .4 });
          drawTail(ctx, trail); drawHead(ctx, x, y, 1);
          if (k >= 1) {
            impactAt = now;
            const p = trail[Math.max(0, trail.length - 6)];
            const dx = tx - p.x, dy = ty - p.y, m = Math.hypot(dx, dy) || 1;
            for (let i = 0; i < 46; i++) {
              const ang = Math.atan2(dy, dx) + (Math.random() - .5) * 2.6 + (Math.random() < .25 ? Math.PI : 0);
              const sp = 120 + Math.random() * 420;
              sparks.push({ x: tx, y: ty, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1, s: Math.random() * 1.6 + .6, warm: Math.random() < .6 });
            }
            done({ dx: dx / m, dy: dy / m });
          }
        } else {
          const f = (now - impactAt) / 1000;
          if (f < .6) {
            const a = 1 - f / .6, R = 90 + f * 120;
            const g = ctx.createRadialGradient(tx, ty, 0, tx, ty, R);
            g.addColorStop(0, `rgba(255,244,220,${.55 * a})`); g.addColorStop(1, 'rgba(255,244,220,0)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty, R, 0, 6.283); ctx.fill();
            ctx.strokeStyle = `rgba(232,189,106,${.6 * a})`; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(tx, ty, 14 + f * 260, 0, 6.283); ctx.stroke();
          }
          if (trail.length) { trail.shift(); drawTail(ctx, trail); }
        }
        for (const s of sparks) {
          s.vx *= .94; s.vy *= .94; s.vy += 40 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.15;
          if (s.life > 0) { ctx.fillStyle = s.warm ? `rgba(232,189,106,${s.life})` : `rgba(255,255,255,${s.life})`; ctx.fillRect(s.x, s.y, s.s, s.s); }
        }
        for (const d of dust) {
          d.x += d.vx * dt; d.y += d.vy * dt; d.a -= dt * .9;
          if (d.a > 0) { ctx.fillStyle = `rgba(230,225,215,${d.a * .6})`; ctx.fillRect(d.x, d.y, d.s, d.s); }
        }
        return !(impactAt && (now - impactAt) > 1600 && sparks.every(s => s.life <= 0));
      });
    });
  }

  /* A quick burst of sparks at (x, y) */
  function burst(x, y, n = 30) {
    if (reduced() || document.hidden) return;
    const ps = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = 80 + Math.random() * 300;
      ps.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, s: Math.random() * 1.6 + .6, warm: Math.random() < .6 });
    }
    FX.add((ctx, dt) => {
      let alive = false;
      for (const p of ps) {
        p.vx *= .92; p.vy *= .92; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.7;
        if (p.life > 0) { alive = true; ctx.fillStyle = p.warm ? `rgba(232,189,106,${p.life})` : `rgba(255,255,255,${p.life})`; ctx.fillRect(p.x, p.y, p.s, p.s); }
      }
      return alive;
    });
  }

  /* The comet hits the star; the star takes the hit and spins down to a steady cruise */
  function cometStrike(starEl, { delay = 0 } = {}) {
    const body = new StarBody(starEl);
    return new Promise(resolve => setTimeout(async () => {
      if (reduced() || document.hidden) { body.cruise = body.omega = 42; return resolve(body); }
      const r = starEl.getBoundingClientRect();
      const dir = await cometTo(r.left + r.width / 2, r.top + r.height / 2);
      body.hit(dir.dx, dir.dy, 1);
      resolve(body);
    }, delay));
  }

  function drawTail(ctx, tr) {
    for (let i = 1; i < tr.length; i++) {
      const k = i / tr.length;
      ctx.strokeStyle = `rgba(255,236,200,${k * k * .75})`;
      ctx.lineWidth = k * 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(tr[i - 1].x, tr[i - 1].y); ctx.lineTo(tr[i].x, tr[i].y); ctx.stroke();
    }
  }
  function drawHead(ctx, x, y, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, 18);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.25, `rgba(255,236,200,${.8 * a})`); g.addColorStop(1, 'rgba(214,166,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 18, 0, 6.283); ctx.fill();
  }

  /* ---------- background sky: drifting dust + occasional comets (no lines) ---------- */
  function sky() {
    const c = document.getElementById('sky'); if (!c) return;
    const ctx = c.getContext('2d');
    let W, H, dust = [], comets = [], nextComet = performance.now() + 2500, last = performance.now();
    function size() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight;
      c.width = W * dpr; c.height = H * dpr; c.style.width = W + 'px'; c.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(W * H / 6500);
      dust = Array.from({ length: n }, () => ({
        x: Math.random() * W, y: Math.random() * H, z: Math.random(),
        vx: 2 + Math.random() * 5, vy: -1 - Math.random() * 3, ph: Math.random() * 6.28, warm: Math.random() < .22
      }));
    }
    addEventListener('resize', size); size();
    (function frame(now) {
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      const still = reduced();
      ctx.clearRect(0, 0, W, H);
      for (const d of dust) {
        if (!still) {
          d.ph += dt * (0.6 + d.z);
          d.x += (d.vx * (0.3 + d.z) + Math.sin(d.ph) * 3) * dt;
          d.y += (d.vy * (0.3 + d.z)) * dt;
          if (d.x > W + 4) d.x = -4; if (d.y < -4) d.y = H + 4;
        }
        const a = (0.05 + d.z * 0.32) * (0.65 + 0.35 * Math.sin(d.ph * 1.7));
        ctx.fillStyle = d.warm ? `rgba(214,170,100,${a})` : `rgba(220,220,230,${a})`;
        const s = 0.5 + d.z * 1.3;
        ctx.fillRect(d.x, d.y, s, s);
      }
      if (!still && now > nextComet) {
        const fromLeft = Math.random() < .7;
        comets.push({ x: fromLeft ? Math.random() * W * .6 : W * (.4 + Math.random() * .6), y: Math.random() * H * .35,
          vx: (fromLeft ? 1 : -1) * (520 + Math.random() * 380), vy: 180 + Math.random() * 160, life: 1, len: 90 + Math.random() * 110 });
        nextComet = now + 3500 + Math.random() * 6500;
      }
      comets = comets.filter(k => k.life > 0);
      for (const k of comets) {
        k.x += k.vx * dt; k.y += k.vy * dt; k.life -= dt * .9;
        const m = Math.hypot(k.vx, k.vy), ux = k.vx / m, uy = k.vy / m;
        const g = ctx.createLinearGradient(k.x, k.y, k.x - ux * k.len, k.y - uy * k.len);
        g.addColorStop(0, `rgba(255,240,215,${.85 * k.life})`); g.addColorStop(1, 'rgba(255,240,215,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(k.x, k.y); ctx.lineTo(k.x - ux * k.len, k.y - uy * k.len); ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${k.life})`; ctx.beginPath(); ctx.arc(k.x, k.y, 1.3, 0, 6.283); ctx.fill();
      }
      requestAnimationFrame(frame);
    })(last);
  }

  /* ---------- helpers ---------- */
  function runLoader({ bar, pct, label, stages, duration = 2400 }) {
    return new Promise(res => {
      const start = performance.now();
      (function tick(now) {
        const k = Math.min(1, (now - start) / duration), e = 1 - Math.pow(1 - k, 2), v = Math.round(e * 100);
        if (bar) bar.style.width = v + '%';
        if (pct) pct.textContent = v + '%';
        if (label && stages) label.textContent = stages[Math.min(stages.length - 1, Math.floor(e * stages.length))];
        k < 1 ? requestAnimationFrame(tick) : setTimeout(res, 200);
      })(start);
    });
  }
  function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
  function toast(text, ms = 2600) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = text; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms);
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));

  window.RS = { starSVG, wordmark, mountAll, StarBody, cometTo, cometStrike, burst, sky, runLoader, show, toast, wait };
})();
