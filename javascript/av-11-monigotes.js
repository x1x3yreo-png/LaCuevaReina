
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · Monigotes de la casa
   Las arañas del evento, hechas monigotes de paja y papel (como la quema del año viejo).
   Solo animación: con clic derecho → «Quemar», la mascota Periódico lo quema, se pone feliz y el monigote se recupera.
   Nada se pierde ni se guarda: el objeto sigue siendo tuyo y vuelve a su sitio.
   Ganchos en la casa: AV.mon.tick (cada frame), AV.mon.burn (acción del menú), AV.mon.cur (objeto que se dibuja).
   ===================================================================== */
AV.mon = AV.mon || {};
(function () {
  const G_ = AV.gfx, M = AV.mon, TAU = Math.PI * 2;
  M.st = {}; M.cd = {}; M.cur = null; M.nextAuto = 0; M.lastT = null;
  const T_IGN = .8, T_BURN = 5.4, T_ASH = 6.9, T_END = 8.8;                 // fases (s) de la animación
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = k => 1 - Math.pow(1 - k, 3);
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mix = (a, b, k) => { const A = hex(a), B = hex(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ')'; };
  const R = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const puff = (c, x, y, r, seed) => { const pts = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, k = .75 + R(seed + i) * .5; pts.push([x + Math.cos(a) * r * k, y + Math.sin(a) * r * k * .8]); } G_.poly(c, pts); c.fill(); };

  /* qué araña es cada monigote */
  const SPEC = {
    mn_paper: { pal: 'paper' }, mn_paperw: { pal: 'paper', whip: 1, eye: '#ffd24a' },
    mn_avviejo: { pal: 'f', eye: '#ff8a2a', final: true, form: 2 }
  };
  for (let L = 1; L <= 3; L++) for (const k of ['a', 'b', 'c']) SPEC['mn_av' + L + k] = { pal: k, arch: k, form: L, eye: ({ a: '#ff3a5a', b: '#9aff6a', c: '#ffe05a' })[k] };

  /* pila de leña y paja (no se quema del todo: se chamusca y se recupera) */
  function pile(c, ch, t) {
    const log = mix('#6a4426', '#1e140e', ch), log2 = mix('#8a5c34', '#2a1c12', ch), straw = mix('#e0bf5c', '#3a2c1c', ch), straw2 = mix('#b8943a', '#2a2014', ch);
    for (const [x, a, l] of [[-26, -.1, 34], [24, .12, 36], [0, 0, 40]]) { c.save(); c.translate(x, -6); c.rotate(a); G_.poly(c, [[-l / 2, -4], [l / 2 - 3, -5], [l / 2, 0], [l / 2 - 2, 5], [-l / 2 + 2, 5], [-l / 2 - 1, 1]]); c.fillStyle = log; c.fill(); c.fillStyle = log2; c.fillRect(-l / 2 + 4, -3, l - 10, 1.6); c.restore(); }
    for (let i = 0; i < 26; i++) {
      const a = -Math.PI + i / 25 * Math.PI, rr = 30 + R(i * 3.3) * 14, x = Math.cos(a) * rr * 1.1, y = -4 + Math.sin(a) * rr * .42, l = 8 + R(i) * 9, w = Math.cos(a) * .7 + (R(i + 9) - .5) * .6;
      c.strokeStyle = i % 3 ? straw : straw2; c.lineWidth = 1.7; c.lineCap = 'round'; c.beginPath(); c.moveTo(x * .55, -2); c.quadraticCurveTo(x * .9, y * .2 - 4, x + w * l, y - l * .5); c.stroke();
    }
  }

  /* el monigote: poste, tablón, araña y atados de paja (origen: suelo, centro) */
  function figure(c, id, t) {
    const sp = SPEC[id]; if (!sp) return;
    c.save(); c.lineJoin = 'round';
    c.fillStyle = '#4e3220'; c.fillRect(-4, -54, 8, 46);                                       // poste
    G_.poly(c, [[-4, -24], [-30, -8], [-27, -5], [-4, -17]]); c.fill(); G_.poly(c, [[4, -24], [30, -8], [27, -5], [4, -17]]); c.fill();   // riostras
    G_.poly(c, [[-46, -54], [46, -55], [47, -49], [-45, -48]]); c.fillStyle = '#7a5232'; c.fill(); c.fillStyle = 'rgba(255,220,160,.25)'; c.fillRect(-42, -54, 84, 1.5);
    c.strokeStyle = '#d6c07a'; c.lineWidth = 2; c.lineCap = 'round'; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(s * (10 + i * 2), -50); c.quadraticCurveTo(s * (14 + i * 4), -44 + i, s * (18 + i * 5), -38 + i * 2); c.stroke(); }  // paja asomando
    c.save(); c.translate(0, -50); c.scale(.24, .24);
    if (sp.arch || sp.final) {
      const form = sp.form || 1;
      G_.bossFigure(c, { avm: { arch: sp.arch || 'f', level: sp.final ? 1 : form, final: !!sp.final }, form }, 1,
        { pal: sp.pal, eye: sp.eye, seed: 3, tt: t, noBack: !sp.final });
    } else G_.spider(c, { d: 1, t: 0, mv: 0, pal: sp.pal, eye: sp.eye, whip: !!sp.whip, seed: 3, tt: t, hat: sp.hat ? undefined : false });
    c.restore();
    c.strokeStyle = '#cdb272'; c.lineWidth = 1.6; for (const x of [-22, 22]) { c.beginPath(); c.moveTo(x, -55); c.lineTo(x + 2, -50); c.stroke(); }   // cuerdas
    c.restore();
  }

  /* llamas: lenguas a lo ancho del monigote; inten 0..1 */
  function flames(c, t, inten, seed, lift) {
    if (inten <= .02) return;
    const n = 13;
    for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) {
      const x = -50 + i * (100 / (n - 1)) + (row ? 3.5 : 0) + Math.sin(t * 3 + i + row) * 2.5, mid = 1 - Math.abs(i - (n - 1) / 2) / (n * .8);
      const h = (22 + R(seed + i + row * 7) * 30 + Math.sin(t * 7 + i * 1.9) * 7) * inten * mid * (row ? .7 : 1);
      G_.flame(c, x, -5 - row * 7 - (lift || 0) * row - R(i * 2.7 + row) * 5, 4.5 + 3 * inten, h * 1.7, t + row * .4, i + seed + row * 3, row ? '#ff7a1c' : '#ff4a10', '#ffc23a');
    }
  }
  function embers(c, t, k, n) {
    for (let i = 0; i < n; i++) { const ph = (t * .85 + i * .37) % 1, x = (R(i * 5.1) - .5) * 86 + Math.sin(t * 3 + i) * 7, y = -12 - ph * 120; c.globalAlpha = k * (1 - ph); G_.spark(c, x, y, 2.4 * (1 - ph * .5), t * 3 + i, i % 2 ? '#ffb040' : '#ff7a20'); }
    c.globalAlpha = 1;
  }
  function smoke(c, t, k) { for (let i = 0; i < 6; i++) { const ph = (t * .32 + i / 6) % 1; c.fillStyle = 'rgba(70,64,62,' + (.3 * k * (1 - ph)).toFixed(3) + ')'; puff(c, Math.sin(i * 3.1) * 24 + ph * 14, -34 - ph * 110, 12 + ph * 20, i * 7); } }
  function sparkles(c, t, k) { for (let i = 0; i < 10; i++) { const ph = (t * 1.1 + i * .23) % 1, a = i * 1.9 + t * 2; c.globalAlpha = k * Math.sin(ph * Math.PI); G_.spark(c, Math.cos(a) * (14 + ph * 36), -14 - ph * 100, 3, 0, i % 2 ? '#fff2b0' : '#ffd060'); } c.globalAlpha = 1; }

  /* lienzo auxiliar para chamuscar y encoger el monigote */
  const cv = document.createElement('canvas'); cv.width = 280; cv.height = 230; const oc = cv.getContext('2d'), OX = 140, OY = 200;
  M.draw = function (c, id, t) {
    const uid = M.cur, s = uid && M.st[uid], age = s ? t - s.t0 : -1;
    if (!s || age < 0 || age > T_END) { pile(c, 0, t); figure(c, id, t); return; }
    const k = clamp((age - T_IGN) / (T_BURN - T_IGN), 0, 1);                                 // avance de la quema
    if (age < T_BURN) {
      pile(c, age < T_IGN ? 0 : clamp(k * 1.2, 0, .9), t);
      const sink = age < T_IGN ? 0 : Math.pow(k, 1.9) * 120;
      oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, cv.width, cv.height); oc.save();
      oc.beginPath(); oc.moveTo(0, 0); oc.lineTo(cv.width, 0); oc.lineTo(cv.width, OY - 10);                    // solo se ve lo que aún no cayó entre las brasas
      for (let i = 28; i >= 0; i--) oc.lineTo(i * 10, OY - 10 - (i % 2 ? 6 : 1) * R(i + 2)); oc.closePath(); oc.clip();
      oc.translate(OX, OY + sink); figure(oc, id, t); oc.restore();
      oc.save(); oc.translate(OX, OY); oc.globalCompositeOperation = 'source-atop';
      oc.fillStyle = 'rgba(18,9,5,' + (Math.pow(k, 1.4) * .85).toFixed(3) + ')'; oc.fillRect(-140, -200, 280, 230);
      const g = oc.createLinearGradient(0, -60, 0, -8); g.addColorStop(0, 'rgba(255,110,20,0)'); g.addColorStop(1, 'rgba(255,150,40,' + (.2 + .55 * Math.sin(Math.PI * k)).toFixed(3) + ')'); oc.fillStyle = g; oc.fillRect(-140, -60, 280, 52);
      oc.restore();
      c.drawImage(cv, -OX, -OY);
      c.save(); c.globalAlpha = .82; flames(c, t, age < T_IGN ? age / T_IGN * .55 : .55 + .45 * Math.sin(Math.PI * k), String(uid).length, (1 - k) * 10 + k * 14); c.restore();
      if (age > T_IGN) embers(c, t, .9, 14);
      smoke(c, t, .5 + k * .5);
    } else if (age < T_ASH) {                                                                 // cenizas: solo brasas y humo
      const a = (age - T_BURN) / (T_ASH - T_BURN);
      pile(c, .9 + .1 * a, t); flames(c, t, (1 - a) * .38, 3); embers(c, t, 1 - a, 9); smoke(c, t, 1 - a * .7);
      c.fillStyle = 'rgba(255,120,30,' + (.5 * (1 - a)).toFixed(3) + ')'; for (let i = 0; i < 9; i++) c.fillRect(-34 + i * 8 + R(i) * 4, -9 - R(i + 4) * 4, 3, 2);
    } else {                                                                                  // se recupera: brota de nuevo con destellos
      const a = (age - T_ASH) / (T_END - T_ASH), e = ease(a);
      pile(c, 1 - e, t);
      oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, cv.width, cv.height); oc.save(); oc.translate(OX, OY - 8); oc.scale(.88 + .12 * e, .5 + .5 * e); oc.translate(0, 8); figure(oc, id, t); oc.restore();
      oc.save(); oc.globalCompositeOperation = 'source-atop'; oc.fillStyle = 'rgba(255,236,170,' + ((1 - e) * .65).toFixed(3) + ')'; oc.fillRect(0, 0, cv.width, cv.height); oc.restore();
      c.save(); c.globalAlpha = clamp(a * 2.2, 0, 1); c.drawImage(cv, -OX, -OY); c.restore();
      sparkles(c, t, 1 - a * .5);
    }
  };

  /* wrapper de drawItem: los monigotes se dibujan con su propia animación */
  const _di = drawItem;
  drawItem = function (c, id, x, y, o) {
    if (!SPEC[id]) return _di.apply(this, arguments);
    o = o || {}; c.save(); c.translate(x, y); if (o.f) c.scale(-1, 1); M.draw(c, id, o.t || 0); c.restore();
  };

  /* Quema autónoma: Periódico elige un monigote disponible, se acerca, lo quema y se alegra. */
  M.busy = uid => !!M.st[uid];
  M.burn = function (it, S, HM) {
    const rp = HM.pets.periodico && S.pets.find(p => p.id === 'periodico');
    if (!rp) return { ok: false, msg: 'Solo la mascota Periódico puede quemar el monigote' };
    if (M.st[it.uid] || S.pets.some(p => p.burnUid === it.uid)) return { ok: false, msg: 'Ya se está quemando 🔥' };
    rp.inside = false; rp.sitOn = null; rp.z = 0; rp.eat = 0;
    const side = rp.x < it.x ? -1 : 1;
    rp.st = 'toburn'; rp.burnUid = it.uid; rp.tx = clamp(it.x + side * 58, 40, 920); rp.ty = it.y + 3; rp.tt = 14;
    return { ok: true, msg: 'Periódico va a quemar el monigote 🔥' };
  };
  M.tick = function (S, dt, HM) {
    if (M.lastT === null || S.t < M.lastT) { M.st = {}; M.cd = {}; M.nextAuto = S.t + 5 + Math.random() * 10; }
    M.lastT = S.t;
    for (const rp of S.pets) {
      if (rp.st === 'toburn') {
        const it = HM.placed.find(i => i.uid === rp.burnUid);
        if (!it || M.st[it.uid]) { rp.st = 'idle'; rp.burnUid = null; rp.tt = .5; continue; }
        if (Math.hypot(rp.tx - rp.x, rp.ty - rp.y) < 9) {
          rp.f = it.x >= rp.x ? 1 : -1; rp.st = 'idle'; rp.tt = T_END + .5; rp.hop = .35; M.st[it.uid] = { t0: S.t, pet: rp.id };
          S.fx.push({ x: rp.x + rp.f * 26, y: rp.y - 46, t: 1.3, T: 1.3, txt: '🔥', c: '#ff9a3a', vy: -26 });
        }
      }
    }
    for (const uid of Object.keys(M.st)) {
      const s = M.st[uid], it = HM.placed.find(i => String(i.uid) === uid), rp = S.pets.find(p => p.id === s.pet), age = S.t - s.t0;
      if (!it || age > T_END) {
        delete M.st[uid]; M.cd[uid] = S.t + 22 + Math.random() * 25;
        if (rp && rp.burnUid != null) { rp.burnUid = null; rp.tt = .6 + Math.random(); rp.hop = .4; if (it) for (let h = 0; h < 4; h++) S.fx.push({ x: rp.x + (h - 1.5) * 16, y: rp.y - 70, t: 1.5 + h * .1, T: 1.8, txt: '♥', c: '#ff7aa8', vy: -30 - h * 6 }); }
        continue;
      }
      if (rp && age > T_IGN && age < T_BURN && Math.random() < dt * 2.2) rp.hop = .22;                 // salta de alegría mientras arde
    }
    const rp = HM.pets.periodico && S.pets.find(p => p.id === 'periodico');
    if (!rp || rp.burnUid != null || rp.st === 'toburn' || S.t < M.nextAuto) return;
    const available = HM.placed.filter(it => SPEC[it.id] && !M.st[it.uid] && (M.cd[it.uid] || 0) <= S.t && !S.pets.some(p => p.burnUid === it.uid));
    if (!available.length) return;
    const it = available[Math.floor(Math.random() * available.length)], r = M.burn(it, S, HM);
    if (r.ok) M.nextAuto = S.t + 35 + Math.random() * 25;
  };
})();

