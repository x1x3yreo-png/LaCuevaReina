
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 4/6 · ECONOMÍA Y RECOMPENSAS
   - Diamantes por jefe = base[arquetipo] × multiplicador[nivel] (AV.cfg.reward)
   - Recompensa final: 1.000 ◆ + mascota Periódico (gratis) + trofeos de casa
   - Todo se guarda en el sistema existente: CAMP.dia / CAMP.seen.av (campSave)
     y la casa (HM: mascotas y objetos, hSave).
   ===================================================================== */
AV.eco = AV.eco || {};
Object.assign(AV.eco, {
  bossReward(key) { const m = AV.ent.parse(key); return !m || m.final ? 0 : AV.cfg.reward.base[m.arch] * AV.cfg.reward.mult[m.level]; },
  pay(n) { if (!n) return; CAMP.dia = (CAMP.dia || 0) + n; if (AV.st.run) AV.st.run.earned += n; AV.st.save(); },
  /* la casa (dos habitaciones): la mascota y los trofeos se aseguran en la activa y en las guardadas */
  /* cada personaje recibe mascota y trofeos SOLO en su propia habitación, y solo si él venció al Año Viejo */
  ensureHome() {
    try {
      const id = AV.cfg.pet.id, now = Date.now(), pet = () => ({ s: 100, t: now });
      for (const k of ['p1', 'p2']) {
        if (!AV.st.finalDone(k)) continue;
        if (HM.room === k) {
          if (!HM.pets[id]) HM.pets[id] = pet();
          for (const it of AV.cfg.trophies) if (!(HM.own[it] > 0)) HM.own[it] = 1;
          if (!HM.sel) HM.sel = id;
        } else {
          const o = HM.stash[k] = HM.stash[k] || {}; o.pets = o.pets || {}; if (!o.pets[id]) o.pets[id] = pet(); o.own = o.own || {};
          for (const it of AV.cfg.trophies) if (!(o.own[it] > 0)) o.own[it] = 1;
          if (!o.sel) o.sel = id;
        }
      }
      hSave();
    } catch (e) { console.error('[AV:home]', e); }
  },
  /* se llama al empezar la cinemática final: idempotente (solo paga una vez) */
  grantFinal() {
    const a = AV.st.get(), c = AV.cfg.reward, res = { dia: 0, first: !a.finalPaid, pet: AV.cfg.pet.id, items: AV.cfg.trophies.slice() };
    if (a.finalPaid) { res.dia = c.finalReplay; AV.eco.pay(res.dia); return res; }
    a.finalPaid = true; res.dia = c.final; AV.eco.pay(res.dia); AV.st.save(); AV.eco.ensureHome(); return res;
  }
});
(function () {
  const _cr = cReward;
  cReward = function (b) {
    _cr.apply(this, arguments);
    const m = AV.ent.parse(b && b.key); if (!m || m.final) return;
    const a = AV.st.get(), first = !a.bosses[b.key]; a.bosses[b.key] = 1;
    const n = (first || AV.cfg.reward.repeatBoss) ? AV.eco.bossReward(b.key) : 0;
    if (AV.st.run) AV.st.run.bosses++;
    if (n) { AV.eco.pay(n); showMsg('+' + n + ' ◆ diamantes', 3.2); floatText(b.x, GY - b.h - 30, '+' + n + ' ◆', '#9fe8ff'); SFX.coin && SFX.coin(); } else AV.st.save();
  };
  const _lo = leashOk; leashOk = function () { return _lo.apply(this, arguments) || AV.st.finalDone(CAMP.char); };   // Periódico te acompaña sin pasar por el Arcade
  const _hs = hSwapRoom; hSwapRoom = function () { const r = _hs.apply(this, arguments); AV.eco.ensureHome(); return r; };
  AV.eco.ensureHome();
})();

/* ---------- arte 2D de los trofeos de casa (origen: suelo, centro; el cuadro es de pared y va centrado) ---------- */
AV.eco.art = {
  av_peluche(c, t) {
    const bob = Math.sin(t * 2) * .8;
    c.strokeStyle = '#8a7f5c'; c.lineWidth = 3; c.lineCap = 'round';
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(s * 10, -22 + i * 2); c.quadraticCurveTo(s * (24 + i * 3), -34 + i * 3, s * (28 + i * 4), -2 - i * 1.5); c.stroke(); }
    circ(c, 0, -22, 21, '#d9d3bd'); c.strokeStyle = 'rgba(80,70,50,.45)'; c.lineWidth = 1; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(-14, -22 + i * 5); c.lineTo(14, -22 + i * 5 + (i % 2)); c.stroke(); }
    circ(c, 0, -46 + bob, 13, '#bfb38a'); circ(c, -5, -48 + bob, 3.2, '#fff'); circ(c, 5, -48 + bob, 3.2, '#fff'); circ(c, -5, -48 + bob, 1.6, '#1b1224'); circ(c, 5, -48 + bob, 1.6, '#1b1224');
    c.fillStyle = '#c4281e'; c.beginPath(); c.moveTo(-10, -37 + bob); c.lineTo(10, -37 + bob); c.lineTo(6, -32 + bob); c.lineTo(-6, -32 + bob); c.closePath(); c.fill();
    c.fillStyle = '#14110e'; c.beginPath(); c.ellipse(0, -57 + bob, 15, 3.4, 0, 0, 7); c.fill(); c.fillRect(-9, -72 + bob, 18, 15); c.fillStyle = '#7a1414'; c.fillRect(-9, -62 + bob, 18, 4);
  },
  av_trofeo(c, t) {
    rrect(c, -22, -12, 44, 12, 3, '#4a3220', '#7a5232'); rrect(c, -15, -20, 30, 8, 2, '#c9a24a', '#8a6a24');
    c.fillStyle = '#e0b83a'; c.fillRect(-4, -34, 8, 14); c.beginPath(); c.moveTo(-20, -74); c.lineTo(20, -74); c.quadraticCurveTo(20, -42, 0, -36); c.quadraticCurveTo(-20, -42, -20, -74); c.closePath(); c.fill(); c.strokeStyle = '#8a6a24'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#e0b83a'; c.lineWidth = 4; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 24, -62, 8, 0, 7); c.stroke(); }
    const g = .6 + .4 * Math.sin(t * 3); c.fillStyle = '#fff6c0'; c.globalAlpha = g; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 10, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(Math.cos(a) * r, -58 + Math.sin(a) * r); } c.closePath(); c.fill(); c.globalAlpha = 1;
    c.fillStyle = '#2a1a10'; c.fillRect(-16, -9, 32, 6); c.fillStyle = '#f0d48a'; c.font = '700 5px sans-serif'; c.textAlign = 'center'; c.fillText('SALVADOR DEL PUEBLO', 0, -4.6); c.textAlign = 'left';
  },
  av_cuadro(c, t) {
    rrect(c, -46, -36, 92, 72, 4, '#5a3a1a', '#c9964a'); const g = c.createLinearGradient(0, -30, 0, 30); g.addColorStop(0, '#120a10'); g.addColorStop(.7, '#4a1a0c'); g.addColorStop(1, '#a8420c'); c.fillStyle = g; c.fillRect(-40, -30, 80, 60);
    c.save(); c.beginPath(); c.rect(-40, -30, 80, 60); c.clip();
    for (let i = 0; i < 9; i++) { const x = -38 + i * 9.5, h = 14 + 9 * Math.sin(t * 5 + i * 1.7); c.fillStyle = i % 2 ? '#ffb02a' : '#ff5a14'; c.beginPath(); c.moveTo(x - 5, 30); c.quadraticCurveTo(x - 1, 30 - h * .6, x, 30 - h); c.quadraticCurveTo(x + 2, 30 - h * .6, x + 5, 30); c.fill(); }
    c.strokeStyle = '#0a0608'; c.lineWidth = 2.4; c.lineCap = 'round'; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(s * 6, 2 + i * 2); c.quadraticCurveTo(s * (16 + i * 3), -10 + i * 4, s * (20 + i * 4), 14 - i); c.stroke(); }
    circ(c, 0, 6, 10, '#0a0608'); circ(c, 0, -6, 6, '#0a0608'); c.fillStyle = '#ff9a3a'; for (let i = 0; i < 6; i++) { c.globalAlpha = .6 + .4 * Math.sin(t * 6 + i); c.fillRect(-18 + i * 7, -14 + (i % 3) * 4, 2, 2); } c.globalAlpha = 1;
    c.restore();
  }
};
(function () {
  const _di = drawItem;
  drawItem = function (c, id, x, y, o) {
    const art = AV.eco.art[id]; if (!art) return _di.apply(this, arguments);
    o = o || {}; c.save(); c.translate(x, y); if (o.f) c.scale(-1, 1); art(c, o.t || 0); c.restore();
  };
})();

