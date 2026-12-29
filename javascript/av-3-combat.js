
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 3/6 · COMBATE
   - Solo el fuego daña de verdad (resto ×AV.cfg.fire.offMul, con aviso visual)
   - Loadout de jefes: pistola de fuego forzada + munición de apoyo humano (el arma cuerpo a cuerpo equipada se conserva)
   - Escudo del jefe «Deseos», regeneración «Promesas», vidas del Año Viejo
   - Látigo rompe-escudos (jefes y arañas con látigo), esquiva reactiva
   - Telegrafiado de ataques, formas visuales del Año Viejo
   - Mascota Periódico: atrapa arañas (no jefes) con enfriamiento visible
   Todo el dibujo ocurre sobre ctx (pantalla) con sx(); la lógica usa el
   dt acotado de AV.hooks.
   ===================================================================== */
AV.combat = AV.combat || {};
Object.assign(AV.combat, {
  ELEM: ['snow', 'acid', 'stone', 'fire'],
  ELEM_COL: { snow: '#9fe0ff', acid: '#8cc63f', stone: '#a8a8b4', fire: '#ff7a2b' },
  isFire(o) { return !!((o.k && AV.cfg.fire.kinds.includes(o.k)) || (o.melee && P.sword === 'fire')); },
  hint(b) { if ((b.hintT || 0) < G.t) { b.hintT = G.t + AV.cfg.fire.hintEvery; floatText(b.x, GY - b.h - 14, '¡Solo el fuego daña!', '#ffb060'); } },
  ghost(b) { b.ghosts.push({ x: b.x, dir: b.dir, t: .5 }); },
  /* látigo: rompe el escudo de objeto y las runas protectoras y luego hiere */
  lash(ox, reach, dir, dmg, srcX) {
    G.fx.push({ k: 'shock', x: ox + dir * reach * .5, t: .3, r: 90 }); SFX.boom(); G.shake = Math.max(G.shake || 0, 7);
    const rel = (P.x + 14 - ox) * dir;
    if (P.hp <= 0 || rel < -20 || rel > reach || P.y + P.h < GY - 60) { floatText(P.x, P.y - 30, 'esquivado', '#9fe0ff'); return false; }
    let broke = false;
    if (P.shieldT > 0) { P.shieldT = 0; P.shieldHP = 0; broke = true; }
    if (C.fire && C.fire.on) { C.fire.on = false; C.fire.rech = 7; C.fire.hp = 0; broke = true; }
    if (broke) { showMsg('¡El látigo rompió tu escudo!', 2.4); floatText(P.x, P.y - 40, '¡Escudo roto!', '#ff8a5a'); }
    cBossHurtP(dmg, srcX); return true;
  },
  /* loadout de jefes: pistola de fuego + apoyo humano; el arma cuerpo a cuerpo es la equipada */
  fireLoadout() {
    if (!P.weapons.includes('pistol')) P.weapons.unshift('pistol');
    P.wi = P.weapons.indexOf('pistol'); P.ammo = Math.max(P.ammo, 70); P.torch = Math.max(P.torch, 3);
    if (!(P.poss > 0) && typeof cSwordSel === 'function') P.sword = cSwordSel(CAMP.gear) || P.sword;
  },
  nextForm(b) {
    b.hp = b.max; AV.ent.setForm(b, b.form + 1); cEnd(b, 2.2, 2.2); b.exposed = 0; b.hideT = 0;
    G.projs = G.projs.filter(p => p.o === 'p'); for (const e of G.enemies) if (e.hp > 0) e.hp = 0; C.haz.length = 0;
    G.shake = 16; SFX.roar(); G.fx.push({ k: 'shock', x: b.x, t: .6, r: 260 });
    showMsg(b.form === 2 ? '¡El Año Viejo se agrieta! Segunda vida' : '¡Arde por dentro! Última vida', 3);
  },
  bossName(b) {
    const m = b.avm; let s = BOSS[b.key].n;
    if (m.final) s += ' ' + '♥'.repeat(4 - b.form) + '♡'.repeat(b.form - 1);
    return s + ' · 🔥 solo fuego';
  },
  bossTick(b, dt) {
    const live = b.st !== 'dying' && b.st !== 'enter', m = b.avm;
    if (b.regenT > 0 && live) { b.regenT -= dt; b.hp = Math.min(b.max, b.hp + b.max * m.regen * dt); }
    if (b.hideT > 0) b.hideT -= dt; b.d.invis = b.hideT > 0 && live;
    const sh = b.avShield; if (sh && !sh.on && live) { sh.t -= dt; if (sh.t <= 0) { sh.on = true; sh.hp = sh.max; floatText(b.x, GY - b.h - 14, 'Escudo recargado', '#d6a8ff'); } }
    for (const g of b.ghosts) g.t -= dt; b.ghosts = b.ghosts.filter(g => g.t > 0);
    b.dodgeCd -= dt;
    if (m.final && live && b.st === 'rest' && b.dodgeCd <= 0) {   // esquiva reactiva a tus disparos
      const pr = G.projs.find(p => p.o === 'p' && Math.abs(p.x - b.x) < 260 && Math.sign(p.vx) === Math.sign(b.x - p.x));
      if (pr) { b.dodgeCd = 3.4 - .5 * (b.form - 1); AV.combat.ghost(b); b.x = clamp(b.x + (Math.random() < .5 ? -1 : 1) * 210, 90, C.w - 90); floatText(b.x, GY - b.h - 14, '¡Esquiva!', '#fff'); }
    }
    const nm = AV.combat.bossName(b); if (b._nm !== nm) { b._nm = nm; const el = $('bossname'); if (el) el.textContent = nm; }
  }
});

/* ---------- daño al jefe: solo fuego, escudo, interrupción y vidas ---------- */
(function () {
  const _db = cDmgBoss;
  cDmgBoss = function (b, d, o) {
    if (!b || !b.avm) return _db.apply(this, arguments);
    o = o || {};
    if (!b.alive || b.st === 'enter' || b.st === 'dying' || b.rolling || (b.atk === 'ceil' && b.st === 'act' && b.yo > 20)) return _db.call(this, b, d, o);
    const cb = AV.combat;
    if (!cb.isFire(o)) { d *= AV.cfg.fire.offMul; cb.hint(b); }
    if (b.hideT > 0) b.reveal = Math.max(b.reveal, .7);
    const sh = b.avShield;
    if (sh && sh.on) {                                         // el escudo absorbe hasta romperse
      sh.hp -= d; b.flash = .1; if (!o.stream) SFX.hit();
      if (sh.hp <= 0) { sh.on = false; sh.hp = 0; sh.t = 6; G.shake = 8; showMsg('¡Escudo roto! Dispara ahora', 2); cBossRecoil(b); }
      return true;
    }
    if (b.regenT > 0) { b.regenDmg += d; if (b.regenDmg >= b.max * .05) { b.regenT = 0; cEnd(b, 1.2, 1.6); floatText(b.x, GY - b.h - 14, '¡Interrumpida!', '#9fffb0'); G.shake = 6; SFX.boom(); } }
    if (b.avm.final && b.hp - d <= 0 && b.form < 3) { _db.call(this, b, Math.max(0, b.hp - 1), o); cb.nextForm(b); return true; }
    const r = _db.call(this, b, d, o);
    if (r && !b.avm.final && b.phase === 1 && b.hp > 0 && b.hp <= b.max * .5) { b.phase = 2; b.idx = 0; G.shake = 10; SFX.roar(); showMsg('¡Se enfurece!', 2.2); }
    return r;
  };
  const _ba = cBossAI;
  cBossAI = function (b, dt) { if (b && b.avm && !b.done) AV.combat.bossTick(b, Math.min(dt, AV.cfg.dt.max)); return _ba.apply(this, arguments); };
  const _bb = cBuildArena;
  cBuildArena = function () { _bb.apply(this, arguments); if (AV.st.cur()) AV.combat.fireLoadout(); };
  const _bc = cBossCard;
  cBossCard = function (key) {
    _bc.apply(this, arguments);
    if (!AV.ent.parse(key)) return; const g = $('bgo'); if (!g) return; const o = g.onclick;
    g.onclick = function () { o.apply(this, arguments); showMsg('🔥 Solo el fuego daña: usa la pistola de fuego', 3.6); };
  };
})();

/* ---------- arañas con látigo (paperw) ---------- */
AV.hook('upd', 'ewhip', dt => {
  for (const e of G.enemies) {
    if (e.hp <= 0 || !e.T || !e.T.whip) continue;
    e.whCd = (e.whCd === undefined ? 1.5 + Math.random() * 2 : e.whCd) - dt;
    if (e.frozen > 0) { e.whT = 0; continue; }
    if (e.whT > 0) { e.whT -= dt; if (e.whT <= 0) AV.combat.lash(e.x + e.w / 2, 300, e.whDir, 12, e.x); continue; }
    const ad = Math.abs(P.x + 14 - (e.x + e.w / 2));
    if (e.whCd <= 0 && ad < 300 && ad > 60 && e.on) { e.whT = .75; e.whDir = Math.sign(P.x + 14 - (e.x + e.w / 2)) || 1; e.whCd = AV.ent.sc().whip; }
  }
});

/* ---------- dibujo: telegrafiado, escudo, promesa, formas del Año Viejo ---------- */
AV.draw = {
  inBoss(b, fn) { ctx.save(); ctx.translate(sx(b.x), GY - b.yo); const s = b.w / 200; ctx.scale(s, s); fn(b.dir); ctx.restore(); },
  hat(d) { ctx.fillStyle = '#14110e'; ctx.beginPath(); ctx.ellipse(d * 34, -118, 38, 8, -.08 * d, 0, 7); ctx.fill(); ctx.fillRect(d * 34 - 24, -158, 48, 40); ctx.fillStyle = '#7a1414'; ctx.fillRect(d * 34 - 24, -128, 48, 9); ctx.fillStyle = '#e8dcb4'; ctx.font = '700 9px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('AÑO', d * 34, -135); ctx.textAlign = 'left'; ctx.fillStyle = '#14110e'; ctx.beginPath(); ctx.ellipse(d * 34, -158, 24, 5, 0, 0, 7); ctx.fill(); },
  scraps(d) { ctx.save(); ctx.globalAlpha = .55; ctx.fillStyle = '#efe6c8'; ctx.strokeStyle = '#6a604a'; ctx.lineWidth = 1; for (let i = 0; i < 5; i++) { const x = -d * (112 - i * 26), y = -118 + (i % 2) * 40; ctx.save(); ctx.translate(x, y); ctx.rotate(i * 1.1); ctx.fillRect(-12, -8, 24, 16); for (let k = -4; k <= 4; k += 4) { ctx.beginPath(); ctx.moveTo(-9, k); ctx.lineTo(9, k); ctx.stroke(); } ctx.restore(); } ctx.restore(); },
  cracks(d, n) { ctx.save(); ctx.strokeStyle = '#ff8a2a'; ctx.shadowColor = '#ff5a10'; ctx.shadowBlur = 12; ctx.lineWidth = 3; const P0 = [[-d * 60, -138, -d * 52, -112, -d * 70, -96, -d * 58, -70, -d * 74, -52], [-d * 20, -130, -d * 30, -104, -d * 8, -90, -d * 22, -64], [d * 28, -112, d * 40, -92, d * 26, -78, d * 38, -56], [-d * 96, -100, -d * 84, -84, -d * 98, -70], [d * 52, -120, d * 60, -100, d * 48, -88]];
    for (let i = 0; i < n; i++) { const q = P0[i]; ctx.beginPath(); ctx.moveTo(q[0], q[1]); for (let k = 2; k < q.length; k += 2) ctx.lineTo(q[k], q[k + 1]); ctx.stroke(); } ctx.restore(); },
  embers(b, n) { ctx.save(); for (let i = 0; i < n; i++) { const t = (G.t * (.5 + (i % 5) * .13) + i * .37) % 1, x = Math.sin(i * 12.9 + G.t * .7) * 120, y = -30 - t * 190; ctx.globalAlpha = (1 - t) * .9; ctx.fillStyle = i % 3 ? '#ff9a3a' : '#ffd86a'; ctx.beginPath(); ctx.arc(x, y, 2.6 * (1 - t) + .8, 0, 7); ctx.fill(); } ctx.restore(); },
  boss(b) {
    const m = b.avm, D0 = AV.draw, ELc = AV.combat.ELEM_COL;
    for (const g of b.ghosts) { ctx.save(); ctx.globalAlpha = g.t * .5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(sx(g.x), GY - 70, b.w * .55, b.h * .55, 0, 0, 7); ctx.fill(); ctx.restore(); }
    if (b.st === 'tele' || b.st === 'act') {
      const pulse = .22 + .2 * Math.sin(G.t * 18), x = sx(b.x), d = b.dir;
      if (b.atk === 'whip') {                                   // línea del látigo marcada en el suelo
        const x0 = x + d * b.w * .4;
        ctx.fillStyle = b.st === 'tele' ? 'rgba(255,196,60,' + pulse + ')' : 'rgba(255,255,255,.55)'; ctx.fillRect(d > 0 ? x0 : x0 - 440, GY - 60, 440, 60);
        ctx.strokeStyle = 'rgba(255,230,140,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0, GY - 50); ctx.quadraticCurveTo(x0 + d * 220, GY - 120 + (b.st === 'act' ? 80 : 0), x0 + d * 440, GY - 6); ctx.stroke();
      }
      if (b.atk === 'avbolt' && b.st === 'tele') { ctx.fillStyle = 'rgba(255,255,120,' + pulse + ')'; ctx.fillRect(0, GY - 6, W, 6); }
      if (b.atk === 'elem' && b.st === 'tele') { const k = AV.combat.ELEM[((b.elemI || 0) + 1) % 4], pr = Math.min(1, 1 - b.t / (b.tele0 || 1)); ctx.fillStyle = ELc[k]; ctx.shadowColor = ELc[k]; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(x + d * b.w * .38, GY - b.yo - b.h * .6, 6 + 14 * pr, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
      if (b.atk === 'rain' && b.st === 'tele') { ctx.fillStyle = 'rgba(255,255,255,' + pulse * .5 + ')'; ctx.fillRect(0, 0, W, 8); for (let i = 0; i < 9; i++) { const rx = sx(P.x + 14 + (i - 4) * 90); ctx.fillStyle = 'rgba(0,0,0,' + (.18 + pulse * .4) + ')'; ctx.beginPath(); ctx.ellipse(rx, GY + 2, 26, 6, 0, 0, 7); ctx.fill(); } }
      if (b.atk === 'firewave' && b.st === 'tele') { ctx.fillStyle = 'rgba(255,110,30,' + pulse + ')'; ctx.fillRect(d > 0 ? x : x - 640, GY - 8, 640, 8); }
      if (b.atk === 'fireb' && b.st === 'tele') { ctx.fillStyle = 'rgba(255,120,40,' + pulse + ')'; ctx.beginPath(); ctx.arc(x + d * b.w * .38, GY - b.yo - b.h * .6, 18, 0, 7); ctx.fill(); }
    }
    if (b.regenT > 0 || (b.st === 'tele' && b.atk === 'promise')) {   // promesa: brillo verde + partículas (indicador de que puedes interrumpir)
      const tele = b.st === 'tele', a = tele ? .35 + .3 * Math.sin(G.t * 14) : .5 + .2 * Math.sin(G.t * 9);
      D0.inBoss(b, () => { ctx.shadowColor = '#7dff9a'; ctx.shadowBlur = 26; ctx.strokeStyle = 'rgba(125,255,154,' + a + ')'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(0, -80, 150, 100, 0, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
        for (let i = 0; i < 16; i++) { const t = (G.t * .8 + i * .21) % 1, px = Math.sin(i * 7.1) * 120, py = -10 - t * 170; ctx.globalAlpha = (1 - t) * .9; ctx.fillStyle = '#b8ffc8'; ctx.fillRect(px - 2, py - 6, 4, 12); ctx.fillRect(px - 6, py - 2, 12, 4); } });
    }
    const sh = b.avShield;
    if (sh) D0.inBoss(b, () => { const r = sh.hp / sh.max;
      if (sh.on) { ctx.fillStyle = 'rgba(190,120,255,' + (.07 + .1 * r) + ')'; ctx.strokeStyle = 'rgba(214,168,255,' + (.35 + .4 * r) + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(0, -80, 152, 106, 0, 0, 7); ctx.fill(); ctx.stroke(); }
      else { ctx.strokeStyle = 'rgba(214,168,255,' + (.18 + .25 * Math.abs(Math.sin(G.t * 12))) + ')'; ctx.setLineDash([10, 16]); ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -80, 152, 106, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]); } });
    if (m.final) D0.inBoss(b, d => {
      D0.scraps(d);
      if (b.form >= 2) D0.cracks(d, b.form === 2 ? 3 : 5);
      if (b.form >= 3) { ctx.fillStyle = 'rgba(255,40,10,' + (.1 + .05 * Math.sin(G.t * 6)) + ')'; ctx.beginPath(); ctx.ellipse(0, -80, 170, 120, 0, 0, 7); ctx.fill(); }
      if (b.form >= 2) D0.embers(b, b.form === 2 ? 9 : 22);
      D0.hat(d);
      if (b.form >= 3) { ctx.save(); ctx.translate(d * 34, -160); for (let i = 0; i < 5; i++) { const fl = 14 + 8 * Math.sin(G.t * 9 + i * 2); ctx.fillStyle = i % 2 ? '#ffd86a' : '#ff6a1a'; ctx.beginPath(); ctx.moveTo(-18 + i * 9, 0); ctx.quadraticCurveTo(-18 + i * 9 + 4, -fl, -18 + i * 9, -fl * 1.8); ctx.quadraticCurveTo(-18 + i * 9 - 5, -fl, -18 + i * 9, 0); ctx.fill(); } ctx.restore(); }
    });
  }
};
(function () {
  const _dr = cDrawBoss;
  cDrawBoss = function (b) { _dr.apply(this, arguments); if (b && b.avm && (b.alive || b.st === 'dying')) { AV.draw.deco(b); AV.draw.boss(b); } };
})();
/* Araña periódico: abdomen de titulares arrugados, cabeza de tinta, gorro de papel y (paperw) látigo de periódico enrollado */
AV.draw.paper = function (e) {
  const T = e.T, x = sx(e.x + e.w / 2), y = e.y + e.h * .55, d = e.dir || 1; if (x < -100 || x > W + 100) return;
  const w = e.w, h = e.h, yb = y - Math.abs(Math.sin(e.anim || 0)) * 2, hurt = e.hurt > 0, frz = e.frozen > 0, id = (e.home | 0) % 7;
  ctx.save(); legs(x, y, 8, w * .95, '#2a2418', e.anim, w > 44 ? 3 : 2.4);
  if (T.whip) {                                           // látigo de periódico enrollado: se levanta y brilla al cargarse
    const up = e.whT > 0 ? Math.min(1, (.75 - e.whT) / .5) : 0; ctx.lineCap = 'round'; ctx.strokeStyle = up ? '#ffe9a8' : '#d8cc9e'; ctx.lineWidth = 4.5; if (up) { ctx.shadowColor = '#ffb02a'; ctx.shadowBlur = 12; }
    ctx.beginPath(); ctx.moveTo(x - d * w * .4, yb - 4); ctx.bezierCurveTo(x - d * w * .9, yb - 26 - up * 34, x - d * w * 1.3, yb + 8, x - d * w * (1.5 + up * .35), yb - 14 - up * 30); ctx.stroke(); ctx.shadowBlur = 0;
    ctx.strokeStyle = '#3a3020'; ctx.lineWidth = 1; ctx.setLineDash([3, 4]); ctx.stroke(); ctx.setLineDash([]);
  }
  const ax = x - d * w * .16, rw = w * .46, rh = h * .54, g = ctx.createLinearGradient(0, yb - rh, 0, yb + rh);
  g.addColorStop(0, hurt ? '#fff' : '#f4ecd2'); g.addColorStop(1, hurt ? '#fff' : T.whip ? '#bfb27c' : '#cfc49a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ax, yb, rw, rh, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.ellipse(ax, yb, rw, rh, 0, 0, 7); ctx.clip();
  ctx.fillStyle = 'rgba(30,26,18,.78)'; ctx.fillRect(ax - rw * .8, yb - rh * .78, rw * 1.6 * (.55 + (id % 3) * .15), rh * .2);          // titular
  ctx.fillStyle = 'rgba(80,74,60,.5)'; ctx.fillRect(ax + rw * .12, yb - rh * .42, rw * .55, rh * .5);                                      // foto
  for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(40,34,24,.45)'; ctx.fillRect(ax - rw * .8, yb - rh * .42 + i * rh * .17, rw * (.5 + ((i * 7 + id) % 4) * .08), 1.5); }
  ctx.strokeStyle = 'rgba(90,80,55,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ax - rw * .3, yb - rh); ctx.lineTo(ax - rw * .05, yb + rh); ctx.moveTo(ax + rw * .45, yb - rh); ctx.lineTo(ax + rw * .3, yb + rh); ctx.stroke(); ctx.restore();
  ctx.strokeStyle = '#5a503a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(ax, yb, rw, rh, 0, 0, 7); ctx.stroke();
  const hx = x + d * w * .3, hy = yb - 3; ctx.fillStyle = hurt ? '#fff' : '#2b2720'; ctx.beginPath(); ctx.ellipse(hx, hy, w * .2, h * .38, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#f4efe0'; ctx.strokeStyle = '#6a604a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(hx - w * .16, hy - h * .3); ctx.lineTo(hx, hy - h * .78); ctx.lineTo(hx + w * .16, hy - h * .3); ctx.closePath(); ctx.fill(); ctx.stroke();  // gorro de papel
  const ec = T.whip ? '#ffd24a' : '#ff5a2a'; ctx.fillStyle = ec; ctx.shadowColor = ec; ctx.shadowBlur = 8; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(hx + d * w * .08, hy - 2 + s * 4, 2.6, 2.2, 0, 0, 7); ctx.fill(); } ctx.shadowBlur = 0;
  ctx.fillStyle = '#f4efe0'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(hx + d * w * .16, hy + 4 + s * 3); ctx.lineTo(hx + d * w * .26, hy + 9 + s * 3); ctx.lineTo(hx + d * w * .14, hy + 8 + s * 3); ctx.fill(); }
  if (e.slowT > 0) { ctx.fillStyle = 'rgba(120,200,255,.3)'; ctx.fillRect(x - w / 2, e.y, w, h); } if (frz) { ctx.fillStyle = 'rgba(190,235,255,.45)'; ctx.fillRect(x - w / 2, e.y, w, h); }
  ctx.restore();
  if (e.max && e.hp < e.max) { const bx = x - 16; ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, e.y - 11, 34, 6); ctx.fillStyle = '#e0364d'; ctx.fillRect(bx, e.y - 10, 32 * e.hp / e.max, 4); }
};
(function () { const _ds = cDrawSpider; cDrawSpider = function (e) { if (e && (e.type === 'paper' || e.type === 'paperw')) return AV.draw.paper(e); return _ds.apply(this, arguments); }; })();

/* decoración propia de cada jefe: Malos Deseos (cuernos de tinta y deseos flotantes), Promesas (reloj roto),
   Deseos (corona de estrella y orbes), Año Viejo (máscara de viejo con bigote y paja) */
AV.draw.deco = function (b) {
  const m = b.avm, D0 = AV.draw;
  D0.inBoss(b, d => {
    ctx.save(); ctx.beginPath(); ctx.ellipse(-d * 62, -82, 76, 60, 0, 0, 7); ctx.clip(); ctx.globalAlpha = .38; ctx.fillStyle = '#2a2418';           // páginas impresas sobre el abdomen
    for (let i = 0; i < 7; i++) ctx.fillRect(-d * 62 - 60, -128 + i * 14, 60 + (i * 37) % 50, 2); ctx.restore();
    if (m.arch === 'a') {
      ctx.fillStyle = '#14110e'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 34 + s * 14, -112); ctx.quadraticCurveTo(d * 34 + s * 34, -150, d * 34 + s * 20, -168); ctx.quadraticCurveTo(d * 34 + s * 20, -136, d * 34 + s * 6, -110); ctx.fill(); }
      for (let i = 0; i < 5; i++) { const a = G.t * .9 + i * 1.26; ctx.save(); ctx.translate(-d * 62 + Math.cos(a) * 128, -90 + Math.sin(a) * 78); ctx.rotate(a); ctx.fillStyle = '#efe6c8'; ctx.fillRect(-9, -6, 18, 12); ctx.fillStyle = '#7a1414'; ctx.fillRect(-6, -2, 12, 2); ctx.restore(); }
    } else if (m.arch === 'b') {
      const cx = -d * 62, cy = -84; ctx.fillStyle = '#e8f0d0'; ctx.strokeStyle = '#3a4a2a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#3a4a2a'; ctx.lineWidth = 2; for (let i = 0; i < 12; i++) { const a = i * .5236; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 28, cy + Math.sin(a) * 28); ctx.lineTo(cx + Math.cos(a) * 33, cy + Math.sin(a) * 33); ctx.stroke(); }
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 3, cy - 22); ctx.moveTo(cx, cy); ctx.lineTo(cx + 15, cy + 9); ctx.stroke();
      ctx.strokeStyle = '#ff7a2a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx - 20, cy - 26); ctx.lineTo(cx - 6, cy - 6); ctx.lineTo(cx - 16, cy + 6); ctx.lineTo(cx - 4, cy + 30); ctx.stroke();      // grieta: promesa rota
      ctx.strokeStyle = '#bfa24a'; ctx.lineWidth = 3; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(d * 34 + (i - 1.5) * 12, -52 + (i % 2) * 5, 5, 0, 7); ctx.stroke(); }                       // eslabones rotos
    } else if (m.arch === 'c') {
      ctx.fillStyle = '#ffd86a'; ctx.shadowColor = '#ffb02a'; ctx.shadowBlur = 10; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(d * 34 + i * 12 - 6, -112); ctx.lineTo(d * 34 + i * 12, -138 + Math.abs(i) * 7); ctx.lineTo(d * 34 + i * 12 + 6, -112); ctx.fill(); } ctx.shadowBlur = 0;
      const cl = AV.combat.ELEM_COL; AV.combat.ELEM.forEach((k, i) => { const a = G.t * 1.6 + i * 1.5708; ctx.fillStyle = cl[k]; ctx.shadowColor = cl[k]; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(-d * 62 + Math.cos(a) * 118, -86 + Math.sin(a) * 74, 6, 0, 7); ctx.fill(); }); ctx.shadowBlur = 0;
    } else if (m.final) {
      const cx = -d * 62, cy = -84; ctx.strokeStyle = '#d8b84a'; ctx.lineWidth = 2; for (let i = 0; i < 14; i++) { const a = i * .45 + .2; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 70, cy + Math.sin(a) * 52); ctx.lineTo(cx + Math.cos(a) * (84 + (i % 3) * 5), cy + Math.sin(a) * (62 + (i % 3) * 5)); ctx.stroke(); }  // paja
      ctx.fillStyle = '#eadfc4'; ctx.strokeStyle = '#5a4a30'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(cx, cy, 31, 38, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#0e0a08'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(cx + s * 11, cy - 8, 6, 8, 0, 0, 7); ctx.fill(); } const gl = b.form >= 2 ? '#ff7a2a' : '#c88a3a'; ctx.fillStyle = gl; ctx.shadowColor = gl; ctx.shadowBlur = 8; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + s * 11, cy - 8, 2.6, 0, 7); ctx.fill(); } ctx.shadowBlur = 0;
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 3; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx + s * 19, cy - 20); ctx.lineTo(cx + s * 4, cy - 15); ctx.stroke(); } ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx - 4, cy + 10); ctx.lineTo(cx + 3, cy + 10); ctx.stroke();
      ctx.fillStyle = '#f6f2e6'; ctx.beginPath(); ctx.moveTo(cx, cy + 14); ctx.quadraticCurveTo(cx - 30, cy + 10, cx - 26, cy + 26); ctx.quadraticCurveTo(cx - 10, cy + 18, cx, cy + 20); ctx.quadraticCurveTo(cx + 10, cy + 18, cx + 26, cy + 26); ctx.quadraticCurveTo(cx + 30, cy + 10, cx, cy + 14); ctx.fill(); ctx.stroke();   // bigote
      if (b.form >= 2) { ctx.strokeStyle = '#ff8a2a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 14, cy - 34); ctx.lineTo(cx - 4, cy - 12); ctx.moveTo(cx + 18, cy - 28); ctx.lineTo(cx + 10, cy + 2); ctx.stroke(); }
    }
  });
};
AV.hook('draw', 'entfx', () => {
  for (const e of G.enemies) {
    if (e.hp <= 0) continue;
    if (e.silk) { const x = sx(e.x + e.w / 2); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x, e.y + 4); ctx.stroke(); }
    if (e.whT > 0) { const x0 = sx(e.x + e.w / 2), pulse = .22 + .2 * Math.sin(G.t * 20); ctx.fillStyle = 'rgba(255,196,60,' + pulse + ')'; ctx.fillRect(e.whDir > 0 ? x0 : x0 - 300, GY - 60, 300, 60); }
  }
});

/* ---------- mascota Periódico: vuela y atrapa arañas (no jefes) ---------- */
AV.pet = { cd: 3, fx: [] };
AV.pet.active = () => { try { return petOn() && PM.pet === AV.cfg.pet.id; } catch (e) { return false; } };
AV.hook('upd', 'pet', dt => {
  const pp = AV.pet; for (const f of pp.fx) f.t += dt; pp.fx = pp.fx.filter(f => f.t < f.T);
  if (!AV.pet.active()) return;
  pp.cd = Math.max(0, pp.cd - dt); if (pp.cd > 0) return;
  const px = P.x + 14, list = G.enemies.filter(e => e.hp > 0 && e.type !== 'kidnap' && e.type !== 'aqua' && Math.abs(e.x + e.w / 2 - px) < AV.cfg.pet.range).sort((a, b) => Math.abs(a.x - px) - Math.abs(b.x - px));
  if (!list.length) return;
  const e = list[0]; pp.cd = AV.cfg.pet.cd; pp.fx.push({ x: e.x + e.w / 2, y: e.y, t: 0, T: 1.2, col: (e.T && e.T.col) || '#ccc', px: PM.x, py: PM.y - 34 });
  G.enemies.splice(G.enemies.indexOf(e), 1); floatText(e.x, e.y - 16, '¡Periódico la atrapó!', '#fff3c4'); SFX.coin && SFX.coin();
}, true);
AV.hook('draw', 'pet', () => {
  const pp = AV.pet;
  for (const f of pp.fx) { const u = f.t / f.T, x = sx(f.x) + (sx(f.px) - sx(f.x)) * Math.min(1, u * 2) * .4, y = f.y - 20 - u * (f.y + 120); ctx.save(); ctx.translate(x, y); ctx.rotate(u * 7); ctx.globalAlpha = 1 - u * .6; ctx.fillStyle = '#efe6c8'; ctx.strokeStyle = '#6a604a'; ctx.lineWidth = 1; ctx.fillRect(-14, -12, 28, 24); ctx.strokeRect(-14, -12, 28, 24); ctx.fillStyle = f.col; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill(); ctx.restore(); }
  if (!AV.pet.active()) return;
  const x = sx(PM.x), y = PM.y - 30, fl = Math.sin(G.t * 16) * .5 + .5;
  ctx.save(); ctx.translate(x, y); for (const s of [-1, 1]) { ctx.save(); ctx.scale(s, 1); ctx.rotate(-.5 - fl * .5); ctx.fillStyle = 'rgba(245,240,220,.92)'; ctx.strokeStyle = '#6a604a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(30, -6); ctx.lineTo(26, 12); ctx.lineTo(6, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); } ctx.restore();
  const ready = pp.cd <= 0, pr = ready ? 1 : 1 - pp.cd / AV.cfg.pet.cd;                      // enfriamiento visible
  ctx.save(); ctx.translate(x, y - 38); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.stroke(); ctx.strokeStyle = ready ? '#9fffb0' : '#ffd36a'; ctx.beginPath(); ctx.arc(0, 0, 9, -Math.PI / 2, -Math.PI / 2 + pr * Math.PI * 2); ctx.stroke();
  if (!ready) { ctx.fillStyle = '#fff'; ctx.font = '700 10px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(pp.cd), 0, 3.5); } ctx.restore();
}, true);

