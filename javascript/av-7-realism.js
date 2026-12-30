'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 7/7 · REALISMO VISUAL
   - Arañas y jefes del evento dibujados con anatomía real (cefalotórax, abdomen en forma de pera,
     patas articuladas y cónicas con vellos, ojos almendrados, quelíceros) SIN círculos ni elipses.
   - Ataques sin líneas de aviso: zonas rellenas con degradado, llamas, cristales, gotas, rocas
     irregulares, rayos rellenos y polvo. Nada de aros ni de rectas finas como señal.
   - Solo dibuja: no toca la lógica ni las hitboxes (separadas de los sprites).
   ===================================================================== */
AV.gfx = AV.gfx || {};
(function () {
  const G_ = AV.gfx, TAU = Math.PI * 2;
  const rr = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };          // ruido determinista
  const lerp = (a, b, t) => a + (b - a) * t;
  const quad = (a, c, b, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); } return o; };
  const cub = (a, c1, c2, b, n) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * u * a[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * b[0], u * u * u * a[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * b[1]]); } return o; };
  G_.rr = rr; G_.quad = quad; G_.cub = cub;

  /* polígono cerrado */
  const poly = (c, pts) => { c.beginPath(); for (let i = 0; i < pts.length; i++) c[i ? 'lineTo' : 'moveTo'](pts[i][0], pts[i][1]); c.closePath(); };
  G_.poly = poly;
  /* tira cónica rellena (patas, látigo, rayos, quelíceros): reemplaza a las líneas */
  const ribbon = (c, pts, w0, w1) => {
    const n = pts.length, L = [], R = [];
    for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, w = lerp(w0, w1, i / (n - 1)) / 2; L.push([pts[i][0] + nx * w, pts[i][1] + ny * w]); R.push([pts[i][0] - nx * w, pts[i][1] - ny * w]); }
    c.beginPath(); for (let i = 0; i < n; i++) c[i ? 'lineTo' : 'moveTo'](L[i][0], L[i][1]); for (let i = n - 1; i >= 0; i--) c.lineTo(R[i][0], R[i][1]); c.closePath();
  };
  G_.ribbon = ribbon;
  /* mancha irregular (sombras, polvo, charcos): polígono con ruido, nunca una elipse perfecta */
  const blob = (c, x, y, rx, ry, n, seed, jit) => { const pts = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = 1 - (jit || .25) + rr(seed + i * 3.1) * (jit || .25) * 2; pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); } poly(c, pts); };
  G_.blob = blob;
  /* ojo almendrado */
  const almond = (c, x, y, w, h, rot) => { c.save(); c.translate(x, y); c.rotate(rot || 0); c.beginPath(); c.moveTo(-w, 0); c.quadraticCurveTo(0, -h * 1.7, w, 0); c.quadraticCurveTo(0, h * 1.7, -w, 0); c.closePath(); c.fill(); c.restore(); };
  G_.almond = almond;
  /* llama: gota alargada con la punta ondulante; (x,y)=base, h=altura */
  const flame = (c, x, y, w, h, t, seed, outer, inner) => {
    const sw = Math.sin(t * 9 + seed * 5) * w * .35, sw2 = Math.sin(t * 13 + seed * 3) * w * .25;
    const draw = (k, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - w * k, y); c.bezierCurveTo(x - w * 1.1 * k, y - h * .35 * k, x - w * .3 * k + sw2, y - h * .62 * k, x + sw * k, y - h * k); c.bezierCurveTo(x + w * .35 * k + sw2, y - h * .6 * k, x + w * 1.15 * k, y - h * .3 * k, x + w * k, y); c.closePath(); c.fill(); };
    draw(1, outer || '#ff6a1a'); draw(.62, inner || '#ffd05a'); draw(.28, '#fff6d8');
  };
  G_.flame = flame;
  /* gota */
  const drop = (c, x, y, s, ang, col, hi) => { c.save(); c.translate(x, y); c.rotate(ang || 0); c.fillStyle = col; c.beginPath(); c.moveTo(s * 1.5, 0); c.bezierCurveTo(s * .6, -s * .35, -s * .3, -s * .95, -s, -s * .8); c.bezierCurveTo(-s * 1.2, -s * .3, -s * 1.2, s * .3, -s, s * .8); c.bezierCurveTo(-s * .3, s * .95, s * .6, s * .35, s * 1.5, 0); c.closePath(); c.fill(); if (hi) { c.fillStyle = hi; c.beginPath(); c.moveTo(-s * .5, -s * .45); c.quadraticCurveTo(0, -s * .55, s * .5, -s * .2); c.quadraticCurveTo(0, -s * .2, -s * .5, -s * .45); c.fill(); } c.restore(); };
  G_.drop = drop;
  /* cristal de hielo */
  const crystal = (c, x, y, s, rot, col) => { c.save(); c.translate(x, y); c.rotate(rot || 0); c.fillStyle = col; poly(c, [[0, -s * 1.5], [s * .55, -s * .35], [s * .4, s * 1.1], [0, s * 1.5], [-s * .45, s * .9], [-s * .5, -s * .4]]); c.fill(); c.fillStyle = 'rgba(255,255,255,.55)'; poly(c, [[0, -s * 1.5], [s * .55, -s * .35], [0, s * .1]]); c.fill(); c.fillStyle = 'rgba(20,60,110,.28)'; poly(c, [[0, s * .1], [s * .4, s * 1.1], [0, s * 1.5], [-s * .45, s * .9]]); c.fill(); c.restore(); };
  G_.crystal = crystal;
  /* roca irregular */
  const rock = (c, x, y, s, rot, seed, col) => { c.save(); c.translate(x, y); c.rotate(rot || 0); const pts = []; const n = 8; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = .72 + rr(seed + i * 1.7) * .55; pts.push([Math.cos(a) * s * k * 1.15, Math.sin(a) * s * k]); } c.fillStyle = col || '#8f8578'; poly(c, pts); c.fill(); c.fillStyle = 'rgba(255,255,255,.18)'; poly(c, [pts[5], pts[6], pts[7], [0, -s * .1]]); c.fill(); c.fillStyle = 'rgba(0,0,0,.28)'; poly(c, [pts[1], pts[2], pts[3], [0, s * .1]]); c.fill(); c.restore(); };
  G_.rock = rock;
  /* hoja de periódico arrugada */
  const sheet = (c, x, y, s, rot, seed) => { c.save(); c.translate(x, y); c.rotate(rot || 0); const pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, k = .78 + rr(seed + i * 2.3) * .4; pts.push([Math.cos(a) * s * 1.2 * k, Math.sin(a) * s * .9 * k]); } c.fillStyle = '#ece3c6'; poly(c, pts); c.fill(); c.fillStyle = 'rgba(60,52,38,.75)'; c.fillRect(-s * .8, -s * .55, s * 1.1, s * .2); c.fillStyle = 'rgba(70,62,46,.45)'; for (let i = 0; i < 4; i++) c.fillRect(-s * .8, -s * .2 + i * s * .2, s * (.9 - (i % 2) * .3), s * .07); c.fillStyle = 'rgba(0,0,0,.15)'; poly(c, [pts[0], pts[1], pts[2], [0, 0]]); c.fill(); c.restore(); };
  G_.sheet = sheet;
  /* chispa / brasa en rombo */
  const spark = (c, x, y, s, rot, col) => { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = col; poly(c, [[0, -s * 1.4], [s * .6, 0], [0, s * 1.4], [-s * .6, 0]]); c.fill(); c.restore(); };
  G_.spark = spark;
  /* forma elemental según el elemento del jefe (snow/acid/stone/fire) */
  G_.elemShape = (c, k, x, y, r, t, ang) => {
    if (k === 'fire') flame(c, x, y + r * .8, r * .8, r * 2.1, t, x * .01, '#ff6a1a', '#ffd05a');
    else if (k === 'snow') crystal(c, x, y, r * .8, ang || t * 2, '#a8e4ff');
    else if (k === 'acid') drop(c, x, y, r * .85, ang === undefined ? -Math.PI / 2 : ang, '#8cd63f', 'rgba(255,255,220,.6)');
    else rock(c, x, y, r * .9, t * 3, x, '#9a9086');
  };

  /* ---------------- ARAÑA con anatomía real ----------------
     origen = suelo bajo el cuerpo, mira hacia +d. Tamaño de referencia ≈ jefe de 200 de ancho.
     o: {d,t,mv,hurt,pal,paper,hat,whip,whUp,burn,hunch,eye,form,flap} */
  const PAL = {
    paper: { a1: '#f2ead0', a2: '#c8bc92', h1: '#3a342a', h2: '#14110e', leg: '#2a2418', hi: '#6a604a', eye: '#ff5a2a' },
    a: { a1: '#eadfc0', a2: '#b8a97c', h1: '#4a3a4e', h2: '#1c1220', leg: '#241a26', hi: '#7a6a80', eye: '#ff3a5a' },
    b: { a1: '#e0e8c6', a2: '#9fb27a', h1: '#3d5a3a', h2: '#142414', leg: '#1c2c1c', hi: '#6a9a62', eye: '#9aff6a' },
    c: { a1: '#f1e4b0', a2: '#c9a24a', h1: '#5a3a7a', h2: '#1e1030', leg: '#241638', hi: '#9a7ac0', eye: '#ffe05a' },
    f: { a1: '#e9dec2', a2: '#9a8460', h1: '#4a2a1c', h2: '#170a06', leg: '#1e120c', hi: '#8a5a3a', eye: '#ff8a2a' }
  };
  G_.PAL = PAL;
  G_.spider = function (c, o) {
    const d = o.d || 1, t = o.t || 0, mv = o.mv || 0, P0 = Object.assign({}, PAL[o.pal || 'paper'], o.col || {}), burn = o.burn || 0, hurt = o.hurt || 0;
    const S = o.seed || 0, br = Math.sin((o.tt || t) * 2.4) * 1.2;
    c.save(); c.lineJoin = 'round';
    /* patas: cónicas, articuladas, con vellos y brillo */
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1, k = i % 4, back = (side === -d) !== (pass === 1) ? 0 : 1; if ((side === -d ? 0 : 1) !== pass) continue;
      const ph = t + (k % 2) * Math.PI + (side > 0 ? Math.PI * .5 : 0) + k * .35, sw = Math.sin(ph) * (2 + mv * 15), lf = Math.max(0, Math.cos(ph)) * (1 + mv * 13) * (o.hunch ? .4 : 1);
      const A = [side * (22 + k * 4), -72 + k * 2 + br], K = [side * (92 + k * 12) + sw * .4 * side, -150 + k * 18 - lf * .8 + (o.hunch || 0) * 40], F = [side * (150 + k * 18) + sw, -4 - lf];
      const mid = [lerp(K[0], F[0], .55) + side * 6, lerp(K[1], F[1], .5) - 6];
      const pts = quad(A, [lerp(A[0], K[0], .55), K[1] + 14], K, 5).concat(quad(K, [lerp(K[0], mid[0], .5) + side * 8, K[1] + 6], mid, 4).slice(1)).concat(quad(mid, [lerp(mid[0], F[0], .5), mid[1] + 14], F, 5).slice(1));
      c.fillStyle = pass ? P0.leg : '#0b0810'; ribbon(c, pts, 11 - k * .6, 1.6); c.fill();
      c.fillStyle = 'rgba(255,255,255,' + (pass ? .16 : .07) + ')'; ribbon(c, pts.map(p => [p[0], p[1] - 1.8]), 3.2, .6); c.fill();
      c.fillStyle = pass ? P0.leg : '#0b0810';                                          // vellos (cerdas) en las articulaciones
      for (let j = 3; j < pts.length - 1; j += 2) { const p = pts[j], q = pts[j + 1], nx = -(q[1] - p[1]), ny = (q[0] - p[0]), l = Math.hypot(nx, ny) || 1; for (const sgn of [-1, 1]) { c.beginPath(); c.moveTo(p[0] + nx / l * 2.4 * sgn, p[1] + ny / l * 2.4 * sgn); c.lineTo(p[0] + nx / l * 8 * sgn + (q[0] - p[0]) * .3, p[1] + ny / l * 8 * sgn + (q[1] - p[1]) * .3); c.lineTo(q[0] + nx / l * 2 * sgn, q[1] + ny / l * 2 * sgn); c.closePath(); c.fill(); } }
    }
    /* látigo de periódico enrollado (arañas látigo): tira cónica que se levanta y brilla antes de golpear */
    if (o.whip) {
      const up = o.whUp || 0, r0 = [-d * 112, -74], pts = cub(r0, [-d * (150 + up * 30), -120 - up * 70], [-d * (240 + up * 60), -10 - up * 30], [-d * (300 + up * 70), -50 - up * 120], 16);
      if (up > .05) { c.shadowColor = '#ffb02a'; c.shadowBlur = 14; }
      c.fillStyle = up > .05 ? '#fff0c0' : '#d8cc9e'; ribbon(c, pts, 10, 3); c.fill(); c.shadowBlur = 0;
      c.fillStyle = 'rgba(60,48,28,.55)'; ribbon(c, pts.map((p, i) => [p[0], p[1] + 2.4]), 4, 1); c.fill();
      for (let i = 2; i < pts.length - 1; i += 3) { const p = pts[i]; c.fillStyle = 'rgba(80,66,40,.55)'; poly(c, [[p[0] - 1, p[1] - 6], [p[0] + 2, p[1] - 6], [p[0] + 3, p[1] + 6], [p[0], p[1] + 6]]); c.fill(); }
      const e = pts[pts.length - 1]; c.fillStyle = '#d8cc9e'; for (let i = -1; i <= 1; i++) { poly(c, [[e[0], e[1]], [e[0] - d * (6 + i * 3), e[1] - 4 + i * 5], [e[0] - d * 14, e[1] + i * 7 + 2]]); c.fill(); }
    }
    /* hiladores (cónicos) */
    c.fillStyle = '#0b0810'; for (const s of [-1, 1]) { poly(c, [[-d * 118, -64 + s * 4 + br], [-d * 140, -56 + s * 8 + br], [-d * 116, -54 + s * 4 + br]]); c.fill(); }
    /* abdomen en forma de pera (se hunde en el cefalotórax: sin hueco) */
    c.save(); c.translate(d * 16, 0);
    const ab = [-d * 14, -86 + br];
    const abPath = () => { c.beginPath(); c.moveTo(ab[0], ab[1]); c.bezierCurveTo(-d * 22, -134 + br, -d * 104, -150 + br, -d * 132, -100 + br); c.bezierCurveTo(-d * 152, -64 + br, -d * 106, -32 + br, -d * 52, -50 + br); c.bezierCurveTo(-d * 30, -58 + br, -d * 18, -70 + br, ab[0], ab[1]); c.closePath(); };
    let g = c.createLinearGradient(0, -150, 0, -40); g.addColorStop(0, P0.a1); g.addColorStop(1, P0.a2); c.fillStyle = g; abPath(); c.fill();
    c.save(); abPath(); c.clip();
    if (o.paper !== false) {                                    // letra impresa: titular, columnas, foto de semitono
      c.fillStyle = 'rgba(28,24,16,.82)'; c.fillRect(d > 0 ? -138 : 42, -128, 96, 13);
      c.fillStyle = 'rgba(28,24,16,.5)'; c.fillRect(d > 0 ? -138 : 42, -112, 66, 5);
      const x0 = d > 0 ? -140 : 44; for (let col = 0; col < 3; col++) for (let r = 0; r < 7; r++) { c.fillStyle = 'rgba(40,34,22,.42)'; c.fillRect(x0 + col * 31 + (d < 0 ? 0 : 0), -104 + r * 7.4, 25 - ((r * 5 + col * 3 + S) % 4) * 3, 2.2); }
      c.fillStyle = 'rgba(70,64,50,.55)'; c.fillRect(d > 0 ? -86 : 30, -90, 42, 26); c.fillStyle = 'rgba(20,18,12,.4)'; for (let i = 0; i < 9; i++) c.fillRect((d > 0 ? -84 : 32) + (i % 3) * 14, -88 + Math.floor(i / 3) * 8, 9, 5);
    }
    c.fillStyle = 'rgba(70,56,30,.2)'; for (let i = 0; i < 4; i++) { const sx0 = -d * (48 + i * 26); c.beginPath(); c.moveTo(sx0, -150); c.quadraticCurveTo(sx0 + d * 18, -92, sx0, -34); c.lineTo(sx0 - d * 9, -34); c.quadraticCurveTo(sx0 + d * 8, -92, sx0 - d * 9, -150); c.closePath(); c.fill(); }   // placas del abdomen
    c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.moveTo(-d * 30, -126); c.quadraticCurveTo(-d * 90, -146, -d * 124, -108); c.quadraticCurveTo(-d * 86, -128, -d * 30, -116); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.moveTo(-d * 36, -48); c.quadraticCurveTo(-d * 100, -36, -d * 140, -78); c.quadraticCurveTo(-d * 100, -52, -d * 36, -40); c.closePath(); c.fill();
    if (burn > 0) { c.fillStyle = 'rgba(14,8,4,' + (burn * .82) + ')'; c.fillRect(-190, -160, 380, 130); c.fillStyle = 'rgba(255,110,30,' + burn * .7 + ')'; for (let i = 0; i < 6; i++) { const bx = -d * (40 + i * 16), by = -120 + (i * 37 % 60); poly(c, [[bx, by], [bx + 6, by + 14 + (i % 3) * 6], [bx - 4, by + 26], [bx - 8, by + 8]]); c.fill(); } }
    if (hurt > 0) { c.fillStyle = 'rgba(255,255,255,' + hurt + ')'; c.fillRect(-190, -160, 380, 130); }
    c.restore();
    c.restore();
    c.fillStyle = P0.h2; poly(c, [[d * -4, -92 + br], [d * 12, -96 + br], [d * 12, -66 + br], [d * -4, -72 + br]]); c.fill();
    /* cefalotórax: escudo angular */
    const hdPath = () => { c.beginPath(); c.moveTo(d * -8, -90 + br); c.bezierCurveTo(d * 6, -132 + br, d * 54, -130 + br, d * 76, -100 + br); c.bezierCurveTo(d * 88, -84 + br, d * 86, -64 + br, d * 62, -54 + br); c.bezierCurveTo(d * 34, -46 + br, d * 2, -54 + br, d * -8, -76 + br); c.closePath(); };
    g = c.createLinearGradient(0, -130, 0, -50); g.addColorStop(0, P0.h1); g.addColorStop(1, P0.h2); c.fillStyle = g; hdPath(); c.fill();
    c.save(); hdPath(); c.clip(); c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.moveTo(d * 0, -112); c.quadraticCurveTo(d * 40, -130, d * 74, -104); c.quadraticCurveTo(d * 40, -112, d * 0, -100); c.closePath(); c.fill();
    c.fillStyle = 'rgba(0,0,0,.25)'; poly(c, [[d * 10, -62], [d * 40, -70], [d * 66, -60], [d * 30, -50]]); c.fill();
    if (burn > 0) { c.fillStyle = 'rgba(14,8,4,' + burn * .8 + ')'; c.fillRect(-120, -140, 240, 100); }
    if (hurt > 0) { c.fillStyle = 'rgba(255,255,255,' + hurt + ')'; c.fillRect(-120, -140, 240, 100); }
    c.restore();
    c.fillStyle = P0.h2; for (let i = 0; i < 7; i++) { const u = i / 6, px = d * lerp(2, 70, u), py = -124 + Math.sin(u * Math.PI) * -6 + 10 * u + br; poly(c, [[px - d * 2, py + 3], [px + d * 1, py - 7 - (i % 2) * 3], [px + d * 3, py + 4]]); c.fill(); }   // cerdas
    /* ojos: seis almendras brillantes con rendija vertical */
    const ec = o.eye || P0.eye, bl = (G.t + S * .3) % 4.3 < .12 ? .2 : 1;
    c.fillStyle = ec; c.shadowColor = ec; c.shadowBlur = 12;
    const eyes = [[56, -99, 6.4, 3.8, -.25], [68, -93, 5.2, 3.2, .15], [48, -88, 3.6, 2.4, -.5], [60, -81, 4.2, 2.8, .1], [40, -98, 2.8, 1.8, -.7], [74, -80, 2.6, 1.8, .3]];
    for (const e of eyes) almond(c, d * e[0], e[1] + br, e[2], e[3] * bl, d * e[4]); c.shadowBlur = 0;
    if (bl > .5) { c.fillStyle = 'rgba(10,0,6,.85)'; for (let i = 0; i < 2; i++) { const e = eyes[i]; almond(c, d * e[0] + d, e[1] + br, e[2] * .22, e[3] * .9, d * e[4] + 1.57); } }
    /* quelíceros, colmillos y palpos */
    const fx = d * 74, fy = -62 + br;
    for (const s of [0, 1]) { const pts = quad([fx - d * 4 + s * d * 6, fy - 2], [fx + d * (16 + s * 6), fy + 6], [fx + d * (14 + s * 8), fy + 30 + s * 4], 7); c.fillStyle = s ? P0.h2 : '#0b0810'; ribbon(c, pts, 9, 1); c.fill(); c.fillStyle = '#efe6d6'; const e = pts[pts.length - 1]; poly(c, [[e[0] - d * 2, e[1] - 6], [e[0] + d * 1, e[1] + 6], [e[0] + d * 3, e[1] - 6]]); c.fill(); }
    c.fillStyle = P0.leg; ribbon(c, quad([d * 66, -66 + br], [d * 96, -62 + br], [d * 96, -38 + br], 6), 7, 3); c.fill();
    /* sombrero de papel (arañas periódico) */
    if (o.paper !== false && o.pal === 'paper' && o.hat !== false) {
      const hx = d * 34, hy = -122 + br; c.fillStyle = '#f4efe0'; poly(c, [[hx - d * 26, hy + 8], [hx - d * 8, hy - 36], [hx + d * 22, hy - 4], [hx + d * 28, hy + 10]]); c.fill();
      c.fillStyle = 'rgba(0,0,0,.18)'; poly(c, [[hx - d * 8, hy - 36], [hx + d * 22, hy - 4], [hx + d * 6, hy + 8], [hx - d * 8, hy + 8]]); c.fill(); c.fillStyle = 'rgba(40,34,24,.5)'; c.fillRect(Math.min(hx - d * 16, hx - d * 4), hy - 6, 12, 3);
    }
    c.restore();
  };

  /* ---------------- decoración propia de cada jefe (sin círculos) ---------------- */
  G_.bossDeco = function (c, b, d) {
    const m = b.avm, t = G.t, f = b.form || 1;
    if (m.arch === 'a') {                                                                        // Malos Deseos: cuernos de tinta + notas de deseos
      c.fillStyle = '#0e0a12'; for (const s of [-1, 1]) { const base = [d * 34 + s * 14, -116]; c.beginPath(); c.moveTo(base[0] - s * 8, base[1]); c.bezierCurveTo(base[0] + s * 26, base[1] - 22, base[0] + s * 30, base[1] - 50, base[0] + s * 8, base[1] - 66); c.bezierCurveTo(base[0] + s * 14, base[1] - 40, base[0] + s * 8, base[1] - 20, base[0] + s * 2, base[1] + 2); c.closePath(); c.fill(); }
      for (let i = 0; i < 5; i++) { const a = t * .9 + i * 1.26; sheetNote(c, -d * 62 + Math.cos(a) * 128, -92 + Math.sin(a) * 76, a); }
    } else if (m.arch === 'b') {                                                                // Promesas: pergamino roto con sello partido y eslabones de cadena
      const cx = -d * 70, cy = -90; c.save(); c.translate(cx, cy); c.rotate(-.08 * d);
      c.fillStyle = '#efe6c2'; poly(c, [[-26, -34], [4, -38], [28, -30], [32, -4], [26, 22], [30, 38], [-4, 34], [-28, 40], [-30, 10], [-24, -10]]); c.fill();
      c.fillStyle = 'rgba(70,58,34,.55)'; for (let i = 0; i < 5; i++) c.fillRect(-20, -24 + i * 9, 36 - (i % 2) * 10, 2.4);
      c.fillStyle = '#a82a2a'; poly(c, [[-12, 8], [-3, 4], [4, 12], [1, 22], [-9, 24], [-15, 17]]); c.fill(); c.fillStyle = '#0e0a06'; poly(c, [[-3, 4], [0, 12], [-4, 16], [1, 22], [-2, 24]]); c.fill();
      c.fillStyle = '#ff7a2a'; poly(c, [[-22, -30], [-16, -30], [-8, -8], [-14, -2], [-6, 20], [-11, 20], [-20, 0], [-14, -10]]); c.fill(); c.restore();
      c.fillStyle = '#b89a44'; for (let i = 0; i < 4; i++) { const lx = d * 30 + (i - 1.5) * 14, ly = -50 + (i % 2) * 5; poly(c, [[lx - 6, ly], [lx - 3, ly - 5], [lx + 3, ly - 5], [lx + 6, ly], [lx + 3, ly + 5], [lx - 3, ly + 5]]); c.fill(); c.fillStyle = '#5a4a1c'; poly(c, [[lx - 3, ly], [lx - 1.5, ly - 2.4], [lx + 1.5, ly - 2.4], [lx + 3, ly], [lx + 1.5, ly + 2.4], [lx - 1.5, ly + 2.4]]); c.fill(); c.fillStyle = '#b89a44'; }
    } else if (m.arch === 'c') {                                                                // Deseos: corona de estrella y cuatro cristales elementales
      c.fillStyle = '#ffd86a'; c.shadowColor = '#ffb02a'; c.shadowBlur = 10; for (let i = -2; i <= 2; i++) { poly(c, [[d * 34 + i * 12 - 6, -114], [d * 34 + i * 12, -142 + Math.abs(i) * 8], [d * 34 + i * 12 + 6, -114]]); c.fill(); } c.shadowBlur = 0;
      const cl = AV.combat.ELEM_COL; AV.combat.ELEM.forEach((k, i) => { const a = t * 1.6 + i * 1.5708; c.save(); c.shadowColor = cl[k]; c.shadowBlur = 10; G_.elemShape(c, k, -d * 62 + Math.cos(a) * 118, -86 + Math.sin(a) * 74, 9, t + i); c.restore(); });
    } else if (m.final) {                                                                        // Año Viejo: efigie de papel con paja, bigote y sombrero
      const cx = -d * 62, cy = -90, burnt = f >= 2 ? .25 + .2 * (f - 2) : 0;
      c.fillStyle = '#c9a64a'; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + .1, L = 20 + (i % 3) * 8; if (Math.cos(a) * d > .55) continue; const bx = cx + Math.cos(a) * 52, by = cy + Math.sin(a) * 44; poly(c, [[bx - Math.sin(a) * 2.4, by + Math.cos(a) * 2.4], [bx + Math.cos(a) * L, by + Math.sin(a) * L], [bx + Math.sin(a) * 2.4, by - Math.cos(a) * 2.4]]); c.fill(); }
      let g = c.createLinearGradient(0, cy - 40, 0, cy + 40); g.addColorStop(0, '#f0e6c8'); g.addColorStop(1, '#bba97e'); c.fillStyle = g;
      poly(c, [[cx - 22, cy - 40], [cx + 22, cy - 40], [cx + 31, cy - 8], [cx + 22, cy + 24], [cx, cy + 38], [cx - 22, cy + 24], [cx - 31, cy - 8]]); c.fill();
      c.fillStyle = 'rgba(0,0,0,.18)'; poly(c, [[cx + 8, cy - 40], [cx + 22, cy - 40], [cx + 31, cy - 8], [cx + 22, cy + 24], [cx + 6, cy + 10]]); c.fill();
      c.fillStyle = '#120c08'; for (const s of [-1, 1]) almond(c, cx + s * 12, cy - 8, 8, 5.4, s * .25);
      const gl = f >= 2 ? '#ff7a2a' : '#c88a3a'; c.fillStyle = gl; c.shadowColor = gl; c.shadowBlur = 10; for (const s of [-1, 1]) almond(c, cx + s * 12, cy - 8, 3.4, 2.2, s * .25); c.shadowBlur = 0;
      c.fillStyle = '#3a2a1a'; for (const s of [-1, 1]) poly(c, [[cx + s * 22, cy - 22], [cx + s * 4, cy - 15], [cx + s * 4, cy - 20], [cx + s * 21, cy - 29]]), c.fill();
      c.fillStyle = 'rgba(70,50,30,.7)'; poly(c, [[cx - 1, cy - 8], [cx + 3, cy - 8], [cx + 6, cy + 8], [cx - 5, cy + 9]]); c.fill();
      c.fillStyle = '#f8f4ea'; c.beginPath(); c.moveTo(cx, cy + 12); c.bezierCurveTo(cx - 22, cy + 6, cx - 34, cy + 14, cx - 28, cy + 28); c.bezierCurveTo(cx - 16, cy + 18, cx - 6, cy + 20, cx, cy + 22); c.bezierCurveTo(cx + 6, cy + 20, cx + 16, cy + 18, cx + 28, cy + 28); c.bezierCurveTo(cx + 34, cy + 14, cx + 22, cy + 6, cx, cy + 12); c.closePath(); c.fill();
      if (f >= 2) { c.fillStyle = '#ff8a2a'; c.shadowColor = '#ff5a10'; c.shadowBlur = 10; poly(c, [[cx - 16, cy - 40], [cx - 11, cy - 38], [cx - 3, cy - 12], [cx - 8, cy - 4], [cx - 1, cy + 6], [cx - 6, cy - 2], [cx - 14, cy - 12]]); c.fill(); poly(c, [[cx + 18, cy - 34], [cx + 22, cy - 30], [cx + 14, cy], [cx + 10, cy - 4]]); c.fill(); if (f >= 3) { poly(c, [[cx - 28, cy + 4], [cx - 22, cy + 8], [cx - 12, cy + 26], [cx - 18, cy + 24]]); c.fill(); poly(c, [[cx + 4, cy + 14], [cx + 9, cy + 12], [cx + 12, cy + 34], [cx + 6, cy + 30]]); c.fill(); } c.shadowBlur = 0; }
      if (burnt) { c.fillStyle = 'rgba(14,8,4,' + burnt + ')'; poly(c, [[cx - 22, cy - 40], [cx + 22, cy - 40], [cx + 31, cy - 8], [cx + 22, cy + 24], [cx, cy + 38], [cx - 22, cy + 24], [cx - 31, cy - 8]]); c.fill(); }
      /* sombrero de copa */
      const hx = d * 34, hy = -118; c.fillStyle = '#14110e'; poly(c, [[hx - 40, hy + 4], [hx - 20, hy - 6], [hx + 20, hy - 6], [hx + 40, hy + 4], [hx + 20, hy + 9], [hx - 20, hy + 9]]); c.fill();
      poly(c, [[hx - 24, hy - 4], [hx - 20, hy - 44], [hx + 20, hy - 44], [hx + 24, hy - 4]]); c.fill(); c.fillStyle = 'rgba(255,255,255,.1)'; poly(c, [[hx - 18, hy - 42], [hx - 10, hy - 42], [hx - 12, hy - 6], [hx - 20, hy - 6]]); c.fill();
      c.fillStyle = '#7a1414'; poly(c, [[hx - 24, hy - 14], [hx + 24, hy - 14], [hx + 24, hy - 5], [hx - 24, hy - 5]]); c.fill(); c.fillStyle = '#e8dcb4'; c.font = '700 9px Chakra Petch,sans-serif'; c.textAlign = 'center'; c.fillText('AÑO', hx, hy - 7); c.textAlign = 'left';
      if (f >= 3) for (let i = 0; i < 5; i++) { const fl = 15 + 9 * Math.sin(t * 9 + i * 2); flame(c, hx - 18 + i * 9, hy - 44, 5.5, fl * 1.7, t, i, i % 2 ? '#ffb02a' : '#ff5a14', '#ffe08a'); }
      if (f >= 2) { for (let i = 0; i < (f === 2 ? 9 : 22); i++) { const u = (t * (.5 + (i % 5) * .13) + i * .37) % 1, ex = Math.sin(i * 12.9 + t * .7) * 120, ey = -30 - u * 190; c.globalAlpha = (1 - u) * .9; spark(c, ex, ey, 2.4 * (1 - u) + .8, t * 2 + i, i % 3 ? '#ff9a3a' : '#ffd86a'); } c.globalAlpha = 1; }
    }
  };
  /* ---------------- más aterrador a cada nivel: nivel 1 = base · nivel 2 = espinas, colmillos y grietas · nivel 3 = cuernos, calavera y sombras ---------------- */
  const ACC = { a: '#ff3a5a', b: '#7dff9a', c: '#ffd24a' };
  const hx2 = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mixc = (a, b, k) => { const A = hx2(a), B = hx2(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  G_.levelCol = function (pal, L) {
    if (L < 2) return undefined; const P0 = PAL[pal], k = L === 3 ? .62 : .34, dk = L === 3 ? '#07030a' : '#120a14';
    return { a1: mixc(P0.a1, dk, k), a2: mixc(P0.a2, dk, k), h1: mixc(P0.h1, dk, k * .7), h2: mixc(P0.h2, dk, k * .6), leg: mixc(P0.leg, dk, k * .6), hi: mixc(P0.hi, dk, k * .3) };
  };
  G_.menaceBack = function (c, b, d, L) {
    const t = G.t, pul = .5 + .5 * Math.sin(t * 2.2);
    const gr = c.createRadialGradient(-d * 30, -90, 10, -d * 30, -90, L > 2 ? 250 : 205);
    gr.addColorStop(0, L > 2 ? 'rgba(96,0,22,' + (.46 + .14 * pul) + ')' : 'rgba(52,0,18,' + (.3 + .1 * pul) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(-310, -340, 620, 390);
    if (L > 2) for (let i = 0; i < 5; i++) {                                                     // tentáculos de sombra que ondulan tras el lomo
      const bx = -d * (46 + i * 19), by = -128 + i * 3, sw = Math.sin(t * 2 + i * 1.3) * 22;
      const pts = cub([bx, by], [bx - d * 10 + sw * .4, by - 40], [bx + d * 18 + sw, by - 82 - i * 6], [bx - d * 10 + sw * 1.4, by - 124 - i * 10], 14);
      c.fillStyle = 'rgba(8,2,10,.8)'; ribbon(c, pts, 7.5, .8); c.fill();
    }
  };
  G_.menaceFront = function (c, b, d, L, brth) {
    const t = G.t, br = brth || 0, acc = ACC[b.avm.arch] || '#ff3a5a', n = L > 2 ? 8 : 5;
    /* espinas dorsales sobre el abdomen */
    const top = cub([-d * 14, -86], [-d * 22, -134], [-d * 104, -150], [-d * 132, -100], 16);
    for (let i = 0; i < n; i++) {
      const u = (i + .6) / (n + .2), q = top[Math.round(u * 14) + 1], bx = d * 16 + q[0], by = q[1] + br, h = (20 + 14 * Math.sin(u * Math.PI)) * (L > 2 ? 1.45 : 1);
      c.fillStyle = '#0b0810'; poly(c, [[bx - d * 8, by + 4], [bx - d * 13, by - h], [bx + d * 5, by + 3]]); c.fill(); c.fillStyle = acc; c.globalAlpha = .55; poly(c, [[bx - d * 12, by - h + 7], [bx - d * 13, by - h], [bx - d * 9, by - h + 9]]); c.fill(); c.globalAlpha = 1;
      c.fillStyle = 'rgba(255,255,255,.18)'; poly(c, [[bx - d * 5, by + 1], [bx - d * 10, by - h + 2], [bx - d * 7, by + 1]]); c.fill();
    }
    /* grietas brillantes en el abdomen */
    c.save(); c.shadowColor = acc; c.shadowBlur = 10; c.fillStyle = acc;
    for (let i = 0; i < (L > 2 ? 4 : 2); i++) {
      const x0 = d * 16 - d * (44 + i * 26), pts = []; for (let k = 0; k <= 6; k++) pts.push([x0 + Math.sin(k * 2.4 + i * 2) * 8 * d, -134 + br + k * 11 + (i % 2) * 4]);
      ribbon(c, pts, 3.2 + .8 * Math.sin(t * 5 + i), .6); c.fill();
    } c.restore();
    /* ojos extra sobre la frente */
    c.save(); c.fillStyle = acc; c.shadowColor = acc; c.shadowBlur = L > 2 ? 16 : 10;
    const ex = L > 2 ? [[32, -110, 3.2, 2], [46, -114, 3, 1.9], [26, -100, 2.6, 1.6], [58, -112, 2.6, 1.6], [66, -104, 2.2, 1.4], [20, -108, 2, 1.2]] : [[32, -110, 3, 1.9], [46, -114, 2.8, 1.8]];
    for (const e of ex) almond(c, d * e[0], e[1] + br, e[2], e[3], d * -.2); c.restore();
    /* colmillos largos que gotean */
    const fx = d * 74, fy = -62 + br;
    for (const s of [0, 1]) {
      const bx = fx + d * (6 + s * 7), by = fy + 12, len = 26 + L * 6 + s * 4;
      c.fillStyle = '#efe6d6'; c.beginPath(); c.moveTo(bx - d * 3, by); c.bezierCurveTo(bx + d * 2, by + len * .4, bx + d * 8, by + len * .8, bx + d * 12, by + len); c.bezierCurveTo(bx + d * 8, by + len * .5, bx + d * 6, by + len * .2, bx + d * 4, by); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.28)'; poly(c, [[bx + d * 2, by], [bx + d * 12, by + len], [bx + d * 5, by + len * .3]]); c.fill();
      const ph = (t * .9 + s * .5) % 1; drop(c, bx + d * 12, by + len + ph * 56, 3.4 * (1 - ph * .4), Math.PI / 2, acc, '#fff'); c.globalAlpha = 1;
    }
    if (L < 3) return;
    /* nivel 3: cuernos de hueso, calavera en el abdomen y brasas */
    for (const s of [0, 1]) {
      const bx = d * (14 + s * 36), by = -116 + br, tx = -d * (s ? 4 : 18);
      const hg = c.createLinearGradient(bx, by - 70, bx, by); hg.addColorStop(0, '#2a1218'); hg.addColorStop(.5, '#cdbd9a'); hg.addColorStop(1, '#efe6d0'); c.fillStyle = hg;
      c.beginPath(); c.moveTo(bx - d * 9, by + 4); c.bezierCurveTo(bx - d * 14, by - 26, bx - d * 6, by - 52, bx + tx, by - 78); c.bezierCurveTo(bx - d * 2, by - 54, bx + d * 12, by - 28, bx + d * 10, by + 4); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.25)'; poly(c, [[bx + d * 2, by + 4], [bx + d * 10, by + 4], [bx + d * 12, by - 28], [bx + tx, by - 78]]); c.fill();
    }
    const kx = d * 16 - d * 84, ky = -98 + br; c.save(); c.translate(kx, ky); c.scale(1.5, 1.5);
    c.fillStyle = 'rgba(232,222,190,.92)'; poly(c, [[-14, -16], [-8, -23], [8, -23], [14, -16], [14, -2], [8, 4], [8, 12], [3, 12], [2, 8], [-2, 8], [-3, 12], [-8, 12], [-8, 4], [-14, -2]]); c.fill();
    c.fillStyle = '#14080c'; poly(c, [[-11, -14], [-3, -14], [-2, -5], [-9, -4], [-12, -8]]); c.fill(); poly(c, [[11, -14], [3, -14], [2, -5], [9, -4], [12, -8]]); c.fill(); poly(c, [[0, -4], [3, 2], [-3, 2]]); c.fill();
    c.fillStyle = acc; c.globalAlpha = .55 + .35 * Math.sin(t * 4); poly(c, [[-9, -11], [-5, -11], [-5, -7], [-8, -7]]); c.fill(); poly(c, [[9, -11], [5, -11], [5, -7], [8, -7]]); c.fill(); c.globalAlpha = 1; c.restore();
    for (let i = 0; i < 10; i++) { const u = (t * (.4 + (i % 4) * .12) + i * .31) % 1, ex2 = -d * (30 + (i * 37) % 110), ey = -130 - u * 150; c.globalAlpha = (1 - u) * .9; spark(c, ex2, ey, 2.6 * (1 - u) + .8, t * 2 + i, i % 2 ? acc : '#ff9a3a'); } c.globalAlpha = 1;
  };
  /* figura completa del jefe en coordenadas de araña (suelo en el origen) */
  G_.bossFigure = function (c, b, d, o) {
    o = o || {}; const m = b.avm, L = m.final ? 1 : clampL(m.level), pal = o.pal || (m.final ? 'f' : m.arch);
    const vs = L === 3 ? 1.08 : L === 2 ? 1.04 : 1; if (vs !== 1) c.scale(vs, vs);
    if (L > 1 && !o.noBack) G_.menaceBack(c, b, d, L);
    G_.spider(c, { d, t: o.t || 0, mv: o.mv || 0, hurt: o.hurt || 0, pal, eye: o.eye, col: G_.levelCol(pal, L), seed: o.seed || 0, tt: o.tt || G.t, hat: false });
    G_.bossDeco(c, b, d);
    if (L > 1) G_.menaceFront(c, b, d, L, Math.sin((o.tt || G.t) * 2.4) * 1.2);
  };
  const clampL = v => Math.max(1, Math.min(3, v | 0 || 1));
  function sheetNote(c, x, y, a) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#efe6c8'; poly(c, [[-9, -6], [8, -7], [10, 5], [-8, 6]]); c.fill(); c.fillStyle = 'rgba(0,0,0,.14)'; poly(c, [[2, -7], [8, -7], [10, 5], [0, 5]]); c.fill(); c.fillStyle = '#7a1414'; c.fillRect(-6, -2, 11, 2); c.fillRect(-6, 2, 7, 1.6); c.restore(); }
})();
