
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 9 · CINEMÁTICA DE INTRODUCCIÓN (la leyenda en imágenes)
   Sustituye al modal de texto del lore: 6 escenas animadas en canvas propio con narración,
   clic/Espacio avanza, «Saltar» o Esc la omite. dt acotado y requestAnimationFrame.
   El texto original sigue disponible en AV.ui.loreText.
   ===================================================================== */
AV.intro = AV.intro || {};
(function () {
  const G_ = AV.gfx, rr = G_.rr, poly = G_.poly, ribbon = G_.ribbon, TAU = Math.PI * 2;
  const ease = u => u * u * (3 - 2 * u), cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const GRD = 440;

  /* persona sencilla hecha con polígonos y tiras cónicas (sin círculos) */
  function human(c, x, y, s, o) {
    o = o || {}; const d = o.d || 1, t = o.t || 0, hue = o.hue === undefined ? 200 : o.hue, w = o.walk ? Math.sin(t * 8) : 0, bob = o.walk ? Math.abs(Math.sin(t * 8)) * 3 : 0;
    c.save(); c.translate(x, y - bob * s); c.scale(s * d, s); c.fillStyle = 'rgba(0,0,0,.3)'; G_.blob(c, 0, bob + 1, 20, 4, 8, hue, .1); c.fill();
    c.fillStyle = '#22182a'; for (const q of [-1, 1]) { ribbon(c, [[q * 4, -34], [q * 5 + w * q * 6, -16], [q * 5 + w * q * 9, 0]], 8, 6); c.fill(); }
    c.fillStyle = 'hsl(' + hue + ',55%,42%)'; poly(c, [[-11, -66], [11, -66], [14, -32], [-14, -32]]); c.fill(); c.fillStyle = 'rgba(255,255,255,.12)'; poly(c, [[-11, -66], [0, -66], [-2, -32], [-14, -32]]); c.fill();
    c.fillStyle = '#e0b48a'; G_.blob(c, 0, -76, 8.5, 9.5, 8, hue + 1, .06); c.fill(); c.fillStyle = 'hsl(' + (hue + 30) + ',40%,25%)'; poly(c, [[-10, -78], [-6, -88], [6, -88], [10, -78], [4, -82], [-5, -82]]); c.fill();
    const raise = o.arm === undefined ? .2 : o.arm; c.fillStyle = 'hsl(' + hue + ',55%,36%)';
    ribbon(c, [[6, -62], [14 + raise * 6, -52 - raise * 14], [24 + raise * 8, -46 - raise * 34]], 7, 5); c.fill(); c.fillStyle = '#e0b48a'; const hx = 24 + raise * 8, hy = -46 - raise * 34; G_.blob(c, hx, hy, 3.6, 3.6, 6, hue, .1); c.fill();
    ribbon(c, [[-6, -62], [-12, -50], [-14 + w * 3, -40]], 7, 5); c.fillStyle = 'hsl(' + hue + ',55%,32%)'; c.fill();
    if (o.torch) { c.fillStyle = '#5a3a1c'; ribbon(c, [[hx, hy], [hx + 2, hy - 10]], 3.4, 3); c.fill(); G_.flame(c, hx + 2, hy - 8, 4.5, 15 + Math.sin(t * 12) * 3, t, hue, '#ff6a1a', '#ffd05a'); }
    if (o.gun) { c.fillStyle = '#2a2a34'; poly(c, [[hx - 2, hy - 3], [hx + 17, hy - 4], [hx + 17, hy + 1], [hx + 6, hy + 2], [hx + 3, hy + 8], [hx - 1, hy + 7]]); c.fill(); c.fillStyle = '#8a5a2a'; poly(c, [[hx - 2, hy + 1], [hx + 4, hy + 2], [hx + 2, hy + 9], [hx - 2, hy + 8]]); c.fill(); }
    c.restore();
  }
  function skyline(c, t, top, bot, lit, off) {
    const g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, top); g.addColorStop(.75, bot); g.addColorStop(1, '#180c14'); c.fillStyle = g; c.fillRect(0, 0, 960, 640);
    for (let i = 0; i < 9; i++) { const h = 90 + ((i * 37) % 80), x = i * 112 - 10 + (off || 0); c.fillStyle = '#140c18'; poly(c, [[x, GRD], [x, GRD - h], [x + 45, GRD - h - 30 - (i % 3) * 8], [x + 90, GRD - h], [x + 90, GRD]]); c.fill();
      for (let k = 0; k < 3; k++) { c.fillStyle = (i * 3 + k + ((t * 1.5) | 0)) % 4 ? lit : '#140c18'; c.fillRect(x + 14 + k * 24, GRD - h + 22, 12, 16); } }
    c.fillStyle = '#1c1018'; c.fillRect(0, GRD, 960, 200); c.fillStyle = 'rgba(255,255,255,.04)'; c.fillRect(0, GRD, 960, 3);
  }
  function stars(c, t, n) { for (let i = 0; i < n; i++) { const x = rr(i * 3.7) * 960, y = rr(i * 9.1) * 300, a = .4 + .5 * Math.abs(Math.sin(t * 2 + i)); c.globalAlpha = a; G_.spark(c, x, y, 1.4 + rr(i) * 1.4, 0, '#fff6d8'); } c.globalAlpha = 1; }
  function spiderAt(c, x, y, s, o) { c.save(); c.translate(x, y); c.scale(s, s); G_.spider(c, o); c.restore(); }
  function bigText(c, str, x, y, size, col, glow) { c.font = '700 ' + size + 'px Pirata One, Chakra Petch, serif'; c.textAlign = 'center'; c.fillStyle = col; if (glow) { c.shadowColor = glow; c.shadowBlur = 24; } c.fillText(str, x, y); c.shadowBlur = 0; c.textAlign = 'left'; }

  /* ---------------- escenas ---------------- */
  const SC = [
    { dur: 9, text: 'Tras la rebelión de las arañas contra los humanos, el pueblo creyó que lo peor había pasado.',
      draw(c, t) {
        skyline(c, t, '#2a1030', '#8a3a2a', '#ffcf6a');
        const calm = ease(cl((t - 3.5) / 2.5, 0, 1));
        for (let i = 0; i < 4; i++) human(c, 180 + i * 62, GRD + 36 + (i % 2) * 8, 1.25, { d: 1, t: t + i, hue: 20 + i * 55, torch: true, arm: .9 - calm * .75 });
        for (let i = 0; i < 6; i++) { const bx = 560 + i * 62 + calm * 190 + (i % 2) * 20; spiderAt(c, bx, GRD + 30 + (i % 3) * 7, .24, { d: -1, t: t * 4 + i, mv: .3 + (1 - calm) * .3, pal: 'a', seed: i }); }
        c.fillStyle = 'rgba(255,200,120,' + (.08 * (1 - calm)) + ')'; poly(c, [[470, GRD], [520, GRD - 30], [560, GRD - 4], [520, GRD + 20]]); c.fill();
      } },
    { dur: 10, text: 'Pero cada fin de año regresa una amenaza cíclica: el Año Viejo, un monstruo de papel y brasas que secuestraba pobladores.',
      draw(c, t) {
        skyline(c, t, '#05030c', '#1c1030', '#e8b85a'); stars(c, t, 40);
        const up = ease(cl(t / 3.5, 0, 1)), y = 620 - up * 150;
        c.save(); c.globalAlpha = .55 + .45 * up; spiderAt(c, 600, y, 1.35, { d: -1, t: t * 1.3, mv: .25, pal: 'f', eye: '#ff8a2a', seed: 3, tt: t }); c.save(); c.translate(600, y); c.scale(1.35, 1.35); G_.bossDeco(c, { avm: { final: true, arch: 'f' }, form: 2 }, -1); c.restore(); c.restore();
        for (let i = 0; i < 14; i++) { const u = (t * .45 + i * .23) % 1; c.globalAlpha = (1 - u) * .8; G_.spark(c, 470 + rr(i) * 280, 520 - u * 260, 2.2, t + i, i % 2 ? '#ff9a3a' : '#ffd86a'); } c.globalAlpha = 1;
        for (let i = 0; i < 4; i++) human(c, 90 + i * 74 + Math.sin(t * 5 + i) * 4, GRD + 40, 1.2, { d: 1, t: t + i, hue: 40 + i * 70, walk: true, arm: .8 });
        const lift = ease(cl((t - 4) / 4, 0, 1)), hx = 400, hy = GRD + 40 - lift * 300; c.fillStyle = 'rgba(235,240,255,.85)'; ribbon(c, [[hx, -10], [hx + Math.sin(t * 3) * 3, hy / 2], [hx, hy - 70]], 3, 2); c.fill(); human(c, hx, hy, 1.2, { d: 1, t, hue: 330, arm: .9 });
      } },
    { dur: 10, text: 'De su rastro nacieron las arañas periódico, hechas de titulares viejos y cola. Raptan arañas para engrosar su séquito.',
      draw(c, t) {
        skyline(c, t, '#140c1c', '#3a2030', '#c89a4a');
        const conv = ease(cl(t / 4, 0, 1));
        for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + t * (1.2 - conv), R = (1 - conv) * (230 + rr(i) * 90), x = 330 + Math.cos(a) * R, y = 330 + Math.sin(a) * R * .6 - conv * 0; c.globalAlpha = 1 - conv * .85; G_.sheet(c, x, y, 13, a * 2 + t, i * 3); } c.globalAlpha = 1;
        const born = ease(cl((t - 3.2) / 1.5, 0, 1)); const px = 330 + cl(t - 4.7, 0, 9) * 62;
        c.save(); c.globalAlpha = born; spiderAt(c, px, GRD + 34, .5, { d: 1, t: t * 7, mv: .8, pal: 'paper', seed: 1, tt: t }); c.restore();
        if (t > 5) { const lx = px - 74; c.fillStyle = 'rgba(235,240,255,.85)'; ribbon(c, [[px - 28, GRD + 18], [px - 52, GRD + 22], [lx + 14, GRD + 26]], 3, 2.4); c.fill();
          c.fillStyle = 'rgba(225,230,245,.9)'; G_.blob(c, lx, GRD + 24, 15, 11, 10, 4.4, .12); c.fill(); spiderAt(c, lx, GRD + 28, .14, { d: -1, t: t * 9, mv: 1, pal: 'a', seed: 2 }); }
        if (t > 5.5) { c.font = '700 14px Chakra Petch,sans-serif'; c.fillStyle = '#ffd36a'; c.fillText('¡Una araña raptada!', px - 120, GRD - 24); }
      } },
    { dur: 8, text: 'Humanos y arañas firmaron una tregua temporal: nadie quiere ver arder otra noche.',
      draw(c, t) {
        skyline(c, t, '#3a2a58', '#e0904a', '#fff0b0');
        const g = c.createLinearGradient(0, 0, 0, 440); g.addColorStop(0, 'rgba(255,236,170,.28)'); g.addColorStop(1, 'rgba(255,236,170,0)'); c.fillStyle = g; for (let i = 0; i < 4; i++) poly(c, [[300 + i * 120, 0], [360 + i * 120, 0], [480 + i * 90, 440], [340 + i * 90, 440]]), c.fill();
        const m = ease(cl(t / 2.5, 0, 1)); human(c, 330 + m * 20, GRD + 44, 1.7, { d: 1, t, hue: 20, arm: .55 }); spiderAt(c, 700 - m * 40, GRD + 44, .62, { d: -1, t: t * 1.2, mv: .1, pal: 'a', seed: 4, tt: t });
        c.save(); c.translate(500, GRD - 90 + Math.sin(t * 2) * 3); c.rotate(-.04); G_.sheet(c, 0, 0, 52, 0, 11); c.font = '700 22px Pirata One, serif'; c.textAlign = 'center'; c.fillStyle = '#3a2a18'; c.fillText('TREGUA', 0, 6); c.restore();
      } },
    { dur: 10, text: 'Los humanos aportan armas de fuego, porque solo el fuego causa daño efectivo. Hielo, ácido y roca hacen un daño mínimo.',
      draw(c, t) {
        skyline(c, t, '#0c0814', '#2a1a2a', '#c89a4a');
        human(c, 200, GRD + 44, 1.7, { d: 1, t, hue: 15, arm: .5, gun: true });
        const burn = ease(cl((t - 4.8) / 4, 0, 1));
        spiderAt(c, 720, GRD + 40, .55, { d: -1, t: t * 1.5, mv: .2, pal: 'paper', burn: burn * .85, hurt: t > 4.6 && t < 5.2 ? .5 : 0, seed: 2, tt: t });
        const shots = [['snow', 0], ['acid', 1.2], ['stone', 2.4]];
        for (const [k, t0] of shots) { const u = (t - t0) / 1.1; if (u < 0 || u > 1.6) continue; const bounce = u > 1; const x = bounce ? 560 - (u - 1) * 120 : 260 + u * 300, y = bounce ? GRD - 60 - Math.sin((u - 1) * 3) * 50 + (u - 1) * 60 : GRD - 60; c.save(); G_.elemShape(c, k, x, y, 11, t); c.restore();
          if (bounce) { c.font = '700 14px Chakra Petch,sans-serif'; c.fillStyle = 'rgba(255,255,255,' + (1.6 - u) + ')'; c.fillText('daño mínimo', 530, GRD - 130 - (u - 1) * 30); } }
        const fu = (t - 3.8) / .9; if (fu > 0 && fu < 1) { const x = 260 + fu * 360; c.save(); c.globalCompositeOperation = 'lighter'; c.shadowColor = '#ff9a3a'; c.shadowBlur = 18; c.translate(x, GRD - 60); c.rotate(-Math.PI / 2); G_.flame(c, 0, 9, 9, 34, t, 1); c.restore(); }
        if (t > 4.7) for (let i = 0; i < 6; i++) { const u = (t * 1.1 + i * .17) % 1; c.globalAlpha = 1 - u; G_.flame(c, 690 + i * 14 - 28, GRD - 40 - u * 30, 8, 30 + 30 * burn, t, i, '#ff6a1a', '#ffd05a'); } c.globalAlpha = 1;
        if (t > 5) { c.font = '700 18px Chakra Petch,sans-serif'; c.fillStyle = '#ffd36a'; c.textAlign = 'center'; c.fillText('¡Solo el fuego daña de verdad!', 480, 150); c.textAlign = 'left'; }
      } },
    { dur: 12, text: 'Cuidado con el látigo rompe-escudos. Las oleadas llegan desde arriba y en manada por el frente: tres calles, tres jefes… y al final, el Año Viejo en persona.',
      draw(c, t) {
        skyline(c, t, '#14080c', '#4a1818', '#ff9a4a');
        if (t < 6) {
          spiderAt(c, 700, GRD + 40, .6, { d: -1, t: t * 1.5, mv: .2, pal: 'c', whip: false, seed: 5, tt: t });
          const w = cl((t - 1.2) / 1.2, 0, 1), sh = cl((t - 3) / 1, 0, 1);
          human(c, 250, GRD + 44, 1.6, { d: 1, t, hue: 200, arm: .3 });
          if (sh < 1) { c.fillStyle = 'rgba(120,200,255,' + (.3 * (1 - sh)) + ')'; poly(c, [[290, GRD - 130], [330, GRD - 90], [330, GRD - 30], [290, GRD + 4], [262, GRD - 30], [262, GRD - 90]]); c.fill(); }
          if (t > 1.2 && t < 3.6) { const sw = ease(cl((t - 2.2) / .8, 0, 1)); c.save(); c.fillStyle = 'rgba(255,196,60,' + (.28 * (1 - sw * .6)) + ')'; poly(c, [[620, GRD - 6], [450, GRD - 160 + sw * 80], [290, GRD - 4], [450, GRD - 70], [620, GRD - 6]]); c.fill(); c.restore(); const pts = G_.cub([660, GRD - 70], [600 - sw * 60, GRD - 190], [420 - sw * 80, GRD - 130 + sw * 60], [300 + sw * 10 - w * 10, GRD - 16 + (1 - sw) * -100], 16); c.shadowColor = '#ffb02a'; c.shadowBlur = 14; c.fillStyle = '#efe0b0'; ribbon(c, pts, 10, 2.5); c.fill(); c.shadowBlur = 0; }
          if (t > 3.2 && t < 4.8) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, u = t - 3.2; c.fillStyle = 'rgba(160,220,255,' + (1 - u / 1.6) + ')'; poly(c, [[298 + Math.cos(a) * u * 60, GRD - 60 + Math.sin(a) * u * 60], [304 + Math.cos(a) * u * 60, GRD - 52 + Math.sin(a) * u * 60], [296 + Math.cos(a) * u * 60, GRD - 50 + Math.sin(a) * u * 60]]); c.fill(); }
          if (t > 3.4) { c.font = '700 17px Chakra Petch,sans-serif'; c.fillStyle = '#ff9a8a'; c.textAlign = 'center'; c.fillText('¡Látigo rompe-escudos!', 480, 140); c.textAlign = 'left'; }
        } else {
          for (let i = 0; i < 5; i++) { const x = 130 + i * 170, dy = ease(cl((t - 6 - i * .3) / 1.4, 0, 1)) * (GRD - 150 + (i % 2) * 40); c.fillStyle = 'rgba(240,244,255,.8)'; ribbon(c, [[x, -10], [x, dy / 2]], 2.4, 2); c.fill(); spiderAt(c, x, dy + 40, .14, { d: 1, t: t * 6 + i, mv: .6, pal: i % 2 ? 'paper' : 'a', seed: i }); }
          for (let i = 0; i < 7; i++) { const x = 1040 - ((t - 6.5) * 120 + i * 90) % 1100; spiderAt(c, x, GRD + 36 + (i % 3) * 8, .27, { d: -1, t: t * 7 + i, mv: 1, pal: i % 3 ? 'paper' : 'a', seed: i }); }
          human(c, 170, GRD + 44, 1.5, { d: 1, t, hue: 200, arm: .5, gun: true });
          const k = ease(cl((t - 9) / 1.5, 0, 1)); c.fillStyle = 'rgba(6,3,10,' + (.55 * k) + ')'; c.fillRect(0, 0, 960, 540);
          c.globalAlpha = k; for (let i = 0; i < 9; i++) G_.flame(c, 300 + i * 45, 330, 14, 40 + 18 * Math.sin(t * 6 + i), t, i, '#ff6a1a', '#ffd05a'); c.globalAlpha = k; bigText(c, 'La Llegada del Año Viejo', 480, 300, 60, '#ffe9a8', '#ff9a3a'); bigText(c, '✦  Evento del Arcade  ✦', 480, 346, 20, '#ffb060'); c.globalAlpha = 1;
        }
      } }
  ];

  Object.assign(AV.intro, {
    S: null,
    start(cb) {
      if (AV.intro.S) return;
      const el = document.createElement('div'); el.id = 'avintro'; el.style.cssText = 'position:fixed;inset:0;z-index:10060;background:#05030a;display:flex;align-items:center;justify-content:center';
      const cv = document.createElement('canvas'); cv.width = 960; cv.height = 540; cv.style.cssText = 'max-width:100%;max-height:100%;aspect-ratio:16/9;width:100%;object-fit:contain';
      const sk = document.createElement('button'); sk.className = 'btn'; sk.textContent = 'Saltar ▶'; sk.style.cssText = 'position:absolute;right:12px;top:12px;z-index:2';
      el.append(cv, sk); document.body.appendChild(el);
      const S = AV.intro.S = { el, cv, c: cv.getContext('2d'), i: 0, t: 0, last: performance.now(), raf: 0, cb, done: false, full: false };
      cv.onclick = () => AV.intro.next(); sk.onclick = e => { e.stopPropagation(); AV.intro.end(); };
      S.key = e => { if (e.key === 'Escape') AV.intro.end(); else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); AV.intro.next(); } };
      addEventListener('keydown', S.key); try { SFX.roar && SFX.roar(); } catch (e) { }
      S.raf = requestAnimationFrame(AV.intro.loop);
    },
    next() { const S = AV.intro.S; if (!S) return; const sc = SC[S.i]; if (!S.full && S.t < sc.text.length / 38) { S.t = sc.text.length / 38 + .05; S.full = true; return; } AV.intro.go(S.i + 1); },
    go(i) { const S = AV.intro.S; if (!S) return; if (i >= SC.length) return AV.intro.end(); S.i = i; S.t = 0; S.full = false; },
    loop(ts) {
      const S = AV.intro.S; if (!S || S.done) return; const dt = Math.min(.05, (ts - S.last) / 1000); S.last = ts; S.t += dt;
      if (S.t > SC[S.i].dur) AV.intro.go(S.i + 1); if (!AV.intro.S) return;
      AV.intro.draw(S); S.raf = requestAnimationFrame(AV.intro.loop);
    },
    draw(S) {
      const c = S.c, sc = SC[S.i], t = S.t; c.save(); c.clearRect(0, 0, 960, 540); try { c.save(); c.translate(0, -80); sc.draw(c, t); c.restore(); } catch (e) { if (!AV.intro.err) { AV.intro.err = 1; console.error('[AV:intro]', e); } }
      c.fillStyle = '#000'; c.fillRect(0, 0, 960, 36); c.fillRect(0, 504, 960, 36);
      const n = Math.min(sc.text.length, Math.floor(t * 38)), full = n >= sc.text.length; c.font = '20px Chakra Petch, sans-serif';
      const words = sc.text.slice(0, n).split(' '), lines = []; let ln = ''; for (const w of words) { if (c.measureText(ln + w).width > 820) { lines.push(ln); ln = ''; } ln += w + ' '; } lines.push(ln);
      const bh = 30 + lines.length * 26, by = 504 - bh - 8; c.fillStyle = 'rgba(8,6,14,.82)'; poly(c, [[60, by], [900, by], [900, by + bh], [60, by + bh]]); c.fill(); c.fillStyle = '#ffb060'; c.fillRect(60, by, 5, bh);
      c.fillStyle = '#efe6d6'; lines.forEach((l, i) => c.fillText(l, 84, by + 30 + i * 26)); if (full) { c.fillStyle = '#9a93ab'; c.font = '12px Chakra Petch, sans-serif'; c.fillText('Clic o Espacio · ' + (S.i + 1) + '/' + SC.length, 760, by + bh - 8); }
      const f = Math.min(1, t / .6, (sc.dur - t) / .6); if (f < 1) { c.fillStyle = 'rgba(0,0,0,' + (1 - Math.max(0, f)) + ')'; c.fillRect(0, 0, 960, 540); }
      c.restore();
    },
    end() { const S = AV.intro.S; if (!S) return; S.done = true; cancelAnimationFrame(S.raf); removeEventListener('keydown', S.key); S.el.remove(); AV.intro.S = null; AV.st.root().loreSeen = true; AV.st.save(); try { S.cb && S.cb(); } catch (e) { console.error(e); } }
  });

  /* el lore del evento ahora es la cinemática; el texto original queda como respaldo */
  AV.ui.loreText = AV.ui.lore;
  AV.ui.lore = function (cb) { AV.intro.start(cb || (() => AV.ui.openMenu(AV.ui.back))); };
})();

