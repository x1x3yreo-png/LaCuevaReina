
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 1/6 · ESTADO, CONFIGURACIÓN Y GANCHOS
   - AV.cfg   : toda la economía y el escalado en tablas (sin números mágicos)
   - AV.st    : progreso persistido dentro del MISMO guardado de la campaña
                (CAMP.seen.av → campSave / exportar / importar lo incluyen)
   - AV.hooks : lista de funciones que se ejecutan en el bucle existente
                (update dentro de cUpdStage, draw dentro de polishWorld),
                con dt acotado. Los demás módulos solo se registran aquí.
   ===================================================================== */
var AV = window.AV = window.AV || {};

AV.cfg = {
  unlockReq: 'cueva',                         // nivel de campaña requerido para abrir el evento
  levels: ['av1', 'av2', 'av3'], final: 'avfin',
  roman: { 1: 'I', 2: 'II', 3: 'III' },
  /* escalado por nivel: vida, velocidad, frecuencia de ataques (rest), regeneración, densidad de oleadas */
  scale: {
    1: { hp: 1,   spd: 1,    rest: 1,   regen: .045, dens: 1, drop: 7,   pack: 3, cap: 9,  whip: 3.8 },
    2: { hp: 1.7, spd: 1.12, rest: .85, regen: .055, dens: 2, drop: 5.2, pack: 4, cap: 11, whip: 3.1 },
    3: { hp: 2.6, spd: 1.25, rest: .7,  regen: .065, dens: 3, drop: 4,   pack: 5, cap: 13, whip: 2.6 }
  },
  /* recompensas: base por jefe × multiplicador del nivel; el final paga aparte */
  reward: { base: { a: 50, b: 100, c: 150 }, mult: { 1: 1, 2: 2, 3: 3 }, final: 1000, finalReplay: 0, repeatBoss: true },
  /* solo el fuego es efectivo; el resto hace daño mínimo */
  fire: { kinds: ['fire', 'lava'], offMul: .2, hintEvery: 1.6 },
  pet: { id: 'periodico', cd: 9, range: 560 },
  trophies: ['av_peluche', 'av_trofeo', 'av_cuadro'],
  dt: { max: .05 }                            // dt acotado para toda la lógica del evento
};

AV.meta = {
  av1: { n: 'Año Viejo I · Calles de papel', sub: 'Evento · La Llegada del Año Viejo · Nivel 1', req: [] },
  av2: { n: 'Año Viejo II · Plaza de las promesas', sub: 'Evento · La Llegada del Año Viejo · Nivel 2', req: [] },
  av3: { n: 'Año Viejo III · Torre de los deseos', sub: 'Evento · La Llegada del Año Viejo · Nivel 3', req: [] },
  avfin: { n: 'El Año Viejo', sub: 'Evento · Jefe final', req: [] }
};

/* ---------- estado persistente ---------- */
AV.st = {
  /* raíz compartida (lore visto) y registro POR PERSONAJE: cada jugador tiene sus niveles, jefes y recompensas */
  root() {
    CAMP.seen = CAMP.seen || {}; const a = CAMP.seen.av = CAMP.seen.av || {}; a.ch = a.ch || {};
    if (a.cleared || a.bosses || a.finalPaid) {   // migración: el progreso antiguo era único → pasa al personaje actual
      const k = CAMP.char || 'p1', o = a.ch[k] = a.ch[k] || {}; o.cleared = Object.assign(o.cleared || {}, a.cleared || {}); o.bosses = Object.assign(o.bosses || {}, a.bosses || {}); if (a.finalPaid) o.finalPaid = true;
      delete a.cleared; delete a.bosses; delete a.finalPaid;
    }
    return a;
  },
  who() { return (AV.st.run && AV.st.run.ch) || CAMP.char || 'p1'; },
  get(ch) { const a = AV.st.root(); ch = ch || AV.st.who(); const o = a.ch[ch] = a.ch[ch] || {}; o.cleared = o.cleared || {}; o.bosses = o.bosses || {}; return o; },
  save() { try { campSave(); } catch (e) { } },
  unlocked() { return !!(CAMP.done && CAMP.done[AV.cfg.unlockReq]); },
  isAv(id) { return !!AV.meta[id]; },
  cur() { return CAMP.on && AV.meta[CAMP.lvl] ? CAMP.lvl : null; },
  level(id) { return +(/^av([123])$/.exec(id || '') || [])[1] || 0; },
  available(id) {
    if (!AV.st.unlocked()) return false; const a = AV.st.get(), L = AV.cfg.levels, i = L.indexOf(id);
    if (i === 0) return true; if (i > 0) return !!a.cleared[L[i - 1]];
    return id === AV.cfg.final && L.every(l => a.cleared[l]);
  },
  cleared(id) { return !!AV.st.get().cleared[id]; },
  markCleared(id) { AV.st.get().cleared[id] = true; AV.st.save(); },
  finalDone(ch) { return !!AV.st.get(ch).finalPaid; },
  /* partida en curso del evento (no se guarda) */
  run: null,
  begin(id) { AV.st.run = { id, ch: CAMP.char || 'p1', earned: 0, bosses: 0, t0: performance.now() }; }
};

/* ---------- ganchos sobre el bucle existente (se instalan una sola vez) ---------- */
AV.hooks = { upd: [], draw: [], err: {} };
/* any=true: también se ejecuta fuera de los niveles del evento (p. ej. la mascota Periódico) */
AV.hook = (kind, name, fn, any) => { AV.hooks[kind].push({ name, fn, any: !!any }); };
AV.safe = (h, a, b) => { try { h.fn(a, b); } catch (e) { if (!AV.hooks.err[h.name]) { AV.hooks.err[h.name] = 1; console.error('[AV:' + h.name + ']', e); } } };
(function installHooks() {
  const _us = cUpdStage;
  cUpdStage = function (dt) {
    _us.apply(this, arguments);
    if (!CAMP.on) return; const inAv = !!AV.st.cur(), d = Math.min(dt, AV.cfg.dt.max);
    for (const h of AV.hooks.upd) if (inAv || h.any) AV.safe(h, d);
  };
  const _pw = polishWorld;
  polishWorld = function () {
    _pw.apply(this, arguments);
    if (!CAMP.on) return; const inAv = !!AV.st.cur();
    for (const h of AV.hooks.draw) if (inAv || h.any) { ctx.save(); AV.safe(h); ctx.restore(); }
  };
})();

