(() => {
  const sections = Array.from(document.querySelectorAll('.page'));
  const pager = document.getElementById('pager');
  const sweep = document.getElementById('sweep');
  const wipe = document.getElementById('wipe');
  const flash = document.getElementById('flash');

  // ---------- helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const now = () => (window.performance ? performance.now() : Date.now());

  function triggerFx({ wipeOn = true, flashOn = true, sweepOn = true } = {}) {
    // restart CSS animations (safe + simple)
    if (sweepOn && sweep) {
      sweep.classList.remove('isOn'); void sweep.offsetWidth; sweep.classList.add('isOn');
      window.setTimeout(() => sweep.classList.remove('isOn'), 900);
    }
    if (wipeOn && wipe) {
      wipe.classList.remove('isOn'); void wipe.offsetWidth; wipe.classList.add('isOn');
      window.setTimeout(() => wipe.classList.remove('isOn'), 900);
    }
    if (flashOn && flash) {
      flash.classList.remove('isOn'); void flash.offsetWidth; flash.classList.add('isOn');
      window.setTimeout(() => flash.classList.remove('isOn'), 260);
    }
  }

  function buildPager() {
    if (!pager) return;
    pager.innerHTML = '';
    sections.forEach((sec) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'pagerDot';
      dot.title = sec.getAttribute('data-title') || sec.id;
      dot.addEventListener('click', () => {
        triggerFx();
        sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        // burst ripple from center (handled by fx canvas)
        window.__waterFxBurst && window.__waterFxBurst(window.innerWidth * 0.5, window.innerHeight * 0.45, 1.2);
      });
      pager.appendChild(dot);
    });
  }

  function setActive(id) {
    document.querySelectorAll('.nav__btn').forEach((btn) => {
      btn.classList.toggle('isActive', btn.getAttribute('data-goto') === id);
    });
    if (!pager) return;
    const idx = sections.findIndex((s) => s.id === id);
    Array.from(pager.querySelectorAll('.pagerDot')).forEach((d, i) => d.classList.toggle('isActive', i === idx));
  }

  function bindGoto() {
    document.querySelectorAll('[data-goto]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const target = el.getAttribute('data-goto');
        const sec = document.getElementById(target);
        if (!sec) return;
        triggerFx();
        sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.__waterFxBurst && window.__waterFxBurst(window.innerWidth * 0.5, window.innerHeight * 0.45, 1.0);
      });
    });
  }

  // ---------- active section tracking ----------
  let activeId = sections[0] ? sections[0].id : 'home';
  let lastFxAt = 0;

  const io = new IntersectionObserver((entries) => {
    // pick the most visible entry
    const visible = entries
      .filter((e) => e.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;

    const id = visible.target.id;
    if (!id || id === activeId) return;

    activeId = id;
    setActive(activeId);

    // subtle FX on section change (rate-limited)
    const t = now();
    if (t - lastFxAt > 900) {
      triggerFx({ flashOn: false, wipeOn: true, sweepOn: true });
      lastFxAt = t;
      window.__waterFxBurst && window.__waterFxBurst(window.innerWidth * 0.5, window.innerHeight * 0.45, 0.7);
    }
  }, { threshold: [0.35, 0.55, 0.7] });

  sections.forEach((s) => io.observe(s));

  // ---------- background wash hue (blue-green, continuous with scroll) ----------
  let rafId = null;
  function tickWash() {
    const docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    const maxScroll = Math.max(1, docH - window.innerHeight);
    const p = clamp(window.scrollY / maxScroll, 0, 1);
    // keep it in a pleasant blue->green band
    const hue = 175 + 45 * p; // 175..220
    document.documentElement.style.setProperty('--washHue', hue.toFixed(2));
    rafId = window.requestAnimationFrame(tickWash);
  }
  rafId = window.requestAnimationFrame(tickWash);

  // ---------- water ripple + glint + crystal tail (canvas) ----------
  const canvas = document.getElementById('dust');
  const ctx = canvas ? canvas.getContext('2d') : null;
  const DPR = Math.min(2, window.devicePixelRatio || 1);

  let cw = 0, ch = 0;
  function resizeCanvas() {
    if (!canvas || !ctx) return;
    cw = Math.floor(window.innerWidth);
    ch = Math.floor(window.innerHeight);
    canvas.width = Math.floor(cw * DPR);
    canvas.height = Math.floor(ch * DPR);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const ripples = [];
  const trail = [];
  const clickFlares = [];
  const maxTrail = 90;
  let glintBoost = 0;

  let mx = cw * 0.5, my = ch * 0.5;
  let lastMoveAt = 0;

  function addRipple(x, y, strength = 1.0) {
    ripples.push({
      x, y,
      r: 8,
      vr: 2.2 + strength * 1.2,
      a: 0.16 + strength * 0.10,
      w: 0.7 + strength * 0.5,
      born: now()
    });
    if (ripples.length > 16) ripples.shift();
  }

  function addTrailPoint(x, y, strength = 1.0) {
    trail.push({
      x, y,
      a: 0.26 + strength * 0.10,
      born: now(),
      life: 520 + strength * 240
    });
    while (trail.length > maxTrail) trail.shift();
  }

  function burst(x, y, strength = 1.2) {
    // dazzling click flare + a single tight ring (no exaggerated waves)
    addRipple(x, y, 0.55 * strength);
    clickFlares.push({ x, y, born: now(), life: 420, intensity: 1.0 * strength });
    if (clickFlares.length > 8) clickFlares.shift();
    glintBoost = Math.max(glintBoost, 1.05 * strength);
  }

  // expose for nav clicks
  window.__waterFxBurst = burst;

  window.addEventListener('mousemove', (e) => {
    mx = e.clientX; my = e.clientY;
    addTrailPoint(mx, my, 1.0);

    const t = now();
    if (t - lastMoveAt > 180) {
      addRipple(mx, my, 0.22);
      lastMoveAt = t;
    }
  }, { passive: true });

  window.addEventListener('mousedown', (e) => {
    burst(e.clientX, e.clientY, 1.35);
    triggerFx();
  }, { passive: true });

  function drawGlint(x, y) {
    const b = glintBoost;
    const R = 58 + b * 42;
    const a0 = 0.14 + b * 0.22;
    const a1 = 0.06 + b * 0.10;

    const g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, `rgba(255,255,255,${a0})`);
    g.addColorStop(0.28, `rgba(255,255,255,${a1})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.fill();
  }

  function frame() {
    if (!ctx) return;

    // clear (transparent; does not dim UI)
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, cw, ch);

    // decay click glint boost
    glintBoost *= 0.92;
    if (glintBoost < 0.01) glintBoost = 0;

    ctx.globalCompositeOperation = 'screen';

    // trail (screen blend crystal feel)
    for (let i = trail.length - 1; i >= 0; i--) {
      const p = trail[i];
      const age = now() - p.born;
      const k = 1 - Math.min(1, age / p.life);
      if (k <= 0) { trail.splice(i, 1); continue; }

      const r = 2.2 + (1 - k) * 3.8;
      const gg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 18);
      gg.addColorStop(0, `rgba(255,255,255,${p.a * k})`);
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 18, 0, Math.PI * 2);
      ctx.fill();

      // tiny spark
      ctx.fillStyle = `rgba(255,255,255,${0.10 * k})`;
      ctx.beginPath();
      ctx.arc(p.x + (i % 3 - 1) * 0.6, p.y + (i % 2 - 1) * 0.6, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.r += r.vr;
      r.vr *= 0.985;
      r.a *= 0.975;

      const a = r.a;
      if (a < 0.02 || r.r > Math.max(cw, ch) * 1.2) {
        ripples.splice(i, 1);
        continue;
      }

      // ring gradient
      ctx.lineWidth = r.w;
      const rg = ctx.createRadialGradient(r.x, r.y, Math.max(0, r.r - 18), r.x, r.y, r.r + 18);
      rg.addColorStop(0, `rgba(255,255,255,0)`);
      rg.addColorStop(0.48, `rgba(255,255,255,${a * 0.25})`);
      rg.addColorStop(0.54, `rgba(255,255,255,${a})`);
      rg.addColorStop(0.62, `rgba(255,255,255,${a * 0.18})`);
      rg.addColorStop(1, `rgba(255,255,255,0)`);
      ctx.strokeStyle = rg;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // click flare (dazzling, additive; no dimming)
    for (let i = clickFlares.length - 1; i >= 0; i--) {
      const f = clickFlares[i];
      const age = now() - f.born;
      const k = 1 - Math.min(1, age / f.life);
      if (k <= 0) { clickFlares.splice(i, 1); continue; }

      const rad = 38 + (1 - k) * 220;
      const gg = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
      gg.addColorStop(0, `rgba(255,255,255,${0.34 * k * f.intensity})`);
      gg.addColorStop(0.16, `rgba(255,255,255,${0.16 * k * f.intensity})`);
      gg.addColorStop(0.55, `rgba(255,255,255,${0.06 * k * f.intensity})`);
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
      ctx.fill();

      // subtle rays
      ctx.strokeStyle = `rgba(255,255,255,${0.10 * k * f.intensity})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
        const rr = rad * 0.85;
        ctx.moveTo(f.x + Math.cos(a) * rr * 0.22, f.y + Math.sin(a) * rr * 0.22);
        ctx.lineTo(f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr);
      }
      ctx.stroke();
    }

    // center glint
    drawGlint(mx, my);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);


  // ---------- music (click to play/pause) ----------
  const bgm = document.getElementById('bgm');
  const musicBtn = document.getElementById('musicBtn');
  if (bgm && musicBtn) {
    bgm.volume = 0.55;
    const sync = () => {
      const on = !bgm.paused;
      musicBtn.classList.toggle('isOn', on);
      musicBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
      musicBtn.textContent = on ? 'music on' : 'music';
    };
    sync();

    musicBtn.addEventListener('click', async () => {
      try{
        if (bgm.paused) {
          await bgm.play();
          triggerFx({ wipeOn: false, flashOn: true, sweepOn: true });
          window.__waterFxBurst && window.__waterFxBurst(window.innerWidth * 0.5, window.innerHeight * 0.45, 1.05);
        } else {
          bgm.pause();
        }
      } catch(err){
        // autoplay blocked until user gesture; this button is the gesture so it should usually work
      }
      sync();
    });
  }

  // init
  buildPager();
  bindGoto();
  setActive(activeId);

  // show a tiny initial ripple so users know it's alive
  window.setTimeout(() => burst(window.innerWidth * 0.5, window.innerHeight * 0.45, 0.9), 200);
})();