
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · módulo 2/6 · ENTIDADES
   Arañas periódico, jefes (3 arquetipos × 3 niveles + El Año Viejo),
   ataques nuevos (látigo, promesa, rayos, elementos, esquiva, fuego,
   ocultarse), definición de los niveles y oleadas (frente / desde arriba).
   Reutiliza el framework existente: ETYPE, BOSS, BINFO, ATK, LVL.
   ===================================================================== */
AV.ent = AV.ent || {};

/* ---------- enemigos base: Arañas Periódico ---------- */
ETYPE.paper = { hp: 55, dmg: 12, w: 40, h: 28, spd: 125, col: '#d9d3bd', ai: 'chase', sight: 560, jump: 1,
  shot: { k: 'stone', cd: 3.6, spd: 330 }, shotMin: 170 };                    // pica/muerde (contacto), salta, lanza piedras
ETYPE.paperw = { hp: 95, dmg: 14, w: 46, h: 32, spd: 95, col: '#c2b98f', ai: 'chase', sight: 520, jump: 1, whip: 1 }; // látigo rompe-escudos
GEAR.paper = { w: 'Mandíbulas de tinta' }; GEAR.paperw = { w: 'Látigo de Titular' };

/* ---------- jefes ---------- */
AV.ent.parse = key => {
  const m = /^av([123])([abc])$/.exec(key || ''); if (m) return { level: +m[1], arch: m[2], final: false };
  return key === 'avviejo' ? { level: 3, arch: 'f', final: true } : null;
};
const AV_ARCH = {
  a: { n: 'Malos Deseos', hp: 600, w: 170, h: 104, col: '#d8d0b8', col2: '#4a3a2c', spd: 105, touch: 16, shot: 'acid', timed: 12,
    pat: ['summon', 'web', 'spit', 'rain', 'summon', 'scream', 'charge'],
    pat2: ['summon', 'web', 'rain', 'charge', 'summon', 'scream', 'leap', 'spit', 'rain'],
    adds: ['paper', 'paperw', 'gray', 'venom', 'sand', 'small'],
    sk: ['Invoca arañas de distintos tipos como apoyo (periódico, grises, venenosas y de arena)', 'Telaraña paralizante: control de masas (salta o usa el escudo)', 'Gritos que te empujan y escupitajos de ácido', 'Embestidas; a mitad de vida invoca y embiste más seguido'],
    tip: 'Elimina primero a las invocadas con fuego y salta la telaraña. Solo el fuego daña de verdad.' },
  b: { n: 'Promesas Incumplidas', hp: 720, w: 180, h: 108, col: '#bfe0a8', col2: '#2c4a2c', spd: 95, touch: 17, shot: 'fire', timed: 14,
    pat: ['leap', 'promise', 'spit', 'firewave', 'summon', 'charge', 'promise'],
    pat2: ['promise', 'legs', 'firewave', 'leap', 'spit', 'charge', 'promise', 'summon', 'firewave'],
    adds: ['paper', 'paperw', 'lavasp', 'duelist'],
    sk: ['Promesa: se regenera. Antes brilla en verde y suelta partículas', 'Interrumpe la regeneración con una ráfaga de daño de fuego', 'Saltos aplastantes, embestidas y golpe de patas', 'Escupe fuego e invoca refuerzos'],
    tip: 'Cuando brille en verde, concentra todo el fuego: si le haces suficiente daño, la regeneración se corta.' },
  c: { n: 'Deseos', hp: 860, w: 190, h: 112, col: '#ecc860', col2: '#5a2a7a', spd: 115, touch: 19, shot: 'fire', timed: 16,
    pat: ['elem', 'avbolt', 'legs', 'rain', 'charge', 'elem', 'whip', 'leap'],
    pat2: ['elem', 'avbolt', 'whip', 'legs', 'firewave', 'ceil', 'charge', 'elem', 'avbolt', 'rain', 'leap'],
    adds: ['paper', 'paperw', 'stoneg', 'gray', 'metal'],
    sk: ['Escudo activo: absorbe el daño hasta romperse y luego se recarga', 'Rayos que caen sobre ti (marcan el suelo antes)', 'Rota entre hielo, ácido, roca y fuego', 'Golpe de patas, embestidas, caída desde el techo y látigo rompe-escudos'],
    tip: 'Rompe el escudo con ráfagas de fuego y aprovecha mientras está caído. Evita las marcas de los rayos.' }
};
const AV_FORMS = {
  1: ['fireb', 'legs', 'dodge', 'whip', 'rain', 'leap', 'summon'],
  2: ['fireb', 'hide', 'ceil', 'firewave', 'legs', 'whip', 'dodge', 'rain', 'charge', 'fireb'],
  3: ['fireb', 'hide', 'ceil', 'whip', 'firewave', 'dodge', 'legs', 'rain', 'fireb', 'charge', 'whip', 'summon', 'ceil', 'firewave']
};
for (let L = 1; L <= 3; L++) {
  const sc = AV.cfg.scale[L];
  for (const k of ['a', 'b', 'c']) {
    const A = AV_ARCH[k], key = 'av' + L + k;
    BOSS[key] = { n: A.n + (L > 1 ? ' ' + AV.cfg.roman[L] : ''), hp: Math.round(A.hp * sc.hp), w: A.w, h: A.h, col: A.col, col2: A.col2,
      spd: Math.round(A.spd * sc.spd), touch: Math.round(A.touch * (1 + .12 * (L - 1))), shot: A.shot, timed: A.timed, pat: A.pat, pat2: A.pat2, adds: A.adds };
    BINFO[key] = { sk: ['Solo el fuego le hace daño (pistola de fuego, lava o Espada de Fuego); lo demás casi no la afecta'].concat(A.sk), tip: A.tip };
    BHL[key] = 'rgba(255,220,150,.5)';
  }
}
BOSS.avviejo = { n: 'El Año Viejo', hp: 1150, w: 240, h: 132, col: '#d6c9a2', col2: '#3a1c10', spd: 105, touch: 22, shot: 'fire', turn: .5, timed: 12,
  pat: AV_FORMS[1], pat2: AV_FORMS[2], adds: ['paper', 'paperw', 'lavasp', 'duelist', 'crimson'] };
BINFO.avviejo = { sk: ['Solo el fuego le hace daño de verdad', '3 vidas: cada una cambia su aspecto (grietas, brasas) y lo vuelve más agresivo', 'Esquiva tus disparos, lanza bolas de fuego y golpea con las patas', 'Se oculta y cae desde el techo', 'Látigo rompe-escudos: desactiva tu escudo y tus runas'],
  tip: 'No te quedes quieto: el látigo se marca en el suelo antes de golpear. Salta para esquivarlo y guarda el escudo para después.' };
BHL.avviejo = 'rgba(255,150,60,.6)';

/* ---------- ajustes al crear el jefe + cadencia de ataques por nivel ---------- */
AV.ent.setForm = (b, f) => {
  b.form = f; b.phase = f === 1 ? 1 : 2; b.d.pat = AV_FORMS[1]; b.d.pat2 = AV_FORMS[f]; b.idx = 0;
  b.d.spd = Math.round(BOSS.avviejo.spd * (1 + .14 * (f - 1)));
  if (b.avm) b.avm.rest = AV.cfg.scale[3].rest * (f === 1 ? 1.1 : f === 2 ? .9 : .72);
};
(function () {
  const _mk = cMakeBoss;
  cMakeBoss = function (key) {
    const b = _mk.apply(this, arguments), m = AV.ent.parse(key); if (!m) return b;
    const sc = AV.cfg.scale[m.level];
    b.d = Object.assign({}, b.d);                       // copia propia: no se toca la tabla BOSS
    b.avm = { level: m.level, arch: m.arch, final: m.final, rest: sc.rest, regen: sc.regen };
    b.dodgeCd = 2; b.hideT = 0; b.regenT = 0; b.regenDmg = 0; b.ghosts = [];
    if (m.arch === 'c') { const mx = b.max * .22; b.avShield = { on: true, hp: mx, max: mx, t: 0 }; }
    if (m.final) AV.ent.setForm(b, 1);
    return b;
  };
  const _ce = cEnd;
  cEnd = function (b, rest, dizzy) { if (b && b.avm) rest *= b.avm.rest; return _ce.call(this, b, rest, dizzy); };
})();

/* ---------- ataques nuevos (se enchufan en la máquina de estados del jefe) ---------- */
Object.assign(ATK, {
  /* látigo rompe-escudos: se marca una línea en el suelo y luego restalla */
  whip: { tele: .95, go(b) { b.dir = Math.sign(P.x + 14 - b.x) || 1; b.dbl = (b.form || 0) >= 2 || b.phase === 2; b.sub = b.dbl ? .75 : .5; b.whipHit = b.whip2 = false; },
    upd(b, dt) { b.sub -= dt; const dm = 16 + 3 * (((b.avm && b.avm.level) || 1) - 1), t1 = b.dbl ? .55 : .3;
      if (!b.whipHit && b.sub <= t1) { b.whipHit = true; AV.combat.lash(b.x + b.dir * b.w * .4, 440, b.dir, dm, b.x); }
      if (b.dbl && !b.whip2 && b.sub <= .22) { b.whip2 = true; AV.combat.lash(b.x + b.dir * b.w * .4, 440, b.dir, dm, b.x); }
      if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); } },
  /* promesa: regeneración telegrafiada (brillo y partículas); se interrumpe con daño */
  promise: { tele: 1.3, go(b) { b.regenT = 3.4; b.regenDmg = 0; b.sub = 3.4; showMsg('¡Promete curarse! Hazle daño de fuego para interrumpirla', 2.6); G.fx.push({ k: 'shock', x: b.x, t: .5, r: 160 }); },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0 || !(b.regenT > 0)) { b.regenT = 0; cEnd(b, 1.1 * D.rest / 1.3); } } },
  /* rayos: columnas marcadas en el suelo (reutiliza el peligro 'bolt') */
  avbolt: { tele: .8, go(b) { const n = 3 + (b.avm ? b.avm.level : 3); for (let i = 0; i < n; i++) C.haz.push({ k: 'bolt', x: clamp(P.x + 14 + (i - (n - 1) / 2) * 120, 60, C.w - 60), w: 64, tele: .85 + i * .1, life: 1.4 + i * .1 }); SFX.boom(); b.sub = .5; },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1.1 * D.rest / 1.3); } },
  /* rotación multi-elemento: hielo → ácido → roca → fuego */
  elem: { tele: .85, go(b) { const ks = AV.combat.ELEM; b.elemI = ((b.elemI || 0) + 1) % ks.length; b.elem = ks[b.elemI]; cBossShot(b, b.elem, b.elem === 'fire' ? 3 : 2 + (b.phase === 2 ? 1 : 0), 55, 340, 1.6); b.sub = .55; },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); } },
  /* esquiva: reaparece junto al jugador, al otro lado */
  dodge: { tele: .3, go(b) { const px = P.x + 14, side = (b.x < px ? -1 : 1) * (Math.random() < .7 ? 1 : -1); AV.combat.ghost(b); b.x = clamp(px + side * (340 + Math.random() * 140), 90, C.w - 90); b.dir = Math.sign(px - b.x) || 1; b.sub = .25; G.fx.push({ k: 'shock', x: b.x, t: .35, r: 90 }); },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, .5 * D.rest / 1.3); } },
  /* lanzar fuego: abanico de bolas de fuego (más en cada forma) */
  fireb: { tele: .75, go(b) { const n = 2 + (b.form || 1); cBossShot(b, 'fire', n, 48, 360, 1.7); b.sub = .5; b.v2 = 1; },
    upd(b, dt) { b.sub -= dt; if ((b.form || 1) >= 2 && b.v2 === 1 && b.sub <= .2) { b.v2 = 2; cBossShot(b, 'fire', 3, 70, 300, 1.7); } if (b.sub <= 0) cEnd(b, .9 * D.rest / 1.3); } },
  /* lluvia de titulares: hojas de periódico caen del techo sobre ti (se ven llegar por la sombra) */
  rain: { tele: .9, go(b) { const n = 5 + (b.avm ? b.avm.level : 3); for (let i = 0; i < n; i++) G.projs.push({ o: 'e', k: 'stone', x: clamp(P.x + 14 + (i - (n - 1) / 2) * 90 + Math.random() * 30, 40, C.w - 40), y: -30 - i * 46, w: 22, h: 16, vx: 0, vy: 250, g: 0, dmg: 10, mul: 1.4, life: 4, paper: true }); b.sub = .6; showMsg('¡Llueven titulares!', 1.8); },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); } },
  /* ola de fuego: columnas de brasas en el suelo que avanzan hacia ti, marcadas antes de arder */
  firewave: { tele: .8, go(b) { const d = b.dir = Math.sign(P.x + 14 - b.x) || 1; for (let i = 0; i < 5; i++) C.haz.push({ k: 'crater', x: clamp(b.x + d * (130 + i * 115), 60, C.w - 60), w: 90, tele: .5 + i * .18, life: 3.5 + i * .18 }); SFX.boom(); b.sub = .5; },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1.1 * D.rest / 1.3); } },
  /* ocultarse: casi invisible unos segundos (el daño o el fuego lo revelan un instante) */
  hide: { tele: .5, go(b) { b.hideT = 3.6; b.sub = .4; G.fx.push({ k: 'shock', x: b.x, t: .5, r: 120 }); showMsg('¡Se oculta! Busca el brillo de sus ojos', 3); },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, .7 * D.rest / 1.3); } }
});

/* ---------- niveles ---------- */
const AV_STORY = {
  1: ['Han pasado semanas desde la rebelión de las arañas contra los humanos. Para sobrevivir al Año Viejo, ambos bandos firman una tregua: los humanos te entregan armas de fuego y apoyo.',
    'Las arañas periódico, hechas de titulares y cola, patrullan las calles. Llegan en manada por el frente y caen del techo con su telaraña. Algunas llevan un látigo que rompe escudos.',
    'Solo el fuego les hace daño de verdad. Tres jefes bloquean el camino: derrótalos en orden.'],
  2: ['La plaza arde de promesas: cada araña periódico lleva escrito algo que nunca se cumplió. El Año Viejo se acerca y su ejército es más rápido y más numeroso.',
    'Esta vez los jefes son más fuertes y atacan con más frecuencia. Los humanos refuerzan tu munición, pero ten cuidado con el látigo.'],
  3: ['La torre de los deseos se alza sobre la ciudad. Los últimos jefes del séquito del Año Viejo te esperan, más duros que nunca.',
    'Si los derrotas, el Año Viejo en persona saldrá a buscarte.']
};
AV.ent.runStage = (L, o) => {
  o = o || {};
  return { k: 'run', theme: 'city', len: o.len || (4200 + L * 700), seed: 310 + L, dens: AV.cfg.scale[L].dens, extra: 8 + L * 5, frost: .1,
    mixes: [{ to: .4, mix: { paper: 4, small: 2, normal: 2 } }, { to: .75, mix: { paper: 4, paperw: 2, stoneg: 1, gray: 1 } }, { to: 1, mix: { paper: 3, paperw: 3, soldier: 1, lavasp: 1 } }],
    zones: [{ at: 0, msg: 'Calles de papel: arañas periódico en manada por el frente' }, { at: .4, msg: '¡Cuidado con las que caen del techo con su telaraña!' }, { at: .75, msg: 'Látigos rompe-escudos adelante · tienda antes del jefe' }] };
};
for (let L = 1; L <= 3; L++) {
  LVL['av' + L] = { theme: 'city', story: AV_STORY[L], stages: [AV.ent.runStage(L), { k: 'arena', theme: 'city', gauntlet: ['av' + L + 'a', 'av' + L + 'b', 'av' + L + 'c'] }] };
}
LVL.avfin = { theme: 'city', story: ['Los tres jefes de cada calle han caído. Una sombra de papel y brasas cruza la plaza: el Año Viejo, enorme, con su sombrero de copa y su máscara agrietada.',
  'Tiene tres vidas. Se esquiva, se oculta, cae desde arriba y su látigo rompe tu escudo. Solo el fuego lo hiere de verdad.',
  'Que este sea el último año que vuelve para llevarse a alguien.'],
  stages: [AV.ent.runStage(3, { len: 3200 }), { k: 'arena', theme: 'city', boss: 'avviejo', msg: 'El Año Viejo te espera' }] };

/* ---------- oleadas: en manada por el frente y desde arriba ---------- */
AV.ent.sc = () => AV.cfg.scale[AV.st.level(CAMP.lvl) || 3];
AV.ent.alive = () => G.enemies.filter(e => e.hp > 0 && (e.type === 'paper' || e.type === 'paperw')).length;
AV.ent.t = { drop: 3.5, pack: 7 };
AV.ent.drop = () => {
  const x = clamp(P.x + 14 + (Math.random() < .5 ? -1 : 1) * (120 + Math.random() * 320), 80, C.w - 120), e = cMkEnemy(Math.random() < .3 ? 'paperw' : 'paper', x, -90);
  e.home = x; e.silk = true; e.vy = 40; e.aggro = 6; G.enemies.push(e); floatText(x, 36, '¡Cae del techo!', '#ffe9a8');
};
AV.ent.pack = () => {
  const sc = AV.ent.sc(), x0 = P.x + 720 + Math.random() * 140; if (x0 > C.gate - 120) return;
  for (let i = 0; i < sc.pack; i++) { const e = cMkEnemy(i % 3 === 2 ? 'paperw' : 'paper', x0 + i * 58); e.home = e.x; e.aggro = 6; G.enemies.push(e); }
  if (!AV.ent.packMsg) { AV.ent.packMsg = 1; showMsg('¡Manada por el frente!', 2.2); }
};
AV.ent.reset = () => { AV.ent.t = { drop: 4, pack: 8 }; AV.ent.packMsg = 0; };
AV.hook('upd', 'waves', dt => {
  if (!C || C.k !== 'run' || C.done) return; const sc = AV.ent.sc(), T = AV.ent.t;
  for (const e of G.enemies) if (e.silk && (e.on || e.hp <= 0)) e.silk = false;
  if (P.x > C.gate - 500) return;
  T.drop -= dt; if (T.drop <= 0) { T.drop = sc.drop * (.8 + Math.random() * .5); if (AV.ent.alive() < sc.cap) AV.ent.drop(); }
  T.pack -= dt; if (T.pack <= 0) { T.pack = sc.drop * 2.2 * (.8 + Math.random() * .5); if (AV.ent.alive() < sc.cap - 2) AV.ent.pack(); }
});

