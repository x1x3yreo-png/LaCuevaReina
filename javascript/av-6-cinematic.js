
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 6/6 · CINEMÁTICA FINAL
   Máquina de estados: burning → promise_dialog → celebration → rewards_modal
   Canvas propio (superpuesto), dt acotado, clic/Espacio avanza, Esc salta.
   Las recompensas se conceden (idempotente) al empezar.
   ===================================================================== */
AV.cine = AV.cine || {};
Object.assign(AV.cine, {
  S: null,
  LINES: ['Me queman cada año… y cada año vuelvo.', 'Prometo regresar el próximo año. Las promesas incumplidas siempre vuelven conmigo.', 'Hasta entonces… disfruten su tregua, pequeños.'],
  start() {
    const res = AV.eco.grantFinal(); AV.st.markCleared(AV.cfg.final);
    const el = document.createElement('div'); el.id = 'avcine'; el.style.cssText = 'position:fixed;inset:0;z-index:10050;background:#05030a;display:flex;align-items:center;justify-content:center';
    const cv = document.createElement('canvas'); cv.width = 960; cv.height = 540; cv.style.cssText = 'max-width:100%;max-height:100%;aspect-ratio:16/9;width:100%;object-fit:contain';
    const sk = document.createElement('button'); sk.className = 'btn'; sk.textContent = 'Saltar ▶'; sk.style.cssText = 'position:absolute;right:12px;top:12px;z-index:2';
    el.append(cv, sk); document.body.appendChild(el);
    const S = AV.cine.S = { el, cv, c: cv.getContext('2d'), res, st: 'burning', t: 0, line: 0, parts: [], fw: 0, last: performance.now(), raf: 0, dead: false, seed: 1 };
    const adv = () => AV.cine.next(); cv.onclick = adv;
    S.key = e => { if (e.key === 'Escape') AV.cine.go('rewards_modal'); else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); adv(); } };
    addEventListener('keydown', S.key); sk.onclick = e => { e.stopPropagation(); AV.cine.go('rewards_modal'); };
    try { SFX.roar(); } catch (e) { }
    S.raf = requestAnimationFrame(AV.cine.loop);
  },
  go(st) { const S = AV.cine.S; if (!S || S.dead) return; S.st = st; S.t = 0; S.line = 0; S.parts.length = 0; if (st === 'rewards_modal') AV.cine.rewards(); },
  next() { const S = AV.cine.S; if (!S) return; if (S.st === 'promise_dialog') { if (S.line < AV.cine.LINES.length - 1) S.line++; else AV.cine.go('celebration'); } else if (S.st === 'burning' && S.t > 2) AV.cine.go('promise_dialog'); else if (S.st === 'celebration' && S.t > 3) AV.cine.go('rewards_modal'); },
  loop(ts) {
    const S = AV.cine.S; if (!S || S.dead) return; const dt = Math.min(.05, (ts - S.last) / 1000); S.last = ts; S.t += dt;
    if (S.st === 'burning' && S.t > 7) AV.cine.go('promise_dialog'); else if (S.st === 'celebration' && S.t > 9) AV.cine.go('rewards_modal');
    if (S.st !== 'rewards_modal') { AV.cine.update(S, dt); AV.cine.draw(S); }
    S.raf = requestAnimationFrame(AV.cine.loop);
  },
  rnd(S) { S.seed = (S.seed * 16807) % 2147483647; return S.seed / 2147483647; },
  spawn(S, p) { if (S.parts.length < 600) S.parts.push(p); },
  update(S, dt) {
    const r = () => AV.cine.rnd(S);
    if (S.st === 'burning' || S.st === 'promise_dialog') {
      const k = S.st === 'burning' ? Math.min(1, S.t / 5) : 1;
      for (let i = 0; i < 4 + k * 8; i++) AV.cine.spawn(S, { x: 560 + (r() - .5) * 200 * (1 - k * .3), y: 400 - r() * 120, vx: (r() - .5) * 40, vy: -60 - r() * 120, l: .8 + r(), T: 1.6, c: r() < .5 ? '#ff6a1a' : '#ffd86a', s: 3 + r() * 5, k: 'f' });
      if (r() < .5 + k) AV.cine.spawn(S, { x: 520 + r() * 100, y: 380, vx: (r() - .5) * 30, vy: -30 - r() * 60, l: 2.4, T: 2.4, c: '#8a8680', s: 2 + r() * 2, k: 'a' });
    }
    if (S.st === 'celebration') {
      S.fw -= dt; if (S.fw <= 0) { S.fw = .45 + r() * .5; const x = 120 + r() * 720, y = 60 + r() * 200, hue = (r() * 360) | 0; for (let i = 0; i < 36; i++) { const a = i / 36 * 6.283, v = 80 + r() * 90; AV.cine.spawn(S, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1.4, T: 1.4, c: 'hsl(' + hue + ',90%,62%)', s: 2.6, k: 'w' }); } try { SFX.boom(); } catch (e) { } }
      if (r() < .6) AV.cine.spawn(S, { x: r() * 960, y: -10, vx: (r() - .5) * 40, vy: 90 + r() * 80, l: 6, T: 6, c: 'hsl(' + ((r() * 360) | 0) + ',85%,60%)', s: 3 + r() * 3, k: 'c' });
    }
    for (const p of S.parts) { p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === 'w') p.vy += 90 * dt; if (p.k === 'a') p.vx += Math.sin(S.t * 2 + p.y) * 8 * dt; }
    S.parts = S.parts.filter(p => p.l > 0);
  },
  /* araña de papel: s=escala, burn 0..1 (carbonizada), hat sombrero, hunch 0..1 (se derrumba) */
  spider(c, x, y, s, o) {
    o = o || {}; const t = o.t || 0, burn = o.burn || 0, col = o.col || '#d6c9a2', hunch = o.hunch || 0;
    c.save(); c.translate(x, y + hunch * 40 * s); c.scale(s, s * (1 - hunch * .45)); c.strokeStyle = '#0b0810'; c.lineWidth = 9; c.lineCap = 'round';
    for (const d of [-1, 1]) for (let i = 0; i < 4; i++) { const w = Math.sin(t * 6 + i * 1.5 + (d > 0 ? 1.4 : 0)) * (o.walk ? 8 : 2); c.beginPath(); c.moveTo(d * 30, -70 + i * 8); c.quadraticCurveTo(d * (90 + i * 12), -150 + i * 14 + w, d * (120 + i * 16), -6 + w * .4); c.stroke(); }
    const g = c.createRadialGradient(-20, -100, 10, 0, -80, 90); g.addColorStop(0, col); g.addColorStop(1, o.col2 || '#3a1c10'); c.fillStyle = g; c.beginPath(); c.ellipse(-26, -80, 76, 60, 0, 0, 7); c.fill();
    c.fillStyle = o.col2 || '#3a1c10'; c.beginPath(); c.ellipse(46, -76, 44, 38, 0, 0, 7); c.fill();
    c.fillStyle = o.eye || '#ff3a5a'; c.shadowColor = c.fillStyle; c.shadowBlur = 12; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(56 + (i % 2) * 12, -88 + (i >> 1) * 12, 5, 0, 7); c.fill(); } c.shadowBlur = 0;
    if (burn > 0) { c.fillStyle = 'rgba(10,6,4,' + burn * .8 + ')'; c.beginPath(); c.ellipse(-26, -80, 76, 60, 0, 0, 7); c.ellipse(46, -76, 44, 38, 0, 0, 7); c.fill(); }
    if (o.hat !== false) { c.fillStyle = '#14110e'; c.beginPath(); c.ellipse(46, -108, 36, 8, -.1, 0, 7); c.fill(); c.fillRect(24, -146, 44, 38); c.fillStyle = '#7a1414'; c.fillRect(24, -118, 44, 8); }
    c.restore();
  },
  person(c, x, y, s, t, hue) { c.save(); c.translate(x, y); c.scale(s, s); const j = Math.abs(Math.sin(t * 6 + hue)) * 14; c.translate(0, -j); c.strokeStyle = '#2a2030'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -30); c.lineTo(0, -60); c.moveTo(0, -56); c.lineTo(-12, -78 - Math.sin(t * 8 + hue) * 6); c.moveTo(0, -56); c.lineTo(12, -78 + Math.sin(t * 8 + hue) * 6); c.moveTo(0, -30); c.lineTo(-9, 0 + j * .5); c.moveTo(0, -30); c.lineTo(9, 0 + j * .5); c.stroke(); c.fillStyle = '#f0c49a'; c.beginPath(); c.arc(0, -72, 10, 0, 7); c.fill(); c.fillStyle = 'hsl(' + hue + ',80%,55%)'; c.beginPath(); c.moveTo(-8, -80); c.lineTo(8, -80); c.lineTo(0, -102); c.closePath(); c.fill(); c.restore(); },
  draw(S) {
    const c = S.c, t = S.t, st = S.st; c.clearRect(0, 0, 960, 540);
    const sky = c.createLinearGradient(0, 0, 0, 540); sky.addColorStop(0, '#0a0818'); sky.addColorStop(.7, st === 'celebration' ? '#2a1a4a' : '#2a1020'); sky.addColorStop(1, '#3a1810'); c.fillStyle = sky; c.fillRect(0, 0, 960, 540);
    c.fillStyle = '#120a14'; for (let i = 0; i < 9; i++) { const h = 90 + ((i * 37) % 70); c.fillRect(i * 112 - 10, 400 - h, 90, h + 140); c.fillStyle = (i + ((t * 2) | 0)) % 3 ? '#e8b85a' : '#120a14'; c.fillRect(i * 112 + 14, 400 - h + 20, 14, 18); c.fillStyle = '#120a14'; }
    c.fillStyle = '#1a0e14'; c.fillRect(0, 440, 960, 100);
    if (st === 'burning' || st === 'promise_dialog') {
      const k = st === 'burning' ? Math.min(1, t / 5.5) : 1;
      AV.cine.spider(c, 560, 440, 1.9 - k * .5, { t, burn: k, hunch: st === 'burning' ? Math.max(0, (t - 4) / 3) : 1, eye: k > .8 ? '#ff9a3a' : '#ff3a5a', col2: '#3a1c10' });
    }
    if (st === 'celebration') {
      for (let i = 0; i < 9; i++) AV.cine.person(c, 70 + i * 100, 480, 1, t + i, (i * 47) % 360);
      for (let i = 0; i < 5; i++) AV.cine.spider(c, 130 + i * 190, 500, .26, { t: t + i, walk: true, col: '#e8d8a8', hat: i % 2 === 0, eye: '#9fe0ff' });
      c.fillStyle = '#ffe9a8'; c.font = '700 54px Pirata One, serif'; c.textAlign = 'center'; c.shadowColor = '#ff9a3a'; c.shadowBlur = 20; c.fillText('¡Feliz Año Nuevo!', 480, 330 + Math.sin(t * 3) * 6); c.shadowBlur = 0; c.textAlign = 'left';
    }
    for (const p of S.parts) { c.globalAlpha = Math.max(0, Math.min(1, p.l / p.T * 1.4)); c.fillStyle = p.c; if (p.k === 'c') c.fillRect(p.x, p.y, p.s, p.s * 1.6); else { c.beginPath(); c.arc(p.x, p.y, p.s * (p.k === 'f' ? p.l / p.T + .3 : 1), 0, 7); c.fill(); } } c.globalAlpha = 1;
    if (st === 'burning') { c.fillStyle = '#fff3c4'; c.font = '700 22px Chakra Petch, sans-serif'; c.textAlign = 'center'; c.globalAlpha = Math.min(1, t / 1.2); c.fillText('El Año Viejo arde…', 480, 60); c.globalAlpha = 1; c.textAlign = 'left'; }
    if (st === 'promise_dialog') {
      c.fillStyle = 'rgba(14,11,22,.92)'; c.strokeStyle = '#ffb060'; c.lineWidth = 2; c.fillRect(60, 400, 840, 110); c.strokeRect(60, 400, 840, 110);
      c.fillStyle = '#ffb060'; c.font = '700 18px Chakra Petch, sans-serif'; c.fillText('El Año Viejo', 80, 428);
      c.fillStyle = '#efe6d6'; c.font = '20px Chakra Petch, sans-serif'; const full = AV.cine.LINES[S.line], n = Math.min(full.length, Math.floor(t * 40));
      const words = full.slice(0, n).split(' '); let ln = '', y = 458; for (const w of words) { if (c.measureText(ln + w).width > 780) { c.fillText(ln, 80, y); ln = ''; y += 26; } ln += w + ' '; } c.fillText(ln, 80, y);
      c.fillStyle = '#9a93ab'; c.font = '12px Chakra Petch, sans-serif'; c.fillText('Clic o Espacio para continuar', 700, 500);
    }
  },
  rewards() {
    const S = AV.cine.S, r = S.res; cancelAnimationFrame(S.raf);
    const m = document.createElement('div'); m.id = 'avrw'; m.style.cssText = 'position:absolute;inset:0;z-index:3;display:flex;background:rgba(5,3,10,.86)';
    m.innerHTML = `<div class="panel"><h2>¡El Año Viejo ha caído!</h2><p>La tregua se mantiene. Resumen del evento:</p>
      <table class="res"><tr><td>Diamantes</td><td>◆ ${r.dia}${r.first ? '' : ' (repetición)'}</td></tr><tr><td>Total</td><td>◆ ${CAMP.dia}</td></tr></table>
      <div class="avrg"><div><canvas id="avp" width="110" height="100"></canvas><b>Mascota Periódico</b><small>Gratis · atrapa arañas</small></div><div><canvas id="avi0" width="110" height="100"></canvas><b>Peluche del Año Viejo</b></div><div><canvas id="avi1" width="110" height="100"></canvas><b>Salvador del Pueblo</b></div><div><canvas id="avi2" width="110" height="100"></canvas><b>Cuadro de la araña quemada</b></div></div>
      <p style="font-size:12px">${r.first ? 'Añadidos a tu casa: ve a Mi Casa para colocar los trofeos y alimentar a Periódico.' : 'Ya tenías la mascota y los trofeos.'}</p>
      <div class="row"><button class="btn go" id="avdone">Continuar</button></div></div>`;
    S.el.appendChild(m);
    const st = document.createElement('style'); st.textContent = '#avrw .avrg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0}#avrw .avrg div{background:#1a1426;border-radius:8px;padding:6px 4px}#avrw .avrg b{display:block;font-size:11px;color:#ffd36a}#avrw .avrg small{font-size:10px;color:#9a93ab}@media(max-width:520px){#avrw .avrg{grid-template-columns:repeat(2,1fr)}}'; m.appendChild(st);
    try { const c = $('avp').getContext('2d'); drawPet(c, AV.cfg.pet.id, 55, 90, 1.6, 'happy', 0, {}); } catch (e) { }
    AV.cfg.trophies.forEach((id, i) => { try { const c = $('avi' + i).getContext('2d'); c.translate(55, id === 'av_cuadro' ? 50 : 92); const k = id === 'av_cuadro' ? .95 : 1; c.scale(k, k); AV.eco.art[id](c, 0); } catch (e) { } });
    $('avdone').onclick = () => AV.cine.end();
  },
  end() {
    const S = AV.cine.S; if (!S) return; S.dead = true; cancelAnimationFrame(S.raf); removeEventListener('keydown', S.key); S.el.remove(); AV.cine.S = null;
    AV.st.save(); AV.ui.home();
  }
});

