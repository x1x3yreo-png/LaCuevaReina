
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 8 · JEFES, ARAÑAS Y ATAQUES REALISTAS
   Sustituye el dibujo de los jefes y arañas periódico por el de av-7 y cambia las señales de aviso:
   zonas rellenas con degradado, llamas, cristales, gotas, rocas, rayos rellenos y polvo (sin aros ni rectas).
   ===================================================================== */
(function () {
  const G_ = AV.gfx, TAU = Math.PI * 2, rr = G_.rr, poly = G_.poly, ribbon = G_.ribbon;
  const inAv = () => !!(CAMP.on && AV.st.cur());
  const palOf = b => b.avm.final ? 'f' : b.avm.arch;

  /* zona de ataque rellena con degradado y borde dentado (sin contorno) */
  function zone(x0, dir, len, hgt, rgb, a) {
    const g = ctx.createLinearGradient(x0, 0, x0 + dir * len, 0); g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, GY); const n = 7;
    for (let i = 0; i <= n; i++) { const u = i / n; ctx.lineTo(x0 + dir * len * u, GY - hgt * (1 - u * .6) * (i % 2 ? .78 : 1)); }
    ctx.lineTo(x0 + dir * len, GY); ctx.closePath(); ctx.fill();
  }
  function crescent(x0, dir, len, rgb, a) {
    const g = ctx.createLinearGradient(x0, 0, x0 + dir * len, 0); g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0, GY - 8); ctx.quadraticCurveTo(x0 + dir * len * .5, GY - 190, x0 + dir * len, GY - 2); ctx.quadraticCurveTo(x0 + dir * len * .5, GY - 92, x0, GY - 8); ctx.closePath(); ctx.fill();
  }
  function whipRibbon(pts, hot) {
    ctx.save(); ctx.shadowColor = hot ? '#ffffff' : '#ffb02a'; ctx.shadowBlur = hot ? 18 : 12; ctx.fillStyle = hot ? '#fffaf0' : '#efe0b0'; ribbon(ctx, pts, 11, 2.5); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(70,56,30,.5)'; ribbon(ctx, pts.map(p => [p[0], p[1] + 2.6]), 4, 1); ctx.fill();
    const e = pts[pts.length - 1]; ctx.fillStyle = hot ? '#fffaf0' : '#efe0b0'; for (let i = -1; i <= 1; i++) { poly(ctx, [[e[0], e[1]], [e[0] + 8 + i * 4, e[1] - 6 + i * 6], [e[0] + 18, e[1] + i * 8]]); ctx.fill(); } ctx.restore();
  }

  /* ---------- telegrafías de jefe (coordenadas de pantalla) ---------- */
  function bossTele(b, x, d) {
    if (!(b.st === 'tele' || b.st === 'act')) return;
    const pulse = .26 + .2 * Math.sin(G.t * 18), mx = x + d * b.w * .38, my = GY - b.yo - b.h * .6, pr = Math.min(1, 1 - b.t / (b.tele0 || 1)), tele = b.st === 'tele', s = b.w / 200;
    ctx.save();
    if (b.atk === 'whip') {
      const x0 = x + d * b.w * .4;
      crescent(x0, d, 440, tele ? '255,196,60' : '255,255,255', tele ? pulse : .5);
      const sh = GY - b.yo;
      if (tele) { const up = Math.min(1, pr * 1.4); whipRibbon(G_.cub([x - d * b.w * .35, sh - 78 * s * 1.6], [x - d * (60 + 90 * up), sh - 150 - 90 * up], [x + d * 30, sh - 190 - 70 * up], [x + d * (80 + up * 90), sh - 150 - up * 30], 18), false); }
      else whipRibbon(G_.cub([x0 - d * 10, sh - 100], [x0 + d * 160, sh - 200], [x0 + d * 320, sh - 130], [x0 + d * 440, GY - 6], 18), true);
    } else if (b.atk === 'elem' && tele) { const k = AV.combat.ELEM[((b.elemI || 0) + 1) % 4]; ctx.save(); ctx.shadowColor = AV.combat.ELEM_COL[k]; ctx.shadowBlur = 18; G_.elemShape(ctx, k, mx, my, 7 + 15 * pr, G.t); ctx.restore(); }
    else if (b.atk === 'fireb' && tele) { ctx.save(); ctx.shadowColor = '#ff7a20'; ctx.shadowBlur = 16; G_.flame(ctx, mx, my + 14 * (.4 + pr), 8 + 10 * pr, 22 + 26 * pr, G.t, 3, '#ff6a1a', '#ffd05a'); ctx.restore(); }
    else if (b.atk === 'rain' && tele) { for (let i = 0; i < 9; i++) { const rx = sx(P.x + 14 + (i - 4) * 90); ctx.fillStyle = 'rgba(0,0,0,' + (.16 + pulse * .45) + ')'; G_.blob(ctx, rx, GY + 2, 26, 6, 8, i * 3.3 + Math.floor(G.t * 4), .22); ctx.fill(); }
      for (let i = 0; i < 14; i++) { const u = (G.t * 1.6 + i * .31) % 1; ctx.fillStyle = 'rgba(235,225,190,' + (.5 * (1 - u)) + ')'; poly(ctx, [[(i * 71) % W, u * 120], [(i * 71) % W + 4, u * 120 + 2], [(i * 71) % W + 2, u * 120 + 6]]); ctx.fill(); } }
    else if (b.atk === 'charge' && tele) zone(d > 0 ? x : x, d, 700, 80, '255,60,80', pulse);
    else if (b.atk === 'legs' && tele) zone(x + d * b.w * .2, d, b.w * 1.1, 70, '255,50,40', pulse + .06);
    else if (b.atk === 'leap' && tele) { ctx.fillStyle = 'rgba(255,60,80,' + (pulse + .1) + ')'; G_.blob(ctx, sx(P.x + 14), GY + 2, 90, 11, 10, Math.floor(G.t * 5), .2); ctx.fill(); }
    else if (b.atk === 'web' && tele) { zone(x, d, 640, 70, '230,236,255', pulse); for (let q = 1; q < 6; q++) { ctx.fillStyle = 'rgba(235,240,255,' + (pulse + .15) + ')'; G_.blob(ctx, x + d * q * 106, GY - 6, 16, 5, 8, q * 2.1, .35); ctx.fill(); } }
    else if (b.atk === 'ceil' && b.st === 'act') { const k = b.ph === 2 ? 1 : .5, sxp = sx(b.ph === 0 ? b.x : (b.shX || b.x)); ctx.fillStyle = 'rgba(0,0,0,' + (.3 + .3 * k) + ')'; G_.blob(ctx, sxp, GY + 2, 90 * k + 30, 12, 12, 4.4, .18); ctx.fill(); }
    ctx.restore();
  }

  /* ---------- jefe completo ---------- */
  G_.drawBoss = function (b) {
    if (!b.alive && b.st !== 'dying') return;
    const m = b.avm, x = sx(b.x), y = GY - b.yo, d = b.dir || 1, T = b.d, kd = b.st === 'dying' ? 1 - Math.max(0, b.t) / 2.6 : 0, s = b.w / 200, pal = palOf(b);
    let al = 1; if (T.invis) al = b.reveal > 0 ? 1 : (b.flash > 0 ? .5 : .13 + .05 * Math.sin(G.t * 3 + b.x * .01)); else if (b.atk === 'ceil' && b.st === 'act' && b.yo > 60) al = 0;
    for (const g of (b.ghosts || [])) { ctx.save(); ctx.globalAlpha = g.t * .5; ctx.translate(sx(g.x), GY); ctx.scale(s, s); G_.spider(ctx, { d, t: G.t * 3, mv: 1, pal, seed: 1 }); ctx.restore(); }
    bossTele(b, x, d);
    const po = bossPose(b);
    if (al > .25) { ctx.save(); ctx.globalAlpha = .3 * al * (1 - Math.min(.7, b.yo / 500)); ctx.fillStyle = '#000'; G_.blob(ctx, x, GY + 3, b.w * .66 * (1 - Math.min(.5, b.yo / 600)), 9, 14, 7.7, .12); ctx.fill(); ctx.restore(); }
    ctx.save(); ctx.globalAlpha = al; ctx.translate(x + po.shk, y); ctx.rotate(po.lean); ctx.scale(po.sx, po.sy); if (b.flash > 0) ctx.globalAlpha = al * .85;
    if (kd > 0) { const sc = 1 + .5 * kd + Math.sin(b.anim * 3) * .02 * (1 + kd * 3); ctx.scale(sc, sc); }
    ctx.scale(s, s);
    const eye = m.final ? (b.form >= 2 ? '#ff8a2a' : '#ffb04a') : undefined;
    G_.spider(ctx, { d, t: po.gp, mv: po.mv, hurt: b.flash > 0 ? Math.min(.6, b.flash * 6) : 0, pal, eye, seed: (b.x | 0) % 7, tt: G.t, hat: false });
    G_.bossDeco(ctx, b, d);
    ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    /* promesa: aura verde suave + volutas y destellos en cruz (indicador de que puedes interrumpir) */
    if (b.regenT > 0 || (b.st === 'tele' && b.atk === 'promise')) {
      const tele = b.st === 'tele', a = tele ? .35 + .3 * Math.sin(G.t * 14) : .5 + .2 * Math.sin(G.t * 9);
      const gr = ctx.createRadialGradient(0, -80, 10, 0, -80, 190); gr.addColorStop(0, 'rgba(125,255,154,' + a * .45 + ')'); gr.addColorStop(1, 'rgba(125,255,154,0)'); ctx.fillStyle = gr; ctx.fillRect(-210, -280, 420, 330);
      for (let i = 0; i < 14; i++) { const u = (G.t * .8 + i * .21) % 1, px = Math.sin(i * 7.1) * 120, py = -10 - u * 170; ctx.globalAlpha = (1 - u) * .9; G_.flame(ctx, px, py + 14, 5, 26, G.t, i, '#4fd86a', '#c8ffd4'); if (i % 3 === 0) { ctx.fillStyle = '#e8ffee'; poly(ctx, [[px - 8, py - 22], [px - 2, py - 24], [px, py - 30], [px + 2, py - 24], [px + 8, py - 22], [px + 2, py - 20], [px, py - 14], [px - 2, py - 20]]); ctx.fill(); } }
      ctx.globalAlpha = 1;
    }
    /* escudo: cúpula facetada */
    const sh = b.avShield;
    if (sh) { const r = sh.hp / sh.max, n = 12, pts = []; for (let i = 0; i <= n; i++) { const an = Math.PI + i / n * Math.PI, k = i % 2 ? .93 : 1; pts.push([Math.cos(an) * 156 * k, -40 + Math.sin(an) * 118 * k]); }
      const cen = [0, -34];
      for (let i = 0; i < n; i++) { if (!sh.on && i % 2) continue; const al2 = sh.on ? (.07 + .12 * r) * (i % 2 ? 1.4 : 1) : .06 + .1 * Math.abs(Math.sin(G.t * 12 + i)); ctx.fillStyle = 'rgba(190,130,255,' + al2 + ')'; poly(ctx, [cen, pts[i], pts[i + 1]]); ctx.fill(); }
      if (sh.on) { ctx.fillStyle = 'rgba(224,190,255,' + (.18 + .3 * r) + ')'; for (let i = 0; i < n; i += 2) { poly(ctx, [pts[i], pts[i + 1], [pts[i + 1][0] * .94, pts[i + 1][1] * .94 - 3]]); ctx.fill(); } } }
    ctx.restore();
  };
  (function () {
    const _db = cDrawBoss;
    cDrawBoss = function (b) { if (b && b.avm) return G_.drawBoss(b); return _db.apply(this, arguments); };
  })();

  /* ---------- arañas periódico (enemigos) ---------- */
  AV.draw.paper = function (e) {
    const T = e.T, x = sx(e.x + e.w / 2); if (x < -140 || x > W + 140) return;
    const d = e.dir || 1, s = e.w / 190, hurt = e.hurt > 0, frz = e.frozen > 0, id = (e.home | 0) % 7;
    ctx.save(); ctx.translate(x, e.y + e.h); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,.28)'; G_.blob(ctx, 0, 2, 130, 12, 12, id, .15); ctx.fill();
    G_.spider(ctx, { d, t: (e.anim || 0), mv: .8, hurt: hurt ? .55 : 0, pal: 'paper', whip: !!T.whip, whUp: e.whT > 0 ? Math.min(1, (.75 - e.whT) / .5) : 0, eye: T.whip ? '#ffd24a' : '#ff5a2a', seed: id, tt: G.t });
    if (e.slowT > 0) { ctx.fillStyle = 'rgba(120,200,255,.25)'; ctx.fillRect(-200, -160, 400, 170); }
    if (frz) { ctx.fillStyle = 'rgba(190,235,255,.4)'; ctx.fillRect(-200, -160, 400, 170); for (let i = 0; i < 4; i++) G_.crystal(ctx, -90 + i * 60, -70 - (i % 2) * 40, 18, i, '#bfe8ff'); }
    ctx.restore();
  };
  (function () { const _ds = cDrawSpider; cDrawSpider = function (e) { if (e && (e.type === 'paper' || e.type === 'paperw')) return AV.draw.paper(e); return _ds.apply(this, arguments); }; })();

  /* hilos de seda y aviso del látigo de las arañas periódico */
  const ef = AV.hooks.draw.find(h => h.name === 'entfx');
  if (ef) ef.fn = () => {
    for (const e of G.enemies) {
      if (e.hp <= 0) continue;
      if (e.silk) { const x = sx(e.x + e.w / 2); ctx.fillStyle = 'rgba(245,245,255,.8)'; poly(ctx, [[x - 1.1, -10], [x + 1.1, -10], [x + .7, e.y + 4], [x - .7, e.y + 4]]); ctx.fill(); }
      if (e.whT > 0) { const x0 = sx(e.x + e.w / 2); crescent(x0, e.whDir > 0 ? 1 : -1, 300, '255,196,60', .22 + .2 * Math.sin(G.t * 20)); }
    }
  };

  /* ---------- peligros del suelo: rayos y columnas de brasas ---------- */
  function boltHaz(h) {
    const x = sx(h.x), w = h.w;
    if (h.tele > 0) {
      const p = .35 + .3 * Math.sin(G.t * 24);
      const cg = ctx.createLinearGradient(0, GY, 0, GY - 190); cg.addColorStop(0, 'rgba(255,236,110,' + (.3 + p * .35) + ')'); cg.addColorStop(1, 'rgba(255,236,110,0)');
      ctx.fillStyle = cg; poly(ctx, [[x - w * .55, GY + 1], [x - w * .16, GY - 190], [x + w * .16, GY - 190], [x + w * .55, GY + 1]]); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,80,' + (.4 + p * .5) + ')'; G_.blob(ctx, x, GY + 2, w * .8, 10, 12, h.x, .2); ctx.fill();
      for (let i = 0; i < 7; i++) { const u = (G.t * 2 + i * .17) % 1, px = x + (i - 3) * w * .13; ctx.globalAlpha = (1 - u) * p * 1.3; G_.spark(ctx, px, GY - 6 - u * 46, 2.2, G.t * 3 + i, '#fff3a0'); } ctx.globalAlpha = 1;
      return;
    }
    const a = Math.min(1, (h.life || .5) * 2.4), seed = Math.floor(G.t * 20) + h.x, pts = [[x + (rr(seed) - .5) * 30, -10]];
    for (let y = 30; y < GY - 10; y += 38) pts.push([x + (rr(seed + y) - .5) * 44, y]); pts.push([x, GY]);
    ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = '#ffe96a'; ctx.shadowBlur = 26; ctx.fillStyle = '#ffe96a'; ribbon(ctx, pts, 20, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff'; ribbon(ctx, pts, 8, 2.4); ctx.fill();
    for (let k = 0; k < 2; k++) { const i0 = 2 + k * 2, p0 = pts[Math.min(i0, pts.length - 2)], br = [p0, [p0[0] + (k ? 1 : -1) * 34, p0[1] + 30], [p0[0] + (k ? 1 : -1) * 52, p0[1] + 66]]; ctx.fillStyle = '#fff6b0'; ribbon(ctx, br, 7, 1.5); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,245,150,.85)'; const sp = []; for (let i = 0; i < 12; i++) { const an = i / 12 * TAU, L = i % 2 ? w * .45 : w * .9; sp.push([x + Math.cos(an) * L, GY + 2 + Math.sin(an) * L * .22]); } poly(ctx, sp); ctx.fill();
    ctx.restore();
  }
  function craterHaz(h) {
    const x = sx(h.x), w = h.w;
    if (h.tele > 0) {
      const p = .3 + .25 * Math.sin(G.t * 16);
      ctx.fillStyle = 'rgba(120,30,10,' + p + ')'; G_.blob(ctx, x, GY + 2, w * .55, 8, 12, h.x, .2); ctx.fill();
      ctx.fillStyle = 'rgba(255,120,30,' + (p + .15) + ')'; for (let i = 0; i < 5; i++) { const an = -Math.PI + i * Math.PI / 4 + .1, L = w * (.4 + rr(i + h.x) * .25); poly(ctx, [[x + Math.cos(an) * 6, GY + 1], [x + Math.cos(an - .12) * L, GY + 2 + Math.sin(an) * 7], [x + Math.cos(an + .12) * L, GY + 2 + Math.sin(an) * 7]]); ctx.fill(); }
      return;
    }
    ctx.save(); ctx.fillStyle = 'rgba(255,90,20,.5)'; ctx.shadowColor = '#ff6a14'; ctx.shadowBlur = 18; G_.blob(ctx, x, GY + 2, w * .55, 8, 12, h.x, .18); ctx.fill(); ctx.shadowBlur = 0;
    const n = Math.max(3, Math.round(w / 20));
    for (let i = 0; i < n; i++) G_.flame(ctx, x - w / 2 + (i + .5) * w / n, GY + 3, 9 + (i % 2) * 2, 34 + rr(i + h.x) * 22, G.t, i + h.x * .1, '#ff6a1a', '#ffd05a');
    for (let i = 0; i < 5; i++) { const u = (G.t * 1.3 + i * .21 + h.x * .01) % 1; ctx.globalAlpha = 1 - u; G_.spark(ctx, x + (rr(i + h.x) - .5) * w, GY - 20 - u * 70, 2.2, G.t * 4 + i, '#ffb040'); } ctx.restore();
  }
  (function () {
    const _cf = cDrawDeco;
    cDrawDeco = function () {
      if (!(inAv() && C && C.haz)) return _cf.apply(this, arguments);
      const all = C.haz; C.haz = all.filter(h => h.k !== 'bolt' && h.k !== 'crater');
      try { _cf.apply(this, arguments); } finally { C.haz = all; }
      for (const h of all) { ctx.save(); if (h.k === 'bolt') boltHaz(h); else if (h.k === 'crater') craterHaz(h); ctx.restore(); }
    };
  })();

  /* ---------- proyectiles y ondas de choque ---------- */
  function projDraw(p) {
    const x = sx(p.x), k = p.k; if (x < -50 || x > W + 50) return;
    const vx = p.vx || 0, vy = p.vy || 0, ang = Math.atan2(vy, vx), t = G.t;
    ctx.save();
    if (p.paper) G_.sheet(ctx, x, p.y, 13, t * 3 + p.x * .02, p.x | 0);
    else if (k === 'fire' || k === 'lava') {
      ctx.translate(x, p.y); ctx.rotate(ang - Math.PI / 2); ctx.globalCompositeOperation = 'lighter'; const lv = k === 'lava';
      ctx.shadowColor = lv ? '#ff5a14' : '#ff9a3a'; ctx.shadowBlur = 16; G_.flame(ctx, 0, 9, lv ? 11 : 8.5, lv ? 38 : 32, t, p.x * .01, lv ? '#e0420c' : '#ff7a1a', lv ? '#ff9a2a' : '#ffd05a');
      for (let j = -1; j <= 1; j++) { ctx.fillStyle = 'rgba(255,150,50,.45)'; ribbon(ctx, [[j * 3, 6], [j * 5 + Math.sin(t * 30 + j) * 3, -14], [j * 6, -34]], 8, 0); ctx.fill(); }
    } else if (k === 'acid') { G_.drop(ctx, x, p.y, 8, ang, '#86d63a', 'rgba(255,255,220,.65)'); G_.drop(ctx, x - Math.cos(ang) * 16, p.y - Math.sin(ang) * 16, 4.5, ang, 'rgba(134,214,58,.6)'); }
    else if (k === 'stone' || k === 'rock') G_.rock(ctx, x, p.y, k === 'stone' ? 9 : 7, t * 8 + p.x * .05, p.x | 0, k === 'stone' ? '#9a8e80' : '#8a8296');
    else if (k === 'snow' || k === 'ice' || k === 'shard') { ctx.shadowColor = '#9fe0ff'; ctx.shadowBlur = 10; G_.crystal(ctx, x, p.y, 6.5, ang + Math.PI / 2 + Math.sin(t * 6 + p.x) * .2, '#a8e4ff'); }
    else { const r = k === 'bweb' ? 13 : 8; ctx.fillStyle = 'rgba(215,222,240,.92)'; G_.blob(ctx, x, p.y, r, r * .85, 9, p.x | 0, .3); ctx.fill(); ctx.fillStyle = 'rgba(150,160,190,.55)'; poly(ctx, [[x - r * .7, p.y - r * .2], [x - r * 1.4, p.y - r * .7], [x - r * .6, p.y + r * .3]]); ctx.fill(); poly(ctx, [[x + r * .6, p.y + r * .4], [x + r * 1.3, p.y + r * .9], [x + r * .5, p.y - r * .2]]); ctx.fill(); }
    ctx.restore();
  }
  function shockDraw(f) {
    const x = sx(f.x), u = 1 - clamp(f.t / .6, 0, 1), R = f.r || 120;
    for (let i = 0; i < 10; i++) { const side = i % 2 ? 1 : -1, dist = u * R * (.3 + (i >> 1) * .15), px = x + side * dist, py = GY - u * 12 - (i % 3) * 3, sz = 13 * (1 - u * .35) * (1 + (i % 3) * .3);
      ctx.fillStyle = 'rgba(190,172,150,' + ((1 - u) * .7) + ')'; G_.blob(ctx, px, py, sz, sz * .72, 7, i * 2.9, .3); ctx.fill(); }
    for (let i = 0; i < 7; i++) { const side = i % 2 ? 1 : -1, vx = side * (60 + i * 26), px = x + vx * u * 2, py = GY - Math.sin(u * Math.PI) * (40 + i * 12); ctx.fillStyle = 'rgba(96,86,78,' + (1 - u * .6) + ')'; poly(ctx, [[px - 4, py + 3], [px + 1, py - 5], [px + 5, py + 3]]); ctx.fill(); }
  }
  (function () {
    const _dp = cDrawProjs;
    cDrawProjs = function () {
      if (!inAv()) return _dp.apply(this, arguments);
      for (const f of G.fx) if (f.k === 'shock') { ctx.save(); shockDraw(f); ctx.restore(); }
      for (const p of G.projs) projDraw(p);
      const ps = G.projs, sh = G.fx.filter(f => f.k === 'shock'); G.projs = []; for (const f of sh) f.k = 'avshock';
      try { _dp.apply(this, arguments); } finally { G.projs = ps; for (const f of sh) f.k = 'shock'; }
    };
  })();

  /* ---------- cinemática: la araña del Año Viejo con el nuevo diseño ---------- */
  if (AV.cine) AV.cine.spider = function (c, x, y, s, o) {
    o = o || {}; const burn = o.burn || 0, hunch = o.hunch || 0, t = o.t || 0;
    c.save(); c.translate(x, y + hunch * 40 * s); c.scale(s, s * (1 - hunch * .45));
    G_.spider(c, { d: 1, t: t * 6, mv: o.walk ? .8 : .1, pal: 'f', burn, hunch, eye: o.eye, hat: false, tt: t, seed: 2 });
    if (o.hat !== false) G_.bossDeco(c, { avm: { final: true, arch: 'f' }, form: burn > .6 ? 3 : burn > .2 ? 2 : 1 }, 1);
    if (burn > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, burn * 1.2); for (let i = 0; i < 9; i++) G_.flame(c, -130 + i * 30, -60 - (i % 3) * 22, 14 + 10 * burn, 40 + 90 * burn * (.6 + .4 * Math.sin(t * 5 + i)), t, i, '#ff5a14', '#ffc24a'); }
    c.restore();
  };
})();

