
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 5/6 · INTERFAZ
   Lore previo (modal de 3 páginas), menú del evento, botones en Cuartel y
   Árbol, aviso de reglas al empezar y pantalla de fin de nivel.
   ===================================================================== */
AV.ui = AV.ui || {};
Object.assign(AV.ui, {
  LORE: [
    ['El Año Viejo', 'Tras la rebelión de las arañas contra los humanos, el pueblo creyó que lo peor había pasado. Pero cada fin de año regresa una amenaza cíclica: el <b>Año Viejo</b>, un monstruo de papel y brasas que secuestraba pobladores.',
      'De su rastro nacieron las <b>arañas periódico</b>, hechas de titulares viejos y cola. Raptan arañas para engrosar su séquito.'],
    ['La tregua', 'Humanos y arañas firmaron una <b>tregua temporal</b>: nadie quiere ver arder otra noche.',
      'Los humanos aportan apoyo y <b>armas de fuego</b>, porque <b>solo el fuego causa daño efectivo</b>. Hielo, ácido, roca y espadas comunes hacen un daño mínimo.'],
    ['Advertencias', 'Cuidado con el <b>látigo rompe-escudos</b>: desactiva tu escudo y tus runas protectoras.',
      'Las oleadas llegan <b>desde arriba</b> (telarañas y caídas) y <b>en manada por el frente</b>. Tres calles, tres jefes en cada una… y al final, el Año Viejo en persona.']
  ],
  lore(cb, page) {
    page = page || 0; const L = AV.ui.LORE, p = L[page], last = page === L.length - 1;
    openPanel(`<h2>${p[0]}</h2><p style="color:var(--fire);font-size:12px;letter-spacing:.1em;text-transform:uppercase">La Llegada del Año Viejo · ${page + 1}/${L.length}</p>${p.slice(1).map(t => `<p>${t}</p>`).join('')}
      <div class="row">${page ? '<button class="btn" id="avlb">Atrás</button>' : ''}<button class="btn go" id="avln">${last ? 'Entendido' : 'Siguiente'}</button></div>`);
    if (page) $('avlb').onclick = () => AV.ui.lore(cb, page - 1);
    $('avln').onclick = () => { if (!last) return AV.ui.lore(cb, page + 1); AV.st.root().loreSeen = true; AV.st.save(); cb(); };
  },
  toMenuState() { AV.st.run = null; G.mode = 'title'; CAMP.on = false; document.body.classList.remove('camp', 'board'); try { hideMsg(); } catch (e) { } },
  openMenu(back) {
    AV.ui.toMenuState();
    if (!AV.st.root().loreSeen) return AV.ui.lore(() => AV.ui.openMenu(back));
    const a = AV.st.get(), R = AV.cfg.reward, ids = AV.cfg.levels.concat([AV.cfg.final]);
    const card = id => {
      const fin = id === AV.cfg.final, L = AV.st.level(id), av = AV.st.available(id), dn = fin ? AV.st.finalDone() : AV.st.cleared(id);
      const info = fin ? 'Jefe final · 3 vidas · recompensa: ' + R.final + ' ◆, mascota Periódico y trofeos de casa'
        : 'Jefes: ' + ['a', 'b', 'c'].map(k => R.base[k] * R.mult[L]).join(' · ') + ' ◆ · multiplicador ×' + R.mult[L];
      const why = av ? '' : fin ? 'Supera los 3 niveles' : AV.st.unlocked() ? 'Supera el nivel anterior' : 'Supera La Cueva de la Reina';
      return `<div class="avc ${av ? '' : 'lk'}"><div><b>${AV.meta[id].n}</b><small>${info}</small></div><button class="btn ${av && !dn ? 'go' : ''}" data-id="${id}" ${av ? '' : 'disabled'}>${dn ? '✔ Repetir' : av ? 'Jugar' : '🔒 ' + why}</button></div>`;
    };
    const chars = ['p1', 'p2'].filter(k => k === 'p1' || (typeof p2ok !== 'function' || p2ok())).map(k => `<button class="btn ${CAMP.char === k ? 'sel' : ''}" data-c="${k}">${CHARS[k].n}</button>`).join('');
    openPanel(`<h2>🎆 La Llegada del Año Viejo</h2><p>Evento · tregua entre humanos y arañas. <b>Solo el fuego daña de verdad</b>: te prestan armas de fuego.</p>
      <div class="avch">${chars}</div><p style="font-size:12px;color:#ffb060;margin:2px 0">Progreso y recompensas de <b>${CHARS[CAMP.char].n}</b>: cada jugador supera los niveles y recibe sus propios premios, mascota y trofeos.</p>${ids.map(card).join('')}
      <div class="row"><button class="btn" id="avlore">Ver la historia</button><button class="btn" id="avx">Volver</button></div>`);
    document.querySelectorAll('.avch [data-c]').forEach(b => b.onclick = () => { if (CAMP.char !== b.dataset.c) { CAMP.char = b.dataset.c; campSave(); } AV.ui.openMenu(back); });
    document.querySelectorAll('.avc [data-id]').forEach(b => b.onclick = () => AV.ui.launch(b.dataset.id));
    $('avlore').onclick = () => AV.ui.lore(() => AV.ui.openMenu(back));
    $('avx').onclick = () => { closePanel(); back(); };
    AV.ui.back = back;
  },
  launch(id) { audioInit(); try { const k = CAMP.char === 'p2' ? 'p2' : 'p1'; if (HM.room && HM.room !== k) hSwapRoom(k); } catch (e) { } AV.st.begin(id); AV.ent.reset(); closePanel(); campLaunch(id); },
  home() { AV.ui.openMenu(AV.ui.back || (() => openArcade(() => openHub(openTitle)))); }
});
(function css() {
  const st = document.createElement('style'); st.textContent = `.avc{display:flex;align-items:center;justify-content:space-between;gap:10px;background:#1a1426;border:1px solid #3a3150;border-radius:8px;padding:8px 10px;margin:6px 0;text-align:left}.avc.lk{opacity:.6}.avc b{display:block;color:#ffd36a;font-size:14px}.avc small{display:block;color:#9a93ab;font-size:11px;margin-top:2px;line-height:1.35}.avc .btn{flex:none;max-width:46%}
.avch{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin:6px 0}.avch .btn.sel{border-color:#ffb060;background:#2a1d33}`;
  document.head.appendChild(st);
})();

/* ---------- entrada al evento: SOLO desde el Arcade (no forma parte de la historia) ---------- */
(function () {
  const _oa = openArcade;
  openArcade = function (back) {
    _oa.apply(this, arguments); if (!AV.st.unlocked()) return;
    const row = document.querySelector('#ui .panel .row:last-of-type'); if (!row || $('arav')) return;
    const box = document.createElement('div'); box.innerHTML = `<p style="text-align:left;margin:10px 0 2px;color:#ffb060"><b>🎆 La Llegada del Año Viejo</b> <small style="color:#9a93ab">(evento del Arcade · solo el fuego daña)</small></p><div class="albg"><button class="albc bossc" id="arav"><b>Evento Año Viejo</b><small>3 niveles con 3 jefes cada uno y el jefe final · hasta 1.000 ◆</small></button></div>`;
    row.parentNode.insertBefore(box, row);
    $('arav').onclick = () => AV.ui.openMenu(() => openArcade(back));
  };
})();

/* ---------- al empezar un nivel del evento: reglas y metadatos ---------- */
(function () {
  const _cs = campStart;
  campStart = function (id) {
    if (!AV.meta[id]) return _cs.apply(this, arguments);
    LV.push(Object.assign({ id }, AV.meta[id]));                 // campStart lee el nombre desde LV
    try { _cs.apply(this, arguments); } finally { LV.pop(); }
    P.ammo = Math.max(P.ammo, 80);                               // apoyo humano
    const sub = document.querySelector('#ui .panel h2 + p');
    if (sub) sub.insertAdjacentHTML('afterend', '<p style="color:#ffb060;font-size:12px"><b>Tregua:</b> los humanos te apoyan con armas de fuego. <b>Solo el fuego daña de verdad.</b> Cuidado con el látigo rompe-escudos.</p>');
  };
  /* fin de nivel */
  const _le = cLevelEnd;
  cLevelEnd = function () {
    const id = CAMP.lvl; if (!AV.meta[id]) return _le.apply(this, arguments);
    G.mode = 'result'; hideMsg(); $('bossrow').style.display = 'none'; cSaveGear(true);
    const run = AV.st.run || { earned: 0, bosses: 0 };
    if (id === AV.cfg.final) { AV.cine.start(); return; }
    AV.st.markCleared(id);
    const nx = AV.cfg.levels.indexOf(id) < 2 ? AV.meta[AV.cfg.levels[AV.cfg.levels.indexOf(id) + 1]].n : AV.meta[AV.cfg.final].n;
    openPanel(`<h2>Calle superada</h2><p>${AV.meta[id].n}</p>
      <table class="res"><tr><td>Tiempo</td><td>${fmtS(G.time)}</td></tr><tr><td>Daño recibido</td><td>${G.dmg}</td></tr><tr><td>Diamantes ganados</td><td>◆ ${run.earned}</td></tr><tr><td>Total</td><td>◆ ${CAMP.dia}</td></tr></table>
      <p>Desbloqueado: <b>${nx}</b></p><div class="row"><button class="btn go" id="avnx">Continuar</button></div>`);
    $('avnx').onclick = () => { closePanel(); AV.ui.home(); };
  };
})();

/* ---------- arreglo de foco: a veces había que hacer clic en la pantalla para volver a jugar ----------
   Causas: un botón enfocado desaparece al cerrar el panel (el foco se pierde) y, dentro de un marco, la ventana
   pierde el foco del teclado. Se devuelve el foco al cerrar paneles y, si la ventana lo pierde en pleno juego,
   se pausa con un aviso claro en vez de dejar al jugador sin control. */
(function focusFix() {
  const grab = () => { try { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); window.focus(); } catch (e) { } };
  if (!document.body.hasAttribute('tabindex')) document.body.setAttribute('tabindex', '-1'); document.body.style.outline = 'none';
  const _cp = closePanel;
  closePanel = function () { const r = _cp.apply(this, arguments); grab(); requestAnimationFrame(grab); return r; };
  addEventListener('pointerdown', () => { try { window.focus(); } catch (e) { } }, true);
  /* sin pausa automática al perder el foco: dispara pausas falsas; ya se pausa al ocultar la pestaña */
  addEventListener('focus', () => { try { releaseKeys(); } catch (e) { } });
})();

