'use strict';
/* ===== Núcleo: constantes, utilidades, entrada, audio, datos ===== */
const W = 960, H = 540, GY = 440, GRAV = 1800, FALL_SAFE = 3 * (620 * 620) / (2 * 1800); // altura de 3 saltos ≈ 320 px
const cv = document.getElementById('cv'), ctx = cv.getContext('2d', { alpha: false });
const $ = id => document.getElementById(id);
/* --- Almacenamiento con respaldo en memoria (incógnito estricto, cuota llena, acceso denegado) --- */
const Store = {
  mem: {}, warned: false,
  get(k) { try { const v = localStorage.getItem(k); if (v !== null && v !== undefined) return v; } catch (e) { } return Object.prototype.hasOwnProperty.call(this.mem, k) ? this.mem[k] : null; },
  set(k, v) { this.mem[k] = String(v); try { localStorage.setItem(k, v); } catch (e) { if (!this.warned) { this.warned = true; setTimeout(() => { try { showMsg('Tu progreso no se guardará al cerrar (almacenamiento no disponible)', 4.5); } catch (e2) { } }, 1500); } } },
  del(k) { delete this.mem[k]; try { localStorage.removeItem(k); } catch (e) { } }
};
const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
let seed = 7; const srand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* --- Entrada --- */
const held = {}, pressed = {};
const KEYMAP = {
  ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump', Shift: 'run', j: 'atk', J: 'atk', z: 'atk', Z: 'atk',
  k: 'fire', K: 'fire', x: 'fire', X: 'fire', l: 'rock', L: 'rock', c: 'rock', C: 'rock',
  f: 'torch', F: 'torch', v: 'torch', V: 'torch',
  e: 'shield', E: 'shield', q: 'shield', Q: 'shield'
};
function setKey(k, v) { if (v && !held[k]) pressed[k] = true; held[k] = v; }
addEventListener('keydown', e => {
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') { if (e.repeat) return; togglePause(); return; }
  const k = KEYMAP[e.key]; if (k) { KDOWN.set(kNorm(e.key), k); setKey(k, true); e.preventDefault(); }
});
/* varias teclas pueden dar la misma acción (←/A, ↑/W/Espacio…): soltar una no debe cortar la acción si otra sigue pulsada */
const KDOWN = new Map(), kNorm = key => key.length === 1 ? key.toLowerCase() : key;
addEventListener('keyup', e => { const k = KEYMAP[e.key]; if (!k) return; KDOWN.delete(kNorm(e.key)); let still = false; for (const v of KDOWN.values()) if (v === k) still = true; setKey(k, still); });
function releaseKeys() { KDOWN.clear(); for (const k in held) held[k] = false; }
addEventListener('blur', releaseKeys);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseKeys(); });
document.querySelectorAll('.k').forEach(el => {
  const k = el.dataset.k;
  const on = e => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); setKey(k, true); el.classList.add('on'); };
  const off = e => { e.preventDefault(); setKey(k, false); el.classList.remove('on'); };
  el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off);
  el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
});
if (matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window) document.body.classList.add('touch');
addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });

/* --- Audio (WebAudio mínimo, se activa con el primer toque) --- */
let AC = null, muted = false, rumble = null;
function audioInit() {
  if (AC) return;
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; }
}
function tone(f, d, type = 'square', vol = .06, slide = 0) {
  if (!AC || muted) return;
  try {
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d);
  } catch (e) { }
}
const SFX = {
  jump: () => tone(300, .12, 'square', .04, 300), dj: () => tone(420, .12, 'square', .04, 400),
  hit: () => tone(160, .15, 'sawtooth', .07, -80), coin: () => { tone(880, .06, 'square', .04); setTimeout(() => tone(1320, .09, 'square', .04), 60); },
  swing: () => tone(220, .06, 'triangle', .04, -80), fire: () => tone(600, .18, 'sawtooth', .05, -400),
  kill: () => tone(240, .14, 'square', .05, -150), hurt: () => tone(110, .25, 'sawtooth', .09, -40),
  roar: () => tone(90, .8, 'sawtooth', .1, -30), boom: () => tone(70, .7, 'sawtooth', .12, -35),
  step: v => tone(55 + v * 40, .12, 'sine', Math.min(.12, .03 + v * .1)), buy: () => tone(660, .12, 'triangle', .06, 200)
};
function setMute(m) { muted = m; $('bmute').textContent = 'Sonido: ' + (m ? 'no' : 'sí'); }
$('bmute').onclick = () => { audioInit(); setMute(!muted); };

/* --- Dificultades (valores del documento de diseño) --- */
const DIFF = {
  normal: {
    label: 'Normal', eHp: 1, eSpd: 1, eDmg: 1, hp: 1000, p2: .70, p3: .35, legs: [2, 3], react: .8, wind: 1.2, chargeDmg: 75, chargeSpd: 640, rest: 1.3,
    web: [12, 14], fear: 6, fearInv: 1.5, up: [18, 20], up3: 15, adds: [3, 1], vmax: 2, crush: 100, shock: 30, shockR: 150,
    screams: [0, 3, 2], reignite: 25, spike: 8, dbl: [1, 1, 2], eMul: 1, fireOn: true,
    fin: { warn: 3, n: 14, t: 7, dmg: 400, touch: 8 }
  },
  hard: {
    label: 'Difícil', eHp: 2, eSpd: 1, eDmg: 1, hp: 1200, p2: .708, p3: .375, legs: [3, 4], react: .55, wind: .9, chargeDmg: 90, chargeSpd: 770, rest: .8,
    web: [16, 18], fear: 8, fearInv: 1.5, up: [22, 24], up3: 15, adds: [4, 2], vmax: 2, crush: 120, shock: 45, shockR: 200,
    screams: [0, 2, 1], reignite: 18, spike: 12, dbl: [1, 1, 2], eMul: 1.2, fireOn: true,
    fin: { warn: 2, n: 19, t: 5.5, dmg: 500, touch: 8 }
  },
  nightmare: {
    label: 'Extrema', eHp: 2, eSpd: 2, eDmg: 2, hp: 1500, p2: .733, p3: .40, legs: [4, 5], react: .4, wind: .7, chargeDmg: 110, chargeSpd: 850, rest: .45,
    web: [20, 22], fear: 9, fearInv: 0, up: [26, 30], up3: 16, adds: [6, 3], vmax: 3, crush: 160, shock: 70, shockR: 260,
    screams: [0, 99, 99], reignite: 0, spike: 15, dbl: [1, 2, 3], eMul: 1.5, fireOn: false,
    fin: { warn: 1.5, n: 26, t: 12, dmg: 400, touch: 25 }
  }
};
let diffKey = 'normal', D = DIFF.normal;

/* --- Datos del nivel (escenario 2: la cueva, generada con semilla fija) --- */
const GROUND = [], PLATS = [], WEBS = [], CHECKS = [], SPAWNS = [], COINS = [], SHOPS = [];
let SHOP_X = 0, DOOR_X = 0, CAVE_W = 0;
(function genCave() {
  seed = 21; let x = 0; const NSEG = 11;
  for (let i = 0; i < NSEG; i++) {
    const len = i === 0 ? 1000 : 850 + srand() * 350;
    GROUND.push([x, x + len]);
    if (i > 0) CHECKS.push(x + 90);
    const hi = i % 2 ? 262 : 335;
    PLATS.push([x + len * .28, 345, 120], [x + len * .62, hi, 110]);
    if (i % 2) PLATS.push([x + len * .62 + 190, 262, 100]);
    WEBS.push(x + len * .45); if (i > 3) WEBS.push(x + len * .8);
    // Zona inicial más justa: 2 arañas pequeñas y más lejos (la semilla se conserva para no cambiar el resto de la cueva)
    const n = i === 0 ? 2 : 3 + Math.floor(i / 3);
    for (let k = 0; k < n; k++) {
      const px = i === 0 ? x + 640 + k * 190 + srand() * 60 : x + 250 + (len - 500) * (k + srand() * .5) / n;
      const r = srand(), t = i === 0 ? 'small' : i < 2 ? (r < .6 ? 'small' : 'normal') : (r < .35 ? 'small' : r < .7 ? 'normal' : 'soldier');
      SPAWNS.push([t, px]);
    }
    if (i === 0) { srand(); srand(); }
    x += len + 120;
  }
  x -= 120; SHOP_X = x + 500; DOOR_X = x + 1250; CAVE_W = DOOR_X + 300; SHOPS.push(SHOP_X);
  GROUND.push([x + 120, CAVE_W]);
  for (let cx = 200; cx < SHOP_X + 200; cx += 230) COINS.push([cx, GY - 30]);
  PLATS.forEach(p => { COINS.push([p[0] + 30, p[1] - 26]); COINS.push([p[0] + p[2] - 30, p[1] - 26]); });
})();
const ETYPE = {
  small: { hp: 25, dmg: 8, w: 32, h: 22, spd: 45, col: '#6b4a3a', name: 'small' },
  normal: { hp: 40, dmg: 10, w: 40, h: 28, spd: 32, col: '#7a2f5a', name: 'normal' },
  soldier: { hp: 70, dmg: 20, w: 44, h: 32, spd: 170, col: '#2f6fb8', name: 'soldier' }
};
/* ===== Estado, jugador, enemigos, proyectiles ===== */
const G = {
  mode: 'title', scene: 'cave', t: 0, dmg: 0, diamonds: 0, shake: 0, flash: 0, cam: 0, cp: 60, shopSeen: false, shopIn: false, lives: 3,
  texts: [], projs: [], enemies: [], coins: [], webs: [], fx: [], shield0: 0, armor: false, level: null, msgT: 0
};
let P = null, Q = null;
const FIRE = { cx: 1470, y: GY, x1: 1350, x2: 1590 }; // zona de las piedras rojas (escudo de runas)

function newPlayer() {
  return {
    x: 60, y: GY - 48, w: 28, h: 48, vx: 0, vy: 0, face: 1, on: false, jumps: 0, hp: 100, maxhp: 100, energy: 500,
    shield: 0, ammo: 12, rocks: 20, torch: 3, coins: 0, inv: 0, slow: 0, stuck: 0, fear: 0, atkT: 0, atkCd: 0, fireCd: 0, rockCd: 0,
    torchFx: 0, armorOn: false, shieldItems: 0, shieldT: 0, shieldHP: 0, stuckWeb: null, stuckF: 1, sx: 60, sy: GY - 48, eat: 0
  };
}
function surfacesCave() { return GROUND.map(g => ({ x: g[0], y: GY, w: g[1] - g[0] })).concat(PLATS.map(p => ({ x: p[0], y: p[1], w: p[2] }))); }
function loadCave(keepGear) {
  const old = P; P = newPlayer();
  if (keepGear && old) { P.coins = old.coins; }
  if (typeof cApplyArmor === 'function') cApplyArmor(P);
  if (typeof cApplyGearReplay === 'function') cApplyGearReplay(P);
  G.scene = 'cave'; G.cp = 60; G.shopSeen = false; G.shopIn = false; Q = null;
  G.projs = []; G.texts = []; G.fx = []; G.items = []; G.webs = WEBS.map(x => ({ x, y: GY - 26, w: 50, h: 26 }));
  G.coins = COINS.map(c => ({ x: c[0], y: c[1], got: false }));
  G.enemies = SPAWNS.map(s => mkEnemy(s[0], s[1]));
  for (const cx of CHECKS) G.items.push({ k: 'torch', v: 1, x: cx + 70, y: GY - 8, vx: 0, vy: 0, life: 1e9, on: true });
  // suministros iniciales repartidos por la primera zona: balas, antorcha antes de la primera telaraña y algo de vida tras el primer combate
  G.items.push({ k: 'ammo', v: 8, x: 300, y: GY - 8, vx: 0, vy: 0, life: 1e9, on: true }, { k: 'torch', v: 1, x: 385, y: GY - 8, vx: 0, vy: 0, life: 1e9, on: true }, { k: 'hp', v: 15, x: 900, y: GY - 8, vx: 0, vy: 0, life: 1e9, on: true });
  G.level = { w: CAVE_W, surf: surfacesCave() };
  hideMsg();
}
function mkEnemy(type, x) {
  const t = ETYPE[type];
  return { type, x, y: GY - t.h, w: t.w, h: t.h, vx: 0, vy: 0, hp: t.hp * D.eHp, max: t.hp * D.eHp, dir: Math.random() < .5 ? -1 : 1, home: x, cd: rnd(1, 2.5), anim: rnd(0, 6), hurt: 0, tiny: false, shield: type === 'soldier' ? { n: 'Escudo de Quitina', hp: 45 * Math.max(1, D.eHp), max: 45 * Math.max(1, D.eHp) } : null };
}
function surfAt(x, yFeet) { // superficie bajo un punto
  for (const s of G.level.surf) if (x >= s.x && x <= s.x + s.w && s.y >= yFeet - 4) return s;
  return null;
}
/* Aterrizaje sobre un enemigo desde arriba: incluye caídas rápidas (sin atravesarlo en un fotograma), el planeo del paraguas y el rebote tras un golpe */
function stompHit(e, dt) {
  if (P.hp <= 0 || P.on || !(P.vy > 0) || e.hp <= 0) return false;
  if (!(P.x + P.w > e.x + 2 && P.x < e.x + e.w - 2)) return false;
  const ev = e.vy || 0, fe = P.y + P.h, pf = fe - P.vy * dt, pt = e.y - ev * dt;
  return (P.vy - ev) > 60 && pf <= pt + 14 && fe >= e.y - 2 && fe - e.y < Math.max(40, P.vy * dt + 14);
}
function physics(e, dt) {
  e.vy += GRAV * dt;
  e.x += e.vx * dt;
  const pb = e.y + e.h; e.y += e.vy * dt; e.on = false;
  if (e.vy >= 0) for (const s of G.level.surf) {
    if (e.x + e.w > s.x && e.x < s.x + s.w && pb <= s.y + 3 && e.y + e.h >= s.y) { e.y = s.y - e.h; e.vy = 0; e.on = true; break; }
  }
  e.x = clamp(e.x, 0, G.level.w - e.w);
}
function floatText(x, y, text, col) { G.texts.push({ x, y, text, col: col || '#fff', t: 1.1 }); }
function showMsg(t, d = 2.4) { const m = $('msg'); m.textContent = t; m.classList.add('on'); G.msgT = d; }
function hideMsg() { $('msg').classList.remove('on'); G.msgT = 0; }

/* --- Daño al jugador: escudo y armadura protegen la vida --- */
function hurt(dmg, srcX, o = {}) {
  if (G.mode !== 'play' || P.hp <= 0) return;
  if (P.inv > 0 && !o.force) return;
  let d = dmg, blocked = 0;

  // 1) Escudo temporal (tecla E): absorbe el golpe mientras tenga carga
  if (P.shieldT > 0 && P.shieldHP > 0) {
    const a = Math.min(P.shieldHP, d);
    P.shieldHP -= a; blocked += a; d -= a;
    floatText(P.x, P.y - 22, 'bloqueado', '#9fd8ff'); SFX.hit();
    if (P.shieldHP <= 0) { P.shieldT = 0; floatText(P.x, P.y - 40, '¡Escudo roto!', '#9fd8ff'); }
    // Con el escudo activo el golpe NUNCA pasa a la armadura ni a la vida (aunque lo rompa)
    d = 0; P.inv = Math.max(P.inv, .35); G.dmg += dmg - blocked; return;
  }

  // 2) Armadura: mientras quede, absorbe TODO el golpe; la vida no se toca
  //    (incluso el golpe que la rompe). Solo se pierde vida sin defensa.
  if (P.armorOn && P.shield > 0 && d > 0) {
    if (P.shield > d) { P.shield -= d; blocked += d; d = 0; floatText(P.x, P.y - 22, 'bloqueado', '#8ac4ff'); }
    else { blocked += P.shield; d = 0; P.shield = 0; P.armorOn = false; floatText(P.x, P.y - 34, '¡Armadura rota!', '#8ac4ff'); showMsg('¡Armadura rota! Compra otra en una tienda', 2.6); }
    SFX.hit(); P.inv = o.inv ?? .8;
    G.shake = Math.max(G.shake, Math.min(14, 4 + dmg / 12)); G.flash = .12;
    if (!o.still) { P.vx = (P.x + P.w / 2 < srcX ? -1 : 1) * 230; P.vy = -220; P.on = false; }
    return;
  }

  // 3) Sin defensa: el golpe llega a la vida
  P.hp -= d; G.dmg += dmg - blocked; P.inv = o.inv ?? .8; G.shake = Math.max(G.shake, Math.min(14, 4 + dmg / 12)); G.flash = .25;
  if (!o.still) { P.vx = (P.x + P.w / 2 < srcX ? -1 : 1) * 230; P.vy = -220; P.on = false; }
  floatText(P.x, P.y - 6, '-' + d, '#ff5a6e'); SFX.hurt();
  if (P.hp <= 0) { P.hp = 0; die(); }
}
function l1BackToDoor() {
  const snap = G.bossSnap || {}; loadCave(false); Object.assign(P, snap);
  const px = DOOR_X - 260;
  G.enemies = G.enemies.filter(e => e.x > DOOR_X - 200 && e.x < DOOR_X); G.webs = G.webs.filter(w => w.x > DOOR_X - 200 && w.x < DOOR_X); G.coins = G.coins.filter(c => c.x > DOOR_X - 200);
  G.items = G.items.filter(i => i.x > DOOR_X - 200); G.shopSeen = true; G.cp = px; G.projs = []; G.final = null; Q = null;
  P.hp = P.maxhp; P.energy = 500; P.shieldT = 0; P.shieldHP = 0; P.x = px; P.y = GY - 48; P.sx = px; P.sy = GY - 48; P.vx = P.vy = 0; P.inv = 1.5;
  const br = document.getElementById('bossrow'); if (br) br.style.display = 'none';
}
function die() {
  if (CAMP.on) return cDie();
  G.mode = 'dead'; if (rumble) rumble = null; G.lives--;
  const boss = G.scene !== 'cave';
  if (G.lives <= 0) {
    openPanel('<h2>Sin vidas</h2><p>Perdiste las 3 vidas. La misión empieza de nuevo.</p><div class="row"><button class="btn go" id="rt">Empezar de nuevo</button></div>');
    $('rt').onclick = () => { closePanel(); newGame(); }; return;
  }
  openPanel(`<h2>Has caído</h2><p>Te ${G.lives === 1 ? 'queda <b>1 vida</b>' : 'quedan <b>' + G.lives + ' vidas</b>'}. ${boss ? 'La Reina te venció: reapareces justo antes de la puerta del jefe, con lo que llevabas al entrar.' : 'Vuelves al último punto guardado.'}</p>
    <div class="row"><button class="btn go" id="rt">Continuar</button></div>`);
  $('rt').onclick = () => {
    closePanel();
    if (boss) { l1BackToDoor(); }
    else { P.hp = P.maxhp; P.energy = 500; P.x = G.cp; P.y = GY - 48; P.vx = P.vy = 0; P.stuck = 0; P.slow = 0; P.inv = 1.5; }
    G.mode = 'play';
  };
}

/* --- Proyectiles --- */
const GUN1 = { pistol: { c: 1, cd: .35, v: 560, d: 25 }, stone: { c: 1, cd: .5, v: 430, d: 32, s: 16 }, acid: { c: 1, cd: .6, v: 470, d: 12, g: .35, vy: -80 }, lava: { c: 2, cd: .7, v: 520, d: 40, s: 18 }, ice: { c: 2, cd: 1.2, cone: 380, d: 10 }, dia: { c: 2, cd: .9, cone: 450, d: 36 } };
/* ===== Efectos de armas: fogonazo, casquillos, chispas de impacto, ráfaga de escopeta con esquirlas y niebla ===== */
const FXCOL = { fire: '255,170,60', lava: '255,110,30', acid: '150,255,70', stone: '190,175,150', rock: '170,160,180', ice: '170,225,255', dia: '190,240,255', snow: '230,245,255', shard: '130,230,255' };
function fxMuzzle(x, y, dir, col) { G.fx.push({ k: 'muzzle', x, y, dir, t: .11, T: .11, col: col || FXCOL.fire }); }
function fxShell(x, y, dir) { G.fx.push({ k: 'shell', x, y, dir, t: .55, T: .55, vx: -dir * rnd(40, 110), vy: rnd(-260, -170) }); }
function fxSpark(x, y, kind, dir) { const col = FXCOL[kind] || FXCOL.fire, pts = []; for (let i = 0; i < 9; i++) pts.push({ a: (dir > 0 ? Math.PI : 0) + rnd(-1.5, 1.5), v: rnd(70, 260), r: rnd(1, 2.4) }); G.fx.push({ k: 'spark', x, y, t: .32, T: .32, col, pts }); }
const easeO = u => 1 - (1 - u) * (1 - u);
function drawWeaponFx(f) {
  const k = f.k; if (k !== 'muzzle' && k !== 'shell' && k !== 'spark' && k !== 'cone') return false;
  const X = sx(f.x), u = f.T ? 1 - f.t / f.T : 0; ctx.save();
  if (k === 'muzzle') {
    const r = 18 + 14 * (1 - u), g = ctx.createRadialGradient(X, f.y, 0, X, f.y, r); ctx.globalCompositeOperation = 'lighter';
    g.addColorStop(0, 'rgba(255,255,235,' + (1 - u) + ')'); g.addColorStop(.4, 'rgba(' + f.col + ',' + .7 * (1 - u) + ')'); g.addColorStop(1, 'rgba(' + f.col + ',0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, f.y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,' + (1 - u) + ')'; ctx.lineWidth = 2; ctx.lineCap = 'round'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(X + f.dir * 6, f.y); ctx.lineTo(X + f.dir * (26 + 12 * (1 - u)), f.y + i * 9); ctx.stroke(); }
  } else if (k === 'shell') {
    const a = f.T - f.t, px = X + f.vx * a, py = f.y + f.vy * a + 900 * a * a; ctx.translate(px, Math.min(py, GY - 2)); ctx.rotate(a * 18 * f.dir); ctx.globalAlpha = Math.min(1, f.t * 4); ctx.fillStyle = '#d9b24a'; ctx.fillRect(-3, -1.5, 6, 3);
  } else if (k === 'spark') {
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; const a = f.T - f.t;
    for (const p of f.pts) { const d = p.v * a, ex = X + Math.cos(p.a) * d, ey = f.y + Math.sin(p.a) * d + 260 * a * a, sx0 = X + Math.cos(p.a) * d * .6, sy0 = f.y + Math.sin(p.a) * d * .6 + 260 * a * a * .6; ctx.strokeStyle = 'rgba(' + f.col + ',' + (1 - u) + ')'; ctx.lineWidth = p.r; ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.lineTo(ex, ey); ctx.stroke(); }
    const g = ctx.createRadialGradient(X, f.y, 0, X, f.y, 22 * (1 - u) + 6); g.addColorStop(0, 'rgba(255,255,230,' + .8 * (1 - u) + ')'); g.addColorStop(1, 'rgba(' + f.col + ',0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, f.y, 28, 0, 7); ctx.fill();
  } else {
    /* escopeta: onda de choque + esquirlas que salen en abanico + niebla */
    const R = f.range, d = f.dir, col = f.col, e = easeO(Math.min(1, u * 1.35)), SL = .34; ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) { const fr = .2 + .8 * i / 5, dist = R * fr * e, r = 10 + 34 * fr * (.4 + u), a = (1 - u) * (.3 - .03 * i); if (a <= 0) continue; const px = X + d * dist, py = f.y + Math.sin(i * 2.4 + 1) * dist * SL * .55, g = ctx.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); }
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,' + .5 * (1 - u) + ')'; for (let w = 0; w < 2; w++) { const dist = R * easeO(Math.min(1, Math.max(0, u * 1.2 - w * .12))) * .9; ctx.beginPath(); ctx.arc(X, f.y, dist, d > 0 ? -SL : Math.PI - SL, d > 0 ? SL : Math.PI + SL); ctx.stroke(); }
    for (let i = 0; i < 16; i++) {
      const an = (((i * .618) % 1) - .5) * 2 * SL * .95, sp = .55 + .45 * ((i * .37) % 1), dist = R * sp * e, px = X + d * Math.cos(an) * dist, py = f.y + Math.sin(an) * dist, sz = 4 + (i % 3) * 2, al = 1 - u * u;
      ctx.save(); ctx.translate(px, py); ctx.rotate(an * d + (d > 0 ? 0 : Math.PI)); ctx.strokeStyle = 'rgba(' + col + ',' + al * .55 + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-sz * 3.2, 0); ctx.lineTo(-sz, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,' + al + ')'; ctx.beginPath(); ctx.moveTo(sz * 1.4, 0); ctx.lineTo(0, sz * .6); ctx.lineTo(-sz, 0); ctx.lineTo(0, -sz * .6); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(' + col + ',' + al + ')'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
    }
    if (f.thread) { ctx.lineWidth = 1.2; for (let i = 0; i < 3; i++) { const an = (i - 1) * SL * .8, ex = X + d * Math.cos(an) * R * e, ey = f.y + Math.sin(an) * R * e; ctx.strokeStyle = 'rgba(235,248,255,' + .75 * (1 - u) + ')'; ctx.beginPath(); ctx.moveTo(X, f.y); ctx.quadraticCurveTo((X + ex) / 2, (f.y + ey) / 2 + 10 * Math.sin(G.t * 20 + i), ex, ey); ctx.stroke(); } }
    if (u < .3) { const r = 40 * (1 - u / .3) + 12, g = ctx.createRadialGradient(X + d * 10, f.y, 0, X + d * 10, f.y, r); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(.5, 'rgba(' + col + ',.55)'); g.addColorStop(1, 'rgba(' + col + ',0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X + d * 10, f.y, r, 0, 7); ctx.fill(); }
  }
  ctx.restore(); return true;
}
/* proyectil con estela y forma propia */
function drawShot(p, x, k) {
  const vx = p.vx || 0, vy = p.vy || 0, ang = Math.atan2(vy, vx), sp = Math.hypot(vx, vy), col = FXCOL[k] || FXCOL.fire;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; const tl = Math.min(70, sp * .07), tx = x - Math.cos(ang) * tl, ty = p.y - Math.sin(ang) * tl, g = ctx.createLinearGradient(tx, ty, x, p.y); g.addColorStop(0, 'rgba(' + col + ',0)'); g.addColorStop(1, 'rgba(' + col + ',.75)');
  ctx.strokeStyle = g; ctx.lineWidth = k === 'lava' ? 12 : 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, p.y); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.translate(x, p.y);
  if (k === 'stone' || k === 'rock') { ctx.rotate(G.t * 14 + p.x * .05); const r = k === 'stone' ? 8 : 6; ctx.fillStyle = k === 'stone' ? '#9a8e80' : '#8a8296'; ctx.strokeStyle = '#3a3340'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 7; i++) { const a = i * .897, rr = r * (.8 + .25 * ((i * 37) % 5) / 4); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-r * .4, -r * .5, r * .5, 2); }
  else if (k === 'fire') { ctx.rotate(ang); const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 14); gl.addColorStop(0, 'rgba(255,240,200,.9)'); gl.addColorStop(.5, 'rgba(255,150,50,.55)'); gl.addColorStop(1, 'rgba(255,100,20,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill(); ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.ellipse(1, 0, 8, 3.2, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ff9a3a'; ctx.beginPath(); ctx.ellipse(-3, 0, 6, 2.4, 0, 0, 7); ctx.fill(); }
  else { const c = col; const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, 16); gl.addColorStop(0, 'rgba(255,255,230,.9)'); gl.addColorStop(.45, 'rgba(' + c + ',.7)'); gl.addColorStop(1, 'rgba(' + c + ',0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, 16 + Math.sin(G.t * 30) * 1.5, 0, 7); ctx.fill(); }
  ctx.restore();
}
function l1Cone(range, dmg) {
  const f = P.face, cx = P.x + P.w / 2, cy = P.y + 16; G.flash = Math.max(G.flash || 0, .06);
  const inCone = (ex, ey) => { const dx = (ex - cx) * f; return dx >= 0 && dx <= range && Math.abs(ey - cy) <= 30 + dx * .35; };
  for (const e of G.enemies) if (e.hp > 0 && inCone(e.x + e.w / 2, e.y + e.h / 2)) dmgEnemy(e, dmg, P.face);
  if (Q && Q.alive && Q.hittable()) { const b = Q.box(); if (inCone(b.x + b.w / 2, b.y + b.h / 2)) dmgQueen(dmg); }
  for (let i = G.webs.length - 1; i >= 0; i--) if (inCone(G.webs[i].x + G.webs[i].w / 2, G.webs[i].y + G.webs[i].h / 2)) l1WebBreak(i);
  G.fx.push({ k: 'cone', x: cx + f * 14, y: cy, dir: f, range, t: .4, T: .4, col: FXCOL.fire }); fxMuzzle(cx + f * 20, cy, f, FXCOL.fire); G.shake = Math.max(G.shake || 0, 3);
}
function shoot(kind) {
  const f = P.face, x = P.x + P.w / 2 + f * 18, y = P.y + 18;
  if (kind === 'fire') {
    const gn = GUN1[P.gun || 'pistol'] || GUN1.pistol; if (P.ammo < gn.c && P.fireCd <= 0) { P.fireCd = .5; SFX.noTorch(); floatText(P.x, P.y - 20, 'Sin balas', '#ff9a3a'); return; } if (P.ammo < gn.c || P.fireCd > 0) return; P.ammo -= gn.c; P.fireCd = gn.cd; P.shootT = .3;
    if (gn.cone) l1Cone(gn.cone, gn.d); else { fxMuzzle(x + f * 6, P.y + 18, f, FXCOL.fire); fxShell(P.x + P.w / 2 + f * 6, P.y + 16, f); } if (!gn.cone) G.projs.push({ o: 'p', k: 'fire', x, y: P.y + 14 - (gn.s || 14) / 2, w: gn.s || 14, h: gn.s || 14, vx: f * gn.v, vy: gn.vy || 0, g: gn.g, dmg: gn.d, life: 1.3 }); SFX.fire();
  }
  else { if (P.rocks < 1 || P.rockCd > 0) return; P.rocks--; P.rockCd = .45; G.projs.push({ o: 'p', k: 'rock', x, y, w: 12, h: 12, vx: f * 400, vy: -300, g: 1, dmg: 12, life: 2 }); SFX.swing(); }
}
function updProjs(dt) {
  for (const p of G.projs) {
    p.life -= dt; if (p.g) p.vy += GRAV * .6 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.y > GY + 6 && p.k !== 'shock') p.life = 0;
    if (p.o === 'p') {
      for (const e of G.enemies) if (e.hp > 0 && hit(p, e)) { dmgEnemy(e, p.dmg, Math.sign(p.vx) || 0); p.life = 0; break; }
      if (p.life > 0 && Q && Q.alive && Q.hittable() && hit(p, Q.box())) { dmgQueen(p.dmg); p.life = 0; }
      if (p.k === 'fire') for (let i = G.webs.length - 1; i >= 0; i--) if (hit(p, G.webs[i])) { l1WebBreak(i); p.life = 0; floatText(p.x, p.y - 10, 'telaraña quemada', '#ffb060'); }
    } else if (p.life > 0 && hit(p, P)) {
      p.life = 0;
      if (protectedP()) { shHit(p.k === 'bweb' ? 10 : 5); continue; }
      if (P.shieldT > 0) { P.shieldHP -= p.k === 'bweb' ? 15 : 6; floatText(P.x, P.y - 22, 'bloqueado', '#9fd8ff'); SFX.hit(); if (P.shieldHP <= 0) { P.shieldT = 0; floatText(P.x, P.y - 40, '¡Escudo roto!', '#9fd8ff'); } continue; }
      if (p.k === 'web') { hurt(5 * D.eDmg, p.x, { still: true }); P.slow = 2; }
      else if (p.k === 'bweb') { if (P.webGrace > 0) { P.slow = 1.2; floatText(P.x, P.y - 10, 'esquivada', '#cfd8e8'); } else { P.stuck = Math.ceil(Q.webNeed * .6); P.stuckF = 1; P.stuckWeb = null; P.vx = 0; hurt(5, p.x, { still: true }); } }
    }
  }
  pruneIn(G.projs, p => p.life > 0);
}

/* --- Enemigos --- */
function dmgEnemy(e, d, adir) {
  if (e.shield && e.shield.hp > 0 && adir && adir === -(Math.sign(P.x - e.x) || 1)) { // escudo frontal: absorbe golpes y balas de frente
    e.shield.hp -= d * (P.sword === 'fire' || P.sword === 'sacid' ? 2.5 : 1); e.hurt = .08; SFX.hit();
    floatText(e.x, e.y - 12, e.shield.hp > 0 ? e.shield.n : '¡' + e.shield.n + ' roto!', '#9fd8ff'); if (e.shield.hp <= 0) { e.shield.hp = 0; G.shake = 3; } return;
  }
  e.hp -= d; e.hurt = .15; SFX.kill();
  if (e.hp <= 0) {
    e.hp = 0; floatText(e.x, e.y - 8, 'x', '#fff');
    if (e.tiny) return;
    spawnDrops(e);
  }
}
function drop(k, x, y, v) { G.items.push({ k, x: x + rnd(-8, 8), y, v, vx: rnd(-90, 90), vy: -rnd(280, 430), life: 14, on: false }); }
function spawnDrops(e) {
  const cx = e.x + e.w / 2, cy = e.y;
  if (e.type === 'small') { drop('hp', cx, cy, rint(8, 12)); if (Math.random() < .5) drop('coin', cx, cy, 5); if (Math.random() < .3) drop('ammo', cx, cy, rint(3, 6)); }
  else if (e.type === 'soldier') { drop('hp', cx, cy, rint(15, 25)); if (Math.random() < .7) drop('ammo', cx, cy, rint(5, 15)); if (Math.random() < .5) drop('coin', cx, cy, 10); if (Math.random() < .12) drop('torch', cx, cy, 1); }
  else { const n = rint(1, 3); for (let i = 0; i < n; i++) drop('coin', cx, cy, rint(5, 8)); if (Math.random() < .55) drop('ammo', cx, cy, rint(3, 10)); if (P.armorOn && Math.random() < .4) drop('shield', cx, cy, 5); if (Math.random() < .2) drop('hp', cx, cy, 10); }
}
const ITXT = { hp: ['+vida', '#7bd36b'], ammo: ['+balas', '#ffb060'], coin: ['+monedas', '#f2c14e'], shield: ['+armadura', '#8ac4ff'], torch: ['+antorcha', '#ffb060'] };
function l1WebBreak(i) {
  const w = G.webs[i]; G.webs.splice(i, 1); if (!w) return;
  const o = { x: w.x + (w.w || 50) / 2, y: w.y, w: 0 }, n = Math.random() < .4 ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const q = (k === 0 && P.torch < 1) ? .85 : Math.random();
    if (q < .3) cDrop('coin', o, rint(8, 14)); else if (q < .55) cDrop('hp', o, rint(10, 18)); else if (q < .8) cDrop('ammo', o, rint(5, 12)); else if (q < .92 || !P.armorOn) cDrop('torch', o, 1); else cDrop('shield', o, 15);
  }
  floatText(o.x, o.y - 14, 'botín', '#f2c14e');
}
function updItems(dt) {
  for (const it of G.items) {
    it.life -= dt; it.vy += GRAV * dt; it.x = clamp(it.x + it.vx * dt, 0, G.level.w); const py = it.y; it.y += it.vy * dt;
    if (it.vy > 0) { const s = surfAt(it.x, py + 8); if (s && it.y + 8 >= s.y && py + 8 <= s.y + 6) { it.y = s.y - 8; it.vy = -it.vy * .35; if (Math.abs(it.vy) < 70) { it.vy = 0; it.on = true; } it.vx *= .6; } }
    if (it.y > H + 80) it.life = 0;
    const dx = (P.x + 14) - it.x, dy = (P.y + 24) - it.y, d = Math.hypot(dx, dy);
    if (it.on && d < 90 && d > 1) { it.x += dx / d * 320 * dt; it.y += dy / d * 120 * dt; it.vy = 0; }
    if (Math.abs(dx) < 26 && Math.abs(dy) < 46) {
      it.life = 0; const v = it.v;
      if (it.k === 'hp') P.hp = Math.min(P.maxhp, P.hp + v); else if (it.k === 'ammo') P.ammo = Math.min(60, P.ammo + v); else if (it.k === 'torch') P.torch = Math.min(6, P.torch + v); else if (it.k === 'coin') { P.coins += v; SFX.coin(); } else if (it.k === 'shield') { if (P.armorOn) P.shield = Math.min(100, P.shield + v); }
      floatText(P.x, P.y - 12, it.k === 'ammo' ? '+' + v + ' balas' : ITXT[it.k][0], ITXT[it.k][1]); if (it.k !== 'coin') SFX.buy();
    }
  }
  pruneIn(G.items, i => i.life > 0);
}
function updEnemies(dt) {
  for (const e of G.enemies) {
    if (e.hp <= 0) continue;
    const t = ETYPE[e.type], dx = P.x - e.x, ad = Math.abs(dx), dirP = Math.sign(dx) || 1;
    e.anim += dt * 8; e.hurt = Math.max(0, e.hurt - dt); e.cd -= dt;
    let want = 0;
    e.ag = Math.max(0, (e.ag || 0) - dt); const mul = e.ag > 0 ? 2 : 1; if (ad < (e.type === 'small' ? 320 : 420)) e.ag = 6; /* memoria: si te vio, no se da la vuelta al instante */
    if (e.tiny) { want = dirP * e.spd; }
    else if (e.type === 'small') { want = ad < 320 * mul ? dirP * t.spd : (e.dir = dirP, ad < 1400 ? dirP * t.spd * .5 : 0); /* nunca se queda parada ni se aleja: avanza hacia ti */ }
    else if (e.type === 'normal') {
      if (ad < 420 * mul) {
        e.dir = dirP; want = ad > 60 ? dirP * t.spd : 0; /* siempre avanza hacia ti mientras escupe: no se queda a distancia ni retrocede */
        if (e.cd <= 0 && ad < 400) { e.cd = 2.6 / D.eSpd; G.projs.push({ o: 'e', k: 'web', x: e.x + e.w / 2, y: e.y + 6, w: 12, h: 12, vx: dirP * 300, vy: -20, dmg: 5, life: 1.8 }); }
      }
      else { e.dir = dirP; want = ad < 1400 ? dirP * t.spd * .5 : 0; }
    } else { // soldado azul: persigue, lanza telaraña, salta huecos y sube elevaciones
      want = ad < 420 * mul ? dirP * t.spd : (e.dir = dirP, ad < 1400 ? dirP * t.spd * .6 : 0);
      if (ad < 420 && ad > 140 && e.cd <= 0) { e.cd = 3.4 / D.eSpd; G.projs.push({ o: 'e', k: 'web', x: e.x + e.w / 2, y: e.y + 6, w: 12, h: 12, vx: dirP * 320, vy: -20, dmg: 5, life: 1.8 }); }
    }
    if (!e.tiny && ad >= 380 && Math.abs(e.x - e.home) > 160) e.dir = Math.sign(e.home - e.x);
    want *= D.eSpd;
    const ahead = e.x + e.w / 2 + Math.sign(want || 1) * (e.w / 2 + 4);
    e.jcd = (e.jcd || 0) - dt;
    if (e.on && !e.tiny && ad < 420 && e.jcd <= 0 && (e.type === 'soldier' || e.type === 'normal')) {
      const dw = Math.sign(want || dirP), gap = e.type === 'soldier' && want && !surfAt(ahead, e.y + e.h) && surfAt(e.x + e.w / 2 + dw * 170, e.y + e.h);
      const above = P.on && (P.y + P.h) < (e.y + e.h) - 50 && ad < 240;
      if (gap) { e.vy = -640; e.air = dw * 260; e.jcd = .8; e.on = false; }
      else if (above) { const so = e.type === 'soldier'; e.vy = so ? -720 : -640; e.air = dw * (so ? 170 : 90); e.jcd = so ? 1.2 : 3.5; e.on = false; }
    }
    if (e.on && want && !surfAt(ahead, e.y + e.h)) { want = 0; if (ad >= 380) e.dir *= -1; }
    e.vx = (!e.on && e.air) ? e.air : want; physics(e, dt); if (e.on) e.air = 0;
    // contacto con el jugador
    const sth = stompHit(e, dt), touching = P.hp > 0 && (hit(e, P) || sth); e.tch = touching ? (e.tch || 0) + dt : 0; /* el roce solo duele si dura un instante: da tiempo a que tu golpe o bala la mate antes */
    if (touching) {
      const stomp = sth;
      if (stomp) { P.vy = -430; P.jumps = 1; if (e.type === 'soldier') { dmgEnemy(e, 25); hurt(t.dmg * D.eDmg, e.x); } else dmgEnemy(e, 45); }
      else if (e.tch >= .14 && !(e.tiny && protectedP())) hurt(e.tiny ? D.fin.touch : t.dmg * D.eDmg, e.x + e.w / 2);
    }
  }
  pruneIn(G.enemies, e => e.hp > 0);
}

/* --- Jugador --- */
function inCircle() { return G.scene === 'boss' && D.fireOn && P.x + P.w / 2 >= FIRE.x1 && P.x + P.w / 2 <= FIRE.x2; }
function shieldUp() { return G.scene === 'boss' && D.fireOn && !!G.sh && G.sh.on && G.sh.hp > 0; }
function shHit(d) { const s = G.sh; if (!s || !s.on) return; s.hp -= d; s.flash = .3; SFX.hit(); G.shake = Math.max(G.shake, 4); floatText(FIRE.cx, GY - 190, 'escudo ' + Math.max(0, Math.round(s.hp)) + '%', '#ffd36a'); if (s.hp <= 0) shBreak(); }
function shBreak() { const s = G.sh; if (!s || !s.on) return; s.hp = 0; s.on = false; s.t = D.reignite * Math.pow(.85, s.n++); s.brk = .7; G.shake = Math.max(G.shake, 10); SFX.boom(); showMsg('¡El escudo se rompió! Las runas se recargan...', 2.5); }
function shUpdate(dt) {
  const s = G.sh; if (!s || G.scene !== 'boss' || !D.fireOn) return; s.flash = Math.max(0, s.flash - dt); s.brk = Math.max(0, s.brk - dt);
  if (!s.on) { if (s.t > 0) s.t = Math.max(0, s.t - dt); else if (inCircle()) { s.on = true; s.hp = 100; s.flash = .5; SFX.fire(); G.flash = .12; showMsg('¡Las runas despiertan! Escudo activo', 2.5); } }
}
function useTorch() {
  if (!tutHas('torch')) return;
  if (P.torch < 1) { noTorchFx(); return; } P.torch--; P.torchFx = .7; SFX.fire(); G.flash = .1;
  if (P.stuck > 0) { P.stuck = 0; floatText(P.x, P.y - 10, 'Liberado', '#ffb060'); }
  for (let i = G.webs.length - 1; i >= 0; i--) if (Math.abs(G.webs[i].x - P.x) < 150) l1WebBreak(i);
  for (const e of G.enemies) if (e.hp > 0 && Math.abs(e.x - P.x) < 140) dmgEnemy(e, 35);
  if (Q && Q.alive && Math.abs(Q.x - (P.x + P.w / 2)) < 340) Q.recoil();
}
function updPlayer(dt) {
  const L = G.level;
  P.inv = Math.max(0, P.inv - dt); P.slow = Math.max(0, P.slow - dt); P.fear = Math.max(0, P.fear - dt);
  P.atkT = Math.max(0, P.atkT - dt); P.atkCd = Math.max(0, P.atkCd - dt); P.fireCd = Math.max(0, P.fireCd - dt);
  P.comboT = Math.max(0, (P.comboT || 0) - dt); P.dCd = Math.max(0, (P.dCd || 0) - dt);
  P.rockCd = Math.max(0, P.rockCd - dt); P.torchFx = Math.max(0, P.torchFx - dt); P.shootT = Math.max(0, (P.shootT || 0) - dt);
  if (P.shieldT > 0) { P.shieldT -= dt; if (P.shieldT <= 0) P.shieldHP = 0; }
  if (pressed.shield && P.shieldItems > 0 && P.shieldT <= 0) { P.shieldItems--; P.shieldT = 8; P.shieldHP = 40; floatText(P.x, P.y - 30, 'Escudo activo', '#9fd8ff'); SFX.buy(); }
  const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
  if (P.stuck > 0) {
    const pr = pressed.jump || pressed.atk || pressed.fire || pressed.rock;
    P.stuck -= dt * .45; // la tela se afloja sola poco a poco
    if (pr) { P.stuck -= (P.stuckF || 1); webStruggle(); if (P.stuck <= 0) { P.stuck = 0; } }
    if (pressed.torch) useTorch();
    P.vx = 0;
  } else {
    if (dir) P.face = dir;
    if (P.energy <= 0) P.tired = true; else if (P.energy >= 40) P.tired = false;
    const running = held.run && dir && !P.tired && P.energy > 0 && (P.on || P.airRun); if (P.on) P.airRun = running; /* el salto conserva la velocidad de carrera */
    let sp = running ? 330 : 200; if (P.fear > 0) sp *= .6; if (P.slow > 0) sp *= .5;
    P.vx = dir * sp;
    if (running && P.on) P.energy = Math.max(0, P.energy - 38 * D.eMul * dt);
    else if (P.on) P.energy = Math.min(500, P.energy + 20 * dt);
    if (pressed.jump) {
      if (P.on) { P.vy = -620; P.jumps = 1; SFX.jump(); }
      else if (P.jumps < 2) { P.vy = -560; P.jumps = 2; P.energy = Math.max(0, P.energy - 35 * D.eMul); SFX.dj(); } /* el doble salto siempre responde; si falta energía, gasta la que quede */
    }
    const warrior = CAMP.char !== 'p2', comboGo = warrior && P.comboT > 0 && (P.comboN || 0) >= 1 && P.dCd <= 0 && P.on;
    if (pressed.atk && tutHas('atk') && (P.atkCd <= 0 || comboGo)) {
      if (comboGo) { P.dive = 1; P.vy = -560; P.on = false; P.comboN = 0; P.dCd = 1.1; P.atkT = .2; SFX.jump(); } /* ataque pesado del Guerrero: combo descendente */
      else { P.atkT = .18; P.atkCd = (SWD[P.sword] || SWD.stick).cd; SFX.swing(); P.comboN = 1; P.comboT = .9; meleeHit(); }
    }
    if (pressed.fire && tutHas('fire')) shoot('fire');
    if (pressed.rock && tutHas('rock')) shoot('rock');
    if (pressed.torch) useTorch();
  }
  if (P.dive === 1 && P.vy >= -30) { P.dive = 2; P.vy = 900; }
  if (CAMP.char === 'p2' && !P.on && held.jump && P.jumps >= 1 && P.vy > 70 && !P.dive) { P.vy = 70; P.umb = true; } else P.umb = false; /* paraguas planeador del Explorador */
  const wasOn = P.on, pvy = P.vy; physics(P, dt);
  if (P.on && P.dive > 0) l1Slam();
  if (P.on) { P.jumps = 0; if (P.x > 10 && P.x < L.w - 40) { const s = surfAt(P.x + P.w / 2, P.y + P.h); if (s && P.x > s.x + 22 && P.x + P.w < s.x + s.w - 22) { P.sx = P.x; P.sy = P.y; } } }
  else if (wasOn && !pressed.jump) P.jumps = Math.max(P.jumps, 1);
  if (P.y > H + 80) { P.x = P.sx; P.y = P.sy; P.vx = P.vy = 0; hurt(20, P.x, { force: true, still: true }); P.inv = 1.2; }
  shUpdate(dt);
  // restos de comida junto a las runas
  if (protectedP() && Q && Q.food > 0 && P.energy < 500) { const g = Math.min(Q.food, 40 * dt); Q.food -= g; P.energy = Math.min(500, P.energy + g); }
}
function l1Slam() {
  const cx = P.x + 14; P.dive = 0; G.shake = 9; SFX.boom(); G.fx.push({ k: 'shock', x: cx, t: .5, r: 160 });
  for (const e of G.enemies) if (e.hp > 0) { const ex = e.x + e.w / 2; if (Math.abs(ex - cx) < 160 && Math.abs(e.y - P.y) < 90) { dmgEnemy(e, 45); e.air = Math.sign(ex - cx || 1) * 320; e.vy = -300; e.on = false; } }
  if (Q && Q.alive && Q.hittable() && Math.abs(Q.x - cx) < 190) dmgQueen(40);
  for (let i = G.webs.length - 1; i >= 0; i--) if (Math.abs(G.webs[i].x - cx) < 160) l1WebBreak(i);
}
function meleeHit() {
  const S = SWD[P.sword] || SWD.stick, hb = { x: P.face > 0 ? P.x + P.w : P.x - S.rng, y: P.y - 4, w: S.rng, h: 56 };
  for (const e of G.enemies) if (e.hp > 0 && hit(hb, e)) dmgEnemy(e, S.dmg, P.face);
  if (Q && Q.alive && Q.hittable() && hit(hb, Q.box())) { dmgQueen(S.dmg); if (Q.facingPlayer()) Q.frontHits++; }
  for (let i = G.webs.length - 1; i >= 0; i--) if (hit(hb, G.webs[i])) l1WebBreak(i);
}
function updPickups() {
  for (const c of G.coins) if (!c.got && Math.abs(c.x - (P.x + 14)) < 24 && Math.abs(c.y - (P.y + 24)) < 40) { c.got = true; P.coins += 5; SFX.coin(); }
  if (!P.stuckWeb && !(P.webGrace > 0)) for (const w of G.webs) if (hit(w, P)) { P.stuckWeb = w; P.stuck = 7; P.stuckF = 1; P.vx = 0; webStick(w); break; }
  if (P.stuckWeb && P.stuck <= 0) { const i = G.webs.indexOf(P.stuckWeb); if (i >= 0) l1WebBreak(i); P.stuckWeb = null; P.inv = Math.max(P.inv, .5); }
  if (G.scene === 'cave') {
    for (const c of CHECKS) if (P.x > c && G.cp < c) { G.cp = c; showMsg('Punto guardado'); }
    const nearShop = SHOPS.some(s => Math.abs(P.x + 14 - s) < 55);
    if (nearShop && !G.shopIn) { G.shopIn = true; openShop(); }
    else if (!nearShop && G.shopIn && !SHOPS.some(s => Math.abs(P.x + 14 - s) < 130)) G.shopIn = false;
    if (P.x + P.w > DOOR_X) startBoss();
  }
}
/* ===== Escenario 3 y 4: sala del jefe, explosión final, rescate ===== */
const BW = 1700;
function startBoss(retry) {
  if (!retry) { G.bossSnap = {}; for (const k of ['maxhp', 'shield', 'ammo', 'rocks', 'torch', 'coins', 'armorOn', 'shieldItems']) G.bossSnap[k] = P[k]; }
  G.scene = 'boss'; G.projs = []; G.webs = []; G.coins = []; G.enemies = []; G.texts = []; G.items = [];
  const surf = [{ x: 0, y: GY, w: BW }]; G.sh = { on: false, hp: 100, t: 0, n: 0, flash: 0, brk: 0 };
  G.level = { w: BW, surf }; P.x = 40; P.y = GY - 48; P.vx = P.vy = 0; P.sx = 40; P.sy = GY - 48; P.stuck = 0; P.slow = 0; P.stuckWeb = null; P.torch = 3;
  G.intro = { t: 0, done: false }; G.final = null; Q = null;
  showMsg(D.fireOn ? 'No hay vuelta atrás. Cruza las piedras rojas del fondo: despiertan un escudo' : 'No hay vuelta atrás. Aquí no hay refugio', 4);
}
function spawnQueen() {
  G.intro.done = true; SFX.boom(); G.shake = 16;
  Q = makeQueen(); showMsg('LA ARAÑA REINA', 2.5);
}
function makeQueen() {
  const q = {
    alive: true, x: P.x < 800 ? P.x + 560 : P.x - 620, y: -260, w: 200, hp: D.hp, max: D.hp, phase: 1, st: 'enter', t: 1, rest: 1.2, idx: 0,
    dir: -1, fireOn: D.fireOn, fireT: 0, fireN: 0, screams: 0, food: 200, spike: 0, frontHits: 0, flash: 0, vcount: 0, webNeed: 13,
    roarInv: 0, charges: 0, landX: 0, legsLeft: 0, legsT: 0, sub: '', vx: 0, anim: 0, shown: false
  };
  q.box = () => ({ x: q.x - 90, y: GY - 130, w: 180, h: 130 });
  q.hittable = () => q.alive && q.st !== 'away' && q.st !== 'jumpUp' && q.st !== 'enter' && q.st !== 'dying' && q.roarInv <= 0;
  q.facingPlayer = () => Math.sign((P.x + 14) - q.x) === q.dir;
  q.recoil = () => { if (q.st === 'away' || q.st === 'dying' || q.st === 'enter') return; q.st = 'recoil'; q.t = 1.6; floatText(q.x, GY - 150, '¡Retrocede!', '#ffb060'); };
  return q;
}
function dmgQueen(d) {
  if (Q.st === 'dying') return;
  Q.hp -= d; Q.flash = .1; SFX.hit();
  if (Q.hp <= 0) {
    if (G.sh && !G.sh.on) G.sh.t = Math.min(G.sh.t, 1.5); Q.hp = 0; Q.st = 'dying'; Q.swell = Q.t = D.fireOn ? D.fin.t : 6; Q.fireOn = D.fireOn; Q.alive = true; G.shake = 10; SFX.roar(); G.enemies = []; G.projs = []; G.final = { t: Q.t, tot: Q.t };
    showMsg(D.fireOn ? '¡La Reina se hincha! Corre a las piedras rojas' : '¡La Reina se hincha! Aléjate de ella', 3.5); return;
  }
  if (Q.phase === 1 && Q.hp <= Q.max * D.p2) { Q.phase = 2; Q.idx = 0; Q.vcount = 0; Q.rest = 1; }
  else if (Q.phase === 2 && Q.hp <= Q.max * D.p3) { Q.phase = 3; Q.idx = 0; Q.vcount = 0; Q.rest = .8; }
}
const PATTERN = [null,
  ['legs', 'legs', 'web', 'legs', 'charge'],
  ['legs', 'roar', 'legs', 'charge', 'web', 'vanish', 'legs', 'legs', 'charge'],
  ['roar', 'legs', 'charge', 'legs', 'web', 'vanish', 'legs', 'roar', 'charge', 'legs', 'legs', 'web']];
function qMaxX() { return shieldUp() ? FIRE.x1 - 60 : BW - 140; }
function pickAttack() {
  let a = PATTERN[Q.phase][Q.idx++ % PATTERN[Q.phase].length];
  if (a === 'roar' && Q.phase < 2) a = 'legs';
  if (a === 'vanish' && (Q.vcount >= D.vmax || Q.phase < 2)) a = 'legs';
  Q.st = a; Q.sub = 'go'; Q.t = 0; Q.hitDone = false;
  if (a === 'legs') Q.legsLeft = rint(D.legs[0], D.legs[1]) + (Q.phase === 3 ? 0 : 0);
  if (a === 'charge') Q.charges = D.dbl[Q.phase - 1];
  if (a === 'web') Q.webNeed = rint(D.web[0], D.web[1]);
}
function protectedP() { return shieldUp() && inCircle(); }
function updQueen(dt) {
  const q = Q; q.flash = Math.max(0, q.flash - dt); q.roarInv = Math.max(0, q.roarInv - dt); q.anim += dt * 6;
  q.spike = Math.max(0, q.spike - dt);
  if (q.phase === 3 && q.frontHits >= 5 && q.spike <= 0) { q.spike = D.spike; q.frontHits = 0; showMsg('¡Pinchos en las patas!', 1.6); }
  const dxp = (P.x + 14) - q.x;
  if (q.st !== 'charge' && q.st !== 'away' && q.st !== 'recoil' && q.st !== 'dying') q.dir = Math.sign(dxp) || q.dir;
  if (q.st !== 'enter' && q.st !== 'away' && q.st !== 'jumpUp' && !protectedP() && hit(q.box(), P) && q.st !== 'dying') hurt(15, q.x);
  switch (q.st) {
    case 'enter': q.y = Math.min(0, q.y + 520 * dt); q.t -= dt; if (q.t <= 0) { q.y = 0; q.st = 'idle'; G.shake = 14; SFX.boom(); } break;
    case 'idle':
      q.rest -= dt; { const tgt = Math.min(q.x + Math.sign(dxp) * 1, qMaxX()); if (Math.abs(dxp) > 260) q.x = clamp(q.x + Math.sign(dxp) * 120 * dt, 130, qMaxX()); }
      if (q.rest <= 0) pickAttack(); break;
    case 'legs': {
      if (q.sub === 'go') { if (Math.abs(dxp) > 170 && q.t < 2.2) { q.t += dt; q.x = clamp(q.x + Math.sign(dxp) * 260 * dt, 130, qMaxX()); } else { q.sub = 'tele'; q.t = D.react; } }
      else if (q.sub === 'tele') { q.t -= dt; if (q.t <= 0) { q.sub = 'hit'; q.t = 0; q.hitDone = false; } }
      else { // golpes
        q.t += dt;
        if (q.t >= .12 && !q.hitDone) {
          q.hitDone = true; q.swing = .2;
          q.x = clamp(q.x + q.dir * 45, 130, qMaxX()); const dx2 = (P.x + 14) - q.x; const ok = Math.abs(dx2) < 250 && q.facingPlayer() && P.y + P.h > GY - 55;
          if (ok) { if (protectedP()) shHit(20); else hurt(25 + (q.spike > 0 ? 25 : 0), q.x); }
        }
        if (q.t >= .38) { q.legsLeft--; q.t = 0; q.hitDone = false; if (q.legsLeft <= 0) { q.st = 'idle'; q.rest = D.rest; } }
      } break;
    }
    case 'web':
      if (q.sub === 'go') { q.sub = 'tele'; q.t = .5; }
      else {
        q.t -= dt; if (q.t <= 0) {
          const sx = q.x + q.dir * 90, ang = Math.atan2((P.y + 20) - (GY - 100), (P.x + 14) - sx);
          G.projs.push({ o: 'e', k: 'bweb', x: sx, y: GY - 100, w: 20, h: 20, vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, dmg: 8, life: 2 }); q.st = 'idle'; q.rest = D.rest;
        }
      } break;
    case 'charge':
      if (q.sub === 'go') { q.sub = 'tele'; q.t = q.charges < D.dbl[q.phase - 1] ? .35 : D.wind; q.dir = Math.sign(dxp) || 1; }
      else if (q.sub === 'tele') { q.t -= dt; if (q.t <= 0) { q.sub = 'run'; q.t = 0; q.hitDone = false; q.dist = 0; SFX.boom(); } }
      else {
        const mv = D.chargeSpd * dt; q.x += q.dir * mv; q.dist += mv;
        if (!q.hitDone && Math.abs((P.x + 14) - q.x) < 110 && P.y + P.h > GY - 78) { q.hitDone = true; if (protectedP()) shBreak(); else hurt(D.chargeDmg, q.x, { force: P.inv <= 0 }); }
        if (q.x < 130 || q.x > qMaxX() || q.dist > 1000) {
          q.x = clamp(q.x, 130, qMaxX()); G.shake = 8; q.charges--;
          if (q.charges > 0) { q.sub = 'go'; } else { q.st = 'idle'; q.rest = D.rest; }
        }
      } break;
    case 'roar':
      if (q.sub === 'go') { q.sub = 'roar'; q.t = .8; q.roarInv = D.fearInv; SFX.roar(); G.shake = 8; }
      else {
        q.t -= dt; if (q.t <= 0) {
          P.fear = D.fear; q.st = 'idle'; q.rest = D.rest;
          if (protectedP()) shHit(20);
        }
      } break;
    case 'vanish':
      if (q.sub === 'go') { q.sub = 'up'; q.t = .5; q.vcount++; SFX.boom(); }
      else if (q.sub === 'up') {
        q.y -= 1400 * dt; q.t -= dt; if (q.t <= 0) {
          q.sub = 'away'; q.st = 'away'; q.t = q.phase === 3 ? D.up3 : rnd(D.up[0], D.up[1]); q.tot = q.t;
          q.landX = clamp(P.x + rnd(-250, 250), 160, 1250); spawnAdds(); showMsg('Se oyen pasos... ¡prepárate!', 2.5);
        }
      } break;
    case 'away': {
      q.t -= dt; const k = 1 - q.t / q.tot; G.shake = Math.max(G.shake, 1.5 + k * 5); if (Math.floor(q.t * 2.2) !== q.lastStep) { q.lastStep = Math.floor(q.t * 2.2); SFX.step(k); }
      if (q.t <= 2 && q.t > 1.9) q.landX = clamp(P.x + rnd(-120, 120), 160, 1250);
      if (q.t <= 0) { q.x = q.landX; q.y = -300; q.st = 'crash'; q.t = 0; }
    } break;
    case 'crash': q.y += 1800 * dt; if (q.y >= 0) {
      q.y = 0; G.shake = 18; SFX.boom(); q.st = 'idle'; q.rest = D.rest + .6;
      const dx = Math.abs(P.x + 14 - q.x);
      if (protectedP()) { if (dx < 110) shBreak(); else if (dx < D.shockR) shHit(20); } else { if (dx < 110) hurt(D.crush, q.x, { force: true }); else if (dx < D.shockR && P.y + P.h > GY - 40) hurt(D.shock, q.x); }
      G.fx.push({ k: 'shock', x: q.x, t: .6, r: D.shockR });
    } break;
    case 'recoil': q.t -= dt; q.x = clamp(q.x - Math.sign(dxp) * 260 * dt, 130, qMaxX()); if (q.t <= 0) { q.st = 'idle'; q.rest = 1; } break;
    case 'dying': q.t -= dt; { const k = 1 - q.t / q.swell; G.shake = Math.max(G.shake, 3 + 9 * k); if (Math.floor(q.t * 3) !== q.lastStep) { q.lastStep = Math.floor(q.t * 3); SFX.step(k); } } q.x += Math.sin(q.anim * 9) * 1.2;
      if (q.t <= 0) explodeQueen(); break;
  }
  q.swing = Math.max(0, (q.swing || 0) - dt);
}
function spawnAdds() {
  const n = D.adds[0], s = D.adds[1];
  for (let i = 0; i < n + s; i++) { const e = mkEnemy(i < n ? 'normal' : 'soldier', rnd(200, 1300)); e.y = -rnd(20, 200); e.home = e.x; e.big = true; G.enemies.push(e); }
}
function explodeQueen() {
  const q = Q; q.alive = false; G.shake = 24; G.flash = .7; SFX.boom(); G.enemies = []; G.projs = []; G.final = null; hideMsg();
  G.fx.push({ k: 'boom', x: q.x, t: .9, r: 340 }, { k: 'gore', x: q.x, t: 1.6 });
  const dx = Math.abs(P.x + 14 - q.x), safe = protectedP();
  if (safe) { G.sh.flash = .8; G.sh.hp = 0; G.sh.on = false; G.sh.brk = .9; floatText(FIRE.cx, GY - 190, 'El escudo absorbe la explosión', '#ffd36a'); }
  if (!safe && dx < (D.fireOn ? 380 : 460)) {
    if (P.shieldT > 0 && P.shieldHP > 0) { P.shieldHP = 0; P.shieldT = 0; P.inv = 1; G.flash = .5; floatText(P.x, P.y - 40, '¡El escudo resistió la explosión!', '#9fd8ff'); SFX.hit(); }
    else hurt(D.fin.dmg, q.x, { force: true, still: true });
  }
  if (G.mode === 'play' && P.hp > 0) startRescue(q.x);
}
function updFinal(dt) { G.final.t = Math.max(0, G.final.t - dt); }
function startRescue(qx) {
  G.scene = 'rescue'; Q = null; hideMsg(); G.chest = { x: clamp((qx || 1200) - 22, 160, 1750), got: false };
  G.level = { w: 2500, surf: [{ x: 0, y: GY, w: 2500 }] };
  G.diamonds = 0; G.dia = [1800, 1860, 1920, 1980, 2040].map(x => ({ x, y: GY - 24, got: false }));
  G.friend = { x: 2250 };
  P.energy = 500; showMsg('El tesoro de la Reina te espera... y tu amigo más allá', 3.5);
}
function updBossScene(dt) {
  if (!G.intro.done) {
    G.intro.t += dt;
    const near = D.fireOn ? inCircle() : P.x > 1300;
    if ((near && G.intro.t > 10) || G.intro.t > 28) spawnQueen();
    if (G.intro.t > 5 && G.intro.t < 5.1) showMsg('Restos de otras víctimas...', 3);
  } else if (Q && Q.alive) updQueen(dt);
  if (G.final) updFinal(dt);
  for (const f of G.fx) f.t -= dt; pruneIn(G.fx, f => f.t > 0);
}
function updRescue(dt) {
  for (const d of G.dia) if (!d.got && Math.abs(d.x - (P.x + 14)) < 30) { d.got = true; G.diamonds++; P.coins += 1000; SFX.coin(); floatText(d.x, d.y - 20, '+1000', '#7fe3ff'); }
  if (G.chest && !G.chest.got && Math.abs(G.chest.x + 22 - (P.x + 14)) < 46) { G.chest.got = true; G.diamonds += 3; P.coins += 3000; SFX.coin(); G.flash = .15; floatText(G.chest.x + 22, GY - 60, '¡Tesoro de la Reina! +3000', '#ffd36a'); }
  if (Math.abs(G.friend.x - P.x) < 70) endLevel();
}
/* ===== Dibujo ===== */
const STAL = []; { seed = 11; for (let i = 0; i < 90; i++) STAL.push({ x: srand() * 5600, w: 20 + srand() * 50, h: 30 + srand() * 120, l: srand() }); }
function sx(x) { return Math.round(x - G.cam); }
function drawBG() {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0c0a14'); g.addColorStop(1, '#1a1426');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // capas de estalactitas con paralaje
  for (let layer = 0; layer < 2; layer++) {
    const par = layer ? .55 : .3; ctx.fillStyle = layer ? '#171120' : '#110d19';
    for (const s of STAL) {
      if ((s.l > .5) !== !!layer) continue;
      const x = ((s.x - G.cam * par) % 5600 + 5600) % 5600 - 300; if (x > W + 60) continue;
      ctx.beginPath(); ctx.moveTo(x - s.w / 2, 0); ctx.lineTo(x + s.w / 2, 0); ctx.lineTo(x, s.h * (layer ? 1 : .8)); ctx.fill();
    }
  }
  // brillo de hongos lejanos
  ctx.fillStyle = 'rgba(123,211,107,.07)';
  for (let i = 0; i < 14; i++) { const x = ((i * 397 - G.cam * .4) % 1200 + 1200) % 1200 - 120; ctx.beginPath(); ctx.arc(x, 390 + (i % 3) * 14, 5 + (i % 4), 0, 7); ctx.fill(); }
}
function drawGround() {
  for (const s of G.level.surf) {
    const x = sx(s.x); if (x > W || x + s.w < 0) continue;
    if (s.y === GY) {
      ctx.fillStyle = '#231c30'; ctx.fillRect(x, GY, s.w, H - GY);
      ctx.fillStyle = '#34294a'; ctx.fillRect(x, GY, s.w, 5);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < s.w; i += 70) ctx.fillRect(x + i + 12, GY + 20 + (i % 3) * 18, 30, 6);
    } else {
      ctx.fillStyle = '#2b2240'; ctx.fillRect(x, s.y, s.w, 14); ctx.fillStyle = '#3d3059'; ctx.fillRect(x, s.y, s.w, 4);
    }
  }
}
function spShade(c, f) { // f>0 aclara, f<0 oscurece (solo #rgb / #rrggbb)
  if (typeof c !== 'string' || c[0] !== '#') return c; let h = c.slice(1); if (h.length === 3) h = h.replace(/./g, m => m + m); if (h.length !== 6) return c;
  const v = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)).map(x => Math.max(0, Math.min(255, Math.round(f >= 0 ? x + (255 - x) * f : x * (1 + f)))));
  return 'rgb(' + v[0] + ',' + v[1] + ',' + v[2] + ')';
}
function legs(x, y, n, len, col, t, lw) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const half = n / 2, legsArr = [];
  for (let i = 0; i < n; i++) {
    const side = i < half ? -1 : 1, k = i % half, st = Math.sin(t + (i % 2) * Math.PI + k * .9), lift = Math.max(0, st);
    const bx = x + side * (3 + k * 1.6), by = y - 2 - k * .6;
    const kx = x + side * len * (.30 + k * .075), ky = y - len * (.50 - k * .035) - lift * len * .10;
    const fx = x + side * len * (.66 + k * .075 + st * .05), fy = y + len * .36 - lift * len * .12;
    legsArr.push({ i, side, bx, by, kx, ky, fx, fy, back: i % 2 === 0 });
  }
  // patas lejanas más oscuras (profundidad), cercanas encima
  for (const pass of [true, false]) {
    for (const L of legsArr) {
      if (L.back !== pass) continue;
      const c = pass ? spShade(col, -.35) : col;
      ctx.strokeStyle = c; ctx.lineWidth = lw + (pass ? .2 : 1); ctx.beginPath(); ctx.moveTo(L.bx, L.by); ctx.lineTo(L.kx, L.ky); ctx.stroke();           // fémur
      ctx.lineWidth = Math.max(1, lw * .72); ctx.beginPath(); ctx.moveTo(L.kx, L.ky); ctx.quadraticCurveTo(L.kx + L.side * len * .14, L.ky + len * .18, L.fx, L.fy); ctx.stroke(); // tibia
      ctx.fillStyle = spShade(col, pass ? -.15 : .22); ctx.beginPath(); ctx.arc(L.kx, L.ky, Math.max(1.2, lw * .55), 0, 7); ctx.fill();            // rodilla
      if (!pass) { ctx.strokeStyle = 'rgba(190,170,230,.28)'; ctx.lineWidth = Math.max(.7, lw * .3); ctx.beginPath(); ctx.moveTo(L.bx, L.by - 1); ctx.lineTo(L.kx, L.ky - 1); ctx.stroke(); }
      ctx.strokeStyle = c; ctx.lineWidth = Math.max(1, lw * .5); ctx.beginPath(); ctx.moveTo(L.fx, L.fy); ctx.lineTo(L.fx + L.side * 1.5, L.fy + 2.5); ctx.stroke();
    } // garra
  }
}
function spiderBody(e, x, y, d, col, ground) {
  const w = e.w, h = e.h, ax = x - d * w * .15, hx = x + d * w * .3, lite = spShade(col, .35), dark = spShade(col, -.45);
  ctx.save();
  if (ground) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x, e.y + h + 1, w * .55, 3.5, 0, 0, 7); ctx.fill(); }
  const br = 1 + .035 * Math.sin(G.t * 3 + e.x * .1), hy = y - 2 + Math.sin(G.t * 3 + e.x * .1 + 1) * .6;
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(10,5,16,.85)';
  // abdomen con degradado y brillo
  const rw = w * .42 * br, rh = h * .45 * br;
  let g = ctx.createRadialGradient(ax - d * rw * .25, y - rh * .45, rh * .1, ax, y, rw * 1.05); g.addColorStop(0, lite); g.addColorStop(.55, col); g.addColorStop(1, dark);
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(ax, y, rw, rh, 0, 0, 7); ctx.fill(); ctx.stroke();
  // marca dorsal: chevrones + línea central
  ctx.save(); ctx.beginPath(); ctx.ellipse(ax, y, rw * .96, rh * .96, 0, 0, 7); ctx.clip();
  ctx.strokeStyle = dark; ctx.globalAlpha = .55; ctx.lineWidth = Math.max(1.4, w * .045);
  for (let i = 0; i < 3; i++) { const cx0 = ax + d * (rw * .45 - i * rw * .42); ctx.beginPath(); ctx.moveTo(cx0 - d * rw * .12, y - rh * .62); ctx.lineTo(cx0 + d * rw * .1, y - rh * .05); ctx.lineTo(cx0 - d * rw * .12, y + rh * .5); ctx.stroke(); }
  ctx.globalAlpha = .28; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(ax, y + rh * .55, rw * .9, rh * .45, 0, 0, 7); ctx.fill(); ctx.restore(); // sombra inferior
  // cefalotórax
  const cw = w * .22, ch = h * .3;
  g = ctx.createRadialGradient(hx - d * cw * .2, hy - ch * .4, ch * .1, hx, hy, cw * 1.2); g.addColorStop(0, lite); g.addColorStop(.6, col); g.addColorStop(1, dark);
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(10,5,16,.85)'; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(hx, hy, cw, ch, 0, 0, 7); ctx.fill(); ctx.stroke();
  // brillo especular y cerdas
  ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.ellipse(ax - d * w * .05, y - h * .24, w * .17, h * .09, -.3 * d, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(10,5,16,.55)'; ctx.lineWidth = 1; for (let i = 0; i < 5; i++) { const a = -2.6 + i * .5, bx = ax + Math.cos(a) * rw * .95, by = y + Math.sin(a) * rh * .95; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * 3, by + Math.sin(a) * 3); ctx.stroke(); }
  // pedipalpos y quelíceros (colmillos curvos con gota)
  const fx = hx + d * w * .17, fy = y + h * .1, tw = Math.sin(G.t * 6 + e.x) * .8;
  ctx.strokeStyle = spShade(col, -.2); ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(fx - d * 2, fy - 3); ctx.quadraticCurveTo(fx + d * 5, fy - 1 + tw, fx + d * 5.5, fy + 4); ctx.stroke();
  ctx.fillStyle = '#f4ecdc'; ctx.strokeStyle = 'rgba(10,5,16,.7)'; ctx.lineWidth = .8;
  for (const o of [-1.5, 2.2]) { ctx.beginPath(); ctx.moveTo(fx + d * o, fy - 1); ctx.quadraticCurveTo(fx + d * (o + 3.4), fy + 2, fx + d * (o + 1.4), fy + 7); ctx.quadraticCurveTo(fx + d * (o + .6), fy + 3, fx + d * (o - 1.2), fy); ctx.fill(); ctx.stroke(); }
  if (Math.sin(G.t * 2.3 + e.x) > .75) { ctx.fillStyle = 'rgba(160,255,120,.85)'; ctx.beginPath(); ctx.arc(fx + d * 2.8, fy + 9, 1.1, 0, 7); ctx.fill(); }
  ctx.restore();
}
function spiderEyes(e, x, y, d, ec) {
  const ex = x + d * e.w * .36, r = e.w > 55 ? 3.4 : 2.4; ctx.save(); ctx.shadowColor = ec; ctx.shadowBlur = 6; ctx.fillStyle = ec;
  const bl = ((G.t * .8 + e.x * .013) % 4) > 3.88, ry = bl ? r * .22 : r; // parpadeo
  ctx.beginPath(); ctx.ellipse(ex, y - 5, r, ry, 0, 0, 7); ctx.ellipse(ex + d * r * 2.1, y - 4, r, ry, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0; if (bl) { ctx.restore(); return; }
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(ex - d * .5, y - 6, r * .35, 0, 7); ctx.arc(ex + d * r * 1.6, y - 5, r * .35, 0, 7); ctx.fill();
  ctx.globalAlpha = .6; ctx.fillStyle = ec; ctx.beginPath(); ctx.arc(ex + d * r, y - 9, r * .55, 0, 7); ctx.fill(); ctx.restore();
}
function drawSpider(e) {
  const t = ETYPE[e.type], x = sx(e.x + e.w / 2), y = e.y + e.h * .55, col = e.hurt > 0 ? '#fff' : (e.tiny ? '#a33' : t.col);
  legs(x, y, 8, e.w * .9, '#0a0810', e.anim, e.tiny ? 1.5 : 2.5);
  const hd = Math.sign(P.x - e.x) || 1;
  spiderBody(e, x, y, hd, col, true);
  spiderEyes(e, x, y, hd, e.type === 'soldier' ? '#9fe0ff' : '#ff4c4c');
  if (e.type === 'soldier') { ctx.fillStyle = 'rgba(160,220,255,.5)'; ctx.fillRect(x - 6, y - 3, 12, 2); }
  if (e.shield && e.shield.hp > 0) {
    const sxp = x + hd * (e.w * .62), hh = e.h * 1.15, r = e.shield.hp / e.shield.max;
    ctx.fillStyle = '#5a9ad8'; ctx.strokeStyle = '#e8f0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sxp, y - 2, 7, hh * .5, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,' + (.25 + .35 * r) + ')'; ctx.fillRect(sxp - 1.5, y - hh * .35, 3, hh * .7);
  }
}
function drawQueen() {
  const q = Q, x = sx(q.x), y = GY + q.y, d = q.dir, sc = 1.0, t = q.anim;
  if (q.st === 'away') return;
  ctx.save(); ctx.translate(x, y); if (q.flash > 0) ctx.globalAlpha = .7;
  { const qb = Math.sin(G.t * 2.4) * .022; ctx.scale(1 - qb * .5, 1 + qb); }
  const kd = q.st === 'dying' ? 1 - q.t / (q.swell || 1) : 0;
  if (kd > 0) { const sc2 = 1 + .65 * kd + Math.sin(q.anim * 14) * .02 * (1 + kd * 3); ctx.scale(sc2, sc2); }
  const crouch = (q.st === 'charge' && q.sub === 'tele') ? 18 : 0;
  // patas
  ctx.strokeStyle = q.spike > 0 ? '#e8e0d0' : '#0b0810'; ctx.lineWidth = q.spike > 0 ? 9 : 12; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1, k = i % 4, ph = Math.sin(t * (q.st === 'charge' && q.sub === 'run' ? 3 : 1) + i) * 6, run = q.st === 'charge' && q.sub === 'run', pp = t * (run ? 2.2 : .35) + (k % 2) * Math.PI + (side > 0 ? 1.57 : 0), sw = Math.sin(pp) * (run ? 15 : 2), lf = Math.max(0, Math.cos(pp)) * (run ? 12 : 1);
    const isF = side === d && k < 2, hitK = (q.st === 'legs' && q.sub === 'hit' && isF) ? 1 : 0, teleK = (q.st === 'legs' && q.sub === 'tele' && isF) ? 1 : 0;
    ctx.beginPath(); ctx.moveTo(side * 30, -70 + crouch);
    ctx.lineTo(side * (95 + k * 12) + (hitK ? d * 60 : 0), -150 + k * 18 + ph + crouch - (hitK ? 20 : 0) - (teleK ? 90 : 0));
    ctx.lineTo(side * (150 + k * 18) + (hitK ? d * 110 : 0) - (teleK ? d * 20 : 0) + sw, -4 - (teleK ? 170 : 0) - lf); ctx.stroke();
    if (q.spike > 0 && side === d) { ctx.fillStyle = '#e8e0d0'; for (let s = 0; s < 3; s++) { ctx.beginPath(); ctx.moveTo(side * (150 + k * 18) - 6, -20 - s * 18); ctx.lineTo(side * (150 + k * 18) + side * 18, -26 - s * 18); ctx.lineTo(side * (150 + k * 18) + 6, -10 - s * 18); ctx.fill(); } }
  }
  // abdomen y cuerpo
  const wob = q.st === 'dying' ? Math.sin(t * 14) * 4 : 0;
  const ab = ctx.createRadialGradient(-d * 60, -90, 10, -d * 60, -90, 90); ab.addColorStop(0, '#6a2a74'); ab.addColorStop(1, '#2a0f33');
  ctx.fillStyle = ab; ctx.beginPath(); ctx.ellipse(-d * 62 + wob, -82 + crouch, 78, 62, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#c93fb0'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-d * (40 + i * 18) + wob, -100 + crouch + (i % 2) * 14, 6, 0, 7); ctx.fill(); }
  { const qb2 = { key: 'queen', st: '', atk: null }; ctx.save(); ctx.translate(wob, crouch); bossDeco(qb2, d, null, 'A'); ctx.restore(); }
  if (kd > 0) { ctx.fillStyle = 'rgba(255,70,90,' + (.12 + .45 * kd * Math.abs(Math.sin(q.anim * (5 + kd * 22)))) + ')'; ctx.beginPath(); ctx.ellipse(-d * 62 + wob, -82 + crouch, 78, 62, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#3a1744'; ctx.beginPath(); ctx.ellipse(d * 34, -78 + crouch, 50, 44, 0, 0, 7); ctx.fill();
  { const qb2 = { key: 'queen', st: '', atk: null }; ctx.save(); ctx.translate(0, crouch); bossDeco(qb2, d, null, 'H'); ctx.restore(); }
  // ojos
  const glow = (q.st === 'charge' && q.sub === 'tele') ? '#ffffff' : '#ff3a5a';
  ctx.fillStyle = glow; ctx.shadowColor = glow; ctx.shadowBlur = 14;
  const qbl = (G.t % 4.1) < .13 ? .2 : 1;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(d * (50 + (i % 2) * 12), -92 + crouch + Math.floor(i / 2) * 14, 5, 5 * qbl, 0, 0, 7); ctx.fill(); }
  ctx.shadowBlur = 0;
  if (qbl > .5) { ctx.fillStyle = '#16000a'; const lk = clamp((P.x + 14 - q.x) / 260, -1, 1) * 1.8; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(d * (50 + (i % 2) * 12) + lk, -92 + crouch + Math.floor(i / 2) * 14, 1.9, 0, 7); ctx.fill(); } }
  if (q.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(.6, q.flash * 6) + ')'; ctx.beginPath(); ctx.ellipse(-d * 62, -82 + crouch, 78, 62, 0, 0, 7); ctx.ellipse(d * 34, -78 + crouch, 50, 44, 0, 0, 7); ctx.fill(); }
  // colmillos
  ctx.fillStyle = '#efe6d6'; ctx.beginPath(); ctx.moveTo(d * 70, -64 + crouch); ctx.lineTo(d * 78, -42 + crouch); ctx.lineTo(d * 62, -60 + crouch); ctx.fill();
  if (q.st === 'roar' && q.sub === 'roar') { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3; for (let r = 1; r <= 3; r++) { ctx.beginPath(); ctx.arc(d * 70, -60, 20 + r * 30 + (q.t * 80) % 30, -.8, .8); ctx.stroke(); } }
  ctx.restore();
  if (q.st === 'legs' && (q.sub === 'tele' || q.sub === 'hit')) { ctx.fillStyle = q.sub === 'hit' ? 'rgba(255,60,80,.35)' : 'rgba(255,60,80,.16)'; ctx.fillRect(d > 0 ? x + 20 : x - 270, GY - 70, 250, 70); }
  if (q.st === 'charge' && q.sub === 'tele') { ctx.fillStyle = 'rgba(255,60,80,.18)'; ctx.fillRect(d > 0 ? x : x - 700, GY - 80, 700, 80); }
}
function drawItems() {
  for (const it of G.items) {
    if (it.life < 3 && Math.floor(G.t * 10) % 2) continue;
    const x = sx(it.x), y = it.y + Math.sin(G.t * 5 + it.x) * (it.on ? 2 : 0);
    if (x < -20 || x > W + 20) continue;
    const col = it.k === 'hp' ? '#e0364d' : it.k === 'ammo' ? '#ff9a3a' : it.k === 'coin' ? '#f2c14e' : it.k === 'torch' ? '#ff8a2b' : '#8ac4ff';
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10;
    if (it.k === 'hp') { ctx.beginPath(); ctx.moveTo(x, y + 7); ctx.bezierCurveTo(x - 12, y - 2, x - 6, y - 10, x, y - 4); ctx.bezierCurveTo(x + 6, y - 10, x + 12, y - 2, x, y + 7); ctx.fill(); }
    else if (it.k === 'torch') { ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 2, y - 4, 4, 14); ctx.fillStyle = '#ff8a2b'; ctx.beginPath(); ctx.ellipse(x, y - 9, 4, 7 + Math.sin(G.t * 12) * 1.5, 0, 0, 7); ctx.fill(); }
    else if (it.k === 'ammo') { const k = 1 + Math.min(it.v, 15) / 30; ctx.fillStyle = '#7a5a2a'; ctx.fillRect(x - 9 * k, y - 8 * k, 18 * k, 13 * k); ctx.fillStyle = '#d9b36a'; ctx.fillRect(x - 9 * k, y - 8 * k, 18 * k, 3); ctx.fillStyle = '#ff9a3a'; for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 5 * k - 1.5, y - 14 * k, 3, 7 * k); ctx.fillStyle = '#fff'; ctx.font = '700 9px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(it.v, x, y + 4 * k); ctx.textAlign = 'left'; }
    else if (it.k === 'coin') { ctx.beginPath(); ctx.ellipse(x, y, 5 + Math.abs(Math.cos(G.t * 4 + it.x)) * 2, 7, 0, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(x - 7, y - 7); ctx.lineTo(x + 7, y - 7); ctx.lineTo(x + 6, y + 2); ctx.lineTo(x, y + 8); ctx.lineTo(x - 6, y + 2); ctx.fill(); }
    ctx.shadowBlur = 0;
  }
}
function limb(x0, y0, a1, l1, a2, l2, w, col) {
  const kx = x0 + Math.sin(a1) * l1, ky = y0 + Math.cos(a1) * l1, ex = kx + Math.sin(a2) * l2, ey = ky + Math.cos(a2) * l2;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(kx, ky); ctx.lineTo(ex, ey); ctx.strokeStyle = 'rgba(10,6,16,.75)'; ctx.lineWidth = w + 2.2; ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); return [ex, ey];
}
function drawHero(p) {
  if (p.inv > 0 && Math.floor(G.t * 20) % 2) return;
  const f = p.face, cx = sx(p.x) + 14, fy = p.y + 48, st = p.stuck > 0;
  const moving = p.on && Math.abs(p.vx) > 20 && !st, run = moving && Math.abs(p.vx) > 250, air = !p.on;
  const ph = G.t * (run ? 16 : 11), bob = moving ? -Math.abs(Math.sin(ph)) * 2.6 : Math.sin(G.t * 2) * .8;
  const aim = (p.shootT || 0) > 0 || held.fire, hipY = -24 + bob;
  ctx.save(); ctx.translate(cx + hwig(p), fy); ctx.scale(f, 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (!air) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, 1, 13, 3.5, 0, 0, 7); ctx.fill(); }
  // palo a la espalda (cuando no ataca)
  const swing = p.atkT > 0, ta = swing ? 1 - p.atkT / .18 : 0;
  if (!swing && tutHas('atk')) { ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-5, hipY - 6); ctx.lineTo(-15, hipY - 32); ctx.stroke(); }
  // piernas
  for (const side of [-1, 1]) {
    const o = side > 0 ? 0 : Math.PI; let a = moving ? Math.sin(ph + o) * (run ? .95 : .65) : 0, bend = moving ? Math.max(0, -Math.cos(ph + o)) * .9 : 0;
    if (air) { a = side > 0 ? .75 : -.3; bend = side > 0 ? .5 : 1; }
    const e = limb(0, hipY, a, 12, a - bend, 12, 7, side > 0 ? '#3a2d4a' : '#291f37');
    ctx.fillStyle = '#17111f'; ctx.fillRect(e[0] - 3, e[1] - 3, 9, 5);
  }
  // brazo trasero (palo)
  ctx.save(); ctx.translate(0, hipY); ctx.rotate(run ? .13 : (air ? .05 : 0));
  const bs = swing ? 3.6 - ta * 2.4 : (moving ? -Math.sin(ph) * .8 : .12) + (air ? 2.2 : 0);
  const hand = limb(-2, -19, bs, 10, bs - (swing ? 0 : .3), 9, 5, '#2f5a45');
  if (swing || p.torchFx > 0) {
    const ex = hand[0] + Math.sin(bs) * 36, ey = hand[1] + Math.cos(bs) * 36; ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(hand[0], hand[1]); ctx.lineTo(ex, ey); ctx.stroke();
    if (p.torchFx > 0) { ctx.fillStyle = '#ff8a2b'; ctx.shadowColor = '#ff8a2b'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(ex, ey - 4, 8 + Math.random() * 3, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
    if (swing) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hand[0], hand[1], 40, Math.PI / 2 - bs - .5, Math.PI / 2 - bs); ctx.stroke(); }
  }
  // torso
  ctx.fillStyle = p.armorOn ? '#667487' : '#3f6d52'; ctx.beginPath(); ctx.moveTo(-7, -23); ctx.lineTo(7, -23); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(10,6,16,.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (p.armorOn) { ctx.fillStyle = '#8f9cae'; ctx.fillRect(-6, -21, 12, 9); ctx.fillStyle = '#556070'; ctx.fillRect(-8, -24, 5, 5); ctx.fillRect(5, -24, 4, 5); }
  ctx.fillStyle = '#1e1426'; ctx.fillRect(-6, -4, 12, 3); ctx.fillStyle = '#c4792d'; ctx.fillRect(-1, -4, 3, 3);
  // cabeza
  ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(1, -31, 8, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(10,6,16,.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#2b1d12'; ctx.beginPath(); ctx.arc(0, -33, 8.5, Math.PI * 1.02, Math.PI * 1.95); ctx.fill(); ctx.fillRect(-8, -34, 4, 8);
  ctx.fillStyle = '#f6f1e8'; ctx.beginPath(); ctx.ellipse(5.2, -32, 2.6, 2.8, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#1a1a24'; ctx.beginPath(); ctx.arc(6, -31.8, 1.5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(6.2, -32.6, .8, .8);
  ctx.strokeStyle = '#2b1d12'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(2.5, -35); ctx.lineTo(7.5, -34.2); ctx.stroke(); ctx.strokeStyle = 'rgba(120,60,40,.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4.5, -26.5); ctx.lineTo(7, -26.8); ctx.stroke();
  ctx.fillStyle = '#b02a3a'; ctx.fillRect(-6, -24, 11, 4); ctx.beginPath(); ctx.moveTo(-6, -23); ctx.lineTo(-13 - Math.sin(G.t * 9) * 2, -20 + Math.sin(G.t * 7)); ctx.lineTo(-6, -20); ctx.fill();
  // brazo con pistola
  const kick = (p.shootT || 0) > .18 ? -.3 : 0, fa = aim ? 1.5 + kick : (moving ? .45 + Math.sin(ph) * .7 : .4);
  const gh = limb(3, -19, fa, 10, fa + .05, 9, 5, '#d9a779' === 0 ? '' : '#3a7656');
  ctx.save(); ctx.translate(gh[0], gh[1]); ctx.rotate(Math.PI / 2 - fa - (aim ? 0 : .5));
  if (tutHas('fire')) {
    ctx.fillStyle = '#23202b'; ctx.fillRect(-2, -3, 15, 5); ctx.fillStyle = '#3a3646'; ctx.fillRect(9, -4, 9, 3); ctx.fillStyle = '#4a2f1b'; ctx.fillRect(0, 1, 4, 8);
    ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(1, 0, 3, 0, 7); ctx.fill();
    if ((p.shootT || 0) > .2) { ctx.fillStyle = '#ffd36a'; ctx.shadowColor = '#ff8a2b'; ctx.shadowBlur = 16; ctx.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 4 : 11; ctx.lineTo(21 + Math.cos(i * .785) * r, -1 + Math.sin(i * .785) * r); } ctx.fill(); ctx.shadowBlur = 0; }
  } else { ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(1, 0, 3, 0, 7); ctx.fill(); }
  ctx.restore(); ctx.restore(); ctx.restore();
  const x = sx(p.x), y = p.y;
  if (p.fear > 0) { ctx.fillStyle = 'rgba(180,120,255,.8)'; ctx.font = '16px sans-serif'; ctx.fillText('...', x + 6, y - 6); }
}
function drawFire() {
  const x = sx(FIRE.x1), w = FIRE.x2 - FIRE.x1, cx = x + w / 2, sh = G.sh || { on: false, hp: 100, t: 0, flash: 0, brk: 0 }, on = sh.on && sh.hp > 0, ready = !on && sh.t <= 0;
  // piedras rojas (runas)
  for (let i = 0; i < 6; i++) {
    const rx = x + 14 + i * (w - 28) / 5, ry = GY, gl = on ? .9 : ready ? .45 + .35 * Math.sin(G.t * 4 + i) : .12;
    ctx.fillStyle = '#3a2326'; ctx.beginPath(); ctx.moveTo(rx - 15, ry); ctx.lineTo(rx - 10, ry - 17); ctx.lineTo(rx + 8, ry - 20); ctx.lineTo(rx + 16, ry); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.globalAlpha = gl; ctx.fillStyle = '#e0364d'; ctx.shadowColor = '#ff5a4a'; ctx.shadowBlur = on ? 16 : 8; ctx.beginPath(); ctx.moveTo(rx - 9, ry - 3); ctx.lineTo(rx - 5, ry - 14); ctx.lineTo(rx + 5, ry - 15); ctx.lineTo(rx + 10, ry - 3); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  if (on) {
    const rx = w / 2 + 14, ry = 150, a = .16 + .22 * (sh.hp / 100) + sh.flash * .5;
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, GY, rx, ry, 0, Math.PI, 0); ctx.closePath();
    const g = ctx.createRadialGradient(cx, GY - 30, 20, cx, GY - 30, 190); g.addColorStop(0, 'rgba(255,214,120,0)'); g.addColorStop(.75, `rgba(255,190,90,${a * .5})`); g.addColorStop(1, `rgba(255,120,90,${a})`);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = `rgba(255,${sh.hp > 40 ? 220 : 120},120,${.5 + sh.flash})`; ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.55)'; const cr = Math.floor((100 - sh.hp) / 20);
    for (let i = 0; i < cr; i++) { const ax = cx - rx * .7 + i * rx * .35; ctx.beginPath(); ctx.moveTo(ax, GY - ry * (.9 - i * .05)); ctx.lineTo(ax + 10, GY - ry * .6); ctx.lineTo(ax - 6, GY - ry * .4); ctx.stroke(); }
    ctx.restore();
    // barra de durabilidad
    const bw = 150, bx = cx - bw / 2, by = GY - ry - 22; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx - 2, by - 2, bw + 4, 12); ctx.fillStyle = sh.hp > 40 ? '#ffd36a' : '#ff6a4a'; ctx.fillRect(bx, by, bw * sh.hp / 100, 8);
    ctx.fillStyle = '#fff'; ctx.font = '700 11px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ESCUDO', cx, by - 5); ctx.textAlign = 'left';
  } else if (sh.brk > 0) { ctx.save(); ctx.globalAlpha = sh.brk; ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, GY, w / 2 + 14 + (1 - sh.brk) * 60, 150 + (1 - sh.brk) * 40, 0, Math.PI, 0); ctx.stroke(); ctx.restore(); }
  else if (!ready && sh.t > 0) { ctx.fillStyle = 'rgba(255,200,160,.85)'; ctx.font = '700 12px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Runas recargando ' + Math.ceil(sh.t) + 's', cx, GY - 40); ctx.textAlign = 'left'; }
}
const WEB_TINT = { cave: '226,232,244', ice: '200,235,255', tundra: '205,238,255', sand: '236,214,160', forest: '190,228,160', lava: '255,176,120', city: '196,204,238' };
function drawWebObs(cx, frost, theme) {
  const rx = 34, ry = 36, N = 7, sway = Math.sin(G.t * 1.6 + cx * .02) * 1.5;
  const col = (theme && WEB_TINT[theme]) || (frost ? '200,235,255' : '226,232,244');
  const pts = r => { const a = []; for (let i = 0; i < N; i++) { const t = Math.PI + (i / (N - 1)) * Math.PI; a.push([cx + Math.cos(t) * rx * r, GY + Math.sin(t) * ry * r + (r > .9 ? sway * Math.sin(i) : 0)]); } return a; };
  ctx.save(); ctx.lineCap = 'round';
  // velo translúcido
  const o = pts(1); ctx.fillStyle = `rgba(${col},.1)`; ctx.beginPath(); ctx.moveTo(cx - rx, GY); o.forEach(q => ctx.lineTo(q[0], q[1])); ctx.lineTo(cx + rx, GY); ctx.closePath(); ctx.fill();
  // hilos de anclaje al suelo
  ctx.strokeStyle = `rgba(${col},.55)`; ctx.lineWidth = 1.2;[[-rx - 14, -3], [-rx - 6, -8], [rx + 6, -8], [rx + 14, -3]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.moveTo(cx + Math.sign(dx) * rx * .92, GY - 4); ctx.lineTo(cx + dx, GY + dy + 3); ctx.stroke(); });
  // radiales
  ctx.strokeStyle = `rgba(${col},.9)`; ctx.lineWidth = 1.5; o.forEach(q => { ctx.beginPath(); ctx.moveTo(cx, GY); ctx.lineTo(q[0], q[1]); ctx.stroke(); });
  // espirales con caída (catenaria) entre radiales
  [.3, .52, .76, 1].forEach((r, ri) => {
    const a = pts(r); ctx.lineWidth = ri === 3 ? 1.8 : 1.2; ctx.strokeStyle = `rgba(${col},${ri === 3 ? .95 : .7})`; ctx.beginPath(); ctx.moveTo(a[0][0], a[0][1]);
    for (let i = 1; i < a.length; i++) { const mx = (a[i - 1][0] + a[i][0]) / 2, my = (a[i - 1][1] + a[i][1]) / 2; ctx.quadraticCurveTo(mx, my + 5 * r + 1, a[i][0], a[i][1]); } ctx.stroke();
  });
  // gotas de rocío / cristales
  const g = pts(.76); ctx.fillStyle = frost ? '#ffffff' : '#f4f8ff'; g.forEach((q, i) => { if (i % 2) return; ctx.globalAlpha = .55 + .4 * Math.sin(G.t * 3 + i + cx); ctx.beginPath(); ctx.arc(q[0], q[1] + 2, 1.9, 0, 7); ctx.fill(); }); ctx.globalAlpha = 1;
  ctx.restore();
}
function drawWebsAndDeco() {
  for (const w of G.webs) { const x = sx(w.x); if (x > W || x < -80) continue; drawWebObs(x + 25, w.frost, CAMP.on && C && C.theme ? C.theme : 'cave'); }
  if (G.scene === 'cave') {
    for (const wx of WEBS) { const x = sx(wx + 95); if (x > -40 && x < W + 40) skullPile(x, GY, .8); }
    for (const c of CHECKS) { const x = sx(c); ctx.fillStyle = G.cp >= c ? '#7bd36b' : '#554a70'; ctx.fillRect(x, GY - 54, 3, 54); ctx.beginPath(); ctx.moveTo(x + 3, GY - 54); ctx.lineTo(x + 26, GY - 45); ctx.lineTo(x + 3, GY - 36); ctx.fill(); }
    // tienda y puerta
    for (const shopX of SHOPS) { const s = sx(shopX); if (s < -110 || s > W + 110) continue; drawShopHouse(s, 'shop', 'TIENDA'); }
    const d = sx(DOOR_X); ctx.fillStyle = '#120e19'; ctx.fillRect(d, 0, 400, H); ctx.fillStyle = '#2a2138'; ctx.fillRect(d - 30, 0, 30, GY);
    ctx.strokeStyle = 'rgba(207,216,232,.7)'; ctx.lineWidth = 1.5; for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(d - 30, 20 + i * 45); ctx.lineTo(d, 50 + i * 45 - 20); ctx.stroke(); }
  } else if (G.scene === 'boss') {
    ctx.fillStyle = '#120e19'; ctx.fillRect(sx(-60), 0, 60, H);
    // restos y telarañas gigantes
    ctx.strokeStyle = 'rgba(207,216,232,.35)'; ctx.lineWidth = 1.5;
    for (const bx of [300, 760, 1150]) { const x = sx(bx); for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (i - 3) * 70, 260 + (i % 2) * 40); ctx.stroke(); } ctx.beginPath(); ctx.arc(x, 0, 120, 0, 3.14); ctx.stroke(); ctx.beginPath(); ctx.arc(x, 0, 200, .3, 2.84); ctx.stroke(); }
    for (const [bx, sc] of [[180, 1], [420, 1.25], [650, .9], [900, 1.3], [1110, 1], [1230, 1.2], [1620, 1]]) skullPile(sx(bx), GY, sc);
  }
}
function drawChest(x, gy, t) {
  ctx.save(); const gl = .5 + .4 * Math.sin(t * 4);
  ctx.shadowColor = '#ffd36a'; ctx.shadowBlur = 18 * gl + 6; ctx.fillStyle = '#7a4a22'; ctx.fillRect(x - 22, gy - 24, 44, 24);
  ctx.shadowBlur = 0; ctx.fillStyle = '#9a6030'; ctx.beginPath(); ctx.moveTo(x - 22, gy - 24); ctx.quadraticCurveTo(x, gy - 44, x + 22, gy - 24); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(x - 22, gy - 26, 44, 4); ctx.fillRect(x - 4, gy - 28, 8, 12);
  ctx.fillStyle = '#7fe3ff'; ctx.globalAlpha = .6 + .4 * gl; ctx.beginPath(); ctx.moveTo(x, gy - 54 - 4 * gl); ctx.lineTo(x + 7, gy - 46); ctx.lineTo(x, gy - 38); ctx.lineTo(x - 7, gy - 46); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawEntities() {
  for (const c of G.coins) if (!c.got) { const x = sx(c.x); if (x < -20 || x > W + 20) continue; ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.ellipse(x, c.y + Math.sin(G.t * 4 + c.x) * 2, 6 * Math.abs(Math.cos(G.t * 3 + c.x * .01)) + 1.5, 7, 0, 0, 7); ctx.fill(); }
  if (G.scene === 'rescue') {
    if (G.chest && !G.chest.got) drawChest(sx(G.chest.x) + 22, GY, G.t);
    for (const d of G.dia) if (!d.got) { const x = sx(d.x); ctx.fillStyle = '#7fe3ff'; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(x, d.y - 12); ctx.lineTo(x + 10, d.y); ctx.lineTo(x, d.y + 12); ctx.lineTo(x - 10, d.y); ctx.fill(); ctx.shadowBlur = 0; }
    const fx = sx(G.friend.x); ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(fx + 14, GY - 40, 8, 0, 7); ctx.fill(); ctx.fillStyle = '#8a4f3a'; ctx.fillRect(fx + 5, GY - 32, 18, 20); ctx.fillStyle = '#33283f'; ctx.fillRect(fx + 6, GY - 12, 7, 12); ctx.fillRect(fx + 15, GY - 12, 7, 12);
  }
  drawItems();
  for (const e of G.enemies) {
    if (sx(e.x) < -80 || sx(e.x) > W + 80) continue; drawSpider(e); if (e.max && e.hp < e.max) { const bx = sx(e.x + e.w / 2) - 16; ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, e.y - 11, 34, 6); ctx.fillStyle = '#e0364d'; ctx.fillRect(bx, e.y - 10, 32 * e.hp / e.max, 4); }
    if (e.shield && e.shield.hp > 0 && Math.abs(e.x - P.x) < 420) {
      const x0 = sx(e.x + e.w / 2) - 16; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x0, e.y - 16, 32, 3); ctx.fillStyle = '#6ab0ff'; ctx.fillRect(x0, e.y - 16, 32 * clamp(e.shield.hp / e.shield.max, 0, 1), 3);
      ctx.save(); ctx.font = '700 11px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#bcd8ff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(e.shield.n, x0 + 16, e.y - 20); ctx.fillText(e.shield.n, x0 + 16, e.y - 20); ctx.restore();
    }
  }
  if (G.scene === 'boss') { drawFire(); if (Q && Q.st === 'away') { const k = 1 - Q.t / Q.tot; if (Q.t < 2.2) { ctx.fillStyle = `rgba(0,0,0,${.2 + (1 - Q.t / 2.2) * .5})`; ctx.beginPath(); ctx.ellipse(sx(Q.landX), GY + 2, 40 + (1 - Q.t / 2.2) * 80, 10 + (1 - Q.t / 2.2) * 10, 0, 0, 7); ctx.fill(); } } if (Q && (Q.alive || Q.st === 'dying')) drawQueen(); }
  drawHero(P); drawShieldFx();
  {
    const cx = sx(P.x) + 14; if (P.umb) { ctx.save(); ctx.translate(cx, P.y - 6); ctx.fillStyle = '#e8c46a'; ctx.beginPath(); ctx.arc(0, 0, 36, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#b8893a'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(i * 24, 0, 12, Math.PI, 0); ctx.fill(); } ctx.strokeStyle = '#6a4a22'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30); ctx.stroke(); ctx.restore(); }
    if (P.dive === 2) { ctx.strokeStyle = 'rgba(255,200,120,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - 8, P.y - 60); ctx.lineTo(cx - 8, P.y - 6); ctx.moveTo(cx + 8, P.y - 70); ctx.lineTo(cx + 8, P.y - 10); ctx.stroke(); }
  }
  for (const p of G.projs) {
    const x = sx(p.x); if (p.k === 'fire' || p.k === 'rock') drawShot(p, x, p.k);
    else { ctx.fillStyle = 'rgba(220,230,245,.9)'; ctx.beginPath(); ctx.arc(x, p.y, p.k === 'bweb' ? 12 : 7, 0, 7); ctx.fill(); }
  }
  for (const f of G.fx) {
    if (drawWeaponFx(f)) continue; const x = sx(f.x), a = clamp(f.t / .8, 0, 1);
    if (f.k === 'shock') { ctx.strokeStyle = `rgba(255,200,150,${a})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, GY, f.r * (1 - f.t / .6), 18, 0, 0, 7); ctx.stroke(); }
    else if (f.k === 'gore') { const age = 1.6 - f.t; for (let i = 0; i < 30; i++) { const an = i * .9 + .3, v = 120 + (i * 53 % 260), px = x + Math.cos(an) * v * age, py = GY - 80 + Math.sin(an) * v * age * .8 + 700 * age * age; if (py > GY + 4) continue; ctx.fillStyle = i % 3 ? '#6a2a74' : '#c93fb0'; ctx.beginPath(); ctx.arc(px, py, 3 + (i % 4) * 1.6, 0, 7); ctx.fill(); } }
    else { ctx.fillStyle = `rgba(255,200,120,${a * .6})`; ctx.beginPath(); ctx.arc(x, GY - 60, f.r * (1 - a * .6), 0, 7); ctx.fill(); }
  }
  ctx.font = '700 15px Chakra Petch, sans-serif'; ctx.textAlign = 'center';
  drawFloatTexts(0);
}
function skull(x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(0, 1, 13, 3, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#d9d1bd'; ctx.beginPath(); ctx.ellipse(0, -12, 11.5, 11, 0, 0, 7); ctx.fill();            // cráneo
  ctx.beginPath(); ctx.roundRect(-7, -6, 14, 8, 2); ctx.fill();                                              // mandíbula
  ctx.fillStyle = '#b9b09a'; ctx.beginPath(); ctx.ellipse(5, -15, 5, 6, .3, 0, 7); ctx.fill();               // sombra lateral
  ctx.fillStyle = '#0d0a12'; ctx.beginPath(); ctx.ellipse(-4.6, -11, 3.4, 4, 0, 0, 7); ctx.ellipse(4.6, -11, 3.4, 4, 0, 0, 7); ctx.fill(); // órbitas
  ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(-2, -4.5); ctx.lineTo(2, -4.5); ctx.fill();               // nariz
  ctx.fillStyle = '#0d0a12'; for (let k = -3; k <= 3; k++) ctx.fillRect(k * 1.9 - .4, -2.2, .9, 4);          // dientes
  ctx.strokeStyle = '#6d6556'; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(-5, -21); ctx.lineTo(-2, -17); ctx.lineTo(-4, -14); ctx.stroke(); // grieta
  ctx.restore();
}
function bone(x1, y1, x2, y2) {
  ctx.strokeStyle = '#cfc6b4'; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.fillStyle = '#cfc6b4'; for (const [bx, by] of [[x1, y1], [x2, y2]]) { ctx.beginPath(); ctx.arc(bx - 1.5, by - 1.5, 2.6, 0, 7); ctx.arc(bx + 1.5, by + 1.5, 2.6, 0, 7); ctx.fill(); }
}
function skullPile(x, gy, s) {
  if (x < -60 || x > W + 60) return;
  bone(x - 30 * s, gy - 3, x + 22 * s, gy - 9 * s); bone(x - 20 * s, gy - 9 * s, x + 30 * s, gy - 2);
  skull(x - 16 * s, gy - 1, .85 * s, -.25); skull(x + 14 * s, gy - 1, .95 * s, .2); skull(x, gy - 9 * s, 1.1 * s, 0);
}
function drawWallTorches() {
  const cave = G.scene === 'cave', step = cave ? 520 : 420, off = cave ? 300 : 200;
  const i0 = Math.max(0, Math.floor((G.cam - off - 120) / step)), i1 = Math.floor((G.cam + W + 120 - off) / step);
  for (let i = i0; i <= i1; i++) {
    const wx = off + i * step + (i * 137 % 70); if (wx > G.level.w - 60 || (cave && wx > DOOR_X - 60)) continue;
    const x = sx(wx), y = 170 + (i % 3) * 22, fl = Math.sin(G.t * 9 + i * 2.1) * .5 + Math.sin(G.t * 17 + i) * .3;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(x, y - 16, 4, x, y - 16, 220 + fl * 14); rg.addColorStop(0, 'rgba(255,150,60,.36)'); rg.addColorStop(.5, 'rgba(255,110,40,.11)'); rg.addColorStop(1, 'rgba(255,100,30,0)');
    ctx.fillStyle = rg; ctx.fillRect(x - 240, y - 260, 480, 520); ctx.restore();
    ctx.fillStyle = '#4a3626'; ctx.fillRect(x - 3.5, y - 10, 7, 30);       // palo
    ctx.fillStyle = '#2a2230'; ctx.fillRect(x - 8, y + 6, 16, 4); ctx.fillRect(x - 6, y - 13, 12, 5); // soportes de hierro
    ctx.fillStyle = '#e8541f'; ctx.beginPath(); ctx.ellipse(x, y - 25, 8 + fl, 15 + fl * 3, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffa733'; ctx.beginPath(); ctx.ellipse(x, y - 23, 5, 10 + fl * 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff0b0'; ctx.beginPath(); ctx.ellipse(x, y - 21, 2.4, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,90,.8)'; const sp = (G.t * 40 + i * 37) % 50; ctx.fillRect(x + Math.sin(sp * .3 + i) * 7, y - 38 - sp, 1.6, 1.6);
  }
}
function drawShieldFx() {
  if (!(P.shieldT > 0)) return; if (P.shieldT < 2 && Math.floor(G.t * 10) % 2) return;
  const x = sx(P.x) + 14, y = P.y + 26, k = clamp(P.shieldHP / 40, .25, 1), f = P.face;
  ctx.save(); ctx.fillStyle = 'rgba(110,190,255,' + (.10 + .08 * k) + ')'; ctx.strokeStyle = 'rgba(170,225,255,' + (.5 + .4 * k) + ')'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(x, y, 32, 40, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 5; ctx.shadowColor = '#7fd0ff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.ellipse(x, y, 32, 40, 0, f > 0 ? -1.0 : Math.PI - 1.0, f > 0 ? 1.0 : Math.PI + 1.0); ctx.stroke();
  ctx.restore();
}
function render() {
  polishTick(); ctx.save();
  const sh = G.shake; if (sh > .3) ctx.translate(rnd(-sh, sh), rnd(-sh, sh));
  drawBG(); drawWallTorches(); drawGround(); drawWebsAndDeco(); drawEntities();
  if (G.final && D.fireOn) { ctx.fillStyle = '#ffd9a0'; ctx.font = '700 40px Pirata One, serif'; ctx.textAlign = 'center'; ctx.fillText(G.final.t.toFixed(1), W / 2, 70); ctx.textAlign = 'left'; }
  else if (G.final) { ctx.fillStyle = '#ffd9a0'; ctx.font = '700 40px Pirata One, serif'; ctx.textAlign = 'center'; ctx.fillText('¡Aléjate! ' + G.final.t.toFixed(1), W / 2, 70); ctx.textAlign = 'left'; }
  polishWorld();
  ctx.restore();
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,70,90,${G.flash * .6})`; ctx.fillRect(0, 0, W, H); }
  // viñeta
  ctx.fillStyle = vigGrad(.55); ctx.fillRect(0, 0, W, H);
  polishScreen();
}
/* ===== Menús, cinemática, bucle ===== */
function openPanel(html) {
  const ui = $('ui'), old = ui.firstElementChild, key = h => { const m = /<h[12][^>]*>([^<]*)/.exec(h); return m ? m[1] : ''; };
  let keep = null;
  if (old && old.classList.contains('panel') && key(html) && key(html) === key(old.innerHTML)) keep = { t: old.scrollTop, g: [...old.querySelectorAll('.albg')].map(g => g.scrollTop) };
  ui.innerHTML = '<div class="panel">' + html + '</div>';
  if (keep) { const n = ui.firstElementChild; n.style.scrollBehavior = 'auto'; n.scrollTop = keep.t; n.querySelectorAll('.albg').forEach((g, i) => { if (keep.g[i]) g.scrollTop = keep.g[i]; }); }
}
function closePanel() { $('ui').innerHTML = ''; }
const fmt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function openTitle() {
  G.mode = 'title'; hideMsg(); CAMP.on = false; document.body.classList.remove('camp');
  openPanel(`<h1>La Cueva de la Reina</h1>
    <p>Las arañas mutaron y se llevaron a tu amigo. Sigue el rastro de telarañas, cruza la cueva y enfréntate a la Araña Reina.</p>
    <div class="row diff" id="dl">
      ${Object.keys(DIFF).map(k => `<button class="btn ${k === diffKey ? 'sel' : ''}" data-d="${k}">${DIFF[k].label}<small>${k === 'normal' ? 'Reina 1000 de vida' : k === 'hard' ? 'Reina 1200, más rápida · arañas con el doble de vida, daño igual' : 'Reina 1500, sin Círculo de Fuego · arañas con el doble de vida, velocidad y daño'}</small></button>`).join('')}
    </div>
    <p style="font-size:12px;color:#b9b0c8">Tus vidas son siempre 3; la dificultad cambia la vida y el daño enemigo, no tus vidas.</p>
    <p style="font-size:12px">Mover: flechas o A/D · Saltar: espacio (doble salto) · Correr: Shift · Palo: J · Fuego: K · Roca: L · Antorcha: F · Escudo: E · Pausa: P. En el móvil usa los botones de la pantalla.</p>
    <div class="row"><button class="btn go" id="st">Empezar</button></div>${campTitleButtons()}`);
  $('dl').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; diffKey = b.dataset.d; D = DIFF[diffKey]; document.querySelectorAll('#dl .btn').forEach(x => x.classList.toggle('sel', x === b)); };
  $('st').onclick = () => { audioInit(); newGame(); }; campBindTitle();
}
function newGame() {
  D = DIFF[diffKey]; G.dmg = 0; G.time = 0; G.diamonds = 0; G.armor = false; G.shield0 = 0; G.lives = 3; G.shopIn = false; G.final = null; G.fx = [];
  loadCave(false); closePanel(); G.mode = 'cine'; G.ct = 0; $('bossrow').style.display = 'none';
}
function startPlay() { G.mode = 'play'; showMsg('Sigue el rastro de telarañas', 3); }
function togglePause() {
  if (G.mode === 'play') {
    G.mode = 'pause'; openPanel('<h2>Pausa</h2><div class="row"><button class="btn go" id="rs">Continuar</button><button class="btn" id="mn">Menú principal</button></div>');
    $('rs').onclick = togglePause; $('mn').onclick = () => { closePanel(); openTitle(); };
  }
  else if (G.mode === 'pause') { closePanel(); G.mode = 'play'; }
}
$('bpause').onclick = togglePause;
function openShop() {
  G.mode = 'shop'; const last = Math.abs(P.x - SHOP_X) < 300;
  const build = () => {
    const c = P.coins, aCost = P.armorOn ? Math.ceil(.8 * (100 - P.shield)) : 80, aFull = P.armorOn && P.shield >= 100;
    const bt = (id, txt, ok) => `<button class="btn" id="${id}" ${ok ? '' : 'disabled'}>${txt}</button>`;
    openPanel(`<h2>Tienda</h2><p>Monedas: <b style="color:var(--gold)">${c}</b> · Vida ${Math.round(P.hp)}/${P.maxhp} · Balas ${P.ammo} · Antorchas ${P.torch} · Escudos ${P.shieldItems}</p>
      <div class="row">${last ? bt('s1', P.armorOn ? 'Reparar armadura · ' + aCost : 'Comprar armadura (100) · 80', !aFull && c >= aCost) : ''}${bt('s2', 'Botiquín +50 vida · 25', P.hp < P.maxhp && c >= 25)}${bt('s3', 'Antorcha +1 · 30', P.torch < 6 && c >= 30)}${bt('s8', 'Escudo (8 s) · 35', P.shieldItems < 3 && c >= 35)}</div>
      <div class="row">${bt('s4', 'Balas +5 · 10', P.ammo < 60 && c >= 10)}${bt('s5', 'Balas +15 · 30', P.ammo < 60 && c >= 30)}${bt('s6', 'Balas +30 · 60', P.ammo < 60 && c >= 60)}</div>
      <p style="font-size:12px">Máximo 60 balas, 6 antorchas y 3 escudos. El escudo (tecla E) dura 8 s y aguanta 40 de daño.</p>
      <div class="row"><button class="btn go" id="s7">${last ? 'Seguir a la sala del jefe' : 'Seguir'}</button></div>`);
    const buy = (id, cost, fn) => { $(id).onclick = () => { if (P.coins >= cost) { P.coins -= cost; fn(); SFX.buy(); build(); } }; };
    buy('s1', aCost, () => { P.armorOn = true; P.aKind = 'iron'; P.shield = 100; try { CAMP.gear.iron = 100; CAMP.gear.ironOwn = 1; campSave(); } catch (e) { } showMsg('Armadura equipada', 2); });
    buy('s2', 25, () => { P.hp = Math.min(P.maxhp, P.hp + 50); });
    buy('s3', 30, () => { P.torch = Math.min(6, P.torch + 1); });
    buy('s8', 35, () => { P.shieldItems++; });
    buy('s4', 10, () => { P.ammo = Math.min(60, P.ammo + 5); });
    buy('s5', 30, () => { P.ammo = Math.min(60, P.ammo + 15); });
    buy('s6', 60, () => { P.ammo = Math.min(60, P.ammo + 30); });
    $('s7').onclick = () => { closePanel(); G.mode = 'play'; if (last) showMsg('Sigue hacia la puerta', 2); };
  };
  build();
}
function endLevel() {
  G.mode = 'result'; hideMsg(); $('bossrow').style.display = 'none';
  openPanel(`<h2>Nivel completado</h2><p>Tu amigo está herido pero vivo. Salen juntos de la cueva.</p>
    <table class="res"><tr><td>Tiempo</td><td>${fmt(G.time)}</td></tr><tr><td>Daño recibido</td><td>${G.dmg}</td></tr>
    <tr><td>Diamantes</td><td>${G.diamonds}</td></tr><tr><td>Monedas totales</td><td>${P.coins}</td></tr><tr><td>Dificultad</td><td>${D.label}</td></tr></table>
    <div class="row">${campEndButtons()}<button class="btn" id="ag">Jugar de nuevo</button></div>`);
  $('ag').onclick = () => { closePanel(); openTitle(); }; campAfterCueva();
}

/* --- Cinemática del rapto (escenario 1) --- */
const CAPS = [[0, 'Hace años, un experimento intentó controlar a las arañas.'], [4, 'Falló. Las arañas mutaron, se organizaron y el mundo cayó.'],
[9, 'Dos amigos sobrevivieron juntos, aprendiendo a pelear y a esconderse.'], [14, 'Una noche, el ataque llegó por sorpresa.'],
[20, 'No pudiste evitar que se llevaran a tu amigo.'], [25, 'Solo queda un rastro de telarañas hacia la cueva. Entras sin dudar.']];
const CINE_LEN = 30;
function fig(x, y, body, f) { ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(x, y - 40, 9, 0, 7); ctx.fill(); ctx.fillStyle = body; ctx.fillRect(x - 9, y - 32, 18, 22); ctx.fillStyle = '#33283f'; ctx.fillRect(x - 8, y - 10, 7, 12); ctx.fillRect(x + 1, y - 10, 7, 12); }
function drawCine(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#05040a'); g.addColorStop(1, '#17101f'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff'; for (let i = 0; i < 40; i++) ctx.fillRect((i * 97) % W, (i * 53) % 200, 1.5, 1.5);
  ctx.fillStyle = '#120d1a'; ctx.fillRect(0, GY + 10, W, H); ctx.fillStyle = '#1f1830'; ctx.fillRect(0, GY + 10, W, 5);
  // fogata
  const fl = 18 + Math.sin(t * 11) * 4; const rg = ctx.createRadialGradient(480, GY, 5, 480, GY, 260); rg.addColorStop(0, 'rgba(255,140,50,.35)'); rg.addColorStop(1, 'rgba(255,140,50,0)'); ctx.fillStyle = rg; ctx.fillRect(180, 180, 600, 300);
  ctx.fillStyle = '#ff8a2b'; ctx.beginPath(); ctx.moveTo(468, GY + 8); ctx.lineTo(480, GY - fl - 10); ctx.lineTo(492, GY + 8); ctx.fill();
  const lift = t > 20 ? (t - 20) * 55 : 0, hx = 380, fx = 580;
  fig(hx, GY + 10, '#3f6d52', 1);
  const sw = t > 14 && t < 22 ? Math.sin(t * 9) * .9 : -.4; ctx.save(); ctx.translate(hx + 8, GY - 12); ctx.rotate(sw); ctx.fillStyle = '#6b4a2b'; ctx.fillRect(0, -2, 34, 5); ctx.restore();
  if (t < 22 || lift < 520) fig(fx, GY + 10 - lift, '#8a4f3a', -1);
  if (t > 14) {
    const n = 5; for (let i = 0; i < n; i++) {
      const sxp = fx - 80 + i * 40 + Math.sin(t * 2 + i) * 6, d = Math.min(1, (t - 14 - i * .4) / 2); if (d <= 0) continue;
      const syp = (GY - 20 - lift * (t > 20 ? 1 : 0)) * d + 20 * (1 - d) - (t > 20 ? 30 : 0); ctx.strokeStyle = 'rgba(207,216,232,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sxp, 0); ctx.lineTo(sxp, syp); ctx.stroke();
      legs(sxp, syp, 8, 34, '#0a0810', t * 8 + i, 2); ctx.fillStyle = '#5b2a4a'; ctx.beginPath(); ctx.ellipse(sxp, syp, 14, 10, 0, 0, 7); ctx.fill();
    }
  }
  let cap = ''; for (const c of CAPS) if (t >= c[0]) cap = c[1];
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H - 80, W, 80); ctx.fillStyle = '#efe6d6'; ctx.font = '22px Pirata One, serif'; ctx.textAlign = 'center'; ctx.fillText(cap, W / 2, H - 40);
  ctx.fillStyle = '#9a8fa8'; ctx.font = '12px Chakra Petch, sans-serif'; ctx.fillText('Toca o pulsa saltar para omitir', W / 2, H - 16); ctx.textAlign = 'left';
  if (t > CINE_LEN - 1.5) { ctx.fillStyle = `rgba(0,0,0,${(t - (CINE_LEN - 1.5)) / 1.5})`; ctx.fillRect(0, 0, W, H); }
}
cv.addEventListener('pointerdown', () => { audioInit(); if (G.mode === 'cine') startPlay(); });

/* --- HUD --- */
const hc = {};
function setH(id, v, bar, max) {
  if (hc[id] === v) return; const prev = hc[id]; hc[id] = v; const el = $(id);
  if (bar) { el.style.transform = 'scaleX(' + clamp(v / max, 0, 1) + ')'; return; }
  el.textContent = v;
  const ch = el.closest && el.closest('.chip'), n = +v;
  if (ch && prev !== undefined && !isNaN(n) && n > +prev) { ch.classList.remove('pop'); void ch.offsetWidth; ch.classList.add('pop'); }
}
function hudChip(id, on, empty) { const c = $(id); if (!c) return; c.classList.toggle('off', !on); c.classList.toggle('empty', !!empty); }
let hudPrevHp = -1;
function hud() {
  setH('hpb', Math.round(P.hp), 1, P.maxhp); setH('hpt', Math.round(P.hp)); setH('lvt', G.lives); setH('sdt', P.shieldT > 0 ? Math.ceil(P.shieldT) + 's' : P.shieldItems); setH('enb', Math.round(P.energy), 1, 500); setH('ent', Math.round(P.energy));
  setH('shb', Math.round(P.shield), 1, P.aKind === 'royal' ? 300 : 100); setH('sht', Math.round(P.shield)); setH('amt', P.ammo); setH('rkt', P.rocks); setH('tot', P.torch); setH('cot', P.coins);
  // lo secundario solo aparece cuando tiene algo que decir
  hudChip('chAm', P.ammo > 0); hudChip('chRk', P.rocks > 0); hudChip('chTo', true, P.torch < 1); hudChip('chSd', P.shieldItems > 0 || P.shieldT > 0);
  $('armrow').classList.toggle('off', !(P.shield > 0));
  $('enbar').classList.toggle('full', P.energy >= 495);
  const hb = $('hpbar'); hb.classList.toggle('low', P.hp > 0 && P.hp <= P.maxhp * .3);
  if (hudPrevHp >= 0 && P.hp < hudPrevHp - .5) { hb.classList.remove('hit'); void hb.offsetWidth; hb.classList.add('hit'); }
  hudPrevHp = P.hp;
  const br = $('bossrow'), show = Q && (Q.alive) && G.scene === 'boss'; br.style.display = show ? 'flex' : 'none';
  if (show) { setH('bsb', Math.round(Q.hp), 1, Q.max); setH('bst', Math.max(0, Math.round(Q.hp))); }
}

/* --- Bucle --- */
let last = 0;
function frame(ts) {
  ctx.setTransform(RK, 0, 0, RK, 0, 0);
  const raw = ts - last; /* si el equipo no da abasto con la resolución alta, baja a la normal para que no haya tirones */
  if (RK > 1 && raw < 250) { if (raw > 21) RKslow++; if (++RKn >= 120) { if (RKslow >= 18) { RKcap = 1; fit(); } RKn = 0; RKslow = 0; } }
  const dt = Math.min(.033, raw / 1000 || 0); last = ts;
  albTrack();
  if (CAMP.on) { campFrame(dt); }
  else if (G.mode === 'cine') {
    G.ct += dt; if (pressed.jump || pressed.atk || G.ct > CINE_LEN) startPlay(); drawCine(Math.min(G.ct, CINE_LEN));
  } else if (G.mode === 'title') {
    G.t += dt; G.cam = (G.t * 40) % 400; G.level = G.level || { w: CAVE_W, surf: surfacesCave() }; P = P || newPlayer(); drawBG(); drawWallTorches(); drawGround();
  } else {
    if (G.mode === 'play') {
      G.t += dt; G.time += dt;
      updPlayer(dt); updEnemies(dt); updProjs(dt); updPickups(); updItems(dt);
      if (G.scene === 'boss') updBossScene(dt); else if (G.scene === 'rescue') updRescue(dt);
      for (const f of G.fx) f.t -= dt; pruneIn(G.fx, f => f.t > 0);
      for (const t of G.texts) t.t -= dt; pruneIn(G.texts, t => t.t > 0);
      G.shake = Math.max(0, G.shake - dt * 22); G.flash = Math.max(0, G.flash - dt);
      if (G.msgT > 0 && (G.msgT -= dt) <= 0) hideMsg();
      const tgt = clamp(P.x + 14 - W / 2 + P.face * 70, 0, Math.max(0, G.level.w - W)); G.cam += (tgt - G.cam) * Math.min(1, dt * 9);
    }
    render(); if (P) hud();
  }
  for (const k in pressed) pressed[k] = false;
  requestAnimationFrame(frame);
}
let RK = 1, RKcap = 2, RKslow = 0, RKn = 0; /* resolución interna: nítida en pantallas grandes / de alta densidad (tope x2 para no perder fluidez) */
function fit() {
  const v = $('view'), s = Math.min(v.clientWidth / W, v.clientHeight / H); cv.style.width = Math.floor(W * s) + 'px'; cv.style.height = Math.floor(H * s) + 'px';
  const k = Math.max(1, Math.min(RKcap, Math.ceil(W * s * (window.devicePixelRatio || 1) / W - .15))); if (k !== RK || cv.width !== W * k) { RK = k; cv.width = W * k; cv.height = H * k; } ctx.setTransform(RK, 0, 0, RK, 0, 0);
}
addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 150));
addEventListener('pointerdown', audioInit, { once: true }); addEventListener('keydown', audioInit, { once: true });
new ResizeObserver(fit).observe($('view')); fit();
/* =====================================================================
   CAMPAÑA (niveles 2 a 7). El nivel 1 (La Cueva de la Reina) no se toca.
   ===================================================================== */
const CAMP = {
  seen: {}, on: false, lvl: null, si: 0, char: 'p1', picked: false, done: {}, tree: false,
  gear: { coins: 0, weapons: ['pistol'], sword: 'stick', cape: false, icePc: 0, stone: 0, lamp: false, iceOwn: 0, stoneOwn: 0, ironOwn: 0, iron: 0 }
};
function campSave() { try { Store.set('cueva_camp_v1', JSON.stringify({ done: CAMP.done, tree: CAMP.tree, char: CAMP.char, picked: CAMP.picked, gear: CAMP.gear, seen: CAMP.seen, cos: CAMP.cos, dia: CAMP.dia, arc: CAMP.arc, loadout: CAMP.loadout, swordSel: CAMP.swordSel, armorSel: CAMP.armorSel })); } catch (e) { } }
(function campLoad() {
  try {
    const s = JSON.parse(Store.get('cueva_camp_v1') || 'null');
    if (s) { CAMP.done = s.done || {}; for (const [a, b] of [['cueva', 'cueva0'], ['hielo', 'hielo0'], ['desierto', 'desierto0'], ['bosque', 'bosque0'], ['reino', 'reino0'], ['ciudad', 'ciudad0']]) if (CAMP.done[a]) CAMP.done[b] = true; CAMP.tree = !!s.tree; CAMP.char = s.char === 'p2' ? 'p2' : 'p1'; CAMP.picked = !!s.picked; Object.assign(CAMP.gear, s.gear || {}); CAMP.seen = s.seen || {}; }
  } catch (e) { }
})();

const LV = [
  { id: 'cueva0', n: 'Antesala de la Cueva', sub: 'Acto I · Prólogo', req: [] },
  { id: 'cueva', n: 'La Cueva de la Reina', sub: 'Acto I', req: ['cueva0'] },
  { id: 'hielo0', n: 'Ladera Helada', sub: 'Acto II · Ruta A · Mundo de hielo · Prólogo', req: ['cueva'] },
  { id: 'hielo', n: 'Ghost Winter', sub: 'Acto II · Ruta A · Mundo de hielo', req: ['hielo0'] },
  { id: 'desierto0', n: 'Galerías de Arena', sub: 'Acto II · Ruta B · Desierto subterráneo · Prólogo', req: ['cueva'] },
  { id: 'desierto', n: 'Capital Imperio', sub: 'Acto II · Ruta B · Desierto subterráneo', req: ['desierto0'] },
  { id: 'reinanieve', n: 'La Reina de Nieve', sub: 'Acto III · Las puertas de la superficie', req: ['hielo', 'desierto'] },
  { id: 'bosque0', n: 'Senda Verde', sub: 'Acto IV · Selva táctica · Prólogo', req: ['reinanieve'] },
  { id: 'bosque', n: 'Bosque Alegre', sub: 'Acto IV · Selva táctica', req: ['bosque0'] },
  { id: 'reino0', n: 'Puentes de Magma', sub: 'Acto IV · Bioma volcánico · Prólogo', req: ['bosque'] },
  { id: 'reino', n: 'Reino del Fin', sub: 'Acto IV · Bioma volcánico', req: ['reino0'] },
  { id: 'ciudad0', n: 'Arrabales del Fin', sub: 'Acto V · La Emperatriz Arácnida · Prólogo', req: ['reino'] },
  { id: 'ciudad', n: 'La Ciudad del Fin', sub: 'Acto V · La Emperatriz Arácnida', req: ['ciudad0'] },
  { id: 'secreto', n: 'Epílogo · The One Guy', sub: 'Nivel secreto · El último rival', req: ['ciudad'], secret: true },
  { id: 'epilogo2', n: 'Epílogo II · La Viuda Carmesí', sub: 'Nivel final · La segunda al mando del Imperio', req: ['secreto'], secret: true }
];
const LVL = {
  cueva0: {
    theme: 'cave', story: ['Antes de descender a la guarida de la Reina, recorres las galerías exteriores de la cueva. Las telarañas marcan el camino y las primeras arañas vigilan cada rincón.',
      'Aquí aún no hay jefes: es un recorrido continuo para practicar lo que aprendiste en el prólogo y conocer a las arañas pequeñas, comunes y soldado.',
      'Al final te espera la entrada a La Cueva de la Reina.'],
    stages: [{ k: 'run', camp: true, theme: 'cave', len: 11000, seed: 11, mix: { small: 3, normal: 3, soldier: 1 }, msg: 'Antesala de la Cueva: sigue el rastro de telarañas' }]
  },
  hielo0: {
    theme: 'ice', story: ['Tras el derrumbe, emerges en un páramo glaciar azotado por ventiscas. Las arañas de este mundo están hechas para el frío extremo.',
      'Aquí aún no hay jefes: es un tramo para conocer el terreno y a sus arañas. El suelo helado casi no tiene fricción: calcula la inercia al frenar y al saltar, y enciende la antorcha (F) ante las telarañas heladas.',
      'Más adelante hallarás un cofre con la Pistola de hielo: su cono de escarcha congela a las arañas que alcanza.'],
    stages: [{ k: 'run', camp: true, theme: 'ice', len: 11000, seed: 33, mix: { gray: 4, small: 2, green: 1 }, frost: .5, chest: { at: .3, w: 'ice' }, msg: 'Ladera Helada: aprende a frenar sobre el hielo · busca el cofre' }]
  },
  desierto0: {
    theme: 'sand', story: ['Un hueco se abre bajo tus pies y desciendes por las galerías superiores de un imperio subterráneo. Aún conservas tu equipo.',
      'Aquí aún no hay jefes: las Arañas de Arena patrullan los túneles. Son rápidas; mantén la distancia y no te quedes quieto.',
      'En el camino hay un cofre con la Pistola de piedra: una bala pesada que hace más daño por disparo.'],
    stages: [{ k: 'run', camp: true, theme: 'sand', len: 11000, seed: 51, mix: { sand: 4, small: 2, normal: 2 }, chest: { at: .3, w: 'stone' }, msg: 'Galerías de Arena: arañas rápidas · busca el cofre' }]
  },
  bosque0: {
    theme: 'forest', story: ['Un derrumbe separa de nuevo a los amigos y las arañas aprovechan para secuestrar a tu compañero. Tomas una ruta alternativa por la selva táctica controlada por los insectos.',
      'Aquí aún no hay jefes: el sendero está lleno de arañas comunes, soldados y voladoras. Aprende a leer el terreno antes de adentrarte en el Bosque Alegre.',
      'Entre los árboles hay un cofre con la Pistola de ácido: rocía un chorro continuo mientras mantienes FUEGO.'],
    stages: [{ k: 'run', camp: true, theme: 'forest', len: 11000, seed: 72, mix: { normal: 3, soldier: 2, small: 2, flyer: 1 }, chest: { at: .3, w: 'acid' }, msg: 'Senda Verde: arañas comunes · busca el cofre' }]
  },
  hielo: {
    theme: 'ice', grant: 'ice', story: ['Dejas atrás la ladera y llegas al corazón del páramo glaciar, donde las ventiscas son más crueles y las arañas, más numerosas.',
      'El suelo helado casi no tiene fricción: calcula la inercia al frenar y al saltar. Las telarañas heladas te atrapan si no llevas la antorcha encendida (F).',
      'Derrotar arañas da piezas de Armadura de Hielo: con las tres puestas ya no resbalas. Las arañas verdes dejan Tarros de Leche contra su veneno.'],
    stages: [{ k: 'run', theme: 'ice', len: 7400, seed: 31, mix: { gray: 4, green: 3, blower: 1, small: 2 }, frost: .55, pieces: true }]
  },
  desierto: {
    theme: 'sand', story: ['Desciendes a las profundidades áridas y conservas el equipo que reuniste en las Galerías de Arena.',
      'En esta ciudad imperio subterránea mandan las castas arácnidas. Las Arañas de Arena son rápidas y letales: usa el Puesto de Mando y busca un arma.',
      'Al final te esperan 4 subjefes encadenados. Cada uno suelta una pieza de armadura de piedra. Si la armadura llega a 0, deja de haber materiales de reparación hasta pasar por un taller.'],
    stages: [{ k: 'run', theme: 'sand', len: 9000, seed: 47, mix: { sand: 5, small: 2, normal: 1 }, chest: { at: .3, w: 'stone' }, workshop: true },
    { k: 'arena', boss: 'sandA', n: 1, of: 4 },
    { k: 'run', camp: true, theme: 'sand', len: 6500, seed: 48, mix: { sand: 4, small: 2, normal: 2 } }, { k: 'arena', boss: 'sandB', n: 2, of: 4 },
    { k: 'run', camp: true, theme: 'sand', len: 6500, seed: 49, mix: { sand: 4, small: 2, normal: 2 } }, { k: 'arena', boss: 'sandC', n: 3, of: 4 },
    { k: 'run', camp: true, theme: 'sand', len: 6500, seed: 50, mix: { sand: 5, normal: 2, soldier: 1 } }, { k: 'arena', boss: 'sandD', n: 4, of: 4 }]
  },
  reinanieve: {
    theme: 'tundra', story: ['Los dos amigos se reencuentran ante las puertas monumentales de la Araña Reina de Nieve.',
      'Antes de entrar puedes comprar la Capa de Lava: da inmunidad al hielo y se alimenta con Gemas de Lava repartidas por el camino. Las ventiscas reducen su energía a la mitad.',
      'Tras derrotarla, la sala colapsa: salta solo sobre los bloques blancos y evita los pálidos. Si caes al agua helada, pulsa rápido para zafarte.'],
    stages: [{ k: 'run', theme: 'tundra', len: 9000, seed: 59, mix: { gray: 3, green: 2 }, gems: 9, capeShop: true }, { k: 'arena', boss: 'snowq', fire: true }, { k: 'escape', len: 3000 }]
  },
  bosque: {
    theme: 'forest', story: ['Dejas la senda y entras al corazón del Bosque Alegre, la selva táctica donde los insectos dominan el terreno. Tu compañero sigue cautivo.',
      'Las arañas se camuflan en el follaje: delátalas por el sonido de sus pisadas. Su coraza frontal es irrompible; solo la cola trasera es vulnerable.',
      'Rescata a una habitante: mejora tu antorcha. Toca F para la llama de siempre; mantén F para el haz de luz: ciega a las arañas, las hace girar y deja la cola al descubierto. Gasta luz; se recarga con pilas.'],
    stages: [{ k: 'run', theme: 'forest', len: 9000, seed: 71, mix: { camo: 3, small: 1, normal: 2, soldier: 2 }, ally: .35 }, { k: 'arena', boss: 'celeste' }, { k: 'defense' }]
  },
  reino0: {
    theme: 'lava', story: ['Cúpulas, puentes de piedra y calles andinas sumergidas en ríos de magma: el bioma volcánico del Reino del Fin.',
      'Aquí aún no hay jefes: cruza los puentes y aprende a pelear contra las arañas de lava. Su veneno y sus llamas castigan al que se queda quieto; la Pistola de ácido te sirve para rociarlas a distancia.',
      'Más adelante tendrás que surfear por los ríos de magma: este tramo es para entrar en calor.'],
    stages: [{ k: 'run', camp: true, theme: 'lava', len: 11000, seed: 81, mix: { lavasp: 3, venom: 2, small: 1, stoneg: 1, duelist: 1 }, msg: 'Puentes de Magma: arañas de lava y veneno' }]
  },
  ciudad0: {
    theme: 'city', story: ['Los arrabales de la metrópolis arácnida: el último descanso antes de la torre de la Emperatriz.',
      'Aquí aún no hay jefes: calles tomadas por arañas de todos los mundos. Usa todo lo que aprendiste, repón suministros en la tienda y prepárate para el camino sin desvíos.'],
    stages: [{ k: 'run', camp: true, theme: 'city', len: 11000, seed: 95, mix: { normal: 3, soldier: 2, small: 1, flyer: 1, gray: 1, green: 1, sand: 2 }, frost: .3, msg: 'Arrabales del Fin: arañas de todos los mundos, en un solo recorrido' }]
  },
  reino: {
    theme: 'lava', grant: 'acid', story: ['Cúpulas, puentes de piedra y calles andinas sumergidas en ríos de magma. Obtienes la Tabla de Surf de Lava.',
      'Surfear es continuo: salta los obstáculos, esquiva los géiseres y los huevos explosivos. Con la Pistola de Ácido revelas a la Araña de Piedra Invisible.',
      'Mirar de frente a la Araña Criogénica te petrifica: gira, aléjate o usa el escudo.'],
    stages: [{ k: 'surf', theme: 'lava', len: 50000, seed: 83, whirl: 1 }, { k: 'run', camp: true, theme: 'lava', len: 6500, seed: 84, mix: { lavasp: 3, stoneg: 2, venom: 2, duelist: 2 } }, { k: 'arena', boss: 'stonesp' },
    { k: 'run', camp: true, theme: 'lava', len: 6500, seed: 85, mix: { lavasp: 3, stoneg: 3, venom: 2, duelist: 3 } }, { k: 'arena', boss: 'cryo' }]
  },
  ciudad: {
    theme: 'city', story: ['El enfrentamiento definitivo en la metrópolis arácnida. Tu amigo está retenido en la torre central, custodiado por la Emperatriz, la Reina de todas las arañas: la última y la más poderosa. Antes de caer prisionero, ella lo mordió.',
      'Un solo camino recto por la ciudad, sin desvíos. Los barrios están tomados por arañas de todos los mundos: frío, lava, bosque, la Cueva y Capital Imperio. A mitad de camino surfeas por el río; si tropiezas con un bache caes al agua y tienes que nadar hacia arriba por tu tabla antes de quedarte sin aire. El último tramo lo custodian arañas rojas con negro, muy resistentes.',
      'La Emperatriz Arácnida Multielemental: su caparazón es impenetrable, solo se le daña en la cola. La Espada de Fuego rompe la coraza en dos impactos limpios.'],
    stages: [
      {
        k: 'run', theme: 'city', len: 8200, seed: 97, dens: 2, extra: 36, frost: .3,
        mixes: [
          { to: .4, mix: { gray: 4, green: 3, blower: 1, small: 1, flyer: 1 } },
          { to: .7, mix: { lavasp: 3, stoneg: 2, venom: 2, duelist: 2 } },
          { to: 1, mix: { camo: 3, small: 1, normal: 2, soldier: 2, flyer: 1 } }],
        zones: [
          { at: 0, msg: 'Ciudad del Fin: un solo camino hasta la torre. Arañas del frío de Ghost Winter' },
          { at: .4, msg: 'Barrio volcánico: arañas de lava, piedra y ácido' },
          { at: .7, msg: 'Barrio verde: arañas camufladas, escucha sus pisadas' }]
      },
      { k: 'surf', theme: 'city', len: 45000, seed: 98, bache: true, whirl: 1, flyers: 40, msg: 'Recoge la tabla y surfea por el río de la ciudad. ¡Cuidado con los baches!' },
      { k: 'swim', theme: 'city', len: 2300, seed: 99, oxy: 24, msg: '¡Caíste al agua! Nada hacia ARRIBA ▲ hasta la tabla antes de quedarte sin aire. Defiéndete de las arañas con el palo: si te golpean, pierdes aire' },
      {
        k: 'run', theme: 'city', len: 8600, seed: 104, dens: 2, extra: 36, frost: .3,
        mixes: [
          { to: .4, mix: { small: 3, normal: 3, soldier: 2, sand: 3 } },
          { to: .7, mix: { sand: 3, normal: 2, soldier: 2, duelist: 2, flyer: 1 } },
          { to: 1, mix: { crimson: 6, duelist: 1, stoneg: 1, flyer: 1 } }],
        zones: [
          { at: 0, msg: 'Barrio antiguo: arañas de la Cueva y de Capital Imperio' },
          { at: .7, msg: 'Último tramo: arañas rojas con negro, mucho más resistentes · tienda antes del jefe' }]
      },
      { k: 'arena', boss: 'empress' }]
  }
  ,
  secreto: {
    theme: 'city', secret: true, story: ['La Emperatriz ha caído y tu amigo está a salvo, pero algo en él no está bien. Al verte no sonríe: te mira como si fueras un desconocido.',
      '«La Reina era la única persona a quien yo debía obedecer», dice con voz hueca. Su mordedura le inyectó un veneno que lo controlaba, y ahora que ella ha muerto ese poder se desborda dentro de él.',
      'Una armadura negra con llamas rojas lo envuelve, un aura naranja lo rodea y una capa celestial ondea a su espalda. Empuña una espada igual a la de Rayos y una pistola eléctrica que dispara dos proyectiles a la vez. Domina el hielo, el ácido, la roca y el magma, y puede invocar a los jefes que ya venciste.',
      'Ya no es tu amigo: es The One Guy, el último rival. Su armadura es muy dura de romper. Rómpela y libéralo.'],
    stages: [{ k: 'arena', boss: 'oneguy', msg: 'The One Guy te espera' }]
  },
  epilogo2: {
    theme: 'city', secret: true, story: ['The One Guy cae de rodillas y la armadura negra se deshace. Tu amigo despierta, libre del veneno, y por fin te reconoce. Lo abrazas: está a salvo.',
      'Pero el suelo de la ciudad vibra. De entre las ruinas del imperio que se desmorona sale una sombra negra con un reloj de arena rojo: la Viuda Carmesí, la segunda al mando de la Emperatriz y la araña que ordenó el rapto de tu amigo.',
      '«El Imperio caerá, pero no antes de que ustedes paguen por él», sisea. Es la última seguidora de la Emperatriz y domina todas las técnicas de las arañas: golpea con sus patas, te paraliza con su telaraña, embiste, salta desde el techo e invoca a sus crías blindadas.',
      'Tu amigo, aún débil, se queda atrás. Prepárate en el Mercado, elige tu equipo y acaba con la culpable del rapto.'],
    stages: [{ k: 'arena', boss: 'widow', msg: 'La Viuda Carmesí te espera' }]
  }
};
const CHARS = {
  p1: {
    n: 'El Guerrero Ofensivo', t: 'Golpe fuerte', tag: 'Golpe fuerte',
    p: 'TÉCNICA: GOLPE FUERTE. Pulsa ATACAR (J / Z) dos veces seguidas: el Guerrero salta y se estrella contra el suelo con un golpe en área que daña y repele a los enemigos cercanos.',
    s: 'Ideal para romper formaciones y limpiar oleadas. No planea: cae rápido y pega fuerte.'
  },
  p2: {
    n: 'El Explorador Ágil', t: 'Paraguas planeador', tag: 'Paraguas planeador',
    p: 'TÉCNICA: PARAGUAS PLANEADOR. En el aire haz un doble salto y mantén SALTAR (W / Espacio): abre el paraguas, planea con calma y bloquea proyectiles ligeros que vengan de frente.',
    s: 'Ideal para cruzar abismos y esquivar. No tiene golpe fuerte: ataca con el golpe normal.'
  }
};
function charSkillBox(k) { const c = CHARS[k]; return `<span class="skl"><i>${c.t}</i>${k === 'p1' ? 'Pulsa ATACAR dos veces seguidas → salta y golpea el suelo (daño en área).' : 'Doble salto + mantén SALTAR → planeas y bloqueas proyectiles.'}</span>`; }
const NODE = { cueva0: [210, 880], cueva: [210, 780], hielo0: [110, 680], desierto0: [310, 680], hielo: [110, 580], desierto: [310, 580], reinanieve: [210, 480], bosque0: [170, 396], bosque: [128, 312], reino0: [250, 228], reino: [292, 144], ciudad0: [250, 60], ciudad: [210, -24], secreto: [210, -116], epilogo2: [210, -208] };
const EDGES = [['cueva0', 'cueva'], ['cueva', 'hielo0'], ['cueva', 'desierto0'], ['hielo0', 'hielo'], ['desierto0', 'desierto'], ['hielo', 'reinanieve'], ['desierto', 'reinanieve'], ['reinanieve', 'bosque0'], ['bosque0', 'bosque'], ['bosque', 'reino0'], ['reino0', 'reino'], ['reino', 'ciudad0'], ['ciudad0', 'ciudad'], ['ciudad', 'secreto'], ['secreto', 'epilogo2']];

function campAvail(id) { if (CAMP.tree) return true; const m = LV.find(l => l.id === id); return m.req.every(r => CAMP.done[r]); }
function diffChips() {
  return `<div class="row diff" id="dl2">${Object.keys(DIFF).map(k => `<button class="btn ${k === diffKey ? 'sel' : ''}" data-d="${k}">${DIFF[k].label}</button>`).join('')}</div>`;
}
function bindDiffChips() {
  const el = $('dl2'); if (!el) return;
  el.onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; diffKey = b.dataset.d; D = DIFF[diffKey]; el.querySelectorAll('.btn').forEach(x => x.classList.toggle('sel', x === b)); };
}

/* --- Explorador bloqueado hasta rescatarlo --- */
function p2ok() { return !!CAMP.done.cueva; }
function lockChars() {
  if (p2ok()) return;
  document.querySelectorAll('#ui .chc').forEach(b => { if ((b.dataset.c || b.dataset.who) !== 'p2') return; b.disabled = true; b.classList.remove('sel'); b.classList.add('lk'); b.innerHTML = '<b>🔒 ' + CHARS.p2.n + '</b><small>Las arañas lo raptaron. Lo liberas al terminar la primera cueva.</small>'; });
}
(function () { const op = openPanel; openPanel = function (h) { if (CAMP.char === 'p2' && !p2ok()) { CAMP.char = 'p1'; campSave(); } op(h); lockChars(); }; })();
/* --- Selector de personaje --- */
function openCharSelect(next) {
  G.mode = 'title'; CAMP.on = false;
  openPanel(`<h2>Elige a tu protagonista</h2><p>Cada uno tiene una pasiva distinta. Tu elección decide con quién empiezas: el Guerrero parte al Mundo de hielo y el Explorador a la Capital Imperio. Luego cada nivel lo juega su personaje canon.</p>
    <div class="chars">${['p1', 'p2'].map(k => `<button class="btn chc ${CAMP.char === k ? 'sel' : ''}" data-c="${k}"><b>${CHARS[k].n}</b><small>${CHARS[k].p}</small><small>${CHARS[k].s}</small></button>`).join('')}</div>
    <div class="row"><button class="btn go" id="chok">Aceptar</button></div>`);
  document.querySelectorAll('.chc').forEach(b => b.onclick = () => { CAMP.char = b.dataset.c; document.querySelectorAll('.chc').forEach(x => x.classList.toggle('sel', x === b)); });
  $('chok').onclick = () => { CAMP.picked = true; campSave(); next(); };
}

/* --- Interludio entre el nivel 1 y la campaña --- */
function openCollapseStory() {
  G.mode = 'title'; CAMP.on = false; G.cam = 0;
  openPanel(`<h2>El derrumbe</h2>
    <p>Al salir de la cueva, los dos amigos descubren un tesoro oculto. En ese instante una vibración sísmica rompe el suelo: la cueva principal sufre un cataclísmico derrumbe que fractura el terreno.</p>
    <p>El derrumbe los separa. Uno es expulsado a la superficie helada; el otro cae al vacío, a las profundidades del subsuelo.</p>
    <p>Y no es todo: los insectos subterráneos y las arañas mecánico-orgánicas marchan hacia la superficie. Es el inicio de una guerra total entre la humanidad y el reino arácnido.</p>
    <div class="row"><button class="btn go" id="cs1">Continuar</button></div>`);
  $('cs1').onclick = () => openCharSelect(openTree);
}

/* --- Árbol de niveles (mapa de la campaña) --- */
function leafSvg(a, b) {
  let s = ''; for (let i = 1; i <= 5; i++) {
    const t = i / 6, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, o = (i % 2 ? 1 : -1) * 16;
    s += `<ellipse cx="${(x + o).toFixed(0)}" cy="${(y - 4).toFixed(0)}" rx="9" ry="4.5" transform="rotate(${o > 0 ? -28 : 28} ${(x + o).toFixed(0)} ${(y - 4).toFixed(0)})" fill="#3f7d4a" opacity=".85"/>`;
  }
  return s;
}
const WCOL = { cueva: ['Cueva', '#b8742e', '#ffc27a', '#6b4116'], hielo: ['Hielo', '#2f9fd8', '#aee6ff', '#17506e'], desierto: ['Desierto', '#d9a42e', '#ffe08a', '#7a5a12'], reinanieve: ['Tundra', '#7a8fe0', '#d6defc', '#3a4685'], bosque: ['Bosque', '#3fa85a', '#a6f0b4', '#1d5a2e'], reino: ['Volcán', '#e0451f', '#ffb08a', '#7a200c'], ciudad: ['Ciudad', '#9a5ad8', '#dcb8ff', '#4a2a7a'] };
const WOF = id => id.replace(/0$/, '');
function openTree() {
  G.mode = 'title'; CAMP.on = false; document.body.classList.remove('camp', 'board'); hideMsg();
  const doneAll = CAMP.done.ciudad;
  const sec = !!CAMP.done.ciudad, e2 = !!CAMP.done.secreto;
  let svg = `<svg class="tree" viewBox="0 ${e2 ? -290 : sec ? -190 : -70} 420 ${e2 ? 1230 : sec ? 1130 : 1000}" role="img" aria-label="Árbol de niveles">`;
  if (sec) svg += `<defs><radialGradient id="rg"><stop offset="0" stop-color="#ff2a1a" stop-opacity=".55"/><stop offset="1" stop-color="#ff2a1a" stop-opacity="0"/></radialGradient></defs><ellipse cx="210" cy="-116" rx="200" ry="92" fill="url(#rg)"/>`;
  for (const [a, b] of EDGES) {
    if ((b === 'secreto' && !sec) || (b === 'epilogo2' && !e2)) continue; const A = NODE[a], B = NODE[b], my = (A[1] + B[1]) / 2;
    svg += `<path d="M${A[0]} ${A[1]} C${A[0]} ${my} ${B[0]} ${my} ${B[0]} ${B[1]}" fill="none" stroke="${b === 'secreto' || b === 'epilogo2' ? '#5a1410' : '#5a3d28'}" stroke-width="12" stroke-linecap="round"/><path d="M${A[0]} ${A[1]} C${A[0]} ${my} ${B[0]} ${my} ${B[0]} ${B[1]}" fill="none" stroke="${b === 'secreto' || b === 'epilogo2' ? '#c42a1a' : '#7a5638'}" stroke-width="3" stroke-linecap="round" opacity=".7"/>` + leafSvg(A, B);
  }
  for (const l of LV) {
    if ((l.secret && !sec) || (l.id === 'epilogo2' && !e2)) continue; const [x, y] = NODE[l.id], av = campAvail(l.id), dn = CAMP.done[l.id];
    const wc = WCOL[WOF(l.id)], fl = l.secret ? (dn ? '#7a1a14' : '#b3140e') : wc ? (dn ? wc[3] : av ? wc[1] : '#2a2338') : '#2a2338', st = l.secret ? '#ff5a4a' : wc ? (av ? wc[2] : wc[1] + '88') : '#3a3150';
    svg += `<g class="nd ${av ? '' : 'lock'}" data-id="${l.id}"><circle cx="${x}" cy="${y}" r="27" fill="${fl}" stroke="${st}" stroke-width="${av ? 4 : 3}" ${av && !dn ? 'class="pulse"' : ''}/>`;
    svg += dn ? `<path d="M${x - 10} ${y} l7 8 l13 -15" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
      : av ? `<path d="M${x - 7} ${y - 11} l16 11 l-16 11 z" fill="#fff"/>` : `<rect x="${x - 9}" y="${y - 3}" width="18" height="13" rx="2" fill="#6b6080"/><path d="M${x - 5} ${y - 3} v-5 a5 5 0 0 1 10 0 v5" fill="none" stroke="#6b6080" stroke-width="3"/>`;
    svg += `<text x="${x}" y="${y + 46}" text-anchor="middle" font-size="13" font-weight="700" fill="${l.secret ? '#ff8a7a' : wc ? wc[2] : '#efe6d6'}" font-family="Chakra Petch,sans-serif">${l.n}</text></g>`;
  }
  svg += '</svg>';
  const legend = '<div class="wleg" style="display:flex;flex-wrap:wrap;gap:6px 12px;justify-content:center;margin:6px 0;font-size:12px">' + Object.keys(WCOL).map(k => `<span><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${WCOL[k][1]};margin-right:4px;vertical-align:-1px"></i>${WCOL[k][0]}</span>`).join('') + '</div>';
  openPanel(`<h2>Árbol de niveles</h2>
    <p>${doneAll ? 'Campaña completada: todos los niveles están abiertos, incluido el primero. Conservas tu arsenal y tus armaduras.' : 'Elige el siguiente nivel. Los nodos bloqueados se abren al completar los anteriores.'}</p>
    <div class="chars">${['p1', 'p2'].map(k => `<button class="btn chc ${CAMP.char === k ? 'sel' : ''}" data-c="${k}"><b>${CHARS[k].n}</b>${charSkillBox(k)}</button>`).join('')}</div>
    ${legend}${svg}
    <div class="row"><button class="btn" id="trm">Menú principal</button></div>`);
  document.querySelectorAll('.chc').forEach(b => b.onclick = () => { CAMP.char = b.dataset.c; campSave(); document.querySelectorAll('.chc').forEach(x => x.classList.toggle('sel', x === b)); });
  document.querySelectorAll('.nd:not(.lock)').forEach(g => g.onclick = () => campLaunch(g.dataset.id));
  $('trm').onclick = () => { closePanel(); openTitle(); };
}
function campLaunch(id, challenge) {
  audioInit(); D = DIFF[diffKey]; closePanel(); CAMP.challenge = !!challenge;
  if (id === 'cueva') { CAMP.on = false; document.body.classList.remove('camp', 'board'); newGame(); return; }
  if (LVL[id].strip && !CAMP.done[id]) { campStart(id); return; }
  campStart(id);
}
function challengeStart() {
  if (!CAMP.done.ciudad || !CAMP.done.secreto) { showMsg('Termina la campaña y el epílogo para desbloquear el desafío', 3); return; }
  campLaunch('secreto', true);
}

/* --- Botones extra de las pantallas existentes (título y fin del nivel 1) --- */
function campTitleButtons() {
  return `<div class="row">${CAMP.done.cueva ? `<button class="btn" id="stc">${CAMP.tree ? 'Árbol de niveles' : 'Continuar la aventura'}</button>` : ''}<button class="btn" id="alb">Almanaque de arañas</button>${CAMP.done.cueva ? '<button class="btn" id="hub">Cuartel y Arcade</button>' : ''}</div>`;
}
function campBindTitle() { const goB = document.querySelector('#ui .panel .btn.go'), gr = goB && goB.parentNode; if (gr) { for (const id of ['stc', 'alb', 'hub']) { const e = $(id); if (e && e.parentNode !== gr) { const old = e.parentNode; gr.appendChild(e); if (old && old.classList.contains('row') && !old.children.length) old.remove(); } } gr.style.flexWrap = 'wrap'; gr.style.justifyContent = 'center'; } const b = $('stc'); if (b) b.onclick = () => { audioInit(); (CAMP.picked ? openTree : () => openCharSelect(openTree))(); }; const al = $('alb'); if (al) al.onclick = () => { audioInit(); openAlbum(openTitle); }; const hb = $('hub'); if (hb) hb.onclick = () => { audioInit(); openHub(openTitle); }; }
function campEndButtons() { return '<button class="btn go" id="nx">' + (CAMP.tree ? 'Árbol de niveles' : 'Continuar la aventura') + '</button>'; }
function campAfterCueva() {
  if (!CAMP.done.cueva && P && !CAMP.on) { // primera vez: lo ganado en la Cueva pasa al equipo del Guerrero (la Cueva la juega el Guerrero; el Explorador está bloqueado hasta terminarla)
    try {
      if (CAMP.char !== 'p1') CAMP.char = 'p1';
      const g = CAMP.gear; g.coins = Math.max(g.coins || 0, P.coins || 0); g.ammo = Math.max(g.ammo || 0, P.ammo || 0); g.rocks = Math.max(g.rocks || 0, P.rocks || 0); g.torch = Math.max(g.torch || 0, P.torch || 0); g.shieldItems = Math.max(g.shieldItems || 0, P.shieldItems || 0);
      if (P.armorOn && P.shield > 0 && (P.aKind === 'iron' || !P.aKind)) { g.iron = Math.max(g.iron || 0, Math.min(100, P.shield)); g.ironOwn = 1; }
    } catch (e) { }
  }
  CAMP.done.cueva = true;
  campSave();
  const b = $('nx'); if (b) b.onclick = () => { closePanel(); if (CAMP.tree || CAMP.picked) openTree(); else openCollapseStory(); };
}

/* ===== k2: etapas, jugador, enemigos, proyectiles, objetos (campaña) ===== */
Object.assign(ETYPE, {
  gray: { hp: 35, dmg: 8, w: 36, h: 26, spd: 70, col: '#aab4c4', ai: 'range', sight: 480, keep: 300, shot: { k: 'snow', cd: 3.2, spd: 300 } },
  green: { hp: 90, dmg: 12, w: 44, h: 30, spd: 60, col: '#3f8f4a', ai: 'chase', sight: 380, poison: 1, noStomp: 1, shot: { k: 'acid', cd: 3.8, spd: 300 }, shotMin: 160 },
  blower: { hp: 110, dmg: 10, w: 72, h: 52, spd: 24, col: '#c4e0f0', ai: 'blow', sight: 540, noStomp: 1 },
  sand: { hp: 30, dmg: 24, w: 36, h: 24, spd: 235, col: '#cfa84a', ai: 'chase', sight: 430, jump: 1, shot: { k: 'web', cd: 3.6, spd: 330 }, shotMin: 150 },
  camo: { hp: 60, dmg: 18, w: 46, h: 30, spd: 85, col: '#2f6b35', ai: 'chase', sight: 300, tail: 1, noStomp: 1, shot: { k: 'web', cd: 4, spd: 320 }, shotMin: 170 },
  stoneg: { hp: 110, dmg: 18, w: 46, h: 34, spd: 75, col: '#6d6d78', ai: 'chase', sight: 400, jump: 1, shot: { k: 'stone', cd: 3.2, spd: 340 }, shotMin: 160 },
  lavasp: { hp: 70, dmg: 18, w: 42, h: 30, spd: 80, col: '#c8431c', ai: 'range', sight: 500, keep: 280, shot: { k: 'fire', cd: 2.8, spd: 340 } },
  venom: { hp: 60, dmg: 10, w: 40, h: 28, spd: 70, col: '#8cc63f', ai: 'range', sight: 500, keep: 300, shot: { k: 'acid', cd: 3, spd: 320 } },
  crimson: { hp: 240, dmg: 22, w: 50, h: 36, spd: 125, col: '#b01820', ai: 'chase', sight: 480, jump: 1, shot: { k: 'fire', cd: 3.4, spd: 340 }, shotMin: 140 },
  aqua: { hp: 22, dmg: 10, w: 34, h: 24, spd: 125, col: '#3fb7c9', ai: 'swimmer', sight: 1200 },
  flyer: { hp: 30, dmg: 8, w: 34, h: 24, spd: 150, col: '#7a6adf', ai: 'fly', sight: 700 },
  duelist: { hp: 120, dmg: 10, sword: 26, w: 44, h: 34, spd: 115, col: '#b8431a', ai: 'chase', sight: 430, jump: 1, noStomp: 1 },
  kidnap: { hp: 20, dmg: 0, w: 30, h: 24, spd: 0, col: '#d04aa0', ai: 'thread' },
  metal: { hp: 260, dmg: 20, w: 48, h: 34, spd: 95, col: '#aeb6c4', ai: 'chase', sight: 520, jump: 1, arm: .4, noStomp: 1, shot: { k: 'stone', cd: 3.6, spd: 330 }, shotMin: 160 },
  shielded: { hp: 150, dmg: 14, w: 46, h: 34, spd: 85, col: '#4a7fb0', ai: 'chase', sight: 480, jump: 1, arm: .5, shieldv: 1 },
  healer: { hp: 220, dmg: 12, w: 50, h: 36, spd: 70, col: '#8d939e', ai: 'range', sight: 520, keep: 300, arm: .45, shot: { k: 'fire', cd: 3.4, spd: 320 }, heal: 1 }
});
const OLDAI = { small: { ai: 'chase', sight: 320 }, normal: { ai: 'range', sight: 460, keep: 260, shot: { k: 'web', cd: 2.2, spd: 320 } }, soldier: { ai: 'chase', sight: 420, jump: 1, shot: { k: 'web', cd: 2.2, spd: 340 }, shotMin: 70 } };
const GEAR = {
  normal: { w: 'Escupehilos' }, soldier: { w: 'Lanza Hiladora', s: { n: 'Escudo de Quitina', hp: 45 } }, gray: { w: 'Escopeta de Nieve' },
  green: { w: 'Aguijón Tóxico', a: { n: 'Armadura de Hierro', red: .35 } }, blower: { w: 'Fuelle Glacial' }, sand: { w: 'Colmillos Veloces' },
  camo: { a: { n: 'Coraza Frontal', red: 0 } }, stoneg: { w: 'Pistola de Piedra', s: { n: 'Escudo de Roca', hp: 70 }, a: { n: 'Armadura de Piedra', red: .2 } },
  lavasp: { w: 'Pistola de Lava' }, venom: { w: 'Pistola de Ácido' }, duelist: { w: 'Espada de Fuego', s: { n: 'Escudo de Brasa', hp: 55 }, a: { n: 'Armadura de Hierro', red: .25 } },
  crimson: { w: 'Garras de Obsidiana', s: { n: 'Escudo de Obsidiana', hp: 90 }, a: { n: 'Coraza Carmesí', red: .35 } }, flyer: { w: 'Garras Elevadoras' }, kidnap: { w: 'Hilo de Rapto' }
};
const WEAP = {
  pistol: { n: 'Pistola de fuego', cost: 1, cd: .35 }, ice: { n: 'Pistola de hielo', cost: 2, cd: 1.2 }, stone: { n: 'Pistola de piedra', cost: 1, cd: .5 },
  acid: { n: 'Pistola de ácido', cost: 1, cd: .6 }, lava: { n: 'Pistola de lava', cost: 2, cd: .7 }, dia: { n: 'Escopeta de diamante', cost: 2, cd: .9 }
};
const SUBS = new Set(['sandA', 'sandB', 'sandC', 'sandD', 'stonesp', 'cryo']);
let C = null; // estado de la etapa en curso

function cNewPlayer(id) {
  const g = CAMP.gear, p = newPlayer(), d = (v, def) => v === undefined ? def : v;
  Object.assign(p, {
    char: CAMP.char, weapons: Array.isArray(g.weapons) && g.weapons.length ? g.weapons.slice() : ['pistol'], wi: 0, sword: cSwordSel(g), coins: g.coins, base: g.coins, capeOwn: !!g.cape, cape: g.cape ? d(g.capeE, 40) : 0, milk: d(g.milk, 0), batt: d(g.batt, 100), lamp: !!g.lamp,
    ammo: d(g.ammo, p.ammo), rocks: d(g.rocks, p.rocks), torch: d(g.torch, p.torch), shieldItems: d(g.shieldItems, 0),
    poison: 0, burn: 0, blind: 0, petri: 0, terror: 0, lift: 0, liftBy: null, umb: false, dive: 0, comboN: 0, comboT: 0, dCd: 0, torchLit: 0, aKind: '', icePc: 0, stoneN: 0, dotT: 0, lampOn: false, nomsg: 0
  });
  if (LVL[id].strip && !CAMP.done[id]) { p.weapons = []; p.ammo = 0; p.rocks = 0; p.torch = 0; p.coins = 0; p.milk = 0; p.shieldItems = 0; p.sword = 'stick'; p.capeOwn = false; p.cape = 0; p.stripped = true; return p; }
  {
    const sel = CAMP.armorSel; /* elegida en Equipamiento pero rota: se equipa restaurada */
    if (sel === 'ice' && !(g.icePc > 0 && (g.iceSh === undefined || g.iceSh > 0)) && g.iceOwn > 0) { g.icePc = g.iceOwn; g.iceSh = Math.min(100, 34 * g.iceOwn); }
    else if (sel === 'stone' && !(g.stone > 0 && (g.stoneSh === undefined || g.stoneSh > 0)) && g.stoneOwn > 0) { g.stone = g.stoneOwn; g.stoneSh = 25 * g.stoneOwn; }
    else if (sel === 'iron' && !(g.iron > 0) && g.ironOwn) g.iron = 100;
    else if (sel === 'royal' && g.royal && g.royalShield !== undefined && !(g.royalShield > 0)) g.royalShield = 300;
  }
  if (!(g.stone > 0) && g.stoneOwn > 0 && g.stoneSh === undefined) { g.stone = g.stoneOwn; g.stoneSh = 25 * g.stoneOwn; }
  if (!(g.icePc > 0) && g.iceOwn > 0 && g.iceSh === undefined) { g.icePc = g.iceOwn; g.iceSh = Math.min(100, 34 * g.iceOwn); }
  const opts = { royal: !!g.royal && (g.royalShield === undefined || g.royalShield > 0), ice: g.icePc > 0 && (g.iceSh === undefined || g.iceSh > 0), stone: g.stone > 0 && (g.stoneSh === undefined || g.stoneSh > 0), iron: g.iron > 0 }, order = (LVL[id].theme === 'ice' || LVL[id].theme === 'tundra') ? ['royal', 'ice', 'stone', 'iron'] : ['royal', 'stone', 'iron', 'ice'];
  const k = CAMP.armorSel && opts[CAMP.armorSel] ? CAMP.armorSel : g.activeArmor && opts[g.activeArmor] ? g.activeArmor : order.find(x => opts[x]);
  if (k === 'royal') { p.aKind = 'royal'; p.armorOn = true; p.shield = Math.min(300, d(g.royalShield, 300)); }
  else if (k === 'ice') { p.aKind = 'ice'; p.icePc = g.icePc; p.armorOn = true; p.shield = Math.min(100, d(g.iceSh, 34 * g.icePc)); }
  else if (k === 'stone') { p.aKind = 'stone'; p.stoneN = g.stone; p.armorOn = true; p.shield = Math.min(25 * g.stone, d(g.stoneSh, 25 * g.stone)); }
  else if (k === 'iron') { p.aKind = 'iron'; p.armorOn = true; p.shield = Math.min(100, g.iron); }
  return p;
}
function cApplyArmor(p) {
  try {
    const g = CAMP.gear; if (!g) return; if (!(g.icePc > 0) && (g.iceOwn > 0 || (CAMP.char === 'p1' && CAMP.done.hielo))) { g.iceOwn = g.iceOwn || 3; g.icePc = g.iceOwn; g.iceSh = 34 * g.iceOwn; } if (!(g.stone > 0) && g.stoneOwn > 0) { g.stone = g.stoneOwn; g.stoneSh = 25 * g.stoneOwn; } if (!(g.iron > 0) && g.ironOwn) g.iron = 100; const opts = { royal: !!g.royal, ice: g.icePc > 0, stone: g.stone > 0, iron: g.iron > 0 }, k = CAMP.armorSel && opts[CAMP.armorSel] ? CAMP.armorSel : ['royal', 'stone', 'iron', 'ice'].find(x => opts[x]);
    if (k === 'royal') { p.aKind = 'royal'; p.armorOn = true; p.shield = 300; }
    else if (k === 'ice') { p.aKind = 'ice'; p.icePc = g.icePc; p.armorOn = true; p.shield = Math.min(100, g.iceSh === undefined ? 34 * g.icePc : g.iceSh); }
    else if (k === 'stone') { p.aKind = 'stone'; p.stoneN = g.stone; p.armorOn = true; p.shield = Math.min(25 * g.stone, g.stoneSh === undefined ? 25 * g.stone : g.stoneSh); }
    else if (k === 'iron') { p.aKind = 'iron'; p.armorOn = true; p.shield = Math.min(100, g.iron); }
  } catch (e) { }
}
/* Al volver a jugar la Cueva de la Reina (ya superada) se juega con el equipo actual: arma, espada y armadura */
function cApplyGearReplay(p) {
  try {
    if (!CAMP.done || !CAMP.done.cueva) return;
    const g = CAMP.gear, d = (v, def) => v === undefined ? def : v;
    p.gun = cLoadW(g)[0] || 'pistol'; p.sword = cSwordSel(g); p.ammo = Math.max(p.ammo, 30); p.torch = Math.max(p.torch, d(g.torch, 3)); p.shieldItems = Math.max(p.shieldItems || 0, d(g.shieldItems, 0)); p.coins = Math.max(p.coins || 0, g.coins || 0); p.rocks = Math.max(p.rocks, d(g.rocks, 20));
    const opts = { royal: !!g.royal, stone: g.stone > 0, iron: g.iron > 0, ice: g.icePc > 0 }, order = ['royal', 'stone', 'iron', 'ice'];
    const k = CAMP.armorSel && opts[CAMP.armorSel] ? CAMP.armorSel : order.find(x => opts[x]);
    if (k && !p.armorOn) { p.armorOn = true; p.shield = k === 'royal' ? 100 : k === 'ice' ? Math.min(100, d(g.iceSh, 34 * g.icePc)) : k === 'stone' ? Math.min(100, d(g.stoneSh, 25 * g.stone)) : Math.min(100, g.iron || 100); }
  } catch (e) { }
}
function campStart(id) {
  D = DIFF[diffKey]; CAMP.on = true; CAMP.lvl = id; CAMP.si = 0; CAMP.gi = 0; document.body.classList.add('camp');
  G.lives = 3; G.dmg = 0; G.time = 0; G.diamonds = 0; C = null;
  P = cNewPlayer(id); const L = LVL[id], meta = LV.find(l => l.id === id); let note = '';
  if (!P.weapons.length) P.weapons.unshift('pistol'); const lgun = CAMP.loadout ? cLoadW(CAMP.gear)[0] : null; const active = lgun && P.weapons.includes(lgun) ? lgun : P.weapons.includes(CAMP.gear.activeWeapon) ? CAMP.gear.activeWeapon : 'pistol'; P.wi = Math.max(0, P.weapons.indexOf(active)); P.ammo = Math.max(P.ammo, 50);
  if (L.grant && !P.weapons.includes(L.grant) && !(!P.stripped && CAMP.gear.weapons.includes(L.grant))) { P.weapons.push(L.grant); P.wi = P.weapons.length - 1; if (!CAMP.gear.weapons.includes(L.grant)) CAMP.gear.weapons.push(L.grant); note = `<p><b>Obtienes: ${WEAP[L.grant].n}.</b> Cambia de arma con R o la rueda del ratón.</p>`; }
  if (P.stripped) note = '<p><b>Has perdido tu equipo.</b> Solo tienes un palo de madera y tu pistola básica con 50 balas. Busca mejor armamento y compra suministros en el Puesto de Mando.</p>';
  cStage(0); G.mode = 'intro'; hideMsg();
  openPanel(`<h2>${meta.n}</h2><p style="color:var(--fire);font-size:12px;letter-spacing:.1em;text-transform:uppercase">${meta.sub}</p>${L.story.map(t => `<p>${t}</p>`).join('')}${note}<div class="row"><button class="btn go" id="go1">Comenzar</button></div>`);
  $('go1').onclick = () => { closePanel(); G.mode = 'play'; cStageIntroMsg(); };
}
function cStageIntroMsg() {
  if (C.s && C.s.msg) { showMsg(C.s.msg, 4.5); return; }
  const m = { run: 'Avanza hasta el final del recorrido', surf: 'Recoge la tabla y entra al río: solo funciona sobre lava o agua', swim: 'Nada hacia arriba hasta la tabla. Defiéndete con el palo', arena: 'Sala del jefe', defense: 'Defiende a la chica', waves: 'Oleadas de arañas', escape: '¡La sala va a explotar! ¡CORRE y salta los obstáculos!' }[C.k];
  if (C.k === 'run' && C.s.camp) showMsg('Combate con arañas · tienda al final, antes del siguiente jefe', 4);
  else if (C.k === 'run' && C.theme === 'ice') showMsg('Hielo: frenas despacio. Telarañas heladas: enciende la antorcha (F)', 4);
  else if (m) showMsg(m, 3);
}
function pickMix(mix) { let t = 0; for (const k in mix) t += mix[k]; let r = srand() * t; for (const k in mix) { r -= mix[k]; if (r <= 0) return k; } return Object.keys(mix)[0]; }
function cMkEnemy(type, x, y) {
  const t = ETYPE[type];
  return {
    type, T: Object.assign({}, t, OLDAI[type] || {}), x, y: y === undefined ? GY - t.h : y, w: t.w, h: t.h, vx: 0, vy: 0, hp: t.hp * D.eHp, max: t.hp * D.eHp,
    dir: Math.random() < .5 ? -1 : 1, home: x, cd: rnd(.6, 1.8), anim: rnd(0, 6), hurt: 0, tiny: false, frozen: 0, blind: 0, jcd: 0, air: 0,
    gw: (GEAR[type] || {}).w, shield: (GEAR[type] || {}).s ? { n: GEAR[type].s.n, hp: GEAR[type].s.hp * Math.max(1, D.eHp), max: GEAR[type].s.hp * Math.max(1, D.eHp) } : null, armor: (GEAR[type] || {}).a || null, swing: 0
  };
}
function cItem(k, x, y, v, extra) { G.items.push(Object.assign({ k, v: v || 0, x, y, vx: 0, vy: 0, life: 1e9, on: true }, extra || {})); }

/* --- Construcción de etapas --- */
function cStage(i, resume, seam) {
  const L = LVL[CAMP.lvl], s = L.stages[i]; CAMP.si = i;
  const keepNo = C ? C.noRepair : false;
  C = { s, k: s.k, theme: s.theme || L.theme, i, w: 0, cp: 60, shops: [], gate: 0, windV: 0, blizzWind: 0, boss: null, obs: [], noRepair: keepNo, resume: !!resume, blizz: 0, t: 0, done: false, haz: [], checks: [], ice: false, msgs: {} };
  C.ice = C.theme === 'ice' || C.theme === 'tundra';
  G.projs = []; G.items = []; G.enemies = []; G.webs = []; G.coins = []; G.fx = []; G.texts = []; G.haz = C.haz; G.cam = 0; G.final = null;
  if (resume) { P.hp = P.maxhp; P.energy = 500; }
  const reset = { vx: 0, vy: 0, x: 60, y: GY - 48, sx: 60, sy: GY - 48, stuck: 0, stuckWeb: null, slow: 0, poison: 0, burn: 0, blind: 0, petri: 0, terror: 0, fear: 0, lift: 0, liftBy: null, umb: false, dive: 0, inv: 1.2, torchLit: 0 };
  Object.assign(P, reset);
  if (s.k === 'arena' || s.k === 'defense' || s.k === 'waves') { if (resume && SNAP && SNAP.lvl === CAMP.lvl && SNAP.si === i) cRestore(); else if (!resume) cSnap(); }
  switch (s.k) {
    case 'run': cBuildRun(s); break; case 'surf': cBuildSurf(s); break; case 'arcade': cBuildArcade(s); break; case 'swim': cBuildSwim(s); break; case 'arena': cBuildArena(s); break;
    case 'defense': cBuildDefense(s); break; case 'waves': cBuildWaves(s); break; case 'escape': cBuildEscape(s); break;
  }
  if (seam) { P.x = seam.px; P.sx = P.x; G.cam = seam.cam; P.vx = seam.vx || 0; }
  $('bossrow').style.display = 'none'; cPadLabels();
}
let SNAP = null;
const SNAPK = ['coins', 'ammo', 'rocks', 'torch', 'milk', 'shieldItems', 'shield', 'armorOn', 'aKind', 'icePc', 'stoneN', 'batt', 'cape', 'wi', 'sword', 'capeOwn', 'lamp'];
function cSnap() { SNAP = { lvl: CAMP.lvl, si: CAMP.si, w: P.weapons.slice() }; for (const k of SNAPK) SNAP[k] = P[k]; }
function cRestore() { for (const k of SNAPK) P[k] = SNAP[k]; P.weapons = SNAP.w.slice(); }
function cPadLabels() {
  const t = document.querySelector('.k[data-k="torch"]'); if (t) t.textContent = 'Antorcha';
}
function cBuildRun(s, ox) {
  ox = ox || 0; seed = s.seed; const surf = [], segs = [], END = s.len, gk = C.ice ? 'ice' : 'g'; let x = ox;
  while (true) {
    const first = x === ox, len0 = first ? 900 : 700 + srand() * 500, last = x - ox + len0 >= END, len = last ? 1700 : len0;
    surf.push({ x, y: GY, w: len, k: gk }); segs.push({ x, len, last, first });
    if (!first) C.checks.push(x + 90);
    if (!last) { surf.push({ x: x + len * .3, y: 345, w: 120, k: 'p' }); if (srand() < .65) surf.push({ x: x + len * .62, y: srand() < .5 ? 262 : 335, w: 110, k: 'p' }); }
    if (last) break; x += len + 95 + srand() * 75;
  }
  const lastSeg = segs[segs.length - 1]; C.w = lastSeg.x + lastSeg.len; const ns = LVL[CAMP.lvl].stages[CAMP.si + 1]; C.bossNext = !!(ns && ns.k === 'arena'); C.subNext = !!(C.bossNext && SUBS.has(ns.boss)); C.gate = lastSeg.x + (C.bossNext ? 1100 : s.camp ? 900 : 1560); C.surfaces = surf;
  const frost = s.frost !== undefined ? s.frost : .25;
  C.zoneMsgs = (s.zones || []).map(z => ({ x: ox + END * z.at + 200, msg: z.msg, shown: false }));
  for (const sg of segs) {
    if (sg.last) continue; const prog = (sg.x - ox) / END, n = 2 + Math.floor(prog * 3) + (D.eHp > 1 ? 1 : 0) + (s.dens || 0), x0 = sg.first ? (s.dens ? 380 : 520) : 260;
    for (let k = 0; k < n; k++) { const px = sg.x + x0 + (s.dens ? sg.len - x0 - 140 : sg.len - 520) * (k + srand() * .5) / n, pg = (px - ox) / END, mz = s.mixes ? (s.mixes.find(z => pg <= z.to) || s.mixes[s.mixes.length - 1]).mix : s.mix; G.enemies.push(cMkEnemy(pickMix(mz), px)); }
    if (!sg.first && srand() < frost + .2) G.webs.push({ x: sg.x + sg.len * (.5 + (srand() - .5) * .2), y: GY - 26, w: 50, h: 26, frost: C.ice });
  }
  if (!C.bossNext && !s.camp && s.dens) { const mz = s.mixes ? s.mixes[s.mixes.length - 1].mix : s.mix, nn = 7 + (D.eHp > 1 ? 2 : 0), x0 = lastSeg.x + 300, x1 = C.gate - 260; for (let k = 0; k < nn; k++) G.enemies.push(cMkEnemy(pickMix(mz), x0 + (x1 - x0) * (k + srand() * .6) / nn)); }
  if (s.dens) { const xs = G.enemies.filter(e => e.type !== 'flyer').map(e => e.x).concat([C.gate - 380]).sort((p, q) => p - q), gaps = []; for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > 650) gaps.push([xs[i - 1], xs[i]]); for (const [p, q] of gaps) { const pg = (p + 300 - ox) / END, mz = s.mixes ? (s.mixes.find(z => pg <= z.to) || s.mixes[s.mixes.length - 1]).mix : s.mix, n = Math.floor((q - p) / 450); for (let k = 1; k <= n; k++) G.enemies.push(cMkEnemy(pickMix(mz), p + (q - p) * k / (n + 1))); } }
  if (s.extra) {
    const ok = segs.filter(sg => !sg.last && sg.len > 420); const tot = ok.reduce((a, sg) => a + sg.len, 0); for (let k = 0; k < s.extra; k++) { let r = srand() * tot, sg = ok[0]; for (const q of ok) { if (r < q.len) { sg = q; break; } r -= q.len; } const px = sg.x + (sg.first ? 420 : 160) + srand() * (sg.len - (sg.first ? 560 : 320)), pg = (px - ox) / END, mz = s.mixes ? (s.mixes.find(z => pg <= z.to) || s.mixes[s.mixes.length - 1]).mix : s.mix; G.enemies.push(cMkEnemy(pickMix(mz), px)); }
    const early = G.enemies.filter(e => e.x < ox + 900 && e.type !== 'kidnap').sort((p, q) => p.x - q.x).slice(2); for (const e of early) { const far = ok.filter(sg => sg.x + sg.len > ox + 1000), sg = far[Math.floor(srand() * far.length)] || ok[0], nx = Math.max(sg.x + 160, ox + 1000) + srand() * Math.max(60, sg.len - 320); e.x = nx; e.home = nx; }
  }
  for (const cx of C.checks) cItem('torch', cx + 70, GY - 8, 1);
  for (let cx = ox + 200; cx < lastSeg.x + 500; cx += 260) { const sg = segs.find(q => cx >= q.x && cx < q.x + q.len); if (sg) G.coins.push({ x: cx, y: GY - 30, got: false }); }
  for (const p of surf) if (p.k === 'p') { G.coins.push({ x: p.x + 30, y: p.y - 26, got: false }, { x: p.x + p.w - 30, y: p.y - 26, got: false }); }
  if (!ns || C.bossNext || s.chest || s.workshop !== undefined) C.shops.push({ x: lastSeg.x + 500, kind: s.workshop !== undefined || s.chest ? 'post' : 'shop', cape: !!s.capeShop, work: s.workshop !== undefined || C.theme === 'sand' });
  const segAt = f => segs.find(q => q.x + q.len > ox + END * f && !q.last) || segs[1];
  if (s.chest) { const sg = segAt(s.chest.at); C.chestX = sg.x + 520; if (!cReplayOwn(s.chest.w)) cItem('weapon', C.chestX, GY - 14, 0, { w: s.chest.w, big: true }); }
  if (s.gems) for (let g = 0; g < s.gems; g++) { const sg = segs[1 + Math.floor(srand() * (segs.length - 2))]; cItem('gem', sg.x + 200 + srand() * (sg.len - 400), GY - 8, 20); }
  if (s.ally) {
    const sg = segAt(s.ally); C.ally = { x: sg.x + 620, free: !!CAMP.gear.lamp, guards: [] };
    if (!C.ally.free) for (let k = 0; k < 3; k++) { const e = cMkEnemy(k % 2 ? 'normal' : 'camo', C.ally.x + (k - 1) * 90); e.home = e.x; C.ally.guards.push(e); G.enemies.push(e); }
  }
  if (ox) { G.level.surf.push(...surf); G.level.w = C.w; C.surfaces = G.level.surf; } else G.level = { w: C.w, surf };
}
function cExtend(i) {
  const s = LVL[CAMP.lvl].stages[i]; CAMP.si = i; const ox = G.level.w;
  G.level.surf = G.level.surf.filter(q => q.k !== 'f'); C.fire = null; C.boss = null; C.holes = []; C.s = s; C.k = 'run'; C.i = i; C.done = false; C.haz.length = 0; C.blizz = 0; C.blizzWind = 0;
  C.pgate = 0; C.checks = []; C.shops = []; C.winT = 0; C.tre = null; C.cp = Math.max(60, ox - 260); G.projs = []; G.enemies = []; C.obs = [];
  cBuildRun(s, ox); $('bossrow').style.display = 'none';
}

function cBuildSurf(s) {
  seed = s.seed; const surf = [], X0 = 1000, X1 = s.len, lava = C.theme === 'lava';
  const river = { x: X0, y: GY, w: X1 - X0, k: 'river' };
  surf.push({ x: 0, y: GY, w: X0, k: 'g' }, river, { x: X1, y: GY, w: 1000, k: 'g' });
  C.river = { x0: X0, x1: X1, s: river }; C.hasBoard = false; C.w = X1 + 960; C.gate = C.w - 140;
  for (let cx = X0 + 900; cx < X1 - 700; cx += 1100) C.checks.push(cx);
  for (let cx = 240; cx < X0 - 150; cx += 200) G.coins.push({ x: cx, y: GY - 30, got: false });
  let n = 0;
  if (s.flyers) for (let k = 0; k < s.flyers; k++) { const fx = X0 + 600 + k * (X1 - X0 - 1700) / s.flyers, e = cMkEnemy('flyer', fx, 120 + srand() * 90); e.home = fx; G.enemies.push(e); }
  if (s.bache) { C.bacheX = X1 - 650; C.pgate = C.gate; C.gate = 1e9; }
  for (let px = X0 + 650; px < X1 - (s.bache ? 1250 : 450); px += 330 + srand() * 150) {
    const prog = (px - X0) / (X1 - X0), cnt = 1, lanes = [1], used = lanes, free = 1; // un solo carril: se esquiva saltando
    for (const ln of used) {
      const r = srand(), ox = px + srand() * 50;
      C.obs.push(r < .45 ? { k: 'rock', x: ox, w: 50, h: 60, lane: ln } : r < .75 ? { k: 'geyser', x: ox, w: 62, h: 110, ph: srand() * 3, lane: ln } : { k: 'egg', x: ox, w: 44, h: 50, boom: 0, lane: ln });
    }
    for (let c = 0; c < 5; c++) G.coins.push({ x: px - 60 + c * 55, y: GY + 8 + free * 14 - 78 - Math.sin(c / 4 * Math.PI) * 44, got: false });
    if (++n % 2 === 0 && srand() < .8) G.enemies.push(cMkEnemy('flyer', px + 160, 190));
  }
  G.level = { w: C.w, surf };
}
function cBuildSwim(s) {
  seed = s.seed; C.w = 1100; C.swim = true; C.swimV = true; C.gate = 1e9; C.floorY = s.depth || 1800; C.camY = Math.max(0, C.floorY - 140 - H * .55);
  const surf = [{ x: -900, y: C.floorY, w: C.w + 1800, k: 'g' }]; G.level = { w: C.w, surf }; C.surfaces = surf;
  C.oxyMax = s.oxy || 24; if (D.eHp > 1) C.oxyMax -= 4; C.oxy = C.oxyMax;
  C.boardItem = { x: 260 + srand() * 560, y: 52, got: false }; C.addT = 2.5; if (s.dive) { C.bubs = []; C.kills = 0; C.diveT = 0; C.pearls = []; C.nP = 0; }
  for (let k = 0; k < 5; k++) { const e = cMkEnemy('aqua', 120 + srand() * (C.w - 300), C.floorY - 420 - k * ((C.floorY - 700) / 5)); G.enemies.push(e); }
  for (let c = 0; c < 22; c++) G.coins.push({ x: 120 + srand() * (C.w - 240), y: 160 + srand() * (C.floorY - 300), got: false });
  C.cp = 60; P.x = C.w / 2 - 14; P.sx = P.x; P.y = C.floorY - 140; P.sy = P.y; P.vy = 0; P.vx = 0;
}
function cBuildArena(s) {
  C.w = 1700; const surf = [{ x: -900, y: GY, w: 2600, k: 'g' }];
  C.fire = (s.fire && D.fireOn) ? { x1: 1350, x2: 1590, y: GY, food: 200, on: true } : null;
  G.level = { w: 1700, surf }; C.surfaces = surf;
  C.key = s.gauntlet ? s.gauntlet[CAMP.gi || 0] : s.boss; C.intro = 0; C.spawned = false;
  for (const bx of [260, 700, 1100, 1500]) cItem('torch', bx, -999, 0, { life: 0 });
  P.torch = Math.max(P.torch, C.theme === 'sand' ? 0 : 3);
  if (!C.resume) cBossCard(C.key); else showMsg('Vuelves a intentarlo con los mismos recursos con los que entraste', 3.5);
}
function cBuildDefense() {
  C.w = 1700; const surf = [{ x: 0, y: GY, w: 1700, k: 'g' }, { x: 1380, y: 345, w: 180, k: 'f' }]; G.level = { w: 1700, surf }; C.surfaces = surf;
  C.fire = { x1: 1380, x2: 1560, y: 345, food: 200, on: true }; C.girlY = 345; C.girl = { x: 1470, hp: 3 }; C.wave = 0; C.nextK = 5; C.kdone = 0; C.total = 8 + (diffKey === 'normal' ? 0 : 2);
  P.torch = Math.max(P.torch, 3); if (!cReplayOwn('dia')) { if (!P.weapons.includes('dia')) { P.weapons.push('dia'); CAMP.gear.weapons.push('dia'); } P.wi = P.weapons.indexOf('dia'); } P.ammo = Math.max(P.ammo, 20);
  showMsg('Escopeta (R o rueda): salta para alcanzarlas', 4.5);
}
function cBuildWaves() {
  C.w = 1700; const surf = [{ x: 0, y: GY, w: 1700, k: 'g' }]; G.level = { w: 1700, surf }; C.surfaces = surf;
  C.holes = [220, 520, 860, 1200, 1500]; C.wave = 0; C.waveTotal = 4; C.wt = 3; C.waiting = true;
  P.ammo = Math.max(P.ammo, 25); showMsg('Oleadas de arañas: sobrevive', 3);
}
function cBuildEscape(s) {
  seed = 131; const surf = [], blocks = []; let x = 0; C.w = s.len; C.esc = { line: -260, spd: 215, blocks, last: 60, water: true };
  surf.push({ x: 0, y: GY, w: 420, k: 'safe' }); x = 420 + 70;
  while (x < s.len - 500) {
    const frag = srand() < .42 && blocks.length > 0 && blocks[blocks.length - 1].k !== 'frag', w = frag ? 110 : 150 + srand() * 40, b = { x, y: GY, w, k: frag ? 'frag' : 'safe', fall: -1 };
    surf.push(b); blocks.push(b); x += w + 55 + srand() * 45;
  }
  surf.push({ x: s.len - 500, y: GY, w: 500, k: 'safe' }); C.gate = s.len - 140; G.level = { w: s.len, surf }; C.surfaces = surf; C.ice = false;
  for (let c = 0; c < 20; c++) G.coins.push({ x: 600 + c * 120, y: GY - 60, got: false });
}

/* --- Daño y estados --- */
function cRed() {
  if (!(P.armorOn && P.shield > 0)) return 0;
  return P.aKind === 'royal' ? .5 : P.aKind === 'stone' ? .08 * Math.min(4, P.stoneN) + .08 : P.aKind === 'ice' ? .1 + .05 * P.icePc : P.aKind === 'iron' ? .15 : 0;
}
function cHurt(d, srcX, o) {
  if (C && C.k === 'swim' && C.oxy !== undefined) { cSwimHit(d, srcX); return; }
  if (P.shieldT > 0 && P.shieldHP > 0) { hurt(Math.max(1, Math.round(d)), srcX, o); return; }
  const had = P.armorOn, kd = P.aKind, rf = (o && o.soft) ? .88 : kd === 'royal' ? .6 : .4, before = P.shield, red = cRed(); hurt(Math.max(1, Math.round(d * (1 - red))), srcX, o);
  if (had && P.armorOn && before > 0) { const used = before - P.shield; if (used > 0) { P.shield = Math.min(before, P.shield + used * rf); floatText(P.x, P.y - 46, 'armadura ' + Math.round(used * (1 - rf)) + (red ? ' · −' + Math.round(red * 100) + '%' : ''), '#8ac4ff'); } }
  if (had && !P.armorOn) cArmorBroke();
}
function cSwimHit(d, srcX) {
  if (P.inv > 0 || C.done || G.mode !== 'play') return;
  const loss = Math.min(6, 2.5 + d * .12); C.oxy = Math.max(0, C.oxy - loss); P.inv = .9; G.flash = .12; G.shake = 4; SFX.hurt && SFX.hurt();
  P.x = clamp(P.x + (P.x + 14 < (srcX === undefined ? P.x : srcX) ? -1 : 1) * 40, 0, G.level.w - P.w);
  floatText(P.x, P.y - 30, '−' + loss.toFixed(1).replace('.', ',') + ' s de aire', '#9be8ff');
  for (let i = 0; i < 5; i++) G.fx.push({ k: 'bub', x: P.x + 14 + (Math.random() - .5) * 20, y: P.y + 4, t: 1.2 });
}
function cArmorBroke() {
  if (P.aKind === 'stone') { C.noRepair = true; P.stoneN = 0; showMsg('Armadura rota: ya no caen materiales. Repárala en un taller', 3); }
  else if (P.aKind === 'ice') { P.icePc = 0; showMsg('¡Armadura de hielo rota! Farmea arañas para repararla', 3); }
  else if (P.aKind === 'royal') showMsg('¡Armadura Imperial rota! Repárala en un taller', 3);
  P.aKind = (P.aKind === 'iron' || P.aKind === 'royal') ? '' : P.aKind;
}
function cDot(d, col) {
  if (G.mode !== 'play' || P.hp <= 0) return; P.hp -= d; G.dmg += d; floatText(P.x, P.y - 6, '-' + d, col); G.flash = .12; SFX.hurt();
  if (P.hp <= 0) { P.hp = 0; die(); }
}
function cDie() {
  if (C && C.s && C.s.dive) { G.mode = 'dead'; diveEnd(false); return; }
  if (C && C.k === 'arcade') {
    G.mode = 'dead'; G.lives--; if (G.lives <= 0) { arcEnd(false); return; }
    openPanel(`<h2>Has caído</h2><p>Te ${G.lives === 1 ? 'queda <b>1 vida</b>' : 'quedan <b>' + G.lives + ' vidas</b>'}. Conservas el reto y la oleada.</p><div class="row"><button class="btn go" id="rt">Continuar</button></div>`);
    $('rt').onclick = () => { closePanel(); Object.assign(P, { hp: P.maxhp, energy: 500, x: 300, y: GY - 48, vx: 0, vy: 0, stuck: 0, stuckWeb: null, slow: 0, poison: 0, burn: 0, blind: 0, petri: 0, terror: 0, fear: 0, inv: 3 }); G.enemies = G.enemies.filter(e => Math.abs(e.x - 300) > 500); G.mode = 'play'; }; return;
  }
  G.mode = 'dead'; G.lives--; const arena = C.k === 'arena' || C.k === 'defense' || C.k === 'waves' || C.k === 'swim', drown = C.k === 'swim' && C.oxy <= 0;
  if (G.lives <= 0) {
    openPanel('<h2>Sin vidas</h2><p>Perdiste las 3 vidas. El nivel empieza de nuevo.</p><div class="row"><button class="btn go" id="rt">Reintentar nivel</button><button class="btn" id="rm">Mapa</button></div>');
    $('rt').onclick = () => { closePanel(); campStart(CAMP.lvl); }; $('rm').onclick = () => { closePanel(); openTree(); }; return;
  }
  openPanel(`<h2>Has caído</h2><p>Te ${G.lives === 1 ? 'queda <b>1 vida</b>' : 'quedan <b>' + G.lives + ' vidas</b>'}. ${drown ? 'Te quedaste sin aire. Vuelves a caer al agua: nada hacia arriba, rápido.' : arena ? 'Vuelves al inicio de la sala.' : 'Vuelves al último punto guardado.'}</p><div class="row"><button class="btn go" id="rt">Continuar</button></div>`);
  $('rt').onclick = () => { closePanel(); cRespawn(arena); G.mode = 'play'; };
}
function cRespawn(rebuild) {
  if (rebuild) { cStage(CAMP.si, true); return; }
  Object.assign(P, { hp: P.maxhp, energy: 500, x: C.cp, y: GY - 48, vx: 0, vy: 0, stuck: 0, stuckWeb: null, slow: 0, poison: 0, burn: 0, blind: 0, petri: 0, terror: 0, fear: 0, lift: 0, liftBy: null, umb: false, dive: 0, inv: 1.5 });
  if (C.esc) { const sf = G.level.surf.find(b => b.k === 'safe' || b.y === GY); P.x = C.esc.last; C.esc.line = Math.min(C.esc.line, P.x - 380); }
}

/* --- Armas y ataque --- */
/* Lava y ácido: chorro continuo mientras se mantiene FUEGO (gasto equivalente al de antes: lava ~2.9 balas/s, ácido ~1.7/s) */
const STR = [], cIsStream = () => { const k = P && P.weapons && P.weapons[P.wi]; return k === 'lava' || k === 'acid'; };
function cStream(key) {
  const lava = key === 'lava';
  if (P.ammo < 1) { if (P.nomsg <= 0) { floatText(P.x, P.y - 20, 'Sin balas', '#ff9a3a'); P.nomsg = 1; } return; }
  P.fireCd = .1; P.shootT = .3; P.strAcc = (P.strAcc || 0) + (lava ? .286 : .167); while (P.strAcc >= 1 && P.ammo > 0) { P.strAcc -= 1; P.ammo--; }
  const f = P.face, x0 = P.x + 14 + f * 20, y0 = P.y + 15, R = lava ? 290 : 330, hh = lava ? 17 : 20, d = lava ? 5.5 : 3.6, box = { x: f > 0 ? x0 : x0 - R, y: y0 - hh, w: R, h: hh * 2 };
  for (const e of G.enemies) if (e.hp > 0 && e.type !== 'kidnap' && hit(box, e)) { if (cDmgEnemy(e, d, { dir: f, quiet: 1 }) && lava) e.frozen = 0; strSplash(lava, e.x + e.w / 2 - f * e.w * .3, y0, f); }
  const b = C && C.boss; if (b && b.alive && hit(box, cBox(b))) { cDmgBoss(b, d, { dir: f, k: key, stream: 1 }); strSplash(lava, b.x - f * b.w * .3, y0, f); }
  if (lava) for (let i = G.webs.length - 1; i >= 0; i--) if (hit(box, G.webs[i])) { floatText(G.webs[i].x, G.webs[i].y - 10, 'telaraña quemada', '#ffb060'); cWebBreak(i); }
  strSpawn(lava, f, x0, y0); STR.mz = { x: x0, y: y0, t: .14, lava, f };
  if (!cStream.snd || performance.now() - cStream.snd > 110) { cStream.snd = performance.now(); tone(lava ? 120 + rnd(0, 40) : 260 + rnd(0, 60), .1, 'sawtooth', .03, lava ? -30 : 60); }
}
const PUD = [];
function strSpawn(lava, f, x, y) {
  /* Lava = lanzallamas (llamas que se ensanchan, suben y se vuelven humo). Ácido = nube de gas tóxico con burbujas. Sin arcos ni charcos. */
  const add = o => { const q = Object.assign({ x, y, px: x, py: y, t: .3, T: .3, lava, f, ty: 'drop', r: 3 }, o); if (q.ty !== 'ember') q.vx *= 1.35; STR.push(q); };
  if (lava) {
    for (let i = 0; i < 4; i++) add({ ty: 'flame', vx: f * rnd(380, 520), vy: rnd(-45, 45), g: -170, r: rnd(4.5, 7.5), t: .5, T: .5, ph: rnd(0, 6.3) });
    for (let i = 0; i < 2; i++) add({ ty: 'ember', vx: f * rnd(200, 420), vy: rnd(-150, -20), g: -60, r: rnd(1.2, 2.2), t: .6, T: .6 });
  } else {
    for (let i = 0; i < 3; i++) add({ ty: 'puff', vx: f * rnd(300, 440), vy: rnd(-40, 40), g: -45, r: rnd(5, 8), t: .62, T: .62, ph: rnd(0, 6.3) });
    for (let i = 0; i < 2; i++) add({ ty: 'spore', vx: f * rnd(240, 420), vy: rnd(-90, 60), g: -30, r: rnd(1.2, 2.2), t: .55, T: .55 });
    if (Math.random() < .5) add({ ty: 'bubble', vx: f * rnd(120, 260), vy: rnd(-90, -30), g: -90, r: rnd(3, 5), t: .75, T: .75 });
  }
}
function strSplash(lava, x, y, f) {
  /* al impactar: estallido de chispas (lava) o nube que se disipa (ácido) */
  for (let i = 0; i < 4; i++) STR.push(lava ? { x, y: y + rnd(-10, 10), px: x, py: y, vx: -f * rnd(40, 200), vy: rnd(-200, -30), g: 300, t: .4, T: .4, r: rnd(1.2, 2.4), lava, ty: 'ember' }
    : { x, y: y + rnd(-10, 10), px: x, py: y, vx: -f * rnd(10, 90), vy: rnd(-70, -10), g: -40, t: .55, T: .55, r: rnd(5, 9), lava, ty: 'puff', ph: rnd(0, 6.3) });
}
function strDraw() {
  const play = G.mode === 'play', dt = play ? 1 / 60 : 0, mz = STR.mz;
  if (!STR.length && !PUD.length && !(mz && mz.t > 0)) return;
  ctx.save();
  for (let i = PUD.length - 1; i >= 0; i--) { const u = PUD[i]; u.t -= dt; if (u.t <= 0) { PUD.splice(i, 1); continue; } const a = Math.min(1, u.t / u.T * 1.6); ctx.fillStyle = `rgba(110,210,40,${.42 * a})`; ctx.beginPath(); ctx.ellipse(sx(u.x), GY + 3, u.w * (1.1 - a * .2), 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = `rgba(210,255,120,${.5 * a})`; ctx.beginPath(); ctx.arc(sx(u.x) + Math.sin(u.t * 9) * u.w * .4, GY + 1 - (1 - a) * 5, 1.8, 0, 7); ctx.fill(); }
  ctx.globalCompositeOperation = 'lighter';
  if (mz && mz.t > 0) { mz.t -= dt; const k = Math.max(0, mz.t / .14), r = (mz.lava ? 34 : 28) * (.8 + Math.random() * .4), g = ctx.createRadialGradient(sx(mz.x), mz.y, 1, sx(mz.x), mz.y, r); if (mz.lava) { g.addColorStop(0, `rgba(255,240,170,${.95 * k})`); g.addColorStop(.35, `rgba(255,140,40,${.6 * k})`); g.addColorStop(1, 'rgba(255,60,0,0)'); } else { g.addColorStop(0, `rgba(235,255,170,${.9 * k})`); g.addColorStop(.35, `rgba(140,225,50,${.55 * k})`); g.addColorStop(1, 'rgba(60,160,20,0)'); } ctx.fillStyle = g; ctx.fillRect(sx(mz.x) - r, mz.y - r, r * 2, r * 2); }
  for (let i = STR.length - 1; i >= 0; i--) {
    const q = STR[i]; q.t -= dt; if (q.t <= 0) { STR.splice(i, 1); continue; }
    q.px = q.x; q.py = q.y; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.vy > 0 && q.y >= GY - 2) { STR.splice(i, 1); continue; }
    const k = q.t / q.T, X = sx(q.x), PX = sx(q.px);
    if (q.ty === 'flame') {
      const r = q.r * (1 + (1 - k) * 1.7) * 1.8 * (1 + .12 * Math.sin(G.t * 25 + q.ph)), cy = q.y, g = ctx.createRadialGradient(X, cy, 0, X, cy, r);
      if (k > .62) { g.addColorStop(0, `rgba(255,252,215,${.9 * k})`); g.addColorStop(.4, `rgba(255,205,70,${.75 * k})`); g.addColorStop(1, 'rgba(255,120,20,0)'); }
      else if (k > .3) { g.addColorStop(0, `rgba(255,190,60,${.8 * k + .1})`); g.addColorStop(.5, `rgba(255,100,20,${.65 * k + .1})`); g.addColorStop(1, 'rgba(200,40,0,0)'); }
      else { g.addColorStop(0, `rgba(220,70,15,${.9 * k + .1})`); g.addColorStop(1, 'rgba(120,20,0,0)'); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, cy, r, 0, 7); ctx.fill();
      if (k < .32) { ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = `rgba(45,35,35,${.22 * (1 - k / .32)})`; ctx.beginPath(); ctx.arc(X, cy - (1 - k) * 8, r * 1.15, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'lighter'; }
    } else if (q.ty === 'puff') {
      const r = q.r * (1 + (1 - k) * 2.3) * (1 + .1 * Math.sin(G.t * 9 + q.ph)), g = ctx.createRadialGradient(X - r * .15, q.y - r * .15, 0, X, q.y, r);
      g.addColorStop(0, `rgba(225,255,140,${.75 * k + .08})`); g.addColorStop(.55, `rgba(110,205,45,${.5 * k + .05})`); g.addColorStop(1, 'rgba(50,130,25,0)');
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, q.y, r, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(200,255,120,${.28 * k})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X, q.y, r * .8, 0, 7); ctx.stroke();
    } else if (q.ty === 'spore') {
      ctx.fillStyle = `rgba(215,255,120,${.85 * k})`; ctx.beginPath(); ctx.arc(X, q.y, q.r * (.7 + k * .5), 0, 7); ctx.fill();
    } else if (q.ty === 'core') {
      const r = q.r * (1 + (1 - k) * 1.1) * 1.9, g = ctx.createRadialGradient(X, q.y, 0, X, q.y, r);
      if (q.lava) { g.addColorStop(0, `rgba(255,248,190,${.9 * k + .1})`); g.addColorStop(.45, `rgba(255,${Math.round(110 + 80 * k)},30,${.7 * k + .1})`); g.addColorStop(1, 'rgba(255,60,0,0)'); }
      else { g.addColorStop(0, `rgba(235,255,170,${.85 * k + .1})`); g.addColorStop(.45, `rgba(130,225,45,${.65 * k + .1})`); g.addColorStop(1, 'rgba(60,160,20,0)'); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, q.y, r, 0, 7); ctx.fill();
    } else if (q.ty === 'drop') {
      ctx.strokeStyle = q.lava ? `rgba(255,${Math.round(90 + 120 * k)},20,${.7 * k})` : `rgba(150,240,60,${.7 * k})`; ctx.lineWidth = q.r * 1.3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(PX - (X - PX) * 1.6, q.py - (q.y - q.py) * 1.6); ctx.lineTo(X, q.y); ctx.stroke();
      ctx.fillStyle = q.lava ? `rgba(255,230,140,${.9 * k})` : `rgba(225,255,150,${.9 * k})`; ctx.beginPath(); ctx.arc(X, q.y, q.r * (.6 + k * .6), 0, 7); ctx.fill();
    } else if (q.ty === 'ember') {
      ctx.fillStyle = q.lava ? `rgba(255,${Math.round(150 + 90 * Math.random())},60,${k})` : `rgba(200,255,110,${k})`; ctx.fillRect(X - q.r, q.y - q.r, q.r * 2, q.r * 2);
    } else { ctx.strokeStyle = `rgba(200,255,120,${.75 * k})`; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(X, q.y, q.r * (1 + (1 - k) * .8), 0, 7); ctx.stroke(); ctx.fillStyle = `rgba(230,255,170,${.5 * k})`; ctx.beginPath(); ctx.arc(X - q.r * .3, q.y - q.r * .3, q.r * .25, 0, 7); ctx.fill(); }
  }
  ctx.restore();
}
function cShootP(k, spd, dmg, o) { const f = P.face; fxMuzzle(P.x + 14 + f * 26, P.y + 14, f, FXCOL[k]); if (k === 'fire') fxShell(P.x + 14 + f * 8, P.y + 12, f); G.projs.push(Object.assign({ o: 'p', k, x: P.x + 14 + f * 24, y: P.y + 7, w: 14, h: 14, vx: f * spd, vy: 0, dmg, life: 1.4 }, o || {}, o && o.h ? { y: P.y + 14 - o.h / 2 } : {})); }
function cFireWeapon() {
  const key = P.weapons[P.wi]; if (!key || P.fireCd > 0) return; const w = WEAP[key];
  if (key === 'lava' || key === 'acid') return cStream(key);
  if (P.ammo < w.cost) { if (P.nomsg <= 0) { floatText(P.x, P.y - 20, 'Sin balas', '#ff9a3a'); P.nomsg = 1; } return; }
  P.ammo -= w.cost; P.fireCd = w.cd; P.shootT = .3; SFX.fire();
  if (key === 'pistol') cShootP('fire', 560, 25);
  else if (key === 'stone') cShootP('stone', 430, 32, { w: 16, h: 16 });
  else if (key === 'acid') cShootP('acid', 470, 12, { g: .35, vy: -80 });
  else if (key === 'lava') cShootP('lava', 520, 40, { w: 18, h: 18 });
  else if (key === 'ice') cCone(380, 10, { freeze: 3, col: '170,225,255' });
  else if (key === 'dia') { cCone(450, 36, { col: '190,240,255', vy: 200, thread: true }); }
}
/* ¿está el centro de la araña dentro del cono de la escopeta? (el cono abre .35 px por cada px de distancia, como se dibuja) */
function coneIn(e, cx, cy, f, range) {
  const ex = e.x + e.w / 2, dx = (ex - cx) * f; if (dx < 0 || dx > range) return false;
  return Math.abs(e.y + e.h / 2 - cy) <= dx * .35 + e.h / 2 + 14;
}
function cCone(range, d, o) {
  const f = P.face, cx = P.x + 14, cy = P.y + 16;
  for (const e of G.enemies) {
    if (e.hp <= 0) continue; const ex = e.x + e.w / 2; if ((ex - cx) * f < 0 || Math.abs(ex - cx) > range) continue;
    if (e.type === 'kidnap') { if (o.thread && coneIn(e, cx, cy, f, range)) cKillKidnap(e); continue; }
    if (Math.abs(e.y + e.h / 2 - cy) > (o.vy || 90) * .6 + Math.abs(ex - cx) * .35 + 30) continue;
    cDmgEnemy(e, d, { dir: f }); if (o.freeze && e.hp > 0) { e.frozen = o.freeze; e.air = 0; e.blind = 0; }
  }
  const b = C && C.boss; if (b && b.alive) { const bx = b.x; if ((bx - cx) * f > -40 && Math.abs(bx - cx) < range + 80) cDmgBoss(b, d, { dir: f }); }
  G.fx.push({ k: 'cone', x: cx + f * 14, y: cy, dir: f, range, t: .42, T: .42, col: o.col, thread: !!o.thread }); fxMuzzle(cx + f * 22, cy, f, o.col); G.shake = Math.max(G.shake || 0, 3);
}
const SWD = { stick: { rng: 54, dmg: 20, cd: .42 }, fire: { rng: 80, dmg: 45, cd: .38 }, sice: { rng: 70, dmg: 30, cd: .38 }, sacid: { rng: 72, dmg: 70, cd: .46 }, sbolt: { rng: 110, dmg: 200, cd: .28 } };
function cMelee() {
  const sw = P.sword !== 'stick', S = SWD[P.sword] || SWD.stick;
  if (P.char === 'p1' && P.comboT > 0 && P.comboN >= 1 && P.dCd <= 0 && P.on) { P.dive = 1; P.vy = -560; P.on = false; P.comboN = 0; P.dCd = 1.1; P.atkT = .2; SFX.jump(); return; }
  P.atkT = .18; P.atkCd = S.cd; SFX.swing(); P.comboN = 1; P.comboT = .9;
  const hb = { x: P.face > 0 ? P.x + P.w : P.x - S.rng, y: P.y - 4, w: S.rng, h: 56 }, dmg = S.dmg; let hits = 0;
  for (const e of G.enemies) if (e.hp > 0 && hit(hb, e)) { if (cDmgEnemy(e, dmg, { dir: P.face, melee: true })) { hits++; if (P.sword === 'sice' && e.hp > 0) { e.slowT = 3; floatText(e.x, e.y - 14, 'ralentizada', '#9fe0ff'); } if (P.sword === 'sacid') G.fx.push({ k: 'shock', x: e.x + e.w / 2, t: .3, r: 40 }); } }
  const b = C && C.boss; if (b && b.alive && hit(hb, cBox(b))) { cDmgBoss(b, dmg, { dir: P.face, melee: true, sword: sw }); hits++; }
  if (P.sword === 'sbolt' && hits > 0) { P.bc = (P.bc || 0) + 1; P.bcT = 2.5; if (P.bc >= 15) { P.bc = 0; cThunder(); } }
  for (let i = G.webs.length - 1; i >= 0; i--) if (hit(hb, G.webs[i])) cWebBreak(i);
}
function cSlam() {
  const cx = P.x + 14; P.dive = 0; G.shake = 9; SFX.boom(); G.fx.push({ k: 'shock', x: cx, t: .5, r: 160 });
  for (const e of G.enemies) { if (e.hp <= 0 || ETYPE[e.type].ai === 'fly') continue; const ex = e.x + e.w / 2; if (Math.abs(ex - cx) < 160 && Math.abs(e.y - P.y) < 90) { if (cDmgEnemy(e, 45, { dir: 0 })) { e.air = Math.sign(ex - cx || 1) * 320; e.vy = -300; e.on = false; } } }
  const b = C && C.boss; if (b && b.alive && Math.abs(b.x - cx) < 190) cDmgBoss(b, 60, { dir: 0, slam: true });
}
function cTorch() {
  if (P.torch < 1) { noTorchFx(); return; } P.torch--; P.torchFx = .7; P.torchLit = 20; SFX.fire(); G.flash = .1;
  if (P.stuck > 0) { const ic = P.stuckIce; P.stuck = 0; P.stuckWeb = null; P.stuckIce = false; floatText(P.x, P.y - 10, ic ? 'Hielo derretido' : 'Liberado', '#ffb060'); }
  for (let i = G.webs.length - 1; i >= 0; i--) if (Math.abs(G.webs[i].x - P.x) < 170) cWebBreak(i);
  for (const e of G.enemies) if (e.hp > 0 && e.type !== 'kidnap' && Math.abs(e.x - P.x) < 140) cDmgEnemy(e, 35, { dir: 0 });
  const b = C && C.boss; if (b && b.alive && Math.abs(b.x - P.x) < 340) cBossRecoil(b);
  if (C && C.ice) showMsg('Antorcha encendida: las telarañas heladas arden', 2);
}
function cShootRock() {
  if (P.rocks < 1 || P.rockCd > 0) return; P.rocks--; P.rockCd = .45; G.projs.push({ o: 'p', k: 'rock', x: P.x + 14 + P.face * 18, y: P.y + 18, w: 12, h: 12, vx: P.face * 400, vy: C.swimV ? -30 : -300, g: C.swimV ? .25 : 1, dmg: 12, life: 2 }); SFX.swing();
}

function cIceImmune() { return diffKey !== 'nightmare' && P.aKind === 'ice' && P.armorOn && P.shield > 0 && P.icePc > 0; }
function cIceAura() { return diffKey === 'normal' && P.aKind === 'ice' && P.armorOn && P.shield > 0 && P.icePc > 0 && P.hp > 0; }
function cThunder() {
  const cx = P.x + 14; G.flash = .5; G.shake = 14; SFX.boom && SFX.boom(); showMsg('¡TORMENTA DE RAYOS!', 1.8); const xs = [];
  for (const e of G.enemies) if (e.hp > 0 && e.type !== 'kidnap' && Math.abs(e.x + e.w / 2 - cx) < 560) { xs.push(e.x + e.w / 2); cDmgEnemy(e, 1000, { dir: 0, melee: true }); e.frozen = Math.max(e.frozen, 1); }
  const b = C && C.boss; if (b && b.alive && Math.abs(b.x - cx) < 520) { xs.push(b.x); cDmgBoss(b, 520, { dir: b.dir, melee: true, sword: true }); }
  for (let i = 0; i < 4; i++) xs.push(cx + (i - 1.5) * 90);
  G.fx.push({ k: 'bolt', xs, t: .5 });
}
/* --- Dañar enemigos --- */
function cDmgEnemy(e, d, o) {
  if (e.hp <= 0) return false; o = o || {}; const T = e.T;
  if (e.type === 'kidnap') return false;
  if (T.arm) d *= T.arm;
  if (T.tail && o.dir !== 0 && o.dir !== e.dir) { if (!e.shownBlock || e.shownBlock < G.t - .6) { e.shownBlock = G.t; floatText(e.x, e.y - 10, '¡coraza!', '#cfd8e8'); SFX.hit(); } return false; }
  if (e.shield && e.shield.hp > 0 && o.dir && o.dir === -e.dir) {
    e.shield.hp -= d * (o.melee && (P.sword === 'fire' || P.sword === 'sacid') ? 2.5 : 1); e.hurt = .08; SFX.hit();
    floatText(e.x, e.y - 12, e.shield.hp > 0 ? e.shield.n : '¡' + e.shield.n + ' roto!', '#9fd8ff'); if (e.shield.hp <= 0) { e.shield.hp = 0; G.shake = 3; } return true;
  }
  if (e.armor && e.armor.red) d *= 1 - e.armor.red;
  if (e.frozen > 0) d *= 1.5;
  e.hp -= d; e.hurt = .15; if (!o.quiet) SFX.kill();
  if (P.liftBy === e) { P.lift = 0; P.liftBy = null; }
  if (e.hp <= 0) { e.hp = 0; floatText(e.x, e.y - 8, 'x', '#fff'); cDrops(e); if (C && C.arc && C.arc.ch && C.arc.ch.k === 'kill' && !C.arc.over) C.arc.ch.got++; if (C && C.swimV && e.type === 'aqua' && !e.paid) { e.paid = true; if (C.s.dive) { C.kills++; C.bubs.push({ x: e.x + 17, y: e.y, got: false, t: 14 }); if (Math.random() < .05) { C.pearls.push({ x: e.x + 17, y: e.y, got: false, drop: true }); floatText(e.x, e.y - 24, '¡Perla!', '#fff'); } } else if (!C.boardItem.got) { C.oxy = Math.min(C.oxyMax, C.oxy + 2); floatText(e.x, e.y - 24, '+2 s de aire', '#9be8ff'); } for (let i = 0; i < 4; i++) G.fx.push({ k: 'bub', x: e.x + 17, y: e.y, t: 1.2 }); } }
  return true;
}
function cVenomHere() { try { if (G.enemies.some(e => e.T && (e.T.poison || (e.T.shot && e.T.shot.k === 'acid')))) return true; const L = LVL[CAMP.lvl]; return !!(L && L.stages.some(st => st.mix && ('green' in st.mix || 'venom' in st.mix))); } catch (x) { return false; } }
function cDrop(k, e, v) { G.items.push({ k, x: e.x + e.w / 2 + rnd(-8, 8), y: e.y, v: v || 0, vx: rnd(-90, 90), vy: -rnd(280, 430), life: 14, on: false }); }
function cDrops(e) {
  const t = e.type, r = Math.random, big = ETYPE[t].hp >= 90;
  // Munición: lo más común
  if (r() < .88) cDrop('ammo', e, rint(5, big ? 15 : 12));
  if (r() < .35) cDrop('ammo', e, rint(4, 9));
  // Vida: segunda más común
  if (r() < (t === 'small' ? .6 : .42)) cDrop('hp', e, rint(8, big ? 22 : 14));
  if (r() < .4) cDrop('coin', e, rint(5, 12));
  if (C && C.arc && C.arc.ch && !C.arc.over && r() < C.arc.ch.rate) { const h = C.arc.ch; cDrop(h.k, e, h.k === 'coin' ? rint(20, 45) : h.k === 'hp' ? 10 : h.k === 'shield' ? 10 : 1); }
  if (r() < .1) cDrop('torch', e, 1);
  if (t === 'soldier' && r() < .3) cDrop('torch', e, 1);
  if (cVenomHere()) { if (t === 'green' && r() < .6) cDrop('milk', e, 1); else if (r() < .05) cDrop('milk', e, 1); }
  if (C.theme === 'forest' && r() < .45) cDrop('batt', e, 35);
  if (C.theme === 'ice' && P.icePc < 3 && (t === 'gray' || t === 'green') && r() < .3) cDrop('piece', e, 1);
  if (P.armorOn && !C.noRepair && r() < .35) cDrop('shield', e, 10);
}
function cWebBreak(i) { const w = G.webs[i]; G.webs.splice(i, 1); if (w) cWebLoot(w); }
function cWebLoot(w) {
  const o = { x: w.x + (w.w || 50) / 2, y: w.y, w: 0 }, n = Math.random() < .4 ? 2 : 1;
  for (let i = 0; i < n; i++) {
    const q = (i === 0 && P.torch < 1) ? .75 : Math.random();
    if (q < .28) cDrop('coin', o, rint(8, 14)); else if (q < .5) cDrop('hp', o, rint(10, 18)); else if (q < .7) cDrop('ammo', o, rint(5, 12)); else if (q < .84) cDrop('torch', o, 1);
    else if (q < .92 && P.armorOn && !C.noRepair) cDrop('shield', o, 15); else if (P.lamp && C.theme === 'forest') cDrop('batt', o, 35); else if (cVenomHere()) cDrop('milk', o, 1); else cDrop('coin', o, rint(8, 14));
  }
  floatText(o.x, o.y - 14, 'botín', '#f2c14e');
}

/* --- Enemigos --- */
function cEShoot(e, shot, dirP) {
  const arc = shot.k === 'acid' || shot.k === 'fire';
  G.projs.push({ o: 'e', k: shot.k, x: e.x + e.w / 2, y: e.y + 6, w: 12, h: 12, vx: dirP * shot.spd, vy: arc ? -170 : -20, g: arc ? .5 : 0, dmg: 8, life: 1.9, light: true });
  e.fireT = .25; if (e.gw) floatText(e.x, e.y - 16, e.gw, '#ffd36a');
}
function cUpdEnemies(dt) {
  C.windV = C.blizzWind || 0;
  for (const e of G.enemies) {
    if (e.hp <= 0) continue; const T = e.T;
    e.anim += dt * 8; e.swing = Math.max(0, (e.swing || 0) - dt); e.hurt = Math.max(0, e.hurt - dt); e.cd -= dt; e.frozen = Math.max(0, e.frozen - dt); e.blind = Math.max(0, e.blind - dt);
    if (e.type === 'kidnap') { cKidnap(e, dt); continue; }
    if (T.heal) cHealer(e, dt);
    const ecx = e.x + e.w / 2, dx = (P.x + 14) - ecx, ad = Math.abs(dx), dirP = Math.sign(dx) || 1, sp = D.eSpd;
    if (ad > 1500 && e.on && !e.frozen && (T.ai === 'chase' || T.ai === 'range' || T.ai === 'blow')) continue;
    if (T.ai === 'fly') { cFly(e, T, dt, ad, dirP); continue; }
    if (T.ai === 'swimmer') { cSwimmer(e, T, dt); continue; }
    e.aggro = Math.max(0, (e.aggro || 0) - dt); const sees = ad < T.sight * (e.aggro > 0 ? 2 : 1); if (ad < T.sight) e.aggro = 6; /* memoria: una vez te ve, no se da la vuelta al instante */
    let want = 0;
    if (e.frozen > 0) want = 0;
    else if (e.blind > 0) want = e.dir * T.spd * .35 * sp;
    else if (T.ai === 'chase') {
      if (sees) {
        e.dir = dirP; want = dirP * T.spd * sp;
        if (T.sword && ad < 74 && P.y + P.h > e.y - 4 && P.y < e.y + e.h && e.cd <= 0 && e.frozen <= 0) { e.cd = 1.3; e.swing = .3; floatText(e.x, e.y - 16, e.gw, '#ffb060'); if (P.inv <= 0 && P.hp > 0 && ad < 74 && P.y + P.h > e.y - 4) { cHurt(T.sword * D.eDmg, ecx); P.burn = 3; } } // alcance = el arco dibujado (58 px + cuerpo) y misma altura
        if (T.shot && ad > (T.shotMin || 0) && e.cd <= 0 && e.frozen <= 0) { e.cd = T.shot.cd / sp; cEShoot(e, T.shot, dirP); }
      }
      else { e.dir = dirP; want = ad < 1400 ? dirP * T.spd * .5 * sp : 0; }
    } else if (T.ai === 'range') {
      if (sees) { e.dir = dirP; want = ad > T.keep ? dirP * T.spd * sp : (ad > 110 ? dirP * T.spd * .3 * sp : 0); /* nunca se queda parada ni retrocede */ if (e.cd <= 0 && e.frozen <= 0) { e.cd = T.shot.cd / sp; cEShoot(e, T.shot, dirP); } }
      else { e.dir = dirP; want = ad < 1400 ? dirP * T.spd * .5 * sp : 0; }
    } else if (T.ai === 'blow') {
      if (sees) { e.dir = dirP; want = ad > 220 ? dirP * T.spd : (ad > 110 ? dirP * T.spd * .3 : 0); if (ad < 500 && e.frozen <= 0) C.windV += dirP * 175; }
      else { e.dir = dirP; want = ad < 1400 ? dirP * T.spd * .5 * sp : 0; }
    }
    if (T.tail && T.ai === 'chase' && e.blind <= 0 && e.frozen <= 0 && ad < 520 && e.stepT === undefined) e.stepT = 0;
    if (cIceAura() && ad < 170 && want) { want *= .7; e.iceSl = .3; }
    if (e.slowT > 0) { e.slowT -= dt; want *= .4; e.cd += dt * .5; }
    if (T.tail) { e.stepT = (e.stepT || 0) - dt; if (e.stepT <= 0 && ad < 460 && Math.abs(want) > 5) { e.stepT = .55; SFX.step(clamp(1 - ad / 460, 0, 1)); } }
    const ahead = ecx + Math.sign(want || 1) * (e.w / 2 + 4); e.jcd -= dt;
    if (e.on && T.jump && e.blind <= 0 && e.frozen <= 0 && ad < 420 && e.jcd <= 0) {
      const dw = Math.sign(want || dirP), gap = want && !surfAt(ahead, e.y + e.h) && surfAt(ecx + dw * 170, e.y + e.h), above = P.on && (P.y + P.h) < (e.y + e.h) - 50 && ad < 240;
      if (gap) { e.vy = -640; e.air = dw * 260; e.jcd = .8; e.on = false; } else if (above) { e.vy = -720; e.air = dw * 170; e.jcd = 1.2; e.on = false; }
    }
    if (e.on && want && !surfAt(ahead, e.y + e.h)) { want = 0; if (ad >= 380) e.dir *= -1; }
    if (e.frozen > 0) { e.air = 0; want = 0; } e.vx = (!e.on && e.air) ? e.air : want; physics(e, dt); if (e.on) e.air = 0;
    if (e.y > H + 60) { e.hp = 0; continue; }
    const sth = e.frozen <= 0 && stompHit(e, dt), touching = e.frozen <= 0 && P.hp > 0 && (hit(e, P) || sth); e.tch = touching ? (e.tch || 0) + dt : 0; /* el roce solo duele si dura un instante */
    if (touching) {
      const stomp = sth && !T.noStomp; /* pisotón solo si caes desde ARRIBA y no estás en el rebote de un golpe */
      if (stomp) { P.vy = -430; P.jumps = 1; P.inv = Math.max(P.inv, .35); cDmgEnemy(e, 45, { dir: 0 }); }
      else if (P.inv <= 0 && e.tch >= .14) { cHurt(T.dmg * D.eDmg, ecx); if (T.poison) P.poison = 6; }
    }
  }
  pruneIn(G.enemies, e => e.hp > 0 || e.fade);
  if (C.ally && !C.ally.free && C.ally.guards.every(g => g.hp <= 0)) { C.ally.free = true; }
}
/* Sanadora de Ceniza: cada pocos segundos carga un pulso (brilla antes de curar) y restaura vida a las arañas cercanas y al jefe */
function cHealer(e, dt) {
  e.healT = Math.max(0, (e.healT || 0) - dt); if (e.frozen > 0) return; e.hcd = (e.hcd === undefined ? 2.2 : e.hcd) - dt; if (e.hcd > 0) return;
  const cx = e.x + e.w / 2, tg = [], bo = C && C.boss;
  for (const q of G.enemies) if (q !== e && q.hp > 0 && q.hp < q.max && q.type !== 'kidnap' && q.type !== 'aqua' && Math.abs(q.x + q.w / 2 - cx) < 460) { q.hp = Math.min(q.max, q.hp + q.max * .25); tg.push({ x: q.x + q.w / 2, y: q.y + q.h * .4 }); floatText(q.x, q.y - 12, '+' + Math.round(q.max * .25), '#ffb347'); }
  if (bo && bo.alive && bo.st !== 'dying' && bo.st !== 'enter' && bo.hp < bo.max && Math.abs(bo.x - cx) < 620) { const hv = bo.max * .03; bo.hp = Math.min(bo.max, bo.hp + hv); tg.push({ x: bo.x, y: GY - bo.yo - bo.h * .5 }); floatText(bo.x, GY - bo.h - 20, '+' + Math.round(hv), '#ffb347'); }
  e.hcd = tg.length ? 4.6 / D.eSpd : 1.2; if (tg.length) { e.healT = .7; e.healTg = tg; SFX.buy && SFX.buy(); }
}
function cSwimmer(e, T, dt) {
  if (e.frozen > 0) { e.y += 20 * dt; return; }
  const px = P.x + 14 - (e.x + e.w / 2), py = P.y + 24 - (e.y + e.h / 2), d = Math.hypot(px, py) || 1, sp = T.spd * D.eSpd * (e.blind > 0 ? .3 : 1);
  e.dir = Math.sign(px) || 1;
  if (d > 36) { e.x += px / d * sp * dt; e.y += py / d * sp * dt; } e.y += Math.sin(e.anim * .5) * 12 * dt;
  e.x = clamp(e.x, 0, C.w - e.w); e.y = clamp(e.y, 70, C.floorY - e.h);
  if (P.hp > 0 && P.inv <= 0 && hit(e, P)) cHurt(T.dmg, e.x);
}
function cFly(e, T, dt, ad, dirP) {
  if (e.frozen > 0) { e.y = Math.min(GY - e.h, e.y + 200 * dt); return; }
  e.dir = dirP;
  if (P.liftBy === e) { e.x = P.x + 14 - e.w / 2; e.y = P.y - 28; return; }
  if (ad < T.sight) {
    e.swT = (e.swT === undefined ? .8 + Math.random() * 1.2 : e.swT) - dt;
    if (e.dive > 0) e.dive -= dt; else if (e.swT <= 0 && ad < 420 && P.hp > 0 && P.lift <= 0) { e.dive = .9; e.swT = 2.4 + Math.random() * 1.4; }
    const dv = e.dive > 0, ty = dv ? P.y + 4 : P.y - 90 + Math.sin(e.anim * .4) * 25; e.y += (ty - e.y) * Math.min(1, dt * (dv ? 5 : 2.2)); if (ad > 30) e.x += dirP * T.spd * D.eSpd * dt * (dv ? 1.7 : 1);
  }
  if (P.hp > 0 && P.lift <= 0 && P.inv <= 0 && hit(e, P)) { P.lift = 2.4; P.liftBy = e; floatText(P.x, P.y - 20, '¡Te elevan! ' + (P.char === 'p2' ? 'Salta' : 'Golpéalas'), '#c9b8ff'); }
}
function cKidnap(e, dt) {
  if (e.state === 'carry') { e.y -= 150 * dt; return; }
  e.y += (e.vy0 || 70) * dt; e.thread = true;
  if (e.y >= C.girlY - 10 && !e.grab) { e.grab = true; e.state = 'carry'; C.girl.hp--; C.girl.grabbed = 1; floatText(C.girl.x, C.girlY - 40, '¡La atrapan!', '#ff7a9a'); SFX.hurt(); G.shake = 8; }
}
function cKillKidnap(e) { if (e.hp <= 0) return; e.hp = 0; e.fall = 1; floatText(e.x, e.y, '¡Hilo cortado!', '#9fe0ff'); SFX.kill(); C.kdone++; cDrop('coin', e, 8); }

/* --- Proyectiles --- */
function cUpdProjs(dt) {
  for (const p of G.projs) {
    p.life -= dt; if (p.g) p.vy += GRAV * .6 * p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > (C.swimV ? C.floorY : H)) p.life = 0;
    if (p.o === 'p') {
      if (p.k === 'stone' || p.k === 'rock') { /* la piedra rebota levemente */ }
      for (const e of G.enemies) if (e.hp > 0 && e.type !== 'kidnap' && hit(p, e)) { if (cDmgEnemy(e, p.dmg, { dir: Math.sign(p.vx) })) { if (p.k === 'acid') { e.hp -= 8; } if (p.k === 'lava' || p.k === 'fire') e.frozen = 0; } p.life = 0; fxSpark(p.x, p.y, p.k, Math.sign(p.vx)); break; }
      const b = C.boss; if (p.life > 0 && b && b.alive && hit(p, cBox(b))) { cDmgBoss(b, p.dmg, { dir: Math.sign(p.vx), k: p.k }); p.life = 0; fxSpark(p.x, p.y, p.k, Math.sign(p.vx)); }
      if (p.k === 'fire' || p.k === 'lava') for (let i = G.webs.length - 1; i >= 0; i--) if (hit(p, G.webs[i])) { cWebBreak(i); p.life = 0; floatText(p.x, p.y - 10, 'telaraña quemada', '#ffb060'); }
    } else if (p.life > 0 && hit(p, P) && cProtected()) { p.life = 0; cShAbsorb(p.dmg || 8, p.x); }
    else if (p.life > 0 && hit(p, P)) {
      p.life = 0;
      if (P.umb && p.light && Math.sign(p.vx) === -P.face) { floatText(P.x, P.y - 22, 'paraguas', '#e8c46a'); SFX.hit(); continue; }
      if (P.shieldT > 0) { P.shieldHP -= p.k === 'bweb' ? 15 : 6; floatText(P.x, P.y - 22, 'bloqueado', '#9fd8ff'); SFX.hit(); if (P.shieldHP <= 0) { P.shieldT = 0; floatText(P.x, P.y - 40, '¡Escudo roto!', '#9fd8ff'); } continue; }
      cProjEffect(p);
    }
  }
  pruneIn(G.projs, p => p.life > 0);
}
function cProjEffect(p) {
  const k = p.k, m = D.eDmg * (p.mul || 1);
  if (k === 'web') { cHurt(5 * m, p.x, { still: true }); P.slow = 2; }
  else if (k === 'bweb') { if (P.webGrace > 0) { P.slow = 1.2; floatText(P.x, P.y - 10, 'esquivada', '#cfd8e8'); } else { P.stuck = Math.ceil((p.need || 13) * .6); P.stuckF = 1; P.stuckWeb = null; P.vx = 0; cHurt(5, p.x, { still: true }); } }
  else if (k === 'snow') { cHurt(4 * m, p.x, { still: true }); if (P.stuck <= 0 && !cIceImmune()) { P.stuck = 10; P.stuckF = 1; P.stuckWeb = null; P.stuckIce = true; P.vx = 0; floatText(P.x, P.y - 24, '¡Congelado!', '#bfeaff'); showMsg('¡Congelado! Antorcha (F) para derretir el hielo al instante, o pulsa ESPACIO 10 veces', 3.5); } }
  else if (k === 'ice') { cHurt((p.dmg || 14) * m, p.x, { still: true }); if (!cIceImmune()) P.slow = Math.max(P.slow, 3); }
  else if (k === 'fire') { cHurt((p.dmg > 6 ? p.dmg : 10) * m, p.x, { still: true }); P.burn = 3; }
  else if (k === 'acid') { cHurt(8 * m, p.x, { still: true }); P.poison = 6; }
  else cHurt((p.dmg || 10) * m, p.x, { still: true });
}
function cShAbsorb(d, x) { const F = C && C.fire; if (!F || F.on === false) return; F.flash = .4; if (F.cd > 0) return; F.cd = .5; F.hp = (F.hp === undefined ? 100 : F.hp) - Math.max(8, Math.min(30, (d || 8) * 1.2)); SFX.hit && SFX.hit(); if (F.hp <= 0) { F.hp = 0; F.on = false; F.rech = 14; F.brk = 1; floatText(P.x, P.y - 40, '¡Escudo roto!', '#ffd9a0'); showMsg('¡El escudo de runas se rompió! Se recarga solo', 2.5); } }
function cProtected() { return !!(C && C.fire && C.fire.on && P.on && P.y + P.h <= C.fire.y + 2 && P.x + 14 >= C.fire.x1 && P.x + 14 <= C.fire.x2); }

/* --- Objetos recogibles --- */
const CITX = { hp: ['+vida', '#7bd36b'], ammo: ['+balas', '#ffb060'], coin: ['+monedas', '#f2c14e'], shield: ['+armadura', '#8ac4ff'], torch: ['+antorcha', '#ffb060'], milk: ['+leche', '#f4f4f4'], batt: ['+luz', '#ffe46a'], piece: ['+pieza de armadura de hielo', '#9fe0ff'], gem: ['+gema de lava', '#ff7a3a'], dia: ['+1000', '#7fe3ff'] };
function cUpdItems(dt) {
  for (const it of G.items) {
    it.life -= dt; it.vy += GRAV * dt; it.x = clamp(it.x + it.vx * dt, 0, G.level.w); const py = it.y; it.y += it.vy * dt;
    if (it.vy > 0) { const s = surfAt(it.x, py + 8); if (s && it.y + 8 >= s.y && py + 8 <= s.y + 6) { it.y = s.y - 8; it.vy = -it.vy * .35; if (Math.abs(it.vy) < 70) { it.vy = 0; it.on = true; } it.vx *= .6; } }
    if (it.y > H + 80) it.life = 0;
    const dx = (P.x + 14) - it.x, dy = (P.y + 24) - it.y, d = Math.hypot(dx, dy);
    if (it.on && d < 90 && d > 1 && it.k !== 'weapon' && it.life < 1e8) { it.x += dx / d * 320 * dt; it.y += dy / d * 120 * dt; it.vy = 0; }
    if (Math.abs(dx) < 26 && Math.abs(dy) < 50) {
      it.life = 0; const v = it.v; if (C && C.arc && C.arc.ch && it.k === C.arc.ch.k) C.arc.ch.got += it.k === 'coin' ? v : 1;
      switch (it.k) {
        case 'hp': P.hp = Math.min(P.maxhp, P.hp + v); break; case 'ammo': P.ammo += v; break; case 'torch': P.torch = Math.min(6, P.torch + v); break;
        case 'coin': P.coins += v; SFX.coin(); break; case 'shield': if (P.armorOn) P.shield = Math.min(armMax(), P.shield + v); break;
        case 'milk': P.milk = Math.min(3, P.milk + 1); break; case 'batt': P.batt = Math.min(100, P.batt + v); break;
        case 'piece': if (CAMP.armorSel && CAMP.armorSel !== 'ice') { CAMP.gear.iceOwn = Math.min(3, (CAMP.gear.iceOwn || 0) + 1); campSave(); showMsg('Pieza de hielo guardada: equípala en Equipamiento', 2.5); break; } if (P.aKind !== 'ice') { P.aKind = 'ice'; P.icePc = 0; P.shield = 0; } if (P.icePc < 3) { P.icePc++; CAMP.gear.iceOwn = Math.max(CAMP.gear.iceOwn || 0, P.icePc); P.shield = Math.min(100, P.shield + 34); P.armorOn = true; showMsg(['Casco', 'Torso', 'Extremidades'][P.icePc - 1] + ' de hielo ' + P.icePc + '/3' + (P.icePc === 3 ? ': ¡armadura completa, ya no resbalas!' : ''), 3); G.fx.push({ k: 'armorfx', t: .9, col: '160,225,255' }); G.shake = 4; } break;
        case 'gem': if (!P.capeOwn) { it.life = 1e9; it.on = false; it.vy = 0; continue; } P.cape = Math.min(100, P.cape + v); break;
        case 'dia': P.coins += 1000; G.diamonds++; SFX.coin(); break;
        case 'weapon': if (cReplayOwn(it.w)) break; if (!P.weapons.includes(it.w)) { P.weapons.push(it.w); if (!CAMP.gear.weapons.includes(it.w)) CAMP.gear.weapons.push(it.w); P.wi = P.weapons.length - 1; P.ammo = Math.max(P.ammo, 15); showMsg('¡Obtienes: ' + WEAP[it.w].n + '! (con 15 balas)', 3.5); SFX.buy(); } break;
      }
      if (it.k !== 'weapon') { const t = CITX[it.k]; floatText(P.x, P.y - 12, it.k === 'ammo' ? '+' + v + ' balas' : it.k === 'dia' ? '+1000 monedas' : t[0], t[1]); if (it.k !== 'coin') SFX.buy(); }
    }
  }
  pruneIn(G.items, i => i.life > 0);
}

/* ===== k3: jugador de campaña, tiendas, jefes y etapas ===== */
function cUpdPlayer(dt) {
  const L = G.level, T = C.theme; let surf = false;
  if (C.k === 'surf' && C.river && !C.hasBoard) {
    if (Math.abs(P.x + 14 - (C.river.x0 - 190)) < 40) { C.hasBoard = true; showMsg('¡Tabla recogida! Ahora puedes surfear', 3.5); SFX.coin && SFX.coin(); }
    else if (P.x + 14 > C.river.x0 - 6) { P.x = C.river.x0 - 22; P.vx = Math.min(P.vx, 0); if (!C.noBoardT || performance.now() - C.noBoardT > 2500) { C.noBoardT = performance.now(); showMsg('Necesitas la tabla: recógela antes de entrar', 2.5); } }
  }
  if (C.k === 'surf' && C.river && C.hasBoard) {
    surf = P.x + 14 > C.river.x0 && P.x + 14 < C.river.x1; P.laneT = 1; P.lane = 1; C.river.s.y = GY + 22;
    if (surf && !C.boardMsg) { C.boardMsg = 1; showMsg('¡Sobre la tabla! Un solo carril: salta los obstáculos (Espacio o ▲)', 4.5); }
  }
  C.board = surf; document.body.classList.toggle('board', surf || C.k === 'swim');
  P.inv = Math.max(0, P.inv - dt); P.slow = Math.max(0, P.slow - dt); P.fear = 0;
  P.atkT = Math.max(0, P.atkT - dt); P.atkCd = Math.max(0, P.atkCd - dt); P.fireCd = Math.max(0, P.fireCd - dt); P.rockCd = Math.max(0, P.rockCd - dt);
  P.torchFx = Math.max(0, P.torchFx - dt); P.shootT = Math.max(0, (P.shootT || 0) - dt); P.nomsg = Math.max(0, P.nomsg - dt);
  P.comboT = Math.max(0, P.comboT - dt); if (P.bcT > 0) { P.bcT -= dt; if (P.bcT <= 0) P.bc = 0; } P.dCd = Math.max(0, P.dCd - dt); P.torchLit = Math.max(0, P.torchLit - dt);
  P.blind = Math.max(0, P.blind - dt); P.petri = Math.max(0, P.petri - dt); P.terror = Math.max(0, P.terror - dt);
  if (P.cape > 0) P.slow = 0;
  if (P.poison > 0 || P.burn > 0) {
    P.dotT += dt; if (P.dotT >= 1) { P.dotT -= 1; if (P.poison > 0) cDot(Math.round(3 * D.eDmg), '#9be36b'); if (P.burn > 0 && G.mode === 'play') cDot(Math.round(4 * D.eDmg), '#ff9a3a'); }
    P.poison = Math.max(0, P.poison - dt); P.burn = Math.max(0, P.burn - dt);
    if (P.poison > 0 && P.milk > 0) { P.milk--; P.poison = 0; floatText(P.x, P.y - 30, 'Leche: veneno neutralizado', '#f4f4f4'); SFX.buy(); }
  }
  if (G.mode !== 'play') return;
  if (P.rocks < 20) { P.rockT = (P.rockT || 0) + dt; if (P.rockT >= 1.5) { P.rockT = 0; P.rocks++; } } else P.rockT = 0;
  if (C.tripping) { P.vx = 0; P.y += 230 * dt; P.face = 1; return; }
  if (P.cape > 0 && C.ice) P.cape = Math.max(0, P.cape - 1.2 * dt);
  if (P.shieldT > 0) { P.shieldT -= dt; if (P.shieldT <= 0) P.shieldHP = 0; }
  if (pressed.shield && P.shieldItems > 0 && P.shieldT <= 0) { P.shieldItems--; P.shieldT = 8; P.shieldHP = 40; floatText(P.x, P.y - 30, 'Escudo activo', '#9fd8ff'); SFX.buy(); }
  if (pressed.swap && P.weapons.length > 1) { P.wi = (P.wi + 1) % P.weapons.length; showMsg(WEAP[P.weapons[P.wi]].n, 1.2); SFX.buy(); }
  const camoNear = T !== 'forest' && P.lamp && P.stuck <= 0 && (G.enemies.some(e => e.type === 'camo' && e.hp > 0 && Math.abs(e.x - P.x) < 700) || !!(C && C.boss && C.boss.visT > 0));
  const lampCtx = !!(P.lamp && (T === 'forest' || camoNear));
  if (held.torch) P.fHold = (P.fHold || 0) + dt; else { if (lampCtx && P.fHold > 0 && P.fHold <= .25 && P.stuck <= 0 && P.petri <= 0) cTorch(); P.fHold = 0; }
  P.lampOn = !!(lampCtx && held.torch && P.fHold > .25 && P.batt > 0 && P.petri <= 0);
  if (P.lampOn) {
    P.batt = Math.max(0, P.batt - 13 * dt); const cx = P.x + 14, cy = P.y + 24;
    for (const e of G.enemies) if (e.hp > 0 && e.type !== 'kidnap') { const ex = e.x + e.w / 2; const dx = (ex - cx) * P.face; if (dx > 0 && dx < 420) { const fr = dx / 420, top = cy - 4 - 116 * fr - 4, bot = cy - 4 + 104 * fr + 4; if (e.y + e.h > top && e.y < bot) { e.blind = 1.4; e.dir = P.face; } } }
  }
  const dir = (held.right ? 1 : 0) - (held.left ? 1 : 0), base = P.vx;
  let move = P.stuck <= 0 && P.petri <= 0 && P.lift <= 0;
  if (P.stuck <= 0) P.stuckIce = false;
  if (P.stuck > 0) {
    P.stuck -= dt * .45;
    if (pressed.jump || pressed.atk || pressed.fire || pressed.rock) { P.stuck -= (P.stuckF || 1); webStruggle(); if (P.stuck <= 0) { P.stuck = 0; } }
    if (pressed.torch && !P.lampOn) cTorch();
    P.vx = 0;
  } else if (P.petri > 0) { P.vx = 0; }
  else {
    if (P.lift > 0) {
      P.lift -= dt; P.vx = 0; P.vy = 0; P.y -= 110 * dt; P.on = false;
      if ((P.char === 'p2' || capeSurf()) && pressed.jump) { P.lift = 0; P.umb = true; P.jumps = 2; if (P.liftBy) P.liftBy.frozen = 2; P.liftBy = null; floatText(P.x, P.y - 24, capeSurf() ? '¡Capa!' : '¡Paraguas!', '#e8c46a'); }
      if (pressed.atk && P.atkCd <= 0) cMelee(); if (pressed.fire || (held.fire && cIsStream())) cFireWeapon();
      if (P.lift <= 0) { P.liftBy = null; P.liftDrop = true; const sf = surfAt(P.x + P.w / 2, P.y + P.h); P.liftH = (sf ? sf.y : GY) - (P.y + P.h); } // altura de la que cae
    } else {
      if (dir) P.face = dir;
      if (P.energy <= 0) P.tired = true; else if (P.energy >= 40) P.tired = false;
      const running = !surf && held.run && dir && !P.tired && P.energy > 0 && (P.on || P.airRun); if (P.on) P.airRun = running; let sp = running ? 330 : 200;
      if (P.terror > 0) sp *= .5; if (P.slow > 0) sp *= .5;
      let tx = dir * sp;
      if (surf) { tx = 340 + dir * 90; if (P.terror > 0) tx *= .6; }
      const slide = C.ice && P.on && !(P.cape > 0) && !(P.aKind === 'ice' && P.icePc >= 3) && !surf;
      if (slide) { const ac = dir && Math.sign(tx) === Math.sign(P.vx || tx) ? 520 : (dir ? 420 : 170); P.vx += clamp(tx - P.vx, -ac * dt, ac * dt); }
      else if (!P.on && C.ice) P.vx += clamp(tx - P.vx, -700 * dt, 700 * dt);
      else P.vx = tx;
      if (running && P.on) P.energy = Math.max(0, P.energy - 38 * D.eMul * dt); else if (P.on) P.energy = Math.min(500, P.energy + 20 * dt);
      P.coy = P.on ? .12 : Math.max(0, (P.coy || 0) - dt); P.jbuf = pressed.jump ? .12 : Math.max(0, (P.jbuf || 0) - dt);
      if (C.k !== 'swim' && (pressed.jump || (P.jbuf > 0 && P.on))) {
        if (P.on || (P.coy > 0 && P.vy >= -20 && pressed.jump)) { P.vy = -620; P.jumps = 1; P.coy = 0; P.jbuf = 0; P.on = false; SFX.jump(); }
        else if (!pressed.jump) { /* salto en buffer: aún en el aire */ }
        else if (P.jumps < 2) { P.jumps = 2; P.vy = -560; P.energy = Math.max(0, P.energy - 35 * D.eMul); SFX.dj(); if (P.char === 'p2' || capeSurf()) P.umb = true; }
        else if ((P.char === 'p2' || capeSurf()) && !P.umb) P.umb = true;
      }
      if (P.umb) { if (P.on || !held.jump) P.umb = false; else if (P.vy > 70) P.vy = 70; }
      if (pressed.atk && (P.atkCd <= 0 || (P.char === 'p1' && P.comboT > 0 && P.comboN >= 1 && P.on))) cMelee();
      if (pressed.fire || (held.fire && cIsStream())) cFireWeapon(); if (pressed.rock) cShootRock();
      if (pressed.torch && !lampCtx) cTorch();
    }
  }
  if (P.lift > 0) return;
  if (P.dive === 1 && P.vy >= -30) { P.dive = 2; P.vy = 900; }
  if (P.dive > 0) P.inv = Math.max(P.inv, .12);
  const wind = (C.windV || 0) * (P.on ? 1 : .5); P.vx += wind;
  if (C.board && P.on) P.y = C.river.s.y - P.h; const wasOn = P.on; if (C.k === 'swim') cSwimMove(dt, L); else physics(P, dt); if (C.board && P.on) P.y = C.river.s.y - P.h; P.vx = (P.stuck > 0 || P.petri > 0) ? 0 : P.vx - wind;
  if (C.k === 'surf' && C.river) {
    const r1 = C.river.x1, cx = P.x + 14;
    if (!(cx > C.river.x0 && cx < r1) && P.vy >= 0 && P.y + P.h > GY + 2 && P.y + P.h < GY + 80) { P.y = GY - P.h; P.vy = 0; P.on = true; }
    if (cx > r1 + 30) C.rExit = true;
    if (C.rExit && cx < r1 + 16) { P.x = r1 + 2; if (P.vx < 0) P.vx = 0; P.y = Math.min(P.y, GY - P.h); }
  }
  if (P.on) {
    if (P.dive > 0) cSlam();
    if (P.liftDrop) { P.liftDrop = false; if (!P.umb) { if ((P.liftH || 0) > FALL_SAFE) cHurt(22 * D.eDmg, P.x, { still: true }); else floatText(P.x, P.y - 30, 'aterrizaje suave', '#cfe8ff'); } } // la caída solo daña si supera 3 saltos
    P.jumps = 0; P.umb = false;
    if (P.x > 10 && P.x < L.w - 40) { const s = surfAt(P.x + P.w / 2, P.y + P.h); if (s && s.k !== 'frag' && P.x > s.x + 22 && P.x + P.w < s.x + s.w - 22) { P.sx = P.x; P.sy = P.y; if (C.esc && s.k === 'safe') C.esc.last = s.x + 30; } }
  } else if (wasOn && !pressed.jump) P.jumps = Math.max(P.jumps, 1);
  if (P.y > H + 80 && !C.qte && !C.swimV) {
    if (C.esc) { C.qte = { need: 14, t: 6 }; P.vx = 0; P.vy = 0; showMsg('¡Agua helada! Arañas acuáticas: pulsa rápido', 3); }
    else { P.x = P.sx; P.y = P.sy; P.vx = 0; P.vy = 0; P.umb = false; cHurt(20, P.x, { force: true, still: true }); P.inv = 1.2; }
  }
  if (C.fire && C.fire.on && cProtected() && P.energy < 500 && C.fire.food > 0) { const g = Math.min(C.fire.food, 40 * dt); C.fire.food -= g; P.energy = Math.min(500, P.energy + g); }
}
function cSaveGear(final) {
  const g = CAMP.gear;
  g.coins = P.stripped ? P.base + P.coins : P.coins; for (const w of P.weapons) if (!g.weapons.includes(w)) g.weapons.push(w); g.activeWeapon = P.weapons[P.wi] || P.weapons[0] || 'pistol';
  g.activeArmor = P.armorOn && P.shield > 0 ? P.aKind : null;
  if (P.aKind === 'royal') { g.royal = true; g.royalShield = P.armorOn ? P.shield : 0; }
  if (P.sword === 'fire') g.sword = 'fire'; if (P.capeOwn) g.cape = true; if (P.lamp) g.lamp = true;
  if (P.aKind === 'ice' && P.icePc > 0) g.iceOwn = Math.max(g.iceOwn || 0, P.icePc); if (P.aKind === 'stone' && P.stoneN > 0) g.stoneOwn = Math.max(g.stoneOwn || 0, P.stoneN); if (P.aKind === 'iron' && P.armorOn && P.shield > 0) g.ironOwn = 1;
  if (P.aKind === 'ice') { g.icePc = P.icePc; g.iceSh = P.shield; } else if (P.aKind === 'stone') { g.stone = P.stoneN; g.stoneSh = P.shield; } else if (P.aKind === 'iron') g.iron = P.armorOn ? P.shield : 0;
  if (!P.stripped || final) { g.ammo = P.ammo; g.rocks = P.rocks; g.torch = P.torch; g.milk = P.milk; g.shieldItems = P.shieldItems; g.batt = P.batt; g.capeE = P.cape; }
  campSave();
}

/* --- Recogidas, tiendas, puntos de control --- */
function cUpdPickups() {
  for (const c of G.coins) if (!c.got && Math.abs(c.x - (P.x + 14)) < 24 && Math.abs(c.y - (P.y + 24)) < 40) { c.got = true; P.coins += 5; SFX.coin(); }
  if (!P.stuckWeb && P.stuck <= 0 && !(P.webGrace > 0)) for (const w of G.webs) if (hit(w, P)) {
    if (w.frost && P.torchLit > 0) { cWebBreak(G.webs.indexOf(w)); floatText(P.x, P.y - 20, 'telaraña helada fundida', '#ffb060'); break; }
    P.stuckWeb = w; P.stuck = w.frost ? 8 : 7; P.stuckF = 1; P.vx = 0; webStick(w); break;
  }
  if (P.stuckWeb && P.stuck <= 0) { const i = G.webs.indexOf(P.stuckWeb); if (i >= 0) cWebBreak(i); P.stuckWeb = null; P.inv = Math.max(P.inv, .5); }
  for (const c of C.checks) if (P.x > c && C.cp < c) { C.cp = c; showMsg('Punto guardado'); }
  for (const s of C.shops) {
    const near = Math.abs(P.x + 14 - s.x) < 55;
    if (near && !s.in) { s.in = true; cShop(s); } else if (!near && s.in && Math.abs(P.x + 14 - s.x) > 130) s.in = false;
  }
  if (C.ally && C.ally.free && !P.lamp && Math.abs(P.x - C.ally.x) < 90) { P.lamp = true; CAMP.gear.lamp = true; campSave(); showMsg('¡Rescatada! Mejora tu antorcha: toca F para la llama, mantén F para el haz de luz', 4); SFX.buy(); }
}
function cShop(s) {
  G.mode = 'shop'; const kind = s.kind, title = kind === 'post' ? 'Puesto de Mando' : kind === 'work' ? 'Taller mecánico' : 'Tienda';
  const build = () => {
    const c = P.coins, aCost = P.armorOn ? Math.min(Math.ceil(.8 * (armMax() - P.shield)), s.work ? 40 : 1e9) : 80, aFull = P.armorOn && P.shield >= armMax(); /* una sola opción de reparar: si hay taller, nunca cuesta más de 40 */
    const bt = (id, txt, ok) => `<button class="btn" id="${id}" ${ok ? '' : 'disabled'}>${txt}</button>`;
    let rows = '';
    if (kind === 'work') {
      rows = `<div class="row">${bt('w1', 'Reparar armadura · 40', P.armorOn && P.shield < (armMax()) && c >= 40)}${C.noRepair ? bt('w2', 'Restablecer materiales · 30', c >= 30) : ''}</div>
      <p style="font-size:12px">${C.noRepair ? 'Tu armadura llegó a 0: las arañas ya no sueltan materiales hasta que pases por aquí.' : 'Las arañas siguen soltando materiales de reparación.'}</p>`;
    } else {
      rows = `<div class="row">${CAMP.lvl === 'cueva0' && s !== C.shops[C.shops.length - 1] ? '' : bt('s1', (P.armorOn || P.aKind) ? 'Reparar armadura · ' + aCost : 'Comprar armadura (100) · 80', !aFull && c >= aCost)}${bt('s2', 'Botiquín +50 vida · 25', P.hp < P.maxhp && c >= 25)}${bt('s3', 'Antorcha +1 · 30', P.torch < 6 && c >= 30)}${bt('s8', 'Escudo (8 s) · 35', P.shieldItems < 3 && c >= 35)}${cVenomHere() ? bt('s9', 'Tarro de leche · 20', P.milk < 3 && c >= 20) : ''}</div>
      <div class="row">${bt('s4', 'Balas +5 · 10', c >= 10)}${bt('s5', 'Balas +15 · 30', c >= 30)}${bt('s6', 'Balas +30 · 60', c >= 60)}</div>`;
      if (s.work && C.noRepair) rows += `<div class="row">${bt('w2', 'Taller: restablecer materiales · 30', c >= 30)}</div><p style="font-size:12px">Tu armadura llegó a 0: las arañas ya no sueltan materiales hasta que lo restablezcas aquí.</p>`;
      if (s.cape) rows += `<div class="row">${bt('s10', P.capeOwn ? 'Capa de Lava: ya la tienes' : 'Capa de Lava · 150', !P.capeOwn && c >= 150)}</div><p style="font-size:12px">La Capa de Lava da inmunidad al hielo mientras tenga energía (${Math.round(P.cape)}/100). Recoge Gemas de Lava para alimentarla.</p>`;
    }
    openPanel(`<h2>${title}</h2><p>Monedas: <b style="color:var(--gold)">${c}</b> · Vida ${Math.round(P.hp)}/${P.maxhp} · Balas ${P.ammo}${CAMP.lvl === 'cueva0' ? '' : ' · Armadura ' + Math.round(P.shield) + '/' + armMax()} · Antorchas ${P.torch} · Escudos ${P.shieldItems} · Leche ${P.milk}</p>${rows}
      <div class="row"><button class="btn go" id="sx">Seguir</button></div>`);
    const buy = (id, cost, fn) => { const el = $(id); if (!el) return; el.onclick = () => { if (P.coins >= cost) { P.coins -= cost; fn(); SFX.buy(); build(); } }; };
    buy('s1', aCost, () => { if (!P.aKind || !P.armorOn || !(P.shield > 0)) P.aKind = 'iron'; P.armorOn = true; P.shield = armMax(); cSaveGear(); });
    buy('s2', 25, () => { P.hp = Math.min(P.maxhp, P.hp + 50); }); buy('s3', 30, () => { P.torch = Math.min(6, P.torch + 1); }); buy('s8', 35, () => { P.shieldItems++; }); buy('s9', 20, () => { P.milk++; });
    buy('s4', 10, () => { P.ammo += 5; }); buy('s5', 30, () => { P.ammo += 15; }); buy('s6', 60, () => { P.ammo += 30; });
    buy('s10', 150, () => { P.capeOwn = true; P.cape = 40; CAMP.gear.cape = true; campSave(); });
    buy('w1', 40, () => { P.shield = armMax(); }); buy('w2', 30, () => { C.noRepair = false; });
    $('sx').onclick = () => { closePanel(); G.mode = 'play'; };
  };
  build();
}

/* --- Jefes --- */
const BOSS = {
  snowq: { n: 'Araña Reina de Nieve', hp: 900, w: 210, h: 130, col: '#dfeefa', col2: '#8cb8d8', spd: 70, touch: 18, shot: 'snow', pat: ['leap', 'summon', 'blizzard', 'spit', 'leap', 'spit'], adds: ['gray', 'gray', 'duelist'], timed: 13 },
  celeste: { n: 'Araña Celeste', hp: 700, w: 160, h: 100, col: '#8fe0ff', col2: '#2f84c0', spd: 120, touch: 16, shot: 'shard', armor: .45, pat: ['charge', 'scream', 'summon', 'spit', 'leap', 'scream'], adds: ['soldier', 'normal'] },
  stonesp: { n: 'Araña de Piedra Invisible', hp: 650, w: 160, h: 100, col: '#8a8a94', col2: '#4a4a54', spd: 100, touch: 18, shot: 'acid', pat: ['roar', 'charge', 'summon', 'leap', 'roar', 'spit'], adds: ['stoneg', 'green'], invis: true },
  cryo: { n: 'Araña Criogénica Volcánica', hp: 800, w: 180, h: 110, col: '#d8653a', col2: '#6a1a10', spd: 80, touch: 20, shot: 'fire', pat: ['gaze', 'crater', 'summon', 'leap', 'spit', 'gaze', 'crater'], adds: ['lavasp', 'duelist'] },
  sandA: { n: 'Subjefe 1 · Centinela de Arena', hp: 260, w: 100, h: 60, col: '#dcb85c', col2: '#8a6a24', spd: 220, touch: 14, shot: 'acid', pat: ['charge', 'charge', 'leap', 'summon'], adds: ['sand'], chg: 1.1 },
  sandB: { n: 'Subjefe 2 · Saltadora Imperial', hp: 320, w: 110, h: 64, col: '#e0a04a', col2: '#8a4e1a', spd: 180, touch: 15, shot: 'acid', pat: ['leap', 'spit', 'summon', 'leap'], adds: ['sand', 'small'] },
  sandC: { n: 'Subjefe 3 · Escupidora de Casta', hp: 380, w: 120, h: 70, col: '#c9c04a', col2: '#6a6a1a', spd: 130, touch: 15, shot: 'acid', pat: ['spit', 'summon', 'spit', 'charge'], adds: ['sand', 'sand'] },
  sandD: { n: 'Subjefe 4 · General Acorazado', hp: 460, w: 140, h: 82, col: '#8d7a5a', col2: '#4a3d28', spd: 130, touch: 18, shot: 'acid', pat: ['charge', 'leap', 'summon', 'spit'], adds: ['sand', 'small'], shell: true, chg: .9 },
  empress: { n: 'Emperatriz Arácnida Multielemental', hp: 1500, w: 220, h: 120, col: '#c9a8f0', col2: '#241632', spd: 90, touch: 22, shot: 'snow', pat: ['icearea', 'vol', 'summon', 'ceil', 'trail', 'vol', 'ceil'], pat2: ['roll', 'vol', 'summon', 'roll', 'ceil', 'icearea', 'roll'], adds: ['gray', 'venom', 'lavasp', 'duelist'], timed: 11, shell: true, turn: 1 }
};
function cBox(b) { return { x: b.x - b.w / 2, y: GY - b.h - b.yo, w: b.w, h: b.h * (b.rolling ? .9 : 1) }; }
function cMakeBoss(key) {
  const d = BOSS[key], hs = D.hp / 1000, hp = d.hp * (key.startsWith('sand') ? D.eHp : hs);
  const b = { key, d, alive: true, x: P.x < 800 ? 1400 : 300, yo: 640, w: d.w, h: d.h, hp, max: hp, dir: -1, st: 'enter', t: 0, idx: 0, anim: 0, flash: 0, exposed: 0, reveal: 0, shellHits: 0, shellT: 0, turn: .5, vx: 0, vy: 0, phase: 1, sub: 0, dizzy: 0, atk: '', rolling: false, inv: 0, trailT: 0, done: false };
  b.dir = P.x + 14 < b.x ? -1 : 1; return b;
}
function cBossHurtP(dmg, srcX, o) { if (cProtected()) { cShAbsorb(dmg, srcX); return; } cHurt(dmg * D.eDmg, srcX, o); }
function cDmgBoss(b, d, o) {
  o = o || {}; if (!b.alive || b.st === 'enter' || b.st === 'dying' || b.rolling || (b.atk === 'ceil' && b.st === 'act' && b.yo > 20)) return false;
  const shell = b.d.shell && (b.key !== 'empress' || b.phase === 1) && b.exposed <= 0;
  if (shell && o.dir !== b.dir) {
    if (o.sword) { b.shellHits++; b.shellT = 3; floatText(b.x, GY - b.h - 14, 'coraza ' + b.shellHits + '/2', '#ffb060'); if (b.shellHits >= 2) { b.exposed = 5; b.shellHits = 0; showMsg('¡Coraza rota! Ataca ya', 2); G.shake = 10; } SFX.hit(); }
    else if (!b.blockT || b.blockT < G.t - .6) { b.blockT = G.t; floatText(b.x, GY - b.h - 14, '¡coraza! apunta a la cola', '#cfd8e8'); SFX.hit(); }
    return false;
  }
  if (b.d.armor) d *= b.d.armor; if (o.k === 'acid' && b.key === 'stonesp') { b.reveal = 4; d *= .4; }
  b.hp -= d; b.flash = .1; if (!o.stream) SFX.hit();
  if (b.hp <= 0) { b.hp = 0; cBossDie(b); return true; }
  if (b.key === 'widow' && b.phase === 1 && b.hp <= b.max * .5) { b.phase = 2; b.idx = 0; if (b.st === 'tele' || b.st === 'act') cEnd(b, 1.2, 1.2); G.shake = 14; SFX.roar(); showMsg('¡La Viuda se enfurece!', 2.4); }
  if (b.key === 'empress' && b.phase === 1 && b.hp <= b.max * .45) { b.phase = 2; b.idx = 0; b.shellHits = 0; G.shake = 12; SFX.roar(); showMsg('Salta sobre ella', 2.4); }
  return true;
}
function cBossRecoil(b) { if (b.st === 'dying' || b.st === 'enter' || b.rolling) return; b.st = 'rest'; b.t = 1.5; b.dizzy = 0; b.atk = ''; floatText(b.x, GY - b.h - 20, '¡Retrocede!', '#ffb060'); }
function cBossDie(b) { C.blizz = 0; C.blizzWind = 0; b.st = 'dying'; b.t = 2.6; b.rolling = false; G.projs = []; for (const e of G.enemies) if (e.hp > 0) e.hp = 0; C.haz.length = 0; SFX.roar(); G.shake = 12; showMsg('¡' + b.d.n + ' se desploma!', 2.5); }
const BINFO = {
  snowq: { sk: ['Salto expansivo que sacude la sala', 'Llama refuerzos de arañas grises', 'Ventiscas: reducen a la mitad la energía de la Capa de Lava y rompen el escudo de runas', 'Escupe nieve que ciega y ralentiza'], tip: 'Mantente sobre las runas protectoras cuando haya ventisca y dispara cuando baje al suelo.' },
  celeste: { sk: ['Embestida frontal', 'Gritos sónicos que te empujan hacia atrás', 'Esquirlas de cristal', 'Piel de diamante: recibe menos daño', 'Invoca Saltarriscos y Tejedoras que pelean por ella'], tip: 'Esquiva la embestida saltando; usa la escopeta de diamante cuando recuperes la distancia.' },
  stonesp: { sk: ['Camuflaje térmico: es casi invisible', 'Rugido que provoca Terror (te mueve a la mitad de velocidad)', 'Embestidas y saltos', 'Escupe ácido', 'Invoca Roqueras y Corazas Venenosas'], tip: 'Dispárale la Pistola de Ácido: revela su silueta verde durante 4 s. Escucha sus pisadas.' },
  cryo: { sk: ['Mirada petrificante: si la miras de frente quedas inmóvil', 'Crea cráteres de lava en el suelo', 'Saltos y bolas de fuego', 'Invoca Braseras y Duelistas de Brasa'], tip: 'Cuando brille su mirada, da la espalda o usa el escudo. Evita los cráteres.' },
  sandA: { sk: ['Embestidas muy rápidas', 'Salto sobre ti', 'Llama a una Corredora de Dunas'], tip: 'Salta justo cuando se enrojece el suelo.' },
  sandB: { sk: ['Saltos aplastantes', 'Escupe ácido', 'Invoca arañas de arena'], tip: 'Muévete: su salto cae donde estabas.' },
  sandC: { sk: ['Escupe ácido en ráfaga', 'Invoca arañas de arena', 'Embestida'], tip: 'Elimina primero a las invocadas.' },
  sandD: { sk: ['Caparazón blindado: solo la cola es vulnerable', 'Embestidas, saltos y ácido', 'Invoca arañas'], tip: 'Rodéala con un salto y golpea la cola. El palo no rompe la coraza.' },
  empress: { sk: ['Fase 1: caparazón impenetrable, solo la cola es vulnerable', 'Congelamiento en área', 'Doble descarga de proyectiles de nieve', 'Saltos aplastantes desde el techo y estelas de veneno', 'Fase 2: modo esfera, rueda a gran velocidad; si te atrapa, combo aéreo mortal', 'Invoca arañas de todos los elementos en ambas fases'], tip: 'Tarros de leche contra el veneno. La Espada de Fuego rompe la coraza en 2 golpes limpios.' }
};
function cBossCard(key) {
  const d = BOSS[key], i = BINFO[key]; if (!i) return; G.mode = 'intro'; hideMsg();
  openPanel(`<h2 style="color:#ff5a5a">${d.n}</h2><p style="font-size:12px;letter-spacing:.1em;text-transform:uppercase;color:var(--fire)">Habilidades</p><ul style="text-align:left;margin:6px 0 10px 18px;color:var(--ink);font-size:14px;line-height:1.5">${i.sk.map(t => '<li>' + t + '</li>').join('')}</ul>
    <p style="color:#ffd36a"><b>Consejo:</b> ${i.tip}</p><div class="row"><button class="btn go" id="bgo">¡A pelear!</button></div>`);
  $('bgo').onclick = () => { closePanel(); G.mode = 'play'; };
}
const STONE_PIECES = ['Casco', 'Peto', 'Guanteletes', 'Botas'];
function cReward(b) {
  const k = b.key, bx = b.x; C.tre = { x: clamp(bx, 140, C.w - 140), got: false };
  for (let i = 0; i < 6; i++) cDrop('coin', { x: bx, y: GY - 60, w: 0 }, 12 + (i % 3) * 4);
  cDrop('hp', { x: bx, y: GY - 60, w: 0 }, 40); cDrop('ammo', { x: bx, y: GY - 60, w: 0 }, 12);
  const rep = !!(CAMP.on && CAMP.done[CAMP.lvl] && !P.stripped);
  if (rep && (k.startsWith('sand') || k === 'stonesp')) { /* nivel ya superado: no se vuelve a dar ni a cambiar el equipo */ }
  else if (k.startsWith('sand')) { /* la pieza va al equipamiento; matar al jefe NUNCA sube ni recarga la barra de armadura */ const n = Math.min(4, Math.max(CAMP.gear.stoneOwn || 0, P.aKind === 'stone' ? P.stoneN : 0) + 1); CAMP.gear.stoneOwn = n; let eq = P.aKind === 'stone' && P.armorOn; if (eq) { P.stoneN = n; CAMP.gear.stone = Math.max(CAMP.gear.stone || 0, n); P.shield = Math.min(P.shield, armMax()); } else if ((!CAMP.armorSel || CAMP.armorSel === 'stone') && P.aKind !== 'royal') { P.aKind = 'stone'; P.stoneN = n; P.armorOn = true; P.shield = 25 * n; CAMP.gear.stone = n; CAMP.gear.stoneSh = P.shield; eq = true; } campSave(); showMsg((STONE_PIECES[n - 1]) + ' de piedra obtenido (' + n + '/4)' + (eq ? '' : ': equípala en Equipamiento'), 3.5); SFX.buy(); }
  else if (k === 'celeste') { cGrant('dia'); }
  else if (k === 'stonesp') { P.sword = 'fire'; CAMP.gear.sword = 'fire'; CAMP.gear.unbreak = true; showMsg('Espada de Fuego y Piedra inquebrantable: tu armadura de piedra ya no se rompe', 5); SFX.buy(); }
  else if (k === 'cryo') { cGrant('lava'); }
  else if (k === 'snowq') showMsg('¡La Reina de Nieve ha caído! La sala se desmorona…', 3.5);
  else if (k === 'oneguy') { C.treDia = 50; ogFinale(); }
  else if (k === 'widow') { C.treDia = 80; wdFinale(); }
  else if (k === 'empress') showMsg('¡La Emperatriz ha caído! El escenario explota: ¡huye en patineta!', 4);
}
function cReplayOwn(w) { return !!(CAMP.on && !P.stripped && CAMP.gear.weapons.includes(w)); } /* arma ya obtenida antes (aunque el nivel no esté terminado): no se da ni se cambia otra vez */
function cGrant(w) { if (cReplayOwn(w)) return; if (!P.weapons.includes(w)) P.weapons.push(w); if (!CAMP.gear.weapons.includes(w)) CAMP.gear.weapons.push(w); P.wi = P.weapons.indexOf(w); P.ammo = Math.max(P.ammo, 20); showMsg('¡Obtienes: ' + WEAP[w].n + '! (con 20 balas)', 4); SFX.buy(); campSave(); }
function cEnd(b, rest, dizzy) { b.st = 'rest'; b.t = rest; b.rolling = false; b.atk = ''; b.dizzy = dizzy || 0; b.yo = 0; b.vx = 0; }
function cBossShot(b, k, n, spread, spd, mul) {
  const dirP = Math.sign(P.x + 14 - b.x) || 1;
  for (let i = 0; i < n; i++) G.projs.push({ o: 'e', k, x: b.x + b.dir * b.w * .35, y: GY - b.h * .6 - b.yo, w: 14, h: 14, vx: dirP * spd, vy: -60 + (i - (n - 1) / 2) * spread, g: (k === 'acid' || k === 'fire') ? .35 : 0, dmg: 12, mul: mul || 1.6, life: 2.6, light: true });
}
function cSummon(b, n, cap) { cap = cap || 4; const ad = b.d.adds || ['small', 'small']; let alive = G.enemies.filter(e => e.hp > 0).length; for (let i = 0; i < n && alive < cap; i++, alive++) { b.sumI = (b.sumI || 0) + 1; let t = ad[(b.sumI + i) % ad.length]; if (t === 'healer' && G.enemies.some(q => q.hp > 0 && q.type === 'healer')) t = ad[(b.sumI + i + 1) % ad.length]; if (t === 'healer' && G.enemies.some(q => q.hp > 0 && q.type === 'healer')) t = 'metal'; const x = clamp(b.x + (i % 2 ? 1 : -1) * (b.w * .6 + i * 40), 40, C.w - 60); const e = cMkEnemy(t, x); e.home = x; G.enemies.push(e); } SFX.roar(); }
const ATK = {
  charge: { tele: .8, go(b) { b.vx = b.dir * 540 * (b.d.chg || 1) * D.eSpd; b.sub = 1.2; } },
  leap: { tele: .7, go(b) { b.vx = ((P.x + 14) - b.x) / .9; b.vy = 1; b.sub = 0; b.leapT = 0; } },
  spit: { tele: .6, go(b) { cBossShot(b, b.d.shot, b.phase === 2 ? 3 : 2, 70, 330); b.sub = .5; } },
  vol: { tele: .7, go(b) { cBossShot(b, 'snow', 2, 40, 360, 2); b.sub = .5; b.vol = 1; } },
  summon: { tele: 1, go(b) { cSummon(b, 2); b.sub = .4; } },
  scream: { tele: .9, go(b) { b.sub = 1.1; SFX.roar(); G.shake = 8; cBossHurtP(6, b.x, { still: true }); } },
  roar: { tele: .9, go(b) { b.sub = .8; SFX.roar(); G.shake = 8; if (!P.shieldT) { P.terror = 5; showMsg('¡Terror! Velocidad a la mitad', 2); } cBossHurtP(4, b.x, { still: true }); } },
  blizzard: { tele: 1, go(b) { b.sub = 6; C.blizz = 6; if (P.cape > 0) { P.cape *= .5; floatText(P.x, P.y - 30, 'Capa -50%', '#ffb060'); } cFireShrink(.45); if (C.fire && C.fire.on) cShAbsorb(30, P.x); showMsg('¡Ventisca! El escudo de runas se debilita', 3); SFX.roar(); } },
  gaze: { tele: 1.5, go(b) { b.sub = .6; const front = Math.sign(b.x - (P.x + 14)) === P.face; if (front && !(P.shieldT > 0)) { P.petri = 2; P.petriWeb = 0; floatText(P.x, P.y - 30, '¡Petrificado!', '#b8b8c8'); SFX.hurt(); G.flash = .3; } else floatText(P.x, P.y - 30, 'esquivado', '#9fe0ff'); } },
  crater: { tele: .8, go(b) { b.sub = .6; for (let i = 0; i < 3; i++) C.haz.push({ k: 'crater', x: clamp(P.x + 14 + (i - 1) * 150, 80, C.w - 80), w: 90, tele: 1 + i * .25, life: 5.5 + i * .25 }); SFX.boom(); } },
  icearea: { tele: 1, go(b) { C.haz.push({ k: 'ice', x: b.x, w: 520, tele: 1, life: 1.9 }); b.sub = 1.2; } },
  trail: { tele: .6, go(b) { b.sub = 2.4; b.trailT = 0; } },
  ceil: { tele: .5, go(b) { b.sub = 0; b.ph = 0; b.yo = 0; } },
  roll: { tele: .9, go(b) { b.rolling = true; b.sub = 0; b.rolls = 0; b.vx = (b.x < C.w / 2 ? 1 : -1) * 640 * D.eSpd; b.dir = Math.sign(b.vx); } }
};
function cBossAI(b, dt) {
  if (b.done) return;
  const px = P.x + 14, dx = px - b.x, dirP = Math.sign(dx) || 1, sp = D.eSpd * (b.phase === 2 ? 1.15 : 1);
  b.anim += dt * (b.st === 'act' && (b.atk === 'charge' || b.rolling) ? 14 : 6); b.flash = Math.max(0, b.flash - dt); b.exposed = Math.max(0, b.exposed - dt); b.reveal = Math.max(0, b.reveal - dt); b.dizzy = Math.max(0, b.dizzy - dt);
  b.shellT = Math.max(0, b.shellT - dt); if (b.shellT <= 0) b.shellHits = 0; b.t -= dt;
  const pat = (b.phase === 2 && b.d.pat2) ? b.d.pat2 : b.d.pat;
  if (b.st === 'enter') { b.vy += 1700 * dt; b.yo -= b.vy * dt; if (b.yo <= 0) { b.yo = 0; b.st = 'rest'; b.t = 1.3; G.shake = 16; SFX.boom(); G.fx.push({ k: 'shock', x: b.x, t: .6, r: 240 }); showMsg(b.d.n.toUpperCase(), 2.6); } return; }
  if (b.st === 'dying') {
    b.anim += dt * 10; G.shake = Math.max(G.shake, 4); if (b.t <= 0 && !b.done) { b.alive = false; b.done = true; G.fx.push({ k: 'gore', x: b.x, t: 1.6 }); SFX.boom(); G.shake = 16; cBossBlast(b); cReward(b); C.winT = 2.6; for (const e of G.enemies) if (e.hp > 0) { e.hp = 0; e.fall = 1; floatText(e.x, e.y - 8, 'x', '#fff'); } } return;
  }
  if (b.d.timed) {
    b.sumT = (b.sumT === undefined ? b.d.timed * .55 : b.sumT) - dt;
    if (b.sumT <= 0 && (b.st === 'rest' || b.st === 'act')) { b.sumT = b.d.timed * (b.phase === 2 ? .8 : 1); cSummon(b, 2, 5); G.fx.push({ k: 'shock', x: b.x, t: .5, r: 150 }); showMsg('¡Llama a sus arañas!', 2); }
  }
  const near = Math.abs(dx) < b.w * .55 + 14;
  if (b.st === 'rest') {
    if (!b.dizzy && dirP !== b.dir) { b.turn -= dt; if (b.turn <= 0) { b.dir = dirP; b.turn = b.d.turn || .8; } } else if (dirP === b.dir) b.turn = b.d.turn || .8;
    if (!b.dizzy && Math.abs(dx) > 170) b.x = clamp(b.x + b.dir * b.d.spd * .45 * sp * dt, 60, C.w - 60);
    if (b.t <= 0) { b.atk = pat[b.idx++ % pat.length]; b.st = 'tele'; b.t = ATK[b.atk].tele * (D.react || 1) / .8 * (b.phase === 2 ? .8 : 1); if (b.atk === 'charge' || b.atk === 'leap' || b.atk === 'roll') b.dir = dirP; b.tele0 = b.t; }
  } else if (b.st === 'tele') { if (b.t <= 0) { b.st = 'act'; ATK[b.atk].go(b); } }
  else if (b.st === 'act') {
    const a = b.atk;
    if (a === 'charge') { b.x += b.vx * dt; b.sub -= dt; if (b.x < 70 || b.x > C.w - 70) { b.x = clamp(b.x, 70, C.w - 70); G.shake = 10; SFX.boom(); cEnd(b, 1.8 * D.rest / 1.3, 1.8); } else if (b.sub <= 0) cEnd(b, 1.1 * D.rest / 1.3, .6); }
    else if (a === 'leap') { b.leapT += dt; const tt = b.leapT / .9; b.x = clamp(b.x + b.vx * dt, 60, C.w - 60); b.yo = Math.max(0, 4 * 190 * tt * (1 - tt)); if (tt >= 1) { b.yo = 0; G.shake = 11; SFX.boom(); G.fx.push({ k: 'shock', x: b.x, t: .6, r: 190 }); if (P.on && Math.abs(P.x + 14 - b.x) < 190 && P.y + P.h > GY - 40) cBossHurtP(18 + (b.phase - 1) * 4, b.x); cEnd(b, 1.2 * D.rest / 1.3, .5); } }
    else if (a === 'spit' || a === 'vol' || a === 'summon') { b.sub -= dt; if (a === 'vol' && b.vol === 1 && b.sub <= .2) { b.vol = 2; cBossShot(b, 'snow', 2, 40, 360, 2); } if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); }
    else if (a === 'scream') { b.sub -= dt; if (!cProtected()) P.x = clamp(P.x - dirP * 420 * dt, 0, C.w - P.w); if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); }
    else if (a === 'roar' || a === 'gaze' || a === 'crater') { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); }
    else if (a === 'icearea') { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); }
    else if (a === 'blizzard') { b.sub -= dt; C.blizzWind = -110; if (b.sub <= 0) { C.blizz = 0; C.blizzWind = 0; cEnd(b, 1 * D.rest / 1.3); } }
    else if (a === 'trail') { b.sub -= dt; b.trailT -= dt; b.x = clamp(b.x + b.dir * b.d.spd * 1.6 * sp * dt, 80, C.w - 80); if (b.x <= 80 || b.x >= C.w - 80) b.dir = -b.dir; if (b.trailT <= 0) { b.trailT = .35; C.haz.push({ k: 'poison', x: b.x, w: 80, tele: 0, life: 5 }); } if (b.sub <= 0) cEnd(b, 1.1 * D.rest / 1.3); }
    else if (a === 'ceil') {
      b.ph = b.ph || 0; b.sub += dt;
      if (b.ph === 0) { b.yo += 1500 * dt; if (b.yo >= 520) { b.yo = 520; b.ph = 1; b.sub = 0; } }
      else if (b.ph === 1) { b.x += clamp(px - b.x, -380 * dt, 380 * dt); b.shX = b.x; if (b.sub > 1.3) { b.ph = 2; b.sub = 0; } }
      else { b.yo -= 2400 * dt; if (b.yo <= 0) { b.yo = 0; G.shake = 16; SFX.boom(); G.fx.push({ k: 'shock', x: b.x, t: .6, r: 220 }); if (P.on && Math.abs(px - b.x) < 200) cBossHurtP(28, b.x); if (P.on && Math.abs(px - b.x) < 80) cBossHurtP(0, b.x); cEnd(b, 1.4 * D.rest / 1.3, 1.4); b.ph = 0; } }
    }
    else if (a === 'roll') {
      b.x += b.vx * dt; if (b.x < 80 || b.x > C.w - 80) { b.x = clamp(b.x, 80, C.w - 80); b.vx = -b.vx; b.rolls++; b.dir = Math.sign(b.vx); G.shake = 9; SFX.boom(); if (b.rolls >= 2) { cEnd(b, 2.6, 2.6); b.exposed = 2.6; showMsg('¡Mareada! Golpéala ahora', 2); } }
    }
    else if (ATK[a] && ATK[a].upd) ATK[a].upd(b, dt, dirP, px);
    if (b.rolling && !C.combo && hit(cBox(b), P) && P.inv <= 0 && !cProtected() && P.y + P.h > GY - 105) { C.combo = { n: 0, t: .3 }; P.vx = 0; P.vy = 0; P.lift = 0; showMsg('¡Te atrapa! Combo aéreo', 2); }
  }
  if (b.st === 'rest' || (b.st === 'act' && (b.atk === 'charge' || b.atk === 'trail'))) {
    if (!b.rolling && b.yo <= 0 && P.hp > 0 && P.inv <= 0 && hit(cBox(b), P) && !cProtected()) cBossHurtP(b.d.touch * (b.st === 'act' ? 1.2 : .7), b.x);
  }
  if (b.key === 'snowq' && C.blizz > 0) C.blizz = Math.max(0, C.blizz - dt);
}
function cFireShrink(f) { if (!C.fire) return; C.fire.shrink = Math.min(.7, (C.fire.shrink || 0) + f); }
function cUpdFire(dt) {
  const F = C.fire; if (F) { F.cd = Math.max(0, (F.cd || 0) - dt); F.flash = Math.max(0, (F.flash || 0) - dt); F.brk = Math.max(0, (F.brk || 0) - dt * 1.5); if (F.on === false && F.rech > 0) { F.rech -= dt; if (F.rech <= 0) { F.on = true; F.hp = 100; showMsg('Las runas se reactivaron', 2); } } } if (!F || !F.on) return; F.shrink = Math.max(0, (F.shrink || 0) - dt * .05);
  const mid = (1380 + 1560) / 2, half = 90 * (1 - (F.shrink || 0)); F.x1 = mid - half; F.x2 = mid + half;
  const s = G.level.surf.find(q => q.k === 'f'); if (s) { s.x = F.x1; s.w = F.x2 - F.x1; }
}
function cUpdHaz(dt) {
  for (const h of C.haz) {
    h.life -= dt; if (h.tele > 0) { h.tele -= dt; if (h.tele <= 0 && h.k === 'ice') { if (P.on && Math.abs(P.x + 14 - h.x) < h.w / 2 && !cProtected()) { P.stuck = 8; P.stuckF = .8; P.stuckWeb = null; P.slow = 3; floatText(P.x, P.y - 20, '¡Congelado!', '#9fe0ff'); cBossHurtP(10, h.x, { still: true }); } G.fx.push({ k: 'shock', x: h.x, t: .5, r: 260 }); } continue; }
    if (h.k === 'ice') continue;
    if (P.on && P.hp > 0 && Math.abs(P.x + 14 - h.x) < h.w / 2 && P.y + P.h >= GY - 6 && !cProtected()) {
      if (h.k === 'crater' && P.inv <= 0) { cHurt(8 * D.eDmg, h.x, { still: true, inv: .5 }); P.burn = 3; }
      if (h.k === 'poison') P.poison = Math.max(P.poison, 4);
      if (h.k === 'bolt' && h.tele <= 0 && !h.hit && P.inv <= 0) { h.hit = 1; cHurt(15 * D.eDmg, h.x, { still: true, inv: .5 }); }
    }
  }
  C.haz = C.haz.filter(h => h.life > 0); G.haz = C.haz;
}

/* --- Lógica por tipo de etapa --- */
function cSwimMove(dt, L) {
  if (P.stuck > 0 || P.petri > 0) { P.vx = 0; P.vy = 0; return; }
  const dx = (held.right ? 1 : 0) - (held.left ? 1 : 0), dy = (held.ldown ? 1 : 0) - ((held.jump || held.lup) ? 1 : 0), sp = (P.slow > 0 ? .5 : 1) * (P.terror > 0 ? .6 : 1);
  P.vx = dx * 215 * sp; P.vy = dy * 195 * sp + Math.sin(G.t * 2.2) * 14;
  P.x = clamp(P.x + P.vx * dt, 0, L.w - P.w); P.y = clamp(P.y + P.vy * dt, 40, C.floorY - P.h); P.on = false; P.jumps = 0; P.umb = false;
  if (dx) P.face = dx; if (Math.random() < dt * 5) G.fx.push({ k: 'bub', x: P.x + 14, y: P.y + 6, t: 1.2 });
}
function cUpdSwim(dt) {
  if (C.s.dive) { cUpdDive(dt); return; }
  const b = C.boardItem;
  if (!b.got && !C.done) {
    if (P.y < 52) C.oxy = Math.min(C.oxyMax, C.oxy + 9 * dt); else C.oxy -= dt;
    if (C.oxy <= 0) { C.oxy = 0; C.done = true; showMsg('¡Sin aire!', 1.5); cDie(); return; }
    if (C.oxy < 6 && Math.floor(G.t * 3) !== C.oxyBeep) { C.oxyBeep = Math.floor(G.t * 3); SFX.hit && C.oxy < 6 && SFX.step && SFX.step(.2); }
  }
  if (!b.got && Math.abs(P.x + 14 - b.x) < 36 && Math.abs(P.y + 24 - b.y) < 48) { b.got = true; C.hasBoard = true; showMsg('¡Encontraste la tabla! Sigue el camino', 3); SFX.buy && SFX.buy(); C.doneT = 1.5; }
  if (C.doneT > 0) { C.doneT -= dt; if (C.doneT <= 0 && !C.done) cNext(); }
  C.camY += (clamp(P.y + 24 - H * .55, 0, C.floorY + 70 - H) - C.camY) * Math.min(1, dt * 6);
  for (const e of G.enemies) if (e.type === 'aqua' && e.hp <= 0 && !e.paid) { e.paid = true; if (!b.got) { C.oxy = Math.min(C.oxyMax, C.oxy + 2); floatText(e.x, e.y - 10, '+2 s de aire', '#9be8ff'); for (let i = 0; i < 4; i++) G.fx.push({ k: 'bub', x: e.x + 17, y: e.y, t: 1.2 }); } }
  C.addT -= dt;
  if (C.addT <= 0 && !b.got) { C.addT = 2.4 / D.eSpd; if (G.enemies.filter(e => e.hp > 0 && e.type === 'aqua').length < 6) { const side = Math.random() < .5; const e = cMkEnemy('aqua', side ? -30 : C.w + 10, clamp(P.y + (Math.random() < .6 ? 160 + Math.random() * 200 : (Math.random() - .5) * 300), 100, C.floorY - 40)); G.enemies.push(e); } }
}
function cUpdDive(dt) {
  const b = C.boardItem; C.diveT += dt; C.camY += (clamp(P.y + 24 - H * .55, 0, C.floorY + 70 - H) - C.camY) * Math.min(1, dt * 6);
  for (const e of G.enemies) if (e.type === 'aqua' && e.hp <= 0 && !e.paid) { e.paid = true; C.kills++; C.bubs.push({ x: e.x + 17, y: e.y, got: false, t: 14 }); if (Math.random() < .05) { C.pearls.push({ x: e.x + 17, y: e.y, got: false, drop: true }); floatText(e.x, e.y - 24, '¡Perla!', '#fff'); } for (let i = 0; i < 4; i++) G.fx.push({ k: 'bub', x: e.x + 17, y: e.y, t: 1.2 }); }
  for (const q of C.bubs) { q.t -= dt; q.y -= 26 * dt; q.x += Math.sin(G.t * 2 + q.y * .02) * 10 * dt; if (!q.got && Math.abs(P.x + 14 - q.x) < 30 && Math.abs(P.y + 24 - q.y) < 40) { q.got = true; C.oxy = Math.min(C.oxyMax, C.oxy + 7); floatText(q.x, q.y - 10, '+7 s de aire', '#9be8ff'); SFX.coin && SFX.coin(); } }
  C.bubs = C.bubs.filter(q => !q.got && q.t > 0 && q.y > 0);
  C.addT -= dt;
  if (C.addT <= 0) { C.addT = (C.s.sp || 1.6) / D.eSpd; if (G.enemies.filter(e => e.hp > 0 && e.type === 'aqua').length < (C.s.cap || 8)) { const side = Math.random() < .5; const e = cMkEnemy('aqua', side ? -30 : C.w + 10, clamp(P.y + (Math.random() < .6 ? 120 + Math.random() * 220 : (Math.random() - .5) * 320), 100, C.floorY - 40)); G.enemies.push(e); } }
  const s = C.s, md = s.mode || 'meta'; let ok = false;
  for (const q of C.pearls) if (!q.got && Math.abs(P.x + 14 - q.x) < 34 && Math.abs(P.y + 24 - q.y) < 44) { q.got = true; C.nP++; if (md === 'pearl') floatText(q.x, q.y - 10, 'Perla ' + C.nP + '/' + s.n, '#fff'); else { C.oxy = Math.min(C.oxyMax, C.oxy + 5); floatText(q.x, q.y - 10, 'Perla +5 s de aire', '#fff'); } SFX.coin && SFX.coin(); }
  if (md === 'meta') ok = P.y < 90 && Math.abs(P.x + 14 - b.x) < 70;
  else if (md === 'kill') ok = C.kills >= s.n;
  else if (md === 'survive') ok = C.diveT >= s.n;
  else if (md === 'pearl') ok = C.nP >= s.n;
  if (!C.won && ok) { C.won = true; C.done = true; diveEnd(true); return; }
  if (!C.done) { if (P.y < 52) C.oxy = Math.min(C.oxyMax, C.oxy + 9 * dt); else C.oxy -= dt; if (C.oxy <= 0) { C.oxy = 0; C.done = true; showMsg('¡Sin aire!', 1.5); cDie(); } }
}
function cUpdStage(dt) {
  C.t += dt; const k = C.k;
  if (k === 'run') { if (P.x + P.w > C.gate) cNext(); if (C.zoneMsgs) for (const z of C.zoneMsgs) if (!z.shown && P.x > z.x) { z.shown = true; showMsg(z.msg, 4); } }
  else if (k === 'surf') cUpdSurf(dt);
  else if (k === 'swim') cUpdSwim(dt);
  else if (k === 'arcade') cUpdArcade(dt);
  else if (k === 'arena') cUpdArena(dt);
  else if (k === 'defense') cUpdDefense(dt);
  else if (k === 'waves') cUpdWaves(dt);
  else if (k === 'escape') cUpdEscape(dt);
}
function cUpdArena(dt) {
  C.intro += dt; cUpdFire(dt);
  if (!C.spawned && C.intro > 1.4) { C.spawned = true; C.boss = cMakeBoss(C.key); $('bossname').textContent = BOSS[C.key].n; }
  const b = C.boss;
  if (C.combo) cUpdCombo(dt);
  else if (b) cBossAI(b, dt);
  if (b && b.done && !b.rewarded) { b.rewarded = true; C.winT = C.tre ? 9 : 2.8; }
  if (C.tre && !C.tre.got && Math.abs(C.tre.x - (P.x + 14)) < 46) { C.tre.got = true; const dd = C.treDia || 3; if (!C.treDia) P.coins += 150; CAMP.dia += dd; campSave(); SFX.coin(); G.flash = .15; floatText(C.tre.x, GY - 60, C.treDia ? '¡Cofre del último rival! +' + dd + ' ◆' : '¡Tesoro del jefe! +150 · +3 ◆', '#ffd36a'); C.winT = Math.min(C.winT, 1.6); }
  if (b && b.done && (C.winT -= dt) <= 0 && !C.done) {
    C.done = true; const L = LVL[CAMP.lvl], s = L.stages[CAMP.si];
    if (s.gauntlet) { CAMP.gi = (CAMP.gi || 0) + 1; if (CAMP.gi < s.gauntlet.length) { cSaveGear(); cStage(CAMP.si); showMsg('Siguiente subjefe', 2.5); return; } CAMP.gi = 0; }
    cNext();
  }
}
function cUpdCombo(dt) {
  const cb = C.combo, b = C.boss; P.vx = 0; P.vy = 0; P.y = Math.max(P.y - 160 * dt, GY - 200); P.x = b.x - 14 + Math.sin(C.t * 20) * 8; cb.t -= dt;
  if (cb.t <= 0) { cb.t = .38; cb.n++; cHurt(22 * D.eDmg, b.x, { force: true, still: true }); G.shake = 9; if (cb.n >= 4) { C.combo = null; b.rolling = false; cEnd(b, 1.5, 1.5); b.exposed = 1.5; P.vy = 260; P.inv = 1; } }
}
function cUpdSurf(dt) {
  for (const o of C.obs) {
    const ox = o.x, near = Math.abs(P.x + 14 - ox), B = GY + 8 + o.lane * 14, sl = Math.abs((P.lane === undefined ? 1 : P.lane) - o.lane) < .6;
    if (o.k === 'rock') { const r = { x: ox - o.w / 2, y: B - o.h, w: o.w, h: o.h }; if (sl && P.inv <= 0 && hit(r, P)) cHurt(16 * D.eDmg, ox, { still: false, soft: true }); }
    else if (o.k === 'geyser') { const ph = ((C.t + o.ph) % 3); o.on = ph < 1.1; o.hh = o.on ? o.h * Math.sin(ph / 1.1 * Math.PI) : 0; if (sl && o.on && P.inv <= 0 && Math.abs(P.x + 14 - ox) < o.w / 2 + 8 && P.y + P.h > B - o.hh) cHurt(14 * D.eDmg, ox, { soft: true }); }
    else if (o.k === 'egg') { if (!o.boom && !o.gone && sl && hit({ x: ox - o.w / 2, y: B - o.h, w: o.w, h: o.h }, P)) { o.boom = .01; o.touched = 1; } if (o.boom > 0 && !o.gone) { o.boom += dt; if (o.boom > .22) { o.gone = true; G.fx.push({ k: 'shock', x: ox, t: .5, r: 130 }); SFX.boom(); G.shake = 8; if (Math.abs(P.x + 14 - ox) < 125 && Math.abs((P.lane === undefined ? 1 : P.lane) - o.lane) < 1.1 && P.y + P.h > B - 110) cHurt(20 * D.eDmg, ox, { soft: true }); } } }
  }
  if (C.s.escape && C.t % 1.4 < dt) G.fx.push({ k: 'debris', x: P.x + 500 + Math.random() * 300, t: 1.2 });
  if (C.bacheX && !C.tripping && !C.done) {
    const dx = P.x + 14 - C.bacheX;
    if (dx > -520 && dx < -480 && !C.bacheHint) { C.bacheHint = 1; showMsg('¡Remolino adelante! SALTA con Espacio para esquivarlo', 3); }
    if (dx > 80) { C.bacheX = 0; C.gate = C.w - 140; C.bacheOK = true; showMsg('¡Esquivaste el remolino!', 2.5); floatText(P.x, P.y - 30, '¡Esquivado!', '#9fe8ff'); }
  }
  if (C.bacheX && !C.tripping && !C.done && Math.abs(P.x + 14 - C.bacheX) < 55 && P.y + P.h > GY - 12) { C.tripping = true; C.tripT = 1.5; P.vx = 0; P.inv = 3; showMsg('¡Tropiezas con un bache y caes al agua!', 2.5); SFX.boom && SFX.boom(); G.shake = 10; G.fx.push({ k: 'shock', x: P.x + 14, t: .5, r: 90 }); }
  if (C.tripping) { C.tripT -= dt; if (C.tripT <= 0 && !C.done) cNext(); }
  if (P.x + P.w > C.gate) cNext();
}
function cUpdDefense(dt) {
  C.girlY = 345; cUpdFire(dt);
  const g = C.girl; C.spawnT = (C.spawnT === undefined ? 2 : C.spawnT) - dt; C.sk = C.sk || 0;
  if (C.spawnT <= 0 && C.sk < C.total) { C.spawnT = 4.2 - (diffKey === 'normal' ? 0 : .6); C.sk++; const e = cMkEnemy('kidnap', clamp(g.x + rnd(-110, 110), 1300, 1640), -30); e.vy0 = 62 + C.sk * 3; e.state = 'down'; G.enemies.push(e); showMsg('¡Secuestradora! Apunta el cono hacia ella', 2.6); }
  C.addT = (C.addT === undefined ? 8 : C.addT) - dt; if (C.addT <= 0) { C.addT = 9; if (G.enemies.filter(e => e.hp > 0 && e.type !== 'kidnap').length < 2) { const e = cMkEnemy(Math.random() < .5 ? 'small' : 'normal', 120 + Math.random() * 300); G.enemies.push(e); } }
  for (const e of G.enemies) if (e.type === 'kidnap' && e.state === 'carry' && e.y < -40) e.hp = 0;
  if (g.hp <= 0 && !C.failed) { C.failed = true; G.mode = 'dead'; openPanel('<h2>La chica fue raptada</h2><p>Las secuestradoras se la llevaron. Inténtalo de nuevo.</p><div class="row"><button class="btn go" id="rt">Reintentar</button></div>'); $('rt').onclick = () => { closePanel(); cStage(CAMP.si, true); G.mode = 'play'; }; return; }
  if (C.sk >= C.total && !G.enemies.some(e => e.hp > 0 && e.type === 'kidnap') && !C.done) { C.done = true; showMsg('¡La zona está a salvo!', 3); setTimeout(() => { if (G.mode === 'play' && CAMP.on) cNext(); }, 2200); }
}
function cUpdWaves(dt) {
  const alive = G.enemies.filter(e => e.hp > 0).length;
  if (C.waiting) {
    C.wt -= dt; if (C.wt <= 0) {
      C.waiting = false; C.wave++; const n = 4 + C.wave * 2 + (D.eHp > 1 ? 2 : 0), pool = ['venom', 'lavasp', 'flyer', 'duelist', 'stoneg', 'sand'];
      for (let i = 0; i < n; i++) { const h = C.holes[i % C.holes.length], t = pool[(i + C.wave) % pool.length], e = cMkEnemy(t, h); e.home = h; e.y = GY - e.h; if (t === 'flyer') e.y = 220; G.enemies.push(e); G.fx.push({ k: 'shock', x: h, t: .4, r: 60 }); }
      showMsg('Oleada ' + C.wave + ' de ' + C.waveTotal, 2.4); SFX.roar();
    }
  }
  else if (alive === 0 && !C.done) { if (C.wave >= C.waveTotal) { C.done = true; showMsg('¡Oleadas superadas!', 2.5); setTimeout(() => { if (G.mode === 'play' && CAMP.on) cNext(); }, 1800); } else { C.waiting = true; C.wt = 3; P.hp = Math.min(P.maxhp, P.hp + 15); } }
}
function cUpdEscape(dt) {
  const E = C.esc; E.spd = 215 + Math.min(90, C.t * 3);
  if (C.qte) {
    const q = C.qte; q.t -= dt; P.vx = 0; P.vy = 0; P.y = H - 40;
    if (pressed.jump || pressed.atk || pressed.fire || pressed.rock) { q.need--; SFX.swing(); }
    if (q.need <= 0) { C.qte = null; P.x = E.last; P.y = GY - 70; P.inv = 1.5; E.line = Math.min(E.line, P.x - 380); floatText(P.x, P.y - 20, '¡Te zafaste!', '#9fe0ff'); }
    else if (q.t <= 0) { C.qte = null; cHurt(35 * D.eDmg, P.x, { force: true, still: true }); P.x = E.last; P.y = GY - 70; P.inv = 1.5; E.line = Math.min(E.line, P.x - 380); }
    return;
  }
  if (C.exitT !== undefined) { C.exitT -= dt; G.shake = 10; if (C.exitT <= 0) { C.exitT = undefined; cNext(); } return; }
  const prox = 1 - clamp((P.x - E.line) / 800, 0, 1); G.shake = Math.max(G.shake, 1.5 + 5 * prox);
  E.ic = E.ic || []; E.icT = (E.icT === undefined ? 1.5 : E.icT) - dt;
  if (E.icT <= 0 && P.x < C.gate - 300) { E.icT = 1.5 + Math.random() * .8; E.ic.push({ x: P.x + 140 + Math.random() * 260, t: .9, y: -50 }); }
  for (let i = E.ic.length - 1; i >= 0; i--) {
    const c = E.ic[i]; if (c.t > 0) { c.t -= dt; continue; } c.y += 760 * dt;
    if (c.y > GY - 6) { G.fx.push({ k: 'debris', x: c.x, t: .6 }); SFX.step && SFX.step(.7); E.ic.splice(i, 1); continue; }
    if (P.hp > 0 && P.inv <= 0 && Math.abs(P.x + 14 - c.x) < 20 && P.y < c.y && P.y + P.h > c.y - 46) { cHurt(14 * D.eDmg, c.x, { still: false, inv: .8 }); E.ic.splice(i, 1); }
  }
  E.line += E.spd * dt * (P.x - E.line > 700 ? .6 : 1);
  if (P.x + 14 < E.line && P.hp > 0) { P.hp = 0; floatText(P.x, P.y, '¡Te alcanzó el derrumbe!', '#ff7a5a'); die(); return; }
  for (let i = G.level.surf.length - 1; i >= 0; i--) {
    const b = G.level.surf[i];
    if (b.k === 'frag') { if (b.fall < 0 && b.fall > -1.5 && P.on && P.x + 14 > b.x && P.x + 14 < b.x + b.w && P.y + P.h >= GY - 2) { b.fall = .6; SFX.step(.8); } if (b.fall > 0) { b.fall -= dt; if (b.fall <= 0) { G.level.surf.splice(i, 1); G.fx.push({ k: 'debris', x: b.x + b.w / 2, t: 1 }); } } }
    else if (b.x + b.w < E.line - 200 && b.k !== 'safe0') b.crumb = true;
  }
  if (P.x + P.w > C.gate && C.exitT === undefined) { const dg = 15; CAMP.dia += dg; campSave(); C.exitT = 1.8; E.line = Math.max(E.line, P.x - 500); G.fx.push({ k: 'shock', x: E.line, t: .55, r: 400 }); G.flash = .5; SFX.boom && SFX.boom(); showMsg('¡Te salvaste! La sala explota a tus espaldas · +' + dg + ' ◆', 3); floatText(P.x, P.y - 30, '+' + dg + ' ◆', '#9fe8ff'); }
}
function cNext() {
  C.done = true; const L = LVL[CAMP.lvl], skip = C.skipSwim || (C.k === 'surf' && C.bacheOK && L.stages[CAMP.si + 1] && L.stages[CAMP.si + 1].k === 'swim') ? 1 : 0, ni = CAMP.si + 1 + skip, ns = L.stages[ni], cur = C.k;
  if (!ns) { cLevelEnd(); return; }
  if (cur === 'swim' && L.stages[CAMP.si - 1] && L.stages[CAMP.si - 1].k === 'surf' && L.stages[CAMP.si - 1].bache) {
    const pi = CAMP.si - 1, ps = L.stages[pi], px = ps.len - 650 + 170; cSaveGear(); const hp = P.hp;
    cStage(pi, false, { px: 320, cam: px - 320, vx: 0 }); P.x = px; P.sx = px; G.cam = Math.max(0, px - 320); P.hp = Math.min(P.maxhp, hp + 25); P.inv = 2;
    C.hasBoard = true; C.bacheX = 0; C.gate = C.w - 140; C.skipSwim = true; C.boardMsg = 1; G.enemies = G.enemies.filter(e => e.x > px + 200); C.obs = C.obs.filter(o => o.x > px);
    showMsg('¡De vuelta en la tabla! Sigue el camino hasta la salida', 3.5); return;
  }
  cSaveGear(); const hp = P.hp;
  if ((cur === 'arena' || cur === 'waves') && ns.k === 'run' && ns.camp) { cExtend(ni); P.hp = Math.min(P.maxhp, hp + 25); showMsg('Sigue avanzando: más arañas, una tienda y luego el siguiente jefe', 4.5); return; }
  if (cur === 'run' && ns.k === 'arena') { const px = P.x, cam = G.cam, vx = P.vx; cStage(ni, false, { px: 320, cam: cam - (px - 320), vx }); P.hp = Math.min(P.maxhp, hp + 25); return; }
  cStage(ni); P.hp = Math.min(P.maxhp, hp + 25); cStageIntroMsg();
}
function fmtS(s) { return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }
function cLevelEnd() {
  G.mode = 'result'; hideMsg(); $('bossrow').style.display = 'none'; const id = CAMP.lvl, meta = LV.find(l => l.id === id); CAMP.done[id] = true; cSaveGear(true);
  const final = id === 'ciudad';
  if (final) { CAMP.tree = true; campSave(); openCredits(); return; }
  campSave();
  const unl = LV.filter(l => l.req.includes(id) && l.req.every(r => CAMP.done[r])).map(l => l.n);
  openPanel(`<h2>Nivel completado</h2><p>${meta.n}</p>
    <table class="res"><tr><td>Tiempo</td><td>${fmtS(G.time)}</td></tr><tr><td>Daño recibido</td><td>${G.dmg}</td></tr><tr><td>Monedas</td><td>${P.coins}</td></tr><tr><td>Dificultad</td><td>${D.label}</td></tr></table>
    ${unl.length ? '<p>Nivel desbloqueado: <b>' + unl.join(', ') + '</b></p>' : (id === 'hielo' || id === 'desierto') ? '<p>Falta completar la otra ruta para reencontrarte con tu amigo.</p>' : ''}
    <div class="row"><button class="btn go" id="lv">Árbol de niveles</button></div>`);
  $('lv').onclick = () => { closePanel(); openTree(); };
}
function openCredits() {
  openPanel(`<h2>Victoria</h2><p>Tras derrotar a la Emperatriz Arácnida, el escenario entero se estremece y se derrumba. Entre el polvo recuperas los diamantes y encuentras a salvo a tu compañero.</p>
    <p>Ambos amigos se reencuentran. Pero en ese momento a tu amigo le empieza a doler la cabeza: un grito, un estallido de poder y su cuerpo cambia de apariencia ante tus ojos…</p>
    <p style="font-family:var(--display);font-size:26px;color:var(--gold);margin:14px 0">Gracias por jugar a nuestro juego</p>
    <div style="border-top:1px solid #2a2338;border-bottom:1px solid #2a2338;padding:8px 0;font-size:13px;color:var(--dim);line-height:1.7">
    <b style="color:var(--ink)">Créditos</b><br>Diseño de juego y narrativa<br>Programación<br>Arte, animación y sonido sintetizado<br>Pruebas de juego<br>Institución: MZP<br>Agradecimientos especiales a todos los jugadores</div>
    ${CAMP.done.secreto ? '' : '<p style="font-size:12px;color:#ff8a7a">Una sección roja ha aparecido arriba en el árbol: un nivel secreto te espera…</p>'}
    <p style="font-size:12px">¡Todos los niveles están ahora abiertos, incluido el primero! Elige cualquier nivel con cualquier personaje y conserva tu arsenal y armaduras.</p>
    <div class="row"><button class="btn go" id="cr">Árbol de niveles</button></div>`);
  $('cr').onclick = () => { closePanel(); openTree(); };
}

function capeSurf() { return P.char === 'p1' && typeof C !== 'undefined' && C && C.k === 'surf'; }

function armMax() { return P.aKind === 'royal' ? 300 : P.aKind === 'stone' ? 25 * P.stoneN : 100; }

/* ===== k4: dibujado de biomas, HUD y bucle de campaña ===== */
{ const _op = openPanel, _cp = closePanel; openPanel = function (h) { _op(h); document.body.classList.toggle('menu', h.indexOf('class="tree"') >= 0 || h.indexOf('class="chars"') >= 0); }; closePanel = function () { document.body.classList.remove('menu'); _cp(); }; }
KEYMAP.r = 'swap'; KEYMAP.R = 'swap';
addEventListener('wheel', e => { if (CAMP.on && G.mode === 'play') { pressed.swap = true; e.preventDefault(); } }, { passive: false });
const TH = {
  ice: { sky: ['#12283f', '#6aa0c8'], far: '#2a5373', near: '#3c7494', gnd: '#d3e8f3', gnd2: '#8fb9d4', snow: 1, shape: 'mount' },
  tundra: { sky: ['#0a1628', '#3a6a98'], far: '#1d3d5c', near: '#2d5a80', gnd: '#dbe9f2', gnd2: '#9bbdd4', snow: 1, aurora: 1, shape: 'mount' },
  sand: { sky: ['#241006', '#7a4a1c'], far: '#4a2a10', near: '#6a3c18', gnd: '#cba058', gnd2: '#8a6a30', shape: 'cols' },
  forest: { sky: ['#06130b', '#1f4a2a'], far: '#0d2816', near: '#15401f', gnd: '#35652f', gnd2: '#1d3d1c', shape: 'trees' },
  lava: { sky: ['#1a0606', '#8a2a10'], far: '#3a0e0a', near: '#5c1a10', gnd: '#5a4646', gnd2: '#2a2020', lava: 1, shape: 'domes' },
  cave: { sky: ['#0e0806', '#3a2418'], far: '#201210', near: '#33201a', gnd: '#5a4636', gnd2: '#2a2018', shape: 'cols' },
  acid: { sky: ['#0a1806', '#4f7d1c'], far: '#15300a', near: '#245012', gnd: '#42602d', gnd2: '#1f3016', lava: 1, shape: 'trees' },
  city: { sky: ['#10051a', '#7a1f40'], far: '#2a0f32', near: '#431648', gnd: '#46344c', gnd2: '#241a2c', lava: 1, shape: 'towers' }
};
function cDrawBG() {
  const th = TH[C.theme] || TH.ice; if (!th._g) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]); th._g = g; } ctx.fillStyle = th._g; ctx.fillRect(0, 0, W, H);
  if (th.aurora) { for (let i = 0; i < 3; i++) { const ag = ctx.createLinearGradient(0, 40, 0, 200); ag.addColorStop(0, 'rgba(90,255,190,0)'); ag.addColorStop(.5, 'rgba(90,255,190,' + (.12 + .05 * Math.sin(G.t + i)) + ')'); ag.addColorStop(1, 'rgba(90,160,255,0)'); ctx.fillStyle = ag; ctx.beginPath(); ctx.moveTo(0, 90 + i * 25); for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 90 + i * 25 + Math.sin(x * .01 + G.t * .6 + i) * 24); ctx.lineTo(W, 220); ctx.lineTo(0, 220); ctx.fill(); } }
  for (let layer = 0; layer < 2; layer++) {
    const par = layer ? .5 : .25, step = layer ? 150 : 220; ctx.fillStyle = layer ? th.near : th.far;
    const off = G.cam * par, i0 = Math.floor(off / step) - 1;
    for (let i = i0; i < i0 + W / step + 3; i++) {
      const x = i * step - off, r = ((i * 2654435761) >>> 0) % 1000 / 1000, hh = 90 + r * (layer ? 150 : 190), by = GY + 10;
      if (th.shape === 'mount') { ctx.beginPath(); ctx.moveTo(x - step * .7, by); ctx.lineTo(x, by - hh); ctx.lineTo(x + step * .7, by); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(x - 18, by - hh + 34); ctx.lineTo(x, by - hh); ctx.lineTo(x + 18, by - hh + 34); ctx.fill(); ctx.fillStyle = layer ? th.near : th.far; }
      else if (th.shape === 'cols') { ctx.fillRect(x - 16, by - hh - 40, 32, hh + 40); ctx.fillRect(x - 24, by - hh - 48, 48, 12); ctx.fillRect(x - 24, 0, 48, 36 + r * 40); }
      else if (th.shape === 'trees') { ctx.fillRect(x - 7, by - hh - 30, 14, hh + 30); ctx.beginPath(); ctx.arc(x, by - hh - 36, 42 + r * 20, 0, 7); ctx.arc(x + 26, by - hh - 14, 30, 0, 7); ctx.arc(x - 26, by - hh - 12, 32, 0, 7); ctx.fill(); }
      else if (th.shape === 'domes') { ctx.fillRect(x - 38, by - hh * .6, 76, hh * .6); ctx.beginPath(); ctx.arc(x, by - hh * .6, 38, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 2, by - hh * .6 - 54, 4, 20); ctx.fillStyle = 'rgba(255,140,60,.25)'; ctx.fillRect(x - 6, by - hh * .5, 12, 24); ctx.fillStyle = layer ? th.near : th.far; }
      else { ctx.fillRect(x - 22, by - hh - 60, 44, hh + 60); ctx.beginPath(); ctx.moveTo(x - 22, by - hh - 60); ctx.lineTo(x, by - hh - 100); ctx.lineTo(x + 22, by - hh - 60); ctx.fill(); ctx.fillStyle = 'rgba(255,120,80,.3)'; for (let k = 0; k < 4; k++) ctx.fillRect(x - 8 + (k % 2) * 10, by - hh - 40 + k * 30, 5, 8); ctx.fillStyle = layer ? th.near : th.far; }
    }
  }
  if (th.snow) { ctx.fillStyle = 'rgba(255,255,255,.7)'; const n = C.blizz > 0 ? 130 : 45; for (let i = 0; i < n; i++) { const x = ((i * 193 + G.t * (C.blizz > 0 ? 520 : 40) * (i % 3 + 1) * .5 - G.cam * .3) % (W + 40) + W + 40) % (W + 40), y = (i * 71 + G.t * 70 * (1 + i % 3)) % H; ctx.fillRect(x, y, 2, 2); } }
  if (C.theme === 'lava' || C.theme === 'city') { ctx.fillStyle = 'rgba(255,120,40,.5)'; for (let i = 0; i < 24; i++) { const x = ((i * 211 - G.t * 10 - G.cam * .4) % W + W) % W, y = H - ((i * 53 + G.t * 40) % 300); ctx.fillRect(x, y, 2, 2); } }
}
function cDrawRiver(s, x) {
  const acid = C.theme === 'acid', lava = C.theme === 'lava', top = GY + 4, x0 = Math.max(0, x), x1 = Math.min(W, x + s.w); if (x1 <= x0) return;
  const g = ctx.createLinearGradient(0, top, 0, H); if (acid) { g.addColorStop(0, '#d6ff5a'); g.addColorStop(.25, '#7ad020'); g.addColorStop(1, '#1c4a06'); } else if (lava) { g.addColorStop(0, '#ffb030'); g.addColorStop(.25, '#ff6a1c'); g.addColorStop(1, '#7a1406'); } else { g.addColorStop(0, '#6ec6ff'); g.addColorStop(.25, '#2a7ad0'); g.addColorStop(1, '#0c2850'); }
  ctx.fillStyle = g; ctx.fillRect(x0, top, x1 - x0, H - top); ctx.fillStyle = acid ? 'rgba(240,255,170,.9)' : lava ? 'rgba(255,245,170,.9)' : 'rgba(235,248,255,.9)'; ctx.fillRect(x0, top, x1 - x0, 3);
  // un solo carril: corriente continua con olas a distintas profundidades (sin líneas divisorias)
  const glow = ctx.createLinearGradient(0, GY + 8, 0, GY + 40); glow.addColorStop(0, 'rgba(255,255,255,0)'); glow.addColorStop(.5, acid ? 'rgba(230,255,140,.16)' : lava ? 'rgba(255,235,150,.16)' : 'rgba(235,248,255,.16)'); glow.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = glow; ctx.fillRect(x0, GY + 8, x1 - x0, 32);
  for (let r = 0; r < 5; r++) {
    const yy = GY + 10 + r * 9, sp = 70 + r * 38, len = 22 + r * 10, gap = 150 + r * 20;
    ctx.fillStyle = (acid ? 'rgba(220,255,120,' : lava ? 'rgba(255,240,150,' : 'rgba(255,255,255,') + (.22 + r * .08) + ')';
    for (let i = 0; i < W + gap; i += gap) { const px = (((i + r * 47 - (G.cam + G.t * sp)) % (W + gap)) + W + gap) % (W + gap) - gap / 2; if (px > x0 && px + len < x1) ctx.fillRect(px, yy + Math.sin(G.t * 3 + i + r) * 1.5, len, 2 + (r > 2 ? 1 : 0)); }
  }
}
function cDrawGround() {
  const th = TH[C.theme] || TH.ice;
  if (th.lava || C.esc) { const lg = ctx.createLinearGradient(0, GY + 40, 0, H); if (C.esc) { lg.addColorStop(0, '#1a4a78'); lg.addColorStop(1, '#0a2038'); } else if (C.theme === 'acid') { lg.addColorStop(0, '#6aa818'); lg.addColorStop(1, '#1c3a08'); } else if (C.theme === 'city') { lg.addColorStop(0, '#1a5a9a'); lg.addColorStop(1, '#0a2850'); } else { lg.addColorStop(0, '#ff7a1c'); lg.addColorStop(1, '#8a1c06'); } ctx.fillStyle = lg; ctx.fillRect(0, GY + 46, W, H); ctx.fillStyle = C.esc ? 'rgba(180,230,255,.5)' : 'rgba(255,220,90,.55)'; for (let i = 0; i < 12; i++) { const x = ((i * 130 - G.cam * .9) % W + W) % W; ctx.fillRect(x, GY + 56 + Math.sin(G.t * 2 + i) * 4, 46, 3); } }
  for (const s of G.level.surf) {
    const x = sx(s.x); if (x > W || x + s.w < 0) continue; const k = s.k || 'g';
    if (k === 'river') { cDrawRiver(s, x); continue; }
    if (k === 'p') { ctx.fillStyle = th.gnd2; ctx.fillRect(x, s.y, s.w, 14); ctx.fillStyle = th.gnd; ctx.fillRect(x, s.y, s.w, 4); }
    else if (k === 'f') { ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x, s.y, s.w, 12); ctx.fillStyle = '#6a5a44'; ctx.fillRect(x, s.y, s.w, 3); }
    else if (k === 'safe' || k === 'frag') {
      const sh = k === 'frag' && s.fall > 0 ? Math.sin(G.t * 60) * 2 : 0; ctx.fillStyle = k === 'safe' ? '#f4f8fb' : '#c9c6d8'; ctx.fillRect(x + sh, s.y, s.w, 26); ctx.fillStyle = k === 'safe' ? '#cfdde8' : '#9a98b0'; ctx.fillRect(x + sh, s.y + 18, s.w, 8);
      if (k === 'frag') { ctx.strokeStyle = '#6a6882'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + s.w * .3, s.y); ctx.lineTo(x + s.w * .4, s.y + 12); ctx.lineTo(x + s.w * .33, s.y + 26); ctx.moveTo(x + s.w * .7, s.y); ctx.lineTo(x + s.w * .62, s.y + 14); ctx.stroke(); }
    }
    else {
      ctx.fillStyle = th.gnd2; ctx.fillRect(x, s.y, s.w, H - s.y); ctx.fillStyle = th.gnd; ctx.fillRect(x, s.y, s.w, 6);
      if (k === 'ice' || (C.ice && k === 'g')) { ctx.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < s.w; i += 90) ctx.fillRect(x + i + 14, s.y + 1, 38, 2); }
      else { ctx.fillStyle = 'rgba(0,0,0,.2)'; for (let i = 0; i < s.w; i += 70) ctx.fillRect(x + i + 12, s.y + 20 + (i % 3) * 18, 30, 6); }
    }
  }
}
function cDrawObs(pred) {
  for (const o of C.obs) {
    if (!pred(o)) continue; const x = sx(o.x); if (x < -60 || x > W + 60) continue; const B = GY + 8 + (o.lane === undefined ? 1 : o.lane) * 14;
    const SC = 1.45; ctx.save(); if (o.k !== 'geyser') { ctx.translate(x, B); ctx.scale(SC, SC); ctx.translate(-x, -B); }
    if (o.k === 'rock') { ctx.fillStyle = '#4a3a3a'; ctx.beginPath(); ctx.moveTo(x - 18, B); ctx.lineTo(x - 10, B - 40); ctx.lineTo(x + 8, B - 44); ctx.lineTo(x + 19, B); ctx.fill(); ctx.fillStyle = 'rgba(255,120,40,.35)'; ctx.fillRect(x - 6, B - 30, 4, 18); }
    else if (o.k === 'geyser') { ctx.fillStyle = '#2a1a14'; ctx.fillRect(x - 24, B - 8, 48, 8); if (o.on) { const g = ctx.createLinearGradient(0, B - o.hh, 0, B); g.addColorStop(0, 'rgba(255,220,90,.9)'); g.addColorStop(1, 'rgba(255,90,20,.9)'); ctx.fillStyle = g; ctx.fillRect(x - 21, B - o.hh, 42, o.hh); } else { ctx.fillStyle = 'rgba(255,140,40,' + (.3 + .3 * Math.sin(G.t * 8)) + ')'; ctx.fillRect(x - 15, B - 6, 30, 5); } }
    else if (o.k === 'egg' && !o.gone) { const f = o.boom > 0 && Math.floor(G.t * 14) % 2; ctx.fillStyle = f ? '#fff' : '#8a3a6a'; ctx.beginPath(); ctx.ellipse(x, B - 17, 15, 18, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffb060'; ctx.fillRect(x - 6, B - 22, 4, 4); ctx.fillRect(x + 3, B - 14, 4, 4); } ctx.restore();
  }
}
function cDrawSwimBG() {
  const cy = C.camY || 0, fl = C.floorY, SY = 70, sy = SY - cy, mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t)), c1 = mix([22, 128, 184], [3, 12, 24], clamp(cy / fl, 0, 1) ** .8), c2 = mix([22, 128, 184], [3, 12, 24], clamp((cy + H) / fl, 0, 1) ** .8);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgb(${c1})`); g.addColorStop(1, `rgb(${c2})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  if (sy > 0) { const sg = ctx.createLinearGradient(0, 0, 0, sy); sg.addColorStop(0, '#6cb8e6'); sg.addColorStop(1, '#d6f1ff'); ctx.fillStyle = sg; ctx.fillRect(0, 0, W, sy); }
  ctx.save(); for (let i = 0; i < 6; i++) { const x = ((i * 190 - G.cam * .15 + Math.sin(G.t * .4 + i) * 30) % (W + 200) + W + 200) % (W + 200) - 100, a = .2 * clamp(1 - cy / (fl * .7), 0, 1); if (a <= .01) continue; const lg = ctx.createLinearGradient(x, Math.max(0, sy), x + 80, Math.max(0, sy) + 520); lg.addColorStop(0, `rgba(170,230,255,${a})`); lg.addColorStop(1, 'rgba(170,230,255,0)'); ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(x, Math.max(0, sy)); ctx.lineTo(x + 70, Math.max(0, sy)); ctx.lineTo(x + 190, Math.max(0, sy) + 520); ctx.lineTo(x + 90, Math.max(0, sy) + 520); ctx.fill(); } ctx.restore();
  if (sy > -10 && sy < H) { ctx.fillStyle = 'rgba(210,244,255,.55)'; ctx.beginPath(); ctx.moveTo(0, sy + 8); for (let x = 0; x <= W; x += 20) ctx.lineTo(x, sy + Math.sin(G.t * 2 + x * .03) * 4); ctx.lineTo(W, sy + 12); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(0, sy - 1, W, 2); }
  ctx.fillStyle = 'rgba(190,230,255,.35)'; for (let i = 0; i < 40; i++) { const x = (i * 97 + 31) % W, y = (((i * 233 + 17) % 1800) - cy * .6 + 1800 * 4) % 1800 - 100; if (y > 0 && y < H) ctx.fillRect(x - G.cam * .2 % 40, y, 2, 2); }
  const fy = fl - cy; if (fy < H + 120) {
    const fg = ctx.createLinearGradient(0, fy, 0, fy + 140); fg.addColorStop(0, '#3a5c70'); fg.addColorStop(1, '#0c1a26'); ctx.fillStyle = fg; ctx.fillRect(0, fy, W, H - fy + 140); ctx.fillStyle = 'rgba(190,230,255,.25)'; ctx.fillRect(0, fy, W, 3);
    ctx.strokeStyle = '#1f7a4a'; ctx.lineWidth = 4; ctx.lineCap = 'round'; for (let i = 0; i < 12; i++) { const x = i * 95 + 20 - G.cam * .6 % 95, h = 50 + (i * 37) % 60, sw = Math.sin(G.t * 1.6 + i) * 8; ctx.beginPath(); ctx.moveTo(x, fy); ctx.quadraticCurveTo(x + sw, fy - h * .5, x + sw * 1.6, fy - h); ctx.stroke(); }
  }
  for (const f of G.fx) if (f.k === 'bub') { const a = clamp(f.t, 0, 1); ctx.strokeStyle = `rgba(200,240,255,${a * .8})`; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(sx(f.x) + Math.sin(f.t * 6) * 4, f.y - cy - (1.2 - f.t) * 60, 3 + (1.2 - f.t) * 3, 0, 7); ctx.stroke(); }
}
function cDrawSwimFg() {
  if (C.oxy !== undefined) {
    const f = clamp(C.oxy / C.oxyMax, 0, 1), low = C.oxy < 6, bw = 240, bx = W / 2 - bw / 2, by = H - 30, got = C.boardItem && C.boardItem.got;
    ctx.save(); ctx.globalAlpha = got ? .5 : 1; ctx.fillStyle = 'rgba(4,16,30,.78)'; ctx.fillRect(bx - 6, by - 20, bw + 12, 40); ctx.strokeStyle = low && Math.floor(G.t * 4) % 2 ? '#ff6a5a' : '#6fd0ff'; ctx.lineWidth = 2; ctx.strokeRect(bx - 6, by - 20, bw + 12, 40);
    ctx.fillStyle = '#0a2236'; ctx.fillRect(bx, by - 2, bw, 14); ctx.fillStyle = low ? '#ff6a5a' : f < .5 ? '#ffb23a' : '#52d6ff'; ctx.fillRect(bx, by - 2, bw * f, 14);
    ctx.fillStyle = '#e8f6ff'; ctx.font = '700 12px Chakra Petch,sans-serif'; ctx.textAlign = 'left'; ctx.fillText('AIRE', bx, by - 7); ctx.textAlign = 'right'; ctx.fillText(Math.ceil(C.oxy) + ' s', bx + bw, by - 7); ctx.textAlign = 'left'; ctx.restore();
  }
  if (C.s.dive) {
    const b = C.boardItem, cy = C.camY || 0, x = sx(b.x), y = b.y - cy;
    for (const q of C.bubs || []) { const qx = sx(q.x), qy = q.y - cy; if (qy > -20 && qy < H + 20) { ctx.save(); ctx.strokeStyle = 'rgba(200,245,255,.95)'; ctx.fillStyle = 'rgba(120,210,255,.28)'; ctx.lineWidth = 2; ctx.shadowColor = '#7fe0ff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(qx, qy, 15 + Math.sin(G.t * 5 + q.x) * 1.5, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e8fbff'; ctx.font = '700 11px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('O₂', qx, qy + 4); ctx.textAlign = 'left'; ctx.restore(); } }
    for (const q of C.pearls || []) if (!q.got) { const qx = sx(q.x), qy = q.y - cy; if (qy > -20 && qy < H + 20) { ctx.save(); ctx.shadowColor = '#fff'; ctx.shadowBlur = 16; ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.arc(qx, qy, 8 + Math.sin(G.t * 4 + q.x) * 1.2, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(qx - 3, qy - 4, 3, 3); ctx.restore(); } }
    const md = C.s.mode || 'meta', hud = md === 'meta' ? '' : md === 'pearl' ? 'PERLAS ' + C.nP + '/' + C.s.n : md === 'kill' ? 'ARAÑAS ' + C.kills + '/' + C.s.n : 'SOBREVIVE ' + Math.max(0, Math.ceil(C.s.n - C.diveT)) + ' s';
    if (hud) { ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(W / 2 - 90, 88, 180, 26); ctx.fillStyle = '#ffe9a0'; ctx.font = '700 15px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(hud, W / 2, 106); ctx.restore(); }
    if (md !== 'meta') { ctx.fillStyle = 'rgba(20,100,190,.12)'; ctx.fillRect(0, 0, W, H); return; }
    if (y > -40 && y < H) { ctx.save(); ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, y - 40, 4, 60); ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(x + 2, y - 40); ctx.lineTo(x + 46, y - 28); ctx.lineTo(x + 2, y - 16); ctx.fill(); ctx.font = '700 14px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('META', x, y + 36); ctx.restore(); }
    else { ctx.fillStyle = '#ffd24a'; ctx.font = '700 14px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('▲ META · ' + Math.max(0, Math.round((P.y - b.y) / 10)) + ' m', clamp(x, 70, W - 70), 70); ctx.textAlign = 'left'; }
    ctx.fillStyle = 'rgba(20,100,190,.12)'; ctx.fillRect(0, 0, W, H); return;
  }
  const b = C.boardItem, cy = C.camY || 0; if (b && !b.got) {
    const x = sx(b.x), y = b.y - cy + Math.sin(G.t * 3) * 5;
    if (y > -20 && y < H - 10) { ctx.save(); ctx.translate(x, y); ctx.rotate(-.25); ctx.shadowColor = '#ffd24a'; ctx.shadowBlur = 20; ctx.fillStyle = '#f2f6ff'; ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-32, 1); ctx.quadraticCurveTo(-34, 8, -22, 8); ctx.lineTo(24, 8); ctx.quadraticCurveTo(40, 8, 42, -6); ctx.quadraticCurveTo(10, 0, -32, 1); ctx.fill(); ctx.stroke(); ctx.restore(); }
    else { ctx.fillStyle = '#ffd24a'; ctx.font = '700 14px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('▲ tabla · ' + Math.max(0, Math.round((P.y - b.y) / 10)) + ' m', clamp(x, 70, W - 70), 70); ctx.textAlign = 'left'; }
  }
  ctx.fillStyle = 'rgba(20,100,190,.12)'; ctx.fillRect(0, 0, W, H);
  if (b && !b.got) { const bh = 150, bx = W - 18, by = 140, f = clamp(1 - (P.y - b.y) / (C.floorY - 200), 0, 1); ctx.fillStyle = 'rgba(4,16,30,.6)'; ctx.fillRect(bx - 3, by - 3, 10, bh + 6); ctx.fillStyle = '#52d6ff'; ctx.fillRect(bx, by + bh * (1 - f), 4, bh * f); ctx.fillStyle = '#ffd24a'; ctx.fillRect(bx - 4, by - 2, 12, 3); }
}
function cDrawDeco() {
  for (const w of G.webs) {
    const x = sx(w.x); if (x > W || x < -60) continue; ctx.strokeStyle = w.frost ? 'rgba(160,225,255,.95)' : 'rgba(207,216,232,.85)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + 25, GY); ctx.lineTo(x + 25 + (i - 2) * 14, GY - 26); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(x, GY); ctx.quadraticCurveTo(x + 25, GY - 14, x + 50, GY); ctx.stroke();
    if (w.frost) { ctx.fillStyle = 'rgba(190,235,255,.8)'; for (let i = 0; i < 4; i++) ctx.fillRect(x + 6 + i * 12, GY - 20 + (i % 2) * 6, 3, 3); }
  }
  if (C.river) {
    const x = sx(C.river.x0 - 190); if (x > -120 && x < W + 120) {
      const lv = C.theme === 'lava', ac = C.theme === 'acid', hb = C.hasBoard; ctx.save(); ctx.fillStyle = ac ? '#8ae02a' : lv ? '#ff7a1c' : '#2a6ad0'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10; if (!hb) { const by = GY - 8 - Math.abs(Math.sin(G.t * 3)) * 6; ctx.beginPath(); ctx.moveTo(x - 34, by); ctx.quadraticCurveTo(x - 38, by + 6, x - 24, by + 8); ctx.lineTo(x + 26, by + 8); ctx.quadraticCurveTo(x + 40, by + 8, x + 36, by - 3); ctx.quadraticCurveTo(x, by + 1, x - 34, by); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(x - 12, by + 2, 24, 2); ctx.font = '700 12px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('¡RECÓGELA!', x, by - 12); } ctx.shadowBlur = 0;
      ctx.fillStyle = '#4a3a2a'; ctx.fillRect(x + 50, GY - 62, 4, 62); ctx.fillStyle = '#6a5a44'; ctx.fillRect(x + 8, GY - 92, 100, 36); ctx.fillStyle = '#fff'; ctx.font = '700 12px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('TABLA DE SURF', x + 58, GY - 76); ctx.fillText('solo sobre ' + (ac ? 'ácido' : lv ? 'lava' : 'agua') + ' ▶', x + 58, GY - 61); ctx.restore();
    }
  }
  if (C.bacheX) { const x = sx(C.bacheX); if (x > -140 && x < W + 140 && !C.tripping) { ctx.fillStyle = '#04101e'; ctx.beginPath(); ctx.ellipse(x, GY + 24, 62, 34, 0, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(190,230,255,.6)'; ctx.lineWidth = 3; for (let r = 0; r < 3; r++) { ctx.beginPath(); ctx.ellipse(x, GY + 24, 28 + r * 18 + (G.t * 30) % 18, 12 + r * 8, 0, 0, 7); ctx.stroke(); } ctx.fillStyle = '#3a2a22'; ctx.fillRect(x - 80, GY - 26, 14, 36); ctx.fillRect(x + 66, GY - 20, 14, 30); } }
  for (const c of C.checks) { const x = sx(c); if (x < -30 || x > W + 30) continue; ctx.fillStyle = C.cp >= c ? '#7bd36b' : '#554a70'; ctx.fillRect(x, GY - 54, 3, 54); ctx.beginPath(); ctx.moveTo(x + 3, GY - 54); ctx.lineTo(x + 26, GY - 45); ctx.lineTo(x + 3, GY - 36); ctx.fill(); }
  for (const s of C.shops) { const x = sx(s.x); if (x < -110 || x > W + 110) continue; drawShopHouse(x, s.kind, s.kind === 'post' ? 'PUESTO' : s.kind === 'work' ? 'TALLER' : 'TIENDA'); }
  if ((C.k === 'run' || C.k === 'surf') && !C.subNext) { const gx = sx(C.gate); if (gx > -60 && gx < W + 60 && C.bossNext) cDrawDoor(gx); else if (gx > -60 && gx < W + 60) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(gx, 0, 60, GY); ctx.fillStyle = '#efe6d6'; ctx.font = '700 15px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('SALIDA ▶', gx + 30, GY - 80); ctx.textAlign = 'left'; } }
  if (C.ally) {
    const x = sx(C.ally.x); if (x > -50 && x < W + 50) {
      ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(x, GY - 40, 8, 0, 7); ctx.fill(); ctx.fillStyle = '#c08a2a'; ctx.fillRect(x - 9, GY - 32, 18, 20); ctx.fillStyle = '#33283f'; ctx.fillRect(x - 8, GY - 12, 7, 12); ctx.fillRect(x + 1, GY - 12, 7, 12);
      if (!C.ally.free) { ctx.strokeStyle = 'rgba(207,216,232,.9)'; ctx.lineWidth = 2; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(x + i * 10, GY - 56); ctx.lineTo(x - i * 8, GY); ctx.stroke(); } } else { ctx.fillStyle = 'rgba(255,240,150,.9)'; ctx.fillText('linterna', x - 22, GY - 62); }
    }
  }
  if (C.holes) for (const h of C.holes) { const x = sx(h); ctx.fillStyle = '#05030a'; ctx.beginPath(); ctx.ellipse(x, GY + 3, 44, 9, 0, 0, 7); ctx.fill(); }
  if (C.k === 'defense' && C.girl) {
    const x = sx(C.girl.x); ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(x, 345 - 40, 8, 0, 7); ctx.fill(); ctx.fillStyle = '#c0508a'; ctx.fillRect(x - 9, 345 - 32, 18, 20); ctx.fillStyle = '#33283f'; ctx.fillRect(x - 8, 345 - 12, 7, 12); ctx.fillRect(x + 1, 345 - 12, 7, 12);
    ctx.fillStyle = '#fff'; ctx.font = '700 12px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♥'.repeat(Math.max(0, C.girl.hp)), x, 345 - 56); ctx.textAlign = 'left';
  }
  for (const h of C.haz) {
    const x = sx(h.x), w = h.w; ctx.save();
    if (h.k === 'ice') { if (h.tele > 0) { ctx.fillStyle = 'rgba(160,225,255,' + (.12 + .1 * Math.sin(G.t * 16)) + ')'; ctx.fillRect(x - w / 2, GY - 6, w, 8); ctx.strokeStyle = 'rgba(160,225,255,.6)'; ctx.strokeRect(x - w / 2, GY - 6, w, 8); } else { ctx.fillStyle = 'rgba(200,240,255,.55)'; ctx.fillRect(x - w / 2, GY - 40, w, 44); } }
    else if (h.k === 'crater') { if (h.tele > 0) { ctx.fillStyle = 'rgba(255,90,30,.3)'; ctx.beginPath(); ctx.ellipse(x, GY + 2, w / 2, 8, 0, 0, 7); ctx.fill(); } else { ctx.fillStyle = '#ff6a14'; ctx.shadowColor = '#ff6a14'; ctx.shadowBlur = 16; ctx.beginPath(); ctx.ellipse(x, GY + 2, w / 2, 9, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0; ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.ellipse(x, GY + 1, w / 3, 5, 0, 0, 7); ctx.fill(); } }
    else if (h.k === 'bolt') { if (h.tele > 0) { ctx.strokeStyle = 'rgba(255,230,80,' + (.5 + .4 * Math.sin(G.t * 24)) + ')'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2, GY - 150, w, 150); ctx.fillStyle = 'rgba(255,230,80,.18)'; ctx.fillRect(x - w / 2, GY - 6, w, 8); } else { const g = ctx.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, 'rgba(255,255,200,.1)'); g.addColorStop(1, 'rgba(255,240,120,.95)'); ctx.fillStyle = g; ctx.shadowColor = '#ffe96a'; ctx.shadowBlur = 24; ctx.fillRect(x - w * .28, 0, w * .56, GY); ctx.fillStyle = '#fff'; ctx.fillRect(x - 4, 0, 8, GY); } }
    else { ctx.fillStyle = 'rgba(120,230,80,.45)'; ctx.beginPath(); ctx.ellipse(x, GY + 2, w / 2, 7, 0, 0, 7); ctx.fill(); }
    ctx.restore();
  }
  if (C.k === 'escape') cDrawEscFx();
}
function cDrawFire() {
  const F = C.fire; if (!F) return; const x = sx(F.x1), w = F.x2 - F.x1, cx = x + w / 2, by = F.y, on = F.on !== false, hp = F.hp === undefined ? 100 : F.hp, fl = F.flash || 0;
  if (F.on === false) {
    for (let i = 0; i < 5; i++) { const rx = x + 14 + i * (w - 28) / 4; ctx.fillStyle = '#3a2326'; ctx.beginPath(); ctx.moveTo(rx - 13, by); ctx.lineTo(rx - 9, by - 15); ctx.lineTo(rx + 7, by - 17); ctx.lineTo(rx + 14, by); ctx.fill(); }
    if (F.brk > 0) { ctx.save(); ctx.globalAlpha = Math.min(1, F.brk); ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(cx, by, w / 2 + 14 + (1 - F.brk) * 60, 120 + (1 - F.brk) * 30, 0, Math.PI, 0); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = 'rgba(255,200,160,.85)'; ctx.font = '700 12px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Runas recargando ' + Math.ceil(F.rech || 0) + 's', cx, by - 28); ctx.textAlign = 'left'; return;
  }
  for (let i = 0; i < 5; i++) {
    const rx = x + 14 + i * (w - 28) / 4; ctx.fillStyle = '#3a2326'; ctx.beginPath(); ctx.moveTo(rx - 13, by); ctx.lineTo(rx - 9, by - 15); ctx.lineTo(rx + 7, by - 17); ctx.lineTo(rx + 14, by); ctx.fill();
    ctx.save(); ctx.globalAlpha = .75 + .2 * Math.sin(G.t * 4 + i); ctx.fillStyle = '#e0364d'; ctx.shadowColor = '#ff5a4a'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.moveTo(rx - 7, by - 3); ctx.lineTo(rx - 3, by - 12); ctx.lineTo(rx + 5, by - 12); ctx.lineTo(rx + 8, by - 3); ctx.fill(); ctx.restore();
  }
  const rx = w / 2 + 14, ry = 125, a = .16 + .22 * (hp / 100) + fl * .5;
  ctx.save(); ctx.beginPath(); ctx.ellipse(cx, by, rx, ry, 0, Math.PI, 0); ctx.closePath();
  const g = ctx.createRadialGradient(cx, by - 30, 20, cx, by - 30, 170); g.addColorStop(0, 'rgba(255,214,120,0)'); g.addColorStop(.75, `rgba(255,190,90,${a * .5})`); g.addColorStop(1, `rgba(255,170,80,${a})`);
  ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = `rgba(255,${hp > 40 ? 220 : 120},120,${.5 + fl})`; ctx.stroke();
  ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,.55)'; const cr = Math.floor((100 - hp) / 20);
  for (let i = 0; i < cr; i++) { const ax = cx - rx * .7 + i * rx * .35; ctx.beginPath(); ctx.moveTo(ax, by - ry * (.9 - i * .05)); ctx.lineTo(ax + 10, by - ry * .6); ctx.lineTo(ax - 6, by - ry * .4); ctx.stroke(); }
  ctx.restore();
  const bw = 130, bx = cx - bw / 2, bY = by - ry - 22; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx - 2, bY - 2, bw + 4, 12); ctx.fillStyle = hp > 40 ? '#ffd36a' : '#ff6a4a'; ctx.fillRect(bx, bY, bw * Math.max(0, hp) / 100, 8);
  ctx.fillStyle = '#fff'; ctx.font = '700 11px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ESCUDO', cx, bY - 5); ctx.textAlign = 'left';
}
function tailDraw(x, y, d, w, ex, hurt) {
  const pl = .5 + .5 * Math.sin(G.t * 7), sw = Math.sin(G.t * 3) * 2, bx = x - d * w * .56, by = y + 1, k = w / 46;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // tallo segmentado curvo (cola de escorpión) desde el abdomen hasta el bulbo
  const ax = x - d * w * .38, ay = y - 2, cx = x - d * w * .5, cy = y - 12 * k + sw;
  for (let i = 0; i < 4; i++) {
    const t = i / 3, u = 1 - t, px = u * u * ax + 2 * u * t * cx + t * t * bx, py = u * u * ay + 2 * u * t * cy + t * t * by;
    ctx.fillStyle = hurt ? '#fff' : (i % 2 ? '#3a0c14' : '#5a1220'); ctx.strokeStyle = '#1a0408'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(px, py, (5.5 - i * .9) * k + 1, (4.4 - i * .7) * k + 1, 0, 0, 7); ctx.fill(); ctx.stroke();
  }
  // aguijón detrás del bulbo
  ctx.fillStyle = '#ffd0d0'; ctx.beginPath(); ctx.moveTo(bx - d * (6 + pl), by - 1); ctx.lineTo(bx - d * (15 + 2 * pl), by + 3); ctx.lineTo(bx - d * (6 + pl), by + 4); ctx.closePath(); ctx.fill();
  // anillo de peligro pulsante
  ctx.strokeStyle = 'rgba(255,60,80,' + (.25 + .35 * pl) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx, by, 10 + 4 * pl + (ex ? 4 : 0), 0, 7); ctx.stroke();
  // bulbo brillante con degradado
  const r = ex ? 9 : 7 + pl * .8; ctx.shadowColor = '#ff2a3a'; ctx.shadowBlur = 12 + 10 * pl + (ex ? 8 : 0);
  const g = ctx.createRadialGradient(bx - 2, by - 3, 1, bx, by, r); g.addColorStop(0, '#ffd6d6'); g.addColorStop(.35, '#ff3a4a'); g.addColorStop(1, '#8a0a18');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = '#4a0610'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(bx - 2.2, by - 3, 2.2, 1.3, -.5, 0, 7); ctx.fill();
  ctx.restore();
}
function cDrawSpider(e) {
  const T = e.T, x = sx(e.x + e.w / 2), y = e.y + e.h * .55, d = e.dir || 1; if (x < -100 || x > W + 100) return;
  if (e.type === 'kidnap') { ctx.strokeStyle = 'rgba(207,216,232,.95)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, e.y + 8); ctx.stroke(); if (e.state === 'carry') { ctx.fillStyle = 'rgba(255,120,160,.9)'; ctx.fillRect(x - 5, e.y + 14, 10, 18); } }
  let al = 1; if (e.type === 'camo') { const vis = P.lampOn || e.blind > 0 || e.hurt > 0 || Math.abs(e.x - P.x) < 100; al = vis ? 1 : .13 + .05 * Math.sin(G.t * 3 + e.x); }
  ctx.save(); ctx.globalAlpha = al; const col = e.hurt > 0 ? '#fff' : e.frozen > 0 ? '#bfe8ff' : T.col;
  const flyer = T.ai === 'fly'; if (flyer) { const fl = Math.sin(G.t * 26 + e.x) * 12; ctx.fillStyle = 'rgba(180,170,255,.55)'; ctx.beginPath(); ctx.ellipse(x - 8, y - 10 - fl * .3, 16, 6 + Math.abs(fl) * .4, -.4, 0, 7); ctx.ellipse(x + 8, y - 10 - fl * .3, 16, 6 + Math.abs(fl) * .4, .4, 0, 7); ctx.fill(); }
  legs(x, y, 8, e.w * .9, '#0a0810', e.anim, e.w > 60 ? 3.5 : 2.5);
  if (T.glow) { ctx.shadowColor = col; ctx.shadowBlur = 12; }
  const bob = flyer ? Math.sin(G.t * 5 + e.x) * 2 : -Math.abs(Math.sin(e.anim || 0)) * 2, yb = y + bob; // rebote al caminar / vaivén al volar
  spiderBody(e, x, yb, d, col, !flyer); ctx.shadowBlur = 0;
  if (e.type === 'green' || e.type === 'stoneg' || e.type === 'camo') { ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x - d * e.w * .15 + i * 7, y - e.h * .4); ctx.lineTo(x - d * e.w * .15 + i * 7, y + e.h * .35); ctx.stroke(); } }
  if (e.type === 'crimson') { ctx.fillStyle = '#12060a'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.ellipse(x - d * e.w * .15 + i * 9, y, 3.4, e.h * .42, 0, 0, 7); ctx.fill(); } ctx.beginPath(); ctx.ellipse(x + d * e.w * .3, y - 2, e.w * .1, e.h * .3, 0, 0, 7); ctx.fill(); }
  if (e.type === 'gray') { ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(x - 6, y - 8, 4, 3); ctx.fillRect(x + 4, y - 4, 3, 3); }
  if (e.type === 'healer') { /* Sanadora de Ceniza: domo de placas grises con vetas de brasa, cresta y núcleo de curación */
    const ax = x - d * e.w * .15, ay = yb - 1, rw = e.w * .44, rh = e.h * .5, ch = e.hcd !== undefined && e.hcd < .6 && e.hcd > 0 ? 1 - e.hcd / .6 : 0, pu = .6 + .4 * Math.sin(G.t * 4 + e.x);
    ctx.save(); ctx.beginPath(); ctx.ellipse(ax, ay, rw, rh, 0, Math.PI, 0); ctx.closePath();
    const dg = ctx.createLinearGradient(0, ay - rh, 0, ay); dg.addColorStop(0, '#b9bec8'); dg.addColorStop(1, '#5c626d'); ctx.fillStyle = dg; ctx.fill(); ctx.strokeStyle = '#2a1410'; ctx.lineWidth = 2; ctx.stroke(); ctx.clip();
    ctx.strokeStyle = 'rgba(255,120,40,.9)'; ctx.lineWidth = 2; ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(ax + i * rw * .32, ay); ctx.lineTo(ax + i * rw * .26, ay - rh * .95); } ctx.stroke();
    ctx.strokeStyle = 'rgba(30,18,16,.55)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(ax - rw, ay - rh * .45); ctx.lineTo(ax + rw, ay - rh * .45); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#e0501c'; for (let i = -2; i <= 2; i++) { const sx2 = ax + i * rw * .38, sh2 = rh * (.32 + (i === 0 ? .22 : 0)); ctx.beginPath(); ctx.moveTo(sx2 - 3.5, ay - rh * .8); ctx.lineTo(sx2, ay - rh * .8 - sh2); ctx.lineTo(sx2 + 3.5, ay - rh * .8); ctx.fill(); }
    const og = ctx.createRadialGradient(ax, ay - rh * .62, 1, ax, ay - rh * .62, 8 + ch * 10 + pu * 2); og.addColorStop(0, '#fff2b0'); og.addColorStop(.35, '#ff9a2a'); og.addColorStop(1, 'rgba(220,40,20,0)'); ctx.fillStyle = og; ctx.beginPath(); ctx.arc(ax, ay - rh * .62, 8 + ch * 10 + pu * 2, 0, 7); ctx.fill();
    ctx.fillStyle = '#8a1f12'; ctx.beginPath(); ctx.ellipse(x + d * e.w * .3, yb - 9, e.w * .13, 3, 0, 0, 7); ctx.fill(); /* ceja roja */
    if (e.healT > 0) { const k = 1 - e.healT / .7; ctx.strokeStyle = `rgba(255,150,50,${1 - k})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y, 20 + k * 90, 12 + k * 36, 0, 0, 7); ctx.stroke(); ctx.strokeStyle = `rgba(255,70,40,${(1 - k) * .8})`; ctx.lineWidth = 1.6; for (const t of (e.healTg || [])) { const tx = sx(t.x); ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.quadraticCurveTo((x + tx) / 2, Math.min(y, t.y) - 40 - k * 14, tx, t.y); ctx.stroke(); ctx.fillStyle = `rgba(255,190,80,${1 - k})`; ctx.beginPath(); ctx.arc(tx, t.y - k * 18, 4, 0, 7); ctx.fill(); } }
  }
  if (e.type === 'blower') { ctx.fillStyle = '#e6f5ff'; ctx.beginPath(); ctx.arc(x + d * e.w * .32, y + 4, 12, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(210,240,255,.6)'; ctx.lineWidth = 2; for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(x + d * (e.w * .45 + i * 18 + (G.t * 60) % 18), y + 4, 10 + i * 4, d > 0 ? -.7 : Math.PI - .7, d > 0 ? .7 : Math.PI + .7); ctx.stroke(); } }
  spiderEyes(e, x, yb, d, e.type === 'soldier' ? '#9fe0ff' : e.type === 'venom' ? '#d6ff5a' : e.type === 'lavasp' ? '#ffd24a' : e.type === 'green' ? '#d6ff5a' : e.type === 'crimson' ? '#ffe14a' : e.type === 'healer' ? '#ffb347' : '#ff4c4c');
  if (T.tail) tailDraw(x, yb, d, e.w, e.blind > 0, e.hurt > 0);
  if (e.shield && e.shield.hp > 0) {
    const sxp = x + d * (e.w * .62), hh = e.h * 1.15, r = e.shield.hp / e.shield.max, st = e.type === 'stoneg' ? '#8a8a96' : e.type === 'duelist' ? '#d8532a' : '#5a9ad8';
    ctx.fillStyle = st; ctx.strokeStyle = '#e8f0ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(sxp, y - 2, 7, hh * .5, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,' + (.25 + .35 * r) + ')'; ctx.fillRect(sxp - 1.5, y - hh * .35, 3, hh * .7);
  }
  if (e.swing > 0) { ctx.strokeStyle = '#ff9a3a'; ctx.shadowColor = '#ff6a14'; ctx.shadowBlur = 14; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, 58, d > 0 ? -1.2 : Math.PI - .5, d > 0 ? .5 : Math.PI + 1.2); ctx.stroke(); ctx.shadowBlur = 0; }
  if (e.blind > 0) { ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif'; ctx.fillText('✦', x - 5, e.y - 14); }
  if (e.slowT > 0) { ctx.fillStyle = 'rgba(120,200,255,.3)'; ctx.fillRect(x - e.w / 2, e.y, e.w, e.h); }
  if (e.frozen > 0) { ctx.fillStyle = 'rgba(190,235,255,.45)'; ctx.fillRect(x - e.w / 2, e.y, e.w, e.h); }
  ctx.restore();
  if (e.max && e.hp < e.max && e.type !== 'kidnap') { const bx = x - 16; ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, e.y - 11, 34, 6); ctx.fillStyle = '#e0364d'; ctx.fillRect(bx, e.y - 10, 32 * e.hp / e.max, 4); }
}
function cDrawItems() {
  for (const it of G.items) {
    if (it.life < 3 && Math.floor(G.t * 10) % 2) continue; const x = sx(it.x), y = it.y + Math.sin(G.t * 5 + it.x) * (it.on ? 2 : 0); if (x < -30 || x > W + 30) continue;
    const k = it.k; if (k === 'gem' && !P.capeOwn) continue; /* las gemas solo aparecen cuando ya tienes la Capa de Lava */
    ctx.save();
    if (k === 'weapon') { ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 18; ctx.fillStyle = '#6a4a22'; ctx.fillRect(x - 18, y - 22, 36, 24); ctx.fillStyle = '#d9a64a'; ctx.fillRect(x - 18, y - 22, 36, 6); ctx.fillStyle = '#fff'; ctx.font = '700 11px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ARMA', x, y - 6); ctx.textAlign = 'left'; ctx.restore(); continue; }
    const col = { hp: '#e0364d', ammo: '#ff9a3a', coin: '#f2c14e', torch: '#ff8a2b', milk: '#f4f4f4', batt: '#ffe46a', piece: '#9fe0ff', gem: '#ff6a2b', dia: '#7fe3ff' }[k] || '#8ac4ff';
    ctx.fillStyle = col; ctx.shadowColor = col; ctx.shadowBlur = 10;
    if (k === 'hp') { ctx.beginPath(); ctx.moveTo(x, y + 7); ctx.bezierCurveTo(x - 12, y - 2, x - 6, y - 10, x, y - 4); ctx.bezierCurveTo(x + 6, y - 10, x + 12, y - 2, x, y + 7); ctx.fill(); }
    else if (k === 'torch') { ctx.fillStyle = '#6b4a2b'; ctx.fillRect(x - 2, y - 4, 4, 14); ctx.fillStyle = '#ff8a2b'; ctx.beginPath(); ctx.ellipse(x, y - 9, 4, 7 + Math.sin(G.t * 12) * 1.5, 0, 0, 7); ctx.fill(); }
    else if (k === 'ammo') { const s = 1 + Math.min(it.v, 15) / 30; ctx.fillStyle = '#7a5a2a'; ctx.fillRect(x - 9 * s, y - 8 * s, 18 * s, 13 * s); ctx.fillStyle = '#d9b36a'; ctx.fillRect(x - 9 * s, y - 8 * s, 18 * s, 3); ctx.fillStyle = '#ff9a3a'; for (let i = -1; i <= 1; i++) ctx.fillRect(x + i * 5 * s - 1.5, y - 14 * s, 3, 7 * s); }
    else if (k === 'coin') { ctx.beginPath(); ctx.ellipse(x, y, 5 + Math.abs(Math.cos(G.t * 4 + it.x)) * 2, 7, 0, 0, 7); ctx.fill(); }
    else if (k === 'milk') { ctx.fillRect(x - 6, y - 8, 12, 16); ctx.fillStyle = '#6aa0d8'; ctx.fillRect(x - 6, y - 8, 12, 5); }
    else if (k === 'batt') { ctx.fillRect(x - 5, y - 8, 10, 16); ctx.fillStyle = '#333'; ctx.fillRect(x - 2, y - 11, 4, 3); }
    else if (k === 'piece' || k === 'gem' || k === 'dia') { ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 8, y); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(x - 7, y - 7); ctx.lineTo(x + 7, y - 7); ctx.lineTo(x + 6, y + 2); ctx.lineTo(x, y + 8); ctx.lineTo(x - 6, y + 2); ctx.fill(); }
    ctx.restore();
  }
}
function cDrawSandD(b, d) {
  const ex = b.exposed > 0, k = b.anim, chg = b.st === 'act' && b.atk === 'charge';
  // patas: oscuras con armadura bronce en el segmento medio
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1, q = i % 4, ph = Math.sin(k * (chg ? 3 : 1) + i) * 6;
    const kx = side * (95 + q * 12), ky = -150 + q * 18 + ph, fx = side * (150 + q * 18);
    ctx.strokeStyle = '#1a140c'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(side * 30, -70); ctx.lineTo(kx, ky); ctx.lineTo(fx, -4); ctx.stroke();
    ctx.strokeStyle = '#a8864a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(side * 30 + (kx - side * 30) * .35, -70 + (ky + 70) * .35); ctx.lineTo(kx, ky); ctx.lineTo(kx + (fx - kx) * .45, ky + (-4 - ky) * .45); ctx.stroke();
    ctx.fillStyle = '#5a4528'; ctx.beginPath(); ctx.arc(kx, ky, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#d9b865'; ctx.beginPath(); ctx.arc(kx, ky, 3, 0, 7); ctx.fill();
  }
  // cola-aguijón segmentada (parte trasera), curva hacia arriba
  const tx = -d, sw = Math.sin(k * 2) * 3;
  const seg = [[-70, -70, 40], [-112, -88, 32], [-138, -118, 26], [-142, -152, 21]];
  ctx.fillStyle = '#6a5535'; ctx.strokeStyle = '#2b2214'; ctx.lineWidth = 3;
  seg.forEach((q, i) => { ctx.beginPath(); ctx.ellipse(-d * Math.abs(q[0]), q[1] + (i > 1 ? sw : 0), q[2], q[2] * .8, 0, 0, 7); ctx.fill(); ctx.stroke(); });
  const gx = -d * 142, gy = -152 + sw;
  // aguijón + punto débil brillante
  ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(gx - tx * 8, gy - 14); ctx.lineTo(gx + tx * 22, gy - 34); ctx.lineTo(gx + tx * 6, gy + 4); ctx.fill();
  const pulse = 9 + Math.sin(G.t * 8) * 2.5;
  ctx.fillStyle = '#ff4a3a'; ctx.shadowColor = '#ff4a3a'; ctx.shadowBlur = ex ? 30 : 18; ctx.beginPath(); ctx.arc(gx - tx * 4, gy + 6, ex ? pulse + 4 : pulse, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(gx - tx * 4, gy + 6, 3.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  // cuerpo / coraza
  if (!ex) {
    const sg = ctx.createLinearGradient(0, -146, 0, -20); sg.addColorStop(0, '#d9bd7a'); sg.addColorStop(.5, '#a98a4e'); sg.addColorStop(1, '#5c4626');
    ctx.fillStyle = sg; ctx.strokeStyle = '#2b2214'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(d * 2, -82, 112, 58, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath();[-62, -22, 22, 62].forEach(x => { ctx.moveTo(d * x, -134 + Math.abs(x) * .18); ctx.quadraticCurveTo(d * (x + 10), -82, d * x, -30 - Math.abs(x) * .18); }); ctx.stroke();
    ctx.fillStyle = 'rgba(255,245,210,.18)'; ctx.beginPath(); ctx.ellipse(d * 2, -108, 88, 12, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#3a2d18';[-82, -42, 0, 42, 82].forEach(x => { ctx.beginPath(); ctx.arc(d * x, -80 + Math.abs(x) * .0, 3.2, 0, 7); ctx.fill(); });
    // púas dorsales
    ctx.fillStyle = '#e4d6b0'; ctx.strokeStyle = '#2b2214'; ctx.lineWidth = 2.5;[-70, -35, 0, 35, 70].forEach(x => { const y0 = -138 + Math.abs(x) * .2; ctx.beginPath(); ctx.moveTo(d * (x - 9), y0 + 2); ctx.lineTo(d * x, y0 - 22); ctx.lineTo(d * (x + 9), y0 + 2); ctx.closePath(); ctx.fill(); ctx.stroke(); });
  } else {
    // coraza rota: abdomen blando y grietas
    const ab = ctx.createRadialGradient(-d * 60, -90, 8, -d * 60, -90, 90); ab.addColorStop(0, '#c9a463'); ab.addColorStop(1, '#6e5530'); ctx.fillStyle = ab; ctx.beginPath(); ctx.ellipse(-d * 56, -82, 78, 60, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ff7a4a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-d * 90, -120); ctx.lineTo(-d * 70, -92); ctx.lineTo(-d * 84, -70); ctx.lineTo(-d * 60, -44); ctx.stroke();
    ctx.fillStyle = '#8a7045'; ctx.strokeStyle = '#2b2214'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(d * 20, -134); ctx.lineTo(d * 50, -112); ctx.lineTo(d * 28, -100); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // hombreras con pinchos
  ctx.fillStyle = '#8a6e3a'; ctx.strokeStyle = '#2b2214'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(d * 40, -112, 30, 16, d * -.35, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e4d6b0'; ctx.beginPath(); ctx.moveTo(d * 24, -122); ctx.lineTo(d * 18, -146); ctx.lineTo(d * 38, -126); ctx.fill(); ctx.stroke();
  // yelmo / cabeza
  const hg = ctx.createLinearGradient(0, -122, 0, -36); hg.addColorStop(0, '#b89a5a'); hg.addColorStop(1, '#4a3a20');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(d * 40, -76, 52, 44, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1b140a'; ctx.beginPath(); ctx.moveTo(d * 18, -92); ctx.lineTo(d * 82, -90); ctx.lineTo(d * 78, -70); ctx.lineTo(d * 20, -74); ctx.closePath(); ctx.fill();
  const glow = b.st === 'tele' ? '#ffffff' : '#ff3a2a'; ctx.fillStyle = glow; ctx.shadowColor = glow; ctx.shadowBlur = 14;
  for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(d * (44 + (i % 2) * 14), -86 + Math.floor(i / 2) * 9, 3.6, 0, 7); ctx.fill(); } ctx.shadowBlur = 0;
  // cresta
  ctx.fillStyle = '#b3342a'; ctx.strokeStyle = '#2b2214'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(d * 52, -116); ctx.quadraticCurveTo(d * 28, -150 - Math.sin(k * 2) * 3, d * -6, -128); ctx.quadraticCurveTo(d * 24, -128, d * 30, -116); ctx.closePath(); ctx.fill(); ctx.stroke();
  // mandíbulas
  ctx.fillStyle = '#efe6d6'; ctx.beginPath(); ctx.moveTo(d * 74, -62); ctx.lineTo(d * 88, -34); ctx.lineTo(d * 64, -56); ctx.fill(); ctx.beginPath(); ctx.moveTo(d * 56, -54); ctx.lineTo(d * 62, -32); ctx.lineTo(d * 46, -50); ctx.fill();
}
/* Pose animada de jefes y subjefes: respiración, anticipación antes de atacar, inclinación al cargar, estiramiento en el salto, aplastamiento al caer, retroceso al recibir daño y marcha con pasos */
/* ===== Diseño propio de cada jefe (decoración sobre la plantilla) ===== */
const BHL = { widow: 'rgba(255,70,55,.55)', snowq: 'rgba(205,238,255,.55)', celeste: 'rgba(190,240,255,.5)', stonesp: 'rgba(190,190,200,.35)', cryo: 'rgba(255,150,70,.55)', sandA: 'rgba(255,230,150,.4)', sandB: 'rgba(255,200,120,.4)', sandC: 'rgba(230,240,120,.4)', empress: 'rgba(150,115,205,.4)', queen: 'rgba(210,120,230,.4)' };
function bdSpikes(cx, cy, rx, ry, a0, a1, n, len, col, flick, d) {
  ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * (n < 2 ? .5 : i / (n - 1)), px = cx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry, L = len * (.7 + .5 * Math.sin(i * 2.1 + 1)) * (flick ? 1 + Math.sin(G.t * 9 + i * 1.7) * .18 : 1), nx = Math.cos(a), ny = Math.sin(a), w = 7;
    ctx.beginPath(); ctx.moveTo(px - ny * w, py + nx * w); ctx.lineTo(px + nx * L, py + ny * L); ctx.lineTo(px + ny * w, py - nx * w); ctx.closePath(); ctx.fill();
  }
}
function bossDeco(b, d, T, part) {
  const k = b.key, t = G.t, ax = -d * 62, ay = -82, hx = d * 34, hy = -78;
  ctx.save();
  if (part === 'A') {
    ctx.save(); ctx.beginPath(); ctx.ellipse(ax, ay, 78, 62, 0, 0, 7); ctx.clip();
    const sg = ctx.createLinearGradient(0, -146, 0, -20); sg.addColorStop(0, 'rgba(255,255,255,.18)'); sg.addColorStop(.45, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(0,0,0,.38)'); ctx.fillStyle = sg; ctx.fillRect(ax - 80, -146, 160, 128);
    ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) { const x = ax - d * (-30 + i * 22); ctx.beginPath(); ctx.moveTo(x, -140); ctx.quadraticCurveTo(x - d * 14, -82, x, -26); ctx.stroke(); }
    if (k === 'snowq') { ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2.4; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + t * .15, c = Math.cos(a), s = Math.sin(a); ctx.beginPath(); ctx.moveTo(ax, ay - 8); ctx.lineTo(ax + c * 30, ay - 8 + s * 30); ctx.moveTo(ax + c * 18, ay - 8 + s * 18); ctx.lineTo(ax + Math.cos(a + .7) * 28, ay - 8 + Math.sin(a + .7) * 28); ctx.moveTo(ax + c * 18, ay - 8 + s * 18); ctx.lineTo(ax + Math.cos(a - .7) * 28, ay - 8 + Math.sin(a - .7) * 28); ctx.stroke(); } }
    else if (k === 'celeste') {
      for (let i = 0; i < 8; i++) { const a = i * .785 + .2, a2 = a + .785; ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.12)' : 'rgba(40,120,200,.18)'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + Math.cos(a) * 90, ay + Math.sin(a) * 74); ctx.lineTo(ax + Math.cos(a2) * 90, ay + Math.sin(a2) * 74); ctx.fill(); }
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1.5; for (let i = 0; i < 8; i++) { const a = i * .785 + .2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + Math.cos(a) * 90, ay + Math.sin(a) * 74); ctx.stroke(); }
      const sp = (t * .8) % 1; ctx.fillStyle = `rgba(255,255,255,${1 - sp})`; ctx.fillRect(ax - 30 + sp * 50, ay - 30 + sp * 20, 4, 4);
    }
    else if (k === 'stonesp') {
      ctx.fillStyle = 'rgba(25,25,32,.4)'; for (let i = 0; i < 6; i++) { const px = ax + Math.cos(i * 1.1) * 40, py = ay + Math.sin(i * 1.7) * 30; ctx.beginPath(); ctx.moveTo(px - 16, py); ctx.lineTo(px - 6, py - 14); ctx.lineTo(px + 12, py - 8); ctx.lineTo(px + 16, py + 8); ctx.lineTo(px, py + 14); ctx.closePath(); ctx.fill(); }
      ctx.strokeStyle = `rgba(160,255,170,${.18 + .1 * Math.sin(t * 3)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ax - 40, ay - 30); ctx.lineTo(ax - 10, ay - 6); ctx.lineTo(ax - 24, ay + 18); ctx.moveTo(ax + 20, ay - 36); ctx.lineTo(ax + 8, ay - 4); ctx.lineTo(ax + 34, ay + 20); ctx.stroke();
    }
    else if (k === 'cryo') { const pu = .6 + .4 * Math.sin(t * 3.2); ctx.strokeStyle = `rgba(255,190,70,${pu})`; ctx.shadowColor = '#ff7a1c'; ctx.shadowBlur = 10; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(ax - 60, ay - 20); ctx.lineTo(ax - 34, ay - 4); ctx.lineTo(ax - 44, ay + 20); ctx.lineTo(ax - 12, ay + 30); ctx.moveTo(ax + 6, ay - 56); ctx.lineTo(ax - 2, ay - 22); ctx.lineTo(ax + 24, ay - 6); ctx.lineTo(ax + 18, ay + 22); ctx.moveTo(ax + 50, ay - 30); ctx.lineTo(ax + 36, ay - 8); ctx.stroke(); ctx.shadowBlur = 0; }
    else if (k === 'sandA') { ctx.fillStyle = 'rgba(70,35,0,.55)'; ctx.beginPath(); ctx.moveTo(ax - 18, ay - 28); ctx.lineTo(ax + 18, ay - 28); ctx.lineTo(ax, ay - 2); ctx.lineTo(ax + 18, ay + 28); ctx.lineTo(ax - 18, ay + 28); ctx.lineTo(ax, ay - 2); ctx.closePath(); ctx.fill(); }
    else if (k === 'sandB') { ctx.fillStyle = 'rgba(90,40,0,.32)'; for (let i = 0; i < 4; i++) ctx.fillRect(ax - 80, ay - 50 + i * 26, 160, 10); }
    else if (k === 'sandC') { const sp = b.atk === 'spit' && (b.st === 'tele' || b.st === 'act') ? 1.25 : 1; for (const [ox, oy, r] of [[-34, -10, 20], [10, -26, 17], [20, 14, 21], [-18, 24, 13]]) { const rr = r * sp * (1 + Math.sin(t * 3 + ox) * .06); const g = ctx.createRadialGradient(ax + ox - 5, ay + oy - 6, 2, ax + ox, ay + oy, rr); g.addColorStop(0, 'rgba(240,255,140,.85)'); g.addColorStop(1, 'rgba(120,170,20,.5)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ax + ox, ay + oy, rr, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(ax + ox - rr * .35, ay + oy - rr * .35, rr * .2, 0, 7); ctx.fill(); } }
    else if (k === 'empress') { ctx.strokeStyle = 'rgba(170,130,230,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(ax, ay, 46, 38, 0, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.ellipse(ax, ay, 26, 20, 0, 0, 7); ctx.stroke(); for (let i = 0; i < 8; i++) { const a = i * .785 + t * .5; ctx.beginPath(); ctx.moveTo(ax + Math.cos(a) * 46, ay + Math.sin(a) * 38); ctx.lineTo(ax + Math.cos(a) * 54, ay + Math.sin(a) * 45); ctx.stroke(); } }
    else if (k === 'queen') { ctx.strokeStyle = 'rgba(255,140,230,.35)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(ax, ay, 40, 30, 0, 0, 7); ctx.stroke(); }
    else if (k === 'widow') { /* reloj de arena carmesí + venas de brasa sobre abdomen negro */
      const pu = .7 + .3 * Math.sin(t * 3.4); ctx.strokeStyle = `rgba(255,60,40,${.35 * pu})`; ctx.lineWidth = 2.2; ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = -2.6 + i * .55; ctx.moveTo(ax + Math.cos(a) * 20, ay + Math.sin(a) * 16); ctx.lineTo(ax + Math.cos(a) * 74, ay + Math.sin(a) * 58); } ctx.stroke();
      ctx.shadowColor = '#ff2a1a'; ctx.shadowBlur = 16 * pu; ctx.fillStyle = '#d9221a'; ctx.beginPath(); ctx.moveTo(ax - 24, ay - 36); ctx.lineTo(ax + 24, ay - 36); ctx.lineTo(ax + 4, ay - 3); ctx.lineTo(ax + 26, ay + 36); ctx.lineTo(ax - 26, ay + 36); ctx.lineTo(ax - 4, ay - 3); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.moveTo(ax - 14, ay - 28); ctx.lineTo(ax + 14, ay - 28); ctx.lineTo(ax, ay - 8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // espinas / cresta dorsal
    const top0 = -2.75, top1 = -.4;
    if (k === 'snowq') bdSpikes(ax, ay, 76, 60, top0, top1, 6, 22, 'rgba(215,242,255,.95)', 0, d);
    else if (k === 'celeste') bdSpikes(ax, ay, 76, 60, top0, top1, 5, 18, 'rgba(160,230,255,.9)', 0, d);
    else if (k === 'stonesp') bdSpikes(ax, ay, 76, 60, top0, top1, 6, 15, '#5c5c68', 0, d);
    else if (k === 'cryo') bdSpikes(ax, ay, 76, 60, top0, top1, 6, 24, '#ff8a2b', 1, d);
    else if (k === 'sandA') bdSpikes(ax, ay, 76, 60, top0, top1, 5, 14, '#f4e7b8', 0, d);
    else if (k === 'sandB') bdSpikes(ax, ay, 76, 60, top0 + .3, top1 - .3, 3, 14, '#6a3410', 0, d);
    else if (k === 'empress') bdSpikes(ax, ay, 76, 60, top0, top1, 7, 26, '#1b1424', 0, d);
    else if (k === 'widow') bdSpikes(ax, ay, 76, 60, top0, top1, 8, 28, '#2a0a10', 1, d);
  } else {
    ctx.save(); ctx.beginPath(); ctx.ellipse(hx, hy, 50, 44, 0, 0, 7); ctx.clip(); const hg = ctx.createLinearGradient(0, -122, 0, -34); hg.addColorStop(0, 'rgba(255,255,255,.2)'); hg.addColorStop(.5, 'rgba(255,255,255,0)'); hg.addColorStop(1, 'rgba(0,0,0,.35)'); ctx.fillStyle = hg; ctx.fillRect(hx - 52, -124, 104, 90); ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(d * 36, -102); ctx.quadraticCurveTo(d * 56, -116, d * 76, -98); ctx.stroke();
    ctx.fillStyle = '#0b0810'; for (const [px, py, r] of [[62, -52, 12], [52, -46, 10]]) { ctx.beginPath(); ctx.ellipse(d * px, py + Math.sin(t * 5 + px) * 1.2, 6, r, d * .35, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,60,90,.65)'; ctx.beginPath(); ctx.arc(d * 44, -106, 2.6, 0, 7); ctx.arc(d * 58, -108, 2.6, 0, 7); ctx.fill();
    const horn = (x0, y0, x1, y1, x2, y2, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(d * x0, y0); ctx.quadraticCurveTo(d * x1, y1, d * x2, y2); ctx.lineTo(d * (x0 + 9), y0 + 4); ctx.closePath(); ctx.fill(); };
    if (k === 'snowq') { ctx.fillStyle = 'rgba(225,246,255,.96)'; ctx.strokeStyle = '#7fb6d8'; ctx.lineWidth = 1.5; for (let i = 0; i < 5; i++) { const bx = d * (14 + i * 11), h = 22 + (i === 2 ? 14 : (i % 2) * -6); ctx.beginPath(); ctx.moveTo(bx - 5, -112 + Math.abs(i - 2) * 3); ctx.lineTo(bx, -112 - h + Math.abs(i - 2) * 3); ctx.lineTo(bx + 5, -112 + Math.abs(i - 2) * 3); ctx.closePath(); ctx.fill(); ctx.stroke(); } ctx.fillStyle = '#7fe0ff'; ctx.shadowColor = '#7fe0ff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(d * 36, -122, 3.2, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
    else if (k === 'celeste') { horn(20, -112, 22, -140, 40, -150, 'rgba(180,240,255,.95)'); horn(40, -114, 52, -138, 70, -140, 'rgba(150,225,255,.95)'); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(d * 24, -118); ctx.lineTo(d * 34, -144); ctx.stroke(); }
    else if (k === 'stonesp') { horn(18, -110, 14, -138, 34, -146, '#5a5a66'); horn(42, -116, 52, -140, 72, -138, '#6c6c78'); ctx.fillStyle = 'rgba(150,255,160,.5)'; ctx.beginPath(); ctx.arc(d * 30, -118, 3, 0, 7); ctx.fill(); }
    else if (k === 'cryo') { ctx.shadowColor = '#ff7a1c'; ctx.shadowBlur = 12; for (const [x0, c1, c2, x2, y2] of [[18, 6, 8, 40, -154], [44, 52, 62, 82, -144]]) { const fl = Math.sin(t * 8 + x0) * 3; horn(x0, -112, c1, -140 + fl, x2, y2 + fl, '#ff8a2b'); } ctx.shadowBlur = 0; ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.arc(d * 40, -118, 3, 0, 7); ctx.fill(); }
    else if (k === 'sandA') { ctx.fillStyle = '#f4e7b8'; ctx.strokeStyle = '#8a6a24'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(d * 52, -112); ctx.lineTo(d * 104, -134); ctx.lineTo(d * 62, -98); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#6a3410'; ctx.fillRect(d > 0 ? hx - 6 : hx - 14, -124, 20, 8); }
    else if (k === 'sandB') { horn(24, -112, 18, -134, 36, -146, '#6a3410'); horn(48, -114, 58, -134, 76, -136, '#6a3410'); }
    else if (k === 'sandC') { const sp = b.atk === 'spit' && (b.st === 'tele' || b.st === 'act'); ctx.fillStyle = sp ? 'rgba(190,255,80,.9)' : 'rgba(170,220,60,.55)'; for (let i = 0; i < (sp ? 5 : 2); i++) { const ph = (t * 1.6 + i * .37) % 1; ctx.beginPath(); ctx.ellipse(d * (72 + i * 2), -42 + ph * (sp ? 38 : 22), 3 - ph * 1.4, 5 - ph * 2, 0, 0, 7); ctx.fill(); } }
    else if (k === 'empress') { /* corona de obsidiana y oro: sobria e imponente */
      const bx = d * 34, by = -118, pts = [[-30, 0], [-26, -16], [-17, -5], [-9, -26], [-5, -8], [0, -38], [5, -8], [9, -26], [17, -5], [26, -16], [30, 0]];
      ctx.fillStyle = '#1a1226'; ctx.strokeStyle = '#6a4f96'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(bx - 30, by + 4); for (const [px, py] of pts) ctx.lineTo(bx + d * px, by + py); ctx.lineTo(bx + 30, by + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4a3868'; ctx.fillRect(bx - 31, by + 1, 62, 6); ctx.fillStyle = '#e0364d'; ctx.shadowColor = '#e0364d'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.moveTo(bx, by - 28); ctx.lineTo(bx + 4, by - 20); ctx.lineTo(bx, by - 12); ctx.lineTo(bx - 4, by - 20); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
    }
    else if (k === 'widow') {
      ctx.shadowColor = '#ff2a1a'; ctx.shadowBlur = 10; for (const [x0, c1, c2, x2, y2] of [[14, 0, 2, 26, -160], [38, 44, 50, 78, -154], [-2, -16, -18, -14, -150]]) { ctx.fillStyle = '#17101a'; ctx.beginPath(); ctx.moveTo(d * x0, -112); ctx.quadraticCurveTo(d * c1, -140, d * x2, y2); ctx.lineTo(d * (x0 + 10), -108); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#e02a1c'; ctx.beginPath(); ctx.moveTo(d * x2, y2); ctx.lineTo(d * (x2 + (x2 > x0 ? -5 : 4)), y2 + 15); ctx.lineTo(d * (x2 + 6), y2 + 12); ctx.closePath(); ctx.fill(); } ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,50,40,.85)'; for (const [px, py] of [[30, -96], [38, -112], [52, -112], [62, -98]]) { ctx.beginPath(); ctx.arc(d * px, py, 2.4, 0, 7); ctx.fill(); }
      if (b.atk === 'legs' && b.st === 'act') { const sw = Math.sin(Math.min(1, (b.sub || 0) / .7) * Math.PI * 3); ctx.lineCap = 'round'; for (const o of [0, 1]) { ctx.strokeStyle = '#120a14'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(d * 40, -80 + o * 14); ctx.lineTo(d * (110 + sw * 22), -120 + o * 30 + sw * 14); ctx.lineTo(d * (190 + sw * 36), -30 + o * 22); ctx.stroke(); ctx.strokeStyle = 'rgba(255,60,40,.7)'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#ff3a2a'; ctx.beginPath(); ctx.moveTo(d * (190 + sw * 36), -30 + o * 22); ctx.lineTo(d * (204 + sw * 36), -12 + o * 22); ctx.lineTo(d * (180 + sw * 36), -16 + o * 22); ctx.fill(); } }
      if (b.atk === 'web' && b.st === 'act') { const f = clamp((b.sub || 0) / .6, 0, 1); ctx.strokeStyle = `rgba(255,235,235,${.4 + .5 * f})`; ctx.lineWidth = 1.6; for (let q = -3; q <= 3; q++) { ctx.beginPath(); ctx.moveTo(d * 70, -56); ctx.lineTo(d * (640 - f * 120), -56 + q * 14); ctx.stroke(); } for (let q = 1; q < 6; q++) { ctx.beginPath(); ctx.ellipse(d * (70 + q * 100), -56, 10 + q * 3, 14 + q * 6, 0, -1.2, 1.2); ctx.stroke(); } }
    }
    else if (k === 'queen') { ctx.fillStyle = '#f2c14e'; ctx.strokeStyle = '#8a5a10'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(d * 10, -112); for (let i = 0; i < 4; i++) { ctx.lineTo(d * (10 + i * 15 + 7), -136 - (i % 2 ? 4 : 0)); ctx.lineTo(d * (10 + i * 15 + 15), -112); } ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e0364d'; ctx.shadowColor = '#e0364d'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(d * 32, -120, 3.2, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
  }
  ctx.restore();
}
function bossPose(b) {
  const now = performance.now(), dt = Math.min(.05, (now - (b._lt || now)) / 1000); b._lt = now;
  const d = b.dir || 1, st = b.st, atk = b.atk, tp = (st === 'tele' && b.tele0) ? clamp(1 - b.t / b.tele0, 0, 1) : 0, ease = tp * tp * (3 - 2 * tp);
  const mv = Math.min(1, Math.abs(b.vx || 0) / 180) * (st === 'act' || st === 'tele' ? 1 : .35);
  b._gp = (b._gp || 0) + dt * (2 + mv * 13);
  const air = b.yo > 6; if (st === 'enter') b._ent = 1;
  if (b._air && !air) { b._sq = b._ent ? .45 : .3; b._sqM = b._sq; b._ent = 0; } b._air = air; b._sq = Math.max(0, (b._sq || 0) - dt);
  let sx = 1, sy = 1, lean = 0, shk = 0;
  const br = Math.sin(G.t * 2.4 + b.x * .01) * .022; sy += br; sx -= br * .5;
  if (st === 'enter') { sy += .1; sx -= .05; }
  else if (st === 'tele') {
    if (atk === 'charge') { lean -= d * .16 * ease; sy -= .10 * ease; sx += .05 * ease; shk = 1.8 * tp; }
    else if (atk === 'leap') { sy -= .22 * ease; sx += .12 * ease; shk = 1.2 * tp; }
    else if (atk === 'scream' || atk === 'roar' || atk === 'gaze' || atk === 'web' || atk === 'legs') { sy += .09 * ease; lean -= d * .07 * ease; shk = 1.5 * tp; }
    else if (atk === 'roll') { sy -= .16 * ease; sx += .1 * ease; shk = 1.5 * tp; }
    else { sy -= .06 * ease + Math.sin(G.t * 14) * .012 * tp; sx += .03 * ease; }
  }
  else if (st === 'act') { if (atk === 'legs') { lean += d * .1 * Math.sin(Math.min(1, (b.sub || 0) / .7) * Math.PI * 2); sy -= .03; } else if (atk === 'charge') { lean += d * .13; sy -= .04; sx += .04; } else if (air) { sy += .12; sx -= .06; lean += d * .1; } }
  if (b._sq > 0) { const q = b._sq / (b._sqM || .3); sy -= .2 * q; sx += .12 * q; }
  if (b.flash > 0) { const f = Math.min(1, b.flash / .1); lean -= d * .06 * f; sx += .03 * f; }
  if (st === 'dying') shk = 2.5 + Math.sin(G.t * 40) * 2.5;
  return { sx, sy, lean, shk: shk * Math.sin(G.t * 60), mv, gp: b._gp };
}
function cDrawBoss(b) {
  if (b.key === 'oneguy') return cDrawOneGuy(b);
  if (!b.alive && b.st !== 'dying') return; const x = sx(b.x), y = GY - b.yo, d = b.dir, T = b.d, kd = b.st === 'dying' ? 1 - Math.max(0, b.t) / 2.6 : 0;
  let al = 1; if (T.invis) al = b.reveal > 0 ? 1 : (b.flash > 0 ? .5 : .13 + .05 * Math.sin(G.t * 3 + b.x * .01)); else if (b.atk === 'ceil' && b.st === 'act' && b.yo > 60) al = 0;
  // telegrafías
  ctx.save();
  if (b.st === 'tele') {
    const a = .12 + .12 * Math.sin(G.t * 18);
    if (b.atk === 'charge') { ctx.fillStyle = `rgba(255,60,80,${a})`; ctx.fillRect(d > 0 ? x : x - 700, GY - 80, 700, 80); }
    else if (b.atk === 'leap') { const tx = sx(P.x + 14); ctx.fillStyle = `rgba(255,60,80,${a + .1})`; ctx.beginPath(); ctx.ellipse(tx, GY + 2, 90, 12, 0, 0, 7); ctx.fill(); }
    else if (b.atk === 'gaze') { ctx.fillStyle = `rgba(200,200,255,${a})`; ctx.fillRect(d > 0 ? x : x - 760, GY - 150, 760, 150); }
    else if (b.atk === 'roll') { ctx.fillStyle = `rgba(255,60,80,${a})`; ctx.fillRect(0, GY - 70, W, 70); }
    else if (b.atk === 'legs') { ctx.fillStyle = `rgba(255,50,40,${a + .06})`; ctx.beginPath(); ctx.ellipse(x + d * b.w * .6, GY - 2, b.w * .65, 16, 0, 0, 7); ctx.fill(); }
    else if (b.atk === 'web') { ctx.fillStyle = `rgba(255,120,120,${a * .8})`; ctx.fillRect(d > 0 ? x : x - 640, GY - 70, 640, 70); ctx.strokeStyle = `rgba(255,255,255,${a * 2})`; ctx.lineWidth = 1.5; for (let q = 1; q < 6; q++) { const wx = x + d * q * 106; ctx.beginPath(); ctx.moveTo(wx, GY - 70); ctx.lineTo(wx, GY); ctx.stroke(); } }
    else { ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.fillRect(x - 40, GY - 160, 80, 6); }
  }
  if (b.atk === 'ceil' && b.st === 'act') { const sxp = sx(b.ph === 0 ? b.x : (b.shX || b.x)); const k = b.ph === 2 ? 1 : .5; ctx.fillStyle = `rgba(0,0,0,${.3 + .3 * k})`; ctx.beginPath(); ctx.ellipse(sxp, GY + 2, 90 * k + 30, 12, 0, 0, 7); ctx.fill(); }
  ctx.restore();
  const po = b.rolling ? { sx: 1, sy: 1, lean: 0, shk: 0, mv: 1, gp: b.anim } : bossPose(b);
  if (al > .25) { ctx.save(); ctx.globalAlpha = .28 * al * (1 - Math.min(.7, b.yo / 500)); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x, GY + 3, b.w * .62 * (1 - Math.min(.5, b.yo / 600)) * (b.rolling ? .8 : 1), 9, 0, 0, 7); ctx.fill(); ctx.restore(); }
  ctx.save(); ctx.globalAlpha = al; ctx.translate(x + po.shk, y); ctx.rotate(po.lean); ctx.scale(po.sx, po.sy); if (b.flash > 0) ctx.globalAlpha = al * .7;
  if (kd > 0) { const sc = 1 + .5 * kd + Math.sin(b.anim * 3) * .02 * (1 + kd * 3); ctx.scale(sc, sc); }
  const sc0 = b.w / 200; ctx.scale(sc0, sc0);
  if (b.rolling) {
    ctx.rotate(b.anim * d * .8); ctx.fillStyle = T.col2; ctx.beginPath(); ctx.arc(0, -60, 60, 0, 7); ctx.fill(); ctx.fillStyle = T.col; ctx.beginPath(); ctx.arc(0, -60, 46, 0, 7); ctx.fill();
    ctx.strokeStyle = '#0b0810'; ctx.lineWidth = 8; ctx.lineCap = 'round'; for (let i = 0; i < 8; i++) { const a = i * .785; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 58, -60 + Math.sin(a) * 58); ctx.lineTo(Math.cos(a) * 82, -60 + Math.sin(a) * 82); ctx.stroke(); }
  } else if (b.key === 'sandD') {
    cDrawSandD(b, d);
  } else {
    ctx.strokeStyle = (b.key === 'stonesp' ? '#2c2c36' : '#0b0810'); ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1, k = i % 4, pp = po.gp + (k % 2) * Math.PI + (side > 0 ? Math.PI * .5 : 0) + k * .35, sw = Math.sin(pp) * (2 + po.mv * 15), lf = Math.max(0, Math.cos(pp)) * (1 + po.mv * 13), ph = Math.sin(b.anim + i) * 2.5; ctx.beginPath(); ctx.moveTo(side * 30, -70); ctx.lineTo(side * (95 + k * 12) + sw * .4 * side, -150 + k * 18 + ph - lf * .8); ctx.lineTo(side * (150 + k * 18) + sw, -4 - lf); ctx.stroke();
      {
        const kx = side * (95 + k * 12) + sw * .4 * side, ky = -150 + k * 18 + ph - lf * .8, fx = side * (150 + k * 18) + sw, fy = -4 - lf, hl = BHL[b.key] || 'rgba(255,255,255,.2)';
        ctx.save(); ctx.strokeStyle = hl; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(side * 30, -72); ctx.lineTo(kx, ky - 2); ctx.lineTo(fx, fy - 2); ctx.stroke(); ctx.fillStyle = '#0b0810'; ctx.beginPath(); ctx.arc(kx, ky, 8, 0, 7); ctx.fill(); ctx.fillStyle = hl; ctx.beginPath(); ctx.arc(kx - 1, ky - 1, 3, 0, 7); ctx.fill(); ctx.restore();
      }
    }
    const ab = ctx.createRadialGradient(-d * 60, -90, 10, -d * 60, -90, 90); ab.addColorStop(0, b.key === 'empress' ? '#5a3a78' : T.col); ab.addColorStop(1, T.col2); ctx.fillStyle = ab; ctx.beginPath(); ctx.ellipse(-d * 62, -82, 78, 62, 0, 0, 7); ctx.fill(); bossDeco(b, d, T, 'A');
    if (T.shell && b.exposed <= 0 && !(b.key === 'empress' && b.phase === 2)) {
      const emp = b.key === 'empress'; let sg = ctx.createLinearGradient(0, -146, 0, -20); if (emp) { sg.addColorStop(0, '#4d4560'); sg.addColorStop(.45, '#1f1829'); sg.addColorStop(1, '#07050c'); } else { sg.addColorStop(0, '#8d95a6'); sg.addColorStop(.5, '#555c6c'); sg.addColorStop(1, '#2c313c'); }
      if (emp) { /* caparazón de obsidiana pulida: placas oscuras con brillo violeta, sin líneas doradas */
        const cx0 = d * 4, cy0 = -82, pu = .65 + .35 * Math.sin(G.t * 3);
        sg = ctx.createLinearGradient(0, -146, 0, -20); sg.addColorStop(0, '#6a5690'); sg.addColorStop(.4, '#2c2140'); sg.addColorStop(1, '#0a0710');
        ctx.fillStyle = sg; ctx.strokeStyle = '#08050d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(cx0, cy0, 118, 60, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.save(); ctx.beginPath(); ctx.ellipse(cx0, cy0, 117, 59, 0, 0, 7); ctx.clip();
        for (let q = 0; q < 5; q++) { const gx = cx0 - d * 96 + d * q * 48; ctx.fillStyle = q % 2 ? 'rgba(0,0,0,.22)' : 'rgba(120,90,170,.10)'; ctx.beginPath(); ctx.moveTo(gx, -146); ctx.quadraticCurveTo(gx + d * 16, cy0, gx, -18); ctx.lineTo(gx + d * 26, -18); ctx.quadraticCurveTo(gx + d * 42, cy0, gx + d * 26, -146); ctx.closePath(); ctx.fill(); }
        const sh = ctx.createLinearGradient(0, -146, 0, -100); sh.addColorStop(0, 'rgba(210,185,255,.38)'); sh.addColorStop(1, 'rgba(210,185,255,0)'); ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(cx0 - d * 8, -112, 92, 30, 0, 0, 7); ctx.fill();
        ctx.restore();
        const gc = ['#9fe0ff', '#ff7a2b', '#7dff4a', '#ffe85a'];
        for (let q = 0; q < 4; q++) { const gx = -d * (96 - q * 26), gy = -92 + Math.abs(q - 1.5) * 6; ctx.fillStyle = '#120b1c'; ctx.beginPath(); ctx.arc(gx, gy, 9, 0, 7); ctx.fill(); ctx.fillStyle = gc[q]; ctx.shadowColor = gc[q]; ctx.shadowBlur = 12 * pu; ctx.globalAlpha = .8 + .2 * pu; ctx.beginPath(); ctx.arc(gx, gy, 5.4, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(gx - 1.6, gy - 1.8, 1.7, 0, 7); ctx.fill(); }
      } else {
        ctx.fillStyle = sg; ctx.strokeStyle = emp ? '#b8913a' : '#1a1d24'; ctx.lineWidth = emp ? 3.5 : 3; ctx.beginPath(); ctx.ellipse(d * 4, -82, 118, 60, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-d * 20, -140); ctx.lineTo(-d * 20, -24); ctx.moveTo(d * 40, -138); ctx.lineTo(d * 40, -26); ctx.moveTo(-d * 70, -128); ctx.lineTo(-d * 70, -36); ctx.moveTo(d * 84, -122); ctx.lineTo(d * 84, -42); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.10)'; ctx.beginPath(); ctx.ellipse(d * 4, -104, 96, 14, 0, 0, 7); ctx.fill(); if (emp) {
          ctx.strokeStyle = 'rgba(200,160,70,.4)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(d * 4, -82, 106, 49, 0, 0, 7); ctx.stroke(); ctx.beginPath(); for (let q = 0; q < 5; q++) { const gx = -d * (110 - q * 14); ctx.moveTo(gx, -120 + q * 4); ctx.lineTo(gx - d * 6, -82); ctx.lineTo(gx, -44 - q * 4); } ctx.stroke();
          const gc = ['#9fe0ff', '#ff7a2b', '#7dff4a', '#ffe85a'], pu = .65 + .35 * Math.sin(G.t * 3); for (let q = 0; q < 4; q++) { const gx = -d * (104 - q * 24), gy = -88 + Math.abs(q - 1.5) * 5; ctx.fillStyle = '#0a0710'; ctx.strokeStyle = '#b8913a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(gx, gy, 8, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = gc[q]; ctx.shadowColor = gc[q]; ctx.shadowBlur = 10 * pu; ctx.globalAlpha = .75 + .25 * pu; ctx.beginPath(); ctx.arc(gx, gy, 4.6, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.shadowBlur = 0; }
        }
      }
      ctx.fillStyle = '#ff5a5a'; ctx.shadowColor = '#ff5a5a'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(-d * 124, -76, 7 + Math.sin(G.t * 8) * 2, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    }
    ctx.fillStyle = T.col2; ctx.beginPath(); ctx.ellipse(d * 34, -78, 50, 44, 0, 0, 7); ctx.fill(); bossDeco(b, d, T, 'H');
    const glow = b.st === 'tele' && b.atk === 'gaze' ? '#ffffff' : '#ff3a5a'; ctx.fillStyle = glow; ctx.shadowColor = glow; ctx.shadowBlur = 14; const bl = (G.t + b.x * .003) % 4.1 < .13 ? .2 : 1, ep = b.st === 'tele' ? 1.3 * Math.min(1, 1 - b.t / (b.tele0 || 1)) : 0, lk = clamp((P.x + 14 - b.x) / 260, -1, 1) * 1.8;
    for (let i = 0; i < 4; i++) { const ex = d * (50 + (i % 2) * 12), ey = -92 + Math.floor(i / 2) * 14; ctx.beginPath(); ctx.ellipse(ex, ey, 5 + ep, (5 + ep) * bl, 0, 0, 7); ctx.fill(); }
    ctx.shadowBlur = 0; if (bl > .5) { ctx.fillStyle = '#16000a'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(d * (50 + (i % 2) * 12) + lk, -92 + Math.floor(i / 2) * 14, 1.9, 0, 7); ctx.fill(); } }
    ctx.fillStyle = '#efe6d6'; ctx.beginPath(); ctx.moveTo(d * 70, -64); ctx.lineTo(d * 78, -42); ctx.lineTo(d * 62, -60); ctx.fill();
    if (b.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(.6, b.flash * 6) + ')'; ctx.beginPath(); ctx.ellipse(-d * 62, -82, 78, 62, 0, 0, 7); ctx.ellipse(d * 34, -78, 50, 44, 0, 0, 7); ctx.fill(); }
    if (T.invis && !(b.reveal > 0)) { /* camuflaje: contorno que ondula + ojos visibles para poder seguirla */
      ctx.save(); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(205,215,235,' + (.28 + .12 * Math.sin(G.t * 5)) + ')'; ctx.lineWidth = 2.5; ctx.setLineDash([9, 11]); ctx.lineDashOffset = -G.t * 36;
      ctx.beginPath(); ctx.ellipse(-d * 62, -82, 78, 62, 0, 0, 7); ctx.moveTo(d * 84, -78); ctx.ellipse(d * 34, -78, 50, 44, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(190,205,230,.16)'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); for (let x = -150; x <= 110; x += 10) { const yy = -154 - i * 14 + Math.sin(x * .09 + G.t * 4 + i * 1.7) * 3.5; x === -150 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy); } ctx.stroke(); }
      ctx.fillStyle = '#ff3a5a'; ctx.shadowColor = '#ff3a5a'; ctx.shadowBlur = 16; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(d * (50 + (i % 2) * 12), -92 + Math.floor(i / 2) * 14, 4.2, 4.2 * bl, 0, 0, 7); ctx.fill(); } ctx.shadowBlur = 0; ctx.restore();
    }
    if (T.invis && b.reveal > 0) { /* revelada por el ácido: cuerpo teñido, grietas que brillan y gotas (sin contorno duro) */
      const rk = Math.min(1, b.reveal), pu = .5 + .5 * Math.sin(G.t * 9);
      ctx.save(); ctx.beginPath(); ctx.ellipse(-d * 62, -82, 78, 62, 0, 0, 7); ctx.moveTo(d * 84, -78); ctx.ellipse(d * 34, -78, 50, 44, 0, 0, 7); ctx.clip();
      const tg = ctx.createLinearGradient(0, -146, 0, -20); tg.addColorStop(0, 'rgba(150,255,110,' + .22 * rk + ')'); tg.addColorStop(1, 'rgba(40,160,60,' + .38 * rk + ')'); ctx.fillStyle = tg; ctx.fillRect(-170, -150, 340, 140);
      ctx.strokeStyle = 'rgba(170,255,120,' + (.55 + .35 * pu) * rk + ')'; ctx.shadowColor = '#8dff5a'; ctx.shadowBlur = 10; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-d * 100, -118); ctx.lineTo(-d * 78, -92); ctx.lineTo(-d * 92, -64); ctx.lineTo(-d * 64, -44); ctx.moveTo(-d * 40, -134); ctx.lineTo(-d * 50, -100); ctx.lineTo(-d * 28, -78); ctx.lineTo(-d * 38, -48); ctx.moveTo(-d * 4, -118); ctx.lineTo(-d * 16, -88); ctx.lineTo(d * 4, -60); ctx.moveTo(d * 20, -112); ctx.lineTo(d * 32, -92); ctx.lineTo(d * 24, -70); ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.fillStyle = 'rgba(150,255,100,' + .75 * rk + ')'; ctx.shadowColor = '#8dff5a'; ctx.shadowBlur = 8; for (let q = 0; q < 4; q++) { const ph = (G.t * 1.1 + q * .27) % 1, gx = -d * (30 + q * 28), gy = -26 + ph * 26; ctx.globalAlpha = (1 - ph) * rk; ctx.beginPath(); ctx.ellipse(gx, gy, 3 - ph, 5 - ph * 2, 0, 0, 7); ctx.fill(); } ctx.restore();
    }
    if (b.atk === 'scream' && b.st === 'act') { ctx.strokeStyle = 'rgba(160,230,255,.6)'; ctx.lineWidth = 3; for (let r = 1; r <= 3; r++) { ctx.beginPath(); ctx.arc(d * 70, -60, 20 + r * 30 + (G.t * 120) % 30, -.8, .8); ctx.stroke(); } }
  }
  ctx.restore();
}
function cDrawFrozen() {
  const fz = Math.max(P.blind || 0, (P.stuckWeb && P.stuckWeb.frost) || P.stuckIce ? P.stuck : 0); if (!(fz > 0)) return;
  const a = clamp(fz / .8, 0, 1), x = sx(P.x) - 4, y = P.y - 6, w = 36, h = 60;
  ctx.save(); ctx.globalAlpha = .5 * a + .2; const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#e6f8ff'); g.addColorStop(.5, '#8fd4f5'); g.addColorStop(1, '#4da0d6'); ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x + 6, y); ctx.lineTo(x + w - 6, y + 3); ctx.lineTo(x + w + 2, y + h * .4); ctx.lineTo(x + w - 3, y + h); ctx.lineTo(x + 5, y + h - 2); ctx.lineTo(x - 2, y + h * .55); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = Math.min(1, .4 + a); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x + 10, y + 8); ctx.lineTo(x + 18, y + 24); ctx.lineTo(x + 12, y + 40); ctx.moveTo(x + 26, y + 12); ctx.lineTo(x + 20, y + 30); ctx.stroke();
  ctx.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const t = G.t * 2 + i * 1.7; ctx.fillRect(x + 4 + (i * 9) % 30, y + 6 + (i * 13 + 8 + Math.sin(t) * 6) % 48, 2, 2); }
  ctx.restore();
}
function cDrawHero() {
  if (P.petri > 0) ctx.globalAlpha = .95;
  const f = P.face, cx = sx(P.x) + 14, fy = P.y + 48;
  if (P.cape > 0 || P.capeOwn) { ctx.save(); ctx.fillStyle = P.cape > 0 ? 'rgba(255,90,30,.85)' : 'rgba(110,60,50,.8)'; if (P.cape > 0) { ctx.shadowColor = '#ff6a1c'; ctx.shadowBlur = 10; } ctx.beginPath(); const sw = Math.sin(G.t * 8) * 4 + (P.on ? Math.abs(P.vx) * .03 : 8); ctx.moveTo(cx - f * 6, fy - 40); ctx.lineTo(cx - f * (22 + sw), fy - 8 + sw); ctx.lineTo(cx - f * 4, fy - 14); ctx.fill(); ctx.restore(); }
  if (C.board) {
    ctx.save(); const col = C.theme === 'city' ? '#f2f6ff' : '#2b2233', by = fy + 4, bob2 = Math.sin(G.t * 5) * 1.2; ctx.translate(cx, by + bob2); ctx.rotate(-f * (.03 + (P.on ? 0 : -.06))); ctx.scale(f, 1);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 5; i++) { const t2 = (G.t * 3 + i * .2) % 1; ctx.globalAlpha = 1 - t2; ctx.beginPath(); ctx.arc(-34 - t2 * 40, 4 - t2 * 10 + (i % 2) * 3, 3 - t2 * 2, 0, 7); ctx.fill(); } ctx.globalAlpha = 1;
    ctx.fillStyle = col; ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2; ctx.shadowColor = '#000'; ctx.shadowBlur = 6; ctx.beginPath(); ctx.moveTo(-32, 1); ctx.quadraticCurveTo(-34, 7, -22, 7); ctx.lineTo(24, 7); ctx.quadraticCurveTo(38, 7, 40, -5); ctx.quadraticCurveTo(10, 0, -32, 1); ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(-18, 2, 36, 2); ctx.restore();
  }
  if (typeof cIceAura === 'function' && cIceAura()) { ctx.save(); ctx.strokeStyle = 'rgba(160,225,255,' + (.28 + .1 * Math.sin(G.t * 3)) + ')'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.lineDashOffset = -G.t * 20; ctx.beginPath(); ctx.ellipse(cx, GY + 2, 170, 14, 0, 0, 7); ctx.stroke(); ctx.restore(); }
  cDrawHeroA(P);
  if (P.sword !== 'stick' && P.atkT > 0) { const SC = { fire: '#ff8a2b', sice: '#9fe0ff', sacid: '#8bff3a', sbolt: '#ffe85a' }, col = SC[P.sword] || '#fff'; ctx.strokeStyle = col; ctx.lineWidth = 6; ctx.shadowColor = col; ctx.shadowBlur = 18; ctx.beginPath(); ctx.arc(cx + f * 6, fy - 24, 54, f > 0 ? -1.1 : Math.PI - .5, f > 0 ? .5 : Math.PI + 1.1); ctx.stroke(); ctx.shadowBlur = 0; }
  if (capeSurf()) {
    ctx.save(); const gl = P.umb, fl = Math.sin(G.t * 9) * 3; ctx.translate(cx, gl ? P.y - 8 : P.y + 14); ctx.fillStyle = '#c4262e'; ctx.strokeStyle = '#7a1219'; ctx.lineWidth = 2; ctx.beginPath();
    if (gl) { ctx.moveTo(-44, 6 + fl); ctx.quadraticCurveTo(-26, -34, 0, -30); ctx.quadraticCurveTo(26, -34, 44, 6 - fl); ctx.quadraticCurveTo(22, -4, 0, 4); ctx.quadraticCurveTo(-22, -4, -44, 6 + fl); }
    else { const b = -f; ctx.moveTo(-b * 4, -16); ctx.quadraticCurveTo(b * 22, -14 + fl, b * (38 + fl), 4 + fl); ctx.lineTo(b * 26, 12 + fl); ctx.quadraticCurveTo(b * 8, 8, b * 2, 10); ctx.closePath(); }
    ctx.fill(); ctx.stroke(); if (gl) { ctx.strokeStyle = '#e8c46a'; ctx.beginPath(); ctx.moveTo(-30, -8); ctx.lineTo(30, -8); ctx.stroke(); } ctx.restore();
  }
  if (P.umb && !capeSurf()) { ctx.save(); ctx.translate(cx, P.y - 6); ctx.fillStyle = '#e8c46a'; ctx.beginPath(); ctx.arc(0, 0, 36, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#b8893a'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(i * 24, 0, 12, 0, Math.PI); ctx.fill(); } ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 30); ctx.stroke(); ctx.restore(); }
  if (P.dive === 2) { ctx.strokeStyle = 'rgba(255,200,120,.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx - 8, P.y - 60); ctx.lineTo(cx - 8, P.y - 6); ctx.moveTo(cx + 8, P.y - 70); ctx.lineTo(cx + 8, P.y - 10); ctx.stroke(); }
  if (P.lift > 0) { ctx.fillStyle = 'rgba(200,180,255,.8)'; ctx.font = '700 13px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText((P.char === 'p2' || capeSurf()) ? (capeSurf() ? '¡SALTA: capa!' : '¡SALTA: paraguas!') : '¡GOLPÉALAS!', cx, P.y - 40); ctx.textAlign = 'left'; }
  ctx.globalAlpha = 1;
}
function cDrawDoor(gx) {
  const x = gx - 10, top = GY - 190; ctx.fillStyle = '#2a2230'; ctx.fillRect(x - 24, top, 24, 190); ctx.fillRect(x + 80, top, 24, 190); ctx.fillRect(x - 24, top - 22, 128, 30);
  ctx.fillStyle = '#080510'; ctx.fillRect(x, top + 8, 80, 182); ctx.strokeStyle = '#8a3a1a'; ctx.lineWidth = 3; ctx.strokeRect(x - 24, top - 22, 128, 212);
  const g = ctx.createRadialGradient(x + 40, GY - 80, 10, x + 40, GY - 80, 110); g.addColorStop(0, 'rgba(255,90,40,.35)'); g.addColorStop(1, 'rgba(255,90,40,0)'); ctx.fillStyle = g; ctx.fillRect(x - 60, top - 20, 200, 220);
}
function cDrawProgress() {
  if (!(C.k === 'run' || C.k === 'surf') || !C.gate) return; const x0 = 300, w = 360, y = 20, tot = C.pgate || C.gate, px = x0 + clamp(P.x / tot, 0, 1) * w;
  ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x0 - 6, y - 8, w + 12, 16); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x0, y - 1.5, w, 3);
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(x0, y - 1.5, px - x0, 3); ctx.font = '700 10px Chakra Petch,sans-serif'; ctx.textAlign = 'center';
  for (const sh of C.shops) { const sxp = x0 + clamp(sh.x / tot, 0, 1) * w; ctx.fillStyle = '#7bd36b'; ctx.fillRect(sxp - 4, y - 5, 8, 10); ctx.fillStyle = '#0a0a0a'; ctx.fillText('$', sxp, y + 3.5); }
  ctx.fillStyle = C.bossNext ? (C.subNext ? '#ffb060' : '#ff5a5a') : '#efe6d6'; ctx.fillText(C.bossNext ? '☠' : '⚑', x0 + w + 2, y + 4);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, y, 4.5, 0, 7); ctx.fill(); ctx.restore();
}
function cDrawBossSign() {
  if (!(C.k === 'run' && C.bossNext && !C.subNext)) return; const gx = sx(C.gate); if (gx < -120 || gx > W + 120) return;
  ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#ff7a5a'; ctx.font = '700 20px Chakra Petch,sans-serif'; ctx.shadowColor = '#ff3a1a'; ctx.shadowBlur = 10; ctx.fillText('☠ PUERTA DEL JEFE ☠', gx + 30, GY - 225); ctx.restore();
}
function cDrawProjs() {
  for (const p of G.projs) {
    const x = sx(p.x), k = p.k, col = { fire: '#ff9a3a', lava: '#ff5a14', acid: '#8cff4a', stone: '#9a8e80', rock: '#8a8296', snow: '#eaf6ff', ice: '#9fe0ff', shard: '#7fe3ff' }[k];
    if (k === 'snow' || k === 'shard' || k === 'ice') {
      ctx.save(); ctx.translate(x, p.y); ctx.rotate(G.t * 5 + p.x * .02); const c = col || '#cfeeff'; ctx.shadowColor = c; ctx.shadowBlur = 10; ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      if (k === 'snow') { for (let i = 0; i < 3; i++) { ctx.rotate(1.047); ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke(); } ctx.fillStyle = '#2a6ab0'; ctx.beginPath(); ctx.arc(0, 0, 2.5, 0, 7); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(6, 0); ctx.lineTo(0, 10); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#1c4a78'; ctx.lineWidth = 1.2; ctx.stroke(); }
      ctx.restore();
    }
    else if (col) drawShot(p, x, k);
    else { const r = p.k === 'bweb' ? 12 : 7; ctx.fillStyle = 'rgba(190,200,220,.9)'; ctx.strokeStyle = '#6a6a88'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, p.y, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x - r, p.y); ctx.lineTo(x + r, p.y); ctx.moveTo(x, p.y - r); ctx.lineTo(x, p.y + r); ctx.moveTo(x - r * .7, p.y - r * .7); ctx.lineTo(x + r * .7, p.y + r * .7); ctx.stroke(); }
  }
  for (const f of G.fx) {
    if (drawWeaponFx(f)) continue; const x = sx(f.x), a = clamp(f.t / .8, 0, 1);
    if (f.k === 'bolt') { ctx.save(); ctx.globalAlpha = Math.min(1, f.t * 3); ctx.strokeStyle = '#fff'; ctx.shadowColor = '#ffe85a'; ctx.shadowBlur = 20; ctx.lineWidth = 4; for (const bx of f.xs) { let yy = 0, xx = sx(bx); ctx.beginPath(); ctx.moveTo(xx, 0); while (yy < GY) { yy += 40; xx += rnd(-18, 18); ctx.lineTo(xx, Math.min(yy, GY)); } ctx.stroke(); } ctx.restore(); }
    else if (f.k === 'shock') { ctx.strokeStyle = `rgba(255,200,150,${a})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, GY, f.r * (1 - f.t / .6), 18, 0, 0, 7); ctx.stroke(); }
    else if (f.k === 'cone') { const g = ctx.createLinearGradient(x, 0, x + f.dir * f.range, 0); ctx.fillStyle = `rgba(${f.col},${clamp(f.t * 2, 0, .5)})`; ctx.beginPath(); const cx0 = sx(f.x); ctx.moveTo(cx0, f.y); ctx.lineTo(cx0 + f.dir * f.range, f.y - f.range * .35); ctx.lineTo(cx0 + f.dir * f.range, f.y + f.range * .35); ctx.fill(); }
    else if (f.k === 'gore') { const age = 1.6 - f.t; for (let i = 0; i < 30; i++) { const an = i * .9 + .3, v = 120 + (i * 53 % 260), px = x + Math.cos(an) * v * age, py = GY - 80 + Math.sin(an) * v * age * .8 + 700 * age * age; if (py > GY + 4) continue; ctx.fillStyle = i % 3 ? '#6a2a74' : '#c93fb0'; ctx.beginPath(); ctx.arc(px, py, 3 + (i % 4) * 1.6, 0, 7); ctx.fill(); } }
    else if (f.k === 'armorfx') {
      const age = .9 - f.t, px = sx(P.x) + 14, py = P.y + 24; ctx.strokeStyle = `rgba(${f.col},${clamp(f.t * 1.4, 0, 1)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py, 18 + age * 110, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(px, py, 10 + age * 60, 0, 7); ctx.stroke();
      ctx.fillStyle = `rgba(${f.col},${clamp(f.t * 1.2, 0, 1)})`; for (let i = 0; i < 8; i++) { const an = i * .785 + age * 3, rr = 20 + age * 70; ctx.fillRect(px + Math.cos(an) * rr - 2, py + Math.sin(an) * rr - 2 - age * 30, 4, 4); }
    }
    else if (f.k === 'debris') { ctx.fillStyle = `rgba(200,190,210,${a})`; for (let i = 0; i < 5; i++) ctx.fillRect(x + i * 14 - 30, GY - 220 + (1.2 - f.t) * 400 + i * 20, 10, 10); }
  }
  ctx.font = '700 15px Chakra Petch, sans-serif'; ctx.textAlign = 'center';
  drawFloatTexts(C.swimV ? C.camY : 0);
}
function cOverlays() {
  const cx = sx(P.x) + 14, cy = P.y + 24;
  if (C.theme === 'forest') {
    const dk = P.lampOn ? .5 : .62; const rg = ctx.createRadialGradient(cx, cy, 70, cx, cy, 420); rg.addColorStop(0, 'rgba(0,12,4,0)'); rg.addColorStop(1, `rgba(0,12,4,${dk})`); ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
    if (P.lampOn) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; const lg = ctx.createLinearGradient(cx, 0, cx + P.face * 420, 0); lg.addColorStop(0, 'rgba(255,245,170,.5)'); lg.addColorStop(1, 'rgba(255,245,170,0)'); ctx.fillStyle = lg; ctx.beginPath(); ctx.moveTo(cx + P.face * 14, cy - 4); ctx.lineTo(cx + P.face * 420, cy - 120); ctx.lineTo(cx + P.face * 420, cy + 100); ctx.fill(); ctx.restore(); }
  }
  if (P.petri > 0) { const wb = P.petriWeb > 0; ctx.fillStyle = wb ? 'rgba(255,90,90,.22)' : 'rgba(150,150,170,.35)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = wb ? '#ffd0d0' : '#e0e0f0'; ctx.font = '700 26px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(wb ? '¡Paralizado por la telaraña!' : '¡Petrificado!', W / 2, 110); ctx.textAlign = 'left'; }
  if (P.terror > 0) { const v = ctx.createRadialGradient(W / 2, H / 2, 160, W / 2, H / 2, 560); v.addColorStop(0, 'rgba(120,40,160,0)'); v.addColorStop(1, 'rgba(120,40,160,.45)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H); }
  if (P.poison > 0) { ctx.fillStyle = 'rgba(100,220,70,.12)'; ctx.fillRect(0, 0, W, H); }
  if (P.burn > 0) { ctx.fillStyle = 'rgba(255,100,20,.12)'; ctx.fillRect(0, 0, W, H); }
  if (C.blizz > 0) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; for (let i = 0; i < 40; i++) { const x = ((i * 97 + G.t * 900) % (W + 200)) - 100, y = (i * 53) % H; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 50, y + 8); ctx.stroke(); } ctx.fillStyle = 'rgba(220,235,255,.2)'; ctx.fillRect(0, 0, W, H); }
  ctx.textAlign = 'center';
  if (P.sword === 'sbolt' && P.bc > 0) { ctx.fillStyle = '#ffe85a'; ctx.font = '700 16px Chakra Petch,sans-serif'; ctx.fillText('Combo de rayos ' + P.bc + '/15', W / 2, H - 28); }
  if (C.qte) { ctx.fillStyle = 'rgba(0,20,50,.55)'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#bfe8ff'; ctx.font = '700 28px Chakra Petch, sans-serif'; ctx.fillText('¡Arañas acuáticas! Pulsa SALTAR / ATACAR rápido', W / 2, 200); ctx.fillStyle = '#000'; ctx.fillRect(W / 2 - 150, 230, 300, 18); ctx.fillStyle = '#7fd0ff'; ctx.fillRect(W / 2 - 150, 230, 300 * (1 - C.qte.need / 14), 18); }
  if (C.k === 'defense' && !C.done) { ctx.fillStyle = '#efe6d6'; ctx.font = '700 14px Chakra Petch,sans-serif'; ctx.fillText('Hilos cortados / secuestradoras: ' + (C.sk || 0) + ' de ' + C.total + ' · arma activa: ' + (P.weapons[P.wi] ? WEAP[P.weapons[P.wi]].n : '—'), W / 2, 40); }
  if (C.k === 'waves') { ctx.fillStyle = '#efe6d6'; ctx.font = '700 14px Chakra Petch,sans-serif'; ctx.fillText('Oleada ' + C.wave + ' / ' + C.waveTotal, W / 2, 40); }
  if (C.esc) { ctx.fillStyle = '#ffd9a0'; ctx.font = '700 14px Chakra Petch,sans-serif'; ctx.fillText('¡Corre y salta! Bloques blancos seguros · esquiva los témpanos', W / 2, 40); }
  ctx.textAlign = 'left';
}
function cRender() {
  polishTick(); ctx.save(); const sh = G.shake; if (sh > .3) ctx.translate(rnd(-sh, sh), rnd(-sh, sh));
  if (C.k === 'swim') { cDrawSwimBG(); ctx.translate(0, -C.camY); } else { cDrawBG(); cDrawGround(); } if (C.k !== 'swim') cDrawDeco(); cDrawFire(); const pln = Math.round(P.lane === undefined ? 1 : P.lane); cDrawObs(o => (o.lane === undefined ? 1 : o.lane) <= pln);
  for (const c of G.coins) if (!c.got) { const x = sx(c.x); if (x < -20 || x > W + 20) continue; ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.ellipse(x, c.y + Math.sin(G.t * 4 + c.x) * 2, (6 * Math.abs(Math.cos(G.t * 3 + c.x * .01)) + 1.5) * (C.river ? 1.4 : 1), 7 * (C.river ? 1.4 : 1), 0, 0, 7); ctx.fill(); }
  cDrawItems(); cDrawBossSign(); (C.k !== 'arcade' && C.k !== 'swim') && cDrawProgress(); for (const e of G.enemies) if (e.hp > 0) { cDrawSpider(e); cEnemyBar(e); }
  if (C.boss) { cDrawBoss(C.boss); cBossLabels(C.boss); }
  if (C.tre && !C.tre.got) drawChest(sx(C.tre.x), GY, G.t);
  cDrawHero(); cDrawFrozen(); cDrawObs(o => (o.lane === undefined ? 1 : o.lane) > pln); drawShieldFx(); cDrawProjs(); polishWorld(); if (C.k === 'swim') { ctx.translate(0, C.camY); cDrawSwimFg(); } ctx.restore();
  cOverlays(); if (C.k === 'arcade' && C.arc) cDrawArcHud();
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,70,90,${G.flash * .6})`; ctx.fillRect(0, 0, W, H); }
  ctx.fillStyle = vigGrad(.4); ctx.fillRect(0, 0, W, H);
  polishScreen();
}
function cHud() {
  const b = C.boss, br = $('bossrow'), show = b && b.alive && b.st !== 'enter'; br.style.display = show ? 'flex' : 'none';
  if (show) { setH('bsb', Math.round(b.hp), 1, b.max); setH('bst', Math.max(0, Math.round(b.hp))); }
  const w = P.weapons[P.wi]; setH('wpt', w ? WEAP[w].n.replace('Pistola de ', 'P. ').replace('Escopeta de ', 'E. ') : 'Ninguna');
  setH('mlt', P.milk); setH('btt', P.lamp ? Math.round(P.batt) + '%' : '—'); setH('cpt', P.capeOwn ? Math.round(P.cape) + '%' : '—');
  hudChip('chWp', !!w); hudChip('chMl', P.milk > 0); hudChip('chBt', !!P.lamp, P.lamp && P.batt < 15); hudChip('chCp', !!P.capeOwn, P.capeOwn && P.cape < 15);
  const at = document.querySelector('.k[data-k="atk"]'); if (at) { const t = P.sword !== 'stick' ? 'Espada' : 'Palo'; if (at.textContent !== t) at.textContent = t; }
  const to = document.querySelector('.k[data-k="torch"]'); if (to) { const t = 'Antorcha'; if (to.textContent !== t) to.textContent = t; }
}
function campFrame(dt) {
  if (G.mode === 'play') {
    G.t += dt; G.time += dt;
    cUpdPlayer(dt);
    if (G.mode === 'play') { cUpdEnemies(dt); cUpdProjs(dt); cUpdPickups(); cUpdItems(dt); cUpdHaz(dt); cUpdStage(dt); }
    for (const f of G.fx) f.t -= dt; pruneIn(G.fx, f => f.t > 0);
    for (const t of G.texts) t.t -= dt; pruneIn(G.texts, t => t.t > 0);
    G.shake = Math.max(0, G.shake - dt * 22); G.flash = Math.max(0, G.flash - dt);
    if (G.msgT > 0 && (G.msgT -= dt) <= 0) hideMsg();
    const lead = C.board ? 220 : P.face * 70, tgt = clamp(P.x + 14 - W / 2 + lead, 0, Math.max(0, G.level.w - W)); G.cam += (tgt - G.cam) * Math.min(1, dt * 9);
  }
  cRender(); if (P) { hud(); cHud(); }
}

function cDrawHeroA(p) {
  const K = cosK(p.char);
  const AR = cArmorInfo(p), legsOn = AR && (AR.kind === 'ice' ? AR.n >= 3 : AR.n >= 4), armsOn = AR && AR.n >= 3, chestOn = AR && AR.n >= 2;
  if (p.inv > 0 && Math.floor(G.t * 20) % 2) return;
  const f = p.face, cx = sx(p.x) + 14, fy = p.y + 48, st = p.stuck > 0;
  const sf = p === P && C.board, moving = !sf && p.on && Math.abs(p.vx) > 20 && !st, run = moving && Math.abs(p.vx) > 250, air = !sf && !p.on;
  const ph = G.t * (run ? 16 : 11), bob = moving ? -Math.abs(Math.sin(ph)) * 2.6 : Math.sin(G.t * 2) * .8;
  const aim = (p.shootT || 0) > 0 || held.fire, hipY = (sf ? -19 : -24) + bob;
  ctx.save(); ctx.translate(cx + hwig(p), fy); ctx.scale(f, 1); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (!air) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(0, 1, 13, 3.5, 0, 0, 7); ctx.fill(); }
  if (AR && AR.kind === 'royal') { const rg = ctx.createRadialGradient(0, -24, 6, 0, -24, 56); rg.addColorStop(0, 'rgba(255,190,60,' + (.22 + .06 * Math.sin(G.t * 3)) + ')'); rg.addColorStop(1, 'rgba(255,120,30,0)'); ctx.fillStyle = rg; ctx.fillRect(-60, -84, 120, 120); }
  if (K.aura) { const rg = ctx.createRadialGradient(0, -24, 4, 0, -24, 48); rg.addColorStop(0, hexA(K.auraC, .38 + .1 * Math.sin(G.t * 4))); rg.addColorStop(1, hexA(K.auraC, 0)); ctx.fillStyle = rg; ctx.fillRect(-52, -76, 104, 104); }
  // palo a la espalda (cuando no ataca)
  const swing = p.atkT > 0, ta = swing ? 1 - p.atkT / .18 : 0;
  if (!swing && tutHas('atk')) { ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-5, hipY - 6); ctx.lineTo(-15, hipY - 32); ctx.stroke(); }
  // piernas
  for (const side of [-1, 1]) {
    const o = side > 0 ? 0 : Math.PI; let a = moving ? Math.sin(ph + o) * (run ? .95 : .65) : 0, bend = moving ? Math.max(0, -Math.cos(ph + o)) * .9 : 0;
    if (air) { a = side > 0 ? .75 : -.3; bend = side > 0 ? .5 : 1; }
    if (sf) { a = side > 0 ? .62 : -.55; bend = .75; }
    const e = limb(0, hipY, a, 12, a - bend, 12, legsOn ? 8 : 7, legsOn ? (side > 0 ? AR.pal[0] : AR.pal[1]) : (side > 0 ? K.pants : shade(K.pants, .72)));
    if (legsOn) { const kx = Math.sin(a) * 12, ky = hipY + Math.cos(a) * 12; ctx.fillStyle = AR.pal[2]; ctx.beginPath(); ctx.arc(kx, ky, 4, 0, 7); ctx.fill(); ctx.fillStyle = AR.pal[1]; ctx.beginPath(); ctx.arc(kx, ky, 2.2, 0, 7); ctx.fill(); }
    ctx.fillStyle = legsOn ? AR.pal[1] : '#17111f'; ctx.fillRect(e[0] - 3, e[1] - 3, 10, 6); if (legsOn) { ctx.fillStyle = AR.pal[2]; ctx.fillRect(e[0] - 3, e[1] - 3, 10, 2); }
  }
  // brazo trasero (palo)
  ctx.save(); ctx.translate(0, hipY); ctx.rotate(run ? .13 : (air ? .05 : 0));
  const bs = swing ? 3.6 - ta * 2.4 : (moving ? -Math.sin(ph) * .8 : .12) + (air ? 2.2 : 0);
  const hand = limb(-2, -19, bs, 10, bs - (swing ? 0 : .3), 9, armsOn ? 6 : 5, armsOn ? AR.pal[1] : shade(K.shirt, .82)); if (armsOn) { ctx.fillStyle = AR.pal[0]; ctx.beginPath(); ctx.arc(hand[0], hand[1], 4.5, 0, 7); ctx.fill(); }
  if (swing || p.torchFx > 0) {
    const ex = hand[0] + Math.sin(bs) * 36, ey = hand[1] + Math.cos(bs) * 36; ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(hand[0], hand[1]); ctx.lineTo(ex, ey); ctx.stroke();
    if (p.torchFx > 0) { ctx.fillStyle = '#ff8a2b'; ctx.shadowColor = '#ff8a2b'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(ex, ey - 4, 8 + Math.random() * 3, 0, 7); ctx.fill(); ctx.shadowBlur = 0; }
    if (swing) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hand[0], hand[1], 40, Math.PI / 2 - bs - .5, Math.PI / 2 - bs); ctx.stroke(); }
  }
  // torso
  ctx.fillStyle = chestOn ? AR.pal[1] : K.shirt; ctx.beginPath(); ctx.moveTo(-7, -23); ctx.lineTo(7, -23); ctx.lineTo(6, 0); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.strokeStyle = 'rgba(10,6,16,.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (chestOn) {
    ctx.fillStyle = AR.pal[0]; ctx.beginPath(); ctx.moveTo(-7.5, -23); ctx.lineTo(7.5, -23); ctx.lineTo(6, -7); ctx.lineTo(0, -4); ctx.lineTo(-6, -7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = AR.pal[2]; ctx.beginPath(); ctx.moveTo(-5, -21); ctx.lineTo(-1, -21); ctx.lineTo(-2, -10); ctx.lineTo(-5, -12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = AR.pal[1]; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(1, -22); ctx.lineTo(1, -6); ctx.stroke();
    ctx.fillStyle = AR.pal[0]; ctx.beginPath(); ctx.arc(-6, -23, 5, 0, 7); ctx.arc(7, -23, 5, 0, 7); ctx.fill(); ctx.fillStyle = AR.pal[2]; ctx.beginPath(); ctx.arc(-6.5, -24.5, 2, 0, 7); ctx.arc(6.5, -24.5, 2, 0, 7); ctx.fill();
    if (AR.low) { ctx.strokeStyle = '#1b1420'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-4, -20); ctx.lineTo(0, -14); ctx.lineTo(-2, -9); ctx.moveTo(3, -19); ctx.lineTo(5, -13); ctx.stroke(); }
  }
  ctx.fillStyle = '#1e1426'; ctx.fillRect(-6, -4, 12, 3); ctx.fillStyle = '#c4792d'; ctx.fillRect(-1, -4, 3, 3);
  // cabeza
  if (K.long) { const sw2 = Math.sin(G.t * 5) * 1.5 + (moving ? 3.5 : 0); ctx.fillStyle = K.hair; ctx.beginPath(); ctx.moveTo(-6, -37); ctx.quadraticCurveTo(-14 - sw2, -27, -12 - sw2 * 1.5, -9); ctx.lineTo(-5, -11); ctx.quadraticCurveTo(-7, -24, -1, -30); ctx.fill(); }
  ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(1, -31, 8, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(10,6,16,.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = K.hair; ctx.beginPath(); ctx.arc(0, -33, 8.5, Math.PI * 1.02, Math.PI * 1.95); ctx.fill(); ctx.fillRect(-8, -34, 4, K.long ? 13 : 8);
  ctx.fillStyle = '#f6f1e8'; ctx.beginPath(); ctx.ellipse(5.2, -32, 2.6, 2.8, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#1a1a24'; ctx.beginPath(); ctx.arc(6, -31.8, 1.5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(6.2, -32.6, .8, .8);
  ctx.strokeStyle = '#2b1d12'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(2.5, -35); ctx.lineTo(7.5, -34.2); ctx.stroke(); ctx.strokeStyle = 'rgba(120,60,40,.75)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4.5, -26.5); ctx.lineTo(7, -26.8); ctx.stroke();
  if (p.char === 'p2' && !AR) { // gorro de explorador: cúpula sobre el pelo + visera, deja la cara libre
    ctx.fillStyle = '#58bdea'; ctx.strokeStyle = 'rgba(10,6,16,.75)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(0, -35.2, 9, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a9fd0'; ctx.beginPath(); ctx.moveTo(3, -36.6); ctx.lineTo(12.5, -35.4); ctx.lineTo(12, -33.6); ctx.lineTo(3, -34.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.beginPath(); ctx.ellipse(-2.5, -41, 3.2, 1.4, -.3, 0, 7); ctx.fill();
  }
  if (K.gl) {
    ctx.strokeStyle = hexA(K.glC, 1); ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(1.5, -32.2); ctx.lineTo(-8, -33.2); ctx.stroke();
    ctx.fillStyle = hexA(K.glC, .5); ctx.beginPath(); ctx.ellipse(6, -32, 4.6, 3.4, 0, 0, 7); ctx.fill(); ctx.strokeStyle = hexA(K.glC, 1); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = hexA(K.glL, .7); ctx.beginPath(); ctx.ellipse(4.6, -33.2, 1.8, .9, -.4, 0, 7); ctx.fill();
  }
  if (K.band) {
    ctx.strokeStyle = K.bandC; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.arc(0, -33, 8.2, Math.PI * 1.08, Math.PI * 1.9); ctx.stroke();
    ctx.fillStyle = K.bandC; ctx.beginPath(); ctx.moveTo(-7.6, -36); ctx.lineTo(-13 - Math.sin(G.t * 8) * 1.5, -34); ctx.lineTo(-8, -33.2); ctx.fill();
  }
  if (AR && AR.kind !== 'iron') {
    ctx.fillStyle = AR.pal[0]; ctx.beginPath(); ctx.arc(0, -35, 9.5, Math.PI, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(10,6,16,.7)'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.fillRect(-9.5, -35, 4, 11); ctx.fillStyle = AR.pal[1]; ctx.fillRect(-9.5, -36.5, 19.5, 2.6); ctx.fillRect(-9.5, -26, 4, 2);
    ctx.fillStyle = AR.pal[2]; ctx.beginPath(); ctx.arc(-2, -39, 4, Math.PI * 1.1, Math.PI * 1.7); ctx.lineWidth = 1.6; ctx.strokeStyle = AR.pal[2]; ctx.stroke();
    if (AR.kind === 'ice') { ctx.fillStyle = AR.pal[2]; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 5 - 2, -43); ctx.lineTo(i * 5, -51 + Math.abs(i) * 3); ctx.lineTo(i * 5 + 2, -43); ctx.fill(); } }
    else { ctx.fillStyle = AR.pal[1]; ctx.fillRect(-1.5, -50, 3, 7); ctx.fillStyle = '#b02a3a'; ctx.fillRect(-1, -49, 2, 5); }
  }
  ctx.fillStyle = K.scarf; ctx.fillRect(-6, -24, 11, 4); ctx.beginPath(); ctx.moveTo(-6, -23); ctx.lineTo(-13 - Math.sin(G.t * 9) * 2, -20 + Math.sin(G.t * 7)); ctx.lineTo(-6, -20); ctx.fill();
  // brazo con pistola
  const kick = (p.shootT || 0) > .18 ? -.3 : 0, fa = aim ? 1.5 + kick : (moving ? .45 + Math.sin(ph) * .7 : .4);
  const gh = limb(3, -19, fa, 10, fa + .05, 9, armsOn ? 6 : 5, armsOn ? AR.pal[1] : shade(K.shirt, 1.12)); if (armsOn) { ctx.fillStyle = AR.pal[0]; ctx.beginPath(); ctx.arc(gh[0] - 2, gh[1], 4.5, 0, 7); ctx.fill(); }
  ctx.save(); ctx.translate(gh[0], gh[1]); ctx.rotate(Math.PI / 2 - fa - (aim ? 0 : .5));
  if (tutHas('fire')) {
    ctx.fillStyle = '#23202b'; ctx.fillRect(-2, -3, 15, 5); ctx.fillStyle = '#3a3646'; ctx.fillRect(9, -4, 9, 3); ctx.fillStyle = '#4a2f1b'; ctx.fillRect(0, 1, 4, 8);
    ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(1, 0, 3, 0, 7); ctx.fill();
    if ((p.shootT || 0) > .2) { ctx.fillStyle = '#ffd36a'; ctx.shadowColor = '#ff8a2b'; ctx.shadowBlur = 16; ctx.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 4 : 11; ctx.lineTo(21 + Math.cos(i * .785) * r, -1 + Math.sin(i * .785) * r); } ctx.fill(); ctx.shadowBlur = 0; }
  } else { ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(1, 0, 3, 0, 7); ctx.fill(); }
  ctx.restore(); ctx.restore(); ctx.restore();
  const x = sx(p.x), y = p.y;
  if (p.fear > 0) { ctx.fillStyle = 'rgba(180,120,255,.8)'; ctx.font = '16px sans-serif'; ctx.fillText('...', x + 6, y - 6); }
}
function cArmorInfo(p) {
  if (!p.armorOn || !p.aKind) return null; const kind = p.aKind, n = kind === 'ice' ? p.icePc : kind === 'stone' ? p.stoneN : kind === 'iron' ? 2 : 4; if (n < 1) return null;
  const pal = { ice: ['#bfe9ff', '#5fa8d8', '#ffffff'], stone: ['#9b9ba8', '#555563', '#d5d5e0'], iron: ['#b9c2cf', '#69737f', '#eef3fa'], royal: ['#e3ac24', '#24100f', '#d8342a'] }[kind];
  return { kind, n, pal, low: p.shield < (kind === 'royal' ? 300 : kind === 'stone' ? 25 * n : 100) * .3 };
}


function cEnemyBar(e) {
  if (e.shield && e.shield.hp > 0 && Math.abs(e.x - P.x) < 420) {
    const x0 = sx(e.x); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x0, e.y - 16, e.w, 3); ctx.fillStyle = '#6ab0ff'; ctx.fillRect(x0, e.y - 16, e.w * clamp(e.shield.hp / e.shield.max, 0, 1), 3);
    ctx.save(); ctx.font = '700 11px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#bcd8ff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(e.shield.n, x0 + e.w / 2, e.y - 20); ctx.fillText(e.shield.n, x0 + e.w / 2, e.y - 20); ctx.restore();
  }
  if (e.T && e.T.tail && e.hp > 0 && !e.twS && Math.abs(e.x - P.x) < 330) e.twS = G.t;
  if (e.T && e.T.tail && e.hp > 0 && e.twS && G.t - e.twS < 2.6) {
    const x0 = sx(e.x) + e.w / 2, tx = x0 - e.dir * (e.w / 2 + 6), ty = e.y + 8, bob = Math.sin(G.t * 8) * 3, ex = e.blind > 0;
    ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.font = '700 ' + (ex ? 20 : 17) + 'px Chakra Petch,sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.fillStyle = '#ff2a3a'; ctx.shadowColor = '#ff2a3a'; ctx.shadowBlur = 12;
    const t = ex ? '¡COLA EXPUESTA!' : '¡SOLO LA COLA!'; ctx.strokeText(t, x0, e.y - 24); ctx.fillText(t, x0, e.y - 24); ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.moveTo(tx, ty - 4 + bob); ctx.lineTo(tx - 7, ty - 18 + bob); ctx.lineTo(tx + 7, ty - 18 + bob); ctx.fill(); ctx.restore();
  }
  if (e.max < 80 || e.hp >= e.max) return; const x = sx(e.x), w = e.w; if (x < -80 || x > W + 80) return;
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, e.y - 9, w, 4); ctx.fillStyle = '#e04a5a'; ctx.fillRect(x, e.y - 9, w * clamp(e.hp / e.max, 0, 1), 4);
}
const ATKTXT = { charge: '¡EMBESTIDA!', leap: '¡SALTO!', spit: '¡DISPARO!', summon: '¡REFUERZOS!', blizzard: '¡VENTISCA!', scream: '¡GRITO SÓNICO!', roar: '¡RUGIDO!', gaze: '¡MIRADA PETRIFICANTE!', crater: '¡CRÁTERES!', icearea: '¡CONGELAMIENTO!', vol: '¡DOBLE DESCARGA!', ceil: '¡APLASTAMIENTO!', trail: '¡ESTELA DE VENENO!', roll: '¡MODO ESFERA!' };
function cBossLabels(b) {
  if (!b.alive || b.st === 'enter' || b.st === 'dying') return;
  const x = sx(b.x), top = GY - b.yo - b.h * 1.05; ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  const shell = b.d.shell && !(b.key === 'empress' && b.phase === 2) && b.exposed <= 0;
  if (b.st === 'tele' && ATKTXT[b.atk]) { ctx.font = '700 22px Chakra Petch,sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#ffd36a'; ctx.strokeText(ATKTXT[b.atk], x, top - 38); ctx.fillText(ATKTXT[b.atk], x, top - 38); }
  if (shell) {
    const k = b.w / 200, tx = x - b.dir * 124 * k, ty = GY - b.yo - 76 * k, bob = Math.sin(G.t * 8) * 4;
    if (!b.lblS) b.lblS = G.t; const pl = .5 + .5 * Math.sin(G.t * 7); ctx.fillStyle = '#ff2a3a'; ctx.shadowColor = '#ff2a3a'; ctx.shadowBlur = 14 + 10 * pl; ctx.beginPath(); ctx.arc(tx, ty, 11 + 2 * pl, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    if (G.t - b.lblS < 3.2) {
      ctx.font = '700 30px Chakra Petch,sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.fillStyle = '#ff2a3a'; ctx.shadowColor = '#ff2a3a'; ctx.shadowBlur = 16; ctx.strokeText('¡SOLO LA COLA!', x, top - 4); ctx.fillText('¡SOLO LA COLA!', x, top - 4); ctx.shadowBlur = 0;
      ctx.fillStyle = '#ff2a3a'; ctx.beginPath(); ctx.moveTo(tx, ty - 22 + bob); ctx.lineTo(tx - 12, ty - 44 + bob); ctx.lineTo(tx + 12, ty - 44 + bob); ctx.fill();
    }
  }
  else if (b.exposed > 0 && b.d.shell) { ctx.font = '700 26px Chakra Petch,sans-serif'; ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.fillStyle = '#6bff7a'; ctx.strokeText('¡EXPUESTA! ¡ATACA!', x, top - 4); ctx.fillText('¡EXPUESTA! ¡ATACA!', x, top - 4); }
  ctx.restore();
}

function cDrawEscFx() {
  const E = C.esc, lx = sx(E.line), t = G.t;
  // frente de la explosión: muro de fuego y hielo que avanza (translúcido, se ve el escenario)
  if (lx > -300) {
    const g = ctx.createLinearGradient(lx - 260, 0, lx, 0); g.addColorStop(0, 'rgba(255,120,40,0)'); g.addColorStop(.7, 'rgba(255,140,50,.38)'); g.addColorStop(1, 'rgba(255,230,170,.7)');
    ctx.fillStyle = g; ctx.fillRect(Math.max(-1, lx - 260), 0, Math.min(W + 1, 260 + Math.min(0, lx)), H);
    ctx.fillStyle = 'rgba(190,60,20,.34)'; ctx.fillRect(0, 0, Math.max(0, lx - 260), H);
    for (let i = 0; i < 16; i++) { const fy = H - (i * 37 % H), fx = lx - 20 - ((i * 53 + t * 140) % 160), r = 26 + (i * 13) % 26 + Math.sin(t * 8 + i) * 6; ctx.fillStyle = `rgba(255,${150 + (i * 20) % 90},60,.5)`; ctx.beginPath(); ctx.arc(fx, fy, r, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,250,220,.9)'; ctx.fillRect(lx - 3, 0, 3, H);
    for (let i = 0; i < 14; i++) { const ex = lx - 10 - ((i * 71 + t * 220) % 330), ey = (i * 97 + t * 90) % H; ctx.fillStyle = 'rgba(255,200,120,.8)'; ctx.fillRect(ex, ey, 3, 3); }
  }
  // témpanos que caen
  for (const c of E.ic || []) {
    const x = sx(c.x);
    if (c.t > 0) { ctx.save(); ctx.globalAlpha = .4 + .4 * Math.sin(t * 20); ctx.fillStyle = '#ff5a3a'; ctx.beginPath(); ctx.ellipse(x, GY + 4, 22, 5, 0, 0, 7); ctx.fill(); ctx.restore(); }
    else { ctx.fillStyle = '#cfe8ff'; ctx.beginPath(); ctx.moveTo(x - 10, c.y - 46); ctx.lineTo(x + 10, c.y - 46); ctx.lineTo(x, c.y); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  // cuenta de seguridad
  const d = P.x - E.line; if (d < 260) { ctx.save(); ctx.globalAlpha = .5 + .4 * Math.sin(t * 12); ctx.fillStyle = '#ff5a3a'; ctx.font = '700 22px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('¡CORRE!', W / 2, 86); ctx.restore(); }
}

/* ===== k5: Almanaque de arañas ===== */
const ALB = [
  { id: 'small', n: 'Hilitos', sub: 'Cría de la Cueva', where: 'La Cueva de la Reina', hp: 25, dmg: 8, spd: 'Lenta', col: '#6b4a3a', ab: ['Muerde al tocarte', 'Camina en grupos pequeños'], wk: 'Se aplasta saltándole encima. Cualquier golpe la elimina rápido.' },
  { id: 'normal', n: 'Tejedora Escupehilos', sub: 'Tejedora de la Cueva', where: 'La Cueva de la Reina', hp: 40, dmg: 10, spd: 'Lenta', col: '#7a2f5a', ab: ['Lanza telarañas que te atrapan', 'Sube plataformas despacio'], wk: 'La antorcha quema sus telarañas y te libera. Dispárale de lejos.' },
  { id: 'soldier', n: 'Saltarriscos', sub: 'Araña Azul soldado', where: 'La Cueva de la Reina', hp: 70, dmg: 20, spd: 'Muy rápida', col: '#2f6fb8', ab: ['Salta huecos y te persigue en elevaciones', 'Lanza telaraña a distancia'], wk: 'Dispárale antes de que llegue. Si no alcanza el salto, cae al vacío.' },
  { id: 'queen', n: 'Reina Madretejedora', sub: 'Jefa de la Cueva', where: 'La Cueva de la Reina', hp: 1000, dmg: 25, spd: 'Media', col: '#8a2a2a', col2: '#3a0f0f', crown: 1, boss: 1, ab: ['Ataca con sus patas', 'Embestidas y gritos', 'Telarañas gigantes que te atrapan'], wk: 'Quema sus telarañas con la antorcha. Golpea cuando se agota tras atacar.' },
  { id: 'gray', n: 'Ventisca Gris', sub: 'Araña de las nieves', where: 'Ghost Winter', hp: 35, dmg: 8, spd: 'Media', col: '#aab4c4', ice: 1, ab: ['Sus hilos sueltan ráfagas de nieve que ciegan la pantalla', 'Te ralentiza'], wk: 'Poca vida: elimínala de lejos antes de que dispare.' },
  { id: 'green', n: 'Coraza Venenosa', sub: 'Araña Verde blindada', where: 'Ghost Winter', hp: 90, dmg: 12, spd: 'Media', col: '#3f8f4a', shell: 1, ab: ['Doble resistencia', 'Su picadura envenena (daño por segundo)', 'Escupe ácido'], wk: 'Suelta Tarros de Leche al morir: bébelos para curar el veneno al instante.' },
  { id: 'blower', n: 'Soplagélida', sub: 'Araña gigante sopladora', where: 'Ghost Winter', hp: 110, dmg: 10, spd: 'Muy lenta', col: '#c4e0f0', ice: 1, big: 1, ab: ['Corrientes de viento que te empujan a los precipicios', 'No se puede pisar'], wk: 'Es lenta: aguanta en el suelo y ataca desde distancia.' },
  { id: 'sand', n: 'Corredora de Dunas', sub: 'Araña de Arena', where: 'Capital Imperio', hp: 30, dmg: 24, spd: 'Veloz', col: '#cfa84a', ab: ['Velocidad altísima y daño letal', 'Salta sobre ti', 'Escupe telaraña de lejos'], wk: 'Frágil: un par de golpes bastan. No te quedes quieto cerca.' },
  { id: 'camo', n: 'Acechafollaje', sub: 'Araña camuflada', where: 'Bosque Alegre', hp: 60, dmg: 18, spd: 'Media', col: '#2f6b35', tail: 1, ab: ['Se camufla en el follaje', 'Se detecta por el sonido de sus pisadas', 'Su coraza frontal es irrompible'], wk: 'Solo la COLA es vulnerable. Cégala con el haz de la antorcha (mantén F) para que se gire y exponga la cola.' },
  { id: 'stoneg', n: 'Roquera', sub: 'Araña de Roca', where: 'Reino del Fin', hp: 110, dmg: 18, spd: 'Media', col: '#6d6d78', shell: 1, ab: ['Muy resistente', 'Salta y te persigue', 'Lanza piedras'], wk: 'Armas fuertes (lava, espada de fuego). Esquiva sus piedras saltando.' },
  { id: 'lavasp', n: 'Brasera', sub: 'Araña de Magma', where: 'Reino del Fin · Ciudad del Fin', hp: 70, dmg: 18, spd: 'Media', col: '#c8431c', fire: 1, ab: ['Lanza bolas de fuego en arco', 'Te quema (daño por segundo)'], wk: 'Se mantiene a distancia: acércate con saltos y golpéala cuerpo a cuerpo.' },
  { id: 'venom', n: 'Corrosiva', sub: 'Araña de ácido', where: 'Reino del Fin · Ciudad del Fin', hp: 60, dmg: 10, spd: 'Media', col: '#8cc63f', ab: ['Escupe ácido que envenena', 'Disparo en arco'], wk: 'Ten leche a mano. Sus disparos se esquivan saltando.' },
  { id: 'duelist', n: 'Duelista de Brasa', sub: 'Espadachín arácnido', where: 'Reino del Fin · Ciudad del Fin', hp: 120, dmg: 26, spd: 'Rápida', col: '#b8431a', fire: 1, ab: ['Corta con su Espada de Fuego (quema)', 'Salta huecos y te persigue', 'Se protege con escudo y armadura'], wk: 'Rompe su escudo con golpes de frente (la espada de fuego lo rompe más rápido), pisarlo o golpearlo por detrás.' },
  { id: 'crimson', n: 'Sanguinaria Obsidiana', sub: 'Guardia roja y negra', where: 'Ciudad del Fin (último tramo)', hp: 240, dmg: 22, spd: 'Media-rápida', col: '#b01820', col2: '#12060a', ab: ['Muy resistente: casi tres veces más vida que una araña común', 'Salta sobre ti y te persigue', 'Dispara brasas a media distancia', 'Escudo de obsidiana al frente y coraza carmesí'], wk: 'Rompe primero su escudo de frente y golpéala con fuego y espada; no te quedes quieto, resiste mucho.' },
  { id: 'flyer', n: 'Zángana Alada', sub: 'Araña voladora', where: 'Reino del Fin · Ciudad del Fin', hp: 30, dmg: 8, spd: 'Rápida', col: '#7a6adf', wings: 1, ab: ['Vuela hacia ti', 'Te eleva por los aires para dejarte caer al vacío'], wk: 'Despliega el paraguas (Explorador) o golpéala (Guerrero) para que te suelte.' },
  { id: 'kidnap', n: 'Secuestradora', sub: 'Araña raptora', where: 'Bosque Alegre (defensa)', hp: 20, dmg: 0, spd: 'Desciende', col: '#d04aa0', thread: 1, ab: ['Baja del techo por un hilo', 'Intenta raptar a la chica'], wk: 'Corta el hilo con la Escopeta de Diamante antes de que llegue al suelo.' },
  { id: 'aqua', n: 'Nadadora Abisal', sub: 'Araña acuática', where: 'Ciudad del Fin (zona de agua)', hp: 22, dmg: 10, spd: 'Rápida (en el agua)', col: '#3fb7c9', ab: ['Nada hacia ti desde lejos', 'Te muerde al tocarte'], wk: 'Es frágil: un solo golpe y listo. Elimínala antes de que te alcance.' },
  { id: 'metal', n: 'Acorazada de Hierro', sub: 'Araña de metal', where: 'The One Guy (refuerzos)', hp: 260, dmg: 20, spd: 'Lenta', col: '#aeb6c4', ab: ['Armadura que reduce tu daño', 'Lanza piedras a media distancia', 'No se puede aplastar saltándole encima'], wk: 'Golpea fuerte y sin pausa con la espada; no intentes saltarle encima.' },
  { id: 'shielded', n: 'Guardiana del Escudo', sub: 'Araña con escudo', where: 'The One Guy (refuerzos)', hp: 150, dmg: 14, spd: 'Lenta', col: '#4a7fb0', ab: ['Bloquea de frente con su escudo', 'Te persigue y salta'], wk: 'Rodéala y golpéala por la espalda, o rompe su escudo.' },
  { id: 'healer', n: 'Sanadora de Ceniza', sub: 'Araña sanadora', where: 'Epílogo II (refuerzos de la Viuda)', hp: 220, dmg: 12, spd: 'Lenta', col: '#8d939e', ab: ['Caparazón fuerte: resiste gran parte de tu daño', 'Lanza bolas de fuego como las otras arañas', 'Cada pocos segundos brilla y cura a las arañas cercanas y a la Viuda'], wk: 'Elimínala primero: cuando su núcleo naranja se agranda va a curar. Golpéala con fuerza y sin pausa.' },
  { id: 'oneguy', n: 'The One Guy', sub: 'Jefe secreto', where: 'Zona secreta', hp: 1100, spd: 'Media', col: '#17141c', col2: '#c42a1a', big: 1, boss: 1, key: 'oneguy' },
  { id: 'widow', n: 'La Viuda Carmesí', sub: 'Segunda al mando del Imperio', where: 'Epílogo II · Ciudad del Fin', hp: 2200, spd: 'Rápida', col: '#8c1a1a', col2: '#0e0a12', big: 1, boss: 1, key: 'widow' },
  { id: 'snowq', n: 'Reina de Nieve', sub: 'Jefa de Ghost Winter', where: 'Ghost Winter', hp: 900, spd: 'Media', col: '#dfeefa', col2: '#8cb8d8', ice: 1, crown: 1, big: 1, boss: 1, key: 'snowq' },
  { id: 'sandA', n: 'Centinela de Arena', sub: 'Subjefe 1', where: 'Capital Imperio', hp: 260, spd: 'Veloz', col: '#dcb85c', col2: '#8a6a24', big: 1, boss: 1, key: 'sandA' },
  { id: 'sandB', n: 'Saltadora Imperial', sub: 'Subjefe 2', where: 'Capital Imperio', hp: 320, spd: 'Rápida', col: '#e0a04a', col2: '#8a4e1a', big: 1, boss: 1, key: 'sandB' },
  { id: 'sandC', n: 'Escupidora de Casta', sub: 'Subjefe 3', where: 'Capital Imperio', hp: 380, spd: 'Media', col: '#c9c04a', col2: '#6a6a1a', big: 1, boss: 1, key: 'sandC' },
  { id: 'sandD', n: 'General Acorazado', sub: 'Subjefe 4', where: 'Capital Imperio', hp: 460, spd: 'Media', col: '#8d7a5a', col2: '#4a3d28', shell: 1, tail: 1, big: 1, boss: 1, key: 'sandD' },
  { id: 'celeste', n: 'Araña Celeste', sub: 'Subjefa de diamante', where: 'Bosque Alegre', hp: 700, spd: 'Rápida', col: '#8fe0ff', col2: '#2f84c0', big: 1, boss: 1, key: 'celeste' },
  { id: 'stonesp', n: 'Araña de Piedra Invisible', sub: 'Subjefe volcánico', where: 'Reino del Fin', hp: 650, spd: 'Media', col: '#8a8a94', col2: '#4a4a54', big: 1, boss: 1, key: 'stonesp' },
  { id: 'cryo', n: 'Criogénica Volcánica', sub: 'Subjefa petrificante', where: 'Reino del Fin', hp: 800, spd: 'Media', col: '#d8653a', col2: '#6a1a10', fire: 1, big: 1, boss: 1, key: 'cryo' },
  { id: 'empress', n: 'Emperatriz Arácnida', sub: 'Jefa suprema multielemental', where: 'Ciudad del Fin', hp: 1500, spd: 'Media', col: '#c9a8f0', col2: '#4a1f6a', shell: 1, tail: 1, crown: 1, big: 1, boss: 1, key: 'empress' }
];
function albTrack() {
  albTrack.n = (albTrack.n || 0) + 1; if (albTrack.n % 6) return;
  try {
    const s = CAMP.seen; let ch = false;
    if (typeof G !== 'undefined' && G.enemies && typeof P !== 'undefined') for (const e of G.enemies) if (e.hp > 0 && e.type && !s[e.type] && Math.abs(e.x - P.x) < 760) { s[e.type] = 1; ch = true; }
    if (!CAMP.on && G.scene && G.scene !== 'cave' && G.scene !== 'tut' && !s.queen) { s.queen = 1; ch = true; }
    if (CAMP.on && C && C.boss && C.boss.key && !s[C.boss.key]) { s[C.boss.key] = 1; ch = true; }
    if (ch) campSave();
  } catch (e) { }
}
const ALB_DONE = { aqua: 'ciudad', metal: 'secreto', shielded: 'secreto', oneguy: 'secreto', healer: 'epilogo2', widow: 'epilogo2' };
function albSeen(a) { return !!(CAMP.seen[a.key || a.id] || (ALB_DONE[a.id] && CAMP.done[ALB_DONE[a.id]]) || (CAMP.done.cueva && ['small', 'normal', 'soldier', 'queen'].includes(a.id))); }
function albDrawOld(cv, a, silh) {
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, s = (a.big ? 1.15 : a.boss ? 1.05 : .85) * 1.3; c.clearRect(0, 0, w, h);
  c.save(); c.translate(w / 2, h * .56); c.scale(s * Math.min(w, h * 1.45) / 140, s * Math.min(w, h * 1.45) / 140); c.lineCap = 'round'; c.lineJoin = 'round';
  const col = a.col, dark = a.col2 || '#1b1420';
  // patas
  c.strokeStyle = dark; c.lineWidth = 3.4;
  for (let i = 0; i < 4; i++) for (const sd of [-1, 1]) { const y0 = -4 + i * 4, ang = (i - 1.5) * .35; c.beginPath(); c.moveTo(sd * 12, y0); c.lineTo(sd * (30 + i * 2), y0 - 18 + ang * 12); c.lineTo(sd * (44 + i * 3), y0 + 16 + ang * 6); c.stroke(); }
  if (a.wings) { c.fillStyle = 'rgba(190,170,255,.55)'; for (const sd of [-1, 1]) { c.beginPath(); c.ellipse(sd * 14, -24, 22, 9, sd * -.5, 0, 7); c.fill(); } }
  if (a.thread) { c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -80); c.lineTo(0, -16); c.stroke(); }
  // abdomen
  c.fillStyle = col; c.beginPath(); c.ellipse(-8, 2, 24, 17, 0, 0, 7); c.fill();
  c.fillStyle = dark; c.globalAlpha = .35; c.beginPath(); c.ellipse(-12, 3, 12, 8, 0, 0, 7); c.fill(); c.globalAlpha = 1;
  if (a.shell) { c.fillStyle = dark; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-28 + i * 10, -14); c.lineTo(-20 + i * 10, -4); c.lineTo(-28 + i * 10, 6); c.lineTo(-34 + i * 10, -4); c.closePath(); c.globalAlpha = .55; c.fill(); } c.globalAlpha = 1; c.strokeStyle = '#fff'; c.lineWidth = 1; c.globalAlpha = .4; c.strokeRect(-30, -14, 40, 22); c.globalAlpha = 1; }
  if (a.ice) { c.fillStyle = '#e8f8ff'; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(-14 + i * 9 - 3, -12); c.lineTo(-14 + i * 9, -26 + Math.abs(i) * 5); c.lineTo(-14 + i * 9 + 3, -12); c.fill(); } }
  if (a.fire) { c.fillStyle = '#ffb030'; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(-14 + i * 9 - 3, -12); c.lineTo(-14 + i * 9 + (i ? i * 2 : 0), -26 + Math.abs(i) * 4); c.lineTo(-14 + i * 9 + 3, -12); c.fill(); } }
  if (a.tail) {
    c.strokeStyle = '#1a0408'; c.lineWidth = 1; for (let i = 0; i < 3; i++) { c.fillStyle = i % 2 ? '#3a0c14' : '#5a1220'; c.beginPath(); c.ellipse(-30 - i * 4, -1 - i * 3, 5 - i, 4 - i * .6, 0, 0, 7); c.fill(); c.stroke(); }
    c.fillStyle = '#ffd0d0'; c.beginPath(); c.moveTo(-47, -9); c.lineTo(-56, -4); c.lineTo(-47, -5); c.fill();
    const g = c.createRadialGradient(-44, -12, 1, -42, -9, 8); g.addColorStop(0, '#ffd6d6'); g.addColorStop(.4, '#ff3a4a'); g.addColorStop(1, '#8a0a18'); c.fillStyle = g; c.shadowColor = '#ff2a3a'; c.shadowBlur = 8; c.beginPath(); c.arc(-42, -9, 7, 0, 7); c.fill(); c.shadowBlur = 0;
  }
  // cabeza
  c.fillStyle = col; c.beginPath(); c.arc(18, -2, 12, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.arc(18, 2, 12, 0, Math.PI); c.fill();
  c.fillStyle = a.fire ? '#ffcf30' : '#ff4a4a'; for (const [ex, ey] of [[22, -6], [27, -3], [20, -10], [26, -9]]) { c.beginPath(); c.arc(ex, ey, 2.2, 0, 7); c.fill(); }
  c.strokeStyle = dark; c.lineWidth = 2; c.beginPath(); c.moveTo(28, 4); c.lineTo(32, 11); c.moveTo(24, 6); c.lineTo(26, 13); c.stroke();
  if (a.crown) { c.fillStyle = '#f2c14e'; c.beginPath(); c.moveTo(8, -14); c.lineTo(10, -26); c.lineTo(15, -17); c.lineTo(20, -28); c.lineTo(25, -17); c.lineTo(30, -26); c.lineTo(30, -14); c.closePath(); c.fill(); }
  c.restore();
  if (silh) { c.globalCompositeOperation = 'source-in'; c.fillStyle = '#2a2138'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over'; }
}
/* El Almanaque dibuja cada araña con los MISMOS dibujos del juego (así siempre coinciden con los diseños actuales) */
const ALB_L1 = ['small', 'normal', 'soldier'];
function albDraw(cv, a, silh) {
  const id = a.key || a.id, hadP = P, hadQ = Q, hadC = C, cam0 = G.cam, px0 = P && P.x, pw = (cv.width = 240, cv.height = 168);
  try {
    if (!C) C = { ghosts: [], haz: [], w: 4000, boss: null };
    if (!P) P = { x: 0, y: GY - 48, w: 28, h: 48, hp: 1, maxhp: 1, inv: 0, face: 1, shieldT: 0, shieldHP: 0, lampOn: false, hurt: 0 };
    P.x = 2400; G.cam = 0;
    ctx.save(); ctx.setTransform(RK, 0, 0, RK, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.shadowBlur = 0; ctx.fillStyle = '#2b2240'; ctx.fillRect(0, 0, W, H);
    const X = 480;
    if (id === 'queen') { Q = makeQueen(); Object.assign(Q, { x: X, y: 0, dir: 1, st: 'rest', sub: '', anim: 0, flash: 0, alive: true }); drawQueen(); }
    else if (BOSS[id]) { const b = cMakeBoss(id); Object.assign(b, { x: X, yo: 0, dir: 1, st: 'rest', atk: null, anim: 0, flash: 0, vx: 0, reveal: 1, exposed: 0, alive: true }); cDrawBoss(b); }
    else if (ALB_L1.includes(id)) { const e = mkEnemy(id, X - ETYPE[id].w / 2); e.anim = 0; e.hurt = 0; drawSpider(e); }
    else { const e = cMkEnemy(id, X - ETYPE[id].w / 2); e.dir = 1; e.anim = 0; e.hurt = 0; e.blind = 0; if (id === 'flyer') e.y = GY - 150; if (id === 'kidnap') e.y = 96; cDrawSpider(e); }
    ctx.restore();
    /* recortar el dibujo y centrarlo en la ficha */
    const rx = 120 * RK, ry = 60 * RK, rw = 720 * RK, rh = (GY + 40 - 60) * RK, im = ctx.getImageData(rx, ry, rw, rh).data; let x0 = rw, x1 = 0, y0 = rh, y1 = 0;
    for (let y = 0; y < rh; y += 2) for (let x = 0; x < rw; x += 2) { const o = (y * rw + x) * 4; if (Math.abs(im[o] - 43) + Math.abs(im[o + 1] - 34) + Math.abs(im[o + 2] - 64) < 14) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const c = cv.getContext('2d'); c.fillStyle = '#2b2240'; c.fillRect(0, 0, cv.width, cv.height);
    if (x1 > x0 && y1 > y0) { const bw = x1 - x0 + 4, bh = y1 - y0 + 4, k = Math.min(cv.width * .86 / bw, cv.height * .84 / bh, 2.2 * RK), dw = bw * k, dh = bh * k; c.imageSmoothingQuality = 'high'; c.drawImage(cv0(), rx + x0 - 2, ry + y0 - 2, bw, bh, (cv.width - dw) / 2, (cv.height - dh) / 2 + 2, dw, dh); }
    if (silh) { const id2 = c.getImageData(0, 0, cv.width, cv.height), d = id2.data; for (let i = 0; i < d.length; i += 4) { const df = Math.abs(d[i] - 43) + Math.abs(d[i + 1] - 34) + Math.abs(d[i + 2] - 64); if (df >= 14) { d[i] = 18; d[i + 1] = 13; d[i + 2] = 26; } else { d[i] = 43; d[i + 1] = 34; d[i + 2] = 64; } } c.putImageData(id2, 0, 0); }
  } catch (err) { window.__albErr = err.message + ' @ ' + (err.stack || '').split('\n')[1]; try { ctx.restore(); } catch (e2) { } cv.width = 120; cv.height = 84; albDrawOld(cv, a, silh); }
  finally { P = hadP; Q = hadQ; C = hadC; G.cam = cam0; if (P && px0 !== undefined) P.x = px0; }
}
const cv0 = () => document.getElementById('cv') || cv;
const BEQ = { queen: ['Garras reforzadas', 'Telarañas gigantes'], snowq: ['Escopeta de Nieve (ventisca)', 'Piel de Escarcha'], sandA: ['Colmillos Veloces'], sandB: ['Patas Aplastantes'], sandC: ['Cañón Corrosivo'], sandD: ['Caparazón Acorazado (solo la cola es vulnerable)', 'Pistola de Ácido'], celeste: ['Piel de Diamante (recibe menos daño)', 'Escopeta de Diamante (esquirlas)'], stonesp: ['Camuflaje Térmico', 'Armadura de Piedra'], cryo: ['Mirada de Piedra', 'Pistola de Lava'], empress: ['Caparazón Impenetrable', 'Escopeta de Nieve', 'Pistola de Ácido y Pistola de Lava', 'Espada de Fuego (fase 2)'] };
function albEq(a) { const g = GEAR[a.id], out = []; if (g) { if (g.w) out.push('Arma: ' + g.w); if (g.s) out.push('Escudo: ' + g.s.n + ' (' + g.s.hp + ' de resistencia, solo protege de frente)'); if (g.a) out.push('Armadura: ' + g.a.n + (g.a.red ? ' (−' + Math.round(g.a.red * 100) + '% de daño)' : '')); } return out.concat(BEQ[a.id] || []); }
function albInfo(a) {
  if (a.key) { const d = BOSS[a.key], i = BINFO[a.key]; return Object.assign({}, a, { hp: d.hp, ab: i.sk, wk: i.tip }); }
  return a;
}
function openAlbum(back) {
  const bad = a => a.boss ? '<span class="albt">JEFE</span>' : '';
  openPanel(`<h2>Almanaque de arañas</h2><p>Toca una araña para ver su vida, habilidades y debilidades.</p>
    <div class="albg">${ALB.map((a, i) => `<button class="albc ${a.boss ? 'bossc' : ''} ${albSeen(a) ? '' : 'albx0'}" data-i="${i}"><canvas width="120" height="84"></canvas><b>${albSeen(a) ? a.n : '???'}</b><small>${albSeen(a) ? a.sub : 'Aún no la has enfrentado'}</small>${albSeen(a) ? bad(a) : ''}</button>`).join('')}</div>
    <div class="row"><button class="btn" id="albx">Volver</button></div>`);
  document.querySelectorAll('.albc').forEach(b => { const a = ALB[+b.dataset.i]; const ok = albSeen(a); albDraw(b.querySelector('canvas'), a, !ok); b.onclick = () => { if (ok) albDetail(+b.dataset.i, back); else { b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 200); } }; });
  $('albx').onclick = () => { closePanel(); back(); };
}
function albDetail(i, back) {
  const a = albInfo(ALB[i]), prev = (() => { let k = i; do k = (k + ALB.length - 1) % ALB.length; while (!albSeen(ALB[k]) && k !== i); return k; })(), next = (() => { let k = i; do k = (k + 1) % ALB.length; while (!albSeen(ALB[k]) && k !== i); return k; })(), hpTxt = a.id === 'queen' ? 'según dificultad (1000 en Normal)' : a.hp;
  openPanel(`<h2 style="${a.boss ? 'color:#ff5a5a' : ''}">${a.n}</h2><p style="color:var(--fire);font-size:12px;letter-spacing:.1em;text-transform:uppercase">${a.sub} · ${a.where}</p>
    <canvas id="albbig" width="260" height="120" style="background:#120d1a;border-radius:6px;margin:6px auto;display:block;max-width:100%"></canvas>
    <div class="albst"><div><small>VIDA</small><b>${hpTxt}</b></div>${a.dmg !== undefined ? `<div><small>DAÑO</small><b>${a.dmg || '—'}</b></div>` : ''}<div><small>VELOCIDAD</small><b>${a.spd}</b></div></div>
    <p style="text-align:left;color:#ffb060;margin-bottom:2px"><b>Habilidades</b></p><ul style="text-align:left;margin:0 0 6px 18px;padding:0;color:var(--text);font-size:14px;line-height:1.45">${a.ab.map(t => `<li>${t}</li>`).join('')}</ul>
    ${albEq(a).length ? `<p style="text-align:left;color:#9fd8ff;margin:8px 0 2px"><b>Equipo</b></p><ul style="text-align:left;margin:0 0 6px 18px;padding:0;color:var(--text);font-size:14px;line-height:1.45">${albEq(a).map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
    <p style="text-align:left;color:#7bd36b;margin-top:8px"><b>Debilidad:</b> <span style="color:var(--text)">${a.wk}</span></p>
    <div class="row"><button class="btn" id="albp">◀</button><button class="btn" id="albl">Lista</button><button class="btn" id="albn">▶</button></div>`);
  albDraw($('albbig'), a); $('albp').onclick = () => albDetail(prev, back); $('albn').onclick = () => albDetail(next, back); $('albl').onclick = () => openAlbum(back);
}
(function () {
  const st = document.createElement('style'); st.textContent = `.albg{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px;max-height:52vh;overflow:auto;margin-top:8px;padding:2px}
.albc{position:relative;background:#1a1426;border:1px solid #3a3150;border-radius:6px;padding:6px 4px;color:#eee;font-family:inherit;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:1px}
.albc:hover{border-color:#ff8a2b;background:#241a33}.albc.bossc{border-color:#7a2a2a}.albc canvas{width:100%;height:auto;background:#120d1a;border-radius:4px}
.albc b{font-size:12px;line-height:1.15;margin-top:3px}.albc small{font-size:10px;color:#9a93ab}.albt{position:absolute;top:4px;right:4px;background:#b02a3a;color:#fff;font-size:9px;font-weight:700;border-radius:3px;padding:1px 4px}
.albst{display:flex;gap:8px;justify-content:center;margin:8px 0}.albst div{background:#1a1426;border-radius:6px;padding:6px 12px;min-width:80px}.albst small{display:block;font-size:10px;color:#9a93ab;letter-spacing:.1em}.albst b{font-size:15px;color:#ffd36a}`; document.head.appendChild(st);
})();

/* ===== Surf: carriles ===== */
Object.assign(KEYMAP, { ArrowDown: 'ldown', s: 'ldown', S: 'ldown' });
addEventListener('keydown', e => { if (!e.repeat && (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W')) { pressed.lup = true; G.upRawT = performance.now(); } });
(function () {
  const st = document.createElement('style'); st.textContent = '.k.lane{display:none!important}'; document.head.appendChild(st);
  const pl = $('padL'); if (!pl) return;
  for (const [k, t] of [['lup', '▲'], ['ldown', '▼']]) {
    const el = document.createElement('div'); el.className = 'k lane'; el.dataset.k = k; el.textContent = t; pl.appendChild(el);
    const on = e => { e.preventDefault(); setKey(k, true); el.classList.add('on'); }, off = e => { e.preventDefault(); setKey(k, false); el.classList.remove('on'); };
    el.addEventListener('pointerdown', on); el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
  }
})();

/* ===== Responsive: sin barras de desplazamiento visibles ===== */
(function () {
  const st = document.createElement('style');
  st.textContent = `html,body{overflow:hidden;overscroll-behavior:none}.panel,.albg{scrollbar-width:none;-ms-overflow-style:none}.panel::-webkit-scrollbar,.albg::-webkit-scrollbar{display:none;width:0;height:0}
@media (max-height:520px){.panel{padding:10px 14px}.panel h1{font-size:clamp(22px,5vw,34px)}.panel h2{font-size:20px;margin-bottom:4px}.panel p{font-size:12px;margin:3px 0}.panel .row{margin-top:8px;gap:6px}.panel .btn{padding:7px 12px;font-size:12px}.panel li{font-size:12px!important;line-height:1.3!important}.albg{max-height:42vh}.albst{margin:4px 0}.albst div{padding:3px 8px;min-width:64px}.albst b{font-size:13px}#albbig{max-height:22vh;width:auto}}
@media (max-width:480px){.albg{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}.panel{padding:12px 12px}}
body:has(#ui .panel) #pad{display:none!important}
.panel .row:last-of-type{position:sticky;bottom:-1px;background:rgba(14,11,22,.94);padding-bottom:6px;z-index:2}
@media (max-width:700px),(max-height:520px){body:has(#ui .panel) #top{display:none}}
.albc.albx0{opacity:.75}.albc.albx0 b{color:#8a7fa0}.albc.albx0 small{color:#6c6280}
@media (max-width:370px){html body #padL{grid-template-columns:repeat(2,54px)}html body #padR{grid-template-columns:repeat(3,48px)}html body .k{font-size:10px}html body #pad{padding-inline:8px}html body #padL .g,html body .g{gap:6px}}`;
  document.head.appendChild(st);
})();

/* ===== k6: cuartel (equipo, almanaque de armas, estilo), arcade y mercado ===== */
CAMP.cos = CAMP.cos || { own: {} };
CAMP.dia = CAMP.dia || 0; CAMP.arc = CAMP.arc || { clear: {}, best: {} }; CAMP.loadout = CAMP.loadout || null; CAMP.swordSel = CAMP.swordSel || null; CAMP.armorSel = CAMP.armorSel || null;
const COS_DEF = { p1: { hair: '#2b1d12', pants: '#3a2d4a', shirt: '#3f6d52', scarf: '#b02a3a', long: false, gl: false, band: false, aura: false }, p2: { hair: '#0f0d12', pants: '#3a2d4a', shirt: '#5bb9e6', scarf: '#b02a3a', long: false, gl: false, band: false, aura: false } };
function cosFix() { const c = CAMP.cos; c.own = c.own || {}; const old = ['hair', 'pants', 'shirt', 'scarf', 'long', 'gl', 'band', 'aura'].reduce((o, k) => { if (c[k] !== undefined) o[k] = c[k]; return o; }, {}); c.p1 = Object.assign({}, COS_DEF.p1, old, c.p1 || {}); c.p2 = Object.assign({}, COS_DEF.p2, c.p2 || {}); for (const k in old) delete c[k]; if (!c.expCeleste) { c.expCeleste = 1; if (!c.p2.shirt || c.p2.shirt === '#3f6d52') c.p2.shirt = '#5bb9e6'; } }
(function arcLoad() { try { const s = JSON.parse(Store.get('cueva_camp_v1') || 'null'); if (s) { if (s.cos) CAMP.cos = Object.assign(CAMP.cos, s.cos, { own: Object.assign({}, s.cos.own || {}) }); CAMP.dia = s.dia || 0; if (s.arc) CAMP.arc = Object.assign({ clear: {}, best: {} }, s.arc); CAMP.loadout = s.loadout || null; CAMP.swordSel = s.swordSel || null; CAMP.armorSel = ['iron', 'ice', 'stone'].includes(s.armorSel) ? s.armorSel : null; } } catch (e) { } cosFix(); })();

const HAIRC = [['#2b1d12', 'Castaño', 0], ['#0f0d12', 'Negro', 0], ['#c9a24a', 'Rubio', 80], ['#a02a1e', 'Pelirrojo', 80], ['#e9e6e0', 'Blanco', 100], ['#2f6fd0', 'Azul', 120], ['#d0509a', 'Rosa', 120], ['#3aa05a', 'Verde', 120]];
const SHIRTC = [['#3f6d52', 'Verde', 0], ['#3a5fa8', 'Azul', 80], ['#a83a3a', 'Rojo', 80], ['#6a4aa8', 'Morado', 80], ['#2a2a32', 'Negro', 100], ['#d8d4c8', 'Blanco', 100], ['#d0782a', 'Naranja', 80]];
const PANTC = [['#3a2d4a', 'Morado', 0], ['#27406a', 'Azul', 60], ['#25252c', 'Negro', 60], ['#6b5a3a', 'Caqui', 60]];
const AURAC = [['#ffd65a', 'Dorado', 0], ['#7fd8ff', 'Celeste', 60], ['#ff5a5a', 'Rojo', 60], ['#6be08a', 'Verde', 60], ['#b07aff', 'Violeta', 60], ['#ffffff', 'Blanco', 60], ['#ff8ad0', 'Rosa', 60], ['#ff9a3a', 'Naranja', 60]];
function hexA(h, a) { const n = parseInt((h || '#ffd65a').slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
const FRAMEC = [['#14141e', 'Negro', 0], ['#e0b030', 'Dorado', 50], ['#d83a3a', 'Rojo', 50], ['#3a8ad0', 'Azul', 50], ['#f0f0f0', 'Blanco', 50], ['#d0509a', 'Rosa', 50], ['#3aa05a', 'Verde', 50]];
const LENSC = [['#a0dcff', 'Celeste', 0], ['#ffd65a', 'Ámbar', 40], ['#ff7a7a', 'Rojo', 40], ['#8aff9a', 'Verde', 40], ['#d0a0ff', 'Violeta', 40], ['#303040', 'Oscuro', 40]];
const BANDC = [['', 'Igual que la bufanda', 0], ['#e0b030', 'Dorado', 40], ['#f0f0f0', 'Blanco', 40], ['#2a2a32', 'Negro', 40], ['#3a8ad0', 'Azul', 40], ['#3aa05a', 'Verde', 40], ['#d0509a', 'Rosa', 40]];
const SCARFC = [['#b02a3a', 'Rojo', 0], ['#e0b030', 'Dorado', 60], ['#3a8ad0', 'Azul', 60], ['#2a2a32', 'Negro', 60], ['#f0f0f0', 'Blanco', 60]];
const COSI = { long: ['Pelo largo', 500], gl: ['Gafas', 150], band: ['Cinta', 120], aura: ['Aura dorada', 300] };
const ARC_RATE = 1000;

function shade(hex, f) { const n = parseInt(hex.slice(1), 16), r = Math.min(255, Math.round((n >> 16) * f)), g = Math.min(255, Math.round(((n >> 8) & 255) * f)), b = Math.min(255, Math.round((n & 255) * f)); return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); }
function cosK(ch) { const c = CAMP.cos[ch || CAMP.char || 'p1'] || CAMP.cos.p1, o = CAMP.cos.own; return { hair: c.hair, shirt: c.shirt, pants: c.pants, scarf: c.scarf, long: c.long && !!o.long, gl: c.gl && !!o.gl, band: c.band && !!o.band, aura: c.aura && !!o.aura, auraC: c.auraC || '#ffd65a', glC: c.glC || '#14141e', glL: c.glL || '#a0dcff', bandC: c.bandC || c.scarf }; }
function cosOwned(kind, hex, price) { return price === 0 || !!CAMP.cos.own[kind + hex]; }

function cosPortrait(cv, ch) {
  const c = cv.getContext('2d'), K = cosK(ch), w = cv.width, h = cv.height; c.clearRect(0, 0, w, h);
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1c1430'); g.addColorStop(1, '#0e0a18'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.save(); c.translate(w / 2, h * .66); const s = h / 118; c.scale(s, s);
  if (K.aura) { const rg = c.createRadialGradient(0, -20, 6, 0, -20, 60); rg.addColorStop(0, hexA(K.auraC, .5)); rg.addColorStop(1, hexA(K.auraC, 0)); c.fillStyle = rg; c.fillRect(-70, -90, 140, 140); }
  c.fillStyle = K.pants; c.fillRect(-11, 16, 10, 24); c.fillRect(1, 16, 10, 24); c.fillStyle = '#17111f'; c.fillRect(-12, 38, 12, 5); c.fillRect(0, 38, 12, 5);
  if (K.long) { c.fillStyle = K.hair; c.beginPath(); c.moveTo(-9, -38); c.quadraticCurveTo(-21, -22, -16, 4); c.lineTo(-4, 0); c.quadraticCurveTo(-9, -18, 0, -32); c.fill(); }
  c.fillStyle = shade(K.shirt, .85); c.fillRect(-20, -20, 8, 26); c.fillRect(12, -20, 8, 26);
  c.fillStyle = K.shirt; c.beginPath(); c.moveTo(-13, -22); c.lineTo(13, -22); c.lineTo(11, 18); c.lineTo(-11, 18); c.fill();
  c.fillStyle = '#1e1426'; c.fillRect(-11, 12, 22, 4);
  c.fillStyle = K.scarf; c.fillRect(-12, -25, 24, 6);
  c.fillStyle = '#d9a779'; c.beginPath(); c.arc(0, -36, 11, 0, 7); c.fill();
  c.fillStyle = K.hair; c.beginPath(); c.arc(0, -38, 11.8, Math.PI * 1.02, Math.PI * 1.95); c.fill(); c.fillRect(-11.8, -39, 5, K.long ? 20 : 10);
  c.fillStyle = '#111'; c.fillRect(3, -37, 2.6, 3); c.fillRect(-4.5, -37, 2.6, 3);
  if (K.gl) { c.fillStyle = hexA(K.glC, .95); c.fillRect(-8, -39, 17, 6); c.fillStyle = hexA(K.glL, .6); c.fillRect(-7, -38.5, 6, 2); c.fillRect(2, -38.5, 6, 2); }
  if (K.band) { c.fillStyle = K.bandC; c.fillRect(-11.8, -43, 23.6, 4); }
  c.restore();
}

/* ---------- Almanaque de armas ---------- */
const WINFO = [
  { id: 'pistol', n: 'Pistola de fuego', sub: 'Arma base', where: 'Inicial', dmg: 25, cost: 1, spd: 'Rápida', ab: ['Disparo recto de largo alcance', 'Quema las telarañas'], use: 'Tu herramienta fiable: barata en munición.', col: '#ff8a2b' },
  { id: 'stone', n: 'Pistola de piedra', sub: 'Proyectil pesado', where: 'Galerías de Arena y Capital Imperio (cofre)', dmg: 32, cost: 1, spd: 'Media', ab: ['Bala de piedra con más daño por disparo'], use: 'Para arañas con más vida cuando quieres pegar fuerte sin gastar el doble.', col: '#9b9ba8' },
  { id: 'ice', n: 'Pistola de hielo', sub: 'Cono de escarcha', where: 'Ladera Helada (cofre) y Ghost Winter', dmg: 10, cost: 2, spd: 'Lenta', ab: ['Cono de corto alcance', 'Congela 3 s a todos los alcanzados'], use: 'Frena grupos y gana tiempo para recargar o retirarte.', col: '#9fd8ff' },
  { id: 'acid', n: 'Pistola de ácido', sub: 'Chorro en arco', where: 'Senda Verde (cofre) y Reino del Fin', dmg: 12, cost: 1, stream: 'Mantén FUEGO para rociar: gasta unas 2 balas por segundo.', spd: 'Continuo', ab: ['Chorro corrosivo continuo', 'Revela a la Araña de Piedra Invisible', 'Atraviesa a los enemigos en fila'], use: 'Ideal para castigar a varias arañas en fila y para detectar invisibles; alcance medio.', col: '#8cc63f' },
  { id: 'lava', n: 'Pistola de lava', sub: 'Chorro de fuego', where: 'Derrota a la Araña Criogénica', dmg: 40, cost: 2, stream: 'Mantén FUEGO para rociar: gasta unas 3 balas por segundo.', spd: 'Continuo', ab: ['Chorro de lava continuo', 'Quema las telarañas y derrite el hielo'], use: 'Tu mejor arma de cerca para jefes y arañas acorazadas; alcance corto.', col: '#ff5a1c' },
  { id: 'dia', n: 'Escopeta de diamante', sub: 'Disparo en abanico', where: 'Derrota a la Araña Celeste', dmg: 36, cost: 2, spd: 'Lenta', ab: ['Abanico de 320 px de alcance', 'Corta los hilos de las secuestradoras'], use: 'Para grupos cercanos y para salvar a la chica en la defensa.', col: '#9be8ff' },
  { id: 'stick', n: 'Palo de madera', sub: 'Cuerpo a cuerpo', where: 'Inicial', dmg: 20, cost: 0, spd: 'Rápida', ab: ['Golpe corto', 'El Guerrero encadena un combo descendente'], use: 'No gasta munición.', melee: 1, col: '#8a5a2a' },
  { id: 'fire', n: 'Espada de Fuego', sub: 'Cuerpo a cuerpo', where: 'Derrota a la Araña de Piedra', dmg: 45, cost: 0, spd: 'Rápida', ab: ['Gran alcance y daño', 'Rompe la coraza de la Emperatriz en dos impactos'], use: 'El arma cuerpo a cuerpo definitiva.', melee: 1, col: '#ffb030' }
];
WINFO.push(
  { id: 'sice', n: 'Espada de Hielo', sub: 'Cuerpo a cuerpo', where: 'Cómprala en el Mercado · 8 ◆', price: 8, dmg: 30, cost: 0, spd: 'Rápida', ab: ['Ralentiza a la araña golpeada (3 s)', 'Buen alcance'], use: 'Para controlar a las arañas rápidas y mantenerlas a raya.', melee: 1, msw: 1, col: '#9fe0ff' },
  { id: 'sacid', n: 'Espada de Ácido', sub: 'Cuerpo a cuerpo', where: 'Cómprala en el Mercado · 12 ◆', price: 12, dmg: 70, cost: 0, spd: 'Media', ab: ['Gran daño por golpe', 'Rompe escudos y corazas'], use: 'Un golpe y las arañas medianas caen.', melee: 1, msw: 1, col: '#8bff3a' },
  { id: 'sbolt', n: 'Espada de Rayos', sub: 'Cuerpo a cuerpo', where: 'Cómprala en el Mercado · 20 ◆', price: 20, dmg: 100, cost: 0, spd: 'Muy rápida', ab: ['Impacto devastador y el mayor alcance', 'Al completar un combo de 15 golpes descarga un rayo que arrasa a todos los enemigos cercanos'], use: 'La espada definitiva: encadena golpes sin fallar y suelta la tormenta.', melee: 1, msw: 1, col: '#ffe85a' }
);
function wOwned(w) { return w.id === 'stick' || (w.msw ? !!(CAMP.gear.msw || {})[w.id] : w.id === 'fire' ? CAMP.gear.sword === 'fire' : CAMP.gear.weapons.includes(w.id)); }
function wDraw(cv, w, silh) {
  const c = cv.getContext('2d'), W2 = cv.width, H2 = cv.height; c.clearRect(0, 0, W2, H2); c.save(); c.translate(W2 / 2, H2 / 2); c.lineCap = 'round'; c.lineJoin = 'round';
  if (w.id === 'stick') { c.strokeStyle = w.col; c.lineWidth = 8; c.beginPath(); c.moveTo(-34, 22); c.lineTo(34, -22); c.stroke(); c.strokeStyle = '#6b4a2b'; c.lineWidth = 3; c.beginPath(); c.moveTo(-34, 22); c.lineTo(34, -22); c.stroke(); }
  else if (w.id === 'fire') { c.fillStyle = '#d8dce6'; c.beginPath(); c.moveTo(-30, 22); c.lineTo(-24, 28); c.lineTo(34, -26); c.lineTo(30, -32); c.closePath(); c.fill(); c.fillStyle = '#ff8a2b'; c.shadowColor = '#ff6a14'; c.shadowBlur = 12; c.beginPath(); c.moveTo(18, -16); c.quadraticCurveTo(10, -34, 30, -40); c.quadraticCurveTo(26, -26, 38, -22); c.quadraticCurveTo(28, -18, 18, -16); c.fill(); c.shadowBlur = 0; c.strokeStyle = '#6b4a2b'; c.lineWidth = 6; c.beginPath(); c.moveTo(-34, 26); c.lineTo(-24, 16); c.stroke(); c.strokeStyle = '#c4792d'; c.lineWidth = 4; c.beginPath(); c.moveTo(-32, 10); c.lineTo(-18, 24); c.stroke(); }
  else if (w.msw) {
    const cl = w.col; c.fillStyle = '#6b4a2b'; c.fillRect(-34, 18, 14, 7); c.save(); c.translate(-26, 22); c.rotate(-.62); c.fillStyle = '#c9ced8'; c.fillRect(8, -5, 62, 10); c.fillStyle = '#8a8f9a'; c.fillRect(-4, -9, 8, 18); c.shadowColor = cl; c.shadowBlur = 14; c.fillStyle = cl; c.globalAlpha = .85; c.fillRect(12, -3, 54, 6);
    if (w.id === 'sbolt') { c.globalAlpha = 1; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(14, -4); c.lineTo(26, 3); c.lineTo(36, -3); c.lineTo(50, 3); c.lineTo(62, -2); c.stroke(); }
    if (w.id === 'sacid') { c.globalAlpha = 1; c.fillStyle = cl; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(20 + i * 14, 9 + (i % 2) * 3, 3, 0, 7); c.fill(); } }
    if (w.id === 'sice') { c.globalAlpha = 1; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(66, -5); c.lineTo(78, 0); c.lineTo(66, 5); c.fill(); }
    c.restore();
  }
  else { const long = w.id === 'dia' || w.id === 'ice' ? 1 : 0; c.fillStyle = '#23202b'; c.fillRect(-36, -8, 58 + long * 12, 14); c.fillStyle = '#3a3646'; c.fillRect(20, -6, 22 + long * 10, 9); c.fillStyle = '#4a2f1b'; c.beginPath(); c.moveTo(-34, 4); c.lineTo(-22, 4); c.lineTo(-26, 26); c.lineTo(-38, 24); c.fill(); c.fillStyle = w.col; c.shadowColor = w.col; c.shadowBlur = 10; c.fillRect(-10, -6, 22, 4); c.fillRect(40 + long * 10, -5, 5, 7); c.shadowBlur = 0; if (w.id === 'dia') { c.fillStyle = '#23202b'; c.fillRect(-30, -14, 60, 5); } if (w.id === 'acid') { c.fillStyle = w.col; c.beginPath(); c.arc(0, -14, 5, 0, 7); c.fill(); } }
  c.restore(); if (silh) { c.globalCompositeOperation = 'source-in'; c.fillStyle = '#2a2138'; c.fillRect(0, 0, W2, H2); c.globalCompositeOperation = 'source-over'; }
}
function openWAlbum(back) {
  G.mode = 'title';
  openPanel(`<h2>Almanaque de armas</h2><p>Las armas que consigas se desbloquean aquí. Las que aún no tienes aparecen como sombra.</p>
    <div class="albg">${WINFO.map((w, i) => { const ok = wOwned(w); return `<button class="albc ${ok ? '' : 'albx0'}" data-i="${i}"><canvas width="120" height="84"></canvas><b>${ok ? w.n : '???'}</b><small>${ok ? w.sub : 'Aún no la tienes'}</small></button>`; }).join('')}</div>
    <div class="row"><button class="btn" id="wx">Volver</button></div>`);
  document.querySelectorAll('.albc').forEach(b => { const w = WINFO[+b.dataset.i], ok = wOwned(w); wDraw(b.querySelector('canvas'), w, !ok); b.onclick = () => { if (ok) wDetail(+b.dataset.i, back); else b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 200); }; });
  $('wx').onclick = () => { closePanel(); back(); };
}
function wDetail(i, back) {
  const w = WINFO[i], own = WINFO.map((x, k) => k).filter(k => wOwned(WINFO[k])), pos = own.indexOf(i), prev = own[(pos + own.length - 1) % own.length], next = own[(pos + 1) % own.length];
  openPanel(`<h2>${w.n}</h2><p style="color:var(--fire);font-size:12px;letter-spacing:.1em;text-transform:uppercase">${w.sub} · ${w.where}</p>
    <canvas id="wbig" width="260" height="120" style="background:#120d1a;border-radius:6px;margin:6px auto;display:block;max-width:100%"></canvas>
    <div class="albst"><div><small>DAÑO</small><b>${w.dmg}</b></div><div><small>MUNICIÓN</small><b>${w.melee ? '—' : w.stream ? (w.id === 'lava' ? '≈3' : '≈2') + ' / segundo' : w.cost + ' / disparo'}</b></div><div><small>RITMO</small><b>${w.spd}</b></div></div>
    <ul style="text-align:left;margin:0 0 6px 18px;padding:0;color:var(--text);font-size:14px;line-height:1.45">${w.ab.map(t => `<li>${t}</li>`).join('')}</ul>
    <p style="text-align:left;color:#7bd36b;margin-top:8px"><b>Uso:</b> <span style="color:var(--text)">${w.use}</span></p>
    <div class="row"><button class="btn" id="wp">◀</button><button class="btn" id="wl">Lista</button><button class="btn" id="wn">▶</button></div>`);
  wDraw($('wbig'), w); $('wp').onclick = () => wDetail(prev, back); $('wn').onclick = () => wDetail(next, back); $('wl').onclick = () => openWAlbum(back);
}

/* ---------- Equipamiento (antes de cada nivel) ---------- */
function cLoadW(g) { const own = g.weapons.slice(), lo = CAMP.loadout; const w = lo ? lo.filter(x => own.includes(x)) : []; return w.length ? w.slice(0, 1) : own.slice(0, 1); }
function cSwordSel(g) { const s = CAMP.swordSel; if (s && (g.msw || {})[s]) return s; return g.sword === 'fire' && s !== 'stick' && !(s && s !== 'fire') ? 'fire' : (s === 'fire' && g.sword === 'fire' ? 'fire' : 'stick'); }
const ARMS = [
  { id: 'iron', n: 'Armadura de hierro', col: '#b4bdc7', col2: '#5b636d', where: 'Cómprala en una tienda del juego', own: g => g.iron > 0 || !!g.ironOwn, info: g => 'Escudo ' + Math.round(g.iron || 100) + ' · −15% de daño' },
  { id: 'ice', n: 'Armadura de hielo', col: '#aeeeff', col2: '#4a9cc0', where: 'Piezas que sueltan las arañas del mundo de hielo', own: g => g.icePc > 0 || g.iceOwn > 0 || (CAMP.char === 'p1' && !!CAMP.done.hielo), info: g => (g.icePc || g.iceOwn || 3) + '/3 piezas · −' + (10 + 5 * (g.icePc || g.iceOwn || 3)) + '% de daño · ralentiza (Normal)' },
  { id: 'stone', n: 'Armadura de piedra', col: '#9d9daa', col2: '#4a4a56', where: 'Derrota a los subjefes del desierto subterráneo', own: g => g.stone > 0 || g.stoneOwn > 0, info: g => (g.stone || g.stoneOwn) + '/4 piezas · −' + (8 * Math.min(4, g.stone || g.stoneOwn) + 8) + '% de daño' },
  { id: 'royal', n: 'Armadura Imperial', col: '#e3ac24', col2: '#24100f', where: 'Cómprala en el Mercado (250 ◆)', own: g => !!g.royal, info: g => 'Escudo 300 · −50% de daño · casi indestructible' }
];
function armDraw(cv, a, silh) {
  const x = cv.getContext('2d'), w = cv.width, h = cv.height; x.clearRect(0, 0, w, h); x.fillStyle = '#120e1c'; x.fillRect(0, 0, w, h);
  const c1 = silh ? '#241d33' : a.col, c2 = silh ? '#1a1526' : a.col2; x.save(); x.translate(w / 2, h / 2 + 2);
  if (a.id === 'cape') { x.fillStyle = silh ? '#241d33' : '#d8653a'; x.beginPath(); x.moveTo(-14, -30); x.lineTo(14, -30); x.lineTo(34, 34); x.quadraticCurveTo(0, 22, -34, 34); x.closePath(); x.fill(); x.fillStyle = silh ? '#1a1526' : '#6a1a10'; x.fillRect(-14, -32, 28, 6); }
  else if (a.id === 'auto') { x.fillStyle = '#6a6080'; x.font = '700 22px Chakra Petch,sans-serif'; x.textAlign = 'center'; x.fillText('AUTO', 0, 8); }
  else {
    x.fillStyle = c2; x.beginPath(); x.ellipse(-30, -18, 13, 9, -.3, 0, 7); x.ellipse(30, -18, 13, 9, .3, 0, 7); x.fill();
    x.fillStyle = c1; x.beginPath(); x.moveTo(-24, -28); x.lineTo(24, -28); x.lineTo(28, 10); x.quadraticCurveTo(0, 36, -28, 10); x.closePath(); x.fill();
    x.strokeStyle = c2; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -26); x.lineTo(0, 24); x.moveTo(-18, -4); x.lineTo(18, -4); x.stroke();
    if (!silh && a.id === 'ice') { x.fillStyle = 'rgba(255,255,255,.8)'; x.fillRect(-12, -18, 4, 4); x.fillRect(8, 0, 4, 4); }
    if (!silh && a.id === 'royal') {
      const g0 = x.createRadialGradient(0, -4, 4, 0, -4, 46); g0.addColorStop(0, 'rgba(255,190,60,.35)'); g0.addColorStop(1, 'rgba(255,120,30,0)'); x.fillStyle = g0; x.fillRect(-60, -50, 120, 100);
      x.fillStyle = '#e3ac24'; for (const sd of [-1, 1]) { x.beginPath(); x.moveTo(sd * 24, -26); x.lineTo(sd * 36, -40); x.lineTo(sd * 36, -22); x.closePath(); x.fill(); }
      x.fillStyle = '#24100f'; x.beginPath(); x.moveTo(-24, -28); x.lineTo(24, -28); x.lineTo(20, -18); x.lineTo(-20, -18); x.closePath(); x.fill();
      x.fillStyle = '#e3ac24'; x.beginPath(); x.moveTo(-22, -20); x.lineTo(22, -20); x.lineTo(26, 8); x.quadraticCurveTo(0, 30, -26, 8); x.closePath(); x.fill();
      x.fillStyle = '#24100f'; x.fillRect(-26, 6, 52, 5); x.strokeStyle = '#b2191a'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -20); x.lineTo(0, 24); x.stroke();
      x.fillStyle = '#d8342a'; x.shadowColor = '#ff3a2a'; x.shadowBlur = 10; x.beginPath(); x.moveTo(0, -12); x.lineTo(7, -4); x.lineTo(0, 6); x.lineTo(-7, -4); x.closePath(); x.fill(); x.shadowBlur = 0;
      x.fillStyle = '#ffe08a'; x.fillRect(-16, -18, 4, 3); x.fillRect(12, -18, 4, 3);
    }
  }
  x.restore();
}
const ARM_PAL = { iron: ['#b9c2cf', '#69737f', '#eef3fa'], ice: ['#bfe9ff', '#5fa8d8', '#ffffff'], stone: ['#9b9ba8', '#555563', '#d5d5e0'], royal: ['#e3ac24', '#24100f', '#d8342a'] };
function eqPortrait(cv, gun, sw, ar) {
  cosPortrait(cv, CAMP.char);
  const c = cv.getContext('2d'), w = cv.width, h = cv.height, s = h / 118, pal = ar && ARM_PAL[ar];
  c.save(); c.translate(w / 2, h * .66); c.scale(s, s); c.lineJoin = 'round'; c.lineCap = 'round';
  if (ar === 'royal') { const rg = c.createRadialGradient(0, -14, 6, 0, -14, 62); rg.addColorStop(0, 'rgba(255,190,60,.38)'); rg.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = rg; c.fillRect(-70, -90, 140, 150); }
  if (pal) {
    const [m, d, hl] = pal;
    const FULL = ar !== 'iron';
    if (FULL) {
      c.fillStyle = d; c.fillRect(-11, 16, 10, 24); c.fillRect(1, 16, 10, 24); c.fillStyle = m; c.fillRect(-11, 16, 10, 5); c.fillRect(1, 16, 10, 5); c.fillRect(-12, 36, 12, 5); c.fillRect(0, 36, 12, 5);
      c.fillStyle = hl; c.beginPath(); c.arc(-6, 27, 3, 0, 7); c.arc(6, 27, 3, 0, 7); c.fill();
      c.fillStyle = d; c.fillRect(-20, -20, 8, 26); c.fillRect(12, -20, 8, 26); c.fillStyle = m; c.fillRect(-20, 0, 8, 6); c.fillRect(12, 0, 8, 6);
    }
    c.fillStyle = d; c.beginPath(); c.moveTo(-13, -22); c.lineTo(13, -22); c.lineTo(11, 18); c.lineTo(-11, 18); c.closePath(); c.fill();
    c.fillStyle = m; c.beginPath(); c.moveTo(-13, -22); c.lineTo(13, -22); c.lineTo(11, -4); c.lineTo(0, 3); c.lineTo(-11, -4); c.closePath(); c.fill();
    c.fillStyle = hl; c.beginPath(); c.moveTo(-9, -20); c.lineTo(-2, -20); c.lineTo(-3, -9); c.lineTo(-9, -12); c.closePath(); c.fill();
    c.fillStyle = m; c.fillRect(-11, 12, 22, 4);
    if (ar === 'royal') { c.fillStyle = hl; c.beginPath(); c.moveTo(0, -14); c.lineTo(4, -8); c.lineTo(0, -2); c.lineTo(-4, -8); c.closePath(); c.fill(); }
    if (FULL) {
      c.fillStyle = m; c.beginPath(); c.arc(-17, -21, 7, 0, 7); c.arc(17, -21, 7, 0, 7); c.fill(); c.fillStyle = hl; c.beginPath(); c.arc(-18, -23, 2.6, 0, 7); c.arc(16, -23, 2.6, 0, 7); c.fill();
      if (ar === 'royal') { c.fillStyle = m; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 19, -26); c.lineTo(sd * 27, -38); c.lineTo(sd * 25, -22); c.closePath(); c.fill(); } }
      c.fillStyle = m; c.beginPath(); c.arc(0, -39, 12.6, Math.PI, 0); c.lineTo(12.6, -34); c.lineTo(-12.6, -34); c.closePath(); c.fill();
      c.fillStyle = d; c.fillRect(-12.6, -41, 25.2, 3); c.fillStyle = hl; c.fillRect(-1.6, -56, 3.2, 14);
      if (ar === 'royal') { c.fillStyle = hl; c.beginPath(); c.moveTo(-2, -52); c.quadraticCurveTo(-12, -62, -18, -48); c.quadraticCurveTo(-10, -52, -2, -44); c.fill(); }
      c.fillStyle = '#111'; c.fillRect(3, -37, 2.6, 3); c.fillRect(-4.5, -37, 2.6, 3);
    }
  }
  const gi = WINFO.find(x => x.id === gun), si = WINFO.find(x => x.id === sw);
  if (si) { const t = document.createElement('canvas'); t.width = 120; t.height = 84; wDraw(t, si, false); c.save(); c.translate(27, -4); c.rotate(-.12); c.scale(.66, .66); c.drawImage(t, -60, -42); c.restore(); }
  if (gi) { const t = document.createElement('canvas'); t.width = 120; t.height = 84; wDraw(t, gi, false); c.save(); c.translate(-2, 12); c.scale(.5, .5); c.drawImage(t, -60, -42); c.restore(); }
  c.restore();
}
function openLoadout(next, back) {
  G.mode = 'title'; const menuMode = next === back; const g = CAMP.gear; let arPicked = !!CAMP.armorSel, gun = cLoadW(g)[0], sw = cSwordSel(g), ar = CAMP.armorSel && ARMS.find(a => a.id === CAMP.armorSel && a.own(g)) ? CAMP.armorSel : ((ARMS.find(a => a.own(g)) || {}).id || null);
  const guns = WINFO.filter(w => !w.melee && wOwned(w)), melee = WINFO.filter(w => w.melee && wOwned(w));
  const draw = () => {
    const sup = [['Balas', g.ammo === undefined ? 50 : g.ammo], ['Rocas', g.rocks === undefined ? 20 : g.rocks], ['Antorchas', g.torch === undefined ? 3 : g.torch], ['Leche', g.milk || 0], ['Escudos', g.shieldItems || 0]];
    const ownedArms = ARMS.filter(a => a.own(g));
    openPanel(`<h2>Equipamiento</h2><p>Llevas 1 arma de fuego, 1 cuerpo a cuerpo y 1 armadura. Solo aparece lo que ya tienes; lo demás se compra en el Mercado.${menuMode ? ' Tus cambios se guardan solos.' : ''}</p>
      <div class="chars">${['p1', 'p2'].map(k => `<button class="btn chc ${CAMP.char === k ? 'sel' : ''}" data-who="${k}"><b>${CHARS[k].n}</b>${charSkillBox(k)}</button>`).join('')}</div>
      <div class="eqtop"><canvas id="eqp" width="130" height="176"></canvas><div class="eqsup">${sup.map(s => `<div><small>${s[0]}</small><b>${s[1]}</b></div>`).join('')}<div><small>Monedas</small><b>${g.coins || 0}</b></div></div></div>
      <p style="text-align:left;margin:6px 0 2px;color:#ffb060"><b>Arma de fuego</b> <small style="color:#9a93ab">(elige una)</small></p>
      <div class="albg">${guns.map(w => `<button class="albc ${gun === w.id ? 'eq' : ''}" data-g="${w.id}"><canvas width="120" height="84"></canvas><b>${w.n}</b><small>${gun === w.id ? '✔ Equipada' : 'En el baúl'}</small></button>`).join('')}</div>
      <p style="text-align:left;margin:8px 0 2px;color:#ffb060"><b>Cuerpo a cuerpo</b> <small style="color:#9a93ab">(elige una)</small></p>
      <div class="albg">${melee.map(w => `<button class="albc ${sw === w.id ? 'eq' : ''}" data-m="${w.id}"><canvas width="120" height="84"></canvas><b>${w.n}</b><small>${sw === w.id ? '✔ Equipada' : 'En el baúl'}</small></button>`).join('')}</div>
      <p style="text-align:left;margin:8px 0 2px;color:#ffb060"><b>Armaduras</b> <small style="color:#9a93ab">(elige una)</small></p>
      <div class="albg">${ownedArms.map(a => `<button class="albc ${ar === a.id ? 'eq' : ''}" data-a="${a.id}"><canvas width="120" height="84"></canvas><b>${a.n}</b><small>${(ar === a.id ? '✔ ' : '') + a.info(g)}</small></button>`).join('')}${g.cape ? `<button class="albc eq" data-cape="1" disabled><canvas width="120" height="84"></canvas><b>Capa de Lava</b><small>Siempre equipada · inmunidad al hielo</small></button>` : ''}</div>
      <div class="row">${menuMode ? '' : '<button class="btn go" id="eqgo">Comenzar</button>'}<button class="btn" id="eqb">Volver</button></div>`);
    eqPortrait($('eqp'), gun, sw, ar);
    document.querySelectorAll('.chc[data-who]').forEach(b => b.onclick = () => { if (b.dataset.who === CAMP.char) return; CAMP.loadout = [gun]; CAMP.swordSel = sw; CAMP.armorSel = ar; CAMP.char = b.dataset.who; campSave(); openLoadout(next, back); });
    document.querySelectorAll('.albc[data-g]').forEach(b => { const w = WINFO.find(x => x.id === b.dataset.g); wDraw(b.querySelector('canvas'), w, false); b.onclick = () => { gun = w.id; draw(); }; });
    document.querySelectorAll('.albc[data-m]').forEach(b => { const w = WINFO.find(x => x.id === b.dataset.m); wDraw(b.querySelector('canvas'), w, false); b.onclick = () => { sw = w.id; draw(); }; });
    document.querySelectorAll('.albc[data-a]').forEach(b => { const id = b.dataset.a, a = id === 'auto' ? { id: 'auto' } : ARMS.find(x => x.id === id); armDraw(b.querySelector('canvas'), a, false); b.onclick = () => { ar = id === 'auto' ? null : id; arPicked = true; draw(); }; });
    const cp = document.querySelector('.albc[data-cape]'); if (cp) armDraw(cp.querySelector('canvas'), { id: 'cape' }, false);
    if (menuMode) { CAMP.loadout = [gun]; CAMP.swordSel = sw; CAMP.armorSel = arPicked ? ar : CAMP.armorSel; campSave(); } else $('eqgo').onclick = () => { CAMP.loadout = [gun]; CAMP.swordSel = sw; CAMP.armorSel = arPicked ? ar : CAMP.armorSel; campSave(); closePanel(); next(); };
    $('eqb').onclick = () => { closePanel(); back(); };
  };
  draw();
}

/* ---------- Tienda de estilo ---------- */
let COS_BUY = false;
function openCosBuy(back) { COS_BUY = true; openCosShop(() => { COS_BUY = false; back(); }); }
function openCosShop(back, msg, who) {
  G.mode = 'title'; who = who || CAMP.char || 'p1'; const co = CAMP.cos, c = co[who], g = CAMP.gear;
  const sw = (kind, list, cur, field) => list.map(([hex, n, p], i) => { const own = cosOwned(kind, hex, p); if (own === COS_BUY) return ''; return `<button class="sw ${(c[field] || '') === hex ? 'sel' : ''} ${own ? '' : 'lk'}" data-k="${kind}" data-f="${field}" data-h="${hex}" data-p="${p}" title="${n}${own ? '' : ' · ' + p + ' monedas'}" style="background:${hex}">${own ? '' : '<i>' + p + '</i>'}</button>`; }).join('');
  const rw = (t, h) => h ? `<small>${t}</small><div class="sws">${h}</div>` : '';
  openPanel(`<h2>${COS_BUY ? 'Mercado · Cosméticos' : 'Estilo'}</h2><p>${COS_BUY ? 'Tienes <b style="color:var(--gold)">' + (g.coins || 0) + '</b> monedas. Solo aparece lo que aún no tienes; lo que compras se queda para siempre.' : 'Elige entre lo que ya tienes. Para comprar más ve al Mercado.'} ${msg || ''}</p>
    <div class="chars">${['p1', 'p2'].map(k => `<button class="btn chc ${who === k ? 'sel' : ''}" data-who="${k}"><b>${CHARS[k].n}</b></button>`).join('')}</div>
    <div class="eqtop"><canvas id="eqp" width="150" height="200"></canvas><div class="cosl">
      ${rw('Pelo · color', sw('hair', HAIRC, c.hair, 'hair'))}
      ${rw('Camiseta', sw('shirt', SHIRTC, c.shirt, 'shirt'))}
      ${rw('Pantalón', sw('pants', PANTC, c.pants, 'pants'))}
      ${rw('Bufanda y cinta', sw('scarf', SCARFC, c.scarf, 'scarf'))}
      ${co.own.gl || COS_BUY ? rw('Gafas · marco' + (co.own.gl ? '' : ' (compra las Gafas)'), sw('glC', FRAMEC, c.glC || '#14141e', 'glC')) + rw('Gafas · cristal', sw('glL', LENSC, c.glL || '#a0dcff', 'glL')) : ''}
      ${co.own.band || COS_BUY ? rw('Cinta · color' + (co.own.band ? '' : ' (compra la Cinta)'), sw('bandC', BANDC, c.bandC === undefined ? '' : c.bandC, 'bandC')) : ''}
      ${co.own.aura || COS_BUY ? rw('Aura · color' + (co.own.aura ? '' : ' (compra el Aura)'), sw('auraC', AURAC, c.auraC || '#ffd65a', 'auraC')) : ''}
      </div></div>
    <div class="albg">${Object.entries(COSI).map(([k, [n, p]]) => { const own = !!co.own[k]; if (own === COS_BUY) return ''; return `<button class="albc ${own && c[k] ? 'eq' : ''}" data-c="${k}"><b>${n}</b><small>${own ? (c[k] ? '✔ Puesto' : 'Comprado · toca para ponerlo') : p + ' monedas'}</small></button>`; }).join('')}</div>
    <div class="row"><button class="btn go" id="csx">${COS_BUY ? 'Volver al Mercado' : 'Listo'}</button></div>`);
  cosPortrait($('eqp'), who);
  document.querySelectorAll('.chc[data-who]').forEach(b => b.onclick = () => openCosShop(back, '', b.dataset.who));
  document.querySelectorAll('.sw').forEach(b => b.onclick = () => {
    const kind = b.dataset.k, hex = b.dataset.h, p = +b.dataset.p, f = b.dataset.f;
    if (!cosOwned(kind, hex, p)) { if ((g.coins || 0) < p) { openCosShop(back, '<span style="color:#ff8a8a">No te alcanzan las monedas.</span>', who); return; } g.coins -= p; co.own[kind + hex] = true; SFX.buy && SFX.buy(); }
    c[f] = hex; campSave(); openCosShop(back, '', who);
  });
  document.querySelectorAll('.albc[data-c]').forEach(b => b.onclick = () => {
    const k = b.dataset.c, p = COSI[k][1];
    if (!co.own[k]) { if ((g.coins || 0) < p) { openCosShop(back, '<span style="color:#ff8a8a">No te alcanzan las monedas.</span>', who); return; } g.coins -= p; co.own[k] = true; c[k] = true; SFX.buy && SFX.buy(); } else c[k] = !c[k];
    campSave(); openCosShop(back, '', who);
  });
  $('csx').onclick = () => { closePanel(); back(); };
}

/* ---------- Mercado ---------- */
const MK_SUP = [['ammo', 'Balas ×25', 40, 25], ['rocks', 'Rocas ×10', 30, 10], ['torch', 'Antorcha ×1', 60, 1], ['milk', 'Leche ×1', 80, 1], ['shieldItems', 'Escudo ×1', 90, 1]];
function mkSwordModal(w, back) {
  const g = CAMP.gear, cOk = (g.coins || 0) >= w.price * ARC_RATE, dOk = CAMP.dia >= w.price, m = document.createElement('div'); m.id = 'bm'; m.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:9999;background:rgba(5,3,10,.72);display:flex;align-items:center;justify-content:center;padding:16px';
  if (!document.getElementById('bmst')) {
    const st = document.createElement('style'); st.id = 'bmst'; st.textContent = `
#bm{backdrop-filter:blur(3px)}
#bm .bmc{background:linear-gradient(#251b33,#171021);border:1px solid #ff8a2b;border-radius:14px;padding:20px 18px 16px;max-width:380px;width:100%;box-sizing:border-box;text-align:center;box-shadow:0 12px 44px #000,0 0 24px rgba(255,138,43,.18);animation:bmIn .18s ease-out}
@keyframes bmIn{from{transform:scale(.94);opacity:0}to{transform:none;opacity:1}}
#bm .bmi{width:54px;height:54px;margin:-44px auto 8px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:28px;background:radial-gradient(circle at 35% 30%,#7a3a8a,#2e1640);border:2px solid #ffb060;box-shadow:0 0 14px rgba(255,150,70,.45)}
#bm h3{margin:0 0 4px;color:#ffd9a8;font-size:19px}
#bm .bms{margin:0 0 14px;color:#b9b0c8;font-size:12px}
#bm .bmo{display:flex;flex-direction:column;gap:9px}
#bm .bmb{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;box-sizing:border-box;padding:11px 14px;border-radius:10px;border:1px solid #ff8a2b;background:linear-gradient(#ff9a3c,#ee7a1a);color:#1b0f05;font:inherit;font-weight:700;cursor:pointer;text-align:left;transition:transform .1s,filter .1s}
#bm .bmb:hover:not([disabled]){transform:translateY(-1px);filter:brightness(1.08)}
#bm .bmb b{font-size:14px;display:block}
#bm .bmb small{display:block;font-size:11px;font-weight:600;opacity:.8;margin-top:1px}
#bm .bmb .pp{font-size:16px;white-space:nowrap}
#bm .bmb.d{background:linear-gradient(#5ac8fa,#2f9ad8);border-color:#7fd6ff}
#bm .bmb[disabled]{background:#2a2236;border-color:#4a3e5c;color:#8f84a3;cursor:not-allowed}
#bm .bmb[disabled] small{color:#ff9a8a;opacity:1}
#bm .bmn{margin-top:12px;background:none;border:0;color:#b9b0c8;font:inherit;font-size:13px;cursor:pointer;text-decoration:underline;padding:6px 10px}
#bm .bmn:hover{color:#fff}`; document.head.appendChild(st);
  }
  const cn = w.price * ARC_RATE, miss = (a, b) => a >= b ? 'Tienes ' + a : 'Te faltan ' + (b - a);
  m.innerHTML = `<div class="bmc"><div class="bmi">${w.arm ? '🛡️' : w.abil ? '👑' : '⚔️'}</div><h3>¿Comprar ${w.n}?</h3><p class="bms">Elige cómo pagar · 1 ◆ = ${ARC_RATE} monedas</p><div class="bmo">
    <button class="bmb" id="bc" ${cOk ? '' : 'disabled'}><span><b>Pagar con monedas</b><small>${miss(g.coins || 0, cn)} 🪙</small></span><span class="pp">${cn} 🪙</span></button>
    <button class="bmb d" id="bd" ${dOk ? '' : 'disabled'}><span><b>Pagar con diamantes</b><small>${miss(CAMP.dia, w.price)} ◆</small></span><span class="pp">${w.price} ◆</span></button></div>
    <button class="bmn" id="bn">No comprar</button></div>`;
  document.body.appendChild(m);
  const done = ok => { m.remove(); if (ok) { if (w.arm) { g.royal = true; CAMP.armorSel = 'royal'; } else if (w.abil) CAMP.cos.own[w.id] = true; else { g.msw = g.msw || {}; g.msw[w.id] = true; CAMP.swordSel = w.id; } SFX.buy && SFX.buy(); campSave(); } openMarket(back); };
  m.querySelector('#bc').onclick = () => { if (cOk) { g.coins -= w.price * ARC_RATE; done(true); } }; m.querySelector('#bd').onclick = () => { if (dOk) { CAMP.dia -= w.price; done(true); } }; m.querySelector('#bn').onclick = () => m.remove(); m.onclick = e => { if (e.target === m) m.remove(); };
}
function openMarket(back, msg) {
  G.mode = 'title'; const g = CAMP.gear, df = { ammo: 50, rocks: 20, torch: 3 };
  const have = k => g[k] === undefined ? (df[k] || 0) : g[k];
  openPanel(`<h2>Mercado</h2><p>Aquí se compra todo: cambia diamantes por monedas, compra suministros, espadas y cosméticos. Lo de tu casa se compra en <b>Mi Casa › Tienda</b>. ${msg || ''}</p>
    <div class="albst"><div><small>DIAMANTES</small><b>◆ ${CAMP.dia}</b></div><div><small>MONEDAS</small><b>${g.coins || 0}</b></div></div>
    <p style="text-align:left;margin:10px 0 2px;color:#ffb060"><b>Cambio</b> <small style="color:#9a93ab">(1 ◆ = ${ARC_RATE} monedas)</small></p>
    <div class="row"><button class="btn" id="mk1" ${CAMP.dia < 1 ? 'disabled' : ''}>Vender 1 ◆</button><button class="btn" id="mk10" ${CAMP.dia < 10 ? 'disabled' : ''}>Vender 10 ◆</button><button class="btn go" id="mka" ${CAMP.dia < 1 ? 'disabled' : ''}>Vender todo (+${CAMP.dia * ARC_RATE})</button></div>
    <p style="text-align:left;margin:10px 0 2px;color:#ffb060"><b>Suministros</b> <small style="color:#9a93ab">(para tu Equipamiento · monedas)</small></p>
    <div class="albg">${MK_SUP.map(([k, n, p]) => `<button class="albc" data-sp="${k}" ${(g.coins || 0) < p ? 'disabled' : ''}><b>${n}</b><small>${p} monedas · tienes ${have(k)}</small></button>`).join('')}</div>
    <p style="text-align:left;margin:10px 0 2px;color:#ffb060"><b>Espadas</b> <small style="color:#9a93ab">(en diamantes o su equivalente en monedas)</small></p>
    <div class="albg">${WINFO.filter(w => w.msw && !wOwned(w)).map(w => { const can = (g.coins || 0) >= w.price * ARC_RATE || CAMP.dia >= w.price; return `<button class="albc ${can ? '' : 'empty'}" data-sw="${w.id}" ${can ? '' : 'disabled'}><canvas width="120" height="84" style="filter:grayscale(1) brightness(.75)"></canvas><b>🔒 ${w.n}</b><small>${w.price} ◆ o ${w.price * ARC_RATE} monedas · ${w.ab[0]}</small></button>`; }).join('') || '<p style="color:#9a93ab;margin:4px 0">Ya tienes todas las espadas. Las encuentras en tu Equipamiento.</p>'}</div>
    ${mkAbilHtml()}
    <p style="text-align:left;margin:10px 0 2px;color:#ffb060"><b>Cosméticos</b> <small style="color:#9a93ab">(colores y accesorios · monedas)</small></p>
    <div class="row"><button class="btn go" id="mkc">Ver cosméticos</button></div>
    <div class="row"><button class="btn" id="mkx">Volver</button></div>`);
  document.querySelectorAll('.albc[data-sw]').forEach(b => { const w = WINFO.find(x => x.id === b.dataset.sw); wDraw(b.querySelector('canvas'), w, false); b.onclick = () => { if (wOwned(w)) return; mkSwordModal(w, back); }; });
  document.querySelectorAll('.albc[data-sp]').forEach(b => b.onclick = () => { const e = MK_SUP.find(x => x[0] === b.dataset.sp); if ((g.coins || 0) < e[2]) return; g.coins -= e[2]; g[e[0]] = have(e[0]) + e[3]; SFX.buy && SFX.buy(); campSave(); openMarket(back); });
  mkAbilBind(back);
  $('mkc').onclick = () => openCosBuy(() => openMarket(back));
  const sell = n => { n = Math.min(n, CAMP.dia); if (n < 1) return; CAMP.dia -= n; g.coins = (g.coins || 0) + n * ARC_RATE; SFX.coin && SFX.coin(); campSave(); openMarket(back); };
  $('mk1').onclick = () => sell(1); $('mk10').onclick = () => sell(10); $('mka').onclick = () => sell(CAMP.dia); $('mkx').onclick = () => { closePanel(); back(); pgAnim(-1); };
}

/* ---------- Arcade ---------- */
const ARC_ZONES = [
  { id: 'cueva', obj: 'meta', n: 'La Cueva de la Reina', theme: 'cave', mix: { blower: 8, small: 2, normal: 2 }, waves: 5 },
  { id: 'desierto', obj: 'coin', n: 'Capital Imperio', theme: 'sand', mix: { sand: 4, small: 2, normal: 2, soldier: 2, blower: 2 }, waves: 6 },
  { id: 'hielo', obj: 'hp', n: 'Ghost Winter', theme: 'ice', mix: { gray: 4, green: 3, blower: 3, small: 2 }, waves: 6 },
  { id: 'reinanieve', obj: 'torch', n: 'Reina de Nieve', theme: 'tundra', mix: { gray: 3, green: 3, blower: 4, duelist: 1, flyer: 1 }, waves: 7 },
  { id: 'bosque', obj: 'shield', n: 'Bosque Alegre', theme: 'forest', mix: { camo: 3, small: 1, normal: 2, soldier: 2, flyer: 1, blower: 2 }, waves: 7 },
  { id: 'reino', obj: 'dia', n: 'Reino del Fin', theme: 'lava', mix: { lavasp: 3, stoneg: 2, venom: 2, duelist: 2, blower: 2 }, waves: 8 },
  { id: 'ciudad', obj: 'rand', n: 'Ciudad del Fin · Extremo', theme: 'city', mix: { small: 2, normal: 2, soldier: 2, sand: 2, gray: 2, green: 2, camo: 2, lavasp: 2, stoneg: 2, venom: 2, duelist: 3, flyer: 2, crimson: 3, blower: 2 }, waves: 10, extreme: true },
  { id: 'purga', obj: 'kill', alone: 1, n: 'Exterminio de 150', theme: 'city', mix: { small: 3, normal: 2, soldier: 2, sand: 2, gray: 2, green: 2, camo: 2, lavasp: 1, stoneg: 1, venom: 1, duelist: 1, flyer: 2, blower: 2 }, waves: 99 }
];
LVL.arcade = { theme: 'city', stages: [{ k: 'arcade', theme: 'city', zone: 0 }] };
function arcUnlocked(i) { const z = ARC_ZONES[i]; if (i === 0 || z.alone) return true; let j = i - 1; while (ARC_ZONES[j].alone) j--; return !!CAMP.arc.clear[ARC_ZONES[j].id]; }
const ARC_LBL = { meta: 'Reto: llegar a la META · vientos helados', coin: 'Reto: reunir 1000 monedas', hp: 'Reto: reunir 50 corazones', torch: 'Reto: reunir 40 antorchas', shield: 'Reto: reunir 50 escudos', dia: 'Reto: reunir 25 diamantes', rand: 'Reto sorteado', kill: 'Reto: derrotar 150 enemigos' };
const ARC_CH = [
  { k: 'coin', n: 1000, rate: .75, nm: 'monedas', ic: '🪙' }, { k: 'hp', n: 50, rate: .5, nm: 'corazones', ic: '❤' }, { k: 'torch', n: 40, rate: .45, nm: 'antorchas', ic: '🔥' },
  { k: 'shield', n: 50, rate: .5, nm: 'escudos', ic: '🛡' }, { k: 'dia', n: 25, rate: .3, nm: 'diamantes', ic: '◆' }];
function arcReward(zi, w) { return 1 + zi + Math.floor(w * (1 + zi * .35)); }
function arcPlan(zi, w) { const Z = ARC_ZONES[zi]; let n = Math.round(14 + Math.pow(w, 1.5) * 9 + zi * 4); if (w === 1) n = Math.min(n, 12 + zi * 2); if (Z.extreme) n = Math.round(n * 1.4); n = Math.min(n, 110); return { n, cap: Math.min(42, 10 + zi * 2 + w * 4 + (Z.extreme ? 6 : 0)) }; }
function openArcade(back) {
  G.mode = 'title'; const g = CAMP.gear;
  openPanel(`<h2>Arcade</h2><p>3 vidas y un RETO distinto en cada zona: llegar a la META o reunir monedas, corazones, antorchas, escudos o diamantes que sueltan los enemigos. La última zona sortea el reto. Cada oleada superada da diamantes que vendes en el Mercado. En la Ciudad del Fin las oleadas son extremas y mezclan arañas de todas las zonas.</p>
    <div class="chars">${['p1', 'p2'].map(k => `<button class="btn chc ${CAMP.char === k ? 'sel' : ''}" data-who="${k}"><b>${CHARS[k].n}</b>${charSkillBox(k)}</button>`).join('')}</div>
    <div class="albst"><div><small>DIAMANTES</small><b>◆ ${CAMP.dia}</b></div><div><small>MONEDAS</small><b>${g.coins || 0}</b></div></div>
    <div class="albg arcg">${ARC_ZONES.map((z, i) => { const ok = arcUnlocked(i), best = CAMP.arc.best[z.id] || 0; return `<button class="albc ${ok ? '' : 'albx0'} ${z.extreme ? 'bossc' : ''}" data-z="${i}" ${ok ? '' : 'disabled'}><b>${ok ? z.n : '???'}</b><small>${ok ? ARC_LBL[z.obj] + ' · mejor ' + best + (CAMP.arc.clear[z.id] ? ' ✔' : '') : 'Supera la zona anterior'}</small></button>`; }).join('')}</div>
    <p style="text-align:left;margin:10px 0 2px;color:#9be8ff"><b>🫧 Buceo</b> <small style="color:#9a93ab">(luchas bajo el agua; las arañas sueltan burbujas de aire)</small></p>
    <div class="albg">${DIVES.map((d, i) => `<button class="albc bossc" data-dv="${i}"><b>${d.t}</b><small>${d.d}</small></button>`).join('')}</div>
    <div class="row"><button class="btn" id="arx">Volver</button></div>`);
  document.querySelectorAll('.albc[data-dv]').forEach(b => b.onclick = () => diveStart(+b.dataset.dv));
  document.querySelectorAll('.chc[data-who]').forEach(b => b.onclick = () => { CAMP.char = b.dataset.who; campSave(); openArcade(back); });
  document.querySelectorAll('.albc[data-z]').forEach(b => b.onclick = () => { const zi = +b.dataset.z; arcStart(zi); });
  $('arx').onclick = () => { closePanel(); back(); };
}
function arcStart(zi) {
  audioInit(); D = DIFF[diffKey]; closePanel(); const Z = ARC_ZONES[zi];
  CAMP.az = zi; LVL.arcade.theme = Z.theme; LVL.arcade.stages[0].theme = Z.theme; LVL.arcade.stages[0].zone = zi;
  CAMP.on = true; CAMP.lvl = 'arcade'; CAMP.si = 0; CAMP.gi = 0; document.body.classList.add('camp'); document.body.classList.remove('board');
  G.lives = 3; G.dmg = 0; G.time = 0; G.diamonds = 0; C = null; P = cNewPlayer('arcade');
  if (!P.weapons.length) P.weapons.unshift('pistol'); P.wi = Math.max(0, P.weapons.indexOf('pistol')); P.ammo = Math.max(P.ammo, 50);
  cStage(0); G.mode = 'play'; hideMsg(); { const h = C.arc.ch; showMsg(h ? 'RETO: reúne ' + h.n + ' ' + h.nm + ' · los enemigos las sueltan · 3 vidas' : 'RETO: llega a la META abriéndote paso entre las arañas · 3 vidas', 5); }
}
function cBuildArcade(s) {
  const Z = ARC_ZONES[s.zone], pick = Z.obj === 'kill' ? -2 : Z.obj === 'meta' ? -1 : Z.obj === 'rand' ? Math.floor(Math.random() * (ARC_CH.length + 1)) : ARC_CH.findIndex(c => c.k === Z.obj), meta = pick === -1 || pick === ARC_CH.length; C.w = meta ? 6800 : 1800; C.gate = 1e9; const gk = C.ice ? 'ice' : 'g';
  const surf = [{ x: -900, y: GY, w: C.w + 1800, k: gk }];
  if (meta) { for (let px = 600; px < C.w - 800; px += 520) surf.push({ x: px, y: px % 1040 < 520 ? 345 : 262, w: 130 + (px % 3) * 10, k: 'p' }); }
  else surf.push({ x: 380, y: 345, w: 130, k: 'p' }, { x: 830, y: 262, w: 140, k: 'p' }, { x: 1290, y: 345, w: 130, k: 'p' });
  G.level = { w: C.w, surf }; C.surfaces = surf;
  C.arc = { zi: s.zone, state: 'rest', t: 5, wave: 0, left: 0, cap: 8, spT: 0, earned: 0, over: false, meta, goalX: C.w - 320, ch: meta ? null : pick === -2 ? { k: 'kill', n: 150, rate: 0, nm: 'enemigos derrotados', ic: '☠', got: 0 } : Object.assign({ got: 0 }, ARC_CH[pick]) };
  for (let cx = 200; cx < C.w - 100; cx += 220) G.coins.push({ x: cx, y: GY - 30, got: false });
  P.x = 300; P.sx = 300; $('bossrow').style.display = 'none';
}
function cUpdArcade(dt) {
  const A = C.arc, Z = ARC_ZONES[A.zi]; if (A.over) return;
  if (A.meta && !A.over) {
    A.cap = Math.round(14 + Math.min(1, P.x / A.goalX) * 24 + A.zi * 1.5 + (Z.extreme ? 6 : 0)); A.spT -= dt; const alive0 = G.enemies.filter(e => e.hp > 0).length;
    if (A.spT <= 0 && alive0 < A.cap && P.x < A.goalX - 500) { A.spT = Math.max(.2, .5 - A.zi * .04 - (Z.extreme ? .1 : 0)); const ahead = Math.random() < .8, x = clamp(P.x + 14 + (ahead ? 1 : -1) * (560 + Math.random() * 260), 90, C.w - 120), type = pickMix(Z.mix), e = cMkEnemy(type, x, type === 'flyer' ? 110 + Math.random() * 130 : undefined); e.home = x; G.enemies.push(e); G.fx.push({ k: 'shock', x, t: .35, r: 40 }); }
    if (P.x + 14 > A.goalX) { A.over = true; const bonus = 10 + A.zi * 5 + 4; CAMP.dia += bonus; A.earned += bonus; CAMP.arc.clear[Z.id] = true; showMsg('¡META! +' + bonus + ' ◆', 3); SFX.coin && SFX.coin(); campSave(); setTimeout(() => { if (CAMP.on && C && C.arc === A) arcEnd(true); }, 2000); }
    return;
  }
  if (A.ch && A.ch.got >= A.ch.n) { const bonus = 10 + A.zi * 5; CAMP.dia += bonus; A.earned += bonus; CAMP.arc.clear[Z.id] = true; CAMP.arc.best[Z.id] = Math.max(CAMP.arc.best[Z.id] || 0, A.wave); A.over = true; showMsg('¡RETO CUMPLIDO! +' + bonus + ' ◆', 3); SFX.coin && SFX.coin(); campSave(); setTimeout(() => { if (CAMP.on && C && C.arc === A) arcEnd(true); }, 2200); return; }
  const alive = G.enemies.filter(e => e.hp > 0).length;
  if (A.state === 'rest' && A.shopT > 0) { A.shopT -= dt; if (A.shopT <= 0) cShop({ kind: 'shop', cape: false, work: false }); return; }
  if (A.state === 'rest') { A.t -= dt; if (A.t <= 0) { A.state = 'spawn'; A.wave++; const pl = arcPlan(A.zi, A.wave); A.left = pl.n; A.cap = pl.cap; A.spT = 0; showMsg(`Oleada ${A.wave}${Z.extreme && A.wave >= 5 ? ' · ¡EXTREMA!' : ''}`, 2.4); SFX.roar && SFX.roar(); } return; }
  A.spT -= dt;
  if (A.left > 0 && A.spT <= 0 && alive < A.cap) {
    const side = Math.random() < .5 ? -1 : 1, type = pickMix(Z.mix), x = clamp(P.x + 14 + side * (560 + Math.random() * 240), 90, C.w - 120), e = cMkEnemy(type, x, type === 'flyer' ? 110 + Math.random() * 130 : undefined);
    const f = 1 + .08 * (A.wave - 1); e.hp *= f; e.max *= f; e.home = x; G.enemies.push(e); G.fx.push({ k: 'shock', x, t: .35, r: 40 }); A.left--; A.spT = Math.max(.12, .6 - A.wave * .06 - (Z.extreme ? .12 : 0));
  }
  if (A.left <= 0 && alive === 0) {
    const r = arcReward(A.zi, A.wave); CAMP.dia += r; A.earned += r; CAMP.arc.best[Z.id] = Math.max(CAMP.arc.best[Z.id] || 0, A.wave); SFX.coin && SFX.coin();
    A.state = 'rest'; A.t = 4; A.shopT = A.wave % 2 ? 1.6 : 0; P.hp = Math.min(P.maxhp, P.hp + Math.round(P.maxhp * .3)); P.ammo += 8 + A.zi; showMsg(`Oleada superada · +${r} ◆`, 2.6); campSave();
  }
}
function arcEnd(won) {
  const A = C.arc, Z = ARC_ZONES[A.zi]; if (!A || A.ended) return; A.ended = true; A.over = true; G.mode = 'result'; hideMsg(); cSaveGear(); campSave();
  const nxt = won && A.zi + 1 < ARC_ZONES.length ? A.zi + 1 : -1;
  openPanel(`<h2>${won ? '¡Reto cumplido!' : 'Has caído'}</h2><p>${Z.n} · ${A.meta ? (won ? 'llegaste a la META' : 'te quedaste al ' + Math.round(clamp(P.x / A.goalX, 0, 1) * 100) + '% del camino') : won ? 'reuniste ' + A.ch.n + ' ' + A.ch.nm + ' en ' + A.wave + ' oleadas' : 'llegaste a la oleada ' + Math.max(1, A.wave) + ' · reunidos ' + Math.min(A.ch.got, A.ch.n) + '/' + A.ch.n + ' ' + A.ch.nm}</p>
    <div class="albst"><div><small>GANADOS</small><b>◆ ${A.earned}</b></div><div><small>TOTAL</small><b>◆ ${CAMP.dia}</b></div></div>
    <p>Los diamantes ganados se conservan: véndelos en el Mercado.</p>
    <div class="row"><button class="btn go" id="ar1">Repetir zona</button>${nxt >= 0 ? '<button class="btn go" id="ar2">Siguiente zona</button>' : ''}<button class="btn" id="ar4">Volver</button></div>`);
  const back = () => openArcade(openTitleOrTree);
  $('ar1').onclick = () => arcStart(A.zi); if (nxt >= 0) $('ar2').onclick = () => arcStart(nxt);
  $('ar4').onclick = () => { closePanel(); CAMP.on = false; document.body.classList.remove('camp', 'board'); back(); };
}
function arcEndMenu(back) { CAMP.on = false; document.body.classList.remove('camp', 'board'); back(); }
function openTitleOrTree() { if (CAMP.tree || CAMP.picked) openTree(); else openTitle(); }
function cDrawArcHud() {
  const A = C.arc, Z = ARC_ZONES[A.zi], alive = G.enemies.filter(e => e.hp > 0).length + A.left;
  if (A.meta) {
    const gx = sx(A.goalX), gy = GY; ctx.save(); if (gx > -60 && gx < W + 60) { ctx.fillStyle = '#fff'; ctx.fillRect(gx - 3, gy - 150, 6, 150); ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.moveTo(gx + 3, gy - 150); ctx.lineTo(gx + 70, gy - 130); ctx.lineTo(gx + 3, gy - 110); ctx.fill(); ctx.fillStyle = 'rgba(255,230,120,.18)'; ctx.fillRect(gx - 40, 0, 80, gy); ctx.font = '700 16px Chakra Petch,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('META', gx, gy - 160); }
    const f = clamp(P.x / A.goalX, 0, 1), cw = 280, cx = W / 2 - cw / 2, cy = 90; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(cx - 6, cy, cw + 12, 26); ctx.fillStyle = '#3a2a10'; ctx.fillRect(cx, cy + 16, cw, 6); ctx.fillStyle = '#ffd36a'; ctx.fillRect(cx, cy + 16, cw * f, 6); ctx.fillStyle = '#fff'; ctx.font = '700 12px Chakra Petch,sans-serif'; ctx.textAlign = 'left'; ctx.fillText('RETO · llega a la META ▶ ' + Math.round(f * 100) + '%', cx, cy + 12); ctx.textAlign = 'right'; ctx.fillStyle = '#9be8ff'; ctx.fillText('◆ ' + CAMP.dia, cx + cw, cy + 12); ctx.restore(); return;
  }
  const txt = A.state === 'rest' && A.wave === 0 ? `Prepárate · ${Math.ceil(A.t)}` : A.state === 'rest' ? `Oleada ${A.wave} superada · siguiente en ${Math.ceil(A.t)}` : `Oleada ${A.wave} · quedan ${alive}`, dia = '◆ ' + CAMP.dia;
  ctx.save(); ctx.font = '700 15px Chakra Petch,sans-serif'; ctx.textAlign = 'left';
  const tw = ctx.measureText(txt).width, dw = ctx.measureText(dia).width, bw = Math.min(W - 16, tw + dw + 44), x0 = W / 2 - bw / 2, y = 90;
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x0, y, bw, 26);
  ctx.fillStyle = Z.extreme ? '#ff8a8a' : '#ffd36a'; ctx.fillText(txt, x0 + 12, y + 18);
  ctx.fillStyle = '#9be8ff'; ctx.textAlign = 'right'; ctx.fillText(dia, x0 + bw - 12, y + 18);
  { const h = A.ch, f = clamp(h.got / h.n, 0, 1), cw = 260, cx = W / 2 - cw / 2, cy = y + 32; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(cx - 4, cy, cw + 8, 24); ctx.fillStyle = '#3a2a10'; ctx.fillRect(cx, cy + 14, cw, 6); ctx.fillStyle = '#ffd36a'; ctx.fillRect(cx, cy + 14, cw * f, 6); ctx.font = '700 12px Chakra Petch,sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText('RETO ' + h.ic + ' ' + Math.min(h.got, h.n) + '/' + h.n + ' ' + h.nm, cx, cy + 11); }
  ctx.restore();
}

/* ---------- Cuartel (hub) ---------- */
function openHub(back) {
  G.mode = 'title'; CAMP.on = false; document.body.classList.remove('camp', 'board');
  openPanel(`<h2>Cuartel</h2><p>Prepara tu equipo, cambia tu estilo o farmea diamantes en el Arcade.</p>
    <div class="hubg"><button class="btn" id="hq">Equipamiento</button><button class="btn" id="hw">Almanaque de armas</button><button class="btn" id="ha">Almanaque de arañas</button><button class="btn" id="hs">Estilo (cosméticos)</button><button class="btn go" id="hr">Arcade</button><button class="btn" id="hm">Mercado ◆ ${CAMP.dia}</button></div>
    <div class="row"><button class="btn" id="hx">Volver</button></div>`);
  const me = () => openHub(back);
  $('hq').onclick = () => openLoadout(me, me); $('hw').onclick = () => openWAlbum(me); $('ha').onclick = () => openAlbum(me); $('hs').onclick = () => openCosShop(me);
  $('hr').onclick = () => openArcade(me); $('hm').onclick = () => openMarket(me); $('hx').onclick = () => { closePanel(); back(); };
}
(function () {
  const st = document.createElement('style'); st.textContent = `.albc.eq{border-color:#7bd36b;background:#1f2e24}html body .albc.empty{opacity:1;background:#000;border-color:#1b1626}.albc.empty canvas{filter:brightness(0)}.albc.empty b,.albc.empty small{color:#6d6580}.chc.lk{opacity:.55;background:#0b0912;cursor:not-allowed}.albc[disabled]{cursor:default}
.eqtop{display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;margin:6px 0}.eqtop canvas{border-radius:8px;border:1px solid #3a3150;max-width:42vw;height:auto}
.eqsup{display:grid;grid-template-columns:repeat(3,auto);gap:6px}.eqsup div{background:#1a1426;border-radius:6px;padding:5px 10px;text-align:center}.eqsup small{display:block;font-size:10px;color:#9a93ab;letter-spacing:.08em}.eqsup b{font-size:15px;color:#ffd36a}
.cosl{display:flex;flex-direction:column;gap:2px;text-align:left}.cosl small{font-size:11px;color:#9a93ab;margin-top:4px}.sws{display:flex;gap:6px;flex-wrap:wrap}
.sw{position:relative;width:30px;height:30px;border-radius:50%;border:2px solid #3a3150;cursor:pointer;padding:0}.sw.sel{border-color:#fff;box-shadow:0 0 0 2px #ff8a2b}.sw.lk{opacity:.7}.sw i{position:absolute;left:50%;bottom:-6px;transform:translateX(-50%);font:700 9px sans-serif;background:#000;color:#ffd36a;padding:0 3px;border-radius:3px;font-style:normal}
.hubg{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:8px 0}.hubg .btn{width:100%}.arcg{max-height:46vh}
@media (max-width:480px){.eqtop canvas{max-width:34vw}}
@media (max-width:480px),(max-height:420px){html body .panel .row{gap:6px}html body .panel .row .btn{padding:7px 10px;font-size:12px;min-height:0}}`; document.head.appendChild(st);
})();

/* mantener la posición de scroll al redibujar un panel con el mismo título */
(function () {
  const prev = openPanel; openPanel = function (html) {
    const old = $('ui').querySelector('.panel'), st = old ? old.scrollTop : 0, t0 = old ? (old.querySelector('h2') || {}).textContent : null;
    prev(html); const np = $('ui').querySelector('.panel'); if (np && old && st > 0 && t0 && (np.querySelector('h2') || {}).textContent === t0) np.scrollTop = st;
  };
})();

const DIVES = [
  { t: 'Buceo · Ascenso a la superficie', d: 'Nada hasta la META', mode: 'meta', depth: 2000, oxy: 26, cap: 7, msg: 'Nada hacia ARRIBA ▲ hasta la META. Las arañas que derrotes sueltan burbujas de aire O₂' },
  { t: 'Buceo · Recolección de perlas', d: 'Reúne 3 perlas (1 de cada 20 arañas)', mode: 'pearl', n: 3, depth: 2400, oxy: 28, cap: 12, sp: .8, msg: 'Solo las arañas sueltan perlas (1 de cada 20). Reúne 3; las burbujas O₂ te dan aire' },
  { t: 'Buceo · Caza submarina', d: 'Derrota 25 arañas', mode: 'kill', n: 25, depth: 1700, oxy: 24, cap: 9, sp: 1.1, msg: 'Derrota 25 arañas submarinas. Cada una suelta una burbuja de aire O₂' },
  { t: 'Buceo · Resistencia abisal', d: 'Sobrevive 75 s', mode: 'survive', n: 75, depth: 1500, oxy: 22, cap: 10, sp: 1, msg: 'Sobrevive 75 segundos. Consigue aire con las burbujas O₂ o en la superficie' },
  { t: 'Buceo · Descenso al abismo', d: 'META a 4400 de profundidad', mode: 'meta', depth: 4400, oxy: 22, cap: 11, sp: 1.1, msg: 'El Abismo: nada hacia ARRIBA ▲ hasta la META. Hay muchas más arañas; busca las burbujas O₂' }
];
LVL.dive = { theme: 'city', stages: [Object.assign({ k: 'swim', theme: 'city', dive: true, seed: 123 }, DIVES[0])] };
function diveStart(i) {
  i = i === undefined ? (diveStart.last || 0) : i; diveStart.last = i; LVL.dive.stages[0] = Object.assign({ k: 'swim', theme: 'city', dive: true, seed: 123 + i * 17 }, DIVES[i]);
  audioInit(); D = DIFF[diffKey]; closePanel();
  CAMP.on = true; CAMP.lvl = 'dive'; CAMP.si = 0; CAMP.gi = 0; document.body.classList.add('camp'); document.body.classList.remove('board');
  G.lives = 1; G.dmg = 0; G.time = 0; C = null; P = cNewPlayer('arcade'); P.sword = 'stick';
  cStage(0); G.mode = 'play'; hideMsg(); showMsg(DIVES[i].msg, 5);
}
function diveEnd(won) {
  if (!C || C.dEnded) return; C.dEnded = true; G.mode = 'result'; hideMsg(); const t = Math.round(C.diveT), k = C.kills || 0, di = diveStart.last || 0, r = won ? 5 + di * 2 + Math.floor(k / 3) + (di % 4 === 0 && t < 70 ? 4 : 0) : 0;
  if (won) { CAMP.dia += r; CAMP.arc.dive = Math.min(CAMP.arc.dive || 9999, t); campSave(); SFX.coin && SFX.coin(); } cSaveGear();
  openPanel(`<h2>${won ? '¡Buceo superado!' : 'Te quedaste sin aire'}</h2><p>${DIVES[di].t} · ${won ? DIVES[di].d + ' ✔' : 'Las profundidades pudieron contigo.'}</p>
    <div class="albst"><div><small>TIEMPO</small><b>${t} s</b></div><div><small>ARAÑAS</small><b>${k}</b></div><div><small>GANADOS</small><b>◆ ${r}</b></div></div>
    <div class="row"><button class="btn go" id="dv1">Bucear otra vez</button><button class="btn" id="dv2">Volver</button></div>`);
  $('dv1').onclick = () => diveStart(di); $('dv2').onclick = () => { closePanel(); CAMP.on = false; document.body.classList.remove('camp', 'board'); openArcade(openTitleOrTree); };
}

/* ===== k7: historial de aventuras (partidas guardadas con nombre) ===== */
const ADV_KEY = 'cueva_adv_v1';
const ADV = { cur: { name: 'Aventura 1' }, list: [], seq: 1 };
(function advLoad() { try { const s = JSON.parse(Store.get(ADV_KEY) || 'null'); if (s) { if (s.cur && s.cur.name) ADV.cur = { name: String(s.cur.name).slice(0, 40) }; ADV.list = Array.isArray(s.list) ? s.list : []; ADV.seq = s.seq || (ADV.list.length + 1); } } catch (e) { } })();
function advSave() { try { Store.set(ADV_KEY, JSON.stringify(ADV)); } catch (e) { } }
function advPayload() { campSave(); const o = { done: CAMP.done, tree: CAMP.tree, char: CAMP.char, picked: CAMP.picked, gear: CAMP.gear, seen: CAMP.seen, cos: CAMP.cos, dia: CAMP.dia, arc: CAMP.arc, loadout: CAMP.loadout, swordSel: CAMP.swordSel, armorSel: CAMP.armorSel }; return JSON.parse(JSON.stringify(o)); }
function advApply(d) {
  d = d || {};
  CAMP.on = false; CAMP.done = d.done || {}; CAMP.tree = !!d.tree; CAMP.char = d.char === 'p2' ? 'p2' : 'p1'; CAMP.picked = !!d.picked; CAMP.seen = d.seen || {};
  for (const k of Object.keys(CAMP.gear)) delete CAMP.gear[k];
  Object.assign(CAMP.gear, { coins: 0, weapons: ['pistol'], sword: 'stick', cape: false, icePc: 0, stone: 0, lamp: false, iceOwn: 0, stoneOwn: 0, ironOwn: 0, iron: 0 }, d.gear || {});
  CAMP.cos = { own: {} }; if (d.cos) CAMP.cos = Object.assign(CAMP.cos, d.cos, { own: Object.assign({}, d.cos.own || {}) }); cosFix();
  CAMP.dia = d.dia || 0; CAMP.arc = Object.assign({ clear: {}, best: {} }, d.arc || {}); CAMP.loadout = d.loadout || null; CAMP.swordSel = d.swordSel || null;
  CAMP.armorSel = ['iron', 'ice', 'stone', 'royal'].includes(d.armorSel) ? d.armorSel : null; campSave();
}
function advPristine(d) { return !Object.keys(d.done || {}).some(k => d.done[k]) && !d.picked && !(d.dia > 0) && !((d.gear && d.gear.coins) > 0) && !Object.keys((d.cos && d.cos.own) || {}).length; }
const PRE_OF = { cueva0: 'cueva', hielo0: 'hielo', desierto0: 'desierto', bosque0: 'bosque', reino0: 'reino', ciudad0: 'ciudad' };
function advInfo(d) { const n = LV.filter(l => !l.secret && ((d.done || {})[l.id] || (PRE_OF[l.id] && (d.done || {})[PRE_OF[l.id]]))).length; return { n, tot: LV.filter(l => !l.secret).length, dia: d.dia || 0, full: !!(d.done && d.done.ciudad) }; }
function advDate(t) { try { return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
function advEsc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function advName(v, fb) { v = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 40); return v || fb; }
function advModal(html, bind) {
  const m = document.createElement('div'); m.id = 'advm'; m.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:9999;background:rgba(5,3,10,.74);display:flex;align-items:center;justify-content:center;padding:16px';
  m.innerHTML = `<div style="background:#1b1527;border:1px solid #ff8a2b;border-radius:10px;padding:18px 20px;max-width:380px;width:100%;text-align:center;box-shadow:0 10px 40px #000"><style>#advm .row{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:4px;background:none;border:0;padding:0}#advm .btn{margin:0}</style>${html}</div>`;
  document.body.appendChild(m); m.onclick = e => { if (e.target === m) m.remove(); }; bind(m, () => m.remove()); const i = m.querySelector('input'); if (i) { i.focus(); i.select(); } return m;
}
function advAsk(title, text, label, val, okTxt, cb) {
  advModal(`<h3 style="margin:0 0 6px;color:#ffb060">${title}</h3><p style="margin:0 0 10px;font-size:14px">${text}</p><p style="margin:0 0 4px;font-size:12px;text-align:left;color:#9a93ab">${label}</p><input id="advi" maxlength="40" value="${advEsc(val)}" style="width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #5a4a78;background:#120d1c;color:#fff;font:inherit;margin-bottom:12px"><div class="row"><button class="btn go" id="advok">${okTxt}</button><button class="btn" id="advno">Cancelar</button></div>`,
    (m, close) => { const go = () => { const v = m.querySelector('#advi').value; close(); cb(v); }; m.querySelector('#advok').onclick = go; m.querySelector('#advno').onclick = close; m.querySelector('#advi').onkeydown = e => { if (e.key === 'Enter') go(); e.stopPropagation(); }; m.querySelector('#advi').onkeyup = e => e.stopPropagation(); });
}
function advConfirm(title, text, okTxt, cb) {
  advModal(`<h3 style="margin:0 0 6px;color:#ffb060">${title}</h3><p style="margin:0 0 12px;font-size:14px">${text}</p><div class="row"><button class="btn go" id="advok">${okTxt}</button><button class="btn" id="advno">Cancelar</button></div>`,
    (m, close) => { m.querySelector('#advok').onclick = () => { close(); cb(); }; m.querySelector('#advno').onclick = close; });
}
function advArchiveCurrent(name) { const d = advPayload(); if (advPristine(d)) return false; ADV.list.unshift({ id: 'a' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), name: advName(name, ADV.cur.name), saved: Date.now(), data: d }); return true; }
function advReset() { ADV.seq++; ADV.cur = { name: 'Aventura ' + ADV.seq }; advApply({}); advSave(); }
function advNewAsk(done) {
  if (advPristine(advPayload())) { done(); return; }
  advAsk('Nueva aventura', 'Tu aventura actual ya está guardada y pasará sola al Historial. Ponle un nombre a la nueva, que empezará desde cero:', 'Nombre de la nueva aventura', 'Aventura ' + (ADV.seq + 1), 'Empezar', v => {
    advArchiveCurrent(ADV.cur.name); ADV.seq++; ADV.cur = { name: advName(v, 'Aventura ' + ADV.seq) }; advApply({}); advSave(); SFX.buy && SFX.buy(); done();
  });
}
function advLoad1(id) {
  const i = ADV.list.findIndex(a => a.id === id); if (i < 0) return; const a = ADV.list[i]; ADV.list.splice(i, 1);
  advArchiveCurrent(ADV.cur.name); ADV.cur = { name: a.name }; advApply(a.data); advSave();
}
function openAdventures(back) {
  G.mode = 'title'; hideMsg(); const cur = advPayload(), ci = advInfo(cur), sum = i => `<small style="color:#9a93ab">Niveles <b>${i.n}</b>/${i.tot} · ◆ <b>${i.dia}</b>${i.full ? ' · ¡Completa!' : ''}</small>`;
  const rows = ADV.list.map(a => { const i = advInfo(a.data); return `<div style="background:#1a1426;border:1px solid #3a3150;border-radius:8px;padding:10px 12px;margin:6px 0;text-align:left"><b style="color:#ffd9a0">${advEsc(a.name)}</b><br>${sum(i)} <small style="color:#6f6784">· ${advDate(a.saved)}</small><div class="row" style="margin-top:8px;background:none;padding:0;border:0"><button class="btn go" data-c="${a.id}">Continuar</button><button class="btn" data-r="${a.id}">Renombrar</button><button class="btn" data-x="${a.id}">Eliminar</button></div></div>`; }).join('');
  const empty = advPristine(cur);
  const curBox = empty ? `<div style="background:#1a1426;border:1px dashed #5a4a78;border-radius:8px;padding:12px;text-align:left"><small style="color:#ffb060">AVENTURA ACTUAL</small><br><span style="color:#9a93ab;font-size:14px">No hay ninguna aventura en curso. Empieza una con «Nueva aventura» en el menú principal o continúa una del Historial.</span></div>`
    : `<div style="background:#241a33;border:1px solid #ff8a2b;border-radius:8px;padding:10px 12px;text-align:left"><small style="color:#ffb060">AVENTURA ACTUAL</small><br><b style="font-size:18px">${advEsc(ADV.cur.name)}</b><br>${sum(ci)}<div class="row" style="margin-top:8px;background:none;padding:0;border:0"><button class="btn" id="adr">Renombrar</button></div></div>`;
  openPanel(`<h2>Aventuras</h2><p>Cada aventura tiene su propio progreso, diamantes, armas y cosméticos. Tu progreso se guarda solo. Al empezar una nueva, la actual pasa al Historial y puedes continuarla cuando quieras.</p>
    ${curBox}
    <p style="text-align:left;margin:14px 0 2px;color:#ffb060"><b>Historial</b></p><div style="background:#201830;border:1px dashed #ff8a2b;border-radius:8px;padding:8px 12px;margin:6px 0;text-align:left"><b style="color:#ffd9a0">${advEsc(ADV.cur.name)}</b> <small style="color:#ffb060">· en curso (pasa aquí sola al empezar otra)</small></div>${rows || '<p style="color:#9a93ab;font-size:13px">Aún no hay otras aventuras guardadas.</p>'}
    <div class="row"><button class="btn" id="adb">Volver</button></div>`);
  $('adb').onclick = () => { closePanel(); back(); };
  if ($('adr')) $('adr').onclick = () => advAsk('Renombrar aventura', 'Elige el nombre con el que la reconocerás.', 'Nombre', ADV.cur.name, 'Guardar', v => { ADV.cur.name = advName(v, ADV.cur.name); advSave(); openAdventures(back); });
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const a = ADV.list.find(x => x.id === b.dataset.c); advConfirm('¿Continuar esta aventura?', 'Tu aventura actual se guardará en el Historial (si tiene progreso).', 'Continuar', () => { advLoad1(a.id); openAdventures(back); }); });
  document.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const a = ADV.list.find(x => x.id === b.dataset.r); advAsk('Renombrar aventura', 'Elige el nombre con el que la reconocerás.', 'Nombre', a.name, 'Guardar', v => { a.name = advName(v, a.name); advSave(); openAdventures(back); }); });
  document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const a = ADV.list.find(x => x.id === b.dataset.x); advConfirm('¿Eliminar esta aventura?', 'Se borrará de forma definitiva y no se podrá recuperar.', 'Eliminar', () => { ADV.list = ADV.list.filter(x => x.id !== a.id); advSave(); openAdventures(back); }); });
}

/* ===== k8: rendimiento (calidad adaptable de sombras) ===== */
const PERF = { low: false, ema: 16.7, slow: 0 };
(function perfInit() {
  try {
    const proto = Object.getPrototypeOf(ctx), db = Object.getOwnPropertyDescriptor(proto, 'shadowBlur'), dc = Object.getOwnPropertyDescriptor(proto, 'shadowColor');
    if (!db || !dc) return;
    Object.defineProperty(ctx, 'shadowBlur', { configurable: true, get() { return db.get.call(ctx); }, set(v) { db.set.call(ctx, PERF.low ? 0 : v); } });
    Object.defineProperty(ctx, 'shadowColor', { configurable: true, get() { return dc.get.call(ctx); }, set(v) { dc.set.call(ctx, PERF.low ? 'rgba(0,0,0,0)' : v); } });
    let last = 0;
    const tick = ts => {
      if (last) { const d = ts - last; if (d < 100) { PERF.ema += (d - PERF.ema) * .05; if (!PERF.low && document.visibilityState === 'visible') { PERF.slow = PERF.ema > 21 ? PERF.slow + d : Math.max(0, PERF.slow - d * 2); if (PERF.slow > 3500) { PERF.low = true; PERF.slow = 0; } } } }
      last = ts; requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } catch (e) { }
})();
const VIGS = {};
function vigGrad(a) { const k = String(a); return VIGS[k] || (VIGS[k] = (() => { const v = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 620); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,' + a + ')'); return v; })()); }

function pruneIn(a, keep) { const n = a.length; let i = 0; for (let j = 0; j < n; j++) { const v = a[j]; if (keep(v)) { if (i !== j) a[i] = v; i++; } } if (i !== n) a.length = i; return a; }

/* Arañas que nacen sobre un hueco del suelo se caían solas al vacío: se recolocan en el suelo firme más cercano */
const _cStageFix = cStage;
cStage = function () {
  const r = _cStageFix.apply(this, arguments);
  try {
    if (!(C && C.swimV) && G.level && G.level.surf && G.level.surf.length) {
      for (const e of G.enemies) {
        const T = ETYPE[e.type]; if (e.hp <= 0 || e.type === 'kidnap' || !T || T.ai === 'fly' || T.ai === 'swim') continue;
        const cx = e.x + e.w / 2; if (surfAt(cx, e.y + e.h)) continue;
        let best = null, bd = 1e9; for (const sf of G.level.surf) { if (sf.w < 60 || Math.abs(sf.y - (e.y + e.h)) > 160) continue; const d = cx < sf.x ? sf.x - cx : cx > sf.x + sf.w ? cx - sf.x - sf.w : 0; if (d < bd) { bd = d; best = sf; } }
        if (best && bd < 500) { const nx = Math.max(best.x + 30, Math.min(best.x + best.w - 30, cx)); e.x = nx - e.w / 2; e.y = best.y - e.h; e.home = e.x; } else e.hp = 0;
      }
      pruneIn(G.enemies, e => e.hp > 0);
    }
  } catch (x) { }
  return r;
};

/* ===== Nivel secreto: Epílogo · The One Guy ===== */
BOSS.oneguy = {
  n: 'The One Guy', hp: 1100, w: 30, h: 52, col: '#17141c', col2: '#c42a1a', spd: 230, touch: 20, shot: 'snow', turn: .4, plate: 1200, adds: ['metal', 'shielded', 'gray', 'blower'],
  pat: ['pistol', 'thunder', 'summonA', 'leap', 'vanish', 'pistol', 'guard', 'rocks', 'echo', 'gaze'],
  pat2: ['pistol', 'thunder', 'echo', 'leap', 'rocks', 'vanish', 'pistol', 'summonA', 'guard', 'gaze', 'thunder']
};
BINFO.oneguy = { sk: ['Armadura negra muy dura: solo una pequeña parte del daño le llega mientras la placa resiste', 'Pistola eléctrica: dispara 2 proyectiles distintos (hielo que congela, ácido, roca o magma)', 'Espada de rayos: embestida eléctrica y columnas de rayo en el suelo', 'Golpe contra el suelo tras saltar', 'Se vuelve invisible (el haz de la antorcha o un golpe lo revelan)', 'Escudo: bloquea todo por delante; rodéalo', 'Lanza rocas y petrifica con su linterna', 'Invoca arañas de metal, con escudo, congeladoras y de retroceso', 'Invoca el eco de los jefes anteriores'], tip: 'Rompe su armadura a golpes (queda expuesto 6 s: ¡ataca con todo!). Salta por encima cuando se cubra con el escudo.' };

/* ===== Epílogo II · La Viuda Carmesí (jefa final) ===== */
BOSS.widow = {
  n: 'La Viuda Carmesí', hp: 2200, w: 230, h: 125, col: '#8c1a1a', col2: '#0e0a12', spd: 125, touch: 26, turn: .45, timed: 10,
  pat: ['legs', 'web', 'leap', 'summon', 'charge', 'legs', 'crater', 'web', 'legs'],
  pat2: ['legs', 'charge', 'web', 'ceil', 'legs', 'summon', 'crater', 'trail', 'web', 'leap'],
  adds: ['healer', 'metal', 'shielded', 'duelist', 'healer', 'venom', 'gray']
};
BINFO.widow = { sk: ['Golpe de patas: dos tajos seguidos al frente (salta o aléjate)', 'Telaraña paralizante: si te alcanza en el suelo quedas inmóvil (salta o usa el escudo)', 'Embestida y saltos aplastantes', 'Cráteres de lava y estela de veneno', 'Invoca arañas de metal, con escudo, de brasa y venenosas', 'Fase 2 (mitad de vida): más rápida, ataca desde el techo y combina todo. Al morir explota: aléjate o activa el escudo'], tip: 'Salta la telaraña, no te quedes delante de sus patas y elimina primero a las invocadas. Rompe su ritmo golpeándola cuando termina un ataque.' };
ATK.legs = {
  tele: .7, go(b) { b.sub = .7; b.hit1 = b.hit2 = false; },
  upd(b, dt, dirP, px) {
    b.sub -= dt; const reach = b.w * 1.25, hit = () => { G.fx.push({ k: 'shock', x: b.x + b.dir * b.w * .55, t: .35, r: 120 }); G.shake = 8; SFX.boom(); if (P.hp > 0 && P.y + P.h > GY - 52 && Math.sign(px - b.x) === b.dir && Math.abs(px - b.x) < reach) cBossHurtP(14 + (b.phase - 1) * 4, b.x); };
    if (!b.hit1 && b.sub <= .5) { b.hit1 = true; hit(); } if (!b.hit2 && b.sub <= .2) { b.hit2 = true; hit(); } if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3, .5);
  }
};
ATK.web = {
  tele: 1.1, go(b) {
    b.sub = .6; const dxp = P.x + 14 - b.x;
    if (P.hp > 0 && !(P.shieldT > 0) && !cProtected() && P.y + P.h > GY - 70 && Math.abs(dxp) < 640 && Math.sign(dxp) === b.dir) { P.petri = 1.4; P.petriWeb = 1; floatText(P.x, P.y - 30, '¡Atrapado en la telaraña!', '#ff8a8a'); SFX.hurt(); G.flash = .25; } else floatText(P.x, P.y - 30, 'esquivado', '#9fe0ff');
  },
  upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); }
};
function ogVolley(b) {
  const dp = Math.sign(P.x + 14 - b.x) || 1, ks = ['snow', 'acid', 'stone', 'fire'];
  for (let i = 0; i < 2; i++) { const k = ks[Math.random() * 4 | 0]; G.projs.push({ o: 'e', k, x: b.x + b.dir * 24, y: GY - b.h * .55 - b.yo, w: 14, h: 14, vx: dp * (340 + i * 40), vy: i ? 32 : -32, g: k === 'snow' ? 0 : .35, dmg: 12, mul: 1.5, life: 2.6, light: true }); }
}
const OG_ECHO = ['snowq', 'celeste', 'stonesp', 'cryo'];
Object.assign(ATK, {
  pistol: {
    tele: .6, go(b) { b.dir = Math.sign(P.x + 14 - b.x) || 1; ogVolley(b); b.sub = b.phase === 2 ? .55 : .4; b.v2 = 1; },
    upd(b, dt) { b.sub -= dt; if (b.phase === 2 && b.v2 === 1 && b.sub <= .22) { b.v2 = 2; ogVolley(b); } if (b.sub <= 0) cEnd(b, .9 * D.rest / 1.3); }
  },
  thunder: {
    tele: .7, go(b) { b.dir = Math.sign(P.x + 14 - b.x) || 1; b.vx = b.dir * 640 * D.eSpd; b.sub = .75; b.hitD = 0; G.fx.push({ k: 'shock', x: b.x, t: .4, r: 90 }); },
    upd(b, dt) {
      b.sub -= dt; b.x = clamp(b.x + b.vx * dt, 70, C.w - 70);
      if (!b.hitD && P.hp > 0 && P.inv <= 0 && hit(cBox(b), P) && !cProtected()) { b.hitD = 1; cBossHurtP(20, b.x); }
      if (b.x <= 70 || b.x >= C.w - 70) b.sub = Math.min(b.sub, 0);
      if (b.sub <= 0) { const n = b.phase === 2 ? 4 : 3; for (let i = 0; i < n; i++) C.haz.push({ k: 'bolt', x: clamp(P.x + 14 + (i - (n - 1) / 2) * 130, 60, C.w - 60), w: 64, tele: .8 + i * .12, life: 1.35 + i * .12 }); SFX.boom(); cEnd(b, 1.1 * D.rest / 1.3); }
    }
  },
  summonA: {
    tele: 1, go(b) { cSummon(b, 4, 7); b.sub = .5; G.fx.push({ k: 'shock', x: b.x, t: .5, r: 150 }); showMsg('¡Invoca arañas de metal y de escudo!', 2); },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); }
  },
  vanish: {
    tele: .5, go(b) { b.visT = 5.5; b.sub = .4; G.fx.push({ k: 'shock', x: b.x, t: .5, r: 120 }); if (!C.vanMsg) { C.vanMsg = 1; showMsg('Se volvió invisible: usa el haz de la antorcha (mantén F) o golpéalo para revelarlo', 3.5); } else floatText(b.x, GY - b.h - 20, '¡Invisible!', '#ff8a7a'); },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, .8 * D.rest / 1.3); }
  },
  guard: {
    tele: .4, go(b) { b.dir = Math.sign(P.x + 14 - b.x) || 1; b.sub = 2.6; },
    upd(b, dt) {
      b.sub -= dt; if (Math.abs(P.x + 14 - b.x) > 60) b.x = clamp(b.x + b.dir * 110 * D.eSpd * dt, 70, C.w - 70);
      if (P.hp > 0 && P.inv <= 0 && hit(cBox(b), P) && !cProtected()) cBossHurtP(10, b.x);
      if (b.sub <= 0) cEnd(b, .8 * D.rest / 1.3);
    }
  },
  rocks: {
    tele: .7, go(b) { const dp = Math.sign(P.x + 14 - b.x) || 1; b.dir = dp; for (let i = 0; i < 3; i++) G.projs.push({ o: 'e', k: 'stone', x: b.x + dp * 22, y: GY - b.h * .8, w: 18, h: 18, vx: dp * (180 + i * 95), vy: -420, g: 1, dmg: 14, mul: 1.6, life: 3 }); b.sub = .5; SFX.boom(); },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); }
  },
  echo: {
    tele: 1.2, go(b) {
      const k = OG_ECHO[(b.echoN = (b.echoN || 0) + 1) % 4 ? (b.echoN - 1) % 4 : 3], px = P.x + 14; b.sub = 1; showMsg('Invoca el eco de ' + BOSS[k].n, 2.4);
      if (k === 'snowq') { C.ghosts.push({ k, x: clamp(px, 120, C.w - 120), vx: 0, delay: 0, life: 1.9 }); C.haz.push({ k: 'ice', x: px, w: 420, tele: 1, life: 1.9 }); }
      else if (k === 'celeste') { const fromL = px > C.w / 2; C.ghosts.push({ k, x: fromL ? 20 : C.w - 20, vx: (fromL ? 1 : -1) * 620, delay: .9, life: 4 }); }
      else if (k === 'stonesp') { C.ghosts.push({ k, x: b.x, vx: 0, delay: 0, life: 1.2 }); SFX.roar(); G.shake = 8; if (!P.shieldT) { P.terror = 4; showMsg('¡Terror! Velocidad a la mitad', 2); } cBossHurtP(4, b.x, { still: true }); }
      else { C.ghosts.push({ k, x: clamp(px, 120, C.w - 120), vx: 0, delay: 0, life: 1.6 }); for (let i = 0; i < 3; i++) C.haz.push({ k: 'crater', x: clamp(px + (i - 1) * 150, 80, C.w - 80), w: 90, tele: 1 + i * .25, life: 5.5 + i * .25 }); SFX.boom(); }
    },
    upd(b, dt) { b.sub -= dt; if (b.sub <= 0) cEnd(b, 1 * D.rest / 1.3); }
  }
});

/* hooks sobre el framework de jefes */
const _ogMake = cMakeBoss;
cMakeBoss = function (key) {
  const b = _ogMake(key);
  if (key === 'oneguy') {
    b.plate = b.pmax = BOSS.oneguy.plate * D.hp / 1000; b.visT = 0; b.guarding = false; b.regen = false; C.ghosts = [];
    if (CAMP.challenge) { const f = 1.12; b.max = Math.round(b.max * f); b.hp = b.max; b.pmax = Math.round(b.pmax * f); b.plate = b.pmax; showMsg('Desafío final: The One Guy reforzado', 3); }
  }
  return b;
};
/* Esquiva de The One Guy: si le encadenas 3 golpes seguidos, se desliza fuera de tu alcance */
function ogTryDodge(b) {
  if (!(b.st === 'rest' || b.st === 'tele') || b.dizzy > 0 || b.guarding) { b.cmbN = 0; return false; }
  b.cmbN = (G.t - (b.cmbLast === undefined ? -9 : b.cmbLast) < 1.2) ? (b.cmbN || 0) + 1 : 1; b.cmbLast = G.t;
  if (b.cmbN < 3 || (b.dodgeCd || 0) > 0) return false;
  const dirP = Math.sign(P.x + 14 - b.x) || 1; let dv = -dirP;
  if (b.x + dv * 300 < 90 || b.x + dv * 300 > C.w - 90) dv = -dv;
  b.dodgeT = .26; b.dodgeV = dv * 1150; b.dodgeCd = b.phase === 2 ? 2.2 : 3; b.cmbN = 0; b.afT = 0; b.after = b.after || [];
  floatText(b.x, GY - b.h - 22, '¡Esquiva!', '#ff8a7a'); G.fx.push({ k: 'shock', x: b.x, t: .3, r: 70 });
  try { SFX.hit && SFX.hit(); } catch (e) { }
  return true;
}
const _ogDmg = cDmgBoss;
cDmgBoss = function (b, d, o) {
  if (b.key !== 'oneguy') return _ogDmg(b, d, o);
  o = o || {};
  if (!b.alive || b.st === 'enter' || b.st === 'dying') return false;
  if (b.visT > 0) b.reveal = 1.2;
  if (b.guarding && o.dir !== b.dir && !o.slam) { if (!b.blockT || b.blockT < G.t - .5) { b.blockT = G.t; floatText(b.x, GY - b.h - 14, '¡escudo! rodéalo', '#cfd8e8'); SFX.hit(); } return false; }
  if (b.dodgeT > 0) return false;
  if (ogTryDodge(b)) return false;
  b.flash = .1; SFX.hit();
  if (b.plate > 0) {
    b.plate -= d * .88; d *= .12;
    if (b.plate <= 0) { b.plate = 0; b.regen = true; b.exposed = 6; b.guarding = false; showMsg('¡Armadura rota! Ataca con todo', 2.4); G.shake = 10; SFX.boom(); b.st = 'rest'; b.t = 2.6; b.atk = ''; b.dizzy = 2.6; b.vx = 0; b.yo = 0; b.rolling = false; }
  }
  b.hp -= d;
  if (b.hp <= 0) { b.hp = 0; cBossDie(b); return true; }
  if (b.phase === 1 && b.hp <= b.max * .5) { b.phase = 2; b.idx = 0; b.plate = Math.max(b.plate, b.pmax * .5); b.regen = false; showMsg('¡The One Guy se enfurece! Su aura arde', 2.8); G.shake = 12; SFX.roar(); }
  return true;
};
const _ogAI = cBossAI;
cBossAI = function (b, dt) {
  if (b.key !== 'oneguy') return _ogAI(b, dt);
  b.guarding = b.atk === 'guard' && (b.st === 'tele' || b.st === 'act');
  b.dodgeCd = Math.max(0, (b.dodgeCd || 0) - dt);
  if (b.after) { for (const a of b.after) a.l -= dt * 4; b.after = b.after.filter(a => a.l > 0); }
  if (b.dodgeT > 0) {
    if (b.st === 'act' || b.st === 'dying' || b.st === 'enter') b.dodgeT = 0;
    else {
      b.dodgeT -= dt; b.x = clamp(b.x + b.dodgeV * dt, 70, C.w - 70); b.afT = (b.afT || 0) - dt;
      if (b.afT <= 0) { b.afT = .05; (b.after = b.after || []).push({ x: b.x, d: b.dir, l: 1 }); }
      if (b.dodgeT <= 0) { b.dir = Math.sign(P.x + 14 - b.x) || 1; if (b.st === 'rest') b.t = Math.min(b.t, .45); }
    }
  }
  b.visT = Math.max(0, (b.visT || 0) - dt);
  if (b.visT > 0 && P.lampOn && Math.abs(b.x - P.x) < 700) b.reveal = Math.max(b.reveal, .3);
  _ogAI(b, dt);
  if (b.regen && b.exposed <= 0 && b.st !== 'dying' && b.alive) { b.regen = false; b.plate = b.pmax * (b.phase === 2 ? .55 : .4); showMsg('Su armadura se regenera', 2); }
  if (b.st === 'dying') { b.visT = 0; b.guarding = false; }
  const px = P.x + 14;
  for (const g of C.ghosts) {
    g.life -= dt; if (g.delay > 0) { g.delay -= dt; continue; } g.x += g.vx * dt;
    if (g.vx && !g.hit && P.hp > 0 && P.inv <= 0 && Math.abs(px - g.x) < 60 && P.y + P.h > GY - 70 && !cProtected()) { g.hit = 1; cBossHurtP(15, g.x); }
    if (g.vx && (g.x < -80 || g.x > C.w + 80)) g.life = 0;
  }
  C.ghosts = C.ghosts.filter(g => g.life > 0);
};

/* dibujo */
function cDrawOgGhost(g) {
  const T = BOSS[g.k], x = sx(g.x), up = g.vx ? 0 : 90; if (x < -120 || x > W + 120) return;
  ctx.save(); ctx.globalAlpha = g.delay > 0 ? .22 + .12 * Math.sin(G.t * 20) : .5; ctx.translate(x, GY - up); ctx.scale(.55, .55);
  ctx.strokeStyle = T.col2; ctx.lineWidth = 9; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const s = i < 4 ? -1 : 1, k = i % 4, ph = Math.sin(G.t * 12 + i) * 6; ctx.beginPath(); ctx.moveTo(s * 30, -70); ctx.lineTo(s * (95 + k * 12), -150 + k * 28 + ph); ctx.lineTo(s * (120 + k * 14), 0); ctx.stroke(); }
  ctx.fillStyle = T.col; ctx.shadowColor = T.col2; ctx.shadowBlur = 18; ctx.beginPath(); ctx.ellipse(0, -82, 78, 62, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.shadowBlur = 0; ctx.beginPath(); ctx.arc(-24, -92, 8, 0, 7); ctx.arc(24, -92, 8, 0, 7); ctx.fill();
  ctx.restore();
}
/* el amigo es el otro personaje: si juegas con el Guerrero es el Explorador Ágil y viceversa */
function ogLook() { return CAMP.char === 'p2' ? { hair: '#2b1d12', band: 0, umb: 0, shirt: '#8a4f3a' } : { hair: '#0f0d12', band: 1, umb: 1, shirt: '#5bb9e6' }; }
function cDrawOneGuy(b) {
  if (!b.alive && b.st !== 'dying') return;
  for (const g of C.ghosts) cDrawOgGhost(g);
  const x = sx(b.x), y = GY - b.yo, d = b.dir, t = G.t, kd = b.st === 'dying' ? 1 - Math.max(0, b.t) / 2.6 : 0, ph2 = b.phase === 2;
  let al = 1; if (b.visT > 0) al = (b.reveal > 0 || b.flash > 0) ? .6 : .08;
  if (b.st === 'tele') {
    const a = .12 + .12 * Math.sin(t * 18); ctx.save();
    if (b.atk === 'thunder') { const dd = Math.sign(P.x + 14 - b.x) || 1; ctx.fillStyle = `rgba(255,230,80,${a})`; ctx.fillRect(dd > 0 ? x : x - 700, GY - 90, 700, 90); }
    else if (b.atk === 'leap') { const tx = sx(P.x + 14); ctx.fillStyle = `rgba(255,60,80,${a + .1})`; ctx.beginPath(); ctx.ellipse(tx, GY + 2, 90, 12, 0, 0, 7); ctx.fill(); }
    else if (b.atk === 'gaze') { ctx.fillStyle = `rgba(200,200,255,${a})`; ctx.fillRect(d > 0 ? x : x - 760, GY - 150, 760, 150); }
    else if (b.atk === 'pistol') { ctx.strokeStyle = `rgba(120,230,255,${a + .2})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + d * 20, y - 30); ctx.lineTo(sx(P.x + 14), P.y + 24); ctx.stroke(); }
    else { ctx.fillStyle = `rgba(255,120,60,${a})`; ctx.fillRect(x - 40, GY - 175, 80, 6); }
    ctx.restore();
  }
  ctx.save(); ctx.globalAlpha = al * (1 - kd * .5); ctx.translate(x, y); if (b.flash > 0) ctx.globalAlpha *= .75;
  const SC = b.h / 150; ctx.scale(SC, SC);
  const pul = 1 + .08 * Math.sin(t * 5), ar = (ph2 ? 140 : 110) * pul;
  const ag = ctx.createRadialGradient(0, -78, 10, 0, -78, ar); ag.addColorStop(0, 'rgba(255,150,40,' + (ph2 ? .6 : .42) + ')'); ag.addColorStop(1, 'rgba(255,120,20,0)'); ctx.fillStyle = ag; ctx.fillRect(-ar, -78 - ar, ar * 2, ar * 2);
  const wl = Math.sin(b.anim * 1.6) * 5;
  ctx.fillStyle = '#8fd4ff'; ctx.strokeStyle = '#cdeeff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-d * 12, -128); ctx.quadraticCurveTo(-d * (50 + wl), -70, -d * (40 + wl * 2), -4); ctx.lineTo(-d * 8, -14); ctx.lineTo(-d * 4, -118); ctx.closePath(); ctx.globalAlpha *= .85; ctx.fill(); ctx.stroke(); ctx.globalAlpha = al * (1 - kd * .5);
  ctx.fillStyle = '#0d0b12'; ctx.strokeStyle = '#c42a1a'; ctx.lineWidth = 2;
  const lg = Math.sin(b.anim * 1.6) * 8; ctx.fillRect(-14 + lg, -48, 14, 48); ctx.fillRect(2 - lg, -48, 14, 48); ctx.strokeRect(-14 + lg, -48, 14, 48); ctx.strokeRect(2 - lg, -48, 14, 48);
  ctx.fillStyle = '#17141c'; ctx.beginPath(); ctx.moveTo(-24, -52); ctx.lineTo(-30, -122); ctx.lineTo(30, -122); ctx.lineTo(24, -52); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#25202e'; ctx.beginPath(); ctx.arc(-30, -120, 13, 0, 7); ctx.arc(30, -120, 13, 0, 7); ctx.fill(); ctx.stroke();
  for (let i = -1; i <= 1; i += 2) { ctx.fillStyle = '#ff3a1a'; ctx.shadowColor = '#ff5a1a'; ctx.shadowBlur = 10; ctx.beginPath(); const fx = i * 30, fy = -132, fl = 14 + Math.sin(t * 14 + i) * 4; ctx.moveTo(fx - 7, fy); ctx.quadraticCurveTo(fx - 4, fy - fl * .6, fx, fy - fl); ctx.quadraticCurveTo(fx + 3, fy - fl * .5, fx + 7, fy); ctx.fill(); ctx.shadowBlur = 0; }
  ctx.fillStyle = '#c42a1a'; ctx.beginPath(); ctx.moveTo(-14, -70); ctx.lineTo(0, -104); ctx.lineTo(14, -70); ctx.lineTo(0, -80); ctx.fill();
  const L = ogLook();
  if (L.umb) { ctx.strokeStyle = '#e8c46a'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-d * 20, -122); ctx.lineTo(-d * 34, -36); ctx.stroke(); ctx.lineWidth = 2; }
  ctx.fillStyle = '#d9a779'; ctx.beginPath(); ctx.arc(0, -142, 15, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = L.hair; ctx.beginPath(); ctx.arc(0, -146, 16, Math.PI, 0); ctx.fill(); if (L.band) { ctx.fillStyle = '#58bdea'; ctx.beginPath(); ctx.arc(0, -146, 16.5, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#3a9fd0'; ctx.fillRect(2, -149, 22, 4); }
  ctx.fillStyle = '#ff3a1a'; ctx.shadowColor = '#ff3a1a'; ctx.shadowBlur = 10; ctx.fillRect(d * 3 - 8, -143, 5, 3); ctx.fillRect(d * 3 + 3, -143, 5, 3); ctx.shadowBlur = 0;
  for (let i = 0; i < 5; i++) { const fx = -12 + i * 6, fl = 16 + Math.sin(t * 13 + i * 2) * 6; ctx.fillStyle = i % 2 ? '#ff7a1a' : '#e0301a'; ctx.beginPath(); ctx.moveTo(fx - 3, -157); ctx.quadraticCurveTo(fx, -157 - fl * .6, fx + (i - 2), -157 - fl); ctx.quadraticCurveTo(fx + 2, -157 - fl * .4, fx + 3, -157); ctx.fill(); }
  const hx = d * 26, hy = -92;
  ctx.strokeStyle = '#ffe96a'; ctx.shadowColor = '#ffe96a'; ctx.shadowBlur = 14; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hx, hy); const ba = b.st === 'tele' || (b.st === 'act' && b.atk === 'thunder') ? -.9 : -.3; let sxx = hx, syy = hy;
  for (let i = 1; i <= 6; i++) { sxx = hx + d * i * 11; syy = hy + ba * i * 11 + (i % 2 ? -4 : 4); ctx.lineTo(sxx, syy); } ctx.stroke(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#1a2a3a'; ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 2; ctx.fillRect(d * 14 - (d > 0 ? 0 : 20), -82, 20, 9); ctx.strokeRect(d * 14 - (d > 0 ? 0 : 20), -82, 20, 9);
  ctx.fillStyle = '#7fe3ff'; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(d * 14 + d * 22, -77, 3, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  if (b.guarding) { ctx.fillStyle = '#5a6272'; ctx.strokeStyle = '#c42a1a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(d * 46, -82, 20, 52, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#c42a1a'; ctx.beginPath(); ctx.arc(d * 46, -82, 8, 0, 7); ctx.fill(); }
  else { ctx.fillStyle = '#5a6272'; ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(-d * 20, -86, 9, 26, 0, 0, 7); ctx.fill(); ctx.stroke(); }
  ctx.restore();
  if (b.alive && b.st !== 'enter') {
    const bw = 60, bx = x - bw / 2, by = y - b.h - 22; ctx.save(); ctx.globalAlpha = Math.max(al, .55);
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
    if (b.plate > 0) { ctx.fillStyle = '#ff9a3a'; ctx.fillRect(bx, by, bw * clamp(b.plate / b.pmax, 0, 1), 6); } else if (b.exposed > 0) { ctx.fillStyle = '#ffd86a'; ctx.font = '700 12px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('¡EXPUESTO ' + Math.ceil(b.exposed) + 's!', x, by + 6); ctx.textAlign = 'left'; }
    ctx.restore();
  }
}

/* ===== Cinemáticas animadas de la historia ===== */
const CUTS = {};
const ctC01 = x => x < 0 ? 0 : x > 1 ? 1 : x, ctE = x => { x = ctC01(x); return x * x * (3 - 2 * x); }, ctL = (a, b, k) => a + (b - a) * k;
function ctFig(c, x, y, body, o) {
  o = Object.assign({}, o || {}); if (body === '#8a4f3a') { const L = ogLook(); body = L.shirt; o.hair = L.hair; o.band = L.band; } const f = o.f || 1, s = o.s || 1, t = o.t || 0, a = o.walk ? Math.sin(t * 10) : 0;
  c.save(); c.translate(x, y); c.scale(f * s, s); if (o.rot) c.rotate(o.rot);
  c.fillStyle = '#33283f'; c.save(); c.translate(-4, -12); c.rotate(a * .55); c.fillRect(-3, 0, 7, 13); c.restore(); c.save(); c.translate(4, -12); c.rotate(-a * .55); c.fillRect(-3, 0, 7, 13); c.restore();
  c.fillStyle = body; c.fillRect(-9, -34, 18, 24);
  c.lineCap = 'round'; c.lineWidth = 5; c.strokeStyle = body;
  const up = o.up || 0, ang = ctL(.25 + a * .6, 2.7, up);
  if (o.head) { c.beginPath(); c.moveTo(-7, -30); c.lineTo(-9, -46); c.moveTo(7, -30); c.lineTo(9, -46); c.stroke(); }
  else { c.beginPath(); c.moveTo(0, -30); c.lineTo(Math.sin(ang) * 17, -30 + Math.cos(ang) * 17); c.moveTo(0, -30); c.lineTo(-Math.sin(ang * .5 - a * .5) * 12, -30 + Math.cos(ang * .5 - a * .5) * 14); c.stroke(); }
  c.fillStyle = '#d9a779'; c.beginPath(); c.arc(0, -42, 9, 0, 7); c.fill();
  c.fillStyle = o.hair || '#2a1d14'; c.beginPath(); c.arc(0, -44, 9, Math.PI, 0); c.fill();
  if (o.band) { c.fillStyle = '#58bdea'; c.fillRect(-9, -50, 18, 6); }
  c.restore();
}
function ctSpider(c, x, y, s, t, col, eye) {
  c.save(); c.translate(x, y); c.scale(s, s); c.strokeStyle = '#0b0810'; c.lineWidth = 5; c.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const sd = i < 4 ? -1 : 1, k = i % 4, ph = Math.sin(t * 8 + i) * 4; c.beginPath(); c.moveTo(sd * 10, -16); c.lineTo(sd * (30 + k * 5), -42 + k * 8 + ph); c.lineTo(sd * (40 + k * 6), 0); c.stroke(); }
  c.fillStyle = col || '#3a2250'; c.beginPath(); c.ellipse(0, -20, 26, 20, 0, 0, 7); c.fill(); c.fillStyle = col || '#2a1840'; c.beginPath(); c.ellipse(-14, -22, 16, 14, 0, 0, 7); c.fill();
  c.fillStyle = eye || '#ff3a3a'; c.shadowColor = eye || '#ff3a3a'; c.shadowBlur = 8; c.beginPath(); c.arc(10, -26, 3, 0, 7); c.arc(18, -24, 3, 0, 7); c.fill(); c.shadowBlur = 0; c.restore();
}
function ctOneGuy(c, x, y, t, f, k) {
  k = k === undefined ? 1 : k; c.save(); c.translate(x, y); c.scale(f * .58, .58);
  const ag = c.createRadialGradient(0, -52, 6, 0, -52, 100); ag.addColorStop(0, 'rgba(255,150,40,' + .5 * k + ')'); ag.addColorStop(1, 'rgba(255,120,20,0)'); c.fillStyle = ag; c.fillRect(-100, -152, 200, 200);
  c.fillStyle = '#8fd4ff'; c.globalAlpha = .85 * k; c.beginPath(); c.moveTo(-8, -82); c.quadraticCurveTo(-46 - Math.sin(t * 4) * 6, -40, -38 - Math.sin(t * 4) * 8, 0); c.lineTo(-6, -8); c.closePath(); c.fill(); c.globalAlpha = k;
  c.fillStyle = '#0d0b12'; c.strokeStyle = '#c42a1a'; c.lineWidth = 1.5; c.fillRect(-10, -30, 9, 30); c.fillRect(1, -30, 9, 30);
  c.fillStyle = '#17141c'; c.beginPath(); c.moveTo(-15, -34); c.lineTo(-19, -80); c.lineTo(19, -80); c.lineTo(15, -34); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#25202e'; c.beginPath(); c.arc(-19, -78, 8, 0, 7); c.arc(19, -78, 8, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#c42a1a'; c.beginPath(); c.moveTo(-9, -46); c.lineTo(0, -70); c.lineTo(9, -46); c.fill();
  {
    const L = ogLook(); c.fillStyle = '#d9a779'; c.beginPath(); c.arc(0, -90, 10, 0, 7); c.fill(); c.stroke(); c.fillStyle = L.hair; c.beginPath(); c.arc(0, -93, 10.5, Math.PI, 0); c.fill(); if (L.band) { c.fillStyle = '#58bdea'; c.fillRect(-10.5, -96, 21, 3); }
    c.fillStyle = '#ff3a1a'; c.shadowColor = '#ff3a1a'; c.shadowBlur = 8; c.fillRect(-7, -90, 4, 2); c.fillRect(2, -90, 4, 2); c.shadowBlur = 0;
  }
  for (let i = 0; i < 5; i++) { const fx = -8 + i * 4, fl = 11 + Math.sin(t * 13 + i * 2) * 4; c.fillStyle = i % 2 ? '#ff7a1a' : '#e0301a'; c.beginPath(); c.moveTo(fx - 2, -99); c.quadraticCurveTo(fx, -99 - fl * .6, fx + (i - 2) * .6, -99 - fl); c.quadraticCurveTo(fx + 1, -99 - fl * .4, fx + 2, -99); c.fill(); }
  c.strokeStyle = '#ffe96a'; c.shadowColor = '#ffe96a'; c.shadowBlur = 10; c.lineWidth = 3; c.beginPath(); c.moveTo(-26, -58); for (let i = 1; i <= 6; i++) c.lineTo(-26 - i * 5 + (i % 2 ? 2 : -2), -58 - i * 12); c.stroke(); c.shadowBlur = 0;
  c.fillStyle = '#1a2a3a'; c.strokeStyle = '#7fe3ff'; c.lineWidth = 1.5; c.fillRect(-34, -56, 14, 6); c.strokeRect(-34, -56, 14, 6);
  c.restore();
}
function ctCaveBG(c, t) {
  const g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, '#0a0712'); g.addColorStop(1, '#1d1228'); c.fillStyle = g; c.fillRect(-20, -20, 1000, 580);
  for (let i = 0; i < 14; i++) { const x = i * 74 + (i % 3) * 11, h = 50 + (i * 37) % 80; c.fillStyle = i % 2 ? '#150e20' : '#1b1328'; c.beginPath(); c.moveTo(x - 22, -10); c.lineTo(x + 22, -10); c.lineTo(x + 4, h); c.closePath(); c.fill(); }
  for (const tx of [150, 800]) { const r = c.createRadialGradient(tx, 250, 4, tx, 250, 190); r.addColorStop(0, 'rgba(255,150,60,' + (.3 + .04 * Math.sin(t * 9 + tx)) + ')'); r.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = r; c.fillRect(tx - 190, 60, 380, 380); c.fillStyle = '#ff9a3a'; c.beginPath(); c.ellipse(tx, 250, 5, 10 + Math.sin(t * 12 + tx) * 2, 0, 0, 7); c.fill(); }
}
function ctGround(c, x0, x1, y, col, edgeL, edgeR) {
  c.fillStyle = col || '#2a2038'; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); const zig = (xa, ya, dir) => { for (let i = 0; i < 6; i++) c.lineTo(xa + (i % 2 ? 14 : -10) * dir, ya + 20 + i * 24); }; if (edgeR) zig(x1, y, 1); else c.lineTo(x1, 560); c.lineTo(x1, 560); c.lineTo(x0, 560); c.lineTo(x0, 560); if (edgeL) { for (let i = 5; i >= 0; i--) c.lineTo(x0 + (i % 2 ? -14 : 10), y + 20 + i * 24); } c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(x0, y, x1 - x0, 4);
}
CUTS.colapso = {
  len: 20,
  caps: [[0, 'Al salir de la cueva, los dos amigos descubren un tesoro oculto.'], [5.2, 'Una vibración sísmica rompe el suelo…'], [7.4, '¡Una araña gigante cae del techo y destruye el camino!'], [10.6, 'El derrumbe los separa: uno es expulsado a la superficie helada…'], [13, '…el otro cae al vacío, a las profundidades del subsuelo.'], [15.6, 'Los insectos subterráneos y las arañas mecánico-orgánicas marchan hacia la superficie.'], [18, 'Es el inicio de una guerra total entre la humanidad y el reino arácnido.']],
  cues: [[5.3, 'boom'], [7.9, 'boom'], [7.95, 'roar'], [10.6, 'boom']],
  draw(c, t) {
    const GYc = 400; c.fillStyle = '#000'; c.fillRect(0, 0, 960, 540);
    let shk = t > 5.3 && t < 7.9 ? (t - 5.3) * 2.2 : t >= 7.9 && t < 9.6 ? 14 : t >= 10.6 && t < 12.2 ? 9 * (1 - (t - 10.6) / 1.6) + 2 : 0;
    c.save(); if (shk) c.translate(Math.sin(t * 90) * shk * .5, Math.cos(t * 70) * shk * .5);
    ctCaveBG(c, t);
    const gap = t < 8.1 ? 0 : ctE((t - 8.1) / 1.6) * 300, tf = Math.max(0, t - 10.6), fall = tf * tf * 330, rise = tf * tf * 360, cx = 520;
    if (gap > 0) { const vg = c.createLinearGradient(0, GYc, 0, 540); vg.addColorStop(0, '#000'); vg.addColorStop(1, 'rgba(120,20,10,.6)'); c.fillStyle = vg; c.fillRect(cx - gap / 2 - 14, GYc, gap + 28, 160); }
    c.save(); c.translate(0, -rise); ctGround(c, -40, cx - gap / 2, GYc, '#2a2038', 0, gap > 0); c.restore();
    c.save(); c.translate(gap / 2, fall); ctGround(c, cx, 1000, GYc, '#2a2038', gap > 0, 0);
    // cofre
    const chx = 650; c.fillStyle = '#6b4a2b'; c.fillRect(chx - 22, GYc - 24, 44, 24); c.fillStyle = '#c89a3a'; c.beginPath(); c.ellipse(chx, GYc - 24, 22, 10, 0, Math.PI, 0); c.fill(); c.fillRect(chx - 3, GYc - 24, 6, 10);
    if (t > 3.2) { const gl = c.createRadialGradient(chx, GYc - 26, 2, chx, GYc - 26, 70); gl.addColorStop(0, 'rgba(255,230,120,' + (.5 + .2 * Math.sin(t * 8)) + ')'); gl.addColorStop(1, 'rgba(255,230,120,0)'); c.fillStyle = gl; c.fillRect(chx - 70, GYc - 96, 140, 140); }
    c.restore();
    // grietas
    if (t > 5.3 && t < 9.5) { const k = ctE((t - 5.3) / 2.2); c.strokeStyle = '#05030a'; c.lineWidth = 3; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(cx, GYc + 2); let px = cx, py = GYc + 2; for (let j = 1; j <= 5 * k + 1; j++) { px += (i - 2) * 34 * .5 + (j % 2 ? 9 : -9); py += 3 + (j % 2) * 4; c.lineTo(px, Math.min(py, GYc + 22)); } c.stroke(); } }
    // personajes
    const wk = t < 4.2, hx = t < 4.2 ? ctL(-40, 470, t / 4.2) : 470, fx = t < 4.2 ? ctL(40, 560, t / 4.2) : 560;
    const hrot = t > 7.9 && t < 8.7 ? -.3 : 0;
    if (t < 10.6) ctFig(c, hx - gap / 2, GYc, '#3f6d52', { f: 1, walk: wk, t, rot: hrot });
    else { const hy = GYc - rise; if (hy > -120) { c.save(); const gl = c.createRadialGradient(hx - 150, hy - 30, 4, hx - 150, hy - 30, 90); gl.addColorStop(0, 'rgba(200,235,255,.6)'); gl.addColorStop(1, 'rgba(200,235,255,0)'); c.fillStyle = gl; c.fillRect(hx - 250, hy - 130, 200, 200); c.restore(); ctFig(c, hx - gap / 2, hy, '#3f6d52', { f: 1, up: 1, rot: tf * 3 }); } }
    const fyy = GYc + (t < 10.6 ? 0 : fall); ctFig(c, fx + gap / 2, fyy, '#8a4f3a', { f: -1, walk: wk, t, up: t > 4.2 && t < 7.4 ? .6 : (t >= 10.6 ? 1 : 0), rot: t >= 10.6 ? Math.sin(t * 9) * .4 : 0 });
    // araña gigante
    if (t > 6.6) {
      const sy = t < 7.5 ? ctL(-120, 300, ctE((t - 6.6) / .9)) : t < 7.9 ? ctL(300, GYc, ((t - 7.5) / .4) ** 2) : GYc; const sxx = cx + (t > 8.1 ? gap / 2 + 20 : 0), syy = sy + (t > 10.6 ? fall : 0);
      if (t < 7.5) { c.strokeStyle = 'rgba(210,220,235,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(cx, -10); c.lineTo(cx, sy - 40); c.stroke(); }
      ctSpider(c, sxx, syy, 2.8, t, '#3a1d4a', '#ff3030');
    }
    if (t >= 7.9 && t < 8.6) { const k = (t - 7.9) / .7; c.strokeStyle = 'rgba(255,230,200,' + (1 - k) + ')'; c.lineWidth = 5; c.beginPath(); c.ellipse(cx, GYc + 2, 40 + k * 340, 8 + k * 26, 0, 0, 7); c.stroke(); }
    // escombros
    if (t > 8.1) for (let i = 0; i < 16; i++) { const k = t - 8.1, vx = (i - 8) * 40 + ((i * 53) % 30), vy = -240 - (i * 37) % 180, px = cx + vx * k * .8, py = GYc + vy * k + 520 * k * k; if (py < 600) { c.fillStyle = i % 2 ? '#3a2d4a' : '#241a30'; c.fillRect(px, py, 10 + (i % 4) * 4, 8 + (i % 3) * 4); } }
    c.restore();
    if (t > 13.6) {
      const k = ctC01((t - 13.6) / 1.2); c.fillStyle = 'rgba(8,3,6,' + k + ')'; c.fillRect(0, 0, 960, 540);
      if (k > .3) {
        c.globalAlpha = ctC01((k - .3) * 1.4); const rg = c.createLinearGradient(0, 300, 0, 440); rg.addColorStop(0, 'rgba(120,10,10,0)'); rg.addColorStop(1, 'rgba(120,10,10,.5)'); c.fillStyle = rg; c.fillRect(0, 300, 960, 140);
        for (let i = 0; i < 26; i++) { const sp = .6 + (i % 3) * .25, x = ((t - 13.6) * 80 * sp + i * 71) % 1100 - 70, y = 430 - (i % 4) * 14, s = .9 - (i % 4) * .12; ctSpider(c, x, y, s, t + i, '#14090d', '#ff2a2a'); }
        c.globalAlpha = 1;
      }
    }
  }
};
CUTS.reencuentro = {
  len: 13,
  caps: [[0, 'Los dos amigos se reencuentran ante las puertas monumentales de la Araña Reina de Nieve.'], [4.6, '¡Estás vivo! Juntos de nuevo.'], [7.4, 'Las puertas se estremecen: algo enorme los espera dentro.']],
  cues: [[8.6, 'roar'], [8.8, 'boom']],
  draw(c, t) {
    const GYc = 420, g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, '#0c1830'); g.addColorStop(1, '#3a5f86'); c.fillStyle = g; c.fillRect(0, 0, 960, 540);
    for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(30,60,100,' + (.25 + i * .05) + ')'; c.beginPath(); c.moveTo(i * 190 - 60, GYc); c.lineTo(i * 190 + 40, 230 - (i % 3) * 40); c.lineTo(i * 190 + 140, GYc); c.fill(); }
    const open = ctE((t - 7.4) / 2), gl = c.createRadialGradient(480, 280, 10, 480, 280, 260); gl.addColorStop(0, 'rgba(170,230,255,' + (.25 + .5 * open) + ')'); gl.addColorStop(1, 'rgba(170,230,255,0)'); c.fillStyle = gl; c.fillRect(180, 60, 600, 400);
    c.fillStyle = '#9fb8d0'; c.fillRect(350, 190, 50, GYc - 190); c.fillRect(560, 190, 50, GYc - 190); c.beginPath(); c.moveTo(330, 200); c.lineTo(630, 200); c.lineTo(480, 130); c.closePath(); c.fill();
    c.fillStyle = '#10182a'; c.fillRect(400, 200, 160, GYc - 200); const dw = 80 * (1 - open * .18); c.fillStyle = '#1c2a44'; c.fillRect(400, 200, dw - 2, GYc - 200); c.fillRect(560 - dw + 2, 200, dw - 2, GYc - 200);
    c.strokeStyle = 'rgba(200,240,255,.6)'; c.lineWidth = 2; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(410 + i * 8, 220 + i * 30); c.lineTo(440 + i * 6, 250 + i * 26); c.stroke(); c.beginPath(); c.moveTo(550 - i * 8, 220 + i * 30); c.lineTo(520 - i * 6, 250 + i * 26); c.stroke(); }
    if (t > 8.4) { const k = ctC01((t - 8.4) / .8); c.fillStyle = 'rgba(180,240,255,' + k + ')'; c.shadowColor = '#bfeaff'; c.shadowBlur = 16; c.beginPath(); c.ellipse(455, 300, 11, 6, 0, 0, 7); c.ellipse(505, 300, 11, 6, 0, 0, 7); c.fill(); c.shadowBlur = 0; }
    c.fillStyle = '#dfeaf5'; c.fillRect(0, GYc, 960, 120); c.fillStyle = '#b9ccdf'; c.fillRect(0, GYc, 960, 5);
    c.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 70; i++) { const x = (i * 97 + t * 22 * (.6 + i % 3 * .3)) % 980, y = (i * 53 + t * 60 * (.5 + i % 4 * .25)) % 540; c.fillRect(x, y, 2 + i % 2, 2 + i % 2); }
    const m = ctE(t / 4.2), run = t < 4.4;
    ctFig(c, run ? ctL(-40, 440, m) : 440, GYc + 12, '#3f6d52', { f: t > 7 ? 1 : 1, walk: run, t, up: t > 4.4 && t < 7 ? .9 : 0 });
    ctFig(c, run ? ctL(1000, 520, m) : 520, GYc + 12, '#8a4f3a', { f: -1, walk: run, t, up: t > 4.4 && t < 7 ? .9 : 0 });
    if (t > 4.6 && t < 7.2) for (let i = 0; i < 6; i++) { const k = ((t - 4.6) * .8 + i * .17) % 1; c.fillStyle = 'rgba(255,230,140,' + (1 - k) + ')'; c.font = '16px sans-serif'; c.fillText('✦', 470 + Math.sin(i * 2) * 30, 340 - k * 70); }
  }
};
CUTS.secuestro = {
  len: 16,
  caps: [[0, 'Los amigos avanzan juntos por la selva.'], [3.6, 'Un derrumbe separa de nuevo a los amigos…'], [5.6, '¡Las arañas aprovechan y atrapan a tu amigo!'], [9.2, 'Se lo llevan hacia las alturas. No puedes alcanzarlo.'], [12.4, 'Debes tomar una ruta alternativa por la selva táctica controlada por los insectos.']],
  cues: [[3.7, 'boom'], [4.5, 'boom'], [5.7, 'roar']],
  draw(c, t) {
    const GYc = 420, g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, '#04120e'); g.addColorStop(1, '#10301f'); c.fillStyle = g; c.fillRect(0, 0, 960, 540);
    let shk = t > 3.6 && t < 5.2 ? 8 : 0; c.save(); if (shk) c.translate(Math.sin(t * 80) * shk * .5, Math.cos(t * 60) * shk * .5);
    for (let i = 0; i < 12; i++) { const x = i * 90 + 20; c.fillStyle = i % 2 ? '#0a2216' : '#0d2c1c'; c.fillRect(x, 0, 26, GYc); c.fillStyle = i % 2 ? '#123d26' : '#16482c'; c.beginPath(); c.arc(x + 13, 80 + (i * 37) % 70, 60, 0, 7); c.arc(x + 13, 190 + (i * 29) % 40, 46, 0, 7); c.fill(); }
    c.strokeStyle = '#1d6a3a'; c.lineWidth = 3; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(i * 120 + 30, 0); c.quadraticCurveTo(i * 120 + 60 + Math.sin(t + i) * 8, 90, i * 120 + 40, 150 + (i % 3) * 30); c.stroke(); }
    c.fillStyle = '#16301c'; c.fillRect(-20, GYc, 1000, 140); c.fillStyle = '#245a30'; c.fillRect(-20, GYc, 1000, 5);
    c.fillStyle = 'rgba(200,255,120,.8)'; for (let i = 0; i < 18; i++) { const x = (i * 83 + Math.sin(t * .8 + i) * 40 + 960) % 960, y = 150 + (i * 47) % 250 + Math.cos(t + i) * 14; c.globalAlpha = .4 + .4 * Math.sin(t * 3 + i); c.fillRect(x, y, 3, 3); } c.globalAlpha = 1;
    const wk = t < 3.6, hx = t < 3.6 ? ctL(-40, 300, t / 3.6) : t < 4.6 ? ctL(300, 250, ctE((t - 3.6) / 1)) : (t > 5.6 && t < 8 ? ctL(250, 292, ctE((t - 5.6) / 1.2)) : (t >= 8 ? (t > 12.4 ? ctL(292, -60, ctE((t - 12.4) / 3.4)) : 292) : 250));
    const fx0 = t < 3.6 ? ctL(40, 400, t / 3.6) : 400; const lift = t > 8 ? ctE((t - 8) / 3) * 560 : 0;
    // derrumbe
    if (t > 3.8) {
      const by = t < 4.4 ? ctL(-120, GYc - 70, ((t - 3.8) / .6) ** 2) : GYc - 70; for (let i = 0; i < 10; i++) { const k = ctE((t - 4.4) / .8); if (t > 3.8 && t < 4.4) break; c.fillStyle = i % 2 ? '#4a4f48' : '#3a3f38'; c.beginPath(); c.arc(340 + (i % 3) * 22 - 22, GYc - 24 - Math.floor(i / 3) * 50 * k, 34, 0, 7); c.fill(); }
      c.fillStyle = '#5a6058'; c.beginPath(); c.arc(350, by, 70, 0, 7); c.fill(); c.fillStyle = '#3a3f38'; c.beginPath(); c.arc(330, by - 14, 22, 0, 7); c.fill();
      for (let i = 0; i < 10; i++) { const k = (t - 3.8 + i * .07), py = (k * 400) % 500; if (k > 0 && k < 1.6) { c.fillStyle = '#4a4f48'; c.fillRect(250 + i * 38, py, 8, 8); } }
    }
    ctFig(c, hx, GYc + 12, '#3f6d52', { f: 1, walk: wk || (t > 5.6 && t < 6.8), t, rot: t > 3.8 && t < 4.6 ? -.25 : 0, up: t > 7.2 && t < 12 ? .95 : 0 });
    // amigo + arañas
    const fy = GYc + 12 - lift, shake = t > 6.4 && t < 11 ? Math.sin(t * 40) * 3 : 0;
    if (fy > -80) ctFig(c, fx0 + shake, fy, '#8a4f3a', { f: -1, t, up: t > 4.6 && t < 6 ? 1 : 0 });
    if (t > 5.4) for (let i = 0; i < 5; i++) {
      const x = 370 + i * 24 + (i % 2) * 8, d = ctE((t - 5.4 - i * .25) / 1); const sy = ctL(-60, 330 - (i % 3) * 20, d) - lift - (t > 8 ? 0 : 0); if (d <= 0) continue;
      c.strokeStyle = 'rgba(210,220,235,.8)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 30, -10); c.lineTo(x + 30, sy - 20); c.stroke(); ctSpider(c, x + 30, sy, .7, t + i, '#4a1d40', '#ff4a8a');
    }
    if (t > 6.6) { const k = ctE((t - 6.6) / 1.6); c.fillStyle = 'rgba(235,240,250,' + .75 * k + ')'; c.strokeStyle = 'rgba(210,220,235,.9)'; c.lineWidth = 2; c.beginPath(); c.ellipse(fx0 + shake, fy - 22, 20 * k + 4, 36 * k + 6, 0, 0, 7); c.fill(); c.stroke(); for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(fx0 + shake - 22 * k, fy - 22 - 30 * k + i * 12 * k); c.lineTo(fx0 + shake + 22 * k, fy - 22 - 24 * k + i * 12 * k); c.stroke(); } }
    c.restore();
    if (t > 11) { const k = ctC01((t - 11) / 1), e = (t * 2) % 2 < 1 ? 1 : .4; c.fillStyle = 'rgba(255,60,60,' + e * k + ')'; c.shadowColor = '#f00'; c.shadowBlur = 8; for (const [x, y] of [[420, 40], [470, 36], [700, 60], [740, 54], [200, 70], [250, 66]]) { c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); } c.shadowBlur = 0; }
  }
};
CUTS.transformacion = {
  len: 21,
  caps: [[0, 'Entre el polvo de la torre derrumbada, tu amigo está a salvo.'], [3.2, 'Ambos amigos se reencuentran.'], [6.2, 'Pero en ese momento a tu amigo le empieza a doler la cabeza…'], [9.4, 'Un grito, un estallido de poder…'], [12.2, '…y su cuerpo cambia de apariencia ante tus ojos.'], [16.5, 'La mordedura de la Reina aún lo controla.']],
  cues: [[9.9, 'boom'], [10, 'roar'], [10.4, 'boom']],
  draw(c, t) {
    const GYc = 420, g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, '#1a0f26'); g.addColorStop(1, '#3a2438'); c.fillStyle = g; c.fillRect(0, 0, 960, 540);
    for (let i = 0; i < 4; i++) { const x = 120 + i * 230; c.fillStyle = 'rgba(255,220,150,.07)'; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 70, 0); c.lineTo(x + 20, GYc); c.lineTo(x - 90, GYc); c.fill(); }
    for (const x of [60, 900]) { c.fillStyle = '#241830'; c.fillRect(x - 24, 60, 48, GYc - 60); c.fillStyle = '#1a1124'; c.beginPath(); c.moveTo(x - 24, 60); c.lineTo(x - 10, 20); c.lineTo(x + 24, 60); c.fill(); }
    c.fillStyle = '#2a1d34'; c.fillRect(0, GYc, 960, 130); c.fillStyle = '#3a2a48'; c.fillRect(0, GYc, 960, 5);
    c.fillStyle = 'rgba(255,230,180,.6)'; for (let i = 0; i < 50; i++) c.fillRect((i * 91 + t * 8 * (1 + i % 3)) % 960, (i * 47 + t * 18) % 460, 2, 2);
    const fxp = 560, hm = ctE(t / 3), hx = t < 3 ? ctL(-30, 470, hm) : (t < 10 ? 470 : (t < 11.6 ? ctL(470, 330, ctE((t - 10) / 1.6)) : 330));
    const pre = t < 10.2;
    if (t > 6.6 && pre) {
      const k = ctE((t - 6.6) / 3.4), gl = c.createRadialGradient(fxp, 360, 4, fxp, 360, 60 + 160 * k); gl.addColorStop(0, 'rgba(255,120,40,' + .7 * k + ')'); gl.addColorStop(1, 'rgba(255,60,20,0)'); c.fillStyle = gl; c.fillRect(fxp - 240, 120, 480, 340);
      c.strokeStyle = 'rgba(255,140,40,' + k + ')'; c.lineWidth = 2; for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * 2; c.beginPath(); c.moveTo(fxp, 380); c.lineTo(fxp + Math.cos(a) * 70 * k, 380 + Math.sin(a) * 90 * k); c.stroke(); }
    }
    ctFig(c, hx, GYc + 12, '#3f6d52', { f: 1, walk: t < 3, t, up: t > 3.2 && t < 6.2 ? .9 : (t > 6.4 && t < 10 ? .6 : 0), rot: t > 10 && t < 11.6 ? -.25 : 0 });
    if (pre) ctFig(c, fxp + (t > 7 ? Math.sin(t * 38) * (2 + (t - 7)) : 0), GYc + 12, '#8a4f3a', { f: -1, t, up: t > 3.2 && t < 6.2 ? .9 : 0, head: t > 6.6 });
    else { const k = ctC01((t - 10.2) / 1.4); ctOneGuy(c, fxp, GYc + 12, t, -1, k); }
    if (t > 9.4 && t < 12) { const k = (t - 9.4) / 2.6; c.strokeStyle = 'rgba(255,200,120,' + (1 - k) + ')'; c.lineWidth = 6; c.beginPath(); c.ellipse(fxp, 360, 40 + k * 420, 30 + k * 220, 0, 0, 7); c.stroke(); }
    if (t > 9.4 && t < 11.4) { const a = t < 10.2 ? ctC01((t - 9.4) / .8) : 1 - ctC01((t - 10.2) / 1.2); c.fillStyle = 'rgba(255,245,220,' + a + ')'; c.fillRect(0, 0, 960, 540); }
  }
};

CUTS.epilogo = {
  len: 19,
  caps: [[0, 'La Emperatriz ha caído, pero tu amigo no está bien.'], [3.6, 'Al verte no sonríe: te mira como a un desconocido.'], [7, '«La Reina era la única persona a quien yo debía obedecer.»'], [10.4, 'Su mordedura aún lo controla desde dentro…'], [13.2, 'Alza su espada de rayos y su pistola eléctrica.'], [16, 'Ya no es tu amigo: es The One Guy.']],
  cues: [[13.4, 'boom'], [13.5, 'roar'], [16, 'boom']],
  draw(c, t) {
    const GYc = 430, g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, '#1a0a14'); g.addColorStop(.6, '#4a1a22'); g.addColorStop(1, '#2a1020'); c.fillStyle = g; c.fillRect(0, 0, 960, 540);
    for (let i = 0; i < 12; i++) { const x = i * 86 - 10, h = 120 + (i * 53) % 150; c.fillStyle = i % 2 ? '#1e0e1c' : '#26122a'; c.fillRect(x, GYc - h, 56, h); c.beginPath(); c.moveTo(x - 4, GYc - h); c.lineTo(x + 28, GYc - h - 46); c.lineTo(x + 60, GYc - h); c.fill(); c.fillStyle = 'rgba(255,170,70,.55)'; if ((i * 7 + Math.floor(t * 1.3)) % 3) c.fillRect(x + 20, GYc - h + 30, 6, 8); }
    c.fillStyle = '#2c1830'; c.fillRect(0, GYc, 960, 120); c.fillStyle = '#44284a'; c.fillRect(0, GYc, 960, 5);
    c.fillStyle = 'rgba(255,150,70,.7)'; for (let i = 0; i < 40; i++) c.fillRect((i * 97 + t * 14 * (1 + i % 3)) % 960, 540 - ((i * 53 + t * 40) % 540), 2, 2);
    const fxp = 640, px = ctL(-30, 300, ctE(t / 3.4));
    const sh = t > 13 && t < 13.8 ? Math.sin(t * 90) * 5 : 0; c.save(); c.translate(sh, 0);
    const turn = t > 3.6 ? -1 : 1;
    ctOneGuy(c, fxp, GYc + 12, t, t > 3 ? -1 : 1, 1);
    if (t > 13.2) {
      const k = ctC01((t - 13.2) / .5), a = c.createRadialGradient(fxp, 330, 4, fxp, 330, 40 + 260 * k); a.addColorStop(0, 'rgba(255,240,150,' + .8 * (1 - k * .6) + ')'); a.addColorStop(1, 'rgba(255,160,40,0)'); c.fillStyle = a; c.fillRect(0, 0, 960, 540);
      c.strokeStyle = 'rgba(255,240,120,' + (1 - k) + ')'; c.lineWidth = 3; for (let i = 0; i < 5; i++) { const bx = fxp - 260 + i * 110 + Math.sin(t * 30 + i) * 14; c.beginPath(); c.moveTo(bx, 0); c.lineTo(bx + 12, 120); c.lineTo(bx - 8, 220); c.lineTo(bx + 6, GYc); c.stroke(); }
    }
    ctFig(c, px, GYc + 12, '#3f6d52', { f: 1, walk: t < 3.4, t, up: t > 13.4 && t < 15.5 ? .4 : 0 });
    c.restore();
    if (t > 16) { const k = ctE((t - 16) / 1.2); c.save(); c.globalAlpha = k; c.fillStyle = '#ff5a2a'; c.shadowColor = '#ff3a1a'; c.shadowBlur = 24; c.font = '64px Pirata One, serif'; c.textAlign = 'center'; c.fillText('THE ONE GUY', 480, 200); c.restore(); c.textAlign = 'left'; }
  }
};
/* ===== Epílogo II: llegada de la Viuda Carmesí y cierre "¿Continuará?" ===== */
function ctWidow(c, x, y, sc, t, f, k) {
  k = k === undefined ? 1 : k; c.save(); c.translate(x, y); c.scale(f * sc, sc); c.globalAlpha = k; c.lineCap = 'round'; c.lineJoin = 'round';
  for (let i = 0; i < 8; i++) {
    const sd = i < 4 ? -1 : 1, q = i % 4, ph = Math.sin(t * 3 + i) * 5; c.beginPath(); c.moveTo(sd * 30, -70); c.lineTo(sd * (95 + q * 12), -150 + q * 18 + ph); c.lineTo(sd * (150 + q * 18), -4);
    c.strokeStyle = '#0b0810'; c.lineWidth = 12; c.stroke(); c.strokeStyle = 'rgba(255,70,55,.55)'; c.lineWidth = 3; c.stroke();
  }
  const ab = c.createRadialGradient(-60, -92, 8, -60, -92, 90); ab.addColorStop(0, '#5a1414'); ab.addColorStop(1, '#0e0a12'); c.fillStyle = ab; c.beginPath(); c.ellipse(-62, -82, 78, 62, 0, 0, 7); c.fill();
  const pu = .75 + .25 * Math.sin(t * 3.4); c.shadowColor = '#ff2a1a'; c.shadowBlur = 18 * pu; c.fillStyle = '#d9221a'; c.beginPath(); c.moveTo(-86, -118); c.lineTo(-38, -118); c.lineTo(-58, -85); c.lineTo(-36, -46); c.lineTo(-88, -46); c.lineTo(-66, -85); c.closePath(); c.fill(); c.shadowBlur = 0;
  c.fillStyle = '#17101a'; c.beginPath(); c.ellipse(34, -78, 50, 44, 0, 0, 7); c.fill();
  c.shadowColor = '#ff2a1a'; c.shadowBlur = 10; for (const [x0, c1, x2, y2] of [[14, 0, 26, -160], [38, 44, 78, -154]]) { c.fillStyle = '#17101a'; c.beginPath(); c.moveTo(x0, -112); c.quadraticCurveTo(c1, -140, x2, y2); c.lineTo(x0 + 10, -108); c.closePath(); c.fill(); c.fillStyle = '#e02a1c'; c.beginPath(); c.moveTo(x2, y2); c.lineTo(x2 - 4, y2 + 15); c.lineTo(x2 + 6, y2 + 12); c.closePath(); c.fill(); }
  c.fillStyle = '#ff3a5a'; c.shadowColor = '#ff3a5a'; c.shadowBlur = 14; for (const [ex, ey, r] of [[50, -92, 6], [62, -92, 6], [50, -78, 6], [62, -78, 6], [38, -98, 3.5], [72, -86, 3.5]]) { c.beginPath(); c.arc(ex, ey, r, 0, 7); c.fill(); } c.shadowBlur = 0;
  c.fillStyle = '#f2e6d8'; c.beginPath(); c.moveTo(70, -64); c.lineTo(80, -38); c.lineTo(62, -58); c.fill(); c.restore();
}
CUTS.viuda = {
  len: 17,
  caps: [[0, 'Tu amigo vuelve en sí, libre de la armadura negra.'], [3.4, 'Pero alguien lo controlaba desde las sombras…'], [6.6, 'Entre las ruinas se alza la Viuda Carmesí, segunda al mando del Imperio.'], [10.4, '«Yo ordené el rapto. El Imperio no caerá sin pelear.»'], [13.4, 'Tu amigo se queda atrás. Es hora de enfrentarla.']],
  cues: [[3.6, 'roar'], [7.2, 'boom'], [10.6, 'boom'], [14.2, 'roar']],
  draw(c, t) {
    const GYc = 430, rg = ctC01((t - 3.4) / 4), g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, `rgb(${ctL(40, 14, rg) | 0},${ctL(24, 6, rg) | 0},${ctL(46, 12, rg) | 0})`); g.addColorStop(.6, `rgb(${ctL(150, 90, rg) | 0},${ctL(70, 14, rg) | 0},${ctL(80, 20, rg) | 0})`); g.addColorStop(1, '#2a1020'); c.fillStyle = g; c.fillRect(0, 0, 960, 540);
    for (let i = 0; i < 12; i++) { const x = i * 86 - 10, h = 120 + (i * 53) % 150; c.fillStyle = i % 2 ? '#1e0e1c' : '#26122a'; c.fillRect(x, GYc - h, 56, h); c.beginPath(); c.moveTo(x - 4, GYc - h); c.lineTo(x + 28, GYc - h - 46); c.lineTo(x + 60, GYc - h); c.fill(); }
    c.fillStyle = '#2c1830'; c.fillRect(0, GYc, 960, 120); c.fillStyle = '#44284a'; c.fillRect(0, GYc, 960, 5);
    const sh = t > 6.6 && t < 9 ? Math.sin(t * 70) * 4 * (1 - (t - 6.6) / 2.4) : (t > 10.5 && t < 11.3 ? Math.sin(t * 90) * 6 : 0); c.save(); c.translate(sh, 0);
    const up = ctE((t - 6.6) / 3.2), wx = 700;
    if (t > 3.4) { const k = ctC01((t - 3.4) / 3), a = c.createRadialGradient(wx, GYc, 10, wx, GYc, 260); a.addColorStop(0, 'rgba(255,40,30,' + .45 * k + ')'); a.addColorStop(1, 'rgba(255,40,30,0)'); c.fillStyle = a; c.fillRect(0, 0, 960, 540); }
    if (t > 6.6) ctWidow(c, wx, GYc + 14 + (1 - up) * 260, 1.25, t, -1, ctC01((t - 6.6) / 1.2));
    const adv = ctE((t - 12.6) / 2.4), frx = 300 - adv * 120, plx = 380 + adv * 140;
    ctFig(c, frx, GYc + 12, '#8a4f3a', { f: 1, t, walk: adv > 0 && adv < 1, rot: t < 3 ? -.12 : 0 });
    ctFig(c, plx, GYc + 12, '#3f6d52', { f: 1, t, walk: adv > 0 && adv < 1, up: t > 10.4 && t < 12.4 ? .5 : 0 });
    c.restore();
    if (t > 13.6) { const k = ctE((t - 13.6) / 1.2); c.save(); c.globalAlpha = k; c.fillStyle = '#ff5a3a'; c.shadowColor = '#ff2a1a'; c.shadowBlur = 24; c.font = '64px Pirata One, serif'; c.textAlign = 'center'; c.fillText('LA VIUDA CARMESÍ', 480, 190); c.restore(); c.textAlign = 'left'; }
  }
};
/* ===== Final único: la guerra une a humanos y arañas; nacen las aracnomascotas ===== */
function ctPet(c, x, y, s, t, col, f) {
  c.save(); c.translate(x, y); c.scale((f || 1) * s, s); const b = Math.sin(t * 6 + x * .1) * 1.4, dk = hShade(col, -.3), lt = hShade(col, .28);
  c.strokeStyle = dk; c.lineWidth = 3.2; c.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const sd = i < 4 ? -1 : 1, k = i % 4, ph = Math.sin(t * 8 + i * 1.3) * 1.6; c.beginPath(); c.moveTo(sd * 6 + (k - 1.5) * 3, -10); c.lineTo(sd * (15 + k * 2.5), -15 + k * 2 + ph); c.lineTo(sd * (19 + k * 3), -1); c.stroke(); }
  const ag = c.createRadialGradient(-9, -24 + b, 2, -7, -19 + b, 15); ag.addColorStop(0, lt); ag.addColorStop(1, col); c.fillStyle = ag; c.beginPath(); c.ellipse(-7, -17 + b, 14, 12, 0, 0, 7); c.fill();
  const hg = c.createRadialGradient(8, -22 + b, 2, 9, -16 + b, 11); hg.addColorStop(0, lt); hg.addColorStop(1, col); c.fillStyle = hg; c.beginPath(); c.arc(9, -15 + b, 10, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(13, -18 + b, 3.6, 0, 7); c.arc(5, -18 + b, 3.2, 0, 7); c.fill(); c.fillStyle = '#1b1224'; c.beginPath(); c.arc(14, -18 + b, 1.9, 0, 7); c.arc(5.8, -18 + b, 1.7, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(14.6, -18.8 + b, .7, 0, 7); c.arc(6.4, -18.8 + b, .6, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,120,150,.55)'; c.beginPath(); c.arc(15, -11 + b, 2.2, 0, 7); c.arc(3, -11 + b, 2, 0, 7); c.fill();
  c.strokeStyle = '#7a3a4a'; c.lineWidth = 1.2; c.beginPath(); c.arc(9.5, -12 + b, 2.6, .25, Math.PI - .25); c.stroke(); c.restore();
}
function ctHeart(c, x, y, s, a) { c.save(); c.globalAlpha = a; c.fillStyle = '#ff6a8a'; c.translate(x, y); c.scale(s, s); c.beginPath(); c.moveTo(0, 4); c.bezierCurveTo(-9, -3, -5, -10, 0, -5); c.bezierCurveTo(5, -10, 9, -3, 0, 4); c.fill(); c.restore(); }
CUTS.final = {
  len: 38,
  caps: [[0, 'El Imperio de las arañas cayó, y con él terminó la guerra.'], [5.6, 'Cansados de pelear, humanos y arañas aprendieron a respetarse.'], [11.6, 'Entonces apareció una especie distinta: las aracnomascotas.'], [16, 'Pequeñas, curiosas y amistosas con los humanos.'], [21, 'Muchas familias las adoptaron como compañeras, y ellas eligieron quedarse.'], [27.6, 'La guerra las unió. El mundo volvió a ser más cuerdo.'], [32, 'Ahora humanos y arañas viven juntos, bajo el mismo cielo.']],
  cues: [[12.2, 'buy'], [22, 'buy']],
  draw(c, t) {
    const gy = 430, day = ctC01(t / 11), hz = ctC01((t - 18) / 3), PCOL = ['#e89ab8', '#8fc8ff', '#ffd27a', '#9fe0a0', '#c3a0ff', '#ff9a7a'];
    const sk = c.createLinearGradient(0, 0, 0, gy); sk.addColorStop(0, `rgb(${ctL(36, 110, day) | 0},${ctL(22, 180, day) | 0},${ctL(60, 235, day) | 0})`); sk.addColorStop(1, `rgb(${ctL(120, 255, day) | 0},${ctL(60, 225, day) | 0},${ctL(70, 170, day) | 0})`); c.fillStyle = sk; c.fillRect(0, 0, 960, 540);
    c.fillStyle = `rgba(255,240,170,${.5 + .4 * day})`; c.beginPath(); c.arc(730, ctL(400, 110, day), 54, 0, 7); c.fill();
    c.fillStyle = `rgba(255,255,255,${.5 * day})`; for (let i = 0; i < 4; i++) { const cx = (i * 270 + t * 7) % 1100 - 80; c.beginPath(); c.ellipse(cx, 80 + i * 34, 70, 18, 0, 0, 7); c.ellipse(cx + 40, 74 + i * 34, 46, 15, 0, 0, 7); c.fill(); }
    for (let i = 0; i < 11; i++) {
      const x = i * 92 - 10, h = 110 + (i * 53) % 120;
      if (hz < 1) { c.globalAlpha = 1 - hz; c.fillStyle = i % 2 ? '#2b1a30' : '#35203a'; c.fillRect(x, gy - h, 56, h); c.beginPath(); c.moveTo(x - 4, gy - h); c.lineTo(x + 28, gy - h - 40); c.lineTo(x + 60, gy - h); c.fill(); }
      if (hz > 0) { c.globalAlpha = hz; const hh = 70 + (i * 37) % 40; c.fillStyle = i % 2 ? '#ecd2a8' : '#f0e0c0'; c.fillRect(x, gy - hh, 66, hh); c.fillStyle = i % 3 ? '#b0524a' : '#4a7fb0'; c.beginPath(); c.moveTo(x - 6, gy - hh); c.lineTo(x + 33, gy - hh - 38); c.lineTo(x + 72, gy - hh); c.fill(); c.fillStyle = '#ffe28a'; c.fillRect(x + 12, gy - hh + 16, 16, 18); c.fillRect(x + 40, gy - hh + 16, 16, 18); c.fillStyle = '#7a4a2a'; c.fillRect(x + 28, gy - 30, 12, 30); }
      c.globalAlpha = 1;
    }
    const gg = c.createLinearGradient(0, gy, 0, 540); gg.addColorStop(0, hz > 0 ? '#79b85a' : '#44284a'); gg.addColorStop(1, hz > 0 ? '#3f7a3a' : '#2c1830'); c.fillStyle = gg; c.fillRect(0, gy, 960, 120); c.fillStyle = hz > 0 ? '#9ad070' : '#5a3a62'; c.fillRect(0, gy, 960, 5);
    if (hz > 0) { c.globalAlpha = hz; for (let i = 0; i < 26; i++) { const fx = (i * 83) % 960, fy = gy + 14 + (i * 29) % 90; c.fillStyle = ['#ff9ab8', '#ffe27a', '#fff'][i % 3]; c.beginPath(); c.arc(fx, fy, 2.4, 0, 7); c.fill(); } c.globalAlpha = 1; }
    const walkT = ctC01((t - 29) / 1), off = t > 29 ? (t - 29) * 26 : 0, wk = t > 29;
    const ax = 300 + off, bx = 360 + off + (t >= 5.6 && t < 12 ? ctE((t - 6) / 3) * 90 : 0);
    /* araña grande: sus ojos pasan de rojo a ámbar al hacer las paces */
    const eye = `rgb(255,${ctL(58, 210, ctC01((t - 8) / 3)) | 0},${ctL(58, 74, ctC01((t - 8) / 3)) | 0})`, sx0 = (t > 29 ? 640 : 720) + off;
    c.save(); c.translate(sx0, 0); c.scale(-1, 1); ctSpider(c, 0, gy + 8, 1.7, t, '#4a3560', eye); c.restore();
    if (t > 9.5 && t < 14) ctHeart(c, sx0 - 22, gy - 100 - (t - 9.5) * 6, 1.6, ctC01((14 - t) / 2) * ctC01((t - 9.5) / .5));
    ctFig(c, ax, gy + 12, '#3f6d52', { f: 1, t, walk: wk }); ctFig(c, bx, gy + 12, '#8a4f3a', { f: 1, t, walk: wk, up: t > 8.5 && t < 11 ? .45 : 0 });
    /* aracnomascotas: llegan saltando, se acercan y se quedan con ellos */
    for (let i = 0; i < 6; i++) {
      const t0 = 11.6 + i * .7; if (t < t0) continue; const k = ctE((t - t0) / 3.2); let px, py = gy + 8, hop = 0;
      if (t < 21) { px = ctL(1010 - i * 20, 470 + i * 44, k); hop = Math.abs(Math.sin((t - t0) * 7)) * 12 * (1 - k); }
      else if (t < 29) { const T = [[bx + 4, gy - 60], [ax + 40, gy + 8], [ax - 40, gy + 8], [bx + 48, gy + 8], [sx0 - 20, gy - 70], [bx - 50, gy + 8]][i]; px = T[0]; py = T[1]; hop = i === 3 ? Math.abs(Math.sin(t * 4)) * 6 : 0; }
      else { px = [bx + 4, ax + 40, ax - 40, bx + 48, sx0 - 20, bx - 50][i]; py = [gy - 60, gy + 8, gy + 8, gy + 8, gy - 70, gy + 8][i]; hop = (i === 1 || i === 2 || i === 3 || i === 5) ? Math.abs(Math.sin(t * 5 + i)) * 8 : 0; }
      ctPet(c, px, py - hop, t < 21 ? 1.25 : 1.05, t, PCOL[i], -1);
      if (t > 22 && t < 28 && (i === 0 || i === 3)) ctHeart(c, px + 6, py - 52 - ((t * 14 + i * 9) % 26), 1.3, .85);
    }
    c.fillStyle = 'rgba(0,0,0,' + .55 * ctC01((t - 31.6) / 1.2) + ')'; c.fillRect(0, 0, 960, 540);
    if (t > 31.8) { const k = ctE((t - 31.8) / 1.6); c.save(); c.globalAlpha = k; c.fillStyle = '#fff4de'; c.shadowColor = '#ff9a4a'; c.shadowBlur = 24; c.font = '110px Pirata One, serif'; c.textAlign = 'center'; c.fillText('FIN', 480, 250); c.restore(); }
    if (t > 36) { c.fillStyle = 'rgba(0,0,0,' + ctC01((t - 36) / 2) + ')'; c.fillRect(0, 0, 960, 540); }
  }
};

function playCut(name, done) {
  const S = CUTS[name]; let ended = false;
  if (!S) { done && done(); return; }
  try {
    const ov = document.createElement('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#000;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .4s';
    const cv2 = document.createElement('canvas'); cv2.width = 960; cv2.height = 540; ov.appendChild(cv2);
    const sk = document.createElement('button'); sk.textContent = 'Omitir ▸'; sk.style.cssText = 'position:absolute;right:14px;bottom:12px;background:rgba(20,14,30,.8);color:#efe6d6;border:1px solid #5a4a78;border-radius:8px;padding:8px 14px;font:700 13px Chakra Petch,sans-serif;cursor:pointer'; ov.appendChild(sk);
    document.body.appendChild(ov); requestAnimationFrame(() => ov.style.opacity = 1);
    const fitC = () => { const s = Math.min(innerWidth / 960, innerHeight / 540); cv2.style.width = Math.floor(960 * s) + 'px'; cv2.style.height = Math.floor(540 * s) + 'px'; }; fitC(); addEventListener('resize', fitC);
    const c = cv2.getContext('2d'); const t0 = performance.now(), cues = (S.cues || []).map(q => ({ t: q[0], k: q[1], d: 0 }));
    const end = () => { if (ended) return; ended = true; removeEventListener('resize', fitC); removeEventListener('keydown', kd, true); ov.style.opacity = 0; setTimeout(() => ov.remove(), 400); try { done && done(); } catch (e) { console.error(e); } };
    const kd = e => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); end(); } };
    addEventListener('keydown', kd, true); sk.onclick = end;
    const loop = now => {
      if (ended) return; const t = (now - t0) / 1000; if (t >= S.len) { end(); return; }
      try { c.save(); S.draw(c, t); c.restore(); } catch (e) { console.error(e); end(); return; }
      for (const q of cues) if (!q.d && t >= q.t) { q.d = 1; try { SFX[q.k] && SFX[q.k](); } catch (e) { } }
      let cap = ''; for (const q of S.caps) if (t >= q[0]) cap = q[1];
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, 540 - 78, 960, 78); c.fillStyle = '#efe6d6'; c.font = '21px Pirata One, serif'; c.textAlign = 'center'; c.fillText(cap, 480, 540 - 34); c.textAlign = 'left';
      if (t > S.len - 1.2) { c.fillStyle = 'rgba(0,0,0,' + (t - (S.len - 1.2)) / 1.2 + ')'; c.fillRect(0, 0, 960, 540); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } catch (e) { console.error(e); if (!ended) { ended = true; done && done(); } }
}
/* enganches */
const _ctStart = campStart;
campStart = function (id) { const nm = { reinanieve: 'reencuentro', bosque0: 'secuestro', secreto: 'epilogo', epilogo2: 'viuda' }[id]; if (nm && !CAMP.done[id] && !window.__noCut) playCut(nm, () => _ctStart(id)); else _ctStart(id); };
const _ctCollapse = openCollapseStory;
openCollapseStory = function () { G.mode = 'title'; CAMP.on = false; if (window.__noCut) return _ctCollapse(); playCut('colapso', () => _ctCollapse()); };
const _ctCred = openCredits;
openCredits = function () { if (window.__noCut) return _ctCred(); playCut('transformacion', () => _ctCred()); };

/* ===== Independencia por personaje: compras (cosméticos, espadas del Mercado) y selecciones de equipo ===== */
CAMP.pf = { p1: null, p2: null };
function pfBlank() { return { own: {}, msw: {}, loadout: null, swordSel: null, armorSel: null, gear: gearDefault() }; }
function pfStash(ch) { ch = ch || CAMP.char; CAMP.pf[ch] = { own: CAMP.cos.own || {}, msw: CAMP.gear.msw || {}, loadout: CAMP.loadout || null, swordSel: CAMP.swordSel || null, armorSel: CAMP.armorSel || null }; }
function pfApply(ch) { const p = CAMP.pf[ch] || pfBlank(); CAMP.cos.own = p.own || {}; CAMP.gear.msw = p.msw || {}; CAMP.loadout = p.loadout || null; CAMP.swordSel = p.swordSel || null; CAMP.armorSel = p.armorSel || null; }
function pfWipe() { for (const k of ['p1', 'p2']) { const p = CAMP.pf[k]; if (p) { p.msw = {}; p.loadout = null; p.swordSel = null; p.armorSel = null; } } CAMP.gear.msw = {}; CAMP.loadout = null; CAMP.swordSel = null; CAMP.armorSel = null; }
(function () {
  let _ch = CAMP.char === 'p2' ? 'p2' : 'p1', s = null; try { s = JSON.parse(Store.get('cueva_camp_v1') || 'null'); } catch (e) { }
  Object.defineProperty(CAMP, 'char', { get() { return _ch; }, set(v) { v = v === 'p2' ? 'p2' : 'p1'; if (v === _ch) return; pfStash(_ch); _ch = v; pfApply(v); }, enumerable: true, configurable: true });
  if (s && s.pf) { CAMP.pf = Object.assign({ p1: null, p2: null }, s.pf); pfApply(_ch); } else pfStash(_ch); /* partida antigua: lo comprado pasa al personaje activo */
})();
const _pfSave = campSave;
campSave = function () { pfStash(CAMP.char); _pfSave(); try { const s = JSON.parse(Store.get('cueva_camp_v1')); s.pf = CAMP.pf; Store.set('cueva_camp_v1', JSON.stringify(s)); } catch (e) { } };
const _pfPayload = advPayload;
advPayload = function () { pfStash(CAMP.char); const o = _pfPayload(); o.pf = JSON.parse(JSON.stringify(CAMP.pf)); return o; };
const _pfApplyAdv = advApply;
advApply = function (d) {
  _pfApplyAdv(d); d = d || {};
  if (d.pf) { CAMP.pf = Object.assign({ p1: null, p2: null }, JSON.parse(JSON.stringify(d.pf))); pfApply(CAMP.char); } else { CAMP.pf = { p1: null, p2: null }; pfStash(CAMP.char); }
  campSave();
};
const _pfCosK = cosK;
cosK = function (ch) { ch = ch || CAMP.char || 'p1'; if (ch === CAMP.char) return _pfCosK(ch); const o = CAMP.cos.own; try { CAMP.cos.own = (CAMP.pf[ch] && CAMP.pf[ch].own) || {}; return _pfCosK(ch); } finally { CAMP.cos.own = o; } };
const _pfShop = openCosShop;
openCosShop = function (back, msg, who) { if (who && who !== CAMP.char) CAMP.char = who; return _pfShop(back, msg, who); };

/* ===== Habilidad del Explorador: Posesión de la Reina (35 ◆) ===== */
KEYMAP.b = 'poss'; KEYMAP.B = 'poss';
const POSS_DUR = 5, POSS_NEED = 400;
function possOwned() { return CAMP.char === 'p2' && !!(CAMP.cos.own && CAMP.cos.own.posesion); }
function mkAbilHtml() {
  const own = !!CAMP.cos.own.posesion, isP2 = CAMP.char === 'p2', g = CAMP.gear, can = isP2 && !own && ((g.coins || 0) >= 35 * ARC_RATE || CAMP.dia >= 35);
  const sub = own ? '✔ Comprada · tecla B / botón Posesión' : !isP2 ? 'Solo para el Explorador Ágil (cambia de personaje en Equipamiento)' : '35 ◆ o ' + 35 * ARC_RATE + ' monedas · 5 s con los poderes de la Reina';
  return `<p style="text-align:left;margin:10px 0 2px;color:#ffb060"><b>Habilidades</b> <small style="color:#9a93ab">(solo para el Explorador Ágil)</small></p>
    <div class="albg"><button class="albc ${can || own ? '' : 'empty'}" data-ab="posesion" ${can ? '' : 'disabled'}><b>${own ? '' : '🔒 '}Posesión de la Reina</b><small>${sub}</small></button></div>`;
}
function mkAbilBind(back) { const b = document.querySelector('.albc[data-ab="posesion"]'); if (b) b.onclick = () => { if (CAMP.cos.own.posesion || CAMP.char !== 'p2') return; mkSwordModal({ id: 'posesion', n: 'Posesión de la Reina', price: 35, abil: 1 }, back); }; }
function possStart() {
  P.poss = POSS_DUR; P._sw = P.sword; P.sword = 'sbolt'; P.energy = 250; P.possT = 0; showMsg('¡Posesión de la Reina! 5 segundos de poder', 2); try { SFX.roar(); } catch (e) { } G.shake = Math.max(G.shake || 0, 8); G.fx.push({ k: 'shock', x: P.x + 14, t: .6, r: 200 });
}
function possEnd() { P.poss = 0; if (P._sw !== undefined) P.sword = P._sw; P.energy = POSS_NEED / 4; P.possReady = false; floatText(P.x, P.y - 30, 'Posesión terminada: 25% de energía conservada', '#ffb060'); }
function possTick(dt) {
  if (!P || !C) return;
  if (!possOwned()) { if (P.poss > 0) possEnd(); return; }
  if (pressed.poss && !(P.poss > 0) && G.mode === 'play' && P.hp > 0) { if (P.energy >= POSS_NEED) possStart(); else if (P.nomsg <= 0) { floatText(P.x, P.y - 24, 'Energía insuficiente', '#ffb060'); P.nomsg = 1; } }
  if (P.poss > 0) {
    P.poss -= dt; P.energy = 250; P.possT = (P.possT || 0) + dt;
    if (P.possT >= .4) { P.possT = 0; for (const e of G.enemies) if (e.hp > 0 && e.type !== 'kidnap' && Math.abs((e.x + e.w / 2) - (P.x + 14)) < 120 && Math.abs(e.y - P.y) < 120) cDmgEnemy(e, 12, { dir: 0 }); }
    if (P.poss <= 0) possEnd();
  } else if (!P.possReady && P.energy >= POSS_NEED) { P.possReady = true; floatText(P.x, P.y - 30, '¡Posesión lista! (B)', '#ff9a5a'); }
}
const _pUpdP = cUpdPlayer; cUpdPlayer = function (dt) { possTick(dt); return _pUpdP(dt); };
const _pHurt = cHurt; cHurt = function (d, s, o) { if (P.poss > 0) d *= .5; return _pHurt(d, s, o); };
const _pFw = cFireWeapon;
cFireWeapon = function () {
  if (!(P.poss > 0)) return _pFw(); if (P.fireCd > 0) return; P.fireCd = .4; P.shootT = .3; SFX.fire();
  const o = [() => cShootP('stone', 430, 32, { w: 16, h: 16, vy: -30 }), () => cShootP('acid', 470, 12, { g: .35, vy: -80 }), () => cShootP('lava', 520, 40, { w: 18, h: 18, vy: 30 }), () => cCone(380, 10, { freeze: 3, col: '170,225,255' })];
  for (let n = 0; n < 2; n++) o.splice(Math.random() * o.length | 0, 1)[0]();
};
const _pSave = cSaveGear; cSaveGear = function (a) { const was = P.poss > 0; if (was) P.sword = P._sw; try { return _pSave(a); } finally { if (was) P.sword = 'sbolt'; } };
function possFx(top) {
  const f = P.face, cx = sx(P.x) + 14, fy = P.y + 48, t = G.t, k = Math.min(1, P.poss / .4, 1);
  ctx.save();
  if (!top) {
    const ag = ctx.createRadialGradient(cx, fy - 26, 6, cx, fy - 26, 80); ag.addColorStop(0, 'rgba(255,150,40,.55)'); ag.addColorStop(1, 'rgba(255,120,20,0)'); ctx.fillStyle = ag; ctx.fillRect(cx - 80, fy - 106, 160, 160);
    ctx.fillStyle = 'rgba(143,212,255,.9)'; ctx.beginPath(); const sw = Math.sin(t * 8) * 4 + (P.on ? Math.abs(P.vx) * .03 : 8); ctx.moveTo(cx - f * 6, fy - 40); ctx.lineTo(cx - f * (30 + sw), fy - 6 + sw); ctx.lineTo(cx - f * 4, fy - 12); ctx.fill();
  } else {
    ctx.fillStyle = '#17141c'; ctx.strokeStyle = '#c42a1a'; ctx.lineWidth = 1.5;
    ctx.fillRect(cx - 9, fy - 38, 18, 24); ctx.strokeRect(cx - 9, fy - 38, 18, 24); ctx.fillRect(cx - 7, fy - 14, 6, 14); ctx.fillRect(cx + 1, fy - 14, 6, 14);
    ctx.beginPath(); ctx.arc(cx - 11, fy - 37, 5, 0, 7); ctx.arc(cx + 11, fy - 37, 5, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c42a1a'; ctx.beginPath(); ctx.moveTo(cx - 5, fy - 32); ctx.lineTo(cx, fy - 22); ctx.lineTo(cx + 5, fy - 32); ctx.fill();
    ctx.fillStyle = '#ff3a1a'; ctx.shadowColor = '#ff3a1a'; ctx.shadowBlur = 8; ctx.fillRect(cx + f * 1 - 5, fy - 51, 4, 2); ctx.fillRect(cx + f * 1 + 2, fy - 51, 4, 2); ctx.shadowBlur = 0;
    for (let i = 0; i < 4; i++) { const fx = cx - 7 + i * 4.5, fl = 9 + Math.sin(t * 13 + i * 2) * 3; ctx.fillStyle = i % 2 ? '#ff7a1a' : '#e0301a'; ctx.beginPath(); ctx.moveTo(fx - 2, fy - 60); ctx.quadraticCurveTo(fx, fy - 60 - fl * .6, fx + (i - 1.5), fy - 60 - fl); ctx.quadraticCurveTo(fx + 2, fy - 60 - fl * .4, fx + 2, fy - 60); ctx.fill(); }
  }
  ctx.restore();
}
const _pDraw = cDrawHero; cDrawHero = function () { if (P.poss > 0) possFx(0); _pDraw(); if (P.poss > 0) possFx(1); };
/* indicador y botón táctil */
(function () {
  const hud = document.createElement('div'); hud.style.cssText = 'position:fixed;left:12px;bottom:92px;z-index:60;pointer-events:none;font:700 13px Chakra Petch,sans-serif;color:#ffb060;background:rgba(10,6,16,.7);border:1px solid #ff8a2b;border-radius:8px;padding:4px 10px;display:none'; hud.title = 'Coste: 400 de energía · dura 5 s · al terminar conservas el 25%'; document.body.appendChild(hud);
  const pr = document.getElementById('padR'); let btn = null;
  if (pr) {
    btn = document.createElement('div'); btn.className = 'k'; btn.dataset.k = 'poss'; btn.textContent = 'Posesión'; btn.style.cssText = 'display:none;grid-column:span 2;border-radius:30px;aspect-ratio:auto;height:40px;background:#6a1f10'; pr.appendChild(btn);
    const on = e => { e.preventDefault(); setKey('poss', true); btn.classList.add('on'); }, off = e => { e.preventDefault(); setKey('poss', false); btn.classList.remove('on'); };
    btn.addEventListener('pointerdown', on); btn.addEventListener('pointerup', off); btn.addEventListener('pointercancel', off); btn.addEventListener('pointerleave', off);
  }
  const _h = cHud; cHud = function () {
    _h(); const show = !!(CAMP.on && C && possOwned() && G.mode === 'play'); hud.style.display = show ? 'block' : 'none'; if (btn) btn.style.display = show ? '' : 'none';
    if (show) { const tx = P.poss > 0 ? 'POSESIÓN ' + Math.ceil(P.poss) + ' s' : P.energy >= POSS_NEED ? 'Posesión lista · B' : 'Posesión: ' + Math.round(Math.min(100, P.energy / POSS_NEED * 100)) + '%'; if (hud.textContent !== tx) hud.textContent = tx; }
  };
})();
/* final: el amigo vuelve a la normalidad */
function ogFinale() { showMsg('¡The One Guy ha caído y tu amigo está libre! Un cofre aparece con 50 diamantes', 5); }
function wdFinale() {
  if (window.__noCut) { showMsg('¡La Viuda Carmesí ha caído! Un cofre aparece con 80 diamantes', 5); return; }
  G.mode = 'intro'; playCut('final', () => { if (G.mode === 'intro') G.mode = 'play'; showMsg('Un cofre aparece con 80 diamantes', 4.5); });
}

/* ===== Surfeo largo con remolinos que succionan (se esquivan con doble salto) ===== */
const _wBuild = cBuildSurf;
cBuildSurf = function (s) {
  _wBuild(s); if (!s.whirl) return;
  const X0 = C.river.x0, X1 = C.river.x1; let px = X0 + 1300, n = 0;
  while (px < X1 - (s.bache ? 2200 : 1500)) {
    C.obs = C.obs.filter(o => Math.abs(o.x - px) > 300);
    C.obs.push({ k: 'whirl', x: px, w: 170, ph: Math.random() * 6 });
    for (let c = 0; c < 5; c++) G.coins.push({ x: px - 100 + c * 50, y: GY - 120 - Math.sin(c / 4 * Math.PI) * 60, got: false });
    px += 950 + (n++ % 3) * 220 + Math.random() * 350;
  }
};
const _wUpd = cUpdSurf;
cUpdSurf = function (dt) {
  _wUpd(dt);
  if (!C.river || !C.hasBoard || C.done || C.tripping) return;
  const cx = P.x + 14;
  for (const o of C.obs) {
    if (o.k !== 'whirl') continue; const d = o.x - cx;
    if (d < 620 && d > 560 && !C.whirlHint) { C.whirlHint = 1; showMsg('¡Remolino! Lado amarillo: te empuja atrás · otro lado: impulso. Salta DOS veces para pasar de largo', 4.5); }
    if (Math.abs(d) < 150 && !(P.jumps >= 2)) { // sin daño: lado amarillo (entrada) empuja atrás, el otro lado da impulso adelante
      const back = d > 0; o.pull = back ? 1 : 2; P.x += (back ? -210 : 270) * dt;
      if (!o.fxT || G.t - o.fxT > .7) { o.fxT = G.t; floatText(P.x, P.y - 30, back ? '¡Te empuja atrás!' : '¡Impulso!', back ? '#ffd24a' : '#9fe8ff'); }
    } else o.pull = 0;
  }
};
const _wDraw = cDrawObs;
cDrawObs = function (pred) {
  _wDraw(pred);
  for (const o of C.obs) {
    if (o.k !== 'whirl' || !pred(o)) continue; const x = sx(o.x); if (x < -200 || x > W + 200) continue;
    const y = (C.river ? C.river.s.y : GY) + 6, lv = C.theme === 'lava' || C.theme === 'city', t = G.t * 3 + o.ph;
    ctx.save(); ctx.translate(x, y);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 120); g.addColorStop(0, lv ? 'rgba(30,6,4,.95)' : 'rgba(4,20,40,.95)'); g.addColorStop(1, lv ? 'rgba(255,120,40,0)' : 'rgba(80,180,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 120, 26, 0, 0, 7); ctx.fill();
    {
      const g2 = ctx.createLinearGradient(-120, 0, 120, 0); g2.addColorStop(0, 'rgba(255,210,60,.38)'); g2.addColorStop(.5, 'rgba(255,210,60,.05)'); g2.addColorStop(.5, 'rgba(120,220,255,.05)'); g2.addColorStop(1, 'rgba(120,220,255,.38)'); ctx.fillStyle = g2; ctx.beginPath(); ctx.ellipse(0, 0, 120, 26, 0, 0, 7); ctx.fill();
      ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let k = 0; k < 3; k++) {
        const f = ((G.t * 1.3 + k / 3) % 1), ax = -30 - f * 80, bx = 30 + f * 80, al = Math.sin(f * Math.PI);
        for (const [px2, dir, col] of [[ax, 1, '255,226,60'], [bx, -1, '170,240,255']]) {
          const path = () => { ctx.beginPath(); ctx.moveTo(px2 + 9 * dir, -10); ctx.lineTo(px2, 0); ctx.lineTo(px2 + 9 * dir, 10); };
          ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(30,8,0,' + .55 * al + ')'; path(); ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(' + col + ',' + al + ')'; path(); ctx.stroke();
        }
      }
    }
    ctx.lineWidth = 3; for (let i = 0; i < 5; i++) { const r = 22 + i * 20, a0 = t * (1.4 - i * .15) + i; ctx.strokeStyle = (lv ? 'rgba(255,170,80,' : 'rgba(170,230,255,') + (.85 - i * .13) + ')'; ctx.beginPath(); ctx.ellipse(0, 0, r, r * .22, 0, a0, a0 + 4.2); ctx.stroke(); }
    ctx.restore();
  }
};

/* ===== Campaña canon por personaje + equipamiento independiente ===== */
const LEVEL_OWNER = { cueva0: 'p1', hielo0: 'p1', hielo: 'p1', desierto0: 'p2', desierto: 'p2', reinanieve: 'p1', bosque0: 'p1', bosque: 'p1', reino0: 'p2', reino: 'p2', ciudad0: 'p1', ciudad: 'p1', secreto: 'p1', epilogo2: 'p1' };
function lvOwner(id) { return CAMP.done.ciudad ? null : (LEVEL_OWNER[id] || null); }
function gearDefault() { return { coins: 0, weapons: ['pistol'], activeWeapon: 'pistol', activeArmor: null, sword: 'stick', cape: false, icePc: 0, stone: 0, lamp: false, iceOwn: 0, stoneOwn: 0, ironOwn: 0, iron: 0, msw: {} }; }
let PF_LEG = false;
(function () { try { const s = JSON.parse(Store.get('cueva_camp_v1') || 'null'); PF_LEG = !!s && !s.pfv; } catch (e) { } })();
pfStash = function (ch) {
  ch = ch || CAMP.char; const g = JSON.parse(JSON.stringify(CAMP.gear || gearDefault()));
  const cp = o => (o == null ? o : JSON.parse(JSON.stringify(o)));
  CAMP.pf[ch] = { own: cp(CAMP.cos.own || {}), msw: cp(CAMP.gear.msw || {}), loadout: cp(CAMP.loadout || null), swordSel: cp(CAMP.swordSel || null), armorSel: cp(CAMP.armorSel || null), gear: g };
};
function pfSetGear(src) { const G0 = CAMP.gear; Object.keys(G0).forEach(k => delete G0[k]); Object.assign(G0, JSON.parse(JSON.stringify(src || gearDefault()))); }
pfApply = function (ch) {
  const p = CAMP.pf[ch] || (CAMP.pf[ch] = pfBlank());
  CAMP.cos.own = p.own || {}; CAMP.loadout = p.loadout || null; CAMP.swordSel = p.swordSel || null; CAMP.armorSel = p.armorSel || null;
  pfSetGear(p.gear || gearDefault());
  CAMP.gear.msw = p.msw || CAMP.gear.msw || {};
};
// Migra el inventario antiguo al personaje seleccionado y deja perfiles completos para ambos.
for (const ch of ['p1', 'p2']) {
  if (!CAMP.pf[ch]) CAMP.pf[ch] = pfBlank();
  else if (!CAMP.pf[ch].gear) {
    if (ch === CAMP.char) pfStash(ch);
    else CAMP.pf[ch].gear = gearDefault();
  }
}
pfWipe = function () {
  for (const k of ['p1', 'p2']) { const p = CAMP.pf[k] = CAMP.pf[k] || pfBlank(); p.msw = {}; p.loadout = null; p.swordSel = null; p.armorSel = null; p.gear = gearDefault(); }
  PF_LEG = false; pfSetGear(gearDefault()); CAMP.loadout = null; CAMP.swordSel = null; CAMP.armorSel = null;
};
const _k13Save = campSave;
campSave = function () { _k13Save(); try { const s = JSON.parse(Store.get('cueva_camp_v1')); s.pfv = 1; Store.set('cueva_camp_v1', JSON.stringify(s)); } catch (e) { } };
const _k13Adv = advApply;
advApply = function (d) {
  d = d || {}; const prog = d.done && Object.keys(d.done).length;
  if (d.pf) PF_LEG = !(d.pf.p1 && d.pf.p1.gear);
  _k13Adv(d);
  for (const k in PRE_OF) if (CAMP.done[PRE_OF[k]]) CAMP.done[k] = true;
  if (!d.pf) { if (prog) PF_LEG = true; else { pfWipe(); } }
  campSave();
};
/* El personaje de cada nivel canon es fijo hasta terminar la campaña */
const _k13Start = campStart;
campStart = function (id) {
  const o = lvOwner(id);
  if (o && CAMP.char !== o) { CAMP.char = o; campSave(); }
  _k13Start(id);
  if (o) {
    const sub = document.querySelector('#ui .panel h2 + p');
    if (sub) sub.insertAdjacentHTML('afterend', `<p style="color:#ffb060;font-size:12px"><b>Aventura canon de ${CHARS[o].n}:</b> lo que consigas aquí es solo suyo.</p>`);
  }
};
const _k13Tree = openTree;
openTree = function () {
  _k13Tree();
  if (CAMP.done.ciudad) return;
  document.querySelectorAll('#ui .chc').forEach(b => { b.disabled = true; b.classList.add('lk'); });
  const ch = document.querySelector('#ui .chars');
  if (ch) ch.insertAdjacentHTML('afterend', '<p style="font-size:12px;color:#ffb060;margin:4px 0">Cada nivel lo juega su personaje canon. Al terminar la campaña podrás elegir.</p>');
  const NS = 'http://www.w3.org/2000/svg';
  document.querySelectorAll('#ui .nd').forEach(g => {
    const o = LEVEL_OWNER[g.dataset.id]; if (!o) return; const c = g.querySelector('circle'), t = document.createElementNS(NS, 'text');
    t.setAttribute('x', c.getAttribute('cx')); t.setAttribute('y', +c.getAttribute('cy') + 60); t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', '11'); t.setAttribute('fill', o === 'p1' ? '#ffb060' : '#8fd4ff'); t.textContent = o === 'p1' ? '🗡 Guerrero' : '🪂 Explorador'; g.appendChild(t);
  });
};

/* ===== Interfaz: sin solapamientos ===== */
(function () {
  const st = document.createElement('style');
  st.textContent = `html body #msg{top:max(14%,60px);padding:0 12px}html body .panel .row:last-of-type{background:linear-gradient(to bottom,rgba(14,11,22,0),#0e0b16 14px);padding-top:16px;margin-top:0}
html body .k{overflow:hidden;padding:0 2px}
html body #padR .k:not(.big):not(.cm){font-size:10px;letter-spacing:0}html body #padR .k[data-k=torch]:not(.big):not(.cm){font-size:8px;text-transform:none;letter-spacing:0;padding:0 2px;white-space:nowrap}html body .k[data-k=swap]{min-height:44px}
@media (max-height:480px){html body #padR .k:not(.big):not(.cm){font-size:9px}}
@media (orientation:portrait){html body #top{top:calc(56.25vw + 6px)}html body #rot{top:calc(56.25vw + 50px)}}`;
  document.head.appendChild(st);
})();

/* ===== Reanudar partida: guarda el avance dentro del nivel y "Continuar aventura" lo recupera ===== */
const RUNK = 'cueva_run_v1';
function runGet() {
  try {
    const r = JSON.parse(Store.get(RUNK) || 'null'); if (!r || r.v !== 1 || typeof r !== 'object') return null;
    if (!r.P || typeof r.P !== 'object' || !isFinite(r.lives)) return null;
    if (r.kind === 'camp') { if (typeof r.lvl !== 'string' || !LV.some(l => l.id === r.lvl) || !LVL[r.lvl] || !isFinite(r.si) || r.si < 0 || r.si >= LVL[r.lvl].stages.length) return null; }
    else if (r.kind === 'c1') { if (r.scene !== 'cave' && r.scene !== 'boss') return null; if (!Array.isArray(r.alive)) r.alive = []; if (!Array.isArray(r.got)) r.got = []; if (r.scene === 'cave' && (!isFinite(r.x) || !isFinite(r.y))) return null; }
    else return null;
    return r;
  } catch (e) { return null; }
}
function runClear() { runSave.last = null; try { Store.del(RUNK); } catch (e) { } }
function runSaved() {
  const r = runGet(); if (!r) return false;
  if (r.kind === 'c1') return true;
  return !!LVL[r.lvl] && !CAMP.done[r.lvl];
}
function runName() { const r = runGet(); if (!r) return ''; if (r.kind === 'c1') return 'La Cueva de la Reina'; const m = LV.find(l => l.id === r.lvl); return m ? m.n : ''; } // sólo nombres de la lista de niveles, nunca texto del guardado
const RUN_PK = ['hp', 'maxhp', 'energy', 'shield', 'ammo', 'rocks', 'torch', 'coins', 'armorOn', 'shieldItems', 'milk', 'batt', 'cape', 'capeOwn', 'wi', 'weapons', 'sword', 'aKind', 'icePc', 'stoneN', 'lamp', 'base', 'stripped'];
function runSave() {
  if (!P || G.mode !== 'play') return;
  const pk = {}; for (const k of RUN_PK) if (P[k] !== undefined) pk[k] = P[k];
  const base = { v: 1, diff: diffKey, lives: G.lives, dia: G.diamonds, dmg: G.dmg, time: G.time, P: pk, challenge: !!CAMP.challenge, ts: Date.now(), eq: runEqNow() };
  let r = null;
  if (CAMP.on && C && LVL[CAMP.lvl]) {
    r = Object.assign(base, { kind: 'camp', lvl: CAMP.lvl, si: CAMP.si, char: CAMP.char, x: C.k === 'run' ? Math.max(C.cp || 60, 60) : 0 });
  } else if (!CAMP.on && (G.scene === 'cave' || G.scene === 'boss')) {
    r = Object.assign(base, {
      kind: 'c1', char: CAMP.char, scene: G.scene, x: P.sx, y: P.sy, cp: G.cp, shopSeen: !!G.shopSeen,
      got: (G.coins || []).map((c, i) => c.got ? i : -1).filter(i => i >= 0), alive: (G.enemies || []).filter(e => e.hp > 0 && e.home !== undefined).map(e => [e.type, e.home])
    });
  }
  if (r) try { const js = JSON.stringify(Object.assign({}, r, { ts: 0 })); if (js === runSave.last) return; runSave.last = js; Store.set(RUNK, JSON.stringify(r)); } catch (e) { }
}
setInterval(() => { try { if (G.mode === 'dead' && G.lives <= 0) runClear(); else runSave(); } catch (e) { } }, 1500);
addEventListener('pagehide', () => { try { runSave(); } catch (e) { } });
const _k14Save = campSave;
campSave = function () { _k14Save(); const r = runGet(); if (r && r.kind === 'camp' && CAMP.done[r.lvl]) runClear(); };
const _k14Ac = campAfterCueva; campAfterCueva = function () { runClear(); return _k14Ac(); };
const _k14Adv = advApply;
advApply = function (d) { runClear(); return _k14Adv(d); };
function runEqNow() { try { const g = CAMP.gear; return [cLoadW(g)[0] || '', cSwordSel(g), CAMP.armorSel || '']; } catch (e) { return ['', '', '']; } }
/* Al reanudar, lo elegido en Equipamiento tras guardar la partida manda sobre lo guardado */
function runEqApply(p, r) {
  try {
    if (!p || p.stripped) return;
    const g = CAMP.gear, now = runEqNow(), was = Array.isArray(r.eq) ? r.eq : [null, null, null], d = (v, def) => v === undefined ? def : v;
    if (now[0] && now[0] !== was[0] && Array.isArray(p.weapons)) { if (!p.weapons.includes(now[0])) p.weapons.push(now[0]); p.wi = p.weapons.indexOf(now[0]); }
    if (now[1] && now[1] !== was[1]) p.sword = now[1];
    const k = now[2];
    if (k && k !== was[2] && ARMS.some(a => a.id === k && a.own(g))) {
      p.aKind = k; p.armorOn = true; p.icePc = 0; p.stoneN = 0;
      if (k === 'royal') p.shield = Math.min(300, d(g.royalShield, 300));
      else if (k === 'ice') { p.icePc = g.icePc > 0 ? g.icePc : (g.iceOwn || 1); p.shield = Math.min(100, d(g.iceSh, 34 * p.icePc)); }
      else if (k === 'stone') { p.stoneN = g.stone > 0 ? g.stone : (g.stoneOwn || 1); p.shield = Math.min(25 * p.stoneN, d(g.stoneSh, 25 * p.stoneN)); }
      else if (k === 'iron') p.shield = Math.min(100, g.iron > 0 ? g.iron : 100);
    }
  } catch (e) { }
}
function runResume() {
  const r = runGet(); if (!r) return; audioInit(); closePanel(); CAMP.challenge = !!r.challenge;
  if (DIFF[r.diff]) { diffKey = r.diff; } D = DIFF[diffKey];
  G.lives = r.lives; G.dmg = r.dmg || 0; G.time = r.time || 0; G.diamonds = r.dia || 0; G.shopIn = false; G.final = null; G.fx = [];
  if (r.kind === 'c1') {
    if (r.char === 'p1' || r.char === 'p2') CAMP.char = r.char;
    CAMP.on = false; document.body.classList.remove('camp', 'board'); $('bossrow').style.display = 'none';
    loadCave(false); Object.assign(P, r.P); runEqApply(P, r);
    if (r.scene === 'boss') startBoss();
    else {
      (r.got || []).forEach(i => { if (G.coins[i]) G.coins[i].got = true; });
      G.enemies = G.enemies.filter(e => r.alive.some(a => a[0] === e.type && a[1] === e.home));
      P.x = r.x; P.y = r.y; P.sx = r.x; P.sy = r.y; P.vx = P.vy = 0; P.inv = 1.5; G.cp = r.cp || 60; G.shopSeen = !!r.shopSeen;
    }
    G.mode = 'play'; showMsg('Partida reanudada', 2); return;
  }
  CAMP.on = true; CAMP.lvl = r.lvl; document.body.classList.add('camp'); if (CAMP.char !== r.char) CAMP.char = r.char;
  C = null; P = cNewPlayer(r.lvl); Object.assign(P, r.P);
  cStage(r.si, true); Object.assign(P, r.P); runEqApply(P, r);
  if (r.x > 60 && C.k === 'run') { C.cp = r.x; P.x = r.x; P.sx = r.x; }
  G.mode = 'play'; showMsg('Partida reanudada', 2);
}
function runContinue() {
  if (!CAMP.done.cueva) { runResume(); return; }
  openPanel(`<h2>Continuar aventura</h2><p>Tienes una partida a medias en <b>${runName()}</b>.</p><div class="row"><button class="btn go" id="rrn">Reanudar donde lo dejé</button><button class="btn" id="rtr">Árbol de niveles</button></div>`);
  $('rrn').onclick = runResume; $('rtr').onclick = () => { closePanel(); CAMP.picked ? openTree() : openCharSelect(openTree); };
}

/* ===== Diseño de la tienda: casita con puerta, ventanas, toldo y farol ===== */
function drawShopHouse(x, kind, label) {
  const c = ctx, y = GY, t = (typeof G !== 'undefined' && G.t) || 0, work = kind === 'work', post = kind === 'post';
  const roof = work ? '#58667c' : post ? '#7a3b2a' : '#a8501f', roofD = work ? '#3f4a5c' : post ? '#58281c' : '#7d3a14', aw1 = work ? '#9fb3cc' : '#e8d9b8', aw2 = work ? '#5f7da3' : post ? '#c4472f' : '#d86a22';
  c.save();
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(x, y + 2, 92, 7, 0, 0, 7); c.fill();
  /* paredes de tablones */
  c.fillStyle = '#4d3827'; c.fillRect(x - 68, y - 80, 136, 80);
  c.strokeStyle = '#3a291b'; c.lineWidth = 1; for (let i = -64; i < 68; i += 12) { c.beginPath(); c.moveTo(x + i, y - 80); c.lineTo(x + i, y); c.stroke(); }
  c.fillStyle = '#2f2217'; c.fillRect(x - 70, y - 4, 140, 4);
  /* tejado */
  c.fillStyle = roof; c.beginPath(); c.moveTo(x - 84, y - 74); c.lineTo(x - 58, y - 116); c.lineTo(x + 58, y - 116); c.lineTo(x + 84, y - 74); c.closePath(); c.fill();
  c.strokeStyle = roofD; c.lineWidth = 2; for (let r = 0; r < 4; r++) { const yy = y - 84 - r * 8, k = (r + 1) * 5; c.beginPath(); c.moveTo(x - 80 + r * 6 + k * 0, yy); c.lineTo(x + 80 - r * 6, yy); c.stroke(); }
  c.fillStyle = roofD; c.fillRect(x - 86, y - 76, 172, 4);
  /* cartel */
  c.fillStyle = '#2a1d12'; c.fillRect(x - 36, y - 110, 72, 20); c.strokeStyle = '#d9a35a'; c.lineWidth = 1.5; c.strokeRect(x - 35, y - 109, 70, 18);
  c.fillStyle = '#f3e3c0'; c.font = '700 13px Chakra Petch, sans-serif'; c.textAlign = 'center'; c.fillText(label, x, y - 95); c.textAlign = 'left';
  /* toldo a rayas */
  for (let i = 0; i < 10; i++) { const wx = x - 75 + i * 15; c.fillStyle = i % 2 ? aw1 : aw2; c.beginPath(); c.moveTo(wx, y - 72); c.lineTo(wx + 15, y - 72); c.lineTo(wx + 15, y - 62); c.arc(wx + 7.5, y - 62, 7.5, 0, Math.PI); c.closePath(); c.fill(); }
  /* ventanas con luz cálida */
  const fl = .82 + Math.sin(t * 7 + x) * .06 + Math.sin(t * 13) * .04;
  for (const wx of [x - 50, x + 50]) {
    c.fillStyle = '#2a1d12'; c.fillRect(wx - 19, y - 56, 38, 34);
    c.fillStyle = `rgba(255,205,110,${fl})`; c.fillRect(wx - 16, y - 53, 32, 28);
    c.strokeStyle = '#2a1d12'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(wx, y - 53); c.lineTo(wx, y - 25); c.moveTo(wx - 16, y - 39); c.lineTo(wx + 16, y - 39); c.stroke();
    c.fillStyle = '#7a4b24'; c.fillRect(wx - 22, y - 22, 44, 5);
    c.fillStyle = '#6b4226'; c.fillRect(wx - 20, y - 22, 4, 8); c.fillRect(wx + 16, y - 22, 4, 8);
    c.fillStyle = '#5a3a20'; c.fillRect(wx - 23, y - 56, 6, 34); c.fillRect(wx + 17, y - 56, 6, 34);
  }
  /* maceta y frasco en los alféizares */
  c.fillStyle = '#b5532a'; c.fillRect(x - 58, y - 29, 9, 7); c.fillStyle = '#4da34d'; c.beginPath(); c.arc(x - 53.5, y - 32, 5, 0, 7); c.fill(); c.fillStyle = '#ff7aa8'; c.beginPath(); c.arc(x - 52, y - 34, 2, 0, 7); c.fill();
  c.fillStyle = '#7fe0c8'; c.fillRect(x + 46, y - 31, 6, 9); c.fillStyle = '#d9a35a'; c.fillRect(x + 47, y - 33, 4, 3);
  /* puerta con arco */
  c.fillStyle = '#2a1d12'; c.beginPath(); c.moveTo(x - 17, y - 4); c.lineTo(x - 17, y - 40); c.arc(x, y - 40, 17, Math.PI, 0); c.lineTo(x + 17, y - 4); c.closePath(); c.fill();
  c.fillStyle = '#8a5a2e'; c.beginPath(); c.moveTo(x - 14, y - 4); c.lineTo(x - 14, y - 40); c.arc(x, y - 40, 14, Math.PI, 0); c.lineTo(x + 14, y - 4); c.closePath(); c.fill();
  c.strokeStyle = '#5f3c1d'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 54); c.lineTo(x, y - 4); c.moveTo(x - 14, y - 30); c.lineTo(x + 14, y - 30); c.stroke();
  c.fillStyle = '#ffd36b'; c.beginPath(); c.arc(x + 8, y - 24, 2.2, 0, 7); c.fill();
  c.fillStyle = '#5a5a63'; c.fillRect(x - 22, y - 4, 44, 4);
  /* farol */
  c.strokeStyle = '#2a1d12'; c.lineWidth = 2; c.beginPath(); c.moveTo(x + 68, y - 70); c.lineTo(x + 76, y - 70); c.lineTo(x + 76, y - 60); c.stroke();
  const gl = c.createRadialGradient(x + 76, y - 54, 1, x + 76, y - 54, 22); gl.addColorStop(0, `rgba(255,190,80,${.55 * fl})`); gl.addColorStop(1, 'rgba(255,190,80,0)'); c.fillStyle = gl; c.fillRect(x + 54, y - 76, 44, 44);
  c.fillStyle = '#ffd36b'; c.fillRect(x + 73, y - 60, 6, 9); c.strokeStyle = '#2a1d12'; c.lineWidth = 1.5; c.strokeRect(x + 73, y - 60, 6, 9);
  /* cajas */
  c.fillStyle = '#6b4a2a'; c.fillRect(x + 80, y - 18, 18, 18); c.strokeStyle = '#3a291b'; c.strokeRect(x + 80, y - 18, 18, 18); c.beginPath(); c.moveTo(x + 80, y - 18); c.lineTo(x + 98, y); c.stroke();
  c.restore();
}

/* ===== Elegir protagonista = ir directo a su primera aventura canon ===== */
const _k15Cs = openCharSelect;
openCharSelect = function (next) {
  _k15Cs(function () {
    if (next === openTree && !CAMP.done.hielo0 && !CAMP.done.hielo && !CAMP.done.desierto0 && !CAMP.done.desierto && !CAMP.done.ciudad) campLaunch(CAMP.char === 'p2' ? 'desierto0' : 'hielo0');
    else next();
  });
};

/* ===== Nivel 1: barra de progreso como en el resto de niveles ===== */
const _k15Render = render;
render = function () {
  _k15Render();
  if (CAMP.on || G.scene !== 'cave' || !P || !DOOR_X || (G.mode !== 'play' && G.mode !== 'pause' && G.mode !== 'dead' && G.mode !== 'shop')) return;
  const x0 = 300, w = 360, y = 20, tot = DOOR_X, px = x0 + clamp(P.x / tot, 0, 1) * w;
  ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x0 - 6, y - 8, w + 12, 16); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x0, y - 1.5, w, 3);
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(x0, y - 1.5, px - x0, 3); ctx.font = '700 10px Chakra Petch,sans-serif'; ctx.textAlign = 'center';
  for (const c of CHECKS) { const cx = x0 + clamp(c / tot, 0, 1) * w; ctx.fillStyle = G.cp >= c ? '#7bd36b' : 'rgba(255,255,255,.45)'; ctx.fillRect(cx - 1, y - 4, 2, 8); }
  for (const s of SHOPS) { const sxp = x0 + clamp(s / tot, 0, 1) * w; ctx.fillStyle = '#7bd36b'; ctx.fillRect(sxp - 4, y - 5, 8, 10); ctx.fillStyle = '#0a0a0a'; ctx.fillText('$', sxp, y + 3.5); }
  ctx.fillStyle = '#ff5a5a'; ctx.fillText('☠', x0 + w + 2, y + 4);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, y, 4.5, 0, 7); ctx.fill(); ctx.restore();
};

/* ===== Explosión de jefes y subjefes al morir (como la Reina del nivel 1) ===== */
function bossBlastOn(b) { return b && b.key !== 'oneguy' && b.key !== 'empress'; }
function bossBlastR(b) { return 280 + (b.w || 100) * .4; }
function cBossBlast(b) {
  if (!bossBlastOn(b)) return; G.fx.push({ k: 'boom', x: b.x, t: .9, r: bossBlastR(b) }); G.flash = .5;
  if (G.mode !== 'play' || P.hp <= 0 || Math.abs(P.x + 14 - b.x) > bossBlastR(b)) return;
  if (cProtected()) { P.inv = Math.max(P.inv, 1); floatText(P.x, P.y - 40, '¡El círculo resistió la explosión!', '#ffd27a'); SFX.hit(); return; }
  if (P.shieldT > 0 && P.shieldHP > 0) { P.shieldHP = 0; P.shieldT = 0; P.inv = 1; floatText(P.x, P.y - 40, '¡El escudo resistió la explosión!', '#9fd8ff'); SFX.hit(); return; }
  cHurt(Math.round(P.maxhp * .45), b.x, { force: true, still: true });
}
const _k15Die = cBossDie;
cBossDie = function (b) { _k15Die(b); if (bossBlastOn(b)) showMsg('¡Va a explotar! ¡Aléjate!', 2.6); };
const _k15Rm = render;
render = function () {
  _k15Rm();
  const b = CAMP.on && C && C.boss; if (!b || b.st !== 'dying' || b.done || !bossBlastOn(b)) return;
  const R = bossBlastR(b), x1 = sx(b.x - R), x2 = sx(b.x + R), p = .25 + .15 * Math.sin(G.t * 16);
  ctx.save(); ctx.fillStyle = `rgba(255,60,40,${p})`; ctx.fillRect(x1, GY - 6, x2 - x1, 10);
  ctx.strokeStyle = 'rgba(255,90,60,.9)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(x1, GY - 40); ctx.lineTo(x1, GY + 4); ctx.moveTo(x2, GY - 40); ctx.lineTo(x2, GY + 4); ctx.stroke();
  ctx.setLineDash([]); ctx.fillStyle = '#ffd9a0'; ctx.font = '700 34px Pirata One, serif'; ctx.textAlign = 'center'; ctx.fillText('¡Aléjate! ' + Math.max(0, b.t).toFixed(1), W / 2, 120); ctx.restore();
};

/* ===== Mercado: aspecto de puesto de mercado ===== */
(function () {
  const st = document.createElement('style');
  st.textContent = `
html body .panel.mkt{background:linear-gradient(#1f1526,#150f1c);border:2px solid #8a5a2e;border-radius:10px;box-shadow:0 0 0 1px #2a1d12,0 12px 40px #000;padding:0 18px 14px;max-width:min(620px,95%)}
.mkt .mk-awn{height:30px;margin:0 -18px 8px;background:repeating-linear-gradient(90deg,#d86a22 0 26px,#ecdcb8 26px 52px);-webkit-mask:radial-gradient(circle 13px at 13px 100%,transparent 12px,#000 13px) 0 0/26px 100% repeat-x;mask:radial-gradient(circle 13px at 13px 100%,transparent 12px,#000 13px) 0 0/26px 100% repeat-x;border-radius:8px 8px 0 0;position:relative;top:0}
.mkt h2{margin:6px 0 2px;font-size:34px;letter-spacing:1px;text-shadow:0 2px 0 #5a2a0a}

.mkt>p:first-of-type{font-size:13px;color:#b9b0c8;margin:0 0 8px}
.mkt .albst{display:flex;gap:10px;justify-content:center;margin:6px 0 4px}
.mkt .albst>div{flex:1;max-width:190px;background:linear-gradient(#2c2032,#21172a);border:1px solid #6b4a2a;border-radius:8px;padding:6px 10px}
.mkt .albst small{color:#c9b48a}.mkt .albst b{font-size:22px}
.mkt .mk-h{display:flex;align-items:baseline;gap:8px;margin:14px 0 6px!important;padding-bottom:4px;border-bottom:1px solid #3a2a1c;color:#ffb060}
.mkt .mk-h b{font-size:16px;letter-spacing:.5px}
.mkt .albg{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,130px));justify-content:center;gap:8px}
.mkt .albc canvas{width:100%;max-width:130px;height:auto;margin:0 auto}
.mkt .albc{position:relative;background:linear-gradient(#2a1f33,#1d1526);border:1px solid #5a4330;border-radius:8px;transition:transform .12s,border-color .12s}
.mkt .albc:not([disabled]):hover{transform:translateY(-2px);border-color:#ffb060}
.mkt .albc .ic{display:block;font-size:26px;line-height:1.1;margin-bottom:2px}
.mkt .albc small{color:#d8c9a8}
.mkt .albc[data-sp]>small{display:inline-block;margin-top:3px;background:#2a1d12;border:1px solid #6b4a2a;border-radius:10px;padding:1px 8px}
.mkt .row:last-of-type{background:linear-gradient(to bottom,rgba(21,15,28,0),#150f1c 14px)}
@media (max-height:480px){.mkt .mk-awn{height:14px;margin-bottom:0}.mkt h2{font-size:22px;margin:2px 0}.mkt>p:first-of-type{display:none}.mkt .albst>div{padding:2px 8px}.mkt .albst b{font-size:16px}.mkt .mk-h{margin:8px 0 4px!important}}`;
  document.head.appendChild(st);
})();
const _k15Mk = openMarket;
openMarket = function (back, msg) {
  _k15Mk(back, msg);
  const p = document.querySelector('#ui .panel'); if (!p) return; p.classList.add('mkt');
  p.insertAdjacentHTML('afterbegin', '<div class="mk-awn"></div>');
  p.querySelectorAll(':scope>p').forEach(e => { if (e.querySelector(':scope>b') && e.style.textAlign === 'left') e.classList.add('mk-h'); });
  const IC = { ammo: '🔫', rocks: '🪨', torch: '🔥', milk: '🥛', shieldItems: '🛡️' };
  p.querySelectorAll('.albc[data-sp]').forEach(b => b.insertAdjacentHTML('afterbegin', `<span class="ic">${IC[b.dataset.sp] || '📦'}</span>`));
};

/* ===== Cosméticos / Estilo: probador con aspecto de tienda ===== */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.mkt .eqtop{gap:16px;background:linear-gradient(#1b1324,#120c19);border:1px solid #3a2a1c;border-radius:10px;padding:12px;margin:8px 0}
.mkt .eqtop canvas{border:2px solid #d9a35a;border-radius:10px;background:radial-gradient(circle at 50% 35%,#4a3a5c,#1a1222 70%);box-shadow:0 0 0 3px #2a1d12,0 6px 18px #000}
.mkt .cosl{display:grid;grid-template-columns:92px 1fr;align-items:center;gap:6px 10px;flex:1;min-width:260px}
.mkt .cosl small{font-size:11px;line-height:1.2;color:#d8c9a8;margin:0;text-align:right}
.mkt .sws{gap:6px 7px;padding-bottom:8px}
.mkt .sw{width:26px;height:26px;border:2px solid #4a3a2c;transition:transform .1s}
.mkt .sw:hover{transform:scale(1.15)}
.mkt .sw.sel{border-color:#fff;box-shadow:0 0 0 2px #ffb060}
.mkt .sw i{bottom:-9px;background:#2a1d12;border:1px solid #6b4a2a;color:#ffd36a;font-size:9px;padding:0 4px;border-radius:8px}
.mkt .chars .btn{border-radius:8px 8px 0 0}
.mkt .albc .ic{display:block;font-size:26px;line-height:1.1;margin-bottom:2px}
@media (max-width:560px){.mkt .cosl{grid-template-columns:1fr}.mkt .cosl small{text-align:left}}`;
  document.head.appendChild(st);
})();
const _k15Cos = openCosShop;
openCosShop = function (back, msg, who) {
  _k15Cos(back, msg, who);
  const p = document.querySelector('#ui .panel'); if (!p) return; p.classList.add('mkt');
  if (!p.querySelector('.mk-awn')) p.insertAdjacentHTML('afterbegin', '<div class="mk-awn"' + (COS_BUY ? '' : ' style="filter:hue-rotate(250deg)"') + '></div>');
  const IC = { long: '💇', gl: '🕶️', band: '🎀', aura: '✨' };
  p.querySelectorAll('.albc[data-c]').forEach(b => b.insertAdjacentHTML('afterbegin', `<span class="ic">${IC[b.dataset.c] || '🎁'}</span>`));
};

/* ===== Tienda / Puesto / Taller dentro de los niveles: aspecto de puesto ===== */
(function () {
  const st = document.createElement('style');
  st.textContent = `
.mkt.shp .stt{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:4px 0 6px}
.mkt.shp .stt span{background:linear-gradient(#2c2032,#21172a);border:1px solid #6b4a2a;border-radius:14px;padding:3px 10px;font-size:13px;color:#e9dfc8;white-space:nowrap}
.mkt.shp .stt span b{color:#ffd36a}
.mkt.shp .row.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px;margin-top:6px}
.mkt.shp .row.cards:has(.btn:only-child){grid-template-columns:minmax(140px,220px);justify-content:center}
.mkt.shp .cards .btn{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 6px;border-radius:8px;background:linear-gradient(#2a1f33,#1d1526);border:1px solid #5a4330;text-transform:none;letter-spacing:0;font-size:13px;line-height:1.15;transition:transform .12s,border-color .12s}
.mkt.shp .cards .btn:not([disabled]):hover{transform:translateY(-2px);border-color:#ffb060}
.mkt.shp .cards .btn[disabled]{opacity:.42}
.mkt.shp .cards .btn .ic{font-size:24px;line-height:1.1}
.mkt.shp .cards .btn .pr{margin-top:2px;background:#2a1d12;border:1px solid #6b4a2a;border-radius:10px;padding:1px 9px;font-size:12px;color:#ffd36a;font-weight:700}
.mkt.shp .sh-h{margin:10px 0 0;text-align:left;color:#ffb060;font-size:13px;font-weight:700;letter-spacing:.5px;border-bottom:1px solid #3a2a1c;padding-bottom:3px}
.mkt.shp p[style*="font-size:12px"]{color:#a99fb9;margin:8px 0 2px}`;
  document.head.appendChild(st);
})();
function shopSkin() {
  const p = document.querySelector('#ui .panel'); if (!p) return;
  const h = p.querySelector('h2'); if (!h || !['Tienda', 'Puesto de Mando', 'Taller mecánico'].includes(h.textContent.trim()) || !p.querySelector('#s7,#sx') || p.classList.contains('shp')) return;
  p.classList.add('mkt', 'shp'); const t = h.textContent.trim();
  const hue = t === 'Puesto de Mando' ? 'hue-rotate(-18deg) saturate(1.2)' : t === 'Taller mecánico' ? 'hue-rotate(185deg) saturate(.8)' : '';
  p.insertAdjacentHTML('afterbegin', `<div class="mk-awn" style="filter:${hue}"></div>`);
  const info = p.querySelector('h2 + p');
  if (info && /Monedas/.test(info.textContent)) {
    const g = P || {}; const chips = [['🪙', 'Monedas', g.coins], ['❤️', 'Vida', Math.round(g.hp) + '/' + g.maxhp], ['🔫', 'Balas', g.ammo], ['🛡️', 'Armadura', Math.round(g.shield) + '/' + (g.aKind === 'royal' ? 300 : g.aKind === 'stone' ? 25 * (g.stoneN || 0) : 100)], ['🔥', 'Antorchas', g.torch], ['🔰', 'Escudos', g.shieldItems]];
    if (/Leche/.test(info.textContent)) chips.push(['🥛', 'Leche', g.milk]);
    info.outerHTML = '<div class="stt">' + chips.map(c => `<span>${c[0]} ${c[1]} <b>${c[2]}</b></span>`).join('') + '</div>';
  }
  const IC = { s1: '🛡️', s2: '🩹', s3: '🔥', s8: '🔰', s9: '🥛', s4: '🔫', s5: '🔫', s6: '🔫', s10: '🧥', w1: '🔧', w2: '⚙️' };
  p.querySelectorAll('.row').forEach(r => {
    const bs = [...r.querySelectorAll('.btn[id]')].filter(b => IC[b.id]); if (!bs.length) return; r.classList.add('cards');
    const id0 = bs[0].id, hd = /^s[456]$/.test(id0) ? 'Munición' : /^w/.test(id0) && t !== 'Taller mecánico' ? 'Taller' : id0 === 's10' ? 'Capa' : id0 === 's1' ? 'Equipo y suministros' : t === 'Taller mecánico' ? 'Reparaciones' : '';
    if (hd) r.insertAdjacentHTML('beforebegin', `<div class="sh-h">${hd}</div>`);
    bs.forEach(b => { const m = b.textContent.match(/^(.*?)\s*·\s*(\d+)$/); const nm = m ? m[1] : b.textContent, pr = m ? `<span class="pr">🪙 ${m[2]}</span>` : ''; b.innerHTML = `<span class="ic">${IC[b.id]}</span><span>${nm}</span>${pr}`; });
  });
}
const _k15Op = openPanel;
openPanel = function (h) { const r = _k15Op.apply(this, arguments); try { shopSkin(); } catch (e) { } return r; };

/* ===== Surf: la antorcha enciende un imán de luz que atrae enemigos de la zona y objetos hacia el jugador ===== */
const _k15Tz = cTorch;
cTorch = function () {
  const had = P.torch; _k15Tz(); if (had < 1 || !(CAMP.on && C && C.k === 'surf')) return;
  C.magT = 4.5; showMsg('¡Antorcha encendida! Atrae enemigos y objetos hacia ti', 2.2);
};
const _k15Us = cUpdSurf;
cUpdSurf = function (dt) {
  _k15Us(dt);
  const px = P.x + 14, py = P.y + 24, mag = C.magT > 0;
  if (mag) C.magT -= dt;
  for (const it of G.items) {
    /* nada se pierde en el agua: los objetos flotan y vienen hacia ti */
    if (it.y > GY - 6) { it.y = GY - 6; it.vy = 0; it.vx *= .5; it.on = true; }
    const dx = px - it.x, dy = py - it.y, d = Math.hypot(dx, dy), R = mag ? 700 : 240;
    if (d < R && d > 1) { const sp = mag ? 640 : 330; it.x += dx / d * sp * dt; it.y += dy / d * sp * .7 * dt; it.vy = 0; if (mag) it.life = Math.max(it.life, 3); }
    else if (it.life < 2) it.life += dt * .5;
  }
  if (mag) for (const e of G.enemies) {
    if (e.hp <= 0 || e.type === 'kidnap') continue; const dx = px - e.x;
    if (Math.abs(dx) < 720) { e.x += Math.sign(dx) * Math.min(Math.abs(dx), 190 * dt); if (e.type === 'flyer') e.y += ((py - 70) - e.y) * Math.min(1, 1.6 * dt); }
  }
};
const _k15Rz = render;
render = function () {
  _k15Rz();
  if (!(CAMP.on && C && C.k === 'surf' && C.magT > 0)) return;
  const x = sx(P.x + 14), y = P.y + 24, t = C.magT, r = 120 + (4.5 - t) % .9 * 380;
  ctx.save(); const g = ctx.createRadialGradient(x, y, 10, x, y, 150); g.addColorStop(0, 'rgba(255,190,80,.28)'); g.addColorStop(1, 'rgba(255,190,80,0)'); ctx.fillStyle = g; ctx.fillRect(x - 150, y - 150, 300, 300);
  ctx.strokeStyle = `rgba(255,200,100,${Math.max(0, .6 - r / 700)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.restore();
};

/* ===== Tras perder las 3 vidas, el reintento empieza con armadura ===== */
function giveRetryArmor() {
  if (!G.retryArmor) return; G.retryArmor = false;
  if (P.armorOn && P.shield >= 60) return;
  if (!P.armorOn || !(P.shield > 0)) { P.armorOn = true; P.aKind = 'iron'; P.shield = 100; }
  else P.shield = Math.max(P.shield, 100);
  return true;
}
const _k15Op2 = openPanel;
openPanel = function (h) {
  const r = _k15Op2.apply(this, arguments);
  try { if (typeof h === 'string' && h.includes('<h2>Sin vidas</h2>')) setTimeout(() => { const b = document.getElementById('rt'), o = b && b.onclick; if (o && !b._k15) { b._k15 = 1; b.onclick = function () { G.retryArmor = true; return o.apply(this, arguments); }; } }, 0); } catch (e) { }
  return r;
};
const _k15Cs2 = campStart;
campStart = function (id) {
  _k15Cs2(id);
  if (giveRetryArmor()) { const sub = document.querySelector('#ui .panel .row'); if (sub) sub.insertAdjacentHTML('beforebegin', '<p style="color:#8fd4ff"><b>Armadura de reserva:</b> reintentas con armadura, energía llena y suministros mínimos.</p>'); }
};
const _k15Ng = newGame;
newGame = function () { _k15Ng.apply(this, arguments); if (giveRetryArmor()) setTimeout(() => showMsg('Armadura de reserva: reintentas con armadura y suministros', 3.5), 400); };

/* ===== Capa del Guerrero en el surfeo (planea y bloquea como el paraguas) ===== */
const _k15Us2 = cUpdSurf;
cUpdSurf = function (dt) {
  _k15Us2(dt);
  if (capeSurf() && !C.capeHint && C.t > 3.2 && !C.done) { C.capeHint = 1; showMsg('Capa: doble salto y mantén SALTAR para planear · bloquea proyectiles', 4); }
};

/* ===== Mercado: tarjetas de Habilidades y Cosméticos ===== */
(function () {
  const st = document.createElement('style'); st.textContent = `
.mkt .albc.abil{display:flex!important;flex-direction:row!important;grid-column:1/-1;align-items:center;justify-content:flex-start!important;gap:12px;width:100%;text-align:left;padding:10px 12px;background:linear-gradient(120deg,#3a2433,#241730 60%,#1d1526);border:1px solid #8a5a3a;border-radius:10px;position:relative;overflow:hidden}
.mkt .albc.abil.own{border-color:#6fc27a;background:linear-gradient(120deg,#1f3a2a,#1a2a26 60%,#1d1526)}
.mkt .albc.abil.empty{opacity:.72}
.mkt .abil::after{content:"";position:absolute;right:-30px;top:-30px;width:110px;height:110px;border-radius:50%;background:radial-gradient(circle,rgba(255,176,96,.18),rgba(255,176,96,0) 70%);pointer-events:none}
.mkt .albc.abil .ai{flex:0 0 52px;height:52px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:28px;background:radial-gradient(circle at 35% 30%,#7a3a8a,#3a1a4a);border:2px solid #ffb060;box-shadow:0 0 12px rgba(255,150,70,.35)}
.mkt .albc.abil.own .ai{border-color:#6fc27a;box-shadow:0 0 12px rgba(111,194,122,.4)}
.mkt .albc.abil .at{flex:1 1 150px;min-width:150px}
.mkt .albc.abil .at b{display:block;font-size:16px;color:#ffe2b8;margin-bottom:2px}
.mkt .albc.abil .at small{display:block;white-space:normal;color:#d8c9a8;font-size:12px;line-height:1.35}
.mkt .albc.abil .ap{flex:0 0 auto;font-size:12px;font-weight:700;padding:3px 10px;border-radius:12px;background:#2a1d12;border:1px solid #6b4a2a;color:#ffd36a;white-space:nowrap}
.mkt .albc.abil.own .ap{background:#173523;border-color:#4a9a5a;color:#9fe8aa}
.mkt .cosrow{display:flex!important;align-items:center;gap:12px;padding:10px 12px;margin:4px 0!important;background:linear-gradient(120deg,#2a2038,#1d1526);border:1px solid #5a4330;border-radius:10px;text-align:left;flex-wrap:wrap;justify-content:space-between!important}
.mkt .cosrow .cm{flex:1;min-width:150px}
.mkt .cosrow .cm b{display:block;font-size:15px;color:#ffe2b8;margin-bottom:4px}
.mkt .cosrow .cm small{display:block;color:#d8c9a8;font-size:12px;margin-bottom:6px}
.mkt .cosrow .sw{display:flex;gap:6px;align-items:center}
.mkt .cosrow .sw em{display:inline-block;flex:0 0 20px;width:20px;height:20px;font-style:normal;border-radius:50%;border:2px solid rgba(255,255,255,.55);box-shadow:0 1px 4px rgba(0,0,0,.5)}
.mkt .cosrow .sw span{display:inline;font-size:18px;margin-left:4px}
.mkt .cosrow .btn{flex:0 0 auto;margin:0}
@media (max-width:480px){.mkt .abil{flex-wrap:wrap}.mkt .albc.abil .ap{margin-left:64px}}`;
  document.head.appendChild(st);
})();
const _k15Mk2 = openMarket;
openMarket = function (back, msg) {
  _k15Mk2(back, msg);
  try {
    const p = document.querySelector('#ui .panel'); if (!p || !p.classList.contains('mkt')) return;
    const b = p.querySelector('.albc[data-ab="posesion"]');
    if (b) {
      const own = !!CAMP.cos.own.posesion, isP2 = CAMP.char === 'p2', g = CAMP.gear || {}, can = isP2 && !own && ((g.coins || 0) >= 35 * ARC_RATE || CAMP.dia >= 35);
      const badge = own ? '✔ Comprada' : !isP2 ? 'Solo Explorador' : '🔒 35 ◆ · ' + 35 * ARC_RATE + ' 🪙';
      b.classList.add('abil'); b.classList.toggle('own', own);
      b.innerHTML = `<span class="ai">👑</span><span class="at"><b>Posesión de la Reina</b><small>${own ? 'Pulsa B (o el botón Posesión) con la energía llena: 5 s con los poderes de la Reina.' : !isP2 ? 'Cambia al Explorador Ágil en Equipamiento para usarla.' : '5 segundos con los poderes de la Reina: espada de rayos y daño en área. Se carga con la energía.'}</small></span><span class="ap">${badge}</span>`;
    }
    const mc = p.querySelector('#mkc'); const row = mc && mc.closest('.row');
    if (row && !row.classList.contains('cosrow')) {
      row.classList.add('cosrow');
      row.insertAdjacentHTML('afterbegin', '<div class="cm"><b>Estilo y accesorios</b><small>Colores, sombreros y detalles para tu personaje.</small><div class="sw"><em style="background:#ff8a2b"></em><em style="background:#4fc3f7"></em><em style="background:#8bff3a"></em><em style="background:#c47aff"></em><em style="background:#ffe85a"></em><span>🎩</span><span>🕶️</span></div></div>');
    }
  } catch (e) { }
};

/* ===== Mercado: Armadura Imperial (la más fuerte del juego, 250 ◆) ===== */
(function () {
  const st = document.createElement('style'); st.textContent = `
.mkt .royal{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;text-align:left;cursor:pointer;padding:12px;margin:2px 0 4px;border-radius:12px;color:#fff;font:inherit;
 background:linear-gradient(115deg,#0f0809 0%,#2a0f12 45%,#3a1810 70%,#1a0d08 100%);border:2px solid #e3ac24;position:relative;overflow:hidden;box-shadow:0 0 18px rgba(227,172,36,.28),inset 0 0 22px rgba(160,20,20,.28)}
.mkt .royal::before{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,225,140,.22) 50%,transparent 65%);transform:translateX(-120%);animation:rsh 3.6s ease-in-out infinite;pointer-events:none}
@keyframes rsh{0%,55%{transform:translateX(-120%)}100%{transform:translateX(120%)}}
.mkt .royal:hover{border-color:#ffe08a;box-shadow:0 0 26px rgba(255,200,70,.45),inset 0 0 22px rgba(160,20,20,.3)}
.mkt .royal.own{border-color:#6fc27a}
.mkt .royal canvas{flex:0 0 112px;width:112px;height:auto;border-radius:10px;background:radial-gradient(circle at 50% 40%,#3a1a14,#120a0c);border:1px solid #6b4a1a}
.mkt .royal .rt{flex:1 1 150px;min-width:0}
.mkt .royal .rt b{display:block;font-size:18px;color:#ffd36a;letter-spacing:.5px;text-shadow:0 0 10px rgba(255,170,40,.5);margin-bottom:2px}
.mkt .royal .rt em{display:inline-block;font-style:normal;font-size:10px;letter-spacing:1.2px;text-transform:uppercase;font-weight:700;color:#ff6a4a;border:1px solid #a3261c;border-radius:8px;padding:0 6px;margin-bottom:5px}
.mkt .royal .rt small{display:block;color:#e4d3b0;font-size:12px;line-height:1.35;white-space:normal}
.mkt .royal .rs{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.mkt .royal .rs span{font-size:11px;font-weight:700;color:#ffe08a;background:rgba(227,172,36,.12);border:1px solid rgba(227,172,36,.45);border-radius:9px;padding:1px 8px}
.mkt .royal .rp{flex:0 0 auto;align-self:center;text-align:center;font-weight:700;color:#ffd36a;background:#2a1608;border:1px solid #a87a22;border-radius:12px;padding:5px 10px;font-size:13px;line-height:1.25}
.mkt .royal .rp small{display:block;font-size:10px;color:#c9b48a;font-weight:400}
.mkt .royal.own .rp{color:#9fe8aa;background:#173523;border-color:#4a9a5a}
@media (max-width:480px){.mkt .royal{flex-wrap:wrap}.mkt .royal canvas{flex-basis:96px;width:96px}.mkt .royal .rp{margin-left:auto}}`;
  document.head.appendChild(st);
})();
const _k15Mk3 = openMarket;
openMarket = function (back, msg) {
  _k15Mk3(back, msg);
  try {
    const p = document.querySelector('#ui .panel'); if (!p || !p.classList.contains('mkt') || p.querySelector('.royal')) return;
    const g = CAMP.gear, own = !!g.royal, A = ARMS.find(a => a.id === 'royal'), pr = 250;
    const hd = [...p.querySelectorAll(':scope>p.mk-h')].find(e => /Espadas/.test(e.textContent)); if (!hd) return;
    hd.insertAdjacentHTML('beforebegin', `<p class="mk-h" style="text-align:left;margin:10px 0 2px;color:#ffb060"><b>Armadura legendaria</b> <small style="color:#9a93ab">(la más fuerte del juego)</small></p>
      <button class="royal ${own ? 'own' : ''}" id="mkr"><canvas width="120" height="84"></canvas><span class="rt"><em>Legendaria</em><b>Armadura Imperial</b><small>Oro, rojo y negro. Soporta incluso la dificultad extrema: casi imposible de romper.</small><span class="rs"><span>🛡 Escudo 300</span><span>−50% daño</span><span>Recupera 60%</span></span></span><span class="rp">${own ? '✔ Tuya<small>Equípala en Equipamiento</small>' : pr + ' ◆<small>o ' + pr * ARC_RATE + ' 🪙</small>'}</span></button>`);
    const b = p.querySelector('#mkr'); armDraw(b.querySelector('canvas'), A, false);
    b.onclick = () => { if (g.royal) { CAMP.armorSel = 'royal'; campSave(); openMarket(back, 'Armadura Imperial equipada.'); return; } mkSwordModal({ id: 'royal', n: 'Armadura Imperial', price: pr, arm: 1 }, back); };
  } catch (e) { console.warn(e); }
};

/* ===== The One Guy: alas de fuego al levitar ===== */
const OG_WL = [190, 222, 210, 180, 146, 108];
function ogWings(b, al) {
  const t = G.t, ph2 = b.phase === 2, o = b.wg, x = sx(b.x), y = GY - b.yo, d = b.dir, SC = b.h / 150;
  const flap = Math.sin(t * (ph2 ? 17 : 13)) * .3 * Math.min(1, o * 1.4);
  ctx.save(); ctx.translate(x, y); ctx.scale(SC, SC); ctx.globalAlpha = al * Math.min(1, o * 2.2); ctx.lineJoin = 'round';
  for (const s of [-1, 1]) {
    ctx.save(); ctx.translate(s * 12, -112); ctx.scale(s, 1);
    const rot = (-.15 - .55 * (1 - o)) + flap * (s === d ? 1 : 1);
    ctx.shadowColor = ph2 ? '#ffb02a' : '#ff3a1a'; ctx.shadowBlur = 14;
    for (let i = OG_WL.length - 1; i >= 0; i--) {
      const a = rot + .42 - i * .3 + (1 - o) * i * .22, L = OG_WL[i] * (.55 + .45 * o), w = 28 - i * 2.2, ca = Math.cos(a), sa = Math.sin(a);
      const gr = ctx.createLinearGradient(0, 0, ca * L, sa * L); gr.addColorStop(0, '#15101c'); gr.addColorStop(.62, '#4a1218'); gr.addColorStop(1, ph2 ? '#ffb02a' : '#ff4a1a');
      ctx.fillStyle = gr; ctx.strokeStyle = ph2 ? '#ffd36a' : '#e0402a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(ca * L * .5 - sa * w, sa * L * .5 + ca * w, ca * L, sa * L); ctx.quadraticCurveTo(ca * L * .5 + sa * w * .5, sa * L * .5 - ca * w * .5, 0, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.shadowBlur = 0; ctx.strokeStyle = '#2a1a22'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(44, -58 * o + rot * 34, 102 * Math.cos(rot - .5), 102 * Math.sin(rot - .5) - 24); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
const _k15Og = cDrawOneGuy;
cDrawOneGuy = function (b) {
  if (!b.alive && b.st !== 'dying') return _k15Og(b);
  const air = b.yo > 6 || b.st === 'enter', pose = b.st === 'tele' && ['leap', 'thunder', 'echo', 'gaze'].includes(b.atk);
  const tg = air ? 1 : pose ? .55 : 0; b.wg = (b.wg || 0) + (tg - (b.wg || 0)) * (tg > (b.wg || 0) ? .2 : .12);
  if (air && !b.wasAir && b.st !== 'enter') { G.fx.push({ k: 'shock', x: b.x, t: .4, r: 120 }); try { SFX.roar && SFX.roar(); } catch (e) { } }
  b.wasAir = air;
  let al = 1; if (b.visT > 0) al = (b.reveal > 0 || b.flash > 0) ? .6 : .08;
  if (b.wg > .02) {
    if (air && b.yo > 10) { const sh = Math.max(.25, 1 - b.yo / 260); ctx.save(); ctx.globalAlpha = .35 * al * sh; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(sx(b.x), GY + 3, 34 * sh, 6 * sh, 0, 0, 7); ctx.fill(); ctx.restore(); }
    b.em = b.em || [];
    if (air && Math.random() < .55) b.em.push({ x: b.x + (Math.random() - .5) * 90, y: GY - b.yo - 70 - Math.random() * 50, vx: (Math.random() - .5) * 30, vy: 20 + Math.random() * 40, l: 1 });
    ctx.save(); for (let i = b.em.length - 1; i >= 0; i--) { const e = b.em[i]; e.x += e.vx * .016; e.y += e.vy * .016; e.l -= .02; if (e.l <= 0) { b.em.splice(i, 1); continue; } ctx.globalAlpha = e.l * al; ctx.fillStyle = e.l > .5 ? '#ffd36a' : '#ff5a1a'; ctx.beginPath(); ctx.arc(sx(e.x), e.y, 2 + e.l * 2, 0, 7); ctx.fill(); } ctx.restore();
    ogWings(b, al);
  } else if (b.em && b.em.length) b.em.length = 0;
  if (b.after && b.after.length && b.alive) {
    const sv = { x: b.x, d: b.dir, st: b.st, fl: b.flash, g: C.ghosts, wg: b.wg };
    for (const a of b.after) {
      ctx.save(); ctx.globalAlpha = .3 * a.l; b.x = a.x; b.dir = a.d; b.st = 'rest'; b.flash = 0; C.ghosts = [];
      try { _k15Og(b); } catch (e) { } ctx.restore();
    }
    b.x = sv.x; b.dir = sv.d; b.st = sv.st; b.flash = sv.fl; C.ghosts = sv.g;
  }
  return _k15Og(b);
};

const I18N_EN = {
  "Golpe fuerte": "Heavy strike",
  "Paraguas planeador": "Gliding umbrella",
  "Pulsa ATACAR dos veces seguidas → salta y golpea el suelo (daño en área).": "Press ATTACK twice in a row → jump and slam the ground (area damage).",
  "Doble salto + mantén SALTAR → planeas y bloqueas proyectiles.": "Double jump + hold JUMP → glide and block projectiles.",
  "TÉCNICA: GOLPE FUERTE. Pulsa ATACAR (J / Z) dos veces seguidas: el Guerrero salta y se estrella contra el suelo con un golpe en área que daña y repele a los enemigos cercanos.": "TECHNIQUE: HEAVY STRIKE. Press ATTACK (J / Z) twice in a row: the Warrior jumps and slams into the ground with an area blow that damages and knocks back nearby enemies.",
  "Ideal para romper formaciones y limpiar oleadas. No planea: cae rápido y pega fuerte.": "Great for breaking formations and clearing waves. Can't glide: falls fast and hits hard.",
  "TÉCNICA: PARAGUAS PLANEADOR. En el aire haz un doble salto y mantén SALTAR (W / Espacio): abre el paraguas, planea con calma y bloquea proyectiles ligeros que vengan de frente.": "TECHNIQUE: GLIDING UMBRELLA. In the air, double jump and hold JUMP (W / Space): opens the umbrella, glides calmly and blocks light projectiles coming from the front.",
  "Ideal para cruzar abismos y esquivar. No tiene golpe fuerte: ataca con el golpe normal.": "Great for crossing chasms and dodging. No heavy strike: attacks with the normal hit.",

  "! (con 15 balas)": "! (with 15 bullets)",
  "! (con 20 balas)": "! (with 20 bullets)",
  "% de daño": "% damage",
  "% de daño)": "% damage)",
  "(casi nunca).": "(almost never).",
  "(elige una)": "(pick one)",
  "(vas en": "(you're in",
  "+1000 monedas": "+1000 coins",
  "+batería": "+battery",
  "+gema de lava": "+lava gem",
  "+pieza de armadura de hielo": "+ice armor piece",
  ", bloqueado": ", locked",
  ", completado": ", completed",
  ", nivel actual": ", current level",
  "/3 piezas · −": "/3 pieces · −",
  "/4 piezas · −": "/4 pieces · −",
  "AIRE": "AIR",
  "ARMA": "WEAPON",
  "AUTO": "AUTO",
  "Abajo / nadar": "Down / swim",
  "Acechafollaje": "Foliage Stalker",
  "Aceptar": "Accept",
  "Acto I": "Act I",
  "Acto II · Ruta A · Mundo de hielo": "Act II · Route A · Ice world",
  "Acto II · Ruta B · Desierto subterráneo": "Act II · Route B · Underground desert",
  "Acto III · Las puertas de la superficie": "Act III · The surface gates",
  "Acto IV · Bioma volcánico": "Act IV · Volcanic biome",
  "Acto IV · Selva táctica": "Act IV · Tactical jungle",
  "Acto V · La Emperatriz Arácnida": "Act V · The Arachnid Empress",
  "Agradecimientos especiales a todos los jugadores": "Special thanks to all the players",
  "Aguijón Tóxico": "Toxic Stinger",
  "Ajusta el juego a tu gusto": "Adjust the game to your liking",
  "Ajustes guardados en la cueva.": "Settings saved in the cave.",
  "Al final te esperan 4 subjefes encadenados. Cada uno suelta una pieza de armadura de piedra. Si la armadura llega a 0, deja de haber materiales de reparación hasta pasar por un taller.": "At the end, 4 chained sub-bosses await. Each one drops a piece of stone armor. If the armor reaches 0, no repair materials drop until you visit a workshop.",
  "Al salir de la cueva, los dos amigos descubren un tesoro oculto. En ese instante una vibración sísmica rompe el suelo: la cueva principal sufre un cataclísmico derrumbe que fractura el terreno.": "As they leave the cave, the two friends discover a hidden treasure. At that instant a seismic tremor breaks the ground: the main cave suffers a cataclysmic collapse that fractures the terrain.",
  "Almanaque de arañas": "Spider almanac",
  "Almanaque de armas": "Weapons almanac",
  "Alt": "Alt",
  "Ambos amigos se reencuentran y regresan a su ciudad.": "Both friends are reunited and return to their city.",
  "Antes de entrar puedes comprar la Capa de Lava: da inmunidad al hielo y se alimenta con Gemas de Lava repartidas por el camino. Las ventiscas reducen su energía a la mitad.": "Before entering you can buy the Lava Cape: it grants immunity to ice and feeds on Lava Gems scattered along the way. Blizzards cut its energy in half.",
  "Antorcha": "Torch",
  "Antorcha encendida: las telarañas heladas arden": "Lit torch: frozen webs burn",
  "Antorchas": "Torches",
  "Aracnopedia": "Aracnopedia",
  "Araña Azul soldado": "Blue Soldier Spider",
  "Araña Celeste": "Sky Spider",
  "Araña Criogénica Volcánica": "Volcanic Cryogenic Spider",
  "Araña Reina": "Queen Spider",
  "Araña Reina de Nieve": "Snow Queen Spider",
  "Araña Verde blindada": "Armored Green Spider",
  "Araña camuflada": "Camouflaged Spider",
  "Araña de Arena": "Sand Spider",
  "Araña de Magma": "Magma Spider",
  "Araña de Piedra Invisible": "Invisible Stone Spider",
  "Araña de Roca": "Rock Spider",
  "Araña de las nieves": "Snow Spider",
  "Araña de ácido": "Acid Spider",
  "Araña gigante sopladora": "Giant Blower Spider",
  "Araña raptora": "Kidnapper Spider",
  "Araña voladora": "Flying Spider",
  "Arañas conocidas": "Known spiders",
  "Arcade": "Arcade",
  "Arma base": "Base weapon",
  "Arma de fuego": "Firearm",
  "Arma:": "Weapon:",
  "Armadura": "Armor",
  "Armadura de Hierro": "Iron Armor",
  "Armadura de Piedra": "Stone Armor",
  "Armadura de hielo": "Ice armor",
  "Armadura de hierro": "Iron armor",
  "Armadura de piedra": "Stone armor",
  "Armadura rota: ya no caen materiales. Repárala en un taller": "Armor broken: no more materials drop. Repair it at a workshop",
  "Armadura:": "Armor:",
  "Armaduras": "Armors",
  "Armas fuertes (lava, espada de fuego). Esquiva sus piedras saltando.": "Strong weapons (lava, fire sword). Dodge its rocks by jumping.",
  "Armas y arsenal": "Weapons and arsenal",
  "Arte, animación y sonido sintetizado": "Art, animation and synthesized sound",
  "Ataca con sus patas": "Attacks with its legs",
  "Atacar": "Attack",
  "Atrapado: antorcha (F) o pulsa rápido": "Stuck: torch (F) or mash the button",
  "Atrapado: quema la telaraña con la antorcha (F) o pulsa rápido": "Stuck: burn the web with the torch (F) or mash the button",
  "Aura dorada": "Golden aura",
  "Avanza hasta el final del recorrido": "Reach the end of the course",
  "Azul": "Blue",
  "Aún no hay partida guardada. ¡Estrena la cueva con Nueva aventura!": "No saved game yet. Start the cave with New adventure!",
  "Aún sin partida ·": "No game yet ·",
  "Baja del techo por un hilo": "Drops from the ceiling on a thread",
  "Bala de piedra con más daño por disparo": "Stone bullet with more damage per shot",
  "Balas": "Bullets",
  "Barrio antiguo: arañas de la Cueva y de Capital Imperio": "Old quarter: spiders from the Cave and Imperial Capital",
  "Barrio verde: arañas camufladas, escucha sus pisadas": "Green quarter: camouflaged spiders, listen for their footsteps",
  "Barrio volcánico: arañas de lava, piedra y ácido": "Volcanic quarter: lava, stone and acid spiders",
  "Blanco": "White",
  "Borrar": "Delete",
  "Bosque Alegre": "Happy Forest",
  "Bosque Alegre (defensa)": "Happy Forest (defense)",
  "Botas": "Boots",
  "Brasera": "Brazier",
  "Bufanda y cinta": "Scarf and headband",
  "Cada uno tiene una pasiva distinta. Tu elección decide con quién empiezas: el Guerrero parte al Mundo de hielo y el Explorador a la Capital Imperio. Luego cada nivel lo juega su personaje canon.": "Each has a different passive. Your choice decides who you start with: the Warrior heads to the Ice World and the Explorer to the Imperial Capital. After that each level is played by its canon character.",
  "Desciendes a las profundidades áridas y conservas el equipo que reuniste en las Galerías de Arena.": "You descend into the arid depths with the gear you gathered in the Sand Galleries.",
  "Cambia a la escopeta (R o rueda) y corta los hilos": "Switch to the shotgun (R or wheel) and cut the threads",
  "Cambia de arma con R o la rueda del ratón.": "Switch weapons with R or the mouse wheel.",
  "Cambiar arma": "Switch weapon",
  "Cambio cancelado.": "Change canceled.",
  "Camina en grupos pequeños": "Walks in small groups",
  "Camiseta": "Shirt",
  "Campaña completa": "Campaign complete",
  "Campaña completada ·": "Campaign completed ·",
  "Camuflaje Térmico": "Thermal Camouflage",
  "Camuflaje térmico: es casi invisible": "Thermal camouflage: almost invisible",
  "Capa -50%": "Cape -50%",
  "Caparazón Acorazado (solo la cola es vulnerable)": "Armored Shell (only the tail is vulnerable)",
  "Caparazón Impenetrable": "Impenetrable Shell",
  "Caparazón blindado: solo la cola es vulnerable": "Armored shell: only the tail is vulnerable",
  "Capital Imperio": "Imperial Capital",
  "Caqui": "Khaki",
  "Casco": "Helmet",
  "Castaño": "Brown",
  "Cañón Corrosivo": "Corrosive Cannon",
  "Centinela de Arena": "Sand Sentinel",
  "Cinta": "Headband",
  "Ciudad del Fin": "City of the End",
  "Ciudad del Fin (último tramo)": "City of the End (final stretch)",
  "Ciudad del Fin · Extremo": "City of the End · Extreme",
  "Ciudad del Fin: un solo camino hasta la torre. Arañas del frío de Ghost Winter": "City of the End: a single road to the tower. Cold spiders from Ghost Winter",
  "Cofre de Capital Imperio": "Imperial Capital chest",
  "Colmillos Veloces": "Swift Fangs",
  "Combate con arañas · tienda al final, antes del siguiente jefe": "Spider combat · shop at the end, before the next boss",
  "Combo descendente: al dar dos golpes seguidos con el ataque cuerpo a cuerpo salta y pica contra el suelo, con daño en área que repele a los enemigos.": "Downward combo: after two melee hits in a row it jumps and stabs the ground, with area damage that pushes enemies back.",
  "Combustión directa. Ideal para romper formaciones y limpiar oleadas.": "Direct combustion. Ideal for breaking formations and clearing waves.",
  "Comenzar": "Start",
  "Configuración": "Settings",
  "Congela 3 s a todos los alcanzados": "Freezes everyone hit for 3 s",
  "Congelamiento en área": "Area freeze",
  "Cono de corto alcance": "Short-range cone",
  "Cono de escarcha": "Frost cone",
  "Consejo:": "Tip:",
  "Continuar": "Continue",
  "Continuar aventura": "Continue adventure",
  "Continuar la aventura": "Continue the adventure",
  "Control": "Control",
  "Controles": "Controls",
  "Coraza Carmesí": "Crimson Carapace",
  "Coraza Frontal": "Front Carapace",
  "Coraza Venenosa": "Venomous Carapace",
  "Corredora de Dunas": "Dune Runner",
  "Correr": "Run",
  "Corrientes de viento que te empujan a los precipicios": "Wind currents push you toward the cliffs",
  "Corrosiva": "Corrosive",
  "Corta con su Espada de Fuego (quema)": "Cuts with its Fire Sword (burns)",
  "Corta el hilo con la Escopeta de Diamante antes de que llegue al suelo.": "Cut the thread with the Diamond Shotgun before it reaches the ground.",
  "Corta los hilos de las secuestradoras": "Cut the kidnappers' threads",
  "Cosméticos": "Cosmetics",
  "Crea cráteres de lava en el suelo": "Creates lava craters on the ground",
  "Criogénica Volcánica": "Volcanic Cryogenic",
  "Créditos": "Credits",
  "Cría de la Cueva": "Cave Hatchling",
  "Cuando brille su mirada, da la espalda o usa el escudo. Evita los cráteres.": "When its gaze glows, turn your back or use the shield. Avoid the craters.",
  "Cuartel": "Barracks",
  "Cuerpo a cuerpo": "Melee",
  "Cúpulas, puentes de piedra y calles andinas sumergidas en ríos de magma. Obtienes la Tabla de Surf de Lava.": "Domes, stone bridges and Andean streets submerged in rivers of magma. You get the Lava Surfboard.",
  "DAÑO": "DAMAGE",
  "DE LA REINA": "OF THE QUEEN",
  "DIAMANTES": "DIAMONDS",
  "Daño alto": "High damage",
  "Daño extra al impactar": "Extra damage on impact",
  "Daño recibido": "Damage taken",
  "Debilidad:": "Weakness:",
  "Decisión sabia. La reina guarda tu partida bajo llave.": "Wise decision. The queen keeps your game under lock and key.",
  "Defiende a la chica": "Defend the girl",
  "Derecha": "Right",
  "Derrota a la Araña Celeste": "Defeat the Sky Spider",
  "Derrota a la Araña Criogénica": "Defeat the Cryogenic Spider",
  "Derrota a la Araña de Piedra": "Defeat the Stone Spider",
  "Derrotar arañas da piezas de Armadura de Hielo: con las tres puestas ya no resbalas. Las arañas verdes dejan Tarros de Leche contra su veneno.": "Defeating spiders drops Ice Armor pieces: with all three on you no longer slip. Green spiders drop Milk Jars against their venom.",
  "Desciende": "Descends",
  "Despliega el paraguas (Explorador) o golpéala (Guerrero) para que te suelte.": "Open the umbrella (Explorer) or hit it (Warrior) to make it let go.",
  "Despliegue de paraguas: con el doble salto planea grandes distancias y bloquea proyectiles ligeros de frente.": "Umbrella deploy: with the double jump you glide long distances and block light projectiles from the front.",
  "Diamantes": "Diamonds",
  "Dificultad": "Difficulty",
  "Difícil": "Hard",
  "Diseño de juego y narrativa": "Game design and narrative",
  "Dispara brasas a media distancia": "Shoots embers at medium range",
  "Disparar": "Shoot",
  "Disparo en abanico": "Fan-shaped shot",
  "Disparo en arco": "Arc shot",
  "Disparo en parábola": "Parabolic shot",
  "Disparo recto de largo alcance": "Straight long-range shot",
  "Dispárale antes de que llegue. Si no alcanza el salto, cae al vacío.": "Shoot it before it arrives. If its jump falls short, it falls into the void.",
  "Dispárale la Pistola de Ácido: revela su silueta verde durante 4 s. Escucha sus pisadas.": "Shoot it with the Acid Pistol: it reveals its green silhouette for 4 s. Listen for its footsteps.",
  "Doble descarga de proyectiles de nieve": "Double volley of snow projectiles",
  "Doble resistencia": "Double resistance",
  "Dorado": "Gold",
  "Dos amigos sobrevivieron juntos, aprendiendo a pelear y a esconderse.": "Two friends survived together, learning to fight and to hide.",
  "Duelista de Brasa": "Ember Duelist",
  "E.": "E.",
  "ESCUDO": "SHIELD",
  "El Explorador Ágil": "The Agile Explorer",
  "El Guerrero Ofensivo": "The Offensive Warrior",
  "El Guerrero encadena un combo descendente": "The Warrior chains a downward combo",
  "El Mundo de las Arañas": "The World of Spiders",
  "El arma cuerpo a cuerpo definitiva.": "The ultimate melee weapon.",
  "El camino se abre... encuentra a tu amigo": "The way opens... find your friend",
  "El derrumbe": "The collapse",
  "El derrumbe los separa. Uno es expulsado a la superficie helada; el otro cae al vacío, a las profundidades del subsuelo.": "The collapse separates them. One is thrown to the frozen surface; the other falls into the void, to the depths below.",
  "El enfrentamiento definitivo en la metrópolis arácnida. Tu amigo está retenido en la torre central.": "The final showdown in the arachnid metropolis. Your friend is held in the central tower.",
  "El escudo absorbe la explosión": "The shield absorbs the explosion",
  "El suelo helado casi no tiene fricción: calcula la inercia al frenar y al saltar. Las telarañas heladas te atrapan si no llevas la antorcha encendida (F).": "The frozen ground has almost no friction: judge your inertia when braking and jumping. Frozen webs trap you if you don't carry the torch lit (F).",
  "Elige a tu protagonista": "Choose your protagonist",
  "Elige qué quieres hacer": "Choose what you want to do",
  "Elige una opción, humano. La reina no tiene todo el día.": "Pick an option, human. The queen doesn't have all day.",
  "Elimina primero a las invocadas.": "Eliminate the summoned ones first.",
  "Embestida": "Charge",
  "Embestida frontal": "Frontal charge",
  "Embestidas muy rápidas": "Very fast charges",
  "Embestidas y gritos": "Charges and screams",
  "Embestidas y saltos": "Charges and jumps",
  "Embestidas, saltos y ácido": "Charges, jumps and acid",
  "Emperatriz Arácnida": "Arachnid Empress",
  "Emperatriz Arácnida Multielemental": "Multi-element Arachnid Empress",
  "Empezar": "Start",
  "Empezar de nuevo": "Start over",
  "Empieza desde la cueva": "Start from the cave",
  "Empieza desde la cueva (borra el avance)": "Start from the cave (erases progress)",
  "En esta ciudad imperio subterránea mandan las castas arácnidas. Las Arañas de Arena son rápidas y letales: usa el Puesto de Mando y busca un arma.": "In this underground empire city the arachnid castes rule. Sand Spiders are fast and deadly: use the Command Post and look for a weapon.",
  "Energía": "Energy",
  "Equipamiento": "Equipment",
  "Es lenta: aguanta en el suelo y ataca desde distancia.": "It's slow: hold your ground and attack from a distance.",
  "Escape": "Escape",
  "Escopeta de": "Shotgun of",
  "Escopeta de Diamante (esquirlas)": "Diamond Shotgun (shards)",
  "Escopeta de Nieve": "Snow Shotgun",
  "Escopeta de Nieve (ventisca)": "Snow Shotgun (blizzard)",
  "Escopeta de diamante": "Diamond shotgun",
  "Escudo": "Shield",
  "Escudo activo": "Shield active",
  "Escudo de Brasa": "Ember Shield",
  "Escudo de Obsidiana": "Obsidian Shield",
  "Escudo de Quitina": "Chitin Shield",
  "Escudo de Roca": "Rock Shield",
  "Escudo de obsidiana al frente y coraza carmesí": "Obsidian shield in front and crimson carapace",
  "Escudo:": "Shield:",
  "Escudos": "Shields",
  "Escupe nieve que ciega y ralentiza": "Spits snow that blinds and slows",
  "Escupe telaraña de lejos": "Spits web from afar",
  "Escupe ácido": "Spits acid",
  "Escupe ácido en ráfaga": "Spits acid in bursts",
  "Escupe ácido que envenena": "Spits acid that poisons",
  "Escupehilos": "Thread Spitter",
  "Escupidora de Casta": "Caste Spitter",
  "Espacio": "Space",
  "Espada": "Sword",
  "Espada de Fuego": "Fire Sword",
  "Espada de Fuego (fase 2)": "Fire Sword (phase 2)",
  "Espada de Fuego y Piedra inquebrantable: tu armadura de piedra ya no se rompe": "Fire Sword and unbreakable Stone: your stone armor no longer breaks",
  "Espadachín arácnido": "Arachnid swordsman",
  "Esquirlas de cristal": "Crystal shards",
  "Esquiva la embestida saltando; usa la escopeta de diamante cuando recuperes la distancia.": "Dodge the charge by jumping; use the diamond shotgun when you regain distance.",
  "Estilo": "Style",
  "Estilo (cosméticos)": "Style (cosmetics)",
  "Extrema": "Extreme",
  "Extremidades": "Limbs",
  "Falló. Las arañas mutaron, se organizaron y el mundo cayó.": "It failed. The spiders mutated, organized themselves and the world fell.",
  "Fase 1: caparazón impenetrable, solo la cola es vulnerable": "Phase 1: impenetrable shell, only the tail is vulnerable",
  "Fase 2: modo esfera, rueda a gran velocidad; si te atrapa, combo aéreo mortal": "Phase 2: sphere mode, rolls at great speed; if it catches you, deadly aerial combo",
  "Fin": "End",
  "Frena grupos y gana tiempo para recargar o retirarte.": "Slows groups and buys time to reload or retreat.",
  "Frágil: un par de golpes bastan. No te quedes quieto cerca.": "Fragile: a couple of hits is enough. Don't stand still near it.",
  "Fuego": "Fire",
  "Fuelle Glacial": "Glacial Bellows",
  "GANADOS": "EARNED",
  "Gafas": "Glasses",
  "Garras Elevadoras": "Lifting Claws",
  "Garras de Obsidiana": "Obsidian Claws",
  "Garras reforzadas": "Reinforced claws",
  "General Acorazado": "Armored General",
  "Ghost Winter": "Ghost Winter",
  "Antesala de la Cueva": "Cave Antechamber",
  "Acto I · Prólogo": "Act I · Prologue",
  "Antes de descender a la guarida de la Reina, recorres las galerías exteriores de la cueva. Las telarañas marcan el camino y las primeras arañas vigilan cada rincón.": "Before descending to the Queen's lair, you walk the outer galleries of the cave. Webs mark the way and the first spiders watch every corner.",
  "Aquí aún no hay jefes: es un recorrido continuo para practicar lo que aprendiste en el prólogo y conocer a las arañas pequeñas, comunes y soldado.": "There are no bosses here yet: it is one continuous run to practice what you learned in the prologue and meet the small, common and soldier spiders.",
  "Al final te espera la entrada a La Cueva de la Reina.": "At the end, the entrance to the Queen's Cave awaits you.",
  "Antesala de la Cueva: sigue el rastro de telarañas": "Cave Antechamber: follow the trail of webs",
  "Entrar a La Cueva de la Reina": "Enter the Queen's Cave",
  "Dejas atrás la ladera y llegas al corazón del páramo glaciar, donde las ventiscas son más crueles y las arañas, más numerosas.": "You leave the slope behind and reach the heart of the glacial wasteland, where the blizzards are crueler and the spiders more numerous.",
  "Dejas la senda y entras al corazón del Bosque Alegre, la selva táctica donde los insectos dominan el terreno. Tu compañero sigue cautivo.": "You leave the path and enter the heart of the Happy Forest, the tactical jungle where insects rule the terrain. Your companion is still captive.",
  "Puentes de Magma": "Magma Bridges",
  "Arrabales del Fin": "Outskirts of the End",
  "Acto IV · Bioma volcánico · Prólogo": "Act IV · Volcanic biome · Prologue",
  "Acto V · La Emperatriz Arácnida · Prólogo": "Act V · The Arachnid Empress · Prologue",
  "Cúpulas, puentes de piedra y calles andinas sumergidas en ríos de magma: el bioma volcánico del Reino del Fin.": "Domes, stone bridges and Andean streets submerged in rivers of magma: the volcanic biome of the End Realm.",
  "Aquí aún no hay jefes: cruza los puentes y aprende a pelear contra las arañas de lava. Su veneno y sus llamas castigan al que se queda quieto; la Pistola de ácido te sirve para rociarlas a distancia.": "There are no bosses here yet: cross the bridges and learn to fight the lava spiders. Their venom and flames punish anyone who stands still; the Acid Pistol lets you spray them from a distance.",
  "Más adelante tendrás que surfear por los ríos de magma: este tramo es para entrar en calor.": "Later you will have to surf the magma rivers: this stretch is a warm-up.",
  "Los arrabales de la metrópolis arácnida: el último descanso antes de la torre de la Emperatriz.": "The outskirts of the arachnid metropolis: the last rest before the Empress's tower.",
  "Aquí aún no hay jefes: calles tomadas por arañas de todos los mundos. Usa todo lo que aprendiste, repón suministros en la tienda y prepárate para el camino sin desvíos.": "There are no bosses here yet: streets overrun by spiders from every world. Use everything you have learned, restock at the shop and get ready for the road with no detours.",
  "Puentes de Magma: arañas de lava y veneno": "Magma Bridges: lava and venom spiders",
  "Arrabales del Fin: arañas de la Cueva y de Capital Imperio": "Outskirts of the End: spiders from the Cave and Imperial Capital",
  "Ladera Helada": "Icy Slope",
  "Galerías de Arena": "Sand Galleries",
  "Senda Verde": "Green Path",
  "Acto II · Ruta A · Mundo de hielo · Prólogo": "Act II · Route A · Ice world · Prologue",
  "Acto II · Ruta B · Desierto subterráneo · Prólogo": "Act II · Route B · Underground desert · Prologue",
  "Acto IV · Selva táctica · Prólogo": "Act IV · Tactical jungle · Prologue",
  "Aquí aún no hay jefes: es un tramo para conocer el terreno y a sus arañas. El suelo helado casi no tiene fricción: calcula la inercia al frenar y al saltar, y enciende la antorcha (F) ante las telarañas heladas.": "There are no bosses here yet: this stretch is for learning the terrain and its spiders. The icy ground has almost no friction: judge your momentum when braking and jumping, and light the torch (F) near frozen webs.",
  "Más adelante hallarás un cofre con la Pistola de hielo: su cono de escarcha congela a las arañas que alcanza.": "Further on you will find a chest with the Ice Pistol: its frost cone freezes the spiders it hits.",
  "Un hueco se abre bajo tus pies y desciendes por las galerías superiores de un imperio subterráneo. Aún conservas tu equipo.": "A hole opens under your feet and you descend through the upper galleries of an underground empire. You still have your gear.",
  "Aquí aún no hay jefes: las Arañas de Arena patrullan los túneles. Son rápidas; mantén la distancia y no te quedes quieto.": "There are no bosses here yet: Sand Spiders patrol the tunnels. They are fast; keep your distance and never stand still.",
  "En el camino hay un cofre con la Pistola de piedra: una bala pesada que hace más daño por disparo.": "On the way there is a chest with the Stone Pistol: a heavy bullet that deals more damage per shot.",
  "Aquí aún no hay jefes: el sendero está lleno de arañas comunes, soldados y voladoras. Aprende a leer el terreno antes de adentrarte en el Bosque Alegre.": "There are no bosses here yet: the path is full of common spiders, soldiers and flyers. Learn to read the terrain before entering the Happy Forest.",
  "Entre los árboles hay un cofre con la Pistola de ácido: rocía un chorro continuo mientras mantienes FUEGO.": "Among the trees there is a chest with the Acid Pistol: it sprays a continuous stream while you hold FIRE.",
  "Ladera Helada: aprende a frenar sobre el hielo · busca el cofre": "Icy Slope: learn to brake on the ice · find the chest",
  "Galerías de Arena: arañas rápidas · busca el cofre": "Sand Galleries: fast spiders · find the chest",
  "Senda Verde: arañas comunes · busca el cofre": "Green Path: common spiders · find the chest",
  "Galerías de Arena y Capital Imperio (cofre)": "Sand Galleries and Imperial Capital (chest)",
  "Ladera Helada (cofre) y Ghost Winter": "Icy Slope (chest) and Ghost Winter",
  "Senda Verde (cofre) y Reino del Fin": "Green Path (chest) and End Realm",
  "Ghost Winter (Nivel 2)": "Ghost Winter (Level 2)",
  "Gira el teléfono en horizontal para ver el juego más grande.": "Rotate your phone to landscape to see the game larger.",
  "Golpe corto": "Short hit",
  "Golpéalas": "Hit them",
  "Gracias por jugar a nuestro juego": "Thanks for playing our game",
  "Gran alcance y daño": "Long range and damage",
  "Gritos sónicos que te empujan hacia atrás": "Sonic screams that push you back",
  "Guanteletes": "Gauntlets",
  "Guardia roja y negra": "Red and black guard",
  "Habilidades": "Skills",
  "Hace años, un experimento intentó controlar a las arañas.": "Years ago, an experiment tried to control the spiders.",
  "Has caído": "You fell",
  "Has perdido tu equipo.": "You lost your gear.",
  "Hielo: frenas despacio. Telarañas heladas: enciende la antorcha (F)": "Ice: you brake slowly. Frozen webs: light the torch (F)",
  "Hilitos": "Threadlings",
  "Hilo de Rapto": "Abduction Thread",
  "Hilos cortados / secuestradoras:": "Threads cut / kidnappers:",
  "Ideal contra enemigos detrás de coberturas y para detectar invisibles.": "Ideal against enemies behind cover and for detecting invisible ones.",
  "Inicial": "Starter",
  "Institución: ______________________": "Institution: ______________________",
  "Intenta raptar a la chica": "Tries to kidnap the girl",
  "Invoca Braseras y Duelistas de Brasa": "Summons Braziers and Ember Duelists",
  "Invoca Roqueras y Corazas Venenosas": "Summons Rockers and Venomous Carapaces",
  "Invoca Saltarriscos y Tejedoras que pelean por ella": "Summons Cliffjumpers and Weavers who fight for her",
  "Invoca arañas": "Summons spiders",
  "Invoca arañas de arena": "Summons sand spiders",
  "Invoca arañas de todos los elementos en ambas fases": "Summons spiders of every element in both phases",
  "Izquierda": "Left",
  "JEFE": "BOSS",
  "Jefa de Ghost Winter": "Ghost Winter boss",
  "Jefa de la Cueva": "Cave boss",
  "Jefa suprema multielemental": "Supreme multi-element boss",
  "Jugar de nuevo": "Play again",
  "LA ARAÑA REINA": "THE QUEEN SPIDER",
  "LA CUEVA": "THE CAVE",
  "La Capa de Lava da inmunidad al hielo mientras tenga energía ({}/100). Recoge Gemas de Lava para alimentarla.": "The Lava Cape grants immunity to ice while it has energy ({}/100). Collect Lava Gems to feed it.",
  "La Ciudad del Fin": "The City of the End",
  "La Cueva de la Reina": "The Queen's Cave",
  "La Emperatriz Arácnida Multielemental: su caparazón es impenetrable, solo se le daña en la cola. La Espada de Fuego rompe la coraza en dos impactos limpios.": "The Multi-element Arachnid Empress: her shell is impenetrable, only her tail can be damaged. The Fire Sword breaks the shell in two clean hits.",
  "La Reina de Nieve": "The Snow Queen",
  "La Reina se enfurece": "The Queen is enraged",
  "La antorcha quema sus telarañas y te libera. Dispárale de lejos.": "The torch burns its webs and frees you. Shoot it from afar.",
  "La chica fue raptada": "The girl was kidnapped",
  "La experiencia pensada del juego.": "The game's intended experience.",
  "La reina bostezó. Eso es buena señal… ¿no?": "The queen yawned. That's a good sign... right?",
  "La reina dice: «No toques el cristal, humano».": "The queen says: «Don't touch the glass, human».",
  "La tecla P queda para la pausa.": "The P key is kept for pause.",
  "Lanza Hiladora": "Spinning Lance",
  "Lanza bolas de fuego en arco": "Throws fireballs in an arc",
  "Lanza piedras": "Throws rocks",
  "Lanza telaraña a distancia": "Throws web from a distance",
  "Lanza telarañas que te atrapan": "Throws webs that trap you",
  "Lanzar roca": "Throw rock",
  "Las arañas lo raptaron. No puede jugar por ahora.": "The spiders kidnapped him. He can't play for now.",
  "Las arañas mutaron y se llevaron a tu amigo. Sigue el rastro de telarañas, cruza la cueva y enfréntate a la Araña Reina.": "The spiders mutated and took your friend. Follow the web trail, cross the cave and face the Queen Spider.",
  "Las arañas se camuflan en el follaje: delátalas por el sonido de sus pisadas. Su coraza frontal es irrompible; solo la cola trasera es vulnerable.": "Spiders camouflage in the foliage: give them away by the sound of their footsteps. Their front shell is unbreakable; only the rear tail is vulnerable.",
  "Las armas que consigas se desbloquean aquí. Las que aún no tienes aparecen como sombra.": "Weapons you obtain unlock here. The ones you don't have yet appear as a shadow.",
  "Las secuestradoras se la llevaron. Inténtalo de nuevo.": "The kidnappers took her away. Try again.",
  "Leche": "Milk",
  "Leche: veneno neutralizado": "Milk: venom neutralized",
  "Lenta": "Slow",
  "Liberado": "Freed",
  "Linterna": "Flashlight",
  "Lista": "Ready",
  "Listo": "Done",
  "Llama a una Corredora de Dunas": "Calls a Dune Runner",
  "Llama refuerzos de arañas grises": "Calls grey spider reinforcements",
  "Llevas otra armadura equipada": "You have another armor equipped",
  "Los diamantes ganados se conservan: véndelos en el Mercado.": "Diamonds you earn are kept: sell them at the Market.",
  "Los dos amigos se reencuentran ante las puertas monumentales de la Araña Reina de Nieve.": "The two friends meet again before the monumental gates of the Snow Queen Spider.",
  "MONEDAS": "COINS",
  "MUNICIÓN": "AMMO",
  "Mantente dentro del círculo de fuego cuando haya ventisca y dispara cuando baje al suelo.": "Stay inside the fire circle during the blizzard and shoot when it comes down to the ground.",
  "Mapa": "Map",
  "Media": "Medium",
  "Media-rápida": "Medium-fast",
  "Mejor no, sigo aquí": "Better not, I'm staying",
  "Menú principal": "Main menu",
  "Mercado": "Market",
  "Meta": "Goal",
  "Mirada de Piedra": "Stone Gaze",
  "Mirada petrificante: si la miras de frente quedas inmóvil": "Petrifying gaze: if you look at it head-on you freeze in place",
  "Mirar de frente a la Araña Criogénica te petrifica: gira, aléjate o usa el escudo.": "Looking at the Cryogenic Spider head-on petrifies you: turn, move away or use the shield.",
  "Monedas": "Coins",
  "Monedas totales": "Total coins",
  "Monedas:": "Coins:",
  "Morado": "Purple",
  "Mover: flechas o A/D · Saltar: espacio (doble salto) · Correr: Shift · Palo: J · Fuego: K · Roca: L · Antorcha: F · Escudo: E · Pausa: P. En el móvil usa los botones de la pantalla.": "Move: arrows or A/D · Jump: space (double jump) · Run: Shift · Stick: J · Fire: K · Rock: L · Torch: F · Shield: E · Pause: P. On mobile use the on-screen buttons.",
  "Movilidad vertical y control de espacios. Cruza abismos con calma.": "Vertical mobility and space control. Cross chasms calmly.",
  "Muerde al tocarte": "Bites on touch",
  "Muy lenta": "Very slow",
  "Muy resistente": "Very tough",
  "Muy resistente: casi tres veces más vida que una araña común": "Very tough: almost three times the health of a common spider",
  "Muy rápida": "Very fast",
  "Muévete: su salto cae donde estabas.": "Move: its jump lands where you were.",
  "Máximo 60 balas, 6 antorchas y 3 escudos. El escudo (tecla E) dura 8 s y aguanta 40 de daño. Si la armadura se rompe, tendrás que comprar otra.": "Max 60 bullets, 6 torches and 3 shields. The shield (E key) lasts 8 s and absorbs 40 damage. If your armor breaks you'll have to buy another.",
  "Nada y encuentra la tabla": "Swim and find the board",
  "Naranja": "Orange",
  "Necesitas la tabla: recógela antes de entrar": "You need the board: pick it up before entering",
  "Negro": "Black",
  "Ninguna": "None",
  "Nivel completado": "Level complete",
  "No gasta munición.": "Uses no ammo.",
  "No hay vuelta atrás. Aquí no hay refugio": "No turning back. There is no refuge here",
  "No hay vuelta atrás. Cruza las piedras rojas del fondo: despiertan un escudo": "No turning back. Cross the red stones at the back: they awaken a shield",
  "No pudiste evitar que se llevaran a tu amigo.": "You couldn't stop them from taking your friend.",
  "No se puede pisar": "Cannot be stepped on",
  "No te alcanzan las monedas.": "You don't have enough coins.",
  "Normal": "Normal",
  "Nueva aventura": "New adventure",
  "Nv.": "Lv.",
  "Nv. 1": "Lv. 1",
  "Nv. 2": "Lv. 2",
  "Obtienes: {}.": "You get: {}.",
  "Oleada": "Wave",
  "Oleada superada · +{} ◆": "Wave cleared · +{} ◆",
  "Oleadas de arañas": "Spider waves",
  "Oleadas de arañas: sobrevive": "Spider waves: survive",
  "Oleadas sin historia para farmear diamantes. Cada oleada superada da diamantes que vendes en el Mercado. En la Ciudad del Fin las oleadas son extremas y mezclan arañas de todas las zonas.": "Story-free waves to farm diamonds. Each wave cleared gives diamonds you can sell at the Market. In the City of the End the waves are extreme and mix spiders from every zone.",
  "Oleadas y diamantes": "Waves and diamonds",
  "P.": "P.",
  "PUESTO": "POST",
  "Palo": "Stick",
  "Palo de madera": "Wooden stick",
  "Pantalón": "Pants",
  "Para arañas con más vida cuando quieres pegar fuerte sin gastar el doble.": "For tougher spiders when you want to hit hard without spending double.",
  "Para grupos cercanos y para salvar a la chica en la defensa.": "For nearby groups and to save the girl in the defense.",
  "Patas Aplastantes": "Crushing Legs",
  "Pausa": "Pause",
  "Pelirrojo": "Redhead",
  "Pelo largo": "Long hair",
  "Pelo · color": "Hair · color",
  "Pelo, ropa y colores con tus monedas": "Hair, clothes and colors with your coins",
  "Perdiste las 3 vidas. El nivel empieza de nuevo.": "You lost all 3 lives. The level starts over.",
  "Perdiste las 3 vidas. La misión empieza de nuevo.": "You lost all 3 lives. The mission starts over.",
  "Peto": "Breastplate",
  "Piel de Diamante (recibe menos daño)": "Diamond Skin (takes less damage)",
  "Piel de Escarcha": "Frost Skin",
  "Piel de diamante: recibe menos daño": "Diamond skin: takes less damage",
  "Pistola de": "Pistol of",
  "Pistola de Lava": "Lava Pistol",
  "Pistola de Piedra": "Stone Pistol",
  "Pistola de fuego": "Fire pistol",
  "Pistola de hielo": "Ice pistol",
  "Pistola de lava": "Lava pistol",
  "Pistola de piedra": "Stone pistol",
  "Pistola de Ácido": "Acid Pistol",
  "Pistola de Ácido y Pistola de Lava": "Acid Pistol and Lava Pistol",
  "Pistola de ácido": "Acid pistol",
  "Poca vida: elimínala de lejos antes de que dispare.": "Low health: eliminate it from afar before it shoots.",
  "Prepara tu equipo, cambia tu estilo o farmea diamantes en el Arcade.": "Prepare your gear, change your style or farm diamonds in the Arcade.",
  "Programación": "Programming",
  "Proyectil de gran daño": "High-damage projectile",
  "Proyectil pesado": "Heavy projectile",
  "Pruebas de juego": "Playtesting",
  "Puesto de Mando": "Command Post",
  "Pulsa la nueva tecla. ESC para cancelar.": "Press the new key. ESC to cancel.",
  "Pulsa tecla…": "Press a key…",
  "Punto guardado": "Checkpoint saved",
  "Quema las telarañas": "Burn the webs",
  "Quema sus telarañas con la antorcha. Golpea cuando se agota tras atacar.": "Burn its webs with the torch. Strike when it tires after attacking.",
  "RITMO": "PACE",
  "Recoge la tabla y entra al río: solo funciona sobre lava o agua": "Pick up the board and enter the river: it only works on lava or water",
  "Recoge la tabla y surfea por el río de la ciudad. ¡Cuidado con los baches!": "Pick up the board and surf the city river. Watch out for the potholes!",
  "Reina 1000 de vida. La experiencia pensada del juego.": "Queen 1000 health. The game's intended experience.",
  "Reina 1200, más rápida · arañas con el doble de vida.": "Queen 1200, faster · spiders with double health.",
  "Reina 1500, sin escudo de runas · arañas con el doble de vida, velocidad y daño.": "Queen 1500, no rune shield · spiders with double health, speed and damage.",
  "Reina Madretejedora": "Mother Weaver Queen",
  "Reina de Nieve": "Snow Queen",
  "Reino del Fin": "Kingdom of the End",
  "Reino del Fin · Ciudad del Fin": "Kingdom of the End · City of the End",
  "Reintentar": "Retry",
  "Reintentar nivel": "Retry level",
  "Repetir zona": "Repeat zone",
  "Rescata a una habitante: mejora tu antorcha. Toca F para la llama de siempre; mantén F para el haz de luz: ciega a las arañas, las hace girar y deja la cola al descubierto. Gasta luz; se recarga con pilas.": "Rescue a resident: she upgrades your torch. Tap F for the usual flame; hold F for the light beam: it blinds spiders, makes them turn and leaves the tail exposed. Uses light; recharge with batteries.",
  "Restablecer teclas": "Reset keys",
  "Restos de otras víctimas...": "Remains of other victims...",
  "Revela a la Araña de Piedra Invisible": "Reveals the Invisible Stone Spider",
  "Roca": "Rock",
  "Rocas": "Rocks",
  "Rodéala con un salto y golpea la cola. El palo no rompe la coraza.": "Circle around it with a jump and hit the tail. The stick doesn't break the shell.",
  "Rojo": "Red",
  "Rompe la coraza de la Emperatriz en dos impactos": "Breaks the Empress's shell in two hits",
  "Rompe primero su escudo de frente y golpéala con fuego y espada; no te quedes quieto, resiste mucho.": "Break its shield head-on and hit it with fire and sword; don't stand still, it's very tough.",
  "Rompe su escudo con golpes de frente (la espada de fuego lo rompe más rápido), pisarlo o golpearlo por detrás.": "Break its shield with head-on hits (the fire sword breaks it faster), by stomping it or hitting it from behind.",
  "Roquera": "Rocker",
  "Rosa": "Pink",
  "Rubio": "Blond",
  "Rugido que provoca Terror (te mueve a la mitad de velocidad)": "Roar that causes Terror (moves you at half speed)",
  "Runas recargando": "Runes recharging",
  "Rápida": "Fast",
  "SALIDA ▶": "EXIT ▶",
  "Sala del jefe": "Boss room",
  "Salta": "Jump",
  "Salta huecos y te persigue": "Jumps gaps and chases you",
  "Salta huecos y te persigue en elevaciones": "Jumps gaps and chases you on elevations",
  "Salta justo cuando se enrojece el suelo.": "Jump right when the ground turns red.",
  "Salta sobre ti": "Jumps on you",
  "Salta sobre ti y te persigue": "Jumps on you and chases you",
  "Salta solo en bloques blancos · evita los pálidos": "Jump only on white blocks · avoid the pale ones",
  "Salta y te persigue": "Jumps and chases you",
  "Saltadora Imperial": "Imperial Jumper",
  "Saltar": "Jump",
  "Saltarriscos": "Cliffjumper",
  "Salto expansivo que sacude la sala": "Expanding jump that shakes the room",
  "Salto sobre ti": "Jump onto you",
  "Saltos aplastantes": "Crushing jumps",
  "Saltos aplastantes desde el techo y estelas de veneno": "Crushing jumps from the ceiling and venom trails",
  "Saltos y bolas de fuego": "Jumps and fireballs",
  "Sanguinaria Obsidiana": "Bloodthirsty Obsidian",
  "Se abre al terminar La Cueva de la Reina. ¡Primero la aventura!": "Opens after finishing The Queen's Cave. Adventure first!",
  "Se abre al terminar la cueva": "Opens after finishing the cave",
  "Se aplasta saltándole encima. Cualquier golpe la elimina rápido.": "Stomp it by jumping on it. Any hit eliminates it quickly.",
  "Se borrará el avance de": "The progress of",
  "Se borrará el avance de la campaña: niveles, armas y monedas": "The campaign progress will be erased: levels, weapons and coins",
  "Se camufla en el follaje": "Camouflages in the foliage",
  "Se detecta por el sonido de sus pisadas": "Detected by the sound of its footsteps",
  "Se mantiene a distancia: acércate con saltos y golpéala cuerpo a cuerpo.": "Keeps its distance: approach with jumps and hit it in melee.",
  "Se oyen pasos... ¡prepárate!": "Footsteps... get ready!",
  "Se protege con escudo y armadura": "Protects itself with shield and armor",
  "Secuestradora": "Kidnapper",
  "Seguir": "Continue",
  "Sigue avanzando: más arañas, una tienda y luego el siguiente jefe": "Keep going: more spiders, a shop and then the next boss",
  "Sigue el rastro de telarañas": "Follow the web trail",
  "Sigue hacia la puerta": "Keep going to the door",
  "Siguiente subjefe": "Next sub-boss",
  "Siguiente:": "Next:",
  "Sin balas": "Out of bullets",
  "Sin vidas": "Out of lives",
  "Solo la COLA es vulnerable. Cégala con el haz de la antorcha (mantén F) para que se gire y exponga la cola.": "Only the TAIL is vulnerable. Blind it with the torch beam (hold F) so it turns and exposes its tail.",
  "Solo queda un rastro de telarañas hacia la cueva. Entras sin dudar.": "Only a trail of webs leads to the cave. You enter without hesitation.",
  "Solo tienes un palo de madera y tu pistola básica con 50 balas. Busca mejor armamento y compra suministros en el Puesto de Mando.": "You only have a wooden stick and your basic pistol with 50 bullets. Find better weapons and buy supplies at the Command Post.",
  "Sonido": "Sound",
  "Sonido, dificultad y controles": "Sound, difficulty and controls",
  "Sonido:": "Sound:",
  "Sonido: NO": "Sound: NO",
  "Sonido: SÍ": "Sound: YES",
  "Sonido: sí": "Sound: yes",
  "Soplagélida": "Icy Blower",
  "Su coraza frontal es irrompible": "Its front shell is unbreakable",
  "Su picadura envenena (daño por segundo)": "Its sting poisons (damage per second)",
  "Sube plataformas despacio": "Climbs platforms slowly",
  "Subjefa de diamante": "Diamond sub-boss",
  "Subjefa petrificante": "Petrifying sub-boss",
  "Subjefe 1": "Sub-boss 1",
  "Subjefe 1 · Centinela de Arena": "Sub-boss 1 · Sand Sentinel",
  "Subjefe 2": "Sub-boss 2",
  "Subjefe 2 · Saltadora Imperial": "Sub-boss 2 · Imperial Jumper",
  "Subjefe 3": "Sub-boss 3",
  "Subjefe 3 · Escupidora de Casta": "Sub-boss 3 · Caste Spitter",
  "Subjefe 4": "Sub-boss 4",
  "Subjefe 4 · General Acorazado": "Sub-boss 4 · Armored General",
  "Subjefe volcánico": "Volcanic sub-boss",
  "Suelta Tarros de Leche al morir: bébelos para curar el veneno al instante.": "Drops Milk Jars on death: drink them to cure venom instantly.",
  "Surfear es continuo: salta los obstáculos, esquiva los géiseres y los huevos explosivos. Con la Pistola de Ácido revelas a la Araña de Piedra Invisible.": "Surfing is continuous: jump the obstacles, dodge geysers and explosive eggs. With the Acid Pistol you reveal the Invisible Stone Spider.",
  "Sus hilos sueltan ráfagas de nieve que ciegan la pantalla": "Its threads release bursts of snow that blind the screen",
  "TABLA DE SURF": "SURFBOARD",
  "TALLER": "WORKSHOP",
  "TIENDA": "SHOP",
  "TOTAL": "TOTAL",
  "Taller mecánico": "Mechanic workshop",
  "Tarros de leche contra el veneno. La Espada de Fuego rompe la coraza en 2 golpes limpios.": "Milk jars against venom. The Fire Sword breaks the shell in 2 clean hits.",
  "Te eleva por los aires para dejarte caer al vacío": "Lifts you into the air to drop you into the void",
  "Te quema (daño por segundo)": "Burns you (damage per second)",
  "Te ralentiza": "Slows you down",
  "Tecla actualizada. La reina lo apunta todo.": "Key updated. The queen writes everything down.",
  "Tecla cambiada. «": "Key changed. «",
  "Teclas restablecidas.": "Keys reset.",
  "Tejedora Escupehilos": "Thread-Spitting Weaver",
  "Tejedora de la Cueva": "Cave Weaver",
  "Telaraña helada: la antorcha (F) la funde; sin ella, pulsa rápido": "Frozen web: the torch (F) melts it; without it, mash the button",
  "Telarañas gigantes": "Giant webs",
  "Telarañas gigantes que te atrapan": "Giant webs that trap you",
  "Ten leche a mano. Sus disparos se esquivan saltando.": "Keep milk handy. Its shots can be dodged by jumping.",
  "Tiempo": "Time",
  "Tienda": "Shop",
  "Tienes": "You have",
  "Toca el frasco…": "Tap the jar…",
  "Toca o pulsa saltar para omitir": "Tap or press jump to skip",
  "Toca una araña para ver su vida, habilidades y debilidades.": "Tap a spider to see its health, skills and weaknesses.",
  "Toca una tecla para cambiarla. P y ESC quedan para pausa. En móvil se muestran los botones táctiles.": "Tap a key to change it. P and ESC stay for pause. On mobile the touch buttons are shown.",
  "Torso": "Torso",
  "Tras derrotar a la Emperatriz Arácnida, el escenario entero se estremece y se derrumba. Entre el polvo recuperas los diamantes y encuentras a salvo a tu compañero.": "After defeating the Arachnid Empress, the whole stage shudders and collapses. Amid the dust you recover the diamonds and find your companion safe.",
  "Tras derrotarla, la sala colapsa: salta solo sobre los bloques blancos y evita los pálidos. Si caes al agua helada, pulsa rápido para zafarte.": "After defeating her, the room collapses: jump only on the white blocks and avoid the pale ones. If you fall into the icy water, mash the button to break free.",
  "Tras el derrumbe, emerges en un páramo glaciar azotado por ventiscas. Las arañas de este mundo están hechas para el frío extremo.": "After the collapse, you emerge in a glacial wasteland battered by blizzards. The spiders of this world are made for extreme cold.",
  "Tu amigo está herido pero vivo. Salen juntos de la cueva.": "Your friend is hurt but alive. They leave the cave together.",
  "Tu aventura": "Your adventure",
  "Tu herramienta fiable: barata en munición.": "Your reliable tool: cheap on ammo.",
  "Tu mejor arma de una sola vía para rematar jefes y arañas acorazadas.": "Your best one-way weapon to finish bosses and armored spiders.",
  "Un derrumbe separa de nuevo a los amigos. Tomas una ruta alternativa por la selva táctica controlada por los insectos.": "A collapse separates the friends again. You take an alternate route through the tactical jungle controlled by the insects.",
  "Un hilo de seda te roza la oreja. Qué escalofrío.": "A silk thread brushes your ear. What a shiver.",
  "Un solo camino recto por la ciudad, sin desvíos. Los barrios están tomados por arañas de todos los mundos: frío, lava, bosque, la Cueva y Capital Imperio. A mitad de camino surfeas por el río; si tropiezas con un bache caes al agua y tienes que nadar hacia arriba por tu tabla antes de quedarte sin aire. El último tramo lo custodian arañas rojas con negro, muy resistentes.": "A single straight road through the city, no detours. The quarters are taken by spiders from every world: cold, lava, forest, the Cave and Imperial Capital. Halfway you surf the river; if you hit a pothole you fall into the water and must swim up to your board before you run out of air. The last stretch is guarded by very tough red-and-black spiders.",
  "Una noche, el ataque llegó por sorpresa.": "One night, the attack came by surprise.",
  "Uso:": "Use:",
  "VELOCIDAD": "SPEED",
  "VIDA": "HEALTH",
  "Velocidad altísima y daño letal": "Extremely high speed and lethal damage",
  "Veloz": "Swift",
  "Vende diamantes": "Sell diamonds",
  "Vende los diamantes que ganas en el Arcade. Cada diamante vale": "Sell the diamonds you earn in the Arcade. Each diamond is worth",
  "Vender 1": "Sell 1",
  "Vender 10": "Sell 10",
  "Vender todo (+{})": "Sell all (+{})",
  "Ventisca Gris": "Gray Blizzard",
  "Ventiscas: reducen a la mitad la energía de la Capa de Lava y apagan el fuego protector": "Blizzards: halve the Lava Cape's energy and put out the protective fire",
  "Verde": "Green",
  "Victoria": "Victory",
  "Vida": "Health",
  "Vidas": "Lives",
  "Volumen": "Volume",
  "Volver": "Back",
  "Vuela hacia ti": "Flies toward you",
  "Vuelves a intentarlo con los mismos recursos con los que entraste": "You try again with the same resources you entered with",
  "Y no es todo: los insectos subterráneos y las arañas mecánico-orgánicas marchan hacia la superficie. Es el inicio de una guerra total entre la humanidad y el reino arácnido.": "And that's not all: underground insects and mechanical-organic spiders march to the surface. It is the start of a total war between humanity and the arachnid kingdom.",
  "Zángana Alada": "Winged Drone",
  "arañas vistas": "spiders seen",
  "botín": "loot",
  "de hielo": "of ice",
  "de piedra obtenido (": "of stone obtained (",
  "de resistencia, solo protege de frente)": "of resistance, only protects from the front)",
  "deg)": "deg)",
  "empieza en el Nivel 1": "starts at Level 1",
  "la reina no muerde": "the queen doesn't bite",
  "roto!": "broken!",
  "s de aire": "s of air",
  "se desploma!": "collapses!",
  "según dificultad (1000 en Normal)": "depending on difficulty (1000 on Normal)",
  "solo sobre": "only on",
  "sí": "yes",
  "tabla ▶": "board ▶",
  "telaraña helada fundida": "frozen web melted",
  "telaraña quemada": "web burned",
  "todos los niveles": "all levels",
  "¡A pelear!": "Fight!",
  "¡APLASTAMIENTO!": "CRUSH!",
  "¡Agua helada! Arañas acuáticas: pulsa rápido": "Icy water! Aquatic spiders: mash the button",
  "¡Aléjate!": "Back off!",
  "¡Arañas acuáticas! Pulsa SALTAR / ATACAR rápido": "Aquatic spiders! Mash JUMP / ATTACK",
  "¡Armadura de hielo rota! Farmea arañas para repararla": "Ice armor broken! Farm spiders to repair it",
  "¡Armadura rota!": "Armor broken!",
  "¡Armadura rota! Compra otra en una tienda": "Armor broken! Buy another at a shop",
  "¡Atrapado!": "Stuck!",
  "¡Atrapado! Antorcha (F) o pulsa saltar ·": "Stuck! Torch (F) or press jump ·",
  "¡Atrapado! Pulsa rápido": "Stuck! Mash the button",
  "¡COLA EXPUESTA!": "TAIL EXPOSED!",
  "¡CONGELAMIENTO!": "FREEZE!",
  "¡CRÁTERES!": "CRATERS!",
  "¡Caíste al agua! Nada hacia ARRIBA ▲ hasta la tabla antes de quedarte sin aire. Si te golpean, pierdes aire": "You fell in the water! Swim UP ▲ to the board before you run out of air. If you get hit, you lose air",
  "¡Congelado!": "Frozen!",
  "¡Coraza rota! Ataca ya": "Shell broken! Attack now",
  "¡Corre! La sala se derrumba": "Run! The room is collapsing",
  "¡DISPARO!": "SHOT!",
  "¡DOBLE DESCARGA!": "DOUBLE VOLLEY!",
  "¡Desesperación!": "Desperation!",
  "¡EMBESTIDA!": "CHARGE!",
  "¡ESTELA DE VENENO!": "VENOM TRAIL!",
  "¡EXPUESTA! ¡ATACA!": "EXPOSED! ATTACK!",
  "¡El escudo resistió la explosión!": "The shield withstood the explosion!",
  "¡El escudo se rompió! Las runas se recargan...": "The shield broke! The runes are recharging...",
  "¡Encontraste la tabla! Sigue el camino": "You found the board! Follow the path",
  "¡Escudo roto!": "Shield broken!",
  "¡GOLPÉALAS!": "HIT THEM!",
  "¡GRITO SÓNICO!": "SONIC SCREAM!",
  "¡Hilo cortado!": "Thread cut!",
  "¡La Emperatriz ha caído! El escenario explota: ¡huye en patineta!": "The Empress has fallen! The stage explodes: escape on the skateboard!",
  "¡La Reina de Nieve ha caído! La sala se desmorona…": "The Snow Queen has fallen! The room crumbles…",
  "¡La Reina se hincha! Aléjate de ella": "The Queen swells! Get away from her",
  "¡La Reina se hincha! Corre a las piedras rojas": "The Queen swells! Run to the red stones",
  "¡La atrapan!": "They catch her!",
  "¡La reina te mira fijamente! Le caes bien. Creo.": "The queen stares at you! She likes you. I think.",
  "¡La zona está a salvo!": "The zone is safe!",
  "¡Las runas despiertan! Escudo activo": "The runes awaken! Shield active",
  "¡Llama a sus arañas!": "Calls her spiders!",
  "¡MIRADA PETRIFICANTE!": "PETRIFYING GAZE!",
  "¡MODO ESFERA!": "SPHERE MODE!",
  "¡Mareada! Golpéala ahora": "Dizzy! Hit her now",
  "¡Modo esfera! Salta sobre ella": "Sphere mode! Jump over her",
  "¡Obtienes:": "You get:",
  "¡Oleadas superadas!": "Waves cleared!",
  "¡Paraguas!": "Umbrella!",
  "¡Petrificado!": "Petrified!",
  "¡Paralizado por la telaraña!": "Paralyzed by the web!",
  "¡Pinchos en las patas!": "Spikes on the legs!",
  "¡RECÓGELA!": "PICK IT UP!",
  "¡REFUERZOS!": "REINFORCEMENTS!",
  "¡RUGIDO!": "ROAR!",
  "¡Rescatada! Mejora tu antorcha: toca F para la llama, mantén F para el haz de luz": "Rescued! Your torch is upgraded: tap F for the flame, hold F for the light beam",
  "¡Retrocede!": "Back up!",
  "¡SALTA: paraguas!": "JUMP: umbrella!",
  "¡SALTO!": "JUMP!",
  "¡SOLO LA COLA!": "ONLY THE TAIL!",
  "¡Secuestradora! Corta el hilo con la escopeta": "Kidnapper! Cut the thread with the shotgun",
  "¡Sin aire!": "Out of air!",
  "¡Sobre la tabla! Un solo carril: salta los obstáculos (Espacio o ▲)": "On the board! One lane only: jump the obstacles (Space or ▲)",
  "¡Sí, a la aventura!": "Yes, to the adventure!",
  "¡Tabla recogida! Ahora puedes surfear": "Board picked up! Now you can surf",
  "¡Te alcanzó el derrumbe!": "The collapse caught you!",
  "¡Te atrapa! Combo aéreo": "It catches you! Aerial combo",
  "¡Te elevan!": "They lift you!",
  "¡Te zafaste!": "You broke free!",
  "¡Terror! Velocidad a la mitad": "Terror! Half speed",
  "¡Todos los niveles están ahora abiertos, incluido el primero! Elige cualquier nivel con cualquier personaje y conserva tu arsenal y armaduras.": "All levels are now open, including the first! Choose any level with any character and keep your arsenal and armors.",
  "¡Tropiezas con un bache y caes al agua!": "You hit a pothole and fall into the water!",
  "¡VENTISCA!": "BLIZZARD!",
  "¡Ventisca! El círculo de fuego se reduce": "Blizzard! The fire circle shrinks",
  "¡Zona superada! +{} ◆": "Zone cleared! +{} ◆",
  "¡coraza!": "shell!",
  "¡coraza! apunta a la cola": "shell! aim for the tail",
  "· Nivel": "· Level",
  "· Nivel 2": "· Level 2",
  "· arma activa:": "· active weapon:",
  "· −15% de daño": "· −15% damage",
  "» cedió esa tecla.": "» gave up that key.",
  "¿Empezar de cero?": "Start from scratch?",
  "Árbol de niveles": "Level tree",
  "Índice de la cueva": "Cave index",
  "Última partida:": "Last game:",
  "Último tramo: arañas rojas con negro, mucho más resistentes · tienda antes del jefe": "Final stretch: red-and-black spiders, much tougher · shop before the boss",
  "ácido": "acid",
  "← Volver": "← Back",
  "← Volver al inicio": "← Back to start",
  "◀ tabla": "◀ board",
  "☠ PUERTA DEL JEFE ☠": "☠ BOSS DOOR ☠",
  "Idioma": "Language",
  "Cambiar de idioma": "Change language",
  "/ disparo": "/ shot",
  "1 vida": "1 life",
  "Antorcha +1 · 30": "Torch +1 · 30",
  "Aún no la has enfrentado": "You haven't faced it yet",
  "Aún no la tienes": "You don't have it yet",
  "Balas +15 · 30": "Bullets +15 · 30",
  "Balas +30 · 60": "Bullets +30 · 60",
  "Balas +5 · 10": "Bullets +5 · 10",
  "Botiquín +50 vida · 25": "First-aid kit +50 health · 25",
  "Campaña completada: todos los niveles están abiertos, incluido el primero. Conservas tu arsenal y tus armaduras.": "Campaign complete: all levels are open, including the first. You keep your arsenal and armors.",
  "Capa de Lava": "Lava Cape",
  "Capa de Lava · 150": "Lava Cape · 150",
  "Capa de Lava: ya la tienes": "Lava Cape: you already have it",
  "Combo descendente": "Downward combo",
  "Comprado · toca para ponerlo": "Purchased · tap to equip",
  "Comprar armadura (100) · 80": "Buy armor (100) · 80",
  "Cuartel y Arcade": "Barracks and Arcade",
  "Elige el siguiente nivel. Los nodos bloqueados se abren al completar los anteriores.": "Choose the next level. Locked nodes open when you complete the previous ones.",
  "En el baúl": "In the chest",
  "Equipo": "Gear",
  "Escudo (8 s) · 35": "Shield (8 s) · 35",
  "Falta completar la otra ruta para reencontrarte con tu amigo.": "You still need to complete the other route to be reunited with your friend.",
  "La Reina te venció: reapareces justo antes de la puerta del jefe, con lo que llevabas al entrar.": "The Queen defeated you: you reappear right before the boss door, with what you carried when you went in.",
  "Las arañas siguen soltando materiales de reparación.": "Spiders keep dropping repair materials.",
  "Materiales en orden": "Materials in order",
  "Nivel desbloqueado:": "Level unlocked:",
  "Paraguas planeador": "Gliding umbrella",
  "Reina 1000 de vida": "Queen 1000 health",
  "Reina 1200, más rápida · arañas con el doble de vida": "Queen 1200, faster · spiders with double health",
  "Reina 1500, sin Círculo de Fuego · arañas con el doble de vida, velocidad y daño": "Queen 1500, no rune shield · spiders with double health, speed and damage",
  "Reparar armadura ·": "Repair armor ·",
  "Reparar armadura · 40": "Repair armor · 40",
  "Restablecer materiales · 30": "Reset materials · 30",
  "Se desbloquea al avanzar": "Unlocks as you progress",
  "Seguir a la sala del jefe": "On to the boss room",
  "Siempre equipada · inmunidad al hielo": "Always equipped · ice immunity",
  "Siguiente zona": "Next zone",
  "Supera la zona anterior": "Beat the previous zone",
  "Taller: materiales en orden": "Workshop: materials in order",
  "Taller: reparar armadura · 40": "Workshop: repair armor · 40",
  "Taller: restablecer materiales · 30": "Workshop: reset materials · 30",
  "Tarro de leche · 20": "Milk jar · 20",
  "Te quedaste sin aire. Vuelves a caer al agua: nada hacia arriba, rápido.": "You ran out of air. You fall into the water again: swim up, fast.",
  "Tu armadura llegó a 0: las arañas ya no sueltan materiales hasta que pases por aquí.": "Your armor hit 0: spiders no longer drop materials until you stop by here.",
  "Tus cambios se guardan solos.": "Your changes save automatically.",
  "Vuelves al inicio de la sala.": "You return to the start of the room.",
  "Vuelves al último punto guardado.": "You return to the last checkpoint.",
  "Zona superada": "Zone cleared",
  "completaste las": "you completed",
  "llegaste a la oleada": "you reached wave",
  "oleadas · mejor": "waves · best",
  "· ¡EXTREMA!": "· EXTREME!",
  "✔ Equipada": "✔ Equipped",
  "✔ Puesto": "✔ Worn",
  "🔒 Bloqueada": "🔒 Locked",
  "Batería": "Battery",
  "Tu armadura ": "Your armor ",
  ". La reina no guarda copias…": ". The queen keeps no backups…",
  "Arma": "Weapon",
  "Capa": "Cape",
  "Llevas 1 arma de fuego, 1 cuerpo a cuerpo y 1 armadura. Solo aparece lo que ya conseguiste.{}": "You carry 1 firearm, 1 melee weapon and 1 armor. Only what you have obtained appears.{}",
  "Mercado ◆ {}": "Market ◆ {}",
  "Oleada {}/{} superada · siguiente en {}": "Wave {}/{} cleared · next in {}",
  "Oleada {}/{} · quedan {}": "Wave {}/{} · {} left",
  "Oleada {}/{}{}": "Wave {}/{}{}",
  "Prepárate · {}": "Get ready · {}",
  "Te {}. {}": "You {}. {}",
  "monedas. Lo que compras se queda para siempre y sirve para los dos personajes. {}": "coins. What you buy is yours forever and works for both characters. {}",
  "· Vida {}/{} · Balas {} · Armadura {}/100 · Antorchas {} · Escudos {}": "· Health {}/{} · Bullets {} · Armor {}/100 · Torches {} · Shields {}",
  "· Vida {}/{} · Balas {} · Armadura {}/100 · Antorchas {} · Escudos {} · Leche {}": "· Health {}/{} · Bullets {} · Armor {}/100 · Torches {} · Shields {} · Milk {}",
  "monedas. Lo que compras se queda para siempre y sirve para los dos personajes.": "coins. What you buy is yours forever and works for both characters.",
  "+antorcha": "+torch",
  "+armadura": "+armor",
  "+balas": "+bullets",
  "+leche": "+milk",
  "+monedas": "+coins",
  "+vida": "+health",
  "bloqueado": "blocked",
  "paraguas": "umbrella",
  "escudo {}%": "shield {}%",
  "armadura {}": "armor {}",
  "coraza {}": "shell {}",
  "armadura ": "armor ",
  "coraza ": "shell ",
  "escudo ": "shield ",
  "El tesoro de la Reina te espera... y tu amigo más allá": "The Queen's treasure awaits... and your friend beyond",
  "¡Tesoro de la Reina! +3000": "Queen's treasure! +3000",
  "¡Tesoro del jefe! +150 · +3 ◆": "Boss treasure! +150 · +3 ◆",
  "Cómprala en una tienda del juego": "Buy it at a shop in the game",
  "Piezas que sueltan las arañas del mundo de hielo": "Pieces dropped by the ice world spiders",
  "Derrota a los subjefes del desierto subterráneo": "Defeat the underground desert sub-bosses",
  "Las arañas lo raptaron. Lo liberas al terminar la primera cueva.": "The spiders kidnapped him. You free him after finishing the first cave.",
  "¡Caíste al agua! Nada hacia ARRIBA ▲ hasta la tabla antes de quedarte sin aire. Defiéndete de las arañas con el palo: si te golpean, pierdes aire": "You fell into the water! Swim UP ▲ to the board before you run out of air. Defend yourself from the spiders with the stick: if they hit you, you lose air",
  "Nada hacia arriba hasta la tabla. Defiéndete con el palo": "Swim up to the board. Defend yourself with the stick",
  "▲ tabla · {} m": "▲ board · {} m",
  "+2 s de aire": "+2 s of air",
  "¡El escudo de runas se rompió! Se recarga solo": "The rune shield broke! It recharges by itself",
  "Las runas se reactivaron": "The runes are active again",
  "Runas recargando {}s": "Runes recharging {}s",
  "¡Ventisca! El escudo de runas se debilita": "Blizzard! The rune shield weakens",
  "Mantente sobre las runas protectoras cuando haya ventisca y dispara cuando baje al suelo.": "Stay on the protective runes during a blizzard and shoot when she drops to the ground.",
  "Ventiscas: reducen a la mitad la energía de la Capa de Lava y rompen el escudo de runas": "Blizzards: halve the Lava Cape energy and weaken the rune shield",
  "¡La sala va a explotar! ¡CORRE y salta los obstáculos!": "The room is about to explode! RUN and jump the obstacles!",
  "¡Corre y salta! Bloques blancos seguros · esquiva los témpanos": "Run and jump! White blocks are safe · dodge the icicles",
  "¡CORRE!": "RUN!",
  "¡Te salvaste! La sala explota a tus espaldas · +{} ◆": "You made it! The room explodes behind you · +{} ◆",
  "¡Congelado! Antorcha (F) para derretir el hielo al instante, o pulsa ESPACIO 10 veces": "Frozen! Use the torch (F) to melt the ice instantly, or press SPACE 10 times",
  "¡Congelado! Antorcha (F) o pulsa ESPACIO · {}": "Frozen! Torch (F) or press SPACE · {}",
  "Hielo derretido": "Ice melted",
  "Espada de Hielo": "Ice Sword",
  "Espada de Ácido": "Acid Sword",
  "Espada de Rayos": "Lightning Sword",
  "Cómprala en el Mercado · 8 ◆": "Buy it at the Market · 8 ◆",
  "Cómprala en el Mercado · 12 ◆": "Buy it at the Market · 12 ◆",
  "Cómprala en el Mercado · 20 ◆": "Buy it at the Market · 20 ◆",
  "Ralentiza a la araña golpeada (3 s)": "Slows the spider you hit (3 s)",
  "Buen alcance": "Good reach",
  "Para controlar a las arañas rápidas y mantenerlas a raya.": "To control fast spiders and keep them at bay.",
  "Gran daño por golpe": "Great damage per hit",
  "Rompe escudos y corazas": "Breaks shields and shells",
  "Un golpe y las arañas medianas caen.": "One hit and medium spiders fall.",
  "Impacto devastador y el mayor alcance": "Devastating impact and the longest reach",
  "Al completar un combo de 15 golpes descarga un rayo que arrasa a todos los enemigos cercanos": "Completing a 15-hit combo unleashes lightning that wipes out all nearby enemies",
  "La espada definitiva: encadena golpes sin fallar y suelta la tormenta.": "The ultimate sword: chain hits without missing and unleash the storm.",
  "Espadas": "Swords",
  "(se pagan con diamantes ◆)": "(paid with diamonds ◆)",
  "✔ La tienes": "✔ Owned",
  "ralentizada": "slowed",
  "¡TORMENTA DE RAYOS!": "LIGHTNING STORM!",
  "Combo de rayos {}/15": "Lightning combo {}/15",
  "Aura · color": "Aura · color",
  "Aura · color (compra el Aura abajo)": "Aura · color (buy the Aura below)",
  "Celeste": "Sky blue",
  "Violeta": "Violet",
  "Gafas · marco": "Glasses · frame",
  "Gafas · marco (compra las Gafas abajo)": "Glasses · frame (buy the Glasses below)",
  "Gafas · cristal": "Glasses · lens",
  "Cinta · color": "Headband · color",
  "Cinta · color (compra la Cinta abajo)": "Headband · color (buy the Headband below)",
  "Ámbar": "Amber",
  "Oscuro": "Dark",
  "Igual que la bufanda": "Same as scarf",
  "{}/3 piezas · −{}% de daño · ralentiza (Normal)": "{}/3 pieces · −{}% damage · slows enemies (Normal)",
  "Comprar · {} monedas o {} ◆": "Buy · {} coins or {} ◆",
  "Pagar {} monedas": "Pay {} coins",
  "Pagar {} ◆": "Pay {} ◆",
  "Cancelar": "Cancel",
  "No disponible · {} monedas o {} ◆": "Unavailable · {} coins or {} ◆",
  "¿Comprar {}?": "Buy {}?",
  "Pagar con monedas": "Pay with coins",
  "Pagar con ◆": "Pay with ◆",
  "No comprar": "Don't buy",
  "Cuesta {} monedas o {} ◆.": "It costs {} coins or {} ◆.",
  "🫧 Buceo": "🫧 Diving",
  "Nada hacia arriba hasta la META. Las arañas submarinas sueltan burbujas de aire.": "Swim up to the GOAL. Underwater spiders drop air bubbles.",
  "Buceo: nada hacia ARRIBA ▲ hasta la META. Defiéndete con el palo; las arañas que derrotes sueltan burbujas de aire O₂": "Diving: swim UP ▲ to the GOAL. Defend yourself with the stick; spiders you defeat drop O₂ air bubbles",
  "¡Llegaste a la meta!": "You reached the goal!",
  "Te quedaste sin aire": "You ran out of air",
  "Saliste a la superficie.": "You reached the surface.",
  "Las profundidades pudieron contigo.": "The depths got the better of you.",
  "ARAÑAS": "SPIDERS",
  "Bucear otra vez": "Dive again",
  "+7 s de aire": "+7 s of air",
  "META": "GOAL",
  "▲ META · {} m": "▲ GOAL · {} m",
  "RETO: reúne {} {} · los enemigos las sueltan · 3 vidas": "CHALLENGE: collect {} {} · enemies drop them · 3 lives",
  "¡RETO CUMPLIDO! +{} ◆": "CHALLENGE COMPLETE! +{} ◆",
  "¡Reto cumplido!": "Challenge complete!",
  "monedas": "coins",
  "corazones": "hearts",
  "antorchas": "torches",
  "escudos": "shields",
  "diamantes": "diamonds",
  "Conservas el reto y la oleada.": "You keep the challenge and the wave.",
  "Oleada {} superada · siguiente en {}": "Wave {} cleared · next in {}",
  "Oleada {} · quedan {}": "Wave {} · {} left",
  "RETO {} {}/{} {}": "CHALLENGE {} {}/{} {}",
  "Reto al azar · mejor oleada {}": "Random challenge · best wave {}",
  "Oleadas sin fin y 3 vidas. Cada partida trae un RETO al azar (reunir monedas, corazones, antorchas, escudos o diamantes): los enemigos los sueltan y la partida termina al cumplirlo. Cada oleada superada da diamantes que vendes en el Mercado. En la Ciudad del Fin las oleadas son extremas y mezclan arañas de todas las zonas.": "Endless waves and 3 lives. Each run brings a random CHALLENGE (collect coins, hearts, torches, shields or diamonds): enemies drop them and the run ends when you complete it. Each wave cleared gives diamonds you can sell at the Market. In the End City waves are extreme and mix spiders from every zone.",
  "RETO: llega a la META abriéndote paso entre las arañas · 3 vidas": "CHALLENGE: reach the GOAL fighting through the spiders · 3 lives",
  "¡META! +{} ◆": "GOAL! +{} ◆",
  "llegaste a la META": "you reached the GOAL",
  "RETO · llega a la META ▶ {}%": "CHALLENGE · reach the GOAL ▶ {}%",
  "te quedaste al {}% del camino": "you stopped at {}% of the way",
  "3 vidas y un RETO al azar en cada partida: llegar a la META (siempre la primera vez en cada zona) o reunir monedas, corazones, antorchas, escudos o diamantes que sueltan los enemigos. Cada oleada superada da diamantes que vendes en el Mercado. En la Ciudad del Fin las oleadas son extremas y mezclan arañas de todas las zonas.": "3 lives and a random CHALLENGE each run: reach the GOAL (always the first time in each zone) or collect coins, hearts, torches, shields or diamonds dropped by enemies. Each wave cleared gives diamonds you can sell at the Market. In the End City waves are extreme and mix spiders from every zone.",
  "Reto: llegar a la META · vientos helados": "Challenge: reach the GOAL · icy winds",
  "Reto: reunir 1000 monedas": "Challenge: collect 1000 coins",
  "Reto: reunir 50 corazones": "Challenge: collect 50 hearts",
  "Reto: reunir 40 antorchas": "Challenge: collect 40 torches",
  "Reto: reunir 50 escudos": "Challenge: collect 50 shields",
  "Reto: reunir 25 diamantes": "Challenge: collect 25 diamonds",
  "Reto sorteado": "Random challenge",
  "{} · mejor {}": "{} · best {}",
  "3 vidas y un RETO distinto en cada zona: llegar a la META o reunir monedas, corazones, antorchas, escudos o diamantes que sueltan los enemigos. La última zona sortea el reto. Cada oleada superada da diamantes que vendes en el Mercado. En la Ciudad del Fin las oleadas son extremas y mezclan arañas de todas las zonas.": "3 lives and a different CHALLENGE in each zone: reach the GOAL or collect coins, hearts, torches, shields or diamonds dropped by enemies. The last zone draws the challenge at random. Each wave cleared gives diamonds you can sell at the Market. In the End City waves are extreme and mix spiders from every zone.",
  "Reto: derrotar 150 enemigos": "Challenge: defeat 150 enemies",
  "Exterminio · 150": "Extermination · 150",
  "enemigos derrotados": "enemies defeated",
  "Mercado · Cosméticos": "Market · Cosmetics",
  "Volver al Mercado": "Back to Market",
  "Elige entre lo que ya tienes. Para comprar más ve al Mercado.": "Choose from what you own. To buy more, go to the Market.",
  "Cambio": "Exchange",
  "(1 ◆ = {} monedas)": "(1 ◆ = {} coins)",
  "Vender 1 ◆": "Sell 1 ◆",
  "Vender 10 ◆": "Sell 10 ◆",
  "Suministros": "Supplies",
  "(para tu Equipamiento · monedas)": "(for your Equipment · coins)",
  "Balas ×25": "Bullets ×25",
  "Rocas ×10": "Rocks ×10",
  "Antorcha ×1": "Torch ×1",
  "Leche ×1": "Milk ×1",
  "Escudo ×1": "Shield ×1",
  "{} monedas · tienes {}": "{} coins · you have {}",
  "(monedas o diamantes, mismo valor)": "(coins or diamonds, same value)",
  "(colores y accesorios · monedas)": "(colors and accessories · coins)",
  "Ver cosméticos": "View cosmetics",
  "{} monedas o {} ◆ · {}": "{} coins or {} ◆ · {}",
  "Solo aparece lo que ya tienes; lo demás se compra en el Mercado.": "Only what you already own is shown; the rest is bought at the Market.",
  "Llevas 1 arma de fuego, 1 cuerpo a cuerpo y 1 armadura. Solo aparece lo que ya tienes; lo demás se compra en el Mercado.": "You carry 1 firearm, 1 melee weapon and 1 armor. Only what you already own is shown; the rest is bought at the Market.",
  "Aquí se compra todo: cambia diamantes por monedas, compra suministros, espadas y cosméticos.": "Everything is bought here: exchange diamonds for coins, buy supplies, swords and cosmetics.",
  "Buceo 1 · Superficie": "Dive 1 · Surface",
  "Buceo 2 · Perlas": "Dive 2 · Pearls",
  "Buceo 3 · Cazador": "Dive 3 · Hunter",
  "Buceo 4 · Resistencia": "Dive 4 · Endurance",
  "Buceo 5 · Abismo": "Dive 5 · Abyss",
  "Nada hasta la META": "Swim to the GOAL",
  "Reúne 10 perlas": "Collect 10 pearls",
  "Derrota 25 arañas": "Defeat 25 spiders",
  "Sobrevive 75 s": "Survive 75 s",
  "META a 4400 de profundidad": "GOAL at 4400 depth",
  "(luchas bajo el agua; las arañas sueltan burbujas de aire)": "(fight underwater; spiders drop air bubbles)",
  "¡Buceo superado!": "Dive complete!",
  "PERLAS {}/{}": "PEARLS {}/{}",
  "ARAÑAS {}/{}": "SPIDERS {}/{}",
  "SOBREVIVE {} s": "SURVIVE {} s",
  "Perla {}/{}": "Pearl {}/{}",
  "Nada hacia ARRIBA ▲ hasta la META. Las arañas que derrotes sueltan burbujas de aire O₂": "Swim UP ▲ to the GOAL. Spiders you defeat drop O₂ air bubbles",
  "Reúne 10 perlas repartidas por las profundidades. Las burbujas O₂ te dan aire": "Collect 10 pearls scattered through the depths. O₂ bubbles give you air",
  "Derrota 25 arañas submarinas. Cada una suelta una burbuja de aire O₂": "Defeat 25 underwater spiders. Each drops an O₂ air bubble",
  "Sobrevive 75 segundos. Consigue aire con las burbujas O₂ o en la superficie": "Survive 75 seconds. Get air from O₂ bubbles or at the surface",
  "El Abismo: nada hacia ARRIBA ▲ hasta la META. Hay muchas más arañas; busca las burbujas O₂": "The Abyss: swim UP ▲ to the GOAL. Many more spiders; look for O₂ bubbles",
  "Solo aparece lo que aún no tienes; lo que compras se queda para siempre.": "Only what you don't own yet is shown; what you buy is yours forever.",
  "Ya tienes todas las espadas. Las encuentras en tu Equipamiento.": "You own all the swords. Find them in your Equipment.",
  "(compra las Gafas)": "(buy the Glasses)",
  "(compra la Cinta)": "(buy the Headband)",
  "(compra el Aura)": "(buy the Aura)",
  "Buceo · Ascenso a la superficie": "Dive · Ascent to the surface",
  "Buceo · Recolección de perlas": "Dive · Pearl collecting",
  "Buceo · Caza submarina": "Dive · Underwater hunt",
  "Buceo · Resistencia abisal": "Dive · Abyssal endurance",
  "Buceo · Descenso al abismo": "Dive · Descent into the abyss",
  "Exterminio de 150": "Extermination of 150",
  "¡Perla!": "Pearl!",
  "Perla +5 s de aire": "Pearl +5 s of air",
  "Reúne 3 perlas (1 de cada 20 arañas)": "Collect 3 pearls (1 in 20 spiders)",
  "Solo las arañas sueltan perlas (1 de cada 20). Reúne 3; las burbujas O₂ te dan aire": "Only spiders drop pearls (1 in 20). Collect 3; O₂ bubbles give you air",
  "Aventuras": "Adventures",
  "Cada aventura tiene su propio progreso, diamantes, armas y cosméticos. Al empezar una nueva, la actual se guarda en el Historial.": "Each adventure has its own progress, diamonds, weapons and cosmetics. When you start a new one, the current one is saved in the History.",
  "AVENTURA ACTUAL": "CURRENT ADVENTURE",
  "Renombrar": "Rename",
  "Historial": "History",
  "Aún no hay aventuras guardadas.": "No saved adventures yet.",
  "Eliminar": "Delete",
  "Niveles": "Levels",
  "¡Completa!": "Complete!",
  "Renombrar aventura": "Rename adventure",
  "Elige el nombre con el que la reconocerás.": "Choose the name you will recognize it by.",
  "Nombre": "Name",
  "Guardar": "Save",
  "Entendido": "Got it",
  "Ya es una aventura nueva": "This is already a new adventure",
  "Tu aventura actual todavía no tiene progreso, así que no hace falta guardar nada.": "Your current adventure has no progress yet, so there is nothing to save.",
  "Tu aventura actual se guardará en el Historial y la nueva empezará desde cero. Ponle un nombre a la que se guarda:": "Your current adventure will be saved in the History and the new one will start from scratch. Give a name to the one being saved:",
  "Nombre de la aventura que se guarda": "Name of the adventure being saved",
  "Guardar y empezar": "Save and start",
  "¿Continuar esta aventura?": "Continue this adventure?",
  "Tu aventura actual se guardará en el Historial (si tiene progreso).": "Your current adventure will be saved in the History (if it has progress).",
  "¿Eliminar esta aventura?": "Delete this adventure?",
  "Se borrará de forma definitiva y no se podrá recuperar.": "It will be deleted permanently and cannot be recovered.",
  "Historial de partidas con nombre": "Named saved-game history",
  "Guarda la actual en el historial": "Saves the current one in the history",
  "Guardar aventura": "Save adventure",
  "Se guardará en el Historial y podrás continuarla cuando quieras. Ponle un nombre:": "It will be saved in the History and you can continue it whenever you want. Give it a name:",
  "Nombre de la aventura": "Adventure name",
  "No hay ninguna aventura en curso. Empieza una con «Nueva aventura» en el menú principal o continúa una del Historial.": "There is no adventure in progress. Start one with “New adventure” in the main menu or continue one from the History.",
  "Cada aventura tiene su propio progreso, diamantes, armas y cosméticos. Al guardarla pasa al Historial y puedes continuarla cuando quieras.": "Each adventure has its own progress, diamonds, weapons and cosmetics. When saved it moves to the History and you can continue it whenever you want.",
  "¿Guardar la aventura actual?": "Save the current adventure?",
  "Si la guardas, pasa al Historial con el nombre que elijas y podrás continuarla después. La nueva empezará desde cero.": "If you save it, it moves to the History with the name you choose and you can continue it later. The new one will start from scratch.",
  "Sí, guardar": "Yes, save",
  "No guardar": "Don't save",
  "¿Empezar sin guardar?": "Start without saving?",
  "Se perderá el progreso de la aventura actual. No se podrá recuperar.": "The progress of the current adventure will be lost. It cannot be recovered.",
  "Sí, descartar": "Yes, discard",
  "Tu progreso se guarda solo. Al empezar una nueva, la actual pasa al Historial y puedes continuarla cuando quieras.": "Your progress saves automatically. When you start a new one, the current one moves to the History and you can continue it whenever you want.",
  "Tu aventura actual ya está guardada y pasará sola al Historial. Ponle un nombre a la nueva, que empezará desde cero:": "Your current adventure is already saved and will move to the History on its own. Give a name to the new one, which will start from scratch:",
  "Nombre de la nueva aventura": "Name of the new adventure",
  "Gema de lava": "Lava gem",
  "Gemas de lava: recargan la Capa de Lava. Cómprala en la tienda ($) y vuelve a por ellas": "Lava gems: they recharge the Lava Cape. Buy it at the shop ($) and come back for them",
  "{} ◆ o {} monedas · {}": "{} ◆ or {} coins · {}",
  "(en diamantes o su equivalente en monedas)": "(in diamonds or their coin equivalent)",
  "Institución: MZP": "Institution: MZP",
  "Prólogo · The One Guy": "Prologue · The One Guy",
  "Nivel secreto · El último rival": "Secret level · The final rival",
  "The One Guy te espera": "The One Guy awaits you",
  "Armadura negra muy dura: solo una pequeña parte del daño le llega mientras la placa resiste": "Very tough black armor: only a small part of the damage gets through while the plate holds",
  "Pistola eléctrica: dispara 2 proyectiles distintos (hielo que congela, ácido, roca o magma)": "Electric pistol: fires 2 different projectiles (freezing ice, acid, rock or magma)",
  "Espada de rayos: embestida eléctrica y columnas de rayo en el suelo": "Lightning sword: electric dash and lightning columns on the ground",
  "Golpe contra el suelo tras saltar": "Ground pound after jumping",
  "Se vuelve invisible (el haz de la antorcha o un golpe lo revelan)": "Turns invisible (the torch beam or a hit reveals him)",
  "Escudo: bloquea todo por delante; rodéalo": "Shield: blocks everything in front; get around him",
  "Lanza rocas y petrifica con su linterna": "Throws rocks and petrifies with his lantern",
  "Invoca arañas de metal, con escudo, congeladoras y de retroceso": "Summons metal, shielded, freezing and knockback spiders",
  "Invoca el eco de los jefes anteriores": "Summons the echo of the previous bosses",
  "Rompe su armadura a golpes (queda expuesto 6 s: ¡ataca con todo!). Salta por encima cuando se cubra con el escudo.": "Break his armor with hits (he is exposed for 6 s: attack with everything!). Jump over him when he covers with the shield.",
  "¡Invoca arañas de metal y de escudo!": "He summons metal and shielded spiders!",
  "Se volvió invisible: usa el haz de la antorcha (mantén F) o golpéalo para revelarlo": "He turned invisible: use the torch beam (hold F) or hit him to reveal him",
  "¡Invisible!": "Invisible!",
  "¡escudo! rodéalo": "shield! get around him",
  "¡Armadura rota! Ataca con todo": "Armor broken! Attack with everything",
  "¡The One Guy se enfurece! Su aura arde": "The One Guy is enraged! His aura blazes",
  "Su armadura se regenera": "His armor regenerates",
  "Invoca el eco de ": "Summons the echo of ",
  "¡The One Guy ha caído! Un cofre aparece con 50 diamantes": "The One Guy has fallen! A chest with 50 diamonds appears",
  "¡Cofre del último rival! +": "Final rival's chest! +",
  "Una sección roja ha aparecido arriba en el árbol: un nivel secreto te espera…": "A red section has appeared at the top of the tree: a secret level awaits…",
  "¡EXPUESTO ": "EXPOSED ",
  "Tu amigo está a salvo, pero algo en él ha cambiado. Al verte no sonríe: te mira como si fueras un desconocido.": "Your friend is safe, but something in him has changed. When he sees you he does not smile: he looks at you as if you were a stranger.",
  "«La Reina era la única persona a quien yo debía obedecer», dice con voz hueca. Una armadura negra con llamas rojas lo envuelve, un aura naranja lo rodea y una capa celestial ondea a su espalda.": "\"The Queen was the only person I had to obey,\" he says in a hollow voice. A black armor with red flames wraps him, an orange aura surrounds him and a celestial cape waves behind him.",
  "Empuña una espada igual a la de Rayos y una pistola eléctrica que dispara dos proyectiles a la vez. Domina el hielo, el ácido, la roca y el magma, y puede invocar a los jefes que ya venciste.": "He wields a sword just like the Lightning one and an electric pistol that fires two projectiles at once. He commands ice, acid, rock and magma, and can summon the bosses you already defeated.",
  "Ya no es tu amigo: es The One Guy, el último rival. Su armadura es muy dura de romper. Rómpela y derrótalo.": "He is no longer your friend: he is The One Guy, the final rival. His armor is very hard to break. Break it and defeat him.",
  "La Emperatriz ha caído y tu amigo está a salvo, pero algo en él no está bien. Al verte no sonríe: te mira como si fueras un desconocido.": "The Empress has fallen and your friend is safe, but something is wrong with him. When he sees you he does not smile: he looks at you as if you were a stranger.",
  "«La Reina era la única persona a quien yo debía obedecer», dice con voz hueca. Su mordedura le inyectó un veneno que lo controlaba, y ahora que ella ha muerto ese poder se desborda dentro de él.": "\"The Queen was the only person I had to obey,\" he says in a hollow voice. Her bite injected a venom that controlled him, and now that she is dead that power overflows inside him.",
  "Una armadura negra con llamas rojas lo envuelve, un aura naranja lo rodea y una capa celestial ondea a su espalda. Empuña una espada igual a la de Rayos y una pistola eléctrica que dispara dos proyectiles a la vez. Domina el hielo, el ácido, la roca y el magma, y puede invocar a los jefes que ya venciste.": "A black armor with red flames wraps him, an orange aura surrounds him and a celestial cape waves behind him. He wields a sword just like the Lightning one and an electric pistol that fires two projectiles at once. He commands ice, acid, rock and magma, and can summon the bosses you already defeated.",
  "Ya no es tu amigo: es The One Guy, el último rival. Su armadura es muy dura de romper. Rómpela y libéralo.": "He is no longer your friend: he is The One Guy, the final rival. His armor is very hard to break. Break it and set him free.",
  "Epílogo · The One Guy": "Epilogue · The One Guy",
  "Tu amigo está retenido en la torre central, custodiado por la Emperatriz, la Reina de todas las arañas: la última y la más poderosa. Antes de caer prisionero, ella lo mordió.": "Your friend is held in the central tower, guarded by the Empress, the Queen of all spiders: the last and most powerful. Before he was captured, she bit him.",
  "El enfrentamiento definitivo en la metrópolis arácnida. Tu amigo está retenido en la torre central, custodiado por la Emperatriz, la Reina de todas las arañas: la última y la más poderosa. Antes de caer prisionero, ella lo mordió.": "The final showdown in the arachnid metropolis. Your friend is held in the central tower, guarded by the Empress, the Queen of all spiders: the last and most powerful. Before he was captured, she bit him.",
  "Ambos amigos se reencuentran. Pero en ese momento a tu amigo le empieza a doler la cabeza: un grito, un estallido de poder y su cuerpo cambia de apariencia ante tus ojos…": "Both friends are reunited. But at that moment your friend's head starts to hurt: a scream, a burst of power, and his body changes appearance before your eyes…",
  "Al salir de la cueva, los dos amigos descubren un tesoro oculto.": "Leaving the cave, the two friends discover a hidden treasure.",
  "Una vibración sísmica rompe el suelo…": "A seismic tremor breaks the ground…",
  "¡Una araña gigante cae del techo y destruye el camino!": "A giant spider falls from the ceiling and destroys the path!",
  "El derrumbe los separa: uno es expulsado a la superficie helada…": "The collapse separates them: one is thrown to the frozen surface…",
  "…el otro cae al vacío, a las profundidades del subsuelo.": "…the other falls into the void, deep underground.",
  "Los insectos subterráneos y las arañas mecánico-orgánicas marchan hacia la superficie.": "Underground insects and mechanical-organic spiders march toward the surface.",
  "Es el inicio de una guerra total entre la humanidad y el reino arácnido.": "It is the start of a total war between humanity and the arachnid kingdom.",
  "¡Estás vivo! Juntos de nuevo.": "You are alive! Together again.",
  "Las puertas se estremecen: algo enorme los espera dentro.": "The gates tremble: something huge awaits inside.",
  "Los amigos avanzan juntos por la selva.": "The friends advance together through the jungle.",
  "Un derrumbe separa de nuevo a los amigos…": "A collapse separates the friends again…",
  "¡Las arañas aprovechan y atrapan a tu amigo!": "The spiders take advantage and catch your friend!",
  "Se lo llevan hacia las alturas. No puedes alcanzarlo.": "They carry him up high. You cannot reach him.",
  "Debes tomar una ruta alternativa por la selva táctica controlada por los insectos.": "You must take an alternative route through the tactical jungle controlled by insects.",
  "Entre el polvo de la torre derrumbada, tu amigo está a salvo.": "Among the dust of the collapsed tower, your friend is safe.",
  "Ambos amigos se reencuentran.": "Both friends are reunited.",
  "Pero en ese momento a tu amigo le empieza a doler la cabeza…": "But at that moment your friend's head starts to hurt…",
  "Un grito, un estallido de poder…": "A scream, a burst of power…",
  "…y su cuerpo cambia de apariencia ante tus ojos.": "…and his body changes appearance before your eyes.",
  "La mordedura de la Reina aún lo controla.": "The Queen's bite still controls him.",
  "Omitir ▸": "Skip ▸",
  "La Emperatriz ha caído, pero tu amigo no está bien.": "The Empress has fallen, but your friend is not well.",
  "Al verte no sonríe: te mira como a un desconocido.": "When he sees you he does not smile: he looks at you like a stranger.",
  "«La Reina era la única persona a quien yo debía obedecer.»": "\"The Queen was the only person I had to obey.\"",
  "Su mordedura aún lo controla desde dentro…": "Her bite still controls him from within…",
  "Alza su espada de rayos y su pistola eléctrica.": "He raises his lightning sword and his electric pistol.",
  "Ya no es tu amigo: es The One Guy.": "He is no longer your friend: he is The One Guy.",
  "El último golpe quiebra la armadura negra.": "The final blow shatters the black armor.",
  "La mordedura de la Reina pierde su poder…": "The Queen's bite loses its power…",
  "Tu amigo parpadea: vuelve a ser él mismo.": "Your friend blinks: he is himself again.",
  "«¿Qué…? Gracias por no rendirte.»": "\"What…? Thank you for not giving up.\"",
  "Los dos amigos, por fin libres, regresan a casa.": "The two friends, finally free, return home.",
  "Posesión de la Reina": "Queen's Possession",
  "¡Posesión de la Reina! 5 segundos de poder": "Queen's Possession! 5 seconds of power",
  "Energía insuficiente": "Not enough energy",
  "Tu amigo está libre. Un cofre aparece con 50 diamantes": "Your friend is free. A chest with 50 diamonds appears",
  "Posesión terminada: recarga tu energía": "Possession over: recharge your energy",
  "¡Posesión lista! (B)": "Possession ready! (B)",
  "Posesión lista · B": "Possession ready · B",
  "Posesión": "Possession",
  "(solo para el Explorador Ágil)": "(Agile Explorer only)",
  "✔ Comprada · tecla B / botón Posesión": "✔ Bought · key B / Possession button",
  "Solo para el Explorador Ágil (cambia de personaje en Equipamiento)": "Agile Explorer only (switch character in Equipment)",
  "5 s con los poderes de la Reina": "5 s with the Queen's powers",
  "· en curso (pasa aquí sola al empezar otra)": "· in progress (moves here by itself when you start another)",
  "Aún no hay otras aventuras guardadas.": "There are no other saved adventures yet.",
  "¿Continuará?": "To be continued?",
  "Luz": "Light",
  "+luz": "+light",
  "¡Va a explotar! ¡Aléjate!": "It is about to explode! Get away!",
  "¡Aléjate! ": "Get away! ",
  "Armadura de reserva:": "Reserve armor:",
  "empiezas el reintento con una armadura completa.": "you start the retry with a full suit of armor.",
  "Armadura de reserva: reintentas con armadura completa": "Reserve armor: you retry with full armor",
  "Capa: doble salto y mantén SALTAR para planear · bloquea proyectiles": "Cape: double jump and hold JUMP to glide · blocks projectiles",
  "¡Capa!": "Cape!",
  "¡SALTA: capa!": "JUMP: cape!",
  "Estilo y accesorios": "Style & accessories",
  "Colores, sombreros y detalles para tu personaje.": "Colors, hats and details for your character.",
  "✔ Comprada": "✔ Owned",
  "Solo Explorador": "Explorer only",
  "Pulsa B (o el botón Posesión) con la energía llena: 5 s con los poderes de la Reina.": "Press B (or the Possession button) with full energy: 5 s of the Queen's powers.",
  "Cambia al Explorador Ágil en Equipamiento para usarla.": "Switch to the Agile Explorer in Equipment to use it.",
  "5 segundos con los poderes de la Reina: espada de rayos y daño en área. Se carga con la energía.": "5 seconds with the Queen's powers: lightning sword and area damage. Charges with energy.",
  "Armadura Imperial": "Imperial Armor",
  "Armadura legendaria": "Legendary armor",
  "(la más fuerte del juego)": "(the strongest in the game)",
  "Legendaria": "Legendary",
  "Oro, rojo y negro. Soporta incluso la dificultad extrema: casi imposible de romper.": "Gold, red and black. Withstands even Extreme difficulty: almost impossible to break.",
  "🛡 Escudo 300": "🛡 Shield 300",
  "−50% daño": "−50% damage",
  "Recupera 60%": "Recovers 60%",
  "✔ Tuya": "✔ Yours",
  "Equípala en Equipamiento": "Equip it in Equipment",
  "Armadura Imperial equipada.": "Imperial Armor equipped.",
  "Escudo 300 · −50% de daño · casi indestructible": "Shield 300 · −50% damage · nearly indestructible",
  "Cómprala en el Mercado (250 ◆)": "Buy it at the Market (250 ◆)",
  "¡Armadura Imperial rota! Repárala en un taller": "Imperial Armor broken! Repair it at a workshop",
  "Elige cómo pagar": "Choose how to pay",
  "Pagar con diamantes": "Pay with diamonds",
  "Vidas (siempre 3)": "Lives (always 3)",
  "Energía (máx. 500 · Posesión necesita 400)": "Energy (max 500 · Possession needs 400)",
  "Reina 1200, más rápida · arañas con el doble de vida, daño igual": "Queen 1200, faster · spiders with double health, same damage",
  "Tus vidas son siempre 3; la dificultad cambia la vida y el daño enemigo, no tus vidas.": "You always have 3 lives; difficulty changes enemy health and damage, not your lives.",
  "Posesión terminada: 25% de energía conservada": "Possession ended: 25% energy kept",
  "Elige cómo pagar · 1 ◆ = 1000 monedas": "Choose how to pay · 1 ◆ = 1000 coins",
  "Armadura de reserva: reintentas con armadura, energía llena y suministros mínimos.": "Spare armor: you retry with armor, full energy and minimal supplies.",
  "Armadura de reserva: reintentas con armadura y suministros": "Spare armor: you retry with armor and supplies",
  "Saltar prólogo": "Skip prologue",
  "Ir a la Antesala": "Go to the Antechamber",
  "Ya estás en la aventura; usa Continuar.": "You are already on an adventure; use Continue.",
  "Desafío final": "Final challenge",
  "¡Desafío superado!": "Challenge cleared!",
  "The One Guy ha caído con su armadura reforzada.": "The One Guy has fallen with his reinforced armor.",
  "Repetir desafío": "Repeat challenge",
  "Desafío final: The One Guy reforzado": "Final challenge: reinforced The One Guy",
  "The One Guy reforzado": "Reinforced The One Guy",
  "Termina la campaña y el epílogo": "Finish the campaign and epilogue",
  "Comida favorita": "Favorite food",
  "Mi Casa": "My Home",
  "Comida": "Food",
  "Croquetas": "Croquettes",
  "Croquetas de araña ×5": "Spider croquettes ×5",
  "Manzanas": "Apples",
  "Pepino": "Cucumber",
  "Guineo": "Banana",
  "Galleta": "Cookie",
  "Uva": "Grapes",
  "Coco": "Coconut",
  "Mango": "Mango",
  "Pizza": "Pizza",
  "Pera": "Pear",
  "Le gusta": "Likes",
  "Dar": "Give",
  "Alimentar": "Feed",
  "tienes": "you have",
  "uds": "units",
  "elige un alimento y dale «Dar {}». Si es su favorito, se sacia antes y suelta un ♥ al terminar de comer.": "pick a food and press “Give {}”. If it's their favorite, they get full sooner and release a ♥ when done eating.",
  "{} 🪙 · {} uds · tienes {}": "{} 🪙 · {} units · you have {}",
  "No tienes {}. Cómprala en el Mercado.": "You don't have {}. Buy it at the Market.",
  "No tienes croquetas. Cómpralas en el Mercado.": "You don't have croquettes. Buy them at the Market.",
  "No tengo hambre": "I'm not hungry",
  "{} no tiene hambre": "{} is not hungry",
  "¡Favorito! {}": "Favorite! {}",
  "{} adora {} · {}": "{} loves {} · {}",
  "{} comió {} · {}": "{} ate {} · {}",
  "¡Saciada! ♥": "Full! ♥",
  "{} quedó saciada ♥": "{} is full ♥",
  "{} guardada en Mi Casa": "{} stored in My Home"
};
/* ---------- Idiomas (es / en): traduce el texto en pantalla sin tocar la lógica ---------- */
const I18N = (function () {
  const DICT = I18N_EN, KEY = 'cueva_menu_v1';
  let lang = 'es'; try { const s = JSON.parse(Store.get(KEY) || 'null'); if (s && (s.lang === 'en' || s.lang === 'es')) lang = s.lang; } catch (e) { }
  const orig = new WeakMap(), roots = new Set(), cache = new Map(), exact = new Map(), lower = new Map(), pats = [], keys = [], obs = [];
  for (const k in DICT) {
    if (k.indexOf('{}') >= 0) { pats.push({ re: new RegExp('^' + k.split('{}').map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)') + '$'), to: DICT[k] }); }
    else { exact.set(k, DICT[k]); lower.set(k.toLowerCase(), DICT[k]); if (k.length >= 4 || /[.:]$/.test(k)) keys.push(k); }
  }
  keys.sort((a, b) => b.length - a.length);
  const LET = /[A-Za-zÁÉÍÓÚáéíóúñÑ¿¡]/, isL = c => !!c && /[A-Za-zÁÉÍÓÚáéíóúñÑ]/.test(c);
  const norm = s => s.replace(/\s+/g, ' ').trim();
  function tr(c, d) {
    if (!c || !LET.test(c)) return c; d = d || 0; if (d > 3) return c;
    if (exact.has(c)) return exact.get(c);
    const lo = lower.get(c.toLowerCase()); if (lo !== undefined) return c === c.toUpperCase() ? lo.toUpperCase() : lo;
    for (const p of pats) { const m = p.re.exec(c); if (m) { let i = 0; return p.to.replace(/\{\}/g, () => m[++i] === undefined ? '' : tr(m[i], d + 1)); } }
    for (const k of keys) {
      if (c.length > k.length && c.startsWith(k) && !isL(c[k.length]) && !isL(k[k.length - 1] && c[k.length])) { const rest = c.slice(k.length); return DICT[k] + (/^\s/.test(rest) ? ' ' : '') + tr(rest.trim(), d + 1); }
    }
    for (const k of keys) {
      if (c.length > k.length && c.endsWith(k) && !isL(c[c.length - k.length - 1])) { const pre = c.slice(0, c.length - k.length); return tr(pre.trim(), d + 1) + (/\s$/.test(pre) ? ' ' : '') + DICT[k]; }
    }
    return c;
  }
  function T(s) { s = String(s); if (lang === 'es') return s; let r = cache.get(s); if (r === undefined) { r = tr(norm(s)); if (cache.size > 4000) cache.clear(); cache.set(s, r); } return r; }
  function node(n) {
    const p = n.parentNode; if (p && (p.nodeName === 'STYLE' || p.nodeName === 'SCRIPT')) return;
    const s = n.data; if (!LET.test(s)) return; const rec = orig.get(n); if (rec && s === rec.tr) return;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), t = tr(norm(m[2]));
    if (t !== norm(m[2])) { const v = m[1] + t + m[3]; orig.set(n, { o: s, tr: v }); n.data = v; } else orig.delete(n);
  }
  function walk(r, fn) { if (r.nodeType === 3) { fn(r); return; } const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) fn(n); }
  function onMut(list) { if (lang === 'es') return; for (const m of list) { if (m.type === 'characterData') node(m.target); else m.addedNodes.forEach(a => { if (a.nodeType === 1 || a.nodeType === 3) walk(a, node); }); } }
  function observe(root) {
    if (roots.has(root)) return; roots.add(root);
    const o = new MutationObserver(onMut); o.observe(root, { childList: true, subtree: true, characterData: true }); obs.push(o);
    if (lang !== 'es') walk(root, node);
  }
  function set(l) {
    if (l !== 'en' && l !== 'es') return; lang = l; document.documentElement.lang = l; cache.clear();
    roots.forEach(r => walk(r, n => { if (l === 'es') { const rec = orig.get(n); if (rec && n.data === rec.tr) { n.data = rec.o; orig.delete(n); } } else node(n); }));
  }
  /* texto dibujado en el canvas */
  const P = CanvasRenderingContext2D.prototype, ft = P.fillText, st = P.strokeText, mt = P.measureText;
  P.fillText = function (t, ...a) { return ft.call(this, lang === 'es' ? t : T(t), ...a); };
  P.strokeText = function (t, ...a) { return st.call(this, lang === 'es' ? t : T(t), ...a); };
  P.measureText = function (t) { return mt.call(this, lang === 'es' ? t : T(t)); };
  document.documentElement.lang = lang;
  observe(document.documentElement);
  return { T, set, observe, get lang() { return lang; } };
})();

const M3_CSS = ":host{display:none;position:fixed;inset:0;z-index:9999;overflow-y:auto;overflow-x:hidden;touch-action:pan-y;overscroll-behavior:contain;background:#0f0819}:host([open]){display:block}\n\n  :host {\n    color-scheme: dark;\n    --ink: #140a1f;\n    --ink-2: #241333;\n    --board: #33204a;\n    --board-deep: #241233;\n    --gold: #ffcf6b;\n    --gold-deep: #e39a21;\n    --amber: #f08a24;\n    --orange: #e2661f;\n    --cream: #fff6dc;\n    --cream-2: #f0d9a9;\n    --text: #fff4d9;\n    --muted: #d9c3a0;\n    --teal: #6fd6c4;\n    --red: #e0563f;\n    --violet: #c99bff;\n    --mx: 0;\n    --my: 0;\n  }\n\n  * { box-sizing: border-box; }\n\n  [hidden] { display: none !important; }\n\n  \n\n  .m3root {\n    margin: 0;\n    min-width: 320px;\n    min-height: 100dvh;\n    overflow-x: hidden;\n    background:\n      radial-gradient(ellipse 85% 65% at 22% 48%, #4a2a14 0%, transparent 55%),\n      radial-gradient(ellipse 70% 75% at 80% 26%, #33204a 0%, transparent 62%),\n      linear-gradient(160deg, #1b0f2a 0%, #0f0819 72%);\n    color: var(--text);\n    font-family: \"Baloo 2\", Nunito, \"Segoe UI\", system-ui, sans-serif;\n    font-synthesis: none;\n    -webkit-tap-highlight-color: transparent;\n  }\n\n  .m3root::after {\n    content: \"\";\n    position: fixed;\n    inset: 0;\n    z-index: 40;\n    pointer-events: none;\n    background: radial-gradient(ellipse at 50% 48%, transparent 52%, rgba(4, 1, 9, 0.58) 100%);\n  }\n\n  button { font: inherit; color: inherit; }\n\n  button, [role=\"button\"] { touch-action: manipulation; }\n\n  :focus-visible {\n    outline: 3px solid #ffe08a;\n    outline-offset: 4px;\n  }\n\n  .world {\n    position: relative;\n    min-height: 100dvh;\n    overflow: hidden;\n    isolation: isolate;\n  }\n\n  /* ================= FONDO ================= */\n\n  .bg-glow {\n    position: absolute;\n    inset: -18%;\n    z-index: 0;\n    background:\n      radial-gradient(ellipse 42% 46% at 26% 50%, rgba(240, 138, 36, 0.2), transparent 62%),\n      radial-gradient(ellipse 34% 38% at 75% 20%, rgba(201, 155, 255, 0.12), transparent 60%),\n      radial-gradient(ellipse 40% 30% at 60% 100%, rgba(111, 214, 196, 0.07), transparent 65%);\n    animation: glowPulse 9s ease-in-out infinite;\n    pointer-events: none;\n  }\n\n  .beam {\n    position: absolute;\n    top: -24%;\n    left: 6%;\n    width: 62%;\n    height: 150%;\n    z-index: 1;\n    background: linear-gradient(102deg, transparent 38%, rgba(255, 196, 112, 0.09) 49%, transparent 61%);\n    transform: rotate(-7deg);\n    animation: beamShift 11s ease-in-out infinite alternate;\n    pointer-events: none;\n  }\n\n  .parallax {\n    transform: translate3d(calc(var(--mx) * var(--d, 10) * 1px), calc(var(--my) * var(--d, 10) * 1px), 0);\n    transition: transform 260ms ease-out;\n    will-change: transform;\n  }\n\n  .cave-top,\n  .cave-bottom {\n    position: absolute;\n    left: 0;\n    width: 100%;\n    z-index: 1;\n    pointer-events: none;\n  }\n\n  .cave-top { top: -1px; height: clamp(60px, 10vw, 130px); }\n  .cave-bottom { bottom: -1px; height: clamp(70px, 11vw, 150px); }\n\n  .web {\n    position: absolute;\n    z-index: 1;\n    width: clamp(120px, 16vw, 230px);\n    opacity: 0.34;\n    pointer-events: none;\n    animation: webSway 12s ease-in-out infinite;\n  }\n\n  .web-tl { top: -6px; left: -6px; transform-origin: top left; }\n  .web-tr { top: -6px; right: -6px; transform: scaleX(-1); transform-origin: top right; }\n\n  .torch {\n    position: absolute;\n    z-index: 2;\n    top: 33%;\n    width: 34px;\n    height: 130px;\n    pointer-events: none;\n  }\n\n  .torch-left { left: 1.4%; }\n  .torch-right { right: 1.2%; }\n\n  .torch::before {\n    content: \"\";\n    position: absolute;\n    bottom: 0;\n    left: 50%;\n    width: 13px;\n    height: 74px;\n    transform: translateX(-50%);\n    border: 2px solid #140a1f;\n    border-radius: 6px;\n    background: linear-gradient(90deg, #8a4d24, #b9793d 45%, #6d3a1a);\n    box-shadow: 0 4px 0 rgba(0, 0, 0, 0.35);\n  }\n\n  .torch::after {\n    content: \"\";\n    position: absolute;\n    bottom: 68px;\n    left: 50%;\n    width: 26px;\n    height: 34px;\n    transform: translateX(-50%);\n    border: 2px solid #140a1f;\n    border-radius: 8px 8px 12px 12px;\n    background: linear-gradient(180deg, #4a2a14, #2a160c);\n  }\n\n  .flame {\n    position: absolute;\n    bottom: 92px;\n    left: 50%;\n    width: 26px;\n    height: 44px;\n    transform: translateX(-50%);\n    border-radius: 50% 50% 46% 46% / 62% 62% 38% 38%;\n    background: radial-gradient(ellipse at 50% 75%, #fff4b8 0 18%, #ffcf6b 19% 46%, #f08a24 47% 72%, #e0563f 73%);\n    box-shadow: 0 0 22px 8px rgba(240, 138, 36, 0.42), 0 0 70px 26px rgba(240, 138, 36, 0.18);\n    transform-origin: 50% 100%;\n    animation: flame 0.55s ease-in-out infinite alternate;\n    filter: blur(0.3px);\n  }\n\n  .bottles {\n    position: absolute;\n    z-index: 2;\n    left: 1.6%;\n    bottom: 2%;\n    width: clamp(120px, 12vw, 170px);\n    opacity: 0.95;\n    animation: bob 6s ease-in-out infinite;\n    pointer-events: none;\n  }\n\n  .dust-layer,\n  .firefly-layer {\n    position: absolute;\n    inset: 0;\n    z-index: 2;\n    overflow: hidden;\n    pointer-events: none;\n  }\n\n  .dust {\n    position: absolute;\n    left: var(--x);\n    top: var(--y);\n    width: var(--s);\n    height: var(--s);\n    border-radius: 50%;\n    background: #ffe2a0;\n    opacity: 0;\n    filter: blur(0.4px);\n    animation: dustRise var(--dur) linear var(--delay) infinite;\n  }\n\n  .firefly {\n    position: absolute;\n    left: var(--x);\n    top: var(--y);\n    width: var(--s);\n    height: var(--s);\n    border-radius: 50%;\n    background: #ffe28a;\n    box-shadow: 0 0 10px 3px rgba(255, 226, 138, 0.65), 0 0 26px 10px rgba(255, 190, 90, 0.22);\n    animation: firefly var(--dur) ease-in-out var(--delay) infinite alternate;\n  }\n\n  /* ================= LAYOUT ================= */\n\n  .layout {\n    position: relative;\n    z-index: 5;\n    width: min(1460px, 100%);\n    min-height: 100dvh;\n    margin: 0 auto;\n    padding: clamp(16px, 2.4vw, 34px);\n    display: grid;\n    grid-template-columns: minmax(0, 1fr) minmax(0, clamp(600px, 55vw, 800px));\n    align-items: center;\n    gap: clamp(18px, 2.6vw, 46px);\n  }\n\n  .stage {\n    position: relative;\n    display: grid;\n    justify-items: center;\n    align-content: center;\n    gap: 4px;\n    min-width: 0;\n    animation: stageIn 900ms cubic-bezier(0.2, 0.9, 0.3, 1.05) both;\n  }\n\n  .jar-wrap {\n    width: min(100%, 500px);\n    cursor: pointer;\n    border-radius: 46% 46% 30% 30%;\n    transition: transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1), filter 220ms;\n    filter: drop-shadow(0 26px 34px rgba(0, 0, 0, 0.45));\n  }\n\n  .jar-wrap:hover { transform: translateY(-6px) rotate(-0.6deg); filter: drop-shadow(0 32px 40px rgba(0, 0, 0, 0.5)); }\n  .jar-wrap:active { transform: translateY(2px) scale(0.985); }\n  .jar-wrap.is-boing { animation: jarBoing 620ms cubic-bezier(0.34, 1.56, 0.64, 1); }\n\n  .jar {\n    display: block;\n    width: 100%;\n    height: auto;\n    overflow: visible;\n  }\n\n  .jar-float { animation: jarFloat 7s ease-in-out infinite; }\n\n  .stage-caption {\n    margin: 0;\n    padding: 5px 14px;\n    border: 2px dashed rgba(255, 207, 107, 0.42);\n    border-radius: 999px;\n    color: rgba(255, 244, 217, 0.75);\n    font-size: clamp(0.68rem, 1vw, 0.8rem);\n    font-weight: 600;\n    letter-spacing: 0.02em;\n    transform: rotate(-2deg);\n    background: rgba(20, 10, 31, 0.42);\n    backdrop-filter: blur(3px);\n  }\n\n  .stage-caption b { color: var(--gold); }\n\n  /* ================= PANEL ================= */\n\n  /* ================= LIBRO ================= */\n\n  .board {\n    position: relative;\n    width: 100%;\n    max-width: 800px;\n    justify-self: end;\n    padding: 0;\n    border: 0;\n    background: transparent;\n    transform: rotate(-0.4deg);\n    animation: boardIn 780ms cubic-bezier(0.2, 0.9, 0.3, 1.04) both;\n    filter: drop-shadow(0 30px 34px rgba(4, 1, 9, 0.5));\n  }\n\n  /* cubierta de cuero */\n  .board::after {\n    content: \"\";\n    position: absolute;\n    inset: -18px -22px -24px;\n    z-index: -3;\n    border: 3px solid #180b09;\n    border-radius: 20px;\n    background:\n      repeating-linear-gradient(104deg, rgba(255, 207, 107, 0.035) 0 2px, transparent 2px 9px),\n      radial-gradient(ellipse at 50% 0%, rgba(255, 207, 107, 0.13), transparent 55%),\n      linear-gradient(150deg, #5c2a20 0%, #3c1712 38%, #2a0f0b 62%, #4a1d16 100%);\n    box-shadow:\n      inset 0 0 0 3px #b9852f,\n      inset 0 0 0 6px #260e0a,\n      inset 0 0 40px rgba(0, 0, 0, 0.55),\n      0 12px 0 -4px #1b0a08,\n      0 22px 0 -8px #100504,\n      0 38px 60px rgba(0, 0, 0, 0.55);\n  }\n\n  /* canto de las hojas apiladas */\n  .board::before {\n    content: \"\";\n    position: absolute;\n    inset: -7px -11px -18px;\n    z-index: -1;\n    border: 1px solid #b08c58;\n    border-radius: 13px;\n    background:\n      repeating-linear-gradient(180deg, #f8ebcc 0 2px, #dfc99e 2px 4px);\n    box-shadow:\n      0 3px 0 #d6bf92,\n      0 6px 0 #c7ad7d,\n      0 9px 0 #b89d6c,\n      0 12px 0 #a98c5b,\n      0 15px 0 #997c4c,\n      0 20px 26px rgba(0, 0, 0, 0.42);\n  }\n\n  .book-spine {\n    position: absolute;\n    z-index: -2;\n    top: -22px;\n    bottom: -27px;\n    left: 50%;\n    width: 74px;\n    transform: translateX(-50%);\n    border-radius: 40px;\n    background: linear-gradient(90deg, transparent 0%, #4a1d16 22%, #2a0f0b 50%, #4a1d16 78%, transparent 100%);\n    opacity: 0.95;\n    pointer-events: none;\n  }\n\n  .book-spread {\n    position: relative;\n    z-index: 1;\n    display: grid;\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n    min-height: 540px;\n    border: 1px solid #b28d5a;\n    border-radius: 10px;\n    background:\n      radial-gradient(ellipse at 18% 8%, rgba(255, 255, 255, 0.55), transparent 42%),\n      radial-gradient(ellipse at 84% 92%, rgba(122, 82, 48, 0.1), transparent 52%),\n      repeating-linear-gradient(180deg, transparent 0 31px, rgba(122, 82, 48, 0.055) 31px 32px),\n      linear-gradient(90deg, #efdcb5 0%, #fbf0d6 8%, #fff8e7 46%, #f8ecd2 54%, #efdcb5 100%);\n    box-shadow:\n      inset 0 0 44px rgba(96, 58, 20, 0.16),\n      inset 0 2px 0 rgba(255, 255, 255, 0.8);\n    animation: bookOpen 900ms cubic-bezier(0.2, 0.9, 0.3, 1.02) both;\n  }\n\n  .book-spread::after {\n    content: \"\";\n    position: absolute;\n    top: 0;\n    bottom: 0;\n    left: 50%;\n    width: 54px;\n    transform: translateX(-50%);\n    z-index: 4;\n    pointer-events: none;\n    background: linear-gradient(90deg, transparent, rgba(108, 72, 34, 0.12) 26%, rgba(74, 44, 18, 0.3) 50%, rgba(108, 72, 34, 0.12) 74%, transparent);\n    mix-blend-mode: multiply;\n    transition: opacity 220ms ease;\n  }\n\n  .board.is-settings .book-spread::after { opacity: 0; }\n\n  .book-corner {\n    position: absolute;\n    z-index: 3;\n    width: 34px;\n    height: 34px;\n    pointer-events: none;\n    border-color: #e0b353;\n    filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.45));\n  }\n\n  .book-corner.tl { top: -19px; left: -23px; border-top: 4px solid; border-left: 4px solid; border-radius: 14px 0 0 0; }\n  .book-corner.tr { top: -19px; right: -23px; border-top: 4px solid; border-right: 4px solid; border-radius: 0 14px 0 0; }\n  .book-corner.bl { bottom: -25px; left: -23px; border-bottom: 4px solid; border-left: 4px solid; border-radius: 0 0 0 14px; }\n  .book-corner.br { bottom: -25px; right: -23px; border-bottom: 4px solid; border-right: 4px solid; border-radius: 0 0 14px 0; }\n\n  .bookmark {\n    position: absolute;\n    z-index: 5;\n    top: -19px;\n    left: calc(50% + 24px);\n    width: 23px;\n    height: 126px;\n    background:\n      linear-gradient(90deg, rgba(255, 255, 255, 0.18), transparent 30%, rgba(0, 0, 0, 0.18)),\n      linear-gradient(180deg, #d04a3e, #a52a24 70%, #8a1c18);\n    border: 2px solid #4a0d0a;\n    border-top: 0;\n    border-radius: 0 0 5px 5px;\n    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 84%, 0 100%);\n    box-shadow: 3px 5px 8px rgba(0, 0, 0, 0.35);\n    transform: rotate(1.6deg);\n    pointer-events: none;\n  }\n\n  .wax-seal {\n    position: absolute;\n    z-index: 6;\n    bottom: -31px;\n    left: 50%;\n    width: 60px;\n    height: 60px;\n    display: grid;\n    place-items: center;\n    transform: translateX(-50%) rotate(-4deg);\n    border: 2px solid #470c09;\n    border-radius: 50%;\n    background: radial-gradient(circle at 34% 28%, #d8584a, #a72a22 56%, #741714 100%);\n    box-shadow: 0 4px 0 #4a0d0a, 0 9px 14px rgba(0, 0, 0, 0.45), inset 0 2px 0 rgba(255, 255, 255, 0.22);\n    color: #f7d99a;\n    pointer-events: none;\n  }\n\n  .wax-seal::before {\n    content: \"\";\n    position: absolute;\n    inset: 5px;\n    border: 1.5px dashed rgba(255, 224, 170, 0.55);\n    border-radius: 50%;\n  }\n\n  .wax-seal svg { width: 28px; height: 28px; }\n\n  /* ================= P\u00c1GINAS ================= */\n\n  .page {\n    position: relative;\n    display: flex;\n    flex-direction: column;\n    min-width: 0;\n    min-height: 0;\n    padding: 28px 32px 38px;\n  }\n\n  .page > * { min-width: 0; }\n\n  .page-left { padding-right: 48px; }\n  .page-right { padding-left: 48px; }\n\n  .page-left::before {\n    content: \"\";\n    position: absolute;\n    top: 24px;\n    bottom: 24px;\n    left: 17px;\n    width: 2px;\n    border-radius: 2px;\n    background: rgba(178, 58, 30, 0.16);\n    pointer-events: none;\n  }\n\n  .page::after {\n    position: absolute;\n    bottom: 10px;\n    left: 50%;\n    transform: translateX(-50%);\n    color: #a8865a;\n    font-size: 0.62rem;\n    font-weight: 800;\n    letter-spacing: 0.3em;\n    pointer-events: none;\n  }\n\n  .page-left::after { content: \"\u00b7 1 \u00b7\"; }\n  .page-right::after { content: \"\u00b7 2 \u00b7\"; }\n\n  .page-actions { display: grid; flex: none; gap: 9px; min-width: 0; }\n\n  .page-doodle {\n    display: grid;\n    place-items: center;\n    flex: 1;\n    min-height: 0;\n    margin-bottom: 8px;\n    overflow: hidden;\n    color: #6b4a2a;\n    opacity: 0.5;\n    pointer-events: none;\n  }\n\n  .page-doodle svg { width: 64px; height: auto; max-height: 100%; }\n\n  .page-index {\n    display: flex;\n    align-items: center;\n    gap: 9px;\n    margin: 2px 0 14px;\n    color: #8a5a22;\n    font-size: clamp(0.54rem, 0.8vw, 0.62rem);\n    font-weight: 800;\n    letter-spacing: 0.2em;\n    text-align: center;\n    text-transform: uppercase;\n    white-space: nowrap;\n  }\n\n  .page-index::before,\n  .page-index::after {\n    content: \"\";\n    flex: 1;\n    height: 1.5px;\n    border-radius: 2px;\n    background: linear-gradient(90deg, transparent, rgba(138, 90, 34, 0.48));\n  }\n\n  .page-index::after { background: linear-gradient(90deg, rgba(138, 90, 34, 0.48), transparent); }\n\n  .side-menu { display: grid; flex: none; gap: 7px; min-width: 0; }\n\n  #mainView { display: contents; }\n\n  .board-head {\n    position: relative;\n    text-align: center;\n  }\n\n  .kicker {\n    display: flex;\n    align-items: center;\n    justify-content: center;\n    gap: 8px;\n    margin: 0;\n    color: #8a5a22;\n    font-size: clamp(0.54rem, 0.8vw, 0.64rem);\n    font-weight: 800;\n    letter-spacing: 0.18em;\n    text-transform: uppercase;\n    opacity: 0.95;\n  }\n\n  .kicker svg { width: 15px; height: 15px; flex: none; }\n\n  h1 {\n    margin: 6px 0 3px;\n    font-family: \"Luckiest Guy\", \"Baloo 2\", fantasy;\n    font-size: clamp(2rem, 3.2vw, 2.85rem);\n    font-weight: 400;\n    line-height: 0.93;\n    letter-spacing: 0.012em;\n    color: #5a1f2b;\n    text-shadow:\n      0 2px 0 #efcd88,\n      0 5px 0 rgba(133, 81, 27, 0.28),\n      0 10px 18px rgba(92, 52, 16, 0.18);\n    animation: titleBob 5.5s ease-in-out infinite;\n  }\n\n  h1 .line { display: block; }\n  h1 .line-accent {\n    color: #b23a1e;\n    text-shadow:\n      0 2px 0 #efcd88,\n      0 5px 0 rgba(133, 81, 27, 0.28),\n      0 10px 18px rgba(92, 52, 16, 0.18);\n  }\n\n  .subtitle {\n    margin: 7px 0 0;\n    color: #6b4a2a;\n    font-size: clamp(0.76rem, 1.05vw, 0.86rem);\n    font-weight: 600;\n  }\n\n  .divider {\n    display: flex;\n    align-items: center;\n    gap: 10px;\n    margin: 12px 0 13px;\n    color: rgba(138, 90, 34, 0.55);\n  }\n\n  .divider::before,\n  .divider::after {\n    content: \"\";\n    flex: 1;\n    height: 2px;\n    border-radius: 2px;\n    background: linear-gradient(90deg, transparent, rgba(138, 90, 34, 0.42));\n  }\n\n  .divider::after { background: linear-gradient(90deg, rgba(138, 90, 34, 0.42), transparent); }\n  .divider span { width: 8px; height: 8px; transform: rotate(45deg); background: #b9852f; box-shadow: 0 0 0 3px rgba(185, 133, 47, 0.14); }\n\n  /* ================= BOTONES ================= */\n\n  .view { display: grid; gap: 9px; min-width: 0; }\n\n  #settingsView:not([hidden]) { animation: viewIn 320ms ease-out both; }\n\n  #settingsView {\n    grid-column: 1 / -1;\n    grid-row: 1;\n    min-width: 0;\n    padding: 28px 34px 36px;\n  }\n\n  .menu-grid {\n    display: grid;\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n    gap: 9px;\n  }\n\n  .menu-btn {\n    position: relative;\n    display: flex;\n    align-items: center;\n    gap: 10px;\n    width: 100%;\n    min-height: 56px;\n    padding: 8px 12px;\n    border: 3px solid #2a1608;\n    border-radius: 14px;\n    background: linear-gradient(180deg, #4d2f68 0%, #33204a 100%);\n    color: var(--text);\n    text-align: left;\n    cursor: pointer;\n    box-shadow:\n      0 5px 0 #20112e,\n      0 9px 0 rgba(120, 80, 40, 0.22),\n      0 14px 18px rgba(90, 50, 20, 0.28),\n      inset 0 2px 0 rgba(255, 255, 255, 0.12);\n    transition:\n      transform 170ms cubic-bezier(0.34, 1.56, 0.64, 1),\n      box-shadow 170ms ease,\n      background 190ms ease,\n      border-color 190ms ease;\n    animation: btnIn 480ms cubic-bezier(0.34, 1.56, 0.64, 1) backwards;\n    animation-delay: calc(110ms + var(--i, 0) * 45ms);\n  }\n\n  .menu-btn::before {\n    content: \"\";\n    position: absolute;\n    inset: 4px;\n    border: 1.5px dashed rgba(255, 207, 107, 0.26);\n    border-radius: 9px;\n    pointer-events: none;\n  }\n\n  .menu-btn::after {\n    content: \"\";\n    position: absolute;\n    inset: 0;\n    border-radius: inherit;\n    background: linear-gradient(105deg, transparent 38%, rgba(255, 255, 255, 0.16) 50%, transparent 62%) no-repeat;\n    background-size: 280% 100%;\n    background-position: 130% 0;\n    transition: background-position 520ms ease;\n    pointer-events: none;\n  }\n\n  .menu-btn:hover::after { background-position: -30% 0; }\n\n  .menu-btn:hover {\n    transform: translateY(-3px) rotate(-0.55deg);\n    border-color: var(--gold);\n    background: linear-gradient(180deg, #583a75 0%, #3d2759 100%);\n    box-shadow:\n      0 8px 0 #20112e,\n      0 12px 0 rgba(120, 80, 40, 0.2),\n      0 18px 24px rgba(90, 50, 20, 0.32),\n      0 0 0 4px rgba(255, 207, 107, 0.12),\n      inset 0 2px 0 rgba(255, 255, 255, 0.14);\n  }\n\n  .menu-btn:active {\n    transform: translateY(3px) scale(0.985);\n    box-shadow: 0 2px 0 #20112e, 0 4px 0 rgba(120, 80, 40, 0.18), 0 6px 10px rgba(90, 50, 20, 0.24), inset 0 2px 0 rgba(255, 255, 255, 0.08);\n  }\n\n  .menu-btn.hero {\n    min-height: 74px;\n    border-color: #2a1608;\n    background: linear-gradient(180deg, #ffd979 0%, #f7a63b 52%, #e8791f 100%);\n    color: #2a1200;\n    box-shadow:\n      0 6px 0 #8a4410,\n      0 10px 0 rgba(120, 80, 40, 0.2),\n      0 18px 30px rgba(240, 138, 36, 0.28),\n      inset 0 2px 0 rgba(255, 255, 255, 0.5);\n    animation-delay: 60ms;\n  }\n\n  .menu-btn.hero:hover {\n    background: linear-gradient(180deg, #ffe49a 0%, #ffb455 52%, #f08728 100%);\n    box-shadow:\n      0 9px 0 #8a4410,\n      0 13px 0 rgba(120, 80, 40, 0.18),\n      0 22px 36px rgba(240, 138, 36, 0.38),\n      inset 0 2px 0 rgba(255, 255, 255, 0.55);\n    border-color: #2a1608;\n  }\n\n  .menu-btn.hero:active {\n    box-shadow: 0 2px 0 #8a4410, 0 6px 12px rgba(240, 138, 36, 0.3), inset 0 2px 0 rgba(255, 255, 255, 0.4);\n  }\n\n  .icon-tile {\n    display: grid;\n    place-items: center;\n    flex: 0 0 auto;\n    width: 38px;\n    height: 38px;\n    border: 2px solid rgba(255, 207, 107, 0.28);\n    border-radius: 11px;\n    background: rgba(12, 5, 20, 0.22);\n    color: var(--gold);\n    box-shadow: inset 0 2px 0 rgba(255, 255, 255, 0.08);\n    transition: transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1), background 200ms, color 200ms;\n  }\n\n  .icon-tile svg { width: 21px; height: 21px; display: block; }\n\n  .menu-btn:hover .icon-tile {\n    transform: rotate(-8deg) scale(1.08);\n    background: rgba(255, 207, 107, 0.14);\n    border-color: rgba(255, 207, 107, 0.6);\n  }\n\n  .hero .icon-tile {\n    width: 46px;\n    height: 46px;\n    border: 3px solid #2a1608;\n    border-radius: 50% 50% 50% 46%;\n    background: #fff6dc;\n    color: #2a1200;\n    box-shadow: 0 3px 0 rgba(74, 36, 6, 0.35);\n  }\n\n  .hero .icon-tile svg { width: 21px; height: 21px; transform: translateX(1px); }\n\n  .hero:hover .icon-tile { transform: scale(1.1) rotate(-6deg); background: #fffdf3; }\n\n  .btn-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.14; }\n  .btn-text strong { font-size: clamp(0.86rem, 1.1vw, 1rem); font-weight: 800; letter-spacing: -0.01em; }\n  .btn-text small { margin-top: 3px; color: #d9cbb8; font-size: clamp(0.62rem, 0.8vw, 0.7rem); font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n  .hero .btn-text strong { font-size: clamp(1.02rem, 1.35vw, 1.22rem); }\n  .hero .btn-text small { color: #5c2c05; font-weight: 600; white-space: normal; line-height: 1.08; }\n  .hero .btn-text b { color: #2a1200; font-weight: 800; }\n\n  .side-menu .menu-btn { min-height: 56px; }\n  .side-menu .icon-tile { width: 36px; height: 36px; border-radius: 10px; }\n  .side-menu .icon-tile svg { width: 19px; height: 19px; }\n  .side-menu .btn-text strong { font-size: clamp(0.84rem, 1.05vw, 0.96rem); }\n  .side-menu .btn-text small { white-space: normal; overflow: visible; line-height: 1.02; font-size: clamp(0.58rem, 0.75vw, 0.66rem); }\n\n  .sticker {\n    position: absolute;\n    top: -9px;\n    right: 10px;\n    padding: 2px 8px;\n    border: 2px solid #2a1608;\n    border-radius: 8px;\n    background: linear-gradient(180deg, #ff7a5c, #d9442f);\n    color: #fff8ea;\n    font-size: 0.62rem;\n    font-weight: 800;\n    letter-spacing: 0.04em;\n    transform: rotate(7deg);\n    box-shadow: 0 3px 0 rgba(20, 10, 31, 0.55);\n    transition: transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1);\n  }\n\n  .menu-btn:hover .sticker { transform: rotate(-4deg) scale(1.08); }\n\n  .menu-btn.is-busy { pointer-events: none; }\n\n  /* ================= BURBUJA DE PISTA ================= */\n\n  .hint-bubble {\n    position: relative;\n    display: flex;\n    align-items: center;\n    gap: 9px;\n    min-height: 52px;\n    margin-top: auto;\n    padding: 14px 12px 10px 10px;\n    border: 2.5px solid #6b4a2a;\n    border-radius: 12px;\n    background:\n      repeating-linear-gradient(112deg, rgba(122, 82, 48, 0.045) 0 2px, transparent 2px 9px),\n      linear-gradient(180deg, #fffdf0 0%, #f7e6bd 100%);\n    color: #3a2210;\n    box-shadow: 0 4px 0 #c9a870, 0 9px 16px rgba(90, 50, 20, 0.2);\n    transform: rotate(-1deg);\n    animation: btnIn 480ms cubic-bezier(0.34, 1.56, 0.64, 1) 420ms both;\n  }\n\n  .hint-bubble::after {\n    content: \"\";\n    position: absolute;\n    top: -12px;\n    left: 50%;\n    width: 72px;\n    height: 16px;\n    border: 1px solid rgba(180, 140, 70, 0.35);\n    background: rgba(255, 235, 170, 0.62);\n    box-shadow: 0 1px 2px rgba(90, 50, 20, 0.12);\n    transform: translateX(-50%) rotate(-2.5deg);\n    pointer-events: none;\n  }\n\n  .hint-spider {\n    display: grid;\n    place-items: center;\n    flex: 0 0 auto;\n    width: 28px;\n    height: 28px;\n    border: 2px solid #2a1608;\n    border-radius: 50%;\n    background: linear-gradient(180deg, #4d2f68, #33204a);\n    color: var(--gold);\n    box-shadow: 0 2px 0 rgba(20, 10, 31, 0.35);\n  }\n\n  .hint-spider svg { width: 17px; height: 17px; }\n\n  .hint-bubble p {\n    margin: 0;\n    font-size: clamp(0.68rem, 0.9vw, 0.76rem);\n    font-weight: 600;\n    line-height: 1.22;\n  }\n\n  .hint-bubble.is-pop { animation: hintPop 300ms cubic-bezier(0.34, 1.56, 0.64, 1); }\n\n  /* ================= AJUSTES ================= */\n\n  .back-btn {\n    display: inline-flex;\n    align-items: center;\n    gap: 6px;\n    min-height: 40px;\n    padding: 0 14px;\n    border: 2.5px solid #c9962e;\n    border-radius: 11px;\n    background: #241333;\n    color: var(--text);\n    font-size: 0.8rem;\n    font-weight: 700;\n    cursor: pointer;\n    box-shadow: 0 4px 0 #0f0718;\n    transition: transform 160ms, background 160ms, border-color 160ms;\n  }\n\n  .back-btn:hover { transform: translateX(-3px); background: #35204d; border-color: var(--gold); }\n  .back-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 #0f0718; }\n\n  .set-head {\n    display: flex;\n    align-items: center;\n    gap: 11px;\n    margin-bottom: 2px;\n  }\n\n  .set-title {\n    margin: 0;\n    font-family: \"Luckiest Guy\", \"Baloo 2\", fantasy;\n    font-size: clamp(1.25rem, 2vw, 1.5rem);\n    font-weight: 400;\n    letter-spacing: 0.03em;\n    color: #6a2a16;\n    text-shadow: 0 2px 0 rgba(201, 155, 79, 0.5);\n  }\n\n  .set-stack {\n    display: grid;\n    grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);\n    gap: 10px;\n    align-items: start;\n  }\n\n  .set-stack .set-card:nth-child(1) { grid-column: 1; grid-row: 1; }\n  .set-stack .set-card:nth-child(2) { grid-column: 1; grid-row: 2; }\n  .set-stack .set-card:nth-child(3) { grid-column: 2; grid-row: 1 / span 2; }\n\n  .set-card {\n    display: grid;\n    gap: 9px;\n    padding: 11px 14px 13px;\n    border: 3px solid #6b4225;\n    border-radius: 15px;\n    background:\n      repeating-linear-gradient(112deg, rgba(122, 82, 48, 0.05) 0 2px, transparent 2px 9px),\n      linear-gradient(180deg, #fff6dc, #f0d9a9);\n    color: #3a2210;\n    box-shadow: 0 5px 0 #7a4a22, 0 9px 16px rgba(0, 0, 0, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.8);\n  }\n\n  .set-label {\n    margin: 0;\n    color: #6a3d12;\n    font-size: 0.68rem;\n    font-weight: 800;\n    letter-spacing: 0.14em;\n    text-transform: uppercase;\n  }\n\n  .sound-row {\n    display: flex;\n    align-items: center;\n    flex-wrap: wrap;\n    gap: 10px 12px;\n  }\n\n  .toggle-btn {\n    min-width: 130px;\n    min-height: 42px;\n    padding: 0 14px;\n    border: 2.5px solid #2a1608;\n    border-radius: 10px;\n    background: linear-gradient(180deg, #3f6b2a, #2f5220);\n    color: #f2f8ec;\n    font-size: 0.8rem;\n    font-weight: 800;\n    cursor: pointer;\n    box-shadow: 0 4px 0 #1b3312, inset 0 1px 0 rgba(255, 255, 255, 0.2);\n    transition: transform 150ms, filter 150ms;\n  }\n\n  .toggle-btn:hover { transform: translateY(-2px); filter: brightness(1.08); }\n  .toggle-btn:active { transform: translateY(2px); box-shadow: 0 1px 0 #1b3312; }\n  .toggle-btn[aria-pressed=\"true\"] { background: linear-gradient(180deg, #d9442f, #a92e1c); color: #fff4e2; box-shadow: 0 4px 0 #5f1a0f, inset 0 1px 0 rgba(255, 255, 255, 0.18); }\n\n  .vol-label { font-size: 0.8rem; font-weight: 700; }\n\n  input[type=\"range\"] {\n    flex: 1 1 110px;\n    min-width: 0;\n    height: 34px;\n    appearance: none;\n    -webkit-appearance: none;\n    background: transparent;\n    cursor: pointer;\n  }\n\n  input[type=\"range\"]::-webkit-slider-runnable-track {\n    height: 12px;\n    border: 2.5px solid #3a2210;\n    border-radius: 999px;\n    background: linear-gradient(90deg, #c0580a var(--fill, 70%), #d8bd8f var(--fill, 70%));\n    box-shadow: inset 0 2px 4px rgba(58, 34, 16, 0.3);\n  }\n\n  input[type=\"range\"]::-moz-range-track {\n    height: 9px;\n    border: 2.5px solid #3a2210;\n    border-radius: 999px;\n    background: #d8bd8f;\n  }\n\n  input[type=\"range\"]::-moz-range-progress { height: 9px; border-radius: 999px; background: #c0580a; }\n\n  input[type=\"range\"]::-webkit-slider-thumb {\n    appearance: none;\n    -webkit-appearance: none;\n    width: 27px;\n    height: 27px;\n    margin-top: -10px;\n    border: 3px solid #2a1608;\n    border-radius: 50%;\n    background: radial-gradient(circle at 34% 30%, #ffe7a6, #ffb347 58%, #e08a1e);\n    box-shadow: 0 3px 0 rgba(42, 22, 8, 0.45), 0 0 0 3px rgba(255, 246, 220, 0.55);\n  }\n\n  input[type=\"range\"]::-moz-range-thumb {\n    width: 22px;\n    height: 22px;\n    border: 3px solid #2a1608;\n    border-radius: 50%;\n    background: #ffb347;\n  }\n\n  .vol-value { min-width: 48px; text-align: right; font-size: 0.92rem; font-weight: 800; }\n\n  .chip-row { display: flex; flex-wrap: wrap; gap: 8px; }\n\n  .chip {\n    min-height: 40px;\n    padding: 0 18px;\n    border: 2.5px solid #6b4225;\n    border-radius: 999px;\n    background: #fffaf0;\n    color: #3a2210;\n    font-size: 0.8rem;\n    font-weight: 800;\n    cursor: pointer;\n    box-shadow: 0 3px 0 #a07a45;\n    transition: transform 150ms, background 150ms, box-shadow 150ms;\n  }\n\n  .chip:hover { transform: translateY(-2px) rotate(-1deg); background: #fffdf6; }\n  .chip:active { transform: translateY(2px); box-shadow: 0 1px 0 #a07a45; }\n\n  .chip.is-active {\n    border-color: #2a1608;\n    background: linear-gradient(180deg, #ffd36f, #f09028);\n    color: #2a1200;\n    box-shadow: 0 3px 0 #8a4410, 0 0 0 3px rgba(240, 138, 36, 0.18);\n  }\n\n  .diff-text { margin: 0; min-height: 18px; color: #5a3a1c; font-size: 0.76rem; font-weight: 600; }\n\n  .controls-grid {\n    display: grid;\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n    gap: 6px 14px;\n  }\n\n  .control-row {\n    display: flex;\n    align-items: center;\n    justify-content: space-between;\n    gap: 8px;\n    min-width: 0;\n  }\n\n  .control-row .c-name { font-size: 0.76rem; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n\n  .keycap {\n    min-width: 96px;\n    min-height: 34px;\n    padding: 0 8px;\n    border: 2.5px solid #6b4225;\n    border-radius: 8px;\n    background: #fffaf0;\n    color: #3a2210;\n    font-size: 0.72rem;\n    font-weight: 800;\n    cursor: pointer;\n    box-shadow: 0 3px 0 #a07a45;\n    transition: transform 150ms, background 150ms;\n  }\n\n  .keycap:hover { background: #fff1c9; transform: translateY(-1px); }\n  .keycap:active { transform: translateY(2px); box-shadow: 0 1px 0 #a07a45; }\n  .keycap.is-listening { background: #ffd36f; border-color: #2a1608; animation: listenPulse 900ms ease-in-out infinite; }\n\n  .set-note { margin: 0; color: #5a3a1c; font-size: 0.7rem; line-height: 1.3; }\n\n  /* ================= MODAL ================= */\n\n  .modal {\n    position: fixed;\n    inset: 0;\n    z-index: 60;\n    display: grid;\n    place-items: center;\n    padding: 18px;\n    background: rgba(8, 3, 14, 0.74);\n    backdrop-filter: blur(7px);\n    opacity: 0;\n    visibility: hidden;\n    transition: opacity 240ms ease, visibility 240ms;\n  }\n\n  .modal.is-open { opacity: 1; visibility: visible; }\n\n  .modal-card {\n    position: relative;\n    width: min(420px, 100%);\n    padding: 22px 24px 24px;\n    border: 4px solid var(--ink);\n    border-radius: 24px;\n    background:\n      repeating-linear-gradient(112deg, rgba(122, 82, 48, 0.05) 0 2px, transparent 2px 9px),\n      linear-gradient(180deg, #fff8e6, #f0d9a9);\n    color: #3a2210;\n    text-align: center;\n    box-shadow: 0 10px 0 #7a4a22, 0 34px 70px rgba(0, 0, 0, 0.6);\n    transform: scale(0.88) rotate(-1.5deg);\n    transition: transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1);\n  }\n\n  .modal.is-open .modal-card { transform: scale(1) rotate(0deg); }\n\n  .modal-spider { width: 92px; height: 92px; margin: 0 auto 4px; display: block; animation: bob 3.2s ease-in-out infinite; }\n\n  .modal-card h2 { margin: 2px 0 4px; font-family: \"Luckiest Guy\", \"Baloo 2\", fantasy; font-weight: 400; font-size: 1.75rem; letter-spacing: 0.02em; color: #8a2f14; }\n  .modal-card p { margin: 0 0 16px; color: #5a3a1c; font-size: 0.82rem; line-height: 1.4; }\n  .modal-card p b { color: #8a2f14; }\n\n  .modal-actions { display: grid; gap: 9px; }\n\n  .btn {\n    min-height: 48px;\n    padding: 0 18px;\n    border: 3px solid var(--ink);\n    border-radius: 13px;\n    font-size: 0.88rem;\n    font-weight: 800;\n    cursor: pointer;\n    transition: transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 160ms, filter 160ms;\n  }\n\n  .btn-primary {\n    background: linear-gradient(180deg, #ffd979, #f7a63b 55%, #e8791f);\n    color: #2a1200;\n    box-shadow: 0 6px 0 #8a4410, inset 0 2px 0 rgba(255, 255, 255, 0.45);\n  }\n\n  .btn-primary:hover { transform: translateY(-2px); filter: brightness(1.05); box-shadow: 0 8px 0 #8a4410, inset 0 2px 0 rgba(255, 255, 255, 0.45); }\n  .btn-primary:active { transform: translateY(3px); box-shadow: 0 2px 0 #8a4410; }\n\n  .btn-quiet {\n    background: #241333;\n    color: var(--text);\n    box-shadow: 0 6px 0 #0f0718;\n  }\n\n  .btn-quiet:hover { transform: translateY(-2px); background: #35204d; }\n  .btn-quiet:active { transform: translateY(3px); box-shadow: 0 2px 0 #0f0718; }\n\n  /* ================= TOAST ================= */\n\n  .toast {\n    position: fixed;\n    z-index: 70;\n    left: 50%;\n    bottom: 22px;\n    padding: 10px 18px;\n    border: 2.5px solid #c9962e;\n    border-radius: 999px;\n    background: rgba(36, 19, 51, 0.96);\n    color: var(--gold);\n    font-size: 0.8rem;\n    font-weight: 700;\n    box-shadow: 0 5px 0 #0f0718, 0 14px 30px rgba(0, 0, 0, 0.4);\n    opacity: 0;\n    pointer-events: none;\n    transform: translate(-50%, 18px) scale(0.95);\n    transition: opacity 220ms, transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1);\n    max-width: calc(100vw - 32px);\n    text-align: center;\n  }\n\n  .toast.is-show { opacity: 1; transform: translate(-50%, 0) scale(1); }\n\n  /* ================= PART\u00cdCULAS DE CLIC ================= */\n\n  .burst-particle {\n    position: fixed;\n    z-index: 80;\n    width: 9px;\n    height: 9px;\n    border-radius: 2px;\n    pointer-events: none;\n    box-shadow: 0 0 6px rgba(255, 255, 255, 0.35);\n  }\n\n  /* ================= ANIMACIONES ================= */\n\n  @keyframes glowPulse { 0%, 100% { opacity: 0.82; } 50% { opacity: 1; } }\n  @keyframes beamShift { from { transform: rotate(-7deg) translateX(-2%); opacity: 0.7; } to { transform: rotate(-4deg) translateX(3%); opacity: 1; } }\n  @keyframes webSway { 0%, 100% { transform: rotate(0deg) scaleX(var(--flip, 1)); } 50% { transform: rotate(1.1deg) scaleX(var(--flip, 1)); } }\n  @keyframes flame { from { transform: translateX(-50%) scale(0.94, 1.04) rotate(-2deg); } to { transform: translateX(-50%) scale(1.06, 0.96) rotate(2deg); } }\n  @keyframes bob { 0%, 100% { transform: translateY(0) rotate(-1deg); } 50% { transform: translateY(-7px) rotate(1deg); } }\n  @keyframes dustRise { 0% { opacity: 0; transform: translate(0, 0) scale(0.7); } 12% { opacity: 0.65; } 70% { opacity: 0.4; } 100% { opacity: 0; transform: translate(var(--drift, 20px), -150px) scale(1.15); } }\n  @keyframes firefly { 0% { opacity: 0.25; transform: translate(0, 0) scale(0.8); } 45% { opacity: 1; } 100% { opacity: 0.4; transform: translate(var(--dx, 30px), var(--dy, -24px)) scale(1.15); } }\n  @keyframes stageIn { from { opacity: 0; transform: translateY(18px) scale(0.97); } to { opacity: 1; transform: none; } }\n  @keyframes boardIn { from { opacity: 0; transform: translateY(30px) rotate(1deg) scale(0.972); } to { opacity: 1; transform: rotate(-0.4deg); } }\n  @keyframes bookOpen { from { opacity: 0; transform: scaleX(0.93) translateY(6px); } to { opacity: 1; transform: none; } }\n  @keyframes viewIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }\n  @keyframes btnIn { from { opacity: 0; transform: translateY(12px) scale(0.96); } to { opacity: 1; transform: none; } }\n  @keyframes hintPop { 0% { transform: scale(0.97); } 55% { transform: scale(1.025) rotate(-0.4deg); } 100% { transform: scale(1); } }\n  @keyframes titleBob { 0%, 100% { transform: translateY(0) rotate(-0.3deg); } 50% { transform: translateY(-4px) rotate(0.3deg); } }\n  @keyframes jarFloat { 0%, 100% { transform: translateY(0) rotate(-0.4deg); } 50% { transform: translateY(-10px) rotate(0.4deg); } }\n  @keyframes jarBoing { 0% { transform: scale(1); } 28% { transform: scale(1.04, 0.95) rotate(-1.5deg); } 55% { transform: scale(0.97, 1.04) rotate(1.2deg); } 78% { transform: scale(1.02, 0.98); } 100% { transform: scale(1); } }\n  @keyframes listenPulse { 0%, 100% { box-shadow: 0 3px 0 #a07a45, 0 0 0 0 rgba(240, 138, 36, 0.45); } 50% { box-shadow: 0 3px 0 #a07a45, 0 0 0 6px rgba(240, 138, 36, 0); } }\n  @keyframes spiderSwing { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(7deg); } }\n  @keyframes blink { 0%, 92%, 100% { transform: scaleY(1); } 95%, 97% { transform: scaleY(0.08); } }\n  @keyframes crownWobble { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(4deg); } }\n  @keyframes legWave { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(7deg); } }\n  @keyframes bubbleRise { 0% { opacity: 0; transform: translateY(0) scale(0.5); } 12% { opacity: 0.7; } 80% { opacity: 0.5; } 100% { opacity: 0; transform: translateY(-215px) scale(1.1); } }\n  @keyframes twinkle { 0%, 100% { opacity: 0.2; transform: scale(0.75); } 50% { opacity: 0.95; transform: scale(1.1); } }\n\n  /* ================= RESPONSIVE ================= */\n\n  @media (max-width: 1000px) {\n    .layout {\n      grid-template-columns: 1fr;\n      gap: 0;\n      padding: clamp(12px, 2.6vw, 26px);\n    }\n\n    .layout { align-content: start; gap: 18px; }\n    .jar-wrap { width: min(34vw, 230px); }\n    .stage-caption { display: none; }\n    .board { max-width: 720px; margin: auto; }\n    .torch, .bottles { display: none; }\n    h1 { font-size: clamp(2.1rem, 5vw, 2.8rem); }\n\n    .set-stack { grid-template-columns: 1fr; }\n    .set-stack .set-card:nth-child(1),\n    .set-stack .set-card:nth-child(2),\n    .set-stack .set-card:nth-child(3) { grid-column: 1; grid-row: auto; }\n  }\n\n  @media (max-width: 700px) {\n    .layout { padding: 12px; }\n    .board { max-width: 560px; transform: none; animation-name: bookInMobile; }\n    .board::after { inset: -10px -12px -12px; border-radius: 16px; }\n    .board::before { inset: -4px -6px -8px; border-radius: 11px; }\n    .book-spine { top: -14px; bottom: -16px; width: 56px; }\n    .book-corner { width: 24px; height: 24px; }\n    .book-corner.tl { top: -10px; left: -12px; border-width: 3px 0 0 3px; border-radius: 10px 0 0 0; }\n    .book-corner.tr { top: -10px; right: -12px; border-width: 3px 3px 0 0; border-radius: 0 10px 0 0; }\n    .book-corner.bl { bottom: -12px; left: -12px; border-width: 0 0 3px 3px; border-radius: 0 0 0 10px; }\n    .book-corner.br { bottom: -12px; right: -12px; border-width: 0 3px 3px 0; border-radius: 0 0 10px 0; }\n    .bookmark { display: none; }\n    .wax-seal { display: none; }\n    .page-doodle { display: none; }\n\n    .book-spread { grid-template-columns: 1fr; min-height: 0; border-radius: 8px; }\n    .book-spread::after { display: none; }\n    .page { padding: 24px 22px 34px; }\n    .page-left { padding-right: 22px; }\n    .page-left::before { display: none; }\n    .page-right {\n      padding: 18px 22px 34px;\n      border-top: 1px dashed rgba(122, 82, 48, 0.28);\n    }\n    .page::after { display: none; }\n    .page-index { margin-bottom: 12px; }\n    h1 { font-size: clamp(2.1rem, 10vw, 2.8rem); }\n    .kicker { font-size: 0.56rem; letter-spacing: 0.16em; }\n    .subtitle { font-size: 0.78rem; }\n    .divider { margin: 10px 0 11px; }\n    .hint-bubble { margin-top: 16px; }\n    #settingsView { padding: 22px 22px 32px; }\n  }\n\n  @media (max-width: 560px) {\n    .layout { padding: max(10px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); }\n    .board { max-width: 480px; }\n    h1 { font-size: clamp(2rem, 10.5vw, 2.6rem); }\n    .kicker { font-size: 0.53rem; letter-spacing: 0.14em; }\n    .kicker svg { width: 13px; height: 13px; }\n    .subtitle { font-size: 0.74rem; }\n    .page { padding: 22px 18px 20px; }\n    .page-right { padding-top: 14px; }\n    .menu-btn { min-height: 54px; padding: 8px 10px; gap: 9px; border-radius: 12px; }\n    .menu-btn.hero { min-height: 66px; }\n    .menu-btn::before { inset: 3px; border-radius: 8px; }\n    .side-menu .menu-btn { min-height: 54px; }\n    .icon-tile { width: 34px; height: 34px; border-radius: 10px; }\n    .icon-tile svg { width: 18px; height: 18px; }\n    .side-menu .icon-tile { width: 32px; height: 32px; }\n    .side-menu .icon-tile svg { width: 17px; height: 17px; }\n    .hero .icon-tile { width: 40px; height: 40px; }\n    .btn-text strong,\n    .side-menu .btn-text strong { font-size: 0.86rem; }\n    .hero .btn-text strong { font-size: 1rem; }\n    .btn-text small,\n    .side-menu .btn-text small { font-size: 0.62rem; }\n    .hint-bubble { min-height: 46px; padding: 7px 10px 7px 8px; }\n    .hint-bubble p { font-size: 0.68rem; }\n    .hint-spider { width: 26px; height: 26px; }\n    .wax-seal { width: 42px; height: 42px; bottom: -22px; }\n    .wax-seal svg { width: 19px; height: 19px; }\n    .controls-grid { grid-template-columns: 1fr; }\n    .set-card { padding: 10px 11px 12px; }\n    #settingsView { padding: 20px 18px 28px; }\n    .modal-card { padding: 18px 18px 20px; }\n    .jar-wrap { width: min(38vw, 150px); }\n    .web { opacity: 0.2; }\n    @keyframes bookInMobile { from { opacity: 0; transform: translateY(20px) scale(0.98); } to { opacity: 1; transform: none; } }\n  }\n\n  @media (max-width: 380px) {\n    .btn-text small { white-space: normal; }\n    .page { padding: 16px 14px 20px; }\n    .page-right { padding-top: 12px; }\n    h1 { font-size: 1.95rem; }\n    .icon-tile { width: 30px; height: 30px; }\n    .icon-tile svg { width: 16px; height: 16px; }\n    .hero .icon-tile { width: 36px; height: 36px; }\n    .menu-btn,\n    .side-menu .menu-btn { min-height: 50px; padding: 7px 9px; gap: 8px; }\n    .menu-btn.hero { min-height: 62px; }\n    .side-menu { gap: 6px; }\n    .hint-bubble { margin-top: 12px; }\n  }\n\n  @media (max-height: 820px) and (min-width: 1001px) {\n    .layout { padding-top: 10px; padding-bottom: 10px; }\n    .book-spread { min-height: 500px; }\n    .page { padding: 22px 28px 32px; }\n    .page-left { padding-right: 42px; }\n    .page-right { padding-left: 42px; }\n    h1 { font-size: clamp(1.9rem, 3vw, 2.5rem); }\n    .divider { margin: 9px 0 10px; }\n    .menu-btn { min-height: 52px; padding: 7px 11px; }\n    .menu-btn.hero { min-height: 66px; }\n    .side-menu { gap: 6px; }\n    .side-menu .menu-btn { min-height: 52px; }\n    .side-menu .btn-text small { font-size: 0.6rem; line-height: 1; }\n    .icon-tile { width: 36px; height: 36px; border-radius: 10px; }\n    .icon-tile svg { width: 19px; height: 19px; }\n    .hero .icon-tile { width: 42px; height: 42px; }\n    .btn-text small { font-size: 0.65rem; }\n    .hint-bubble { min-height: 46px; padding: 7px 10px; }\n    .hint-bubble p { font-size: 0.72rem; }\n    .jar-wrap { width: min(100%, 430px); }\n    #settingsView { padding: 22px 30px 30px; }\n    .set-stack { gap: 8px; }\n    .set-card { padding: 9px 12px 11px; gap: 7px; }\n  }\n\n  @media (max-height: 660px) and (min-width: 1001px) {\n    .layout { padding-top: 12px; padding-bottom: 12px; }\n    .book-spread { min-height: 470px; }\n    .page { padding: 18px 24px 28px; }\n    .page-left { padding-right: 36px; }\n    .page-right { padding-left: 36px; }\n    h1 { font-size: clamp(1.8rem, 3.2vw, 2.3rem); }\n    .divider { margin: 8px 0; }\n    .menu-btn { min-height: 48px; padding: 6px 10px; }\n    .menu-btn.hero { min-height: 60px; }\n    .side-menu { gap: 5px; }\n    .side-menu .menu-btn { min-height: 48px; }\n    .side-menu .btn-text small { font-size: 0.58rem; line-height: 0.98; }\n    .icon-tile { width: 32px; height: 32px; }\n    .icon-tile svg { width: 17px; height: 17px; }\n    .hero .icon-tile { width: 38px; height: 38px; }\n    .btn-text small { font-size: 0.62rem; }\n    .hint-bubble { min-height: 42px; padding: 6px 9px; }\n    .hint-bubble p { font-size: 0.68rem; }\n    .jar-wrap { width: min(100%, 410px); }\n    #settingsView { padding: 18px 24px 24px; }\n    .set-card { padding: 8px 11px 10px; }\n  }\n\n  /* ================= DETALLES DEL FRASCO ================= */\n\n  .hanging-spider {\n    position: absolute;\n    top: -30px;\n    right: 34px;\n    z-index: 4;\n    width: 44px;\n    height: 78px;\n    transform-origin: top center;\n    animation: spiderSwing 5.5s ease-in-out infinite;\n    pointer-events: none;\n    filter: drop-shadow(0 6px 8px rgba(0, 0, 0, 0.35));\n  }\n\n  .thread {\n    position: absolute;\n    top: 0;\n    left: 50%;\n    width: 2px;\n    height: 26px;\n    transform: translateX(-50%);\n    background: linear-gradient(#f3e7cd, rgba(232, 220, 192, 0.35));\n  }\n\n  .hanging-spider svg {\n    position: absolute;\n    top: 24px;\n    left: 0;\n    width: 100%;\n    height: auto;\n  }\n\n  .eye {\n    transform-box: fill-box;\n    transform-origin: center;\n    animation: blink 6.8s ease-in-out infinite;\n  }\n\n  .crown {\n    transform-box: fill-box;\n    transform-origin: 50% 100%;\n    animation: crownWobble 4.2s ease-in-out infinite;\n  }\n\n  .leg-wave {\n    transform-box: fill-box;\n    transform-origin: 100% 100%;\n    animation: legWave 3.6s ease-in-out infinite;\n  }\n\n  .bubble {\n    fill: rgba(190, 235, 245, 0.4);\n    stroke: #d9f6ff;\n    stroke-width: 1.4;\n    transform-box: fill-box;\n    transform-origin: center;\n    animation: bubbleRise var(--dur, 8s) linear var(--d, 0s) infinite;\n  }\n\n  .twinkle {\n    transform-box: fill-box;\n    transform-origin: center;\n    animation: twinkle 4.5s ease-in-out var(--d, 0s) infinite;\n  }\n\n  @media (max-width: 560px) {\n    .hanging-spider { top: -22px; right: 16px; width: 34px; height: 62px; }\n    .thread { height: 20px; }\n    .hanging-spider svg { top: 18px; }\n  }\n\n  /* ================= REFINAMIENTOS ================= */\n\n  .board .page .btn-text small { font-size: 0.78rem; white-space: normal; overflow: visible; line-height: 1.12; }\n  .board .page .hero .btn-text small { font-size: 0.78rem; text-wrap: balance; }\n  .board .page .btn-text strong { font-size: clamp(0.95rem, 1.2vw, 1.05rem); }\n  .board .page .hero .btn-text strong { font-size: clamp(1.1rem, 1.5vw, 1.3rem); }\n  .board .page-index { font-size: 0.72rem; }\n  .board .kicker { font-size: 0.7rem; }\n  .board .subtitle { font-size: 0.92rem; }\n  .board .hint-bubble p { font-size: 0.86rem; }\n  .board .set-label { font-size: 0.74rem; }\n  .board .set-note { font-size: 0.78rem; }\n  .board .diff-text { font-size: 0.82rem; }\n  .board .control-row .c-name { font-size: 0.84rem; }\n  .board .keycap { font-size: 0.78rem; }\n  .board .toggle-btn, .board .chip, .board .back-btn { font-size: 0.88rem; }\n  .stage-caption { font-size: 0.8rem; }\n  .sticker { font-size: 0.68rem; }\n\n  .trail {\n    display: grid;\n    flex: none;\n    grid-template-columns: minmax(0, 1fr);\n    gap: 10px;\n    min-width: 0;\n    max-width: 100%;\n    overflow: hidden;\n    margin: 14px 0 12px;\n    padding: 11px 13px 12px;\n    border: 2.5px dashed rgba(107, 74, 42, 0.45);\n    border-radius: 14px;\n    background: rgba(255, 246, 220, 0.55);\n    color: #3a2210;\n  }\n\n  .trail > * { min-width: 0; }\n\n  .trail-head {\n    display: flex;\n    flex-wrap: wrap;\n    align-items: baseline;\n    justify-content: space-between;\n    gap: 4px 8px;\n    min-width: 0;\n    color: #6a3d12;\n    font-size: 0.74rem;\n    font-weight: 800;\n    letter-spacing: 0.12em;\n    text-transform: uppercase;\n  }\n\n  .trail-head span { min-width: 0; }\n\n  .trail-head b { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #8a2f14; font-size: 0.9rem; letter-spacing: 0.01em; text-transform: none; }\n\n  .trail-dots { display: flex; align-items: center; width: 100%; min-width: 0; margin: 0; padding: 0; list-style: none; }\n  .trail-dots li { display: flex; flex: 1 1 0; align-items: center; min-width: 0; overflow: hidden; }\n  .trail-dots li:last-child { flex: 0 0 auto; }\n  .trail-dots li:not(:last-child)::after { content: \"\"; flex: 1 1 0; min-width: 0; height: 3px; margin: 0 clamp(1px, 0.25vw, 3px); border-radius: 2px; background: rgba(107, 74, 42, 0.25); }\n  .trail-dots li.is-done:not(:last-child)::after { background: #c0580a; }\n\n  .trail-dots .dot {\n    position: relative;\n    flex: 0 1 auto;\n    width: clamp(12px, 1.2vw, 22px);\n    height: clamp(12px, 1.2vw, 22px);\n    border: 2.5px solid #6b4a2a;\n    border-radius: 50%;\n    background: #f1e2bd;\n  }\n\n  .trail-dots .is-done .dot { border-color: #2a1608; background: #e39a21; }\n  .trail-dots .is-done .dot::after { content: \"\"; position: absolute; left: 30%; top: 12%; width: 22%; height: 42%; border: solid #2a1200; border-width: 0 2.5px 2.5px 0; transform: rotate(40deg); }\n  .trail-dots .is-current .dot { border-color: #2a1608; background: #f08a24; box-shadow: 0 0 0 4px rgba(240, 138, 36, 0.28); animation: dotPulse 1.8s ease-in-out infinite; }\n  .trail-dots .is-locked .dot { border-style: dashed; opacity: 0.7; }\n\n  .trail-stats { display: flex; flex-wrap: wrap; gap: 6px 10px; min-width: 0; margin: 0; font-size: 0.84rem; font-weight: 600; }\n  .trail-stats span { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; white-space: normal; }\n  .trail-stats b { font-weight: 800; }\n  .trail-stats i { display: inline-block; flex: none; width: 12px; height: 12px; border: 2px solid #2a1608; }\n  .trail-stats .coin { border-radius: 50%; background: #ffcf6b; }\n  .trail-stats .gem { border-radius: 2px; background: #6fd6c4; transform: rotate(45deg) scale(0.9); }\n\n  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }\n\n  @keyframes dotPulse { 0%, 100% { box-shadow: 0 0 0 3px rgba(240, 138, 36, 0.3); } 50% { box-shadow: 0 0 0 7px rgba(240, 138, 36, 0); } }\n\n  @media (pointer: coarse) {\n    .board .keycap, .board .chip, .board .toggle-btn, .board .back-btn { min-height: 44px; }\n  }\n\n  @media (hover: none) {\n    .menu-btn:hover { transform: none; border-color: #2a1608; background: linear-gradient(180deg, #4d2f68 0%, #33204a 100%); }\n    .menu-btn.hero:hover { background: linear-gradient(180deg, #ffd979 0%, #f7a63b 52%, #e8791f 100%); }\n    .menu-btn:hover .icon-tile, .hero:hover .icon-tile { transform: none; }\n    .menu-btn:hover .sticker { transform: rotate(7deg); }\n    .jar-wrap:hover { transform: none; }\n  }\n\n  @media (max-width: 1000px) and (max-height: 560px) {\n    .stage { position: absolute; inset: 0; z-index: -1; display: block; pointer-events: none; opacity: 0.3; }\n    .jar-wrap { position: absolute; right: -4%; bottom: -6%; width: min(36vw, 300px); pointer-events: auto; }\n  }\n\n  @media (max-width: 380px) {\n    .hanging-spider { display: none; }\n    .trail-dots .dot { width: clamp(12px, 4.5vw, 18px); height: clamp(12px, 4.5vw, 18px); }\n    .trail-dots .is-done .dot::after { left: 28%; top: 6%; }\n  }\n\n  @media (prefers-reduced-motion: reduce) {\n    *, *::before, *::after {\n      animation-duration: 0.01ms !important;\n      animation-iteration-count: 1 !important;\n      transition-duration: 0.01ms !important;\n    }\n  }\n\n.board .control-row .c-name{white-space:normal;line-height:1.1}.board .keycap{min-width:84px}\n\n/* sin desplazamientos al pasar o pulsar: evita el parpadeo en el borde de los botones */\n.jar-wrap:hover,.jar-wrap:active,.menu-btn:hover,.menu-btn:active,.back-btn:hover,.back-btn:active,.toggle-btn:hover,.toggle-btn:active,.chip:hover,.chip:active,.keycap:hover,.keycap:active,.btn-primary:hover,.btn-primary:active,.btn-quiet:hover,.btn-quiet:active{transform:none !important}\n.menu-btn:active,.chip:active,.keycap:active,.btn-primary:active,.btn-quiet:active,.toggle-btn:active,.back-btn:active{filter:brightness(.92)}\n.menu-btn::after{pointer-events:none}\n.menu-btn,.menu-btn *{-webkit-tap-highlight-color:transparent}\n";
const M3_HTML = "<div class=\"m3root\">\n<div class=\"world\" id=\"world\">\n  <div class=\"bg-glow parallax\" style=\"--d: 6\" aria-hidden=\"true\"></div>\n  <div class=\"beam parallax\" style=\"--d: 10\" aria-hidden=\"true\"></div>\n  <div class=\"dust-layer\" id=\"dustLayer\" aria-hidden=\"true\"></div>\n  <div class=\"firefly-layer\" id=\"fireflyLayer\" aria-hidden=\"true\"></div>\n\n  <svg class=\"cave-top\" viewBox=\"0 0 1440 130\" preserveAspectRatio=\"none\" aria-hidden=\"true\">\n    <path fill=\"#1c0e2b\" opacity=\".55\" d=\"M0 0h1440v22l-70 58-34-48-78 38-42-44-88 62-40-50-76 34-32-38-92 54-44-44-84 30-38-36-92 52-46-48-86 36-36-40-96 58-42-46-80 34-36-40-90 54-44-46-82 30-34-34-88 50-40-42-78 32-34-36-90 48-36-40V0Z\"/>\n    <path fill=\"#120819\" d=\"M0 0h1440v14l-58 50-28-40-66 30-34-34-74 48-32-38-64 26-28-30-78 44-38-36-72 24-30-28-80 42-38-38-74 28-32-32-82 46-38-38-76 26-32-30-80 42-38-38-74 26-32-30-82 44-38-36-72 24-30-28-80 40-34-34-70 22L0 26Z\"/>\n    <path stroke=\"#c9962e\" stroke-opacity=\".14\" stroke-width=\"2\" fill=\"none\" d=\"M0 18h1440\"/>\n  </svg>\n\n  <svg class=\"cave-bottom\" viewBox=\"0 0 1440 150\" preserveAspectRatio=\"none\" aria-hidden=\"true\">\n    <path fill=\"#1c0e2b\" opacity=\".6\" d=\"M0 150V96l58-38 54 22 62-30 50 24 74-34 48 28 66-26 52 30 76-38 50 26 70-24 48 28 66-32 46 26 74-22 48 30 68-34 52 26 62-20 44 26 72-30 52 30 60-24 46 28 70-32 50 26 64-22 42 26 60-24V150Z\"/>\n    <path fill=\"#0d0616\" d=\"M0 150v-30l52-30 46 20 58-26 44 22 66-28 44 24 58-22 46 26 68-30 44 22 62-20 42 24 58-26 40 20 64-18 42 24 60-26 46 22 56-18 40 22 64-24 46 26 54-20 40 24 62-26 44 22 56-18 38 22 52-20V150Z\"/>\n  </svg>\n\n  <svg class=\"web web-tl\" viewBox=\"0 0 220 220\" aria-hidden=\"true\" style=\"--flip: 1\">\n    <g fill=\"none\" stroke=\"#f3e7cd\" stroke-width=\"1.6\">\n      <path d=\"M0 0 L200 200 M0 0 L120 210 M0 0 L210 120 M0 0 L60 210 M0 0 L210 60\"/>\n      <path d=\"M34 0 Q60 48 0 34 M76 0 Q118 78 0 76 M118 0 Q168 110 0 118 M158 0 Q196 150 0 158\"/>\n    </g>\n  </svg>\n  <svg class=\"web web-tr\" viewBox=\"0 0 220 220\" aria-hidden=\"true\" style=\"--flip: -1\">\n    <g fill=\"none\" stroke=\"#f3e7cd\" stroke-width=\"1.6\">\n      <path d=\"M0 0 L200 200 M0 0 L120 210 M0 0 L210 120 M0 0 L60 210 M0 0 L210 60\"/>\n      <path d=\"M34 0 Q60 48 0 34 M76 0 Q118 78 0 76 M118 0 Q168 110 0 118 M158 0 Q196 150 0 158\"/>\n    </g>\n  </svg>\n\n  <div class=\"torch torch-left\" aria-hidden=\"true\"><span class=\"flame\"></span></div>\n  <div class=\"torch torch-right\" aria-hidden=\"true\"><span class=\"flame\"></span></div>\n\n  <svg class=\"bottles parallax\" style=\"--d: 5\" viewBox=\"0 0 170 190\" aria-hidden=\"true\">\n    <defs>\n      <linearGradient id=\"potionA\" x1=\"0\" x2=\"1\"><stop offset=\"0\" stop-color=\"#6fd6c4\"/><stop offset=\"1\" stop-color=\"#2f8f86\"/></linearGradient>\n      <linearGradient id=\"potionB\" x1=\"0\" x2=\"1\"><stop offset=\"0\" stop-color=\"#ff9d7a\"/><stop offset=\"1\" stop-color=\"#c9432f\"/></linearGradient>\n      <linearGradient id=\"potionC\" x1=\"0\" x2=\"1\"><stop offset=\"0\" stop-color=\"#c99bff\"/><stop offset=\"1\" stop-color=\"#7b4bc4\"/></linearGradient>\n    </defs>\n    <ellipse cx=\"85\" cy=\"178\" rx=\"72\" ry=\"10\" fill=\"#000\" opacity=\".4\"/>\n    <g opacity=\".95\">\n      <rect x=\"18\" y=\"98\" width=\"34\" height=\"72\" rx=\"12\" fill=\"url(#potionA)\" stroke=\"#140a1f\" stroke-width=\"3\"/>\n      <rect x=\"26\" y=\"86\" width=\"18\" height=\"16\" rx=\"4\" fill=\"#bfe6f2\" opacity=\".7\" stroke=\"#140a1f\" stroke-width=\"2.5\"/>\n      <rect x=\"25\" y=\"112\" width=\"8\" height=\"30\" rx=\"4\" fill=\"#fff\" opacity=\".35\"/>\n      <rect x=\"64\" y=\"116\" width=\"40\" height=\"54\" rx=\"12\" fill=\"url(#potionB)\" stroke=\"#140a1f\" stroke-width=\"3\"/>\n      <rect x=\"76\" y=\"104\" width=\"16\" height=\"16\" rx=\"4\" fill=\"#bfe6f2\" opacity=\".7\" stroke=\"#140a1f\" stroke-width=\"2.5\"/>\n      <rect x=\"73\" y=\"128\" width=\"9\" height=\"24\" rx=\"4\" fill=\"#fff\" opacity=\".3\"/>\n      <rect x=\"118\" y=\"130\" width=\"30\" height=\"40\" rx=\"10\" fill=\"url(#potionC)\" stroke=\"#140a1f\" stroke-width=\"3\"/>\n      <rect x=\"126\" y=\"120\" width=\"14\" height=\"13\" rx=\"4\" fill=\"#bfe6f2\" opacity=\".7\" stroke=\"#140a1f\" stroke-width=\"2.5\"/>\n      <circle cx=\"35\" cy=\"140\" r=\"3\" fill=\"#d9fff7\" opacity=\".7\"/>\n      <circle cx=\"84\" cy=\"148\" r=\"3\" fill=\"#ffe2d8\" opacity=\".7\"/>\n      <circle cx=\"133\" cy=\"150\" r=\"2.5\" fill=\"#e9dcff\" opacity=\".8\"/>\n    </g>\n  </svg>\n\n  <div class=\"layout\">\n    <section class=\"stage\" aria-label=\"La reina ara\u00f1a te espera en su frasco\">\n      <div class=\"jar-wrap\" id=\"jar\" role=\"button\" tabindex=\"0\" aria-label=\"Saludar a la reina ara\u00f1a\" title=\"Toca el frasco\">\n        <div class=\"jar-float\">\n          <svg class=\"jar\" viewBox=\"0 0 460 660\" aria-hidden=\"true\">\n            <defs>\n              <linearGradient id=\"glass\" x1=\"0\" x2=\"1\">\n                <stop offset=\"0\" stop-color=\"#9fd6e8\" stop-opacity=\".34\"/>\n                <stop offset=\".5\" stop-color=\"#9fd6e8\" stop-opacity=\".08\"/>\n                <stop offset=\"1\" stop-color=\"#9fd6e8\" stop-opacity=\".28\"/>\n              </linearGradient>\n              <radialGradient id=\"jarGlow\" cx=\".5\" cy=\".6\" r=\".6\">\n                <stop offset=\"0\" stop-color=\"#ffb347\" stop-opacity=\".55\"/>\n                <stop offset=\"1\" stop-color=\"#ffb347\" stop-opacity=\"0\"/>\n              </radialGradient>\n              <linearGradient id=\"cork\" x1=\"0\" x2=\"1\">\n                <stop offset=\"0\" stop-color=\"#b5793f\"/>\n                <stop offset=\"1\" stop-color=\"#7a4a22\"/>\n              </linearGradient>\n              <radialGradient id=\"bodyShade\" cx=\".38\" cy=\".3\" r=\".85\">\n                <stop offset=\"0\" stop-color=\"#8fb9d6\" stop-opacity=\".12\"/>\n                <stop offset=\".7\" stop-color=\"#1b0f2a\" stop-opacity=\".16\"/>\n                <stop offset=\"1\" stop-color=\"#1b0f2a\" stop-opacity=\".34\"/>\n              </radialGradient>\n            </defs>\n\n            <ellipse cx=\"230\" cy=\"632\" rx=\"196\" ry=\"22\" fill=\"#000\" opacity=\".5\"/>\n            <ellipse cx=\"230\" cy=\"400\" rx=\"214\" ry=\"236\" fill=\"url(#jarGlow)\"/>\n\n            <!-- corcho -->\n            <rect x=\"150\" y=\"14\" width=\"160\" height=\"48\" rx=\"11\" fill=\"url(#cork)\" stroke=\"#4a2a10\" stroke-width=\"3.5\"/>\n            <path d=\"M160 29h140M160 43h140\" stroke=\"#4a2a10\" stroke-width=\"2\" opacity=\".45\"/>\n            <rect x=\"158\" y=\"20\" width=\"60\" height=\"8\" rx=\"4\" fill=\"#e7b57c\" opacity=\".4\"/>\n\n            <!-- cuerpo del frasco -->\n            <path d=\"M165 60h130v34c0 18 8 26 38 44 62 36 88 78 88 150v270c0 38-30 56-80 56H119c-50 0-80-18-80-56V288c0-72 26-114 88-150 30-18 38-26 38-44z\" fill=\"url(#glass)\" stroke=\"#bfe6f2\" stroke-width=\"4\" stroke-opacity=\".72\"/>\n            <path d=\"M165 60h130v34c0 18 8 26 38 44 62 36 88 78 88 150v270c0 38-30 56-80 56H119c-50 0-80-18-80-56V288c0-72 26-114 88-150 30-18 38-26 38-44z\" fill=\"url(#bodyShade)\"/>\n\n            <!-- telara\u00f1a interior -->\n            <g stroke=\"#e8dcc0\" stroke-width=\"1.7\" fill=\"none\" opacity=\".24\">\n              <path d=\"M76 206l154 148 150-148M76 334l154 20 150-20M116 520l114-166 114 166\"/>\n              <path d=\"M124 248q106 38 212 0M104 302q126 54 252 0M99 400q131 58 262 0\"/>\n            </g>\n            <line x1=\"230\" y1=\"148\" x2=\"230\" y2=\"322\" stroke=\"#e8dcc0\" stroke-width=\"2\" opacity=\".45\"/>\n\n            <!-- burbujas -->\n            <g aria-hidden=\"true\">\n              <circle class=\"bubble\" cx=\"150\" cy=\"520\" r=\"7\" style=\"--dur: 6.5s; --d: 0s\"/>\n              <circle class=\"bubble\" cx=\"190\" cy=\"545\" r=\"4.5\" style=\"--dur: 8s; --d: 1.1s\"/>\n              <circle class=\"bubble\" cx=\"285\" cy=\"540\" r=\"6\" style=\"--dur: 7.2s; --d: 2.2s\"/>\n              <circle class=\"bubble\" cx=\"255\" cy=\"515\" r=\"4\" style=\"--dur: 9s; --d: 3.4s\"/>\n              <circle class=\"bubble\" cx=\"320\" cy=\"530\" r=\"5\" style=\"--dur: 7.8s; --d: 4.2s\"/>\n              <circle class=\"bubble\" cx=\"120\" cy=\"500\" r=\"4\" style=\"--dur: 8.6s; --d: 2.8s\"/>\n            </g>\n\n            <!-- destellos -->\n            <g fill=\"#ffe28a\" class=\"twinkles\">\n              <path class=\"twinkle\" d=\"M112 226l3 8 8 3-8 3-3 8-3-8-8-3 8-3z\" style=\"--d: 0s\"/>\n              <path class=\"twinkle\" d=\"M338 258l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5z\" style=\"--d: 1.4s\"/>\n              <circle class=\"twinkle\" cx=\"300\" cy=\"330\" r=\"2.6\" style=\"--d: .7s\"/>\n              <circle class=\"twinkle\" cx=\"170\" cy=\"300\" r=\"2.2\" style=\"--d: 2s\"/>\n            </g>\n\n            <!-- la reina ara\u00f1a -->\n            <g class=\"spider\" transform=\"translate(230 362)\">\n              <g class=\"legs\" fill=\"none\" stroke=\"#160b24\" stroke-width=\"8\" stroke-linecap=\"round\">\n                <path class=\"leg-wave\" d=\"M-28 -8C-54 -20 -68 -40 -80 -60\"/>\n                <path d=\"M-33 4C-60 -2 -80 -16 -95 -28\"/>\n                <path d=\"M-35 16C-64 18 -84 30 -98 42\"/>\n                <path d=\"M-29 34C-52 48 -62 66 -68 84\"/>\n                <path d=\"M28 -8C54 -20 68 -40 80 -60\"/>\n                <path d=\"M33 4C60 -2 80 -16 95 -28\"/>\n                <path d=\"M35 16C64 18 84 30 98 42\"/>\n                <path d=\"M29 34C52 48 62 66 68 84\"/>\n              </g>\n              <g fill=\"none\" stroke=\"#5a3a78\" stroke-width=\"2\" stroke-linecap=\"round\" opacity=\".55\">\n                <path d=\"M-36 10C-58 8 -76 -4 -88 -14\"/>\n                <path d=\"M-38 24C-62 28 -78 38 -88 48\"/>\n                <path d=\"M36 10C58 8 76 -4 88 -14\"/>\n                <path d=\"M38 24C62 28 78 38 88 48\"/>\n              </g>\n\n              <ellipse cx=\"0\" cy=\"34\" rx=\"44\" ry=\"49\" fill=\"#2b1740\" stroke=\"#160b24\" stroke-width=\"5\"/>\n              <ellipse cx=\"0\" cy=\"29\" rx=\"28\" ry=\"31\" fill=\"#3c2458\" opacity=\".9\"/>\n              <path d=\"M0 12l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z\" fill=\"#ffcf6b\" opacity=\".62\"/>\n              <circle cx=\"-20\" cy=\"44\" r=\"2.8\" fill=\"#ffe28a\" opacity=\".55\"/>\n              <circle cx=\"20\" cy=\"44\" r=\"2.8\" fill=\"#ffe28a\" opacity=\".55\"/>\n\n              <!-- cabeza -->\n              <circle cx=\"0\" cy=\"-16\" r=\"32\" fill=\"#33204a\" stroke=\"#160b24\" stroke-width=\"5\"/>\n              <circle cx=\"-12\" cy=\"-25\" r=\"1.8\" fill=\"#6fd6c4\" opacity=\".6\"/>\n              <circle cx=\"12\" cy=\"-25\" r=\"1.8\" fill=\"#6fd6c4\" opacity=\".6\"/>\n\n              <!-- ojos saltones -->\n              <g class=\"eye eye-l\" style=\"animation-delay: .8s\">\n                <ellipse cx=\"-13\" cy=\"-20\" rx=\"11.5\" ry=\"12.5\" fill=\"#fff8ea\" stroke=\"#160b24\" stroke-width=\"3\"/>\n                <g id=\"pupilL\" transform=\"translate(-13 -20)\">\n                  <circle r=\"5.4\" fill=\"#160b24\"/>\n                  <circle cx=\"-1.6\" cy=\"-1.8\" r=\"1.5\" fill=\"#fff\"/>\n                </g>\n              </g>\n              <g class=\"eye eye-r\" style=\"animation-delay: 3.9s\">\n                <ellipse cx=\"13\" cy=\"-20\" rx=\"11.5\" ry=\"12.5\" fill=\"#fff8ea\" stroke=\"#160b24\" stroke-width=\"3\"/>\n                <g id=\"pupilR\" transform=\"translate(13 -20)\">\n                  <circle r=\"5.4\" fill=\"#160b24\"/>\n                  <circle cx=\"-1.6\" cy=\"-1.8\" r=\"1.5\" fill=\"#fff\"/>\n                </g>\n              </g>\n              <circle cx=\"-24\" cy=\"-32\" r=\"3\" fill=\"#ffcf6b\"/>\n              <circle cx=\"24\" cy=\"-32\" r=\"3\" fill=\"#ffcf6b\"/>\n              <circle cx=\"-32\" cy=\"-24\" r=\"2.2\" fill=\"#ffcf6b\" opacity=\".75\"/>\n              <circle cx=\"32\" cy=\"-24\" r=\"2.2\" fill=\"#ffcf6b\" opacity=\".75\"/>\n\n              <!-- sonrisa y colmillos -->\n              <path d=\"M-9 0Q0 9 9 0\" fill=\"none\" stroke=\"#160b24\" stroke-width=\"3\" stroke-linecap=\"round\"/>\n              <path d=\"M-6 3l3 6 3-6M1 3l3 5 3-5\" fill=\"#fff8ea\" stroke=\"#160b24\" stroke-width=\"1.4\"/>\n              <circle cx=\"-22\" cy=\"-2\" r=\"4.5\" fill=\"#e0563f\" opacity=\".28\"/>\n              <circle cx=\"22\" cy=\"-2\" r=\"4.5\" fill=\"#e0563f\" opacity=\".28\"/>\n\n              <!-- corona -->\n              <g class=\"crown\">\n                <path d=\"M-24 -46l2 -17 9 9 11 -16 11 16 9 -9 2 17z\" fill=\"#ffcf6b\" stroke=\"#160b24\" stroke-width=\"3\" stroke-linejoin=\"round\"/>\n                <rect x=\"-24\" y=\"-48\" width=\"48\" height=\"7\" rx=\"3.5\" fill=\"#f0a92e\" stroke=\"#160b24\" stroke-width=\"2.5\"/>\n                <circle cx=\"0\" cy=\"-55\" r=\"3.2\" fill=\"#e0563f\" stroke=\"#160b24\" stroke-width=\"1.5\"/>\n                <circle cx=\"-13\" cy=\"-50\" r=\"2.4\" fill=\"#6fd6c4\" stroke=\"#160b24\" stroke-width=\"1.2\"/>\n                <circle cx=\"13\" cy=\"-50\" r=\"2.4\" fill=\"#6fd6c4\" stroke=\"#160b24\" stroke-width=\"1.2\"/>\n              </g>\n\n              <!-- mo\u00f1o -->\n              <g>\n                <path d=\"M0 8l-18 -8 3 15z\" fill=\"#e0563f\" stroke=\"#160b24\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/>\n                <path d=\"M0 8l18 -8 -3 15z\" fill=\"#e0563f\" stroke=\"#160b24\" stroke-width=\"2.5\" stroke-linejoin=\"round\"/>\n                <circle cx=\"0\" cy=\"8\" r=\"4.6\" fill=\"#ffcf6b\" stroke=\"#160b24\" stroke-width=\"2\"/>\n              </g>\n            </g>\n\n            <!-- etiqueta -->\n            <g transform=\"translate(230 574)\">\n              <rect x=\"-124\" y=\"-34\" width=\"248\" height=\"68\" rx=\"11\" fill=\"#f1e2bd\" stroke=\"#5a3a1c\" stroke-width=\"3.5\"/>\n              <rect x=\"-116\" y=\"-27\" width=\"232\" height=\"54\" rx=\"7\" fill=\"none\" stroke=\"#a07a45\" stroke-width=\"1.5\" stroke-dasharray=\"3 4\"/>\n              <text x=\"0\" y=\"-4\" text-anchor=\"middle\" font-family=\"'Luckiest Guy', 'Cinzel', serif\" font-size=\"21\" fill=\"#3a2210\" letter-spacing=\"1\">LA CUEVA</text>\n              <text x=\"0\" y=\"21\" text-anchor=\"middle\" font-family=\"'Luckiest Guy', 'Cinzel', serif\" font-size=\"19\" fill=\"#3a2210\" letter-spacing=\"1\">DE LA REINA</text>\n            </g>\n\n            <!-- brillos del cristal -->\n            <path d=\"M84 300c0-52 18-88 60-116\" stroke=\"#fff\" stroke-width=\"10\" stroke-linecap=\"round\" fill=\"none\" opacity=\".38\"/>\n            <path d=\"M78 366v186\" stroke=\"#fff\" stroke-width=\"8\" stroke-linecap=\"round\" opacity=\".18\"/>\n            <path d=\"M338 286c6 22 8 48 8 82\" stroke=\"#fff\" stroke-width=\"6\" stroke-linecap=\"round\" opacity=\".16\"/>\n            <rect x=\"152\" y=\"86\" width=\"156\" height=\"14\" rx=\"7\" fill=\"#bfe6f2\" opacity=\".32\"/>\n          </svg>\n        </div>\n      </div>\n      <p class=\"stage-caption\">Toca el frasco\u2026 <b>la reina no muerde</b> (casi nunca).</p>\n    </section>\n\n    <main class=\"board\" aria-labelledby=\"menu-title\">\n      <span class=\"book-spine\" aria-hidden=\"true\"></span>\n      <span class=\"book-corner tl\" aria-hidden=\"true\"></span>\n      <span class=\"book-corner tr\" aria-hidden=\"true\"></span>\n      <span class=\"book-corner bl\" aria-hidden=\"true\"></span>\n      <span class=\"book-corner br\" aria-hidden=\"true\"></span>\n      <span class=\"bookmark\" aria-hidden=\"true\"></span>\n      <span class=\"wax-seal\" aria-hidden=\"true\">\n        <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><ellipse cx=\"12\" cy=\"13\" rx=\"3.6\" ry=\"4.6\"/><path d=\"M9 10L4 6M9 13l-5 1M9.5 16l-4 4M15 10l5-4M15 13l5 1M14.5 16l4 4\"/></svg>\n      </span>\n\n      <div class=\"hanging-spider\" aria-hidden=\"true\">\n        <span class=\"thread\"></span>\n        <svg viewBox=\"0 0 60 74\">\n          <g stroke=\"#160b24\" stroke-width=\"3.4\" stroke-linecap=\"round\" fill=\"none\">\n            <path d=\"M24 30C13 24 9 16 5 8M23 36C11 35 6 30 1 24M23 41C12 44 8 51 3 58M26 45C18 52 16 60 14 68\"/>\n            <path d=\"M36 30C47 24 51 16 55 8M37 36C49 35 54 30 59 24M37 41C48 44 52 51 57 58M34 45C42 52 44 60 46 68\"/>\n          </g>\n          <ellipse cx=\"30\" cy=\"38\" rx=\"11\" ry=\"13\" fill=\"#2b1740\" stroke=\"#160b24\" stroke-width=\"2.6\"/>\n          <circle cx=\"30\" cy=\"25\" r=\"9\" fill=\"#3c2458\" stroke=\"#160b24\" stroke-width=\"2.4\"/>\n          <circle cx=\"26.5\" cy=\"23.5\" r=\"3.1\" fill=\"#fff8ea\" stroke=\"#160b24\" stroke-width=\"1.4\"/>\n          <circle cx=\"33.5\" cy=\"23.5\" r=\"3.1\" fill=\"#fff8ea\" stroke=\"#160b24\" stroke-width=\"1.4\"/>\n          <circle cx=\"27\" cy=\"24\" r=\"1.3\" fill=\"#160b24\"/>\n          <circle cx=\"34\" cy=\"24\" r=\"1.3\" fill=\"#160b24\"/>\n        </svg>\n      </div>\n\n      <div class=\"book-spread\">\n        <div class=\"view\" id=\"mainView\">\n          <section class=\"page page-left\">\n            <header class=\"board-head\">\n              <p class=\"kicker\">\n                <svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><ellipse cx=\"12\" cy=\"13\" rx=\"3.6\" ry=\"4.6\"/><path d=\"M9 10L4 6M9 13l-5 1M9.5 16l-4 4M15 10l5-4M15 13l5 1M14.5 16l4 4\"/></svg>\n                El Mundo de las Ara\u00f1as\n                <svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><ellipse cx=\"12\" cy=\"13\" rx=\"3.6\" ry=\"4.6\"/><path d=\"M9 10L4 6M9 13l-5 1M9.5 16l-4 4M15 10l5-4M15 13l5 1M14.5 16l4 4\"/></svg>\n              </p>\n              <h1 id=\"menu-title\"><span class=\"line\">LA CUEVA</span><span class=\"line line-accent\">DE LA REINA</span></h1>\n              <p class=\"subtitle\" id=\"subtitle\">Elige qu\u00e9 quieres hacer</p>\n            </header>\n\n            <div class=\"divider\" aria-hidden=\"true\"><span></span></div>\n\n            <div class=\"page-actions\">\n              <button class=\"menu-btn hero\" data-action=\"continue\" type=\"button\" style=\"--i: 0\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\"><path d=\"M7 4l13 8-13 8z\" fill=\"currentColor\"/></svg></span>\n                <span class=\"btn-text\"><strong>Continuar aventura</strong><small id=\"continueMeta\">\u00daltima partida: <b>Ghost Winter</b> \u00b7 Nivel 2</small></span>\n                <span class=\"sticker\" id=\"levelSticker\">Nv. 2</span>\n              </button>\n\n              <button class=\"menu-btn\" data-action=\"new\" type=\"button\" style=\"--i: 1\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.6\" stroke-linecap=\"round\"><path d=\"M12 5v14M5 12h14\"/></svg></span>\n                <span class=\"btn-text\"><strong>Nueva aventura</strong><small>Guarda la actual en el historial</small></span>\n              </button>\n            </div>\n\n            <div class=\"trail\" aria-labelledby=\"trailTitle\">\n              <div class=\"trail-head\"><span id=\"trailTitle\">Tu aventura</span><b id=\"trailText\">Ghost Winter</b></div>\n              <ol class=\"trail-dots\" id=\"trailDots\"></ol>\n              <p class=\"trail-stats\">\n                <span><i class=\"coin\" aria-hidden=\"true\"></i><b id=\"stCoins\">0</b> monedas</span>\n                <span><i class=\"gem\" aria-hidden=\"true\"></i><b id=\"stDia\">0</b> diamantes</span>\n                <span><b id=\"stSp\">0</b> ara\u00f1as vistas</span>\n              </p>\n            </div>\n\n            <div class=\"hint-bubble\" id=\"hintBubble\">\n              <span class=\"hint-spider\" aria-hidden=\"true\">\n                <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"><ellipse cx=\"12\" cy=\"13\" rx=\"3.6\" ry=\"4.6\"/><path d=\"M9 10L4 6M9 13l-5 1M9.5 16l-4 4M15 10l5-4M15 13l5 1M14.5 16l4 4\"/></svg>\n              </span>\n              <p id=\"hint\" role=\"status\" aria-live=\"polite\">Elige una opci\u00f3n, humano. La reina no tiene todo el d\u00eda.</p>\n            </div>\n          </section>\n\n          <section class=\"page page-right\">\n            <p class=\"page-index\">\u00cdndice de la cueva</p>\n\n            <div class=\"side-menu\">\n              <button class=\"menu-btn\" data-action=\"arac\" type=\"button\" style=\"--i: 2\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"><ellipse cx=\"12\" cy=\"13\" rx=\"3.8\" ry=\"4.8\"/><path d=\"M8.5 11L4 7M8.5 14l-4 1M9.5 17l-3 3M15.5 11L20 7M15.5 14l4 1M14.5 17l3 3\"/></svg></span>\n                <span class=\"btn-text\"><strong>Aracnopedia</strong><small>Ara\u00f1as conocidas</small></span>\n              </button>\n              <button class=\"menu-btn\" data-action=\"equip\" type=\"button\" style=\"--i: 3\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 19L18 6l1-3 2 2-3 1L7 21z\"/><path d=\"M4 16l4 4\"/></svg></span>\n                <span class=\"btn-text\"><strong>Equipamiento</strong><small>Armas y arsenal</small></span>\n              </button>\n              <button class=\"menu-btn\" data-action=\"arcade\" type=\"button\" style=\"--i: 4\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3c3 4 6 6 6 11a6 6 0 01-12 0c0-3 2-4 3-7 1 1 2 2 3-4z\"/></svg></span>\n                <span class=\"btn-text\"><strong>Arcade</strong><small>Oleadas y diamantes</small></span>\n              </button>\n              <button class=\"menu-btn\" data-action=\"market\" type=\"button\" style=\"--i: 5\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M12 8v8M9.5 10h4a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3h4\"/></svg></span>\n                <span class=\"btn-text\"><strong>Mercado</strong><small>Vende diamantes</small></span>\n              </button>\n              <button class=\"menu-btn\" data-action=\"home\" type=\"button\" style=\"--i: 5\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 11l9-7 9 7\"/><path d=\"M5 10v10h14V10\"/><path d=\"M10 20v-6h4v6\"/></svg></span>\n                <span class=\"btn-text\"><strong>Ver mi Casa</strong><small>Tus mascotas araña</small></span>\n              </button>\n              <button class=\"menu-btn\" data-action=\"cos\" type=\"button\" style=\"--i: 6\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z\"/></svg></span>\n                <span class=\"btn-text\"><strong>Cosm\u00e9ticos</strong><small>Pelo, ropa y colores con tus monedas</small></span>\n              </button>\n              <button class=\"menu-btn\" data-action=\"adv\" type=\"button\" style=\"--i: 7\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 5h12a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z\"/><path d=\"M8 9h7M8 13h5\"/></svg></span>\n                <span class=\"btn-text\"><strong>Aventuras</strong><small>Historial de partidas con nombre</small></span>\n              </button>\n              <button class=\"menu-btn\" data-action=\"settings\" type=\"button\" style=\"--i: 8\">\n                <span class=\"icon-tile\" aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"12\" r=\"3.5\"/><path d=\"M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2\"/></svg></span>\n                <span class=\"btn-text\"><strong>Configuraci\u00f3n</strong><small>Sonido, dificultad y controles</small></span>\n              </button>\n            </div>\n          </section>\n        </div>\n\n        <div class=\"view\" id=\"settingsView\" hidden>\n          <div class=\"set-head\">\n            <button class=\"back-btn\" id=\"backBtn\" type=\"button\">\u2190 Volver</button>\n            <h2 class=\"set-title\">Configuraci\u00f3n</h2>\n          </div>\n\n          <div class=\"set-stack\">\n            <div class=\"set-card\">\n              <p class=\"set-label\">Sonido</p>\n              <div class=\"sound-row\">\n                <button class=\"toggle-btn\" id=\"muteBtn\" type=\"button\" aria-pressed=\"false\">Sonido: S\u00cd</button>\n                <label class=\"vol-label\" for=\"vol\">Volumen</label>\n                <input id=\"vol\" type=\"range\" min=\"0\" max=\"100\" value=\"70\" aria-label=\"Volumen del juego\">\n                <span class=\"vol-value\" id=\"volText\">70%</span>\n              </div>\n            </div>\n\n            <div class=\"set-card\">\n              <p class=\"set-label\">Dificultad</p>\n              <div class=\"chip-row\" role=\"group\" aria-label=\"Dificultad\">\n                <button class=\"chip is-active\" data-diff=\"normal\" type=\"button\">Normal</button>\n                <button class=\"chip\" data-diff=\"hard\" type=\"button\">Dif\u00edcil</button>\n                <button class=\"chip\" data-diff=\"nightmare\" type=\"button\">Extrema</button>\n              </div>\n              <p class=\"diff-text\" id=\"diffText\">La experiencia pensada del juego.</p>\n            </div>\n\n            <div class=\"set-card\">\n              <p class=\"set-label\">Idioma</p>\n              <div class=\"chip-row\" role=\"group\" aria-label=\"Idioma\">\n                <button class=\"chip is-active\" data-lang=\"es\" type=\"button\">Espa\u00f1ol</button>\n                <button class=\"chip\" data-lang=\"en\" type=\"button\">English</button>\n              </div>\n            </div>\n\n            <div class=\"set-card\">\n              <p class=\"set-label\">Controles</p>\n              <div class=\"controls-grid\" id=\"controlsList\"></div>\n              <p class=\"set-note\">Toca una tecla para cambiarla. P y ESC quedan para pausa. En m\u00f3vil se muestran los botones t\u00e1ctiles.</p>\n              <button class=\"keycap\" id=\"keysReset\" type=\"button\" style=\"min-width:0;justify-self:start\">Restablecer teclas</button>\n            </div>\n          </div>\n        </div>\n      </div>\n    </main>\n  </div>\n</div>\n\n<div class=\"modal\" id=\"confirmModal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"confirmTitle\" aria-describedby=\"confirmCopy\" aria-hidden=\"true\">\n  <div class=\"modal-card\">\n    <svg class=\"modal-spider\" viewBox=\"0 0 120 120\" aria-hidden=\"true\">\n      <g stroke=\"#160b24\" stroke-width=\"5\" stroke-linecap=\"round\" fill=\"none\">\n        <path d=\"M48 62C28 52 20 34 12 20M46 70C24 68 14 58 4 48M46 78C26 84 18 98 10 110M52 84C38 96 34 106 32 116\"/>\n        <path d=\"M72 62C92 52 100 34 108 20M74 70C96 68 106 58 116 48M74 78C94 84 102 98 110 110M68 84C82 96 86 106 88 116\"/>\n      </g>\n      <ellipse cx=\"60\" cy=\"76\" rx=\"20\" ry=\"23\" fill=\"#2b1740\" stroke=\"#160b24\" stroke-width=\"4\"/>\n      <circle cx=\"60\" cy=\"48\" r=\"18\" fill=\"#3c2458\" stroke=\"#160b24\" stroke-width=\"4\"/>\n      <g class=\"eye\" style=\"animation-delay: .4s\"><ellipse cx=\"53\" cy=\"47\" rx=\"7\" ry=\"8\" fill=\"#fff8ea\" stroke=\"#160b24\" stroke-width=\"2.4\"/><circle cx=\"53\" cy=\"47\" r=\"3.2\" fill=\"#160b24\"/></g>\n      <g class=\"eye\" style=\"animation-delay: 2.7s\"><ellipse cx=\"67\" cy=\"47\" rx=\"7\" ry=\"8\" fill=\"#fff8ea\" stroke=\"#160b24\" stroke-width=\"2.4\"/><circle cx=\"67\" cy=\"47\" r=\"3.2\" fill=\"#160b24\"/></g>\n      <path d=\"M54 58q6 5 12 0\" fill=\"none\" stroke=\"#160b24\" stroke-width=\"2.4\" stroke-linecap=\"round\"/>\n      <path d=\"M37 28l2-10 6 5 7-9 7 9 6-5 2 10z\" fill=\"#ffcf6b\" stroke=\"#160b24\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/>\n      <circle cx=\"60\" cy=\"20\" r=\"2.2\" fill=\"#e0563f\" stroke=\"#160b24\" stroke-width=\"1.2\"/>\n    </svg>\n    <h2 id=\"confirmTitle\">\u00bfEmpezar de cero?</h2>\n    <p id=\"confirmCopy\">Se borrar\u00e1 el avance de <b>Ghost Winter (Nivel 2)</b>. La reina no guarda copias\u2026</p>\n    <div class=\"modal-actions\">\n      <button class=\"btn btn-primary\" id=\"confirmNew\" type=\"button\">\u00a1S\u00ed, a la aventura!</button>\n      <button class=\"btn btn-quiet\" id=\"cancelNew\" type=\"button\">Mejor no, sigo aqu\u00ed</button>\n    </div>\n  </div>\n</div>\n\n<div class=\"toast\" id=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n</div>";
/* =====================================================================
   MENÚ DE INICIO (frasco + libro). Solo es la pantalla de entrada:
   usa las funciones que ya existen y no cambia ningún nivel.
   ===================================================================== */
const M3_KEY = 'cueva_menu_v1';
let M3VOL = 70;
(function menu3() {
  const FONT = document.createElement('link');
  FONT.rel = 'stylesheet';
  FONT.href = 'https://fonts.googleapis.com/css2?family=Baloo+2:wght@400;500;600;700;800&family=Luckiest+Guy&family=Nunito:wght@400;700;800&display=swap';
  document.head.appendChild(FONT);

  const host = document.createElement('div');
  host.id = 'menu3';
  document.body.appendChild(host);
  const R = host.attachShadow({ mode: 'open' });
  const M3_LOCK_CSS = '.menu-btn.is-locked{filter:grayscale(1);opacity:.55;cursor:not-allowed}.menu-btn.is-locked:hover{transform:none}.menu-btn.nudge{box-shadow:0 0 0 2px #ffb060,0 0 18px rgba(255,176,96,.55)}';
  R.innerHTML = '<style>' + M3_CSS + M3_LOCK_CSS + '</style>' + M3_HTML;
  const q = s => R.querySelector(s), qa = s => Array.prototype.slice.call(R.querySelectorAll(s));
  const root = q('.m3root');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isOpen = () => host.hasAttribute('open');

  /* ---- volumen maestro (el juego solo tenía sí/no) ---- */
  const _tone = tone;
  tone = function (f, d, type, vol, slide) { _tone(f, d, type, (vol === undefined ? 0.06 : vol) * (M3VOL / 100), slide); };
  const mtone = (f, d, type, amt, slide, delay) => { if (delay) setTimeout(() => tone(f, d, type, amt, slide), delay * 1000); else tone(f, d, type, amt, slide); };
  const clickSound = () => { mtone(520, 0.07, 'triangle', 0.05, 170); mtone(780, 0.08, 'triangle', 0.035, 110, 0.055); };

  /* ---- teclas (se cambian sobre el KEYMAP del juego) ---- */
  const ACTS = [
    { id: 'left', name: 'Izquierda' }, { id: 'right', name: 'Derecha' }, { id: 'jump', name: 'Saltar' },
    { id: 'run', name: 'Correr' }, { id: 'atk', name: 'Atacar' }, { id: 'fire', name: 'Disparar' },
    { id: 'rock', name: 'Lanzar roca' }, { id: 'torch', name: 'Antorcha' }, { id: 'shield', name: 'Escudo' },
    { id: 'swap', name: 'Cambiar arma' }, { id: 'ldown', name: 'Abajo / nadar' }
  ];
  const DEF = {};
  ACTS.forEach(a => {
    const ks = [];
    Object.keys(KEYMAP).forEach(k => { if (KEYMAP[k] === a.id) { const n = k.length === 1 ? k.toLowerCase() : k; if (ks.indexOf(n) < 0) ks.push(n); } });
    a.keys = ks; DEF[a.id] = ks.slice();
  });
  function applyKeys() {
    Object.keys(KEYMAP).forEach(k => { if (ACTS.some(a => a.id === KEYMAP[k])) delete KEYMAP[k]; });
    ACTS.forEach(a => a.keys.forEach(k => { KEYMAP[k] = a.id; if (k.length === 1) { KEYMAP[k.toUpperCase()] = a.id; KEYMAP[k.toLowerCase()] = a.id; } }));
  }
  const PRETTY = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', ' ': 'Espacio', Enter: 'Enter', Backspace: 'Borrar' };
  const pk = k => PRETTY[k] || (k.length === 1 ? k.toUpperCase() : k);
  const keyLabel = a => a.keys.slice(0, 2).map(pk).join(' / ');

  /* ---- ajustes guardados ---- */
  function save() {
    try {
      const keys = {}; ACTS.forEach(a => { keys[a.id] = a.keys; });
      Store.set(M3_KEY, JSON.stringify({ muted: muted, vol: M3VOL, diff: diffKey, keys: keys, lang: I18N.lang }));
    } catch (e) { /* sin almacenamiento */ }
  }
  (function load() {
    try {
      const s = JSON.parse(Store.get(M3_KEY) || 'null');
      if (s) {
        if (typeof s.vol === 'number') M3VOL = clamp(s.vol, 0, 100);
        if (typeof s.muted === 'boolean') setMute(s.muted);
        if (DIFF[s.diff]) { diffKey = s.diff; D = DIFF[diffKey]; }
        if (s.keys) ACTS.forEach(a => { const v = s.keys[a.id]; if (Array.isArray(v) && v.length && v.every(x => typeof x === 'string' && x.length < 14)) a.keys = v.slice(0, 3); });
      }
    } catch (e) { /* datos corruptos */ }
    applyKeys();
  })();

  /* ---- referencias ---- */
  const jar = q('#jar'), pupilL = q('#pupilL'), pupilR = q('#pupilR');
  const hintEl = q('#hint'), hintBubble = q('#hintBubble'), subtitle = q('#subtitle');
  const board = q('.board'), mainView = q('#mainView'), settingsView = q('#settingsView');
  const settingsBtn = q('[data-action="settings"]'), backBtn = q('#backBtn');
  const muteBtn = q('#muteBtn'), vol = q('#vol'), volText = q('#volText'), diffText = q('#diffText');
  const controlsList = q('#controlsList');
  const modal = q('#confirmModal'), confirmBtn = q('#confirmNew'), cancelBtn = q('#cancelNew');
  const toast = q('#toast'), continueMeta = q('#continueMeta'), levelSticker = q('#levelSticker');
  const DEFAULT_HINT = 'Elige una opción, humano. La reina no tiene todo el día.';
  const diffTexts = {
    normal: 'Reina 1000 de vida. La experiencia pensada del juego.',
    hard: 'Reina 1200, más rápida · arañas con el doble de vida.',
    nightmare: 'Reina 1500, sin escudo de runas · arañas con el doble de vida, velocidad y daño.'
  };
  const reinaMsgs = [
    '¡La reina te mira fijamente! Le caes bien. Creo.',
    'La reina dice: «No toques el cristal, humano».',
    'La reina bostezó. Eso es buena señal… ¿no?',
    'Un hilo de seda te roza la oreja. Qué escalofrío.'
  ];
  let reinaCount = 0, toastTimer = 0, lastFocus = null, remap = -1;
  const keyButtons = [];

  /* ---- estado de la partida (lee la campaña real) ---- */
  function hasSave() { return !!CAMP.done.cueva; }
  function runOk() { if (!(window.runSaved && runSaved())) return false; const r = runGet(); return r.kind !== 'c1' || r.scene === 'boss' || (r.x || 0) > 300 || (r.cp || 60) > 60; }
  function curLevel() { if (!hasSave()) return 0; const i = LV.findIndex(l => !l.secret && !CAMP.done[l.id]); return i < 0 ? LV.length : i; }

  function renderTrail() {
    const cur = curLevel(), list = q('#trailDots');
    list.innerHTML = '';
    LV.forEach((l, i) => {
      const li = document.createElement('li');
      li.className = i < cur || CAMP.done[l.id] ? 'is-done' : i === cur ? 'is-current' : 'is-locked';
      const dot = document.createElement('span'); dot.className = 'dot'; dot.setAttribute('aria-hidden', 'true'); dot.title = l.n;
      const sr = document.createElement('span'); sr.className = 'sr';
      sr.textContent = l.n + (li.className === 'is-done' ? ', completado' : li.className === 'is-current' ? ', nivel actual' : ', bloqueado');
      li.appendChild(dot); li.appendChild(sr); list.appendChild(li);
    });
    q('#trailText').textContent = cur < LV.length ? LV[cur].n : 'Campaña completa';
    q('#stCoins').textContent = ((CAMP.gear && CAMP.gear.coins) || 0).toLocaleString('es');
    q('#stDia').textContent = String(CAMP.dia || 0);
    let seen = 0; try { seen = ALB.filter(albSeen).length; } catch (e) { }
    q('#stSp').textContent = seen + '/' + ALB.length;
  }

  function refresh() {
    renderTrail();
    const has = hasSave(), cur = curLevel();
    if (has) {
      continueMeta.innerHTML = cur < LV.length ? 'Siguiente: <b>' + LV[cur].n + '</b> · Nivel ' + (cur + 1) : 'Campaña completada · <b>todos los niveles</b>';
      levelSticker.textContent = cur < LV.length ? 'Nv. ' + (cur + 1) : 'Fin';
    } else {
      continueMeta.innerHTML = 'Aún sin partida · <b>empieza en el Nivel 1</b>';
      levelSticker.textContent = 'Nv. 1';
    }
    if (runOk()) { continueMeta.innerHTML = 'Reanudar: <b>' + runName() + '</b>'; levelSticker.textContent = 'En curso'; }
    q('[data-action="new"] small').textContent = has ? 'Guarda la actual en el historial' : 'Empieza aquí · Nivel 1';
    // "Continuar aventura": gris y con candado mientras no exista ninguna partida; entonces se resalta "Nueva aventura"
    const canCont = has || runOk(), LOCK_SVG = '<svg viewBox="0 0 24 24"><path d="M7 10V8a5 5 0 0110 0v2h1.5a1 1 0 011 1v9a1 1 0 01-1 1h-13a1 1 0 01-1-1v-9a1 1 0 011-1zm2 0h6V8a3 3 0 00-6 0z" fill="currentColor"/></svg>';
    const setLock = (btn, locked) => { const t = btn.querySelector('.icon-tile'); if (!t) return; if (!btn.dataset.ico) btn.dataset.ico = t.innerHTML; t.innerHTML = locked ? LOCK_SVG : btn.dataset.ico; btn.classList.toggle('is-locked', locked); btn.setAttribute('aria-disabled', locked ? 'true' : 'false'); };
    setLock(q('[data-action="continue"]'), !canCont);
    // primera partida: el botón principal (naranja y arriba) es "Nueva aventura"; Continuar queda gris y debajo
    const bc = q('[data-action="continue"]'), bn = q('[data-action="new"]');
    bc.classList.toggle('hero', canCont); bn.classList.toggle('hero', !canCont);
    if (!canCont) { if (bn.nextElementSibling !== bc) bc.parentNode.insertBefore(bn, bc); } else if (bc.nextElementSibling !== bn) bc.parentNode.insertBefore(bc, bn);
    levelSticker.style.display = canCont ? '' : 'none';
    ['equip', 'arcade', 'market', 'cos'].forEach(a => {
      const b = q('[data-action="' + a + '"]'), sm = b.querySelector('small');
      if (!b.dataset.orig) b.dataset.orig = sm.textContent;
      setLock(b, !has);
      sm.textContent = has ? b.dataset.orig : 'Se abre al terminar la cueva';
    });
    { const hb = q('[data-action="home"]'), hs = hb.querySelector('small'), hok = homeUnlocked(); if (!hb.dataset.orig) hb.dataset.orig = hs.textContent; setLock(hb, !hok); hs.textContent = hok ? hb.dataset.orig : 'Se abre al terminar la aventura principal'; }
    applySettings();
  }

  /* ---- interfaz ---- */
  function say(text) {
    hintEl.textContent = text;
    hintBubble.classList.remove('is-pop'); void hintBubble.offsetWidth; hintBubble.classList.add('is-pop');
  }
  function showToast(text) {
    toast.textContent = text; toast.classList.add('is-show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('is-show'), 2300);
  }
  function updateControls() {
    keyButtons.forEach((btn, i) => {
      const a = ACTS[i];
      if (remap === i) { btn.textContent = 'Pulsa tecla…'; btn.classList.add('is-listening'); btn.setAttribute('aria-label', a.name + ': esperando nueva tecla'); }
      else { btn.textContent = keyLabel(a); btn.classList.remove('is-listening'); btn.setAttribute('aria-label', a.name + ': ' + keyLabel(a) + '. Toca para cambiar'); }
    });
  }
  function applySettings() {
    const m = !!muted;
    muteBtn.setAttribute('aria-pressed', m ? 'true' : 'false');
    muteBtn.textContent = m ? 'Sonido: NO' : 'Sonido: SÍ';
    vol.value = String(M3VOL); vol.style.setProperty('--fill', M3VOL + '%'); volText.textContent = M3VOL + '%';
    qa('.chip[data-diff]').forEach(chip => {
      const on = chip.getAttribute('data-diff') === diffKey;
      chip.classList.toggle('is-active', on); chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    diffText.textContent = diffTexts[diffKey] || '';
    updateControls();
  }
  function paintLang() { qa('.chip[data-lang]').forEach(c => { const on = c.getAttribute('data-lang') === I18N.lang; c.classList.toggle('is-active', on); c.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
  qa('.chip[data-lang]').forEach(c => c.addEventListener('click', () => { I18N.set(c.getAttribute('data-lang')); paintLang(); save(); mtone(560, 0.05, 'triangle', 0.04, 130); }));
  I18N.observe(R); paintLang();
  ACTS.forEach((a, i) => {
    const row = document.createElement('div'); row.className = 'control-row';
    const label = document.createElement('span'); label.className = 'c-name'; label.textContent = a.name;
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'keycap';
    btn.addEventListener('click', () => {
      remap = remap === i ? -1 : i; updateControls(); mtone(680, 0.05, 'square', 0.035, 80);
      if (remap === i) showToast('Pulsa la nueva tecla. ESC para cancelar.');
    });
    keyButtons.push(btn); row.appendChild(label); row.appendChild(btn); controlsList.appendChild(row);
  });

  function setView(view) {
    const settings = view === 'settings';
    mainView.hidden = settings; settingsView.hidden = !settings;
    board.classList.toggle('is-settings', settings);
    subtitle.textContent = settings ? 'Ajusta el juego a tu gusto' : 'Elige qué quieres hacer';
    if (settings) { remap = -1; updateControls(); setTimeout(() => backBtn.focus({ preventScroll: true }), 40); }
  }

  /* ---- partículas y ambiente ---- */
  function burst(x, y) {
    if (reduced) return;
    const colors = ['#ffcf6b', '#f08a24', '#e0563f', '#6fd6c4', '#c99bff', '#fff6dc'];
    for (let i = 0; i < 12; i++) {
      const p = document.createElement('span'); p.className = 'burst-particle';
      const ang = Math.random() * Math.PI * 2, dist = 26 + Math.random() * 74;
      const tx = Math.cos(ang) * dist, ty = Math.sin(ang) * dist - 12, rot = Math.random() * 420 - 210, size = 6 + Math.random() * 7;
      p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.background = colors[i % colors.length];
      p.style.width = size + 'px'; p.style.height = size + 'px'; p.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
      root.appendChild(p);
      const an = p.animate([
        { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', opacity: 1 },
        { transform: 'translate(calc(-50% + ' + tx.toFixed(1) + 'px), calc(-50% + ' + ty.toFixed(1) + 'px)) scale(0.15) rotate(' + rot.toFixed(0) + 'deg)', opacity: 0 }
      ], { duration: 520 + Math.random() * 320, easing: 'cubic-bezier(.2,.8,.3,1)' });
      an.onfinish = () => p.remove();
    }
  }
  function clickPoint(e, el) {
    if (e && typeof e.clientX === 'number' && (e.clientX || e.clientY)) return { x: e.clientX, y: e.clientY };
    const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  (function ambient() {
    const dl = q('#dustLayer'), fl = q('#fireflyLayer');
    for (let i = 0; i < 18; i++) {
      const d = document.createElement('span'); d.className = 'dust';
      d.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%'); d.style.setProperty('--y', (8 + Math.random() * 88).toFixed(1) + '%');
      d.style.setProperty('--s', (1.4 + Math.random() * 2.4).toFixed(1) + 'px'); d.style.setProperty('--dur', (10 + Math.random() * 9).toFixed(1) + 's');
      d.style.setProperty('--delay', (-Math.random() * 19).toFixed(1) + 's'); d.style.setProperty('--drift', (Math.random() * 70 - 35).toFixed(0) + 'px');
      dl.appendChild(d);
    }
    for (let i = 0; i < 10; i++) {
      const f = document.createElement('span'); f.className = 'firefly';
      f.style.setProperty('--x', (4 + Math.random() * 92).toFixed(1) + '%'); f.style.setProperty('--y', (14 + Math.random() * 74).toFixed(1) + '%');
      f.style.setProperty('--s', (4 + Math.random() * 4).toFixed(1) + 'px'); f.style.setProperty('--dur', (4 + Math.random() * 5).toFixed(1) + 's');
      f.style.setProperty('--delay', (-Math.random() * 9).toFixed(1) + 's'); f.style.setProperty('--dx', (Math.random() * 90 - 45).toFixed(0) + 'px');
      f.style.setProperty('--dy', (Math.random() * 70 - 45).toFixed(0) + 'px');
      fl.appendChild(f);
    }
  })();

  /* ---- la reina ---- */
  function reina() {
    jar.classList.remove('is-boing'); void jar.offsetWidth; jar.classList.add('is-boing');
    mtone(400, 0.1, 'triangle', 0.05, 240); mtone(640, 0.09, 'sine', 0.035, 120, 0.12);
    say(reinaMsgs[reinaCount % reinaMsgs.length]); reinaCount += 1;
    const r = jar.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height * 0.52);
    setTimeout(() => jar.classList.remove('is-boing'), 700);
  }
  jar.addEventListener('click', reina);
  jar.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reina(); } });
  window.addEventListener('pointermove', e => {
    if (!isOpen()) return;
    host.style.setProperty('--mx', ((e.clientX / innerWidth - 0.5) * 2).toFixed(3));
    host.style.setProperty('--my', ((e.clientY / innerHeight - 0.5) * 2).toFixed(3));
    if (reduced) return;
    const rect = jar.getBoundingClientRect(), cx = rect.left + rect.width / 2, cy = rect.top + rect.height * 0.52;
    const dx = Math.max(-5, Math.min(5, (e.clientX - cx) / rect.width * 16)), dy = Math.max(-4.2, Math.min(4.2, (e.clientY - cy) / rect.height * 14));
    pupilL.setAttribute('transform', 'translate(-13 -20) translate(' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ')');
    pupilR.setAttribute('transform', 'translate(13 -20) translate(' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ')');
  }, { passive: true });

  /* ---- confirmar nueva aventura ---- */
  function openModal() {
    lastFocus = R.activeElement;
    const cur = curLevel();
    q('#confirmCopy').innerHTML = 'Se borrará el avance de la campaña: niveles, armas y monedas' + (cur < LV.length ? ' (vas en <b>' + LV[cur].n + '</b>)' : '') + '. La Aracnopedia, los cosméticos y los diamantes se conservan.';
    modal.classList.add('is-open'); modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => confirmBtn.focus(), 120); mtone(300, 0.1, 'sawtooth', 0.03, -90);
  }
  function closeModal() {
    modal.classList.remove('is-open'); modal.setAttribute('aria-hidden', 'true');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function startLevel1() {
    audioInit(); closeMenu(); CAMP.on = false; document.body.classList.remove('camp', 'board');
    D = DIFF[diffKey]; newGame();
  }
  function wipeCampaign() {
    CAMP.done = {}; CAMP.tree = false; CAMP.picked = false; CAMP.char = 'p1';
    Object.keys(CAMP.gear).forEach(k => { delete CAMP.gear[k]; });
    Object.assign(CAMP.gear, { coins: 0, weapons: ['pistol'], sword: 'stick', cape: false, icePc: 0, stone: 0, lamp: false, iceOwn: 0, stoneOwn: 0, ironOwn: 0, iron: 0 });
    if (window.runClear) runClear(); try { if (typeof tutReset === 'function') tutReset(); } catch (e) { } CAMP.loadout = null; CAMP.swordSel = null; CAMP.armorSel = null; if (window.pfWipe || typeof pfWipe === 'function') pfWipe(); campSave();
  }
  confirmBtn.addEventListener('click', () => { modal.classList.remove('is-open'); modal.setAttribute('aria-hidden', 'true'); wipeCampaign(); startLevel1(); });
  cancelBtn.addEventListener('click', () => { mtone(300, 0.05, 'sine', 0.025, -60); closeModal(); say('Decisión sabia. La reina guarda tu partida bajo llave.'); });
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  modal.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const f = [confirmBtn, cancelBtn], idx = f.indexOf(R.activeElement);
    if (e.shiftKey && idx <= 0) { e.preventDefault(); cancelBtn.focus(); } else if (!e.shiftKey && idx === f.length - 1) { e.preventDefault(); confirmBtn.focus(); }
  });

  /* ---- acciones: llaman a las pantallas que ya existen ---- */
  const LOCK_MSG = 'Se abre al terminar La Cueva de la Reina. ¡Primero la aventura!';
  const ACTIONS = {
    continue: () => { if (runOk()) { audioInit(); closeMenu(); runContinue(); return; } if (!hasSave()) { say('Aún no hay partida guardada. ¡Estrena la cueva con Nueva aventura!'); return; } audioInit(); CAMP.picked ? openTree() : openCharSelect(openTree); },
    new: () => advNewAsk(() => { refresh(); startLevel1(); }),
    adv: () => { audioInit(); openAdventures(openTitle); },
    arac: () => { audioInit(); openAlbum(openTitle); },
    equip: () => { audioInit(); openLoadout(openTitle, openTitle); },
    arcade: () => { audioInit(); openArcade(openTitle); },
    market: () => { audioInit(); pgGo(() => openMarket(openTitle), 1); },
    home: () => { audioInit(); openHome(openTitle, 1); },
    cos: () => { audioInit(); openCosShop(openTitle); },
    settings: () => setView('settings')
  };
  qa('.menu-btn').forEach(btn => {
    btn.addEventListener('mouseenter', () => { const n = performance.now(); if (n - (btn._mt || 0) > 350) { btn._mt = n; mtone(760, 0.035, 'sine', 0.012); } });
    btn.addEventListener('click', e => {
      const action = btn.getAttribute('data-action');
      if (btn.classList.contains('is-locked')) { clickSound(); say(action === 'continue' ? 'Aún no tienes una aventura en curso. ¡Empieza con Nueva aventura!' : action === 'home' ? 'Se abre al terminar la aventura principal' : LOCK_MSG); return; }
      const pt = clickPoint(e, btn); burst(pt.x, pt.y); clickSound();
      ACTIONS[action]();
    });
  });

  /* ---- ajustes ---- */
  backBtn.addEventListener('click', () => {
    remap = -1; updateControls(); setView('main'); save();
    showToast('Ajustes guardados en la cueva.'); mtone(520, 0.05, 'triangle', 0.035, 120);
    settingsBtn.focus({ preventScroll: true });
  });
  muteBtn.addEventListener('click', () => { audioInit(); setMute(!muted); applySettings(); save(); if (!muted) mtone(700, 0.07, 'triangle', 0.045, 90); });
  vol.addEventListener('input', () => {
    M3VOL = clamp(Number(vol.value) || 0, 0, 100);
    if (M3VOL > 0 && muted) setMute(false);
    applySettings(); save();
  });
  vol.addEventListener('change', () => { audioInit(); mtone(460 + M3VOL * 4, 0.06, 'sine', 0.04, 60); });
  qa('.chip[data-diff]').forEach(chip => {
    chip.addEventListener('click', () => { diffKey = chip.getAttribute('data-diff'); D = DIFF[diffKey]; applySettings(); save(); mtone(560, 0.05, 'triangle', 0.04, 130); });
    chip.addEventListener('mouseenter', () => { const n = performance.now(); if (n - (chip._mt || 0) > 350) { chip._mt = n; mtone(840, 0.03, 'sine', 0.01); } });
  });
  q('#keysReset').addEventListener('click', () => {
    ACTS.forEach(a => { a.keys = DEF[a.id].slice(); }); applyKeys(); remap = -1; updateControls(); save();
    showToast('Teclas restablecidas.'); mtone(560, 0.05, 'triangle', 0.04, 100);
  });

  /* ---- teclado ---- */
  // mientras se cambia una tecla, se captura antes que el juego
  window.addEventListener('keydown', e => {
    if (!isOpen() || remap < 0 || settingsView.hidden) return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { remap = -1; updateControls(); showToast('Cambio cancelado.'); return; }
    if (['Control', 'Alt', 'Meta', 'CapsLock', 'Dead', 'Unidentified'].indexOf(e.key) >= 0) return;
    if (e.key === 'p' || e.key === 'P') { showToast('La tecla P queda para la pausa.'); return; }
    const nk = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const act = ACTS[remap];
    const other = ACTS.find(a => a !== act && a.keys.indexOf(nk) >= 0);
    if (other) { other.keys = other.keys.filter(k => k !== nk); if (!other.keys.length) other.keys = [act.keys[0]]; }
    act.keys = [nk]; applyKeys(); remap = -1; updateControls(); save();
    mtone(700, 0.06, 'triangle', 0.04, 140);
    showToast(other ? 'Tecla cambiada. «' + other.name + '» cedió esa tecla.' : 'Tecla actualizada. La reina lo apunta todo.');
  }, true);

  function onKey(e) {
    if (!isOpen() || remap >= 0) return false;
    if (e.key === 'Escape') {
      if (modal.classList.contains('is-open')) closeModal(); else if (!settingsView.hidden) backBtn.click();
      return true;
    }
    if (!settingsView.hidden || modal.classList.contains('is-open')) return false;
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    const list = qa('.menu-btn'), i = list.indexOf(R.activeElement);
    let next = -1;
    if (step) next = i < 0 ? 0 : (i + step + list.length) % list.length;
    else if (i >= 0 && e.key === 'Home') next = 0;
    else if (i >= 0 && e.key === 'End') next = list.length - 1;
    if (next < 0) return false;
    e.preventDefault(); list[next].focus(); return true;
  }
  // con el foco dentro del menú, el juego no ve las teclas (así Espacio y Enter activan los botones)
  R.addEventListener('keydown', e => { audioInit(); onKey(e); e.stopPropagation(); });
  window.addEventListener('keydown', e => { if (isOpen() && !R.activeElement) onKey(e); });

  /* ---- mostrar y ocultar ---- */
  function closeMenu() { host.removeAttribute('open'); modal.classList.remove('is-open'); modal.setAttribute('aria-hidden', 'true'); remap = -1; }
  function openMenu() {
    host.setAttribute('open', ''); refresh(); setView('main'); host.scrollTop = 0;
    hintEl.textContent = DEFAULT_HINT;
  }
  const _op = openPanel, _cp = closePanel;
  openPanel = function (h) { closeMenu(); _op(h); };
  closePanel = function () { closeMenu(); _cp(); };
  openTitle = function () {
    G.mode = 'title'; hideMsg(); CAMP.on = false; document.body.classList.remove('camp', 'board');
    closePanel(); openMenu();
  };
  // red de seguridad: si empieza una partida, el menú se retira solo
  setInterval(() => { if (isOpen() && G.mode !== 'title') closeMenu(); }, 300);
  window.__menu3 = { open: openMenu, close: closeMenu, host: host };
})();

/* =====================================================================
   PULIDO: telarañas, estados y avisos (se apoya en el juego, no lo reemplaza)
   ===================================================================== */
const FXP = [];
const PL = { webTip: false, pv: {}, wig: 0, hurtT: 0, tint: null, tintT: 0, lowShown: false, ntCd: 0, age: 0, last: performance.now() };
const touchUI = () => document.body.classList.contains('touch');

SFX.webStick = () => { tone(980, .09, 'triangle', .05, -700); setTimeout(() => tone(240, .14, 'sine', .05, -80), 60); };
SFX.webStruggle = p => tone(230 + p * 440, .05, 'square', .03, 70);
SFX.webFree = () => { tone(520, .07, 'triangle', .05, 380); setTimeout(() => tone(980, .1, 'triangle', .05, 300), 70); };
SFX.noTorch = () => tone(150, .1, 'square', .04, -40);
SFX.shieldBreak = () => { tone(520, .1, 'sawtooth', .08, -360); setTimeout(() => tone(170, .28, 'sawtooth', .09, -90), 90); };
SFX.armorBreak = () => { tone(380, .08, 'square', .07, -200); setTimeout(() => tone(150, .3, 'sawtooth', .1, -80), 70); };
SFX.phase = () => { tone(90, .7, 'sawtooth', .11, 50); setTimeout(() => tone(140, .6, 'sawtooth', .1, 80), 220); };
SFX.warn = () => { tone(740, .08, 'square', .045); setTimeout(() => tone(740, .08, 'square', .045), 140); };

/* --- Aviso grande y breve en pantalla --- */
function banner(text, col, ms) {
  const b = $('banner'); if (!b) return; b.textContent = text; b.style.color = col || '#fff'; b.style.animationDuration = ((ms || 1500) / 1000) + 's';
  b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
}

/* --- Telarañas --- */
function webBurst(x, y, n, pw, c) {
  for (let i = 0; i < n && FXP.length < 140; i++) FXP.push({ x, y, vx: rnd(-150, 150) * pw, vy: -rnd(30, 210) * pw, t: .5, T: .5, r: rnd(1, 2.2), c: c || 'rgba(228,235,248,' });
}
function webStick(w) {
  P.stuckMax = P.stuck;
  if (!PL.webTip) { PL.webTip = true; showMsg(P.torch > 0 ? 'Telaraña: quémala con la antorcha (F) o machaca SALTAR' : 'Telaraña: machaca SALTAR. El palo (J) las corta antes de tocarlas', 3.2); }
}
function webStruggle() {
  const pr = P.stuckMax ? clamp(1 - P.stuck / P.stuckMax, 0, 1) : 0;
  SFX.webStruggle(pr); PL.wig = .16; webBurst(P.x + 14, P.y + 26, 3, .5);
}
function noTorchFx() {
  if (PL.ntCd > G.t) return; PL.ntCd = G.t + .5; SFX.noTorch(); floatText(P.x, P.y - 12, 'sin antorchas', '#ff9a8a');
}
function hwig(p) { return (p === P && P.stuck > 0 && PL.wig > 0) ? Math.sin(G.t * 70) * PL.wig * 14 : 0; }

/* --- Textos flotantes legibles (contorno + golpes más grandes) --- */
function drawFloatTexts(yoff) {
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const t of G.texts) {
    if (t.text === '¡Escudo roto!' || t.text === '¡Armadura rota!') continue; // ya lo anuncia el aviso grande
    const age = 1.1 - t.t, big = /^-\d/.test(t.text);
    ctx.font = (big ? '800 21px' : '700 14px') + ' Chakra Petch, sans-serif'; ctx.globalAlpha = clamp(t.t * 2, 0, 1);
    const x = sx(t.x + 10), y = t.y - (yoff || 0) - age * 40 - (big ? Math.sin(Math.min(age * 9, 3.14)) * 7 : 0);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,4,14,.9)'; ctx.strokeText(t.text, x, y); ctx.fillStyle = t.col; ctx.fillText(t.text, x, y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

/* --- Vigilante de estados: detecta cambios y los hace evidentes --- */
function polishTick() {
  const now = performance.now(), real = Math.min(.033, (now - PL.last) / 1000); PL.last = now;
  const play = G.mode === 'play', dt = play ? real : 0, pv = PL.pv;
  if (!P) return;
  if (pv.P !== P) { pv.P = P; pv.hp = P.hp; pv.shield = P.shield; pv.armorOn = P.armorOn; pv.shieldT = P.shieldT; pv.stuck = P.stuck; pv.boss = null; pv.sh = G.sh && G.sh.on; pv.mode = G.mode; PL.lowShown = false; FXP.length = 0; }
  PL.wig = Math.max(0, PL.wig - dt); PL.hurtT = Math.max(0, PL.hurtT - dt); PL.tintT = Math.max(0, PL.tintT - dt); PL.age += dt;
  if (P.webGrace > 0) P.webGrace = Math.max(0, P.webGrace - dt);
  if (P.stuck > 0) { if (!(P.stuckMax >= P.stuck)) P.stuckMax = P.stuck; } else P.stuckMax = 0;
  const live = play && pv.mode === 'play' && P.hp > 0;
  if (live) {
    // golpe recibido
    if (P.hp < pv.hp - 2) { PL.hurtT = .5; if (pv.hp - P.hp >= P.maxhp * .2) G.shake = Math.max(G.shake, 9); }
    if (!PL.lowShown && P.hp <= P.maxhp * .3) { PL.lowShown = true; banner('¡VIDA BAJA!', '#ff6a6a', 1300); SFX.warn(); }
    if (P.hp > P.maxhp * .5) PL.lowShown = false;
    // armadura rota
    if (pv.shield > 0 && P.shield <= 0 && pv.armorOn && !P.armorOn) { banner('¡ARMADURA ROTA!', '#8ac4ff', 1500); SFX.armorBreak(); PL.tint = '120,180,255'; PL.tintT = .35; G.shake = Math.max(G.shake, 8); }
    // escudo de objeto: se rompe / se agota
    if (pv.shieldT > .25 && P.shieldT <= 0 && P.shieldHP <= 0) { banner('¡ESCUDO ROTO!', '#9fd8ff', 1400); SFX.shieldBreak(); PL.tint = '160,216,255'; PL.tintT = .3; G.shake = Math.max(G.shake, 6); }
    if (pv.shieldT > 2 && P.shieldT <= 2 && P.shieldT > 0) floatText(P.x, P.y - 44, 'el escudo se agota', '#9fd8ff');
    // atrapado / liberado
    if (pv.stuck <= 0 && P.stuck > 0) { SFX.webStick(); G.shake = Math.max(G.shake, 3); PL.wig = .2; webBurst(P.x + 14, P.y + 26, 10, .9, (P.stuckIce || (P.stuckWeb && P.stuckWeb.frost)) ? 'rgba(170,230,255,' : null); PL.age = 0; }
    if (pv.stuck > 0 && P.stuck <= 0) {
      P.webGrace = 1; const torch = P.torchFx > .5;
      if (torch) webBurst(P.x + 14, P.y + 26, 14, 1.2, 'rgba(255,170,70,'); else { SFX.webFree(); webBurst(P.x + 14, P.y + 26, 8, .8); floatText(P.x, P.y - 12, '¡Libre!', '#cfe3ff'); }
    }
    // runas del jefe (nivel 1)
    const sh = G.sh && G.sh.on; if (pv.sh && !sh && G.sh && G.sh.hp <= 0) { banner('¡ESCUDO DE RUNAS ROTO!', '#ffd36a', 1600); PL.tint = '255,210,110'; PL.tintT = .3; }
    else if (!pv.sh && sh) { banner('¡RUNAS ACTIVAS!', '#ffd36a', 1200); }
    pv.sh = sh;
    // cambio de fase del jefe
    const bo = (CAMP.on && C && C.boss && C.boss.alive) ? C.boss : (Q && Q.alive ? Q : null);
    if (bo) {
      if (pv.boss !== bo) { pv.boss = bo; pv.phase = bo.phase; }
      else if (bo.phase !== pv.phase) { const L1 = bo === Q; const txt = L1 ? (bo.phase === 2 ? 'LA REINA SE ENFURECE' : '¡DESESPERACIÓN!') : (bo.key === 'empress' && bo.phase === 2 ? '¡MODO ESFERA!' : '¡NUEVA FASE!'); pv.phase = bo.phase; banner(txt, '#ff7a5a', 1900); SFX.phase(); G.shake = Math.max(G.shake, 12); PL.tint = '255,90,70'; PL.tintT = .4; }
    }
  } else if (pv.boss && !(Q && Q.alive) && !(CAMP.on && C && C.boss && C.boss.alive)) pv.boss = null;
  pv.hp = P.hp; pv.shield = P.shield; pv.armorOn = P.armorOn; pv.shieldT = P.shieldT; pv.stuck = P.stuck; pv.mode = G.mode;
}

/* --- Dibujo en el mundo: partículas, aviso de telaraña cercana y estado de atrapado --- */
function coneGuide() {
  if (!(CAMP.on && C && C.k === 'defense' && G.mode === 'play' && P.weapons && P.weapons[P.wi] === 'dia')) return;
  const f = P.face, cx = P.x + 14, cy = P.y + 24, R = 320, x0 = sx(cx), ready = P.fireCd <= .05;
  ctx.save(); ctx.globalAlpha = ready ? 1 : .35;
  ctx.fillStyle = 'rgba(190,240,255,.06)'; ctx.strokeStyle = 'rgba(190,240,255,.35)'; ctx.lineWidth = 1.2; ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.moveTo(x0, cy); ctx.lineTo(x0 + f * R, cy - R * .35); ctx.lineTo(x0 + f * R, cy + R * .35); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
  for (const e of G.enemies) if (e.hp > 0 && e.type === 'kidnap' && coneIn(e, cx, cy, f, R)) {
    const ex = sx(e.x + e.w / 2), ey = e.y + e.h / 2, pul = 1 + Math.sin(G.t * 12) * .12;
    ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(ex, ey, 20 * pul, 0, 7); ctx.stroke();
  }
  ctx.restore();
}
function polishWorld() {
  coneGuide(); strDraw(); petWorld();
  const dt = G.mode === 'play' ? Math.min(.033, 1 / 60) : 0;
  // partículas de hilo
  ctx.save(); ctx.lineCap = 'round';
  for (let i = FXP.length - 1; i >= 0; i--) {
    const q = FXP[i]; q.t -= dt; if (q.t <= 0) { FXP.splice(i, 1); continue; }
    q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 520 * dt; ctx.strokeStyle = q.c + (q.t / q.T) + ')'; ctx.lineWidth = q.r;
    ctx.beginPath(); ctx.moveTo(sx(q.x), q.y); ctx.lineTo(sx(q.x - q.vx * .03), q.y - q.vy * .03); ctx.stroke();
  }
  ctx.restore();
  if (!P) return;
  // las telarañas cercanas brillan un poco: se ven antes de pisarlas
  if (!(P.stuck > 0) && G.webs && G.webs.length) {
    const pc = P.x + 14; ctx.save();
    for (const w of G.webs) {
      const dx = Math.abs(w.x + 25 - pc); if (dx > 300 || dx < 20) continue; const a = (1 - dx / 300), x = sx(w.x + 25), pu = .6 + .4 * Math.sin(G.t * 6);
      ctx.fillStyle = 'rgba(210,225,255,' + (a * .14 * pu) + ')'; ctx.beginPath(); ctx.ellipse(x, GY - 13, 44, 22, 0, 0, 7); ctx.fill();
      if (dx < 190) { ctx.fillStyle = 'rgba(255,255,255,' + (a * .9) + ')'; ctx.font = '700 15px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', x, GY - 36 - Math.sin(G.t * 6) * 2); }
    }
    ctx.restore();
  }
  if (!(P.stuck > 0)) return;
  const prog = clamp(1 - P.stuck / (P.stuckMax || P.stuck), 0, 1), ice = !!(P.stuckIce || (P.stuckWeb && P.stuckWeb.frost));
  const cx = sx(P.x) + 14 + hwig(P), cy = P.y + 26, col = ice ? '170,230,255' : '225,232,246', n = 9, alive = Math.ceil(n * (1 - prog));
  ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(' + col + ',.9)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < alive; i++) { const a = i / n * 6.283 + .3, r = 34 + (i % 2) * 8; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 1.1); ctx.stroke(); }
  ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(' + col + ',.7)';
  for (const r of [15, 27]) { ctx.beginPath(); for (let i = 0; i < alive; i++) { const a = i / n * 6.283 + .3, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 1.1; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
  // etiqueta compacta sobre el héroe: estado + progreso + cómo salir
  const tc = P.torch > 0, tch = touchUI();
  const l2 = tc ? (tch ? 'Antorcha ×' + P.torch + '  ·  o toca Saltar' : '[F] quemar ×' + P.torch + '  ·  o machaca [↑]') : (tch ? 'Toca Saltar rápido' : 'Machaca [↑] / [Espacio]');
  const l1 = ice ? 'CONGELADO' : 'ATRAPADO';
  ctx.font = '700 12px Chakra Petch, sans-serif'; const w = Math.max(132, ctx.measureText(l2).width + 30), h = 40, k = Math.min(1, .6 + PL.age * 5);
  let bx = clamp(cx - w / 2, 8, W - w - 8), by = Math.max(8, P.y - 62);
  ctx.translate(bx + w / 2, by + h / 2); ctx.scale(k, k); ctx.translate(-(bx + w / 2), -(by + h / 2));
  ctx.fillStyle = 'rgba(12,9,20,.88)'; ctx.strokeStyle = tc ? 'rgba(255,170,70,.9)' : 'rgba(' + col + ',.8)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, w, h, 8) : ctx.rect(bx, by, w, h); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = 'rgb(' + col + ')'; ctx.font = '700 11px Chakra Petch, sans-serif'; ctx.fillText(l1, bx + 10, by + 14);
  ctx.fillStyle = '#07050b'; ctx.fillRect(bx + 76, by + 7, w - 86, 7); ctx.fillStyle = ice ? '#7fd0ff' : '#e8f0ff'; ctx.fillRect(bx + 76, by + 7, (w - 86) * prog, 7);
  ctx.strokeStyle = 'rgba(' + col + ',.5)'; ctx.lineWidth = 1; ctx.strokeRect(bx + 76.5, by + 7.5, w - 87, 6);
  ctx.fillStyle = tc ? '#ffc07a' : '#efe6d6'; ctx.font = '700 12px Chakra Petch, sans-serif'; ctx.fillText(l2, bx + 10, by + 31);
  ctx.restore();
}

/* --- Capas de pantalla: daño, estados --- */
function polishScreen() {
  if (!P) return;
  if (PL.hurtT > 0) { const a = PL.hurtT / .5, g = ctx.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .85); g.addColorStop(0, 'rgba(255,40,60,0)'); g.addColorStop(1, 'rgba(255,40,60,' + (.42 * a) + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  if (P.hp > 0 && P.hp <= P.maxhp * .3 && G.mode === 'play') { const a = .1 + .09 * Math.sin(performance.now() / 260), g = ctx.createRadialGradient(W / 2, H / 2, H * .4, W / 2, H / 2, H * .9); g.addColorStop(0, 'rgba(200,20,40,0)'); g.addColorStop(1, 'rgba(200,20,40,' + a * 2 + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  if (PL.tintT > 0 && PL.tint) { ctx.fillStyle = 'rgba(' + PL.tint + ',' + (PL.tintT * .5) + ')'; ctx.fillRect(0, 0, W, H); }
  if (P.stuck > 0) { const ice = !!(P.stuckIce || (P.stuckWeb && P.stuckWeb.frost)), g = ctx.createRadialGradient(W / 2, H / 2, H * .45, W / 2, H / 2, H * .95); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, ice ? 'rgba(120,200,255,.22)' : 'rgba(210,220,240,.2)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
}

/* --- Táctil y segundo plano --- */
/* ===== Prólogo guiado: cada herramienta llega con su historia y una pelea de práctica ===== */
const TUTK = 'cueva_tut', TUTS = 'cueva_seen';
const TUT_W = 820, TUT_B = s => 80 + s * TUT_W, TUT_WALL = s => TUT_B(s) + TUT_W - 40, TUT_END = 80 + 6 * TUT_W + 820;
const TUT_TOOLS = { atk: ['Palo', 'J / Z', 'Palo'], rock: ['Piedras', 'L / C', 'Roca'], fire: ['Pistola', 'K / X', 'Fuego'], torch: ['Antorcha', 'F / V', 'Antorcha'], shield: ['Escudo', 'E / Q', 'Escudo'] };
const TUT = [
  { t: 'Entras sin nada', story: ['El ataque te dejó sin mochila. Solo tienes tus manos… y las arañas ya te han olido.'], how: 'Salta sobre su cabeza para pisarlas: ¡un pisotón basta!', goal: 'Pisa a las arañas', foes: ['small', 'small'] },
  { tool: 'atk', t: 'La rama de tu amigo', story: ['Tu amigo fue dejando cosas por el camino para que lo siguieras. Aquí clavó su rama favorita: «para que no vayas con las manos vacías».'], how: 'Golpea de cerca con el palo. También corta las telarañas.', goal: 'Golpea a las arañas', foes: ['small', 'small', 'small'], item: 'una rama' },
  { tool: 'rock', t: 'La bolsa de piedras', story: ['Más adelante, una bolsa de piedras. Estas arañas no se acercan: escupen telaraña desde lejos.'], how: 'Las piedras vuelan en arco: apunta un poco alto y respóndeles desde lejos.', goal: 'Vence a las escupidoras', foes: ['normal', 'normal'], item: 'una bolsa de piedras' },
  { tool: 'fire', t: 'Su vieja pistola', story: ['Su pistola, con las últimas balas. Pega mucho más fuerte que una piedra, pero se acaba: úsala con cabeza.'], how: 'Dispara en línea recta. La araña soldado es dura y veloz: cada bala cuenta.', goal: 'Derrota a la araña soldado', foes: ['soldier'], item: 'una pistola' },
  { tool: 'torch', t: 'Antorchas', story: ['El rastro se espesa: telarañas gruesas cierran el camino. Tu amigo dejó antorchas; el fuego las deshace y quema a las arañas cercanas.'], how: 'Si una telaraña te atrapa, enciende la antorcha o machaca SALTAR para soltarte.', goal: 'Quema las telarañas', foes: ['small', 'small'], webs: 2, item: 'unas antorchas' },
  { tool: 'shield', t: 'Escudo de runas', story: ['Un cristal de runas aún brilla en la roca. Su escudo dura 8 segundos y detiene los escupitajos.'], how: 'Actívalo justo cuando te apunten: bloquea la telaraña y te cuesta menos vida.', goal: 'Bloquea y vence', foes: ['normal', 'normal', 'small'], item: 'un cristal de runas' }
];
const ENEMY_TIP = {
  small: ['Araña pequeña', 'Rápida pero frágil. Un pisotón o un golpe bastan.'], normal: ['Araña escupidora', 'Mantiene distancia y lanza telaraña. Respóndele con piedras o balas.'],
  soldier: ['Araña soldado', 'Te persigue, salta huecos y lanza telaraña. Aguanta: usa balas y esquiva.'], gray: ['Araña de nieve', 'Dispara bolas de nieve desde lejos. Acércate rodeándola.'],
  green: ['Araña tóxica', 'Su veneno te daña con el tiempo y no se puede pisar. Vénzela a distancia.'], blower: ['Soplador glacial', 'Su ráfaga te empuja hacia atrás. No se puede pisar.'],
  sand: ['Araña de arena', 'Muy veloz y salta. Pega fuerte: no la dejes acercarse.'], camo: ['Araña camuflada', 'Su coraza protege el frente: ataca por la espalda. No se pisa.'],
  stoneg: ['Araña de piedra', 'Escudo y armadura de roca; lanza piedras. Rompe primero su escudo.'], lavasp: ['Araña de lava', 'Escupe fuego desde lejos. Mantén el movimiento.'],
  venom: ['Araña venenosa', 'Lanza ácido y mantiene distancia. Cierra el espacio rápido.'], crimson: ['Araña carmesí', 'Resistente, veloz y con fuego. Una peleadora de élite.'],
  aqua: ['Araña acuática', 'Nada hacia ti en el agua. Es frágil: un golpe y listo.'], flyer: ['Araña voladora', 'Te levanta con sus garras. Derríbala antes de que te alcance.'],
  duelist: ['Duelista', 'Espada de fuego y escudo de brasa. Fíjate en su guardia.'], kidnap: ['Hiladora de rapto', 'Baja por un hilo para raptar a la chica. Alcánzala con el cono de la escopeta: salta para que llegue.'],
  healer: ['Sanadora de Ceniza', 'Cura a las arañas y a la Viuda. Elimínala primero.'], metal: ['Araña de metal', 'Su armadura reduce tu daño. Golpea fuerte y sin pausa.'], shielded: ['Araña con escudo', 'Bloquea de frente. Rodéala o rompe su escudo.']
};
let TS = null;
function tutSeen() { if (!TS) { try { TS = JSON.parse(Store.get(TUTS) || '{}') || {}; } catch (e) { TS = {}; } } return TS; }
function tutMark(k) { tutSeen()[k] = 1; try { Store.set(TUTS, JSON.stringify(TS)); } catch (e) { } }
function tutReset() { TS = null; try { Store.del(TUTK); Store.del(TUTS); } catch (e) { } }
function tutMarkDone() { try { Store.set(TUTK, 'done'); } catch (e) { } }
function tutIsDone() { try { return Store.get(TUTK) === 'done' || !!(CAMP.done && CAMP.done.cueva); } catch (e) { return false; } }
function inTut() { return G.scene === 'tut' && !!G.tut && G.tut.on && !CAMP.on; }
function tutHas(k) { return !inTut() || !!G.tut.has[k]; }
const tutTouchy = () => { try { return matchMedia('(pointer:coarse)').matches; } catch (e) { return false; } };
const tutKey = k => tutTouchy() ? '(botón «' + TUT_TOOLS[k][2] + '»)' : '[' + TUT_TOOLS[k][1] + ']';

(function tutUI() {
  const st = document.createElement('style');
  st.textContent = `.k.tlock{visibility:hidden!important;pointer-events:none!important}
.k.tpop{animation:tpop .7s ease-out 5}
@keyframes tpop{0%{transform:scale(.7);box-shadow:0 0 0 0 rgba(255,211,106,.85)}60%{transform:scale(1.18);box-shadow:0 0 0 16px rgba(255,211,106,0)}100%{transform:scale(1)}}
#tutobj{position:absolute;left:50%;top:44px;transform:translateX(-50%);width:max-content;max-width:min(92%,560px);padding:6px 16px 7px;border-radius:16px;background:rgba(14,11,22,.82);border:1px solid rgba(242,193,78,.55);color:#f6e7bd;text-align:center;pointer-events:none;opacity:0;transition:opacity .25s;z-index:3}
#tutobj b{display:block;font:700 clamp(12px,2.6vw,15px) var(--body);letter-spacing:.03em}
#tutobj small{display:block;margin-top:2px;font:500 clamp(10.5px,2.2vw,12.5px)/1.3 var(--body);color:#cdbf9b}
body.intut #msg{opacity:0!important}
body.intut #banner{top:40%}
#tutobj.on{opacity:1}
#tip{position:absolute;left:50%;top:max(24%,124px);width:max-content;max-width:min(350px,50%);padding:8px 12px;border-radius:12px;background:rgba(14,11,22,.92);border:1px solid rgba(242,193,78,.5);color:var(--ink);font:500 clamp(10.5px,1.75vw,14px)/1.35 var(--body);pointer-events:none;opacity:0;transform:translate(-50%,-6px);transition:opacity .3s,transform .3s;z-index:30}
#tip.on{opacity:1;transform:translate(-50%,0)}
#tip b{display:block;color:#f2c14e;font:700 clamp(11px,2.3vw,13px) var(--body);letter-spacing:.08em;text-transform:uppercase;margin-bottom:2px}`;
  document.head.appendChild(st);
  const host = $('banner').parentNode;
  const o = document.createElement('div'); o.id = 'tutobj'; host.appendChild(o);
  const t = document.createElement('div'); t.id = 'tip'; host.appendChild(t);
})();
let tipT = 0;
function showTip(title, text, ms) { const t = $('tip'); if (!t) return; t.innerHTML = '<b></b><span></span>'; t.firstChild.textContent = title; t.lastChild.textContent = text; t.classList.add('on'); clearTimeout(tipT); tipT = setTimeout(() => t.classList.remove('on'), ms || 6000); }
function tutSync() {
  const on = inTut(), key = on ? Object.keys(G.tut.has).join() : '*';
  if (tutSync.k === key) return; tutSync.k = key; document.body.classList.toggle('intut', on);
  document.querySelectorAll('.k').forEach(el => { const k = el.dataset.k; if (TUT_TOOLS[k]) el.classList.toggle('tlock', on && !G.tut.has[k]); });
}
function popBtn(k) { const el = document.querySelector('.k[data-k="' + k + '"]'); if (!el) return; el.classList.remove('tpop'); void el.offsetWidth; el.classList.add('tpop'); setTimeout(() => el.classList.remove('tpop'), 3800); }

function tutBegin() {
  G.scene = 'tut'; G.level = { w: TUT_END, surf: [{ x: 0, y: GY, w: TUT_END }] }; G.enemies = []; G.items = []; G.coins = []; G.webs = []; G.projs = []; Q = null; G.cp = 60; G.cam = 0;
  P.ammo = 0; P.rocks = 0; P.torch = 0; P.shieldItems = 0; P.x = 60; P.y = GY - 48; P.sx = 60; P.sy = GY - 48;
  G.tut = { on: true, si: 0, ph: 'idle', has: {}, used: {}, foes: [], lim: TUT_WALL(0), burn: null, hb: 0, ex: 0, cardT: 0, obj: '' }; tutSync.k = null;
}
function tutEnter(si) {
  const t = G.tut, s = TUT[si]; t.si = si; t.ph = 'story'; G.mode = 'story'; t.cardT = performance.now();
  openPanel(`<h2>${s.t}</h2><p style="color:var(--fire);font-size:12px;letter-spacing:.1em;text-transform:uppercase">Prólogo · ${si + 1}/${TUT.length}</p>${s.story.map(x => `<p>${x}</p>`).join('')}<p><b>${s.tool ? 'Aprendes: ' + TUT_TOOLS[s.tool][0] + ' ' + tutKey(s.tool) : 'Aprendes: el pisotón'}</b><br>${s.how}</p><div class="row"><button class="btn go" id="tcgo">¡Vamos!</button></div>`);
  $('tcgo').onclick = () => { closePanel(); G.mode = 'play'; t.ph = s.item ? 'find' : 'fight'; if (!s.item) tutSpawn(); };
  try { $('tcgo').focus({ preventScroll: true }); } catch (e) { }
}
function tutSpawn(extraOnly) {
  const t = G.tut, s = TUT[t.si], B = TUT_B(t.si), wall = TUT_WALL(t.si);
  if (extraOnly) { const x = Math.min(wall - 60, P.x + 420), e = mkEnemy('small', x); e.home = x; t.foes.push(e); G.enemies.push(e); return; }
  t.foes = []; const n = s.foes.length, base = Math.min(P.x + 470, wall - 60 - (n - 1) * 110);
  s.foes.forEach((ty, i) => { const x = Math.max(B + 400, base) + i * 110, e = mkEnemy(ty, x); e.home = x; t.foes.push(e); G.enemies.push(e); });
  if (s.webs) { G.webs = []; for (let i = 0; i < s.webs; i++) G.webs.push({ x: B + 430 + i * 210, y: GY - 26, w: 50, h: 26 }); }
  s.foes.forEach(ty => tutMark('e_' + ty)); t.ex = 0;
}
function tutGet() {
  const t = G.tut, s = TUT[t.si]; t.has[s.tool] = true;
  if (s.tool === 'rock') P.rocks = 20; else if (s.tool === 'fire') P.ammo = 12; else if (s.tool === 'torch') P.torch = 3; else if (s.tool === 'shield') P.shieldItems = 2;
  SFX.buy(); banner('¡Nuevo: ' + TUT_TOOLS[s.tool][0] + '!', '#ffd36a', 2200); webBurst(P.x + 14, P.y + 10, 18, 1.2, 'rgba(255,211,106,'); tutSync(); popBtn(s.tool);
  t.ph = 'fight'; tutSpawn();
}
function tutStageDone() {
  const t = G.tut, old = t.lim; banner('¡Bien hecho!', '#7bd36b', 1500); SFX.buy(); t.burn = { x: old, t: 1.3 };
  for (let i = 0; i < 14; i++) webBurst(old, 60 + i * 28, 2, .9);
  drop('hp', P.x + 40, GY - 120, 20); t.si++;
  if (t.si >= TUT.length) { t.ph = 'exit'; t.lim = TUT_END + 500; } else { t.ph = 'idle'; t.lim = TUT_WALL(t.si); }
}
function tutOutro() {
  const t = G.tut; t.ph = 'outro'; G.mode = 'story'; t.cardT = performance.now();
  openPanel(`<h2>La entrada de la cueva</h2><p style="color:var(--fire);font-size:12px;letter-spacing:.1em;text-transform:uppercase">Fin del prólogo</p><p>Ya sabes pisar, golpear, lanzar, disparar, quemar y protegerte. El rastro de telarañas sigue hacia lo profundo.</p><p><b>Más adelante hay una tienda de un superviviente:</b> gasta las monedas que recojas en botiquines, antorchas, escudos y balas. La armadura la conseguirás más adelante.</p><div class="row"><button class="btn go" id="tcgo">Entrar a la cueva</button></div>`);
  $('tcgo').onclick = () => { closePanel(); tutFinish(false); };
  try { $('tcgo').focus({ preventScroll: true }); } catch (e) { }
}
function tutFinish(skip) {
  const keep = {}; for (const k of ['maxhp', 'coins', 'ammo', 'rocks', 'torch', 'shieldItems']) keep[k] = P[k];
  G.tut = null; loadCave(false); Object.assign(P, keep); P.hp = P.maxhp; P.energy = 500;
  P.ammo = Math.max(P.ammo, 12); P.rocks = Math.max(P.rocks, 20); P.torch = Math.max(P.torch, 3); G.cam = 0;
  tutMarkDone(); tutSync(); $('tutobj').classList.remove('on'); closePanel(); G.mode = 'play';
  banner(skip ? 'La cueva te espera' : '¡Adelante!', '#ffd36a', 1800); showMsg('Sigue el rastro de telarañas', 3);
}
function tutDie() {
  const t = G.tut; P.hp = P.maxhp; P.inv = 2; P.vx = P.vy = 0; P.stuck = 0; P.stuckWeb = null; P.slow = 0; P.fear = 0;
  P.x = Math.max(TUT_B(t.si) + 40, 60); P.y = GY - 48; P.sx = P.x; P.sy = P.y;
  if (t.ph === 'fight') { G.enemies = []; G.projs = []; tutSpawn(); }
  floatText(P.x, P.y - 20, 'Te levantas…', '#9fd8ff'); showMsg('Sin prisa: inténtalo de nuevo', 2.5);
}
function tutObjText() {
  const t = G.tut; if (!inTut()) return null;
  const s = TUT[t.si]; if (t.ph === 'idle' || t.ph === 'exit') return ['Avanza →', '']; if (t.ph === 'find') return ['Busca ' + s.item + ' →', 'Brilla en el suelo, un poco más adelante'];
  if (t.ph !== 'fight') return null;
  const tot = t.foes.length, k = t.foes.filter(e => e.hp <= 0).length;
  let txt = s.goal + ' ' + k + '/' + tot; if (s.webs) txt += ' · telarañas ' + (s.webs - G.webs.length) + '/' + s.webs;
  if (s.tool && !t.used[s.tool]) txt = 'Usa ' + TUT_TOOLS[s.tool][0].toLowerCase() + ' ' + tutKey(s.tool) + ' · ' + txt;
  return [txt, s.how];
}
function tutTips() {
  if (inTut()) return; const sn = tutSeen();
  if (G.mode === 'shop') { if (!sn.shop) { tutMark('shop'); showTip('Tienda', 'Gasta tus monedas en vida, balas, antorchas, escudos y armadura. Aquí puedes prepararte antes del jefe.', 7000); } return; }
  if (G.mode !== 'play' || !G.enemies) return;
  for (const e of G.enemies) if (e.hp > 0 && e.type && ENEMY_TIP[e.type] && !sn['e_' + e.type] && Math.abs(e.x - P.x) < 520) { tutMark('e_' + e.type); showTip('Nueva araña · ' + ENEMY_TIP[e.type][0], ENEMY_TIP[e.type][1], 6500); break; }
}

/* ===== Tarjeta de "objeto nuevo": explica armas, espadas y equipo la primera vez que los consigues ===== */
const ITEM_INFO = {
  cape: ['Capa de Lava', 'Doble salto, y mantén SALTAR para planear. Bloquea proyectiles y da inmunidad al hielo. Se recarga con Gemas de Lava.'],
  lamp: ['Antorcha mejorada', 'Toca F: la llama de siempre. Mantén F: haz de luz que ciega a las arañas, las hace girar y deja su cola al descubierto. Gasta pilas.'],
  milk: ['Tarro de leche', 'Neutraliza el veneno de las arañas verdes. Se usa solo cuando te envenenan.'],
  shield: ['Escudo de runas', 'Púlsalo para activarlo 8 segundos: absorbe hasta 40 de daño y detiene proyectiles.'],
  'a:ice': ['Armadura de hielo', 'Casco, torso y extremidades absorben daño. Con las tres piezas puestas ya no resbalas en el hielo.'],
  'a:stone': ['Armadura de piedra', 'Cada subjefe suelta una pieza. Absorbe daño y, si llega a 0, no se repara hasta pasar por un taller.'],
  'a:iron': ['Armadura', 'Absorbe daño con una barra azul. Cuando se agota, se rompe: repárala en una tienda.'],
  'a:royal': ['Armadura real', 'Absorbe daño con una barra azul. Cuando se agota, se rompe: repárala en una tienda.']
};
function itemCard(k, n) {
  const wi = id => WINFO.find(w => w.id === id);
  if (k[0] === 'w' && k[1] === ':') { const i = wi(k.slice(2)); if (!i) return null; return ['Nueva arma · ' + i.n, i.ab.slice(0, 2).join(' · ') + '. ' + i.use + (i.stream ? ' ' + i.stream : i.cost ? ' Gasta ' + i.cost + (i.cost > 1 ? ' balas' : ' bala') + ' por disparo.' : '') + (n > 1 ? ' Cambia de arma con R o la rueda.' : '')]; }
  if (k[0] === 's' && k[1] === ':') { const i = wi(k.slice(2)); if (!i) return null; return ['Nueva espada · ' + i.n, i.ab.slice(0, 2).join(' · ') + '. ' + i.use]; }
  const t = ITEM_INFO[k]; return t ? ['Nuevo · ' + t[0], t[1]] : null;
}
function itemWatch() {
  if (!(CAMP.on && P && G.mode === 'play')) return;
  const B = P._ib || (P._ib = {}), sn = tutSeen(), cur = [];
  for (const w of (P.weapons || [])) cur.push('w:' + w);
  if (P.sword && P.sword !== 'stick' && !(P.poss > 0) && !(['sice', 'sacid', 'sbolt'].includes(P.sword) && !(CAMP.gear.msw && CAMP.gear.msw[P.sword]))) cur.push('s:' + P.sword);
  if (P.capeOwn) cur.push('cape'); if (P.lamp) cur.push('lamp'); if (P.milk > 0) cur.push('milk'); if (P.shieldItems > 0) cur.push('shield');
  const ar = typeof cArmorInfo === 'function' ? cArmorInfo(P) : null; if (ar) cur.push('a:' + ar.kind);
  if (!P._ibInit) { P._ibInit = 1; cur.forEach(k => B[k] = 1); return; }
  for (const k of cur) if (!B[k]) {
    B[k] = 1; if (sn['i_' + k]) continue; tutMark('i_' + k);
    const c = itemCard(k, (P.weapons || []).length); if (c) { setTimeout(() => showTip(c[0], c[1], 9000), 700); break; }
  }
}
function tutTick() {
  const nowT = performance.now(), dt = Math.min(.05, (nowT - (tutTick.l || nowT)) / 1000); tutTick.l = nowT;
  tutSync(); tutTips(); itemWatch();
  const t = G.tut, o = $('tutobj');
  if (!inTut()) { if (o && o.classList.contains('on')) o.classList.remove('on'); return; }
  if (G.mode === 'story') { if (t.cardT && nowT - t.cardT > 700 && pressed.jump) { const b = $('tcgo'); if (b) b.click(); } return; }
  if (G.mode !== 'play') return;
  if (P.x + P.w > t.lim) { P.x = t.lim - P.w; if (P.vx > 0) P.vx = 0; }
  if (t.burn) { t.burn.t -= dt; if (t.burn.t <= 0) t.burn = null; }
  const s = TUT[t.si];
  if (P.atkT > 0) t.used.atk = 1; if (P.torchFx > 0) t.used.torch = 1; if (P.shieldT > 0) t.used.shield = 1;
  for (const p of G.projs) if (p.o === 'p') { if (p.k === 'rock') t.used.rock = 1; else if (p.k === 'fire') t.used.fire = 1; }
  if (t.ph === 'idle' && P.x > TUT_B(t.si) + 60) tutEnter(t.si);
  else if (t.ph === 'find' && Math.abs(P.x + 14 - (TUT_B(t.si) + 300)) < 40) tutGet();
  else if (t.ph === 'fight') {
    const alive = t.foes.some(e => e.hp > 0), websLeft = !!s.webs && G.webs.length > 0;
    if (!alive && !websLeft) {
      if (s.tool && !t.used[s.tool]) { t.ex -= dt; if (t.ex <= 0) { t.ex = 1; tutSpawn(true); floatText(P.x, P.y - 24, '¡Otra más! Úsalo', '#ffd36a'); } }
      else tutStageDone();
    }
  } else if (t.ph === 'exit' && P.x > TUT_B(6) + 300) tutOutro();
  t.hb -= dt; if (P.hp < 35 && t.hb <= 0 && !G.items.some(i => i.k === 'hp')) { t.hb = 10; drop('hp', P.x + 30, GY - 160, 25); floatText(P.x, P.y - 30, 'Cae un corazón', '#ff8aa0'); }
  const ob = tutObjText(), key = ob ? ob.join('|') : ''; if (key !== t.obj) { t.obj = key; o.innerHTML = ob ? '<b></b><small></small>' : ''; if (ob) { o.firstChild.textContent = ob[0]; o.lastChild.textContent = ob[1]; o.lastChild.style.display = ob[1] ? '' : 'none'; } } o.classList.toggle('on', !!ob);
}
function relicIcon(k, x, y) {
  ctx.save(); ctx.lineCap = 'round';
  if (k === 'atk') { ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x - 12, y + 12); ctx.lineTo(x + 14, y - 26); ctx.stroke(); ctx.strokeStyle = '#b07a3e'; ctx.lineWidth = 2; ctx.stroke(); }
  else if (k === 'rock') { ctx.fillStyle = '#8b8f9c'; for (const [dx, dy, r] of [[-10, 8, 8], [8, 8, 9], [-1, -4, 8]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, 7); ctx.fill(); } ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(x - 4, y - 8, 3, 0, 7); ctx.fill(); }
  else if (k === 'fire') { ctx.fillStyle = '#2a2833'; ctx.fillRect(x - 16, y - 12, 32, 10); ctx.fillRect(x - 8, y - 4, 10, 20); ctx.fillStyle = '#ff8a2b'; ctx.fillRect(x + 12, y - 11, 6, 6); }
  else if (k === 'torch') { ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(x, y - 10); ctx.stroke(); ctx.fillStyle = '#e8541f'; ctx.beginPath(); ctx.ellipse(x, y - 20, 8, 13, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.ellipse(x, y - 18, 4, 8, 0, 0, 7); ctx.fill(); }
  else if (k === 'shield') { ctx.fillStyle = '#7fd0ff'; ctx.strokeStyle = '#d8f2ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y - 24); ctx.lineTo(x + 14, y); ctx.lineTo(x, y + 18); ctx.lineTo(x - 14, y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.restore();
}
function tutCurtain(x, a) {
  if (x < -90 || x > W + 90 || a <= 0) return;
  const sw = t => Math.sin(G.t * 1.4 + t) * 2.2, offs = [-36, -24, -12, 0, 12, 24, 36];
  ctx.save(); ctx.lineCap = 'round';
  // si se está quemando: resplandor naranja que sube
  if (a < 1) { const g = ctx.createLinearGradient(0, GY, 0, 0); g.addColorStop(0, `rgba(255,150,50,${(1 - a) * .75})`); g.addColorStop(1, `rgba(255,90,30,${(1 - a) * .1})`); ctx.fillStyle = g; ctx.fillRect(x - 50, 0, 100, GY); }
  ctx.globalAlpha = a;
  // cuerpo denso y translúcido
  const bg = ctx.createLinearGradient(x - 46, 0, x + 46, 0); bg.addColorStop(0, 'rgba(214,223,238,0)'); bg.addColorStop(.25, 'rgba(214,223,238,.28)'); bg.addColorStop(.5, 'rgba(228,234,246,.4)'); bg.addColorStop(.75, 'rgba(214,223,238,.28)'); bg.addColorStop(1, 'rgba(214,223,238,0)');
  ctx.fillStyle = bg; ctx.fillRect(x - 46, 0, 92, GY);
  // abanico de hilos gruesos en techo y suelo
  ctx.strokeStyle = 'rgba(226,232,244,.7)'; ctx.lineWidth = 1.5;
  for (let k = -5; k <= 5; k++) { ctx.beginPath(); ctx.moveTo(x + k * 4, 0); ctx.lineTo(x + k * 9, 70); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x + k * 4, GY); ctx.lineTo(x + k * 9, GY - 56); ctx.stroke(); }
  // cables verticales gruesos con ligera curva
  offs.forEach((o, n) => { ctx.strokeStyle = 'rgba(232,238,248,.85)'; ctx.lineWidth = n % 3 === 0 ? 3 : 2; ctx.beginPath(); ctx.moveTo(x + o, 0); ctx.quadraticCurveTo(x + o * 1.2 + sw(n), GY * .5, x + o, GY); ctx.stroke(); });
  // trama: bandas horizontales que cuelgan + diagonales cruzadas
  for (let r = 0; r < 12; r++) {
    const yy = 20 + r * 38, sag = 9 + (r % 3) * 3; ctx.lineWidth = r % 4 === 0 ? 2.2 : 1.3; ctx.strokeStyle = `rgba(222,230,244,${r % 4 === 0 ? .85 : .6})`;
    for (let n = 0; n < offs.length - 1; n++) { ctx.beginPath(); ctx.moveTo(x + offs[n], yy + (n % 2) * 3); ctx.quadraticCurveTo(x + (offs[n] + offs[n + 1]) / 2, yy + sag + sw(r + n) * .6, x + offs[n + 1], yy + ((n + 1) % 2) * 3); ctx.stroke(); }
  }
  ctx.strokeStyle = 'rgba(214,223,238,.4)'; ctx.lineWidth = 1;
  for (let r = 0; r < 12; r += 2) for (let n = 0; n < offs.length - 1; n += 2) { const y0 = 20 + r * 38; ctx.beginPath(); ctx.moveTo(x + offs[n], y0); ctx.lineTo(x + offs[n + 1], y0 + 76); ctx.moveTo(x + offs[n + 1], y0); ctx.lineTo(x + offs[n], y0 + 76); ctx.stroke(); }
  // grumos de seda y capullos colgando
  ctx.fillStyle = 'rgba(240,244,252,.55)';[[-12, 120, 7, 12], [24, 210, 8, 14], [-24, 300, 6, 10], [12, 395, 8, 13]].forEach(([o, yy, rx, ry]) => { ctx.beginPath(); ctx.ellipse(x + o, yy, rx, ry, 0, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(232,238,248,.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + o, yy - ry); ctx.lineTo(x + o, yy - ry - 16); ctx.stroke(); });
  // hilachas sueltas en los bordes
  ctx.strokeStyle = 'rgba(214,223,238,.5)'; ctx.lineWidth = 1;
  for (let k = 0; k < 10; k++) { const yy = 30 + k * 36, d = k % 2 ? 1 : -1; ctx.beginPath(); ctx.moveTo(x + d * 36, yy); ctx.quadraticCurveTo(x + d * (46 + (k % 3) * 4), yy + 8 + sw(k), x + d * (52 + (k % 4) * 3), yy + 22); ctx.stroke(); }
  // rocío
  ctx.fillStyle = '#fff'; for (let k = 0; k < 10; k++) { ctx.globalAlpha = a * (.4 + .5 * Math.sin(G.t * 3 + k * 1.7)); ctx.beginPath(); ctx.arc(x + offs[(k * 3) % 7], 50 + k * 42, 2, 0, 7); ctx.fill(); }
  ctx.restore();
}
function tutDraw() {
  const t = G.tut; if (!t) return;
  for (let i = 0; i < 9; i++) skullPile(sx(420 + i * 640), GY, .8);
  if (t.lim < TUT_END) {
    tutCurtain(sx(t.lim), 1);
    if (Math.abs(P.x - t.lim) < 280 && (t.ph === 'fight' || t.ph === 'find')) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '600 13px Chakra Petch, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Telarañas gruesas', sx(t.lim), 24); ctx.textAlign = 'left'; }
  }
  if (t.burn) tutCurtain(sx(t.burn.x), clamp(t.burn.t / 1.3, 0, 1));
  const s = TUT[t.si];
  if (t.ph === 'find' && s && s.tool) {
    const rx = sx(TUT_B(t.si) + 300); if (rx > -60 && rx < W + 60) {
      const bob = Math.sin(G.t * 3) * 4, g = ctx.createRadialGradient(rx, GY - 30 + bob, 4, rx, GY - 30 + bob, 54); g.addColorStop(0, 'rgba(255,211,106,.5)'); g.addColorStop(1, 'rgba(255,211,106,0)');
      ctx.fillStyle = g; ctx.fillRect(rx - 60, GY - 96, 120, 120);
      ctx.fillStyle = '#3a3050'; ctx.fillRect(rx - 22, GY - 10, 44, 10); ctx.fillStyle = '#51446e'; ctx.fillRect(rx - 22, GY - 10, 44, 3);
      relicIcon(s.tool, rx, GY - 32 + bob);
      ctx.fillStyle = '#ffd36a'; ctx.beginPath(); ctx.moveTo(rx - 7, GY - 74 + bob); ctx.lineTo(rx + 7, GY - 74 + bob); ctx.lineTo(rx, GY - 64 + bob); ctx.fill();
    }
  }
}
/* enganches con el juego existente */
const _tutDW = drawWebsAndDeco; drawWebsAndDeco = function () { _tutDW(); if (inTut()) tutDraw(); };
const _tutPT = polishTick; polishTick = function () { _tutPT(); tutTick(); };
const _tutHurt = hurt; hurt = function (dmg, srcX, o) { if (inTut()) { if (P.hp <= 10) return; dmg = Math.min(dmg * .6, Math.max(1, P.hp - 8)); } return _tutHurt(dmg, srcX, o); };
const _tutDie = die; die = function () { if (inTut()) return tutDie(); return _tutDie(); };
const _tutDrop = drop; drop = function (k, x, y, v) { if (inTut() && ((k === 'ammo' && !tutHas('fire')) || (k === 'torch' && !tutHas('torch')) || k === 'shield')) { k = 'coin'; v = 5; } return _tutDrop(k, x, y, v); };
const _tutHC = hudChip; hudChip = function (id, on, e) { if (inTut() && id === 'chTo' && !G.tut.has.torch) on = false; return _tutHC(id, on, e); };
const _tutNG = newGame; newGame = function () { _tutNG(); if (!tutIsDone()) tutBegin(); else G.tut = null; };
const _tutSP = startPlay; startPlay = function () { if (G.tut && G.tut.on) { G.mode = 'play'; tutEnter(0); return; } _tutSP(); };
const _tutRR = runResume; runResume = function () { tutMarkDone(); G.tut = null; return _tutRR.apply(this, arguments); };

/* =====================================================================
   MI CASA + MASCOTAS ARAÑA
   Arquitectura: datos (PETS/ITEMS/WALLS) → estado guardado aparte (HM, clave 'cueva_casa_v1')
   → dibujo (drawPet/drawItem) → tienda dentro de Mi Casa → página Mi Casa (openHome)
   → habilidades en misiones (PM + ganchos sobre cProjEffect/cDrops/cDie/cLevelEnd/arcEnd).
   ===================================================================== */
const HK = 'cueva_casa_v1';
const PETS = [
  { id: 'negra', n: 'Hollín', col: '#2e2d3a', c2: '#5a5870', ab: 'Escudo de hollín', desc: 'Reduce un 70% el daño de las llamas enemigas y apaga antes tu quemadura.', price: 3000 },
  { id: 'verde', n: 'Brote', col: '#52c45e', c2: '#9be59f', ab: 'Antídoto', desc: 'Neutraliza las balas de ácido: no te hacen nada.', price: 3000 },
  { id: 'plomo', n: 'Guijarro', col: '#8a909e', c2: '#c0c5d0', ab: 'Piel de piedra', desc: 'Desvía las balas de roca: no te hacen nada.', price: 3000 },
  { id: 'roja', n: 'Rubí', col: '#e0455a', c2: '#ff93a0', ab: 'Corazón valiente', desc: 'Cada enemigo derrotado te cura 3 de vida; cada 8 derrotados sube tu vida máxima +5 (hasta +25 en la misión).', price: 5000 },
  { id: 'celeste', n: 'Escarcha', col: '#82d6f2', c2: '#d4f4ff', ab: 'Remiendo helado', desc: 'Cada enemigo derrotado repara 4 puntos de tu armadura.', price: 5000 },
  { id: 'azul', n: 'Zafiro', col: '#4f78ea', c2: '#98b4ff', ab: 'Escudo largo', desc: 'Tu escudo dura 14 s en vez de 8 s.', price: 4000 },
  { id: 'cafe', n: 'Moka', col: '#a06f43', c2: '#d6a878', ab: 'Distracción', desc: 'Cada 7 s distrae a 2 enemigos cercanos: se aturden y tardan más en atacar.', price: 4000 },
  { id: 'naranja', n: 'Brasa', col: '#f28b26', c2: '#ffc67a', ab: 'Quemahilos', desc: 'Cada 9 s quema una telaraña cercana del nivel.', price: 5000 },
  { id: 'blanca', n: 'Nube', col: '#f4f1ee', c2: '#ffffff', ab: 'Segunda oportunidad', desc: 'Si pierdes toda la vida, te revive una vez por misión con la mitad de vida.', price: 9000 },
  { id: 'rosada', n: 'Algodón', col: '#f68fba', c2: '#ffc4dc', ab: 'Cámara lenta', desc: 'Ralentiza a los enemigos que se acercan a ti.', price: 6000 },
  { id: 'periodico', n: 'Periódico', col: '#d8d3c4', c2: '#f3efe2', ab: 'Recolector de arañas', desc: 'Vuela en la arena y atrapa arañas enemigas (no jefes) sacándolas de la arena. Cada 9 s; el enfriamiento se ve sobre ella.', price: 0, av: true}
];
// cat: Muebles | Decoración | Juguetes | Cuidado. k: floor | rug | wall. seat: altura del asiento para las mascotas
const ITEMS = [
  { id: 'silla', n: 'Silla', cat: 'Muebles', price: 250, k: 'floor', w: 50, h: 66, seat: 30 },
  { id: 'mesa', n: 'Mesa', cat: 'Muebles', price: 400, k: 'floor', w: 100, h: 52 },
  { id: 'sillon', n: 'Sillón', cat: 'Muebles', price: 700, k: 'floor', w: 92, h: 66, seat: 32 },
  { id: 'sofa', n: 'Sofá', cat: 'Muebles', price: 1100, k: 'floor', w: 160, h: 70, seat: 34 },
  { id: 'television', n: 'Televisión', cat: 'Muebles', price: 1200, k: 'floor', w: 110, h: 86 },
  { id: 'velador', n: 'Velador', cat: 'Muebles', price: 350, k: 'floor', w: 54, h: 70 },
  { id: 'cocina', n: 'Cocina', cat: 'Muebles', price: 1400, k: 'floor', w: 120, h: 92 },
  { id: 'alfombra', n: 'Alfombra', cat: 'Decoración', price: 500, k: 'rug', w: 170, h: 46 },
  { id: 'lampara', n: 'Lámpara', cat: 'Decoración', price: 300, k: 'floor', w: 46, h: 130 },
  { id: 'puffs', n: 'Puff', cat: 'Decoración', price: 250, k: 'floor', w: 56, h: 40, seat: 24 },
  { id: 'almohadas', n: 'Almohadas', cat: 'Decoración', price: 200, k: 'floor', w: 70, h: 26, seat: 12 },
  { id: 'cuadros', n: 'Cuadro', cat: 'Decoración', price: 300, k: 'wall', w: 70, h: 56 },
  { id: 'plantas', n: 'Planta', cat: 'Decoración', price: 250, k: 'floor', w: 50, h: 78 },
  { id: 'fogata', n: 'Fogata', cat: 'Decoración', price: 450, k: 'floor', w: 84, h: 78 },
  { id: 'arbolnav', n: 'Árbol de Navidad', cat: 'Decoración', price: 900, k: 'floor', w: 90, h: 150 },
  { id: 'regalos', n: 'Regalos', cat: 'Decoración', price: 350, k: 'floor', w: 92, h: 54 },
  { id: 'pancarta', n: 'Pancarta Merry Christmas', cat: 'Decoración', price: 600, k: 'wall', w: 350, h: 100 },
  { id: 'pelota', n: 'Pelota', cat: 'Juguetes', price: 200, k: 'floor', w: 24, h: 24, ball: 10 },
  { id: 'castillo', n: 'Castillo', cat: 'Juguetes', price: 800, k: 'floor', w: 90, h: 80 },
  { id: 'carrito', n: 'Carrito', cat: 'Juguetes', price: 450, k: 'floor', w: 64, h: 40 },
  { id: 'balon', n: 'Balón', cat: 'Juguetes', price: 300, k: 'floor', w: 30, h: 30, ball: 13 },
  { id: 'oso', n: 'Oso de peluche', cat: 'Juguetes', price: 500, k: 'floor', w: 52, h: 62, seat: 14 },
  { id: 'casam', n: 'Casa para mascotas', cat: 'Cuidado', price: 900, k: 'floor', w: 96, h: 84, home: 1 }
];
/* Peluches: uno por cada araña del Aracnopedia (modelos 3D generados en el bloque M3) */
const plushK = a => a.boss ? 1.25 : a.id === 'small' ? .8 : 1;
ALB.forEach(a => ITEMS.push({ id: 'pl_' + a.id, n: 'Peluche ' + a.n, cat: 'Aracnopeluche', price: a.boss ? 900 : 450, k: 'floor', w: Math.round(68 * plushK(a)), h: Math.round(58 * plushK(a)), seat: 0, plush: a.id }));
/* Trofeos del evento La Llegada del Año Viejo (no se venden; ver AV.eco) */
ITEMS.push(
  { id: 'mn_paper', n: 'Monigote Araña Periódico', cat: 'Monigotes', price: 450, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_paperw', n: 'Monigote Araña Látigo', cat: 'Monigotes', price: 450, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av1a', n: 'Monigote Malos Deseos', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av1b', n: 'Monigote Promesas Incumplidas', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av1c', n: 'Monigote Deseos', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av2a', n: 'Monigote Malos Deseos II', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av2b', n: 'Monigote Promesas Incumplidas II', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av2c', n: 'Monigote Deseos II', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av3a', n: 'Monigote Malos Deseos III', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av3b', n: 'Monigote Promesas Incumplidas III', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_av3c', n: 'Monigote Deseos III', cat: 'Monigotes', price: 900, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'mn_avviejo', n: 'Monigote El Año Viejo', cat: 'Monigotes', price: 1200, k: 'floor', w: 104, h: 132, seat: 0, mon: 1 },
  { id: 'av_peluche', n: 'Peluche de la araña del Año Viejo', cat: 'Año Viejo', price: 0, k: 'floor', w: 70, h: 74, seat: 0 },
  { id: 'av_trofeo', n: 'Premio «Salvador del Pueblo»', cat: 'Año Viejo', price: 0, k: 'floor', w: 56, h: 78 },
  { id: 'av_cuadro', n: 'Cuadro: la araña de fuego quemada', cat: 'Año Viejo', price: 0, k: 'wall', w: 92, h: 72 });
const FOODS = [
  { id: 'croquetas', n: 'Croquetas de araña ×5', short: 'Croquetas', emoji: '🍖', price: 300, qty: 5, like: null, col: '#b8743a' },
  { id: 'manzanas', n: 'Manzanas', emoji: '🍎', price: 160, qty: 3, like: 'roja', col: '#e0455a' },
  { id: 'pepino', n: 'Pepino', emoji: '🥒', price: 140, qty: 3, like: 'cafe', col: '#4f9e3a' },
  { id: 'guineo', n: 'Guineo', emoji: '🍌', price: 150, qty: 3, like: 'naranja', col: '#f2c33c' },
  { id: 'galleta', n: 'Galleta', emoji: '🍪', price: 180, qty: 3, like: 'negra', col: '#b8793a' },
  { id: 'uva', n: 'Uva', emoji: '🍇', price: 160, qty: 3, like: 'verde', col: '#8b4a9e' },
  { id: 'coco', n: 'Coco', emoji: '🥥', price: 200, qty: 3, like: 'celeste', col: '#b98a55' },
  { id: 'mango', n: 'Mango', emoji: '🥭', price: 220, qty: 3, like: 'azul', col: '#f39a2a' },
  { id: 'pizza', n: 'Pizza', emoji: '🍕', price: 280, qty: 3, like: 'blanca', col: '#e8b85a' },
  { id: 'pera', n: 'Pera', emoji: '🍐', price: 170, qty: 3, like: 'rosada', col: '#9ccf3a' }
];
const FD = {}; FOODS.forEach(f => FD[f.id] = f);
const FAV = {}; FOODS.forEach(f => { if (f.like) FAV[f.like] = f.id; });
const EAT_T = 2.1;
const FOOD = FOODS[0];
const WALLS = [['#3a2a4d', 'Ciruela'], ['#2d3e4f', 'Noche'], ['#3e5a47', 'Musgo'], ['#6b3a3a', 'Rubí'], ['#7a5a34', 'Ámbar'], ['#4a4a58', 'Pizarra'], ['#7b4a6e', 'Mora'], ['#d9c9a8', 'Arena']];
const WALL_PRICE = 400, DECAY = 1.2 /* saciedad por minuto */, MAXPLACED = 40;
const FLOOR_Y0 = 385, FLOOR_Y1 = 525;
const IT = {}; ITEMS.forEach(i => IT[i.id] = i); const PT = {}; PETS.forEach(p => PT[p.id] = p);

/* Dos habitaciones: la del Guerrero y la del Explorador. HM guarda la habitación activa; la otra espera en HM.stash */
const CURT_COLS = [['#7a2d4a', 'Vino'], ['#2d5a8a', 'Azul'], ['#2f7a4a', 'Verde'], ['#c9962e', 'Mostaza'], ['#6a3a9a', 'Morado'], ['#e8e0d0', 'Crema'], ['#2a2530', 'Negro'], ['#d86a9a', 'Rosa']], CURT_STY = [['liso', 'Liso', '▭'], ['rayas', 'Rayas', '▥'], ['lunares', 'Lunares', '⚪'], ['tela', 'Telaraña', '🕸️'], ['estrellas', 'Estrellas', '⭐'], ['volados', 'Volados', '🎀']];
const curtOK = o => ({ col: o && CURT_COLS.some(q => q[0] === o.col) ? o.col : '#7a2d4a', st: o && CURT_STY.some(q => q[0] === o.st) ? o.st : 'liso' });
const RF = ['own', 'placed', 'walls', 'wall', 'pets', 'names', 'food', 'feed', 'sel', 'curt', 'hats', 'hatN'], HAT_PRICE = 180, ROOM_WALL = { p1: '#3a2a4d', p2: '#2d3e4f' }, ROOM_N = { p1: 'Guerrero', p2: 'Explorador' };
let HM = { hats: {}, hatN: 0, curt: { col: '#7a2d4a', st: 'liso' }, room: null, stash: {}, unl: false, own: {}, placed: [], walls: { '#3a2a4d': 1 }, wall: '#3a2a4d', pets: {}, food: 0, feed: {}, sel: null, uid: 1 };
(function homeLoad() {
  try {
    const s = JSON.parse(Store.get(HK) || 'null'); if (!s) return;
    HM.unl = !!s.unl; HM.own = s.own || {}; HM.placed = Array.isArray(s.placed) ? s.placed.filter(p => IT[p.id]) : []; HM.walls = Object.assign({ '#3a2a4d': 1 }, s.walls || {});
    HM.wall = HM.walls[s.wall] ? s.wall : '#3a2a4d'; HM.pets = {}; for (const k in (s.pets || {})) if (PT[k]) HM.pets[k] = { s: +s.pets[k].s || 0, t: +s.pets[k].t || Date.now() };
    HM.food = s.food | 0; HM.feed = {}; for (const k in (s.feed || {})) if (FD[k]) HM.feed[k] = Math.max(0, +s.feed[k] | 0);
    HM.names = {}; for (const k in (s.names || {})) if (PT[k] && typeof s.names[k] === 'string') HM.names[k] = s.names[k].replace(/[<>]/g, '').trim().slice(0, 14);
    HM.sel = PT[s.sel] && HM.pets[s.sel] ? s.sel : null; HM.uid = Math.max(1, s.uid | 0, ...HM.placed.map(p => p.uid | 0)) + 1;
    HM.curt = curtOK(s.curt); HM.hats = {}; for (const k in (s.hats || {})) if (PT[k] && s.hats[k]) HM.hats[k] = 1; HM.hatN = Math.max(Object.keys(HM.hats).length, s.hatN | 0);
    HM.room = s.room === 'p1' || s.room === 'p2' ? s.room : null; /* null = casa de antes: la adopta quien la abra primero */
    HM.stash = s.stash && typeof s.stash === 'object' ? s.stash : {}; for (const k in HM.stash) for (const q of (HM.stash[k].placed || [])) HM.uid = Math.max(HM.uid, (q.uid | 0) + 1);
  } catch (e) { }
})();
const petName = id => (HM.names && HM.names[id]) || (PT[id] && PT[id].n) || '';
const escH = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* iconos de los personajes (busto) para las habitaciones */
function roomIcon(cv, k) {
  const c = cv.getContext('2d'); c.clearRect(0, 0, 72, 72); c.save(); c.beginPath(); c.arc(36, 36, 35, 0, 7); c.clip(); const bg = c.createLinearGradient(0, 0, 0, 72); bg.addColorStop(0, k === 'p2' ? '#f0d79a' : '#7fc4d0'); bg.addColorStop(1, k === 'p2' ? '#b88a4a' : '#2f6d8a'); c.fillStyle = bg; c.fillRect(0, 0, 72, 72); c.translate(36, 38);
  const sk = '#f0c49a', body = k === 'p2' ? '#5bb9e6' : '#2f7d8a';
  c.fillStyle = body; c.beginPath(); c.moveTo(-26, 34); c.quadraticCurveTo(-26, 14, 0, 14); c.quadraticCurveTo(26, 14, 26, 34); c.closePath(); c.fill();
  c.fillStyle = sk; c.beginPath(); c.arc(0, -2, 17, 0, 7); c.fill();
  c.fillStyle = '#1b1224'; c.beginPath(); c.arc(-6, 0, 2.2, 0, 7); c.arc(6, 0, 2.2, 0, 7); c.fill(); c.strokeStyle = '#8a4a3a'; c.lineWidth = 1.6; c.beginPath(); c.arc(0, 6, 5, .2, Math.PI - .2); c.stroke();
  if (k === 'p2') { /* explorador: gorra y camiseta celestes, y paraguas */
    c.fillStyle = '#58bdea'; c.beginPath(); c.arc(0, -8, 18, Math.PI, 0); c.closePath(); c.fill(); c.fillStyle = '#3a9fd0'; c.beginPath(); c.moveTo(2, -10); c.lineTo(26, -8); c.lineTo(25, -3); c.lineTo(2, -5); c.closePath(); c.fill(); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(-10, -20, 8, 3);
    c.fillStyle = '#e0453a'; c.beginPath(); c.arc(21, 12, 11, Math.PI, 0); c.fill(); c.strokeStyle = '#6a3a1a'; c.lineWidth = 2; c.beginPath(); c.moveTo(21, 12); c.lineTo(21, 30); c.stroke();
  } else { /* guerrero: pelo oscuro, cinta roja y espada al hombro */
    c.fillStyle = '#0f0d12'; c.beginPath(); c.arc(0, -6, 18, Math.PI * 1.02, Math.PI * 1.98); c.lineTo(14, -8); c.lineTo(-14, -8); c.fill();
    c.fillStyle = '#d8283a'; c.fillRect(-18, -11, 36, 6); c.beginPath(); c.moveTo(16, -9); c.lineTo(28, -4); c.lineTo(26, -12); c.fill();
    c.save(); c.rotate(.55); c.fillStyle = '#c8ccd6'; c.fillRect(20, -34, 5, 40); c.fillStyle = '#e0a020'; c.fillRect(15, 4, 15, 4); c.restore();
  }
  c.restore(); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.beginPath(); c.arc(36, 36, 34, 0, 7); c.stroke();
}
function hSwapRoom(k) {
  if (HM.room === k) return; const o = HM.stash[k] || {}, w0 = ROOM_WALL[k];
  if (HM.room) { const cur = {}; for (const f of RF) cur[f] = HM[f]; HM.stash[HM.room] = JSON.parse(JSON.stringify(cur)); }
  delete HM.stash[k]; HM.room = k;
  HM.own = o.own || {}; HM.placed = Array.isArray(o.placed) ? o.placed.filter(p => IT[p.id]) : []; HM.walls = Object.assign({ [w0]: 1 }, o.walls || {}); HM.wall = HM.walls[o.wall] ? o.wall : w0;
  HM.pets = {}; for (const q in (o.pets || {})) if (PT[q]) HM.pets[q] = { s: +o.pets[q].s || 0, t: +o.pets[q].t || Date.now() };
  HM.names = o.names || {}; HM.food = o.food | 0; HM.feed = {}; for (const q in (o.feed || {})) if (FD[q]) HM.feed[q] = Math.max(0, +o.feed[q] | 0);
  HM.sel = PT[o.sel] && HM.pets[o.sel] ? o.sel : null; HM.curt = curtOK(o.curt); HM.hats = {}; for (const k in (o.hats || {})) if (PT[k] && o.hats[k]) HM.hats[k] = 1; HM.hatN = Math.max(Object.keys(HM.hats).length, o.hatN | 0); hSave();
}
function hSave() { try { Store.set(HK, JSON.stringify(HM)); } catch (e) { } }
addEventListener('pagehide', () => hSave()); document.addEventListener('visibilitychange', () => { if (document.hidden) hSave(); });
function foodStock(id) { return id === 'croquetas' ? Math.max(0, HM.food | 0) : Math.max(0, HM.feed[id] | 0); }
function foodAdd(id, n) { if (id === 'croquetas') HM.food = Math.max(0, HM.food + n); else HM.feed[id] = Math.max(0, foodStock(id) + n); }
function foodTake(id) { if (id === 'croquetas') HM.food = Math.max(0, HM.food - 1); else HM.feed[id] = Math.max(0, foodStock(id) - 1); }
function foodTotal() { return FOODS.reduce((n, f) => n + foodStock(f.id), 0); }
function homeUnlocked() { if (CAMP.done && CAMP.done.ciudad && !HM.unl) { HM.unl = true; hSave(); } return !!HM.unl; }
function leashOk() { return !!(CAMP.arc && CAMP.arc.clear && Object.keys(CAMP.arc.clear).length); }
function petSat(id) { const p = HM.pets[id]; return p ? Math.max(0, p.s - (Date.now() - p.t) / 60000 * DECAY) : 0; }
function petSetSat(id, v) { HM.pets[id] = { s: clamp(v, 0, 100), t: Date.now() }; }
function petMood(id) { const s = petSat(id); return s >= 55 ? 'happy' : s >= 25 ? 'sad' : 'angry'; }
const MOODN = { happy: 'Feliz', sad: 'Preocupada · tiene hambre', angry: 'Enojada · ¡mucha hambre!' };
function gearGet(k) { const g = CAMP.gear, df = { ammo: 50, rocks: 20, torch: 3 }; return g[k] === undefined ? (df[k] || 0) : g[k]; }
function gearAdd(k, n) { CAMP.gear[k] = gearGet(k) + n; }
function petReward() {
  const r = Math.random(); let t;
  if (r < .38) { const n = rint(8, 25); gearAdd('coins', n); t = '+' + n + ' monedas'; }
  else if (r < .62) { const n = rint(10, 25); gearAdd('ammo', n); t = '+' + n + ' balas'; }
  else if (r < .8) { const n = rint(1, 2); gearAdd('torch', n); t = '+' + n + ' antorcha' + (n > 1 ? 's' : ''); }
  else if (r < .92) { const n = rint(5, 12); gearAdd('rocks', n); t = '+' + n + ' rocas'; }
  else if (r < .97) { gearAdd('shieldItems', 1); t = '+1 escudo'; }
  else { CAMP.dia += 1; t = '+1 diamante'; }
  campSave(); return t;
}
function hShade(hex, k) { const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255; const f = k < 0 ? 0 : 255, a = Math.abs(k); r = Math.round(r + (f - r) * a); g = Math.round(g + (f - g) * a); b = Math.round(b + (f - b) * a); return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1); }
function rrect(c, x, y, w, h, r, fill, stroke) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1.5; c.stroke(); } }
function circ(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); }
/* ---------- dibujo de comidas (ancla: centro de la porción) ---------- */
function drawFood(c, id, x, y, s, t) {
  const f = FD[id] || FD.croquetas; t = t || 0;
  c.save(); c.translate(x, y); c.scale(s, s); c.lineJoin = 'round'; c.lineCap = 'round';
  switch (f.id) {
    case 'manzanas':
      for (const dx of [-7, 7]) {
        c.fillStyle = '#e0455a'; c.beginPath(); c.ellipse(dx, 2, 8, 7.5, 0, 0, 7); c.fill();
        c.fillStyle = '#ff8a95'; c.beginPath(); c.ellipse(dx - 2.5, -.5, 2.6, 1.8, -.5, 0, 7); c.fill();
        c.strokeStyle = '#6a3a20'; c.lineWidth = 2; c.beginPath(); c.moveTo(dx, -5); c.quadraticCurveTo(dx + 1, -10, dx + 3, -11); c.stroke();
        c.fillStyle = '#4f9e3a'; c.beginPath(); c.ellipse(dx + 5, -10, 4, 2, -.45, 0, 7); c.fill();
      }
      break;
    case 'pepino':
      rrect(c, -6, -13, 12, 26, 6, '#4f9e3a', '#2f6f2a');
      c.strokeStyle = '#8fd06a'; c.lineWidth = 1.2;
      for (const dx of [-3, 0, 3]) { c.beginPath(); c.moveTo(dx, -10); c.lineTo(dx + 1, 10); c.stroke(); }
      circ(c, -2, -8, 1.4, 'rgba(255,255,255,.55)');
      break;
    case 'guineo':
      c.strokeStyle = '#7a4e18'; c.lineWidth = 11; c.beginPath(); c.arc(0, 3, 12, .18, Math.PI - .18); c.stroke();
      c.strokeStyle = '#f2c33c'; c.lineWidth = 8; c.beginPath(); c.arc(0, 2, 12, .18, Math.PI - .18); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.4; c.beginPath(); c.arc(0, 1, 12, .35, Math.PI - .35); c.stroke();
      circ(c, -11, 0, 2, '#6a3a20'); circ(c, 11, 0, 2, '#6a3a20');
      break;
    case 'galleta':
      c.fillStyle = '#c68a45'; c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fill(); c.strokeStyle = '#8a5a2a'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#6a3a20'; for (const [dx, dy, r] of [[-5, -3, 2], [3, -5, 1.8], [5, 3, 2.2], [-3, 5, 1.7], [0, 0, 1.5]]) circ(c, dx, dy, r, '#6a3a20');
      break;
    case 'uva':
      c.strokeStyle = '#4a7a2a'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(2, -15, 7, -15); c.stroke();
      c.fillStyle = '#4f9e3a'; c.beginPath(); c.ellipse(9, -15, 4, 2, -.4, 0, 7); c.fill();
      for (const [dx, dy] of [[0, -7], [-6, -3], [6, -3], [-3, 3], [3, 3], [0, 9]]) { circ(c, dx, dy, 5, '#8b4a9e'); circ(c, dx - 1.5, dy - 1.5, 1.4, 'rgba(255,255,255,.38)'); }
      break;
    case 'coco':
      circ(c, 0, 1, 12, '#8a5a34'); c.strokeStyle = '#5a3a20'; c.lineWidth = 2; c.beginPath(); c.arc(0, 1, 12, 0, 7); c.stroke();
      c.fillStyle = '#fff4dd'; c.beginPath(); c.ellipse(0, 1, 7, 8, 0, 0, 7); c.fill();
      circ(c, -7, -5, 1.6, '#4a2e18'); circ(c, -7, 1, 1.6, '#4a2e18'); circ(c, -7, 7, 1.6, '#4a2e18');
      break;
    case 'mango':
      c.fillStyle = '#f39a2a'; c.beginPath(); c.ellipse(0, 2, 11, 8, -.25, 0, 7); c.fill(); c.strokeStyle = '#c26a18'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.ellipse(-3, -1, 4, 2, -.4, 0, 7); c.fill();
      c.strokeStyle = '#6a3a20'; c.lineWidth = 2; c.beginPath(); c.moveTo(2, -6); c.lineTo(4, -10); c.stroke();
      c.fillStyle = '#4f9e3a'; c.beginPath(); c.ellipse(8, -10, 4, 2, -.4, 0, 7); c.fill();
      break;
    case 'pizza':
      c.fillStyle = '#d8a24a'; c.beginPath(); c.moveTo(-12, 9); c.lineTo(0, -11); c.lineTo(12, 9); c.closePath(); c.fill(); c.strokeStyle = '#a86a28'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#e8b85a'; c.beginPath(); c.ellipse(0, 9, 13, 4, 0, 0, 7); c.fill(); c.strokeStyle = '#b8792a'; c.stroke();
      c.fillStyle = '#d0453a'; for (const [dx, dy] of [[-5, 2], [4, 2], [0, -5]]) circ(c, dx, dy, 2.4, '#d0453a');
      c.fillStyle = '#fff0b0'; for (const [dx, dy] of [[-2, 5], [6, 5], [-7, -1]]) circ(c, dx, dy, 1.3, '#fff0b0');
      break;
    case 'pera':
      c.fillStyle = '#9ccf3a'; c.beginPath(); c.moveTo(0, -11); c.bezierCurveTo(5, -11, 5, -5, 3, -2); c.bezierCurveTo(10, 4, 6, 11, 0, 11); c.bezierCurveTo(-6, 11, -10, 4, -3, -2); c.bezierCurveTo(-5, -5, -5, -11, 0, -11); c.fill(); c.strokeStyle = '#5f8a22'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-3, 3, 2.5, 4, -.3, 0, 7); c.fill();
      c.strokeStyle = '#6a3a20'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -10); c.lineTo(2, -14); c.stroke();
      c.fillStyle = '#4f9e3a'; c.beginPath(); c.ellipse(6, -14, 4, 2, -.4, 0, 7); c.fill();
      break;
    default:
      c.fillStyle = '#b8743a'; c.beginPath(); c.ellipse(0, 2, 13, 7, -.1, 0, 7); c.fill(); c.strokeStyle = '#7a4e28'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#8a5a2a'; for (const dx of [-6, 0, 6]) circ(c, dx, 1 + Math.sin(t + dx) * .5, 1.8, '#8a5a2a');
  }
  c.restore();
}
function drawHeart(c, x, y, s, a) {
  c.save(); c.translate(x, y); c.scale(s, s); c.globalAlpha *= (a === undefined ? 1 : a);
  c.beginPath(); c.moveTo(0, 7); c.bezierCurveTo(-17, -5, -12, -19, 0, -10); c.bezierCurveTo(12, -19, 17, -5, 0, 7); c.closePath();
  c.fillStyle = '#ff5f9b'; c.fill(); c.strokeStyle = '#7a1f3d'; c.lineWidth = 1.5; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.65)'; c.beginPath(); c.ellipse(-5, -7, 3.2, 2, -.5, 0, 7); c.fill();
  c.restore();
}

/* ---------- dibujo de las mascotas: arañitas simpáticas con cara según el ánimo ---------- */
function drawPet(c, id, x, y, s, mood, t, o) {
  o = o || {}; const P0 = PT[id], col = P0.col, c2 = P0.c2, sit = o.sit ? 1 : 0, mv = o.walk ? 1 : 0, f = o.f || 1;
  c.save(); c.translate(x, y); c.scale(s * f, s);
  const bob = mood === 'happy' ? Math.sin(t * 4) * 1.2 : 0, ang = mood === 'angry' ? Math.sin(t * 30) * 1.2 : 0;
  c.translate(ang, 0);
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(0, 0, 21, 5, 0, 0, 7); c.fill();
  // patas (4 por lado)
  c.strokeStyle = hShade(col, -.35); c.lineWidth = 3.2; c.lineCap = 'round';
  for (let i = 0; i < 4; i++) for (const d of [-1, 1]) {
    const ph = Math.sin(t * 9 + i * 1.6 + (d > 0 ? 1.5 : 0)) * 3 * mv, bx = d * (8 + i * 2), by = -17 + i * 1.5 + sit * 4;
    c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(d * (22 + i * 3), by - 10 + ph, d * (26 + i * 3), -2 + (sit ? 0 : ph * .4)); c.stroke();
  }
  // abdomen y cabeza
  const hy = -33 + bob + sit * 4;
  c.fillStyle = col; c.beginPath(); c.ellipse(0, -18 + sit * 3, 19, 15, 0, 0, 7); c.fill();
  c.fillStyle = hShade(col, .25); c.beginPath(); c.ellipse(-5, -22 + sit * 3, 8, 5, -.5, 0, 7); c.fill();
  c.fillStyle = col; c.beginPath(); c.arc(0, hy, 16, 0, 7); c.fill();
  if (mood === 'angry') { c.fillStyle = 'rgba(255,60,40,.28)'; c.beginPath(); c.arc(0, hy, 16, 0, 7); c.fill(); }
  c.fillStyle = hShade(col, .3); c.beginPath(); c.ellipse(-5, hy - 8, 6, 3.5, -.5, 0, 7); c.fill();
  // marcas de especie
  if (id === 'roja') { c.fillStyle = '#ffd0d6'; c.beginPath(); c.moveTo(0, -12); c.bezierCurveTo(-9, -22, -2, -26, 0, -20); c.bezierCurveTo(2, -26, 9, -22, 0, -12); c.fill(); }
  if (id === 'negra') { c.fillStyle = '#ff7a2a'; c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(-6, -17, -1, -24); c.quadraticCurveTo(1, -19, 4, -18); c.quadraticCurveTo(6, -14, 0, -10); c.fill(); }
  if (id === 'verde') { c.fillStyle = '#2f8a3a'; c.beginPath(); c.ellipse(5, hy - 17, 7, 3.5, -.7, 0, 7); c.fill(); c.strokeStyle = '#2f8a3a'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, hy - 14); c.lineTo(3, hy - 17); c.stroke(); }
  if (id === 'plomo') { c.fillStyle = '#6a707c'; c.beginPath(); c.ellipse(0, hy - 15, 9, 5, 0, Math.PI, 0); c.fill(); c.fillStyle = '#4e535d'; c.fillRect(-9, hy - 15, 18, 2.5); }
  if (id === 'celeste') { c.strokeStyle = '#fff'; c.lineWidth = 1.6; for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; c.beginPath(); c.moveTo(Math.cos(a) * 6, -18 + Math.sin(a) * 6); c.lineTo(-Math.cos(a) * 6, -18 - Math.sin(a) * 6); c.stroke(); } }
  if (id === 'azul') { c.fillStyle = '#cfe0ff'; c.beginPath(); c.moveTo(-6, -24); c.lineTo(6, -24); c.lineTo(6, -16); c.lineTo(0, -10); c.lineTo(-6, -16); c.closePath(); c.fill(); c.strokeStyle = '#2f4fb0'; c.lineWidth = 1.2; c.stroke(); }
  if (id === 'cafe') { c.fillStyle = '#e8d0a8'; c.beginPath(); c.ellipse(0, -16, 5, 7, 0, 0, 7); c.fill(); c.strokeStyle = '#7a4e28'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -22); c.quadraticCurveTo(3, -16, 0, -10); c.stroke(); }
  if (id === 'naranja') { c.fillStyle = '#ffe08a'; c.beginPath(); c.moveTo(-7, hy - 13); c.quadraticCurveTo(-8, hy - 24, -3, hy - 22); c.quadraticCurveTo(0, hy - 30, 3, hy - 22); c.quadraticCurveTo(8, hy - 24, 7, hy - 13); c.fill(); }
  if (id === 'blanca') { c.strokeStyle = '#ffe27a'; c.lineWidth = 2.6; c.beginPath(); c.ellipse(0, hy - 20 + Math.sin(t * 3) * .8, 9, 3, 0, 0, 7); c.stroke(); }
  if (id === 'rosada') { c.fillStyle = '#ff5f9b'; c.beginPath(); c.moveTo(7, hy - 14); c.lineTo(17, hy - 20); c.lineTo(15, hy - 9); c.closePath(); c.fill(); c.beginPath(); c.moveTo(7, hy - 14); c.lineTo(0, hy - 21); c.lineTo(1, hy - 9); c.closePath(); c.fill(); circ(c, 7, hy - 14, 2.6, '#ffd3e6'); }
  // cara
  const ex = 6.2, ey = hy + 1; mood = mood || 'happy';
  for (const d of [-1, 1]) {
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(d * ex, ey, 5, mood === 'sad' ? 5.6 : 5.2, 0, 0, 7); c.fill();
    const blink = (Math.sin(t * 1.3 + (o.seed || 0)) > .985) ? .15 : 1;
    c.fillStyle = '#1b1224'; c.beginPath(); c.ellipse(d * ex + (mood === 'angry' ? -d * .6 : 0), ey + (mood === 'sad' ? 1.6 : .6), 2.6, 3 * blink, 0, 0, 7); c.fill();
    c.fillStyle = '#fff'; circ(c, d * ex + .8, ey - .6, .9, '#fff');
    c.strokeStyle = '#1b1224'; c.lineWidth = 1.6;
    if (mood === 'angry') { c.beginPath(); c.moveTo(d * (ex + 5), ey - 8); c.lineTo(d * (ex - 4.5), ey - 4.2); c.stroke(); }
    if (mood === 'sad') { c.beginPath(); c.moveTo(d * (ex + 5), ey - 4.5); c.lineTo(d * (ex - 4.5), ey - 8.5); c.stroke(); }
  }
  c.strokeStyle = '#1b1224'; c.lineWidth = 1.8; c.beginPath();
  const my = hy + 9;
  if (o.eat) { c.fillStyle = '#7a1f2d'; c.ellipse(0, my, 3 + Math.abs(Math.sin(t * 10)) * 2.5, 2.4 + Math.abs(Math.sin(t * 10)) * 2.5, 0, 0, 7); c.fill(); }
  else if (mood === 'happy') { c.arc(0, my - 2.5, 4.6, .15, Math.PI - .15); c.stroke(); }
  else if (mood === 'sad') { c.arc(0, my + 3.5, 3.6, Math.PI + .3, -.3); c.stroke(); }
  else { c.moveTo(-5, my + 1); for (let k = 0; k < 5; k++) c.lineTo(-5 + k * 2.5 + 1.25, my + (k % 2 ? 1.5 : -1)); c.stroke(); }
  if (mood === 'happy') { c.fillStyle = 'rgba(255,120,150,.4)'; circ(c, -11, hy + 6, 3, 'rgba(255,120,150,.4)'); circ(c, 11, hy + 6, 3, 'rgba(255,120,150,.4)'); }
  if (mood === 'sad') { c.fillStyle = '#8fd6ff'; c.beginPath(); c.ellipse(14, hy - 7 + (t * 6 % 6), 1.8, 2.8, 0, 0, 7); c.fill(); }
  if (mood === 'angry') { for (let k = 0; k < 2; k++) { const q = (t * 1.6 + k * .5) % 1; c.fillStyle = 'rgba(230,230,240,' + (.7 * (1 - q)) + ')'; circ(c, (k ? 1 : -1) * 13, hy - 14 - q * 14, 3 + q * 3, c.fillStyle); } }
  if (o.hat !== undefined ? o.hat : !!(typeof HM !== 'undefined' && HM.hats && HM.hats[id])) { /* gorro navideño */
    c.save(); c.translate(-1, hy - 11 + bob * 0); c.rotate(-.14);
    c.fillStyle = '#d02a30'; c.strokeStyle = '#8a1620'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-14, 2); c.bezierCurveTo(-13, -12, -4, -22, 8, -24); c.bezierCurveTo(15, -25, 20, -20, 20, -12); c.bezierCurveTo(14, -17, 12, -9, 14, 2); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(-4, -10, 3, 8, .5, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.strokeStyle = '#d8d0e0'; c.beginPath(); c.ellipse(0, 2, 16, 4.6, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.arc(20, -11, 4.6 + Math.sin(t * 5) * .3, 0, 7); c.fill(); c.stroke(); c.restore();
  }
  c.restore();
}


/* ---------- girar objetos sobre su eje: 0 frente · 1 derecha · 2 atrás · 3 izquierda ---------- */
const ROT_N = ['de frente', 'hacia la derecha', 'de espaldas', 'hacia la izquierda'];
const ROT_FRONTAL = { television: 1, cocina: 1, velador: 1, sofa: 1, sillon: 1, casam: 1, castillo: 1, cuadros: 1, carrito: 1, oso: 1, plantas: 0 };
/* objetos de revolución (se ven igual desde cualquier lado): al girar no se aplastan, solo recorre un brillo */
const ROT_SYM = { fogata: 1, lampara: 1, plantas: 1, puffs: 1, pelota: 1, balon: 1 };
const itRot = o => o && o.r != null ? o.r & 3 : (o && o.f ? 2 : 0);
let ROT_A = null, ROT_B = null;
/* ang = giro en cuartos de vuelta (0 frente · 1 derecha · 2 atrás · 3 izquierda), admite decimales para animar */
/* Modelos 3D sencillos (cajas, esferas, discos) con proyección: giran de verdad, con su frente, lados y espalda */
const M3 = {}, ROT_DEPTH = { sofa: 54, sillon: 46, television: 36, velador: 34, cocina: 56, castillo: 52, casam: 56 };
const bx = (x0, x1, y0, y1, z0, z1, col) => ({ t: 'b', x0, x1, y0, y1, z0, z1, col });
const sp = (x, y, z, r, col) => ({ t: 's', x, y, z, r, col });
const dc = (x, y, z, r, col) => ({ t: 'd', x, y, z, r, col });
const fc = (z, face, draw) => ({ t: 'f', x: 0, z, face, draw });
let M3_T = 0;
{
  const K = '#4a3220', Wd = '#7a5232', Ws = hShade(Wd, -.2), L = [];
  for (const sx of [-17, 17]) for (const sz of [-13, 13]) L.push(bx(sx - 2, sx + 2, 0, 30, sz - 2, sz + 2, K));
  L.push(bx(-20, 20, 30, 35, -16, 16, Wd), bx(-20, -14, 35, 66, -16, -12, Wd), bx(-20, -14, 35, 66, 12, 16, Wd), bx(-20, -14, 58, 66, -16, 16, Wd), bx(-19, -15, 42, 46, -12, 12, Ws), bx(-19, -15, 50, 54, -12, 12, Ws));
  M3.silla = { tilt: .3, parts: L };
  const T = [bx(-50, 50, 40, 52, -26, 26, '#9a7048')];
  for (const sx of [-41, 41]) for (const sz of [-20, 20]) T.push(bx(sx - 3, sx + 3, 0, 40, sz - 3, sz + 3, K));
  M3.mesa = { tilt: .3, parts: T };
  const TVK = '#14101c';
  M3.television = {
    tilt: .3, parts: [bx(-40, 40, 0, 26, -16, 8, K), bx(-50, 50, 24, 84, -12, 4, TVK), bx(-38, 38, 30, 76, -24, -12, '#1d1827'), bx(-12, 12, 24, 30, -10, 0, '#222'),
    fc(4.05, 1, c => { rrect(c, -50, -84, 100, 60, 6, TVK, '#555'); const g = c.createLinearGradient(-44, -80, 44, -28), ph = (M3_T * .4) % 1; g.addColorStop(0, `hsl(${200 + ph * 80},70%,45%)`); g.addColorStop(1, `hsl(${280 + ph * 60},60%,30%)`); c.fillStyle = g; c.fillRect(-45, -79, 90, 50); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(-45, -79, 90, 10); }),
    fc(-12.05, -1, c => { c.fillStyle = '#0b0910'; c.fillRect(-50, -84, 100, 60); c.fillStyle = '#2a2433'; for (let i = 0; i < 5; i++) c.fillRect(-30, -78 + i * 4, 60, 1.5); }),
    fc(-24.05, -1, c => { c.fillStyle = '#0e0b14'; c.fillRect(-38, -76, 76, 46); c.fillStyle = '#2a2433'; for (let i = 0; i < 6; i++) c.fillRect(-28, -70 + i * 6, 56, 1.8); c.fillStyle = '#3a3345'; c.fillRect(22, -40, 10, 6); })]
  };
  M3.almohadas = { tilt: .3, parts: [bx(-34, 6, 0, 20, -13, 13, '#e06a8a'), bx(-6, 32, 0, 26, -12, 12, '#f0c060')] };
  M3.carrito = {
    tilt: .3, parts: [bx(-30, 30, 8, 26, -14, 14, '#e0a020'), bx(-30, -4, 26, 34, -12, 12, '#c07810'),
    dc(-18, 8, -17, 8, '#222'), dc(18, 8, -17, 8, '#222'), dc(-18, 8, 17, 8, '#222'), dc(18, 8, 17, 8, '#222'), dc(-18, 8, 17.2, 3, '#bbb'), dc(18, 8, 17.2, 3, '#bbb'), dc(-18, 8, -17.2, 3, '#bbb'), dc(18, 8, -17.2, 3, '#bbb'),
    bx(30, 44, 12, 14, -1, 1, '#555')]
  };
  /* peluche de araña: abdomen y cabeza de bolas blandas, 8 patas redondeadas, ojos y colmillitos; cada especie añade su rasgo propio */
  const plush = a => {
    const col = a.col, c2 = a.col2 || hShade(a.col, -.3), lt = hShade(col, .25), dk = hShade(col, -.35), id = a.id, P = [];
    const ab = [0, 22, -9], hd = [0, 20, 12];
    P.push(sp(ab[0], ab[1], ab[2], 15.5, id === 'crimson' || id === 'widow' || id === 'oneguy' ? c2 : col), sp(hd[0], hd[1], hd[2], 10.5, id === 'widow' || id === 'oneguy' ? c2 : lt));
    for (const sd of [-1, 1]) [14, 5, -4, -12].forEach((z, k) => { const l = hShade(col, k % 2 ? -.2 : -.32); P.push(sp(sd * 14, 16, z, 4.4, l), sp(sd * 22, 11 - k * .3, z * 1.12, 3.9, l), sp(sd * 28, 4.2, z * 1.22, 3.5, hShade(l, -.12))); });
    for (const sd of [-1, 1]) P.push(sp(sd * 4.6, 24, 20.6, 3.3, '#ffffff'), sp(sd * 4.6, 24, 23, 1.8, '#1b1224'), sp(sd * 8, 20, 19, 1.8, '#fff'), sp(sd * 8, 20, 20.6, 1, '#1b1224'), sp(sd * 2.4, 13.4, 21.4, 1.6, '#f4e8d0'));
    const top = (n, f) => { for (let i = 0; i < n; i++) f(i, -.9 + i * 1.8 / Math.max(1, n - 1)); };
    switch (id) {
      case 'small': P.push(sp(0, 32, 14, 3, lt)); break;
      case 'normal': top(3, (i, t) => P.push(sp(t * 8, 36.5 - Math.abs(t) * 4, -9 + t * 3, 3.2, '#e8b0d0'))); break;
      case 'soldier': P.push(bx(-9, 9, 28.5, 32, 4, 20, '#e0c040'), sp(0, 31, 12, 6, '#8aa4c8')); break;
      case 'queen': P.push(bx(-9, 9, 29, 33, 6, 18, '#f2c14e')); for (const x of [-7, 0, 7]) P.push(bx(x - 1.5, x + 1.5, 33, 41, 10, 13, '#f2c14e')); P.push(sp(0, 34, 19, 2.4, '#e0364d')); break;
      case 'gray': top(4, (i, t) => P.push(sp(t * 9, 36 - Math.abs(t) * 3, -8, 3.6, '#ffffff'))); break;
      case 'blower': P.push(sp(-9, 15, 17, 4.6, '#e8f6ff'), sp(9, 15, 17, 4.6, '#e8f6ff')); break;
      case 'green': top(3, (i, t) => P.push(sp(t * 8, 36.5 - Math.abs(t) * 4, -9, 3.6, '#a9e07a'))); P.push(sp(0, 22, -24, 4, '#a9e07a')); break;
      case 'sand': P.push(bx(-14, 14, 36, 38, -16, -2, '#a7822c'), bx(-9, 9, 36, 38, -22, -16, '#a7822c')); break;
      case 'camo': for (const [x, z] of [[-8, -4], [7, -10], [-2, -16], [10, 0]]) P.push(bx(x - 3, x + 3, 36, 37.5, z - 3, z + 3, '#4a9a3f')); break;
      case 'stoneg': for (const [x, y, z] of [[-8, 34, -6], [6, 35, -12], [0, 31, 2]]) P.push(sp(x, y, z, 4.4, '#8d8d98')); break;
      case 'lavasp': top(3, (i, t) => P.push(sp(t * 8, 36.5 - Math.abs(t) * 4, -9, 3.4, '#ffd24a'))); break;
      case 'venom': P.push(sp(-3, 8, 22, 1.5, '#b8ff4a'), sp(3, 7, 22, 1.8, '#b8ff4a')); top(3, (i, t) => P.push(sp(t * 8, 36.5 - Math.abs(t) * 4, -9, 3, '#6a3a9a'))); break;
      case 'duelist': P.push(bx(-34, -32, 6, 34, 4, 6, '#c8ccd6'), bx(-37, -29, 12, 14, 3, 7, '#e0a020'), sp(-33, 6, 5, 2.6, '#8a4a1a')); break;
      case 'crimson': for (const [x, y, z] of [[0, 37, -9], [0, 31, -22], [0, 24, -24.4]]) P.push(sp(x, y, z, 3.8, '#e02a30')); break;
      case 'flyer': for (const sd of [-1, 1]) P.push(bx(sd > 0 ? 5 : -27, sd > 0 ? 27 : -5, 34, 36, -18, 2, '#c8c0ff'), bx(sd > 0 ? 8 : -24, sd > 0 ? 24 : -8, 33, 34, -24, -18, '#a89aff')); break;
      case 'kidnap': P.push(bx(-10, 10, 27, 30, 6, 20, '#7a2f9a'), sp(0, 31, 21, 3.2, '#e8b0ff')); break;
      case 'aqua': P.push(bx(-1, 1, 36, 46, -22, -4, '#2a8fa0'), bx(-1, 1, 20, 28, -30, -22, '#2a8fa0'), sp(-6, 28, 26, 0, col)); break;
      case 'metal': P.push(sp(0, 24, -9, 16.5, '#b8c0ce'), sp(0, 30, -9, 12, '#d4dae4')); for (const x of [-8, 0, 8]) P.push(sp(x, 38, -9, 1.7, '#5a6070')); break;
      case 'shielded': P.push(dc(0, 14, 25, 10, '#3a6da0'), dc(0, 14, 25.3, 6.4, '#8fb4de'), dc(0, 14, 25.6, 2.6, '#f2c14e')); break;
      case 'healer': P.push(sp(0, 33, -9, 6, '#ff9a2a'), sp(0, 34, -9, 2.6, '#fff2b0')); for (const x of [-9, 9]) P.push(bx(x - 1.5, x + 1.5, 32, 40, -12, -8, '#e0501c')); break;
      case 'oneguy': for (const [x, y] of [[-6, 33], [6, 33], [0, 37]]) P.push(sp(x, y, -9, 2.6, '#e02a1c')); P.push(sp(0, 33, 4, 2, '#e02a1c')); break;
      case 'widow': P.push(sp(0, 37, -9, 3.6, '#ff3a2a'), sp(0, 29, -23.5, 3.6, '#ff3a2a'), sp(0, 22, -24.4, 2.2, '#ff3a2a'), bx(-1, 1, 20, 36, -25, -23, '#ff3a2a')); break;
      case 'snowq': P.push(bx(-9, 9, 29, 33, 6, 18, '#cfeaff')); for (const x of [-7, 0, 7]) P.push(bx(x - 1.5, x + 1.5, 33, 42, 10, 13, '#eaf8ff')); P.push(sp(0, 35, 19, 2.4, '#7fd0ff')); break;
      case 'sandA': P.push(bx(-1.5, 1.5, 31, 41, 15, 18, '#f4e7b8')); break;
      case 'sandB': for (const x of [-6, 6]) P.push(bx(x - 1.5, x + 1.5, 31, 40, 12, 15, '#8a4e1a')); break;
      case 'sandC': for (const [x, z] of [[-8, -4], [7, -10], [0, -17]]) P.push(sp(x, 36, z, 3.6, '#dff56a')); break;
      case 'sandD': P.push(bx(-10, 10, 29, 34, 4, 20, '#6a5a3a'), bx(-2, 2, 34, 40, 10, 14, '#6a5a3a')); P.push(sp(0, 33, -9, 9, '#6a5a3a')); break;
      case 'celeste': for (const [x, y, z] of [[-9, 33, -8], [9, 33, -8], [0, 38, -12]]) P.push(sp(x, y, z, 3.4, '#d8f6ff')); break;
      case 'stonesp': for (const [x, y, z] of [[-6, 35, -6], [7, 34, -13], [0, 38, -9]]) P.push(sp(x, y, z, 3.4, '#4a4a54')); break;
      case 'cryo': for (const [x, y, z] of [[-8, 34, -6], [8, 34, -12], [0, 38, -8]]) P.push(sp(x, y, z, 3.4, '#ffb04a')); break;
      case 'empress': P.push(bx(-10, 10, 29, 33, 5, 19, '#2a1d3a')); for (const x of [-8, 0, 8]) P.push(bx(x - 1.5, x + 1.5, 33, 41 + (x === 0 ? 3 : 0), 10, 13, '#3a2a52')); P.push(sp(0, 36, 19, 2.6, '#e0364d'));['#9fe0ff', '#ff7a2b', '#7dff4a', '#ffe85a'].forEach((g, i) => P.push(sp(-9 + i * 6, 37.2, -9, 2.4, g))); break;
    }
    const k = plushK(a);
    for (const q of P) { if (q.t === 'b') { q.x0 *= k; q.x1 *= k; q.y0 *= k; q.y1 *= k; q.z0 *= k; q.z1 *= k; } else { q.x *= k; q.y *= k; q.z *= k; if (q.r) q.r *= k; } }
    return { tilt: .22, parts: P.filter(q => q.t !== 's' || q.r > 0) };
  };
  ALB.forEach(a => { M3['pl_' + a.id] = plush(a); });
  M3.oso = {
    tilt: 0, parts: [sp(0, 20, 0, 18, '#a8743c'), sp(-10, 4, 4, 7, '#b8844c'), sp(10, 4, 4, 7, '#b8844c'), sp(-17, 26, 2, 6, '#b8844c'), sp(17, 26, 2, 6, '#b8844c'),
    sp(0, 50, 1, 14, '#b8844c'), sp(-11, 60, 4, 5.5, '#b8844c'), sp(11, 60, 4, 5.5, '#b8844c'), sp(-11, 60, 5, 2.5, '#8a5a2c'), sp(11, 60, 5, 2.5, '#8a5a2c'),
    bx(-9, 9, 34, 38, -9, 9, '#d04a5a'), sp(0, 46, 12, 6, '#e8c898'), sp(-5, 53, 13, 1.8, '#1b1224'), sp(5, 53, 13, 1.8, '#1b1224'), sp(0, 48, 14, 2, '#1b1224')]
  };
}
function model3d(c, th, M) {
  const cs = Math.cos(th), sn = Math.sin(th), tilt = M.tilt;
  const pr = (X, Y, Z) => [X * cs + Z * sn, -Y + (-X * sn + Z * cs) * tilt];
  const dep = q => { const X = q.t === 'b' ? (q.x0 + q.x1) / 2 : q.x, Z = q.t === 'b' ? (q.z0 + q.z1) / 2 : q.z; return -X * sn + Z * cs + (q.t === 'd' ? .01 : 0); };
  const parts = M.parts.slice().sort((a, b) => dep(a) - dep(b));
  const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]];
  for (const q of parts) {
    if (q.t === 'f') { /* cara plana con dibujo propio (pantalla, tapa trasera): solo se ve si mira al espectador */
      if (q.face * cs <= .001) continue;
      c.save(); c.transform(cs, -sn * tilt, 0, 1, q.z * sn, q.z * cs * tilt); q.draw(c); c.restore(); continue;
    }
    if (q.t === 's') { const [u, v] = pr(q.x, q.y, q.z); if (q.r < 2.8) { c.fillStyle = q.col; c.beginPath(); c.arc(u, v, q.r, 0, 7); c.fill(); continue; } const gr = c.createRadialGradient(u - q.r * .35, v - q.r * .4, q.r * .08, u, v, q.r); gr.addColorStop(0, hShade(q.col, .2)); gr.addColorStop(1, hShade(q.col, -.2)); c.fillStyle = gr; c.beginPath(); c.arc(u, v, q.r, 0, 7); c.fill(); continue; }
    if (q.t === 'd') { /* disco que mira hacia +Z (rueda): se ve solo por su cara visible */
      c.fillStyle = q.col; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, [u, v] = pr(q.x + Math.cos(a) * q.r, q.y + Math.sin(a) * q.r, q.z); i ? c.lineTo(u, v) : c.moveTo(u, v); } c.closePath(); c.fill(); continue;
    }
    for (const [nx, ny, nz] of faces) {
      const nzr = -nx * sn + nz * cs, nxr = nx * cs + nz * sn;
      if (!(ny > 0 || nzr > .001)) continue;
      let f;
      if (nx) { const X = nx > 0 ? q.x1 : q.x0; f = [[X, q.y0, q.z0], [X, q.y1, q.z0], [X, q.y1, q.z1], [X, q.y0, q.z1]]; }
      else if (ny) { f = [[q.x0, q.y1, q.z0], [q.x1, q.y1, q.z0], [q.x1, q.y1, q.z1], [q.x0, q.y1, q.z1]]; }
      else { const Z = nz > 0 ? q.z1 : q.z0; f = [[q.x0, q.y0, Z], [q.x1, q.y0, Z], [q.x1, q.y1, Z], [q.x0, q.y1, Z]]; }
      c.fillStyle = ny > 0 ? hShade(q.col, .16) : hShade(q.col, -.28 * Math.abs(nxr) - .04 * (nxr > 0 ? 1 : 0));
      c.beginPath(); f.forEach(([X, Y, Z], i) => { const [u, v] = pr(X, Y, Z); i ? c.lineTo(u, v) : c.moveTo(u, v); }); c.closePath(); c.fill();
    }
  }
}
function drawItemRot(c, id, x, y, o) {
  o = o || {}; let ang = o.ang != null ? o.ang : (o.r != null ? o.r & 3 : (o.f ? 2 : 0));
  ang = ((ang % 4) + 4) % 4;
  if (ang < .004 || ang > 3.996) { drawItem(c, id, x, y, { t: o.t }); return; }
  if (id === 'alfombra') { /* plana: gira sobre el suelo manteniendo su forma (óvalo real visto en perspectiva) */
    const kp = .45, th = ang * Math.PI / 2;
    c.save(); c.translate(x, y - 20); c.scale(1, kp); c.rotate(th);
    c.fillStyle = '#7b2d3b'; c.beginPath(); c.ellipse(0, 0, 84, 22 / kp, 0, 0, 7); c.fill();
    c.strokeStyle = '#e0b060'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, 70, 17 / kp, 0, 0, 7); c.stroke();
    c.strokeStyle = '#c88a52'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, 0, 40, 9 / kp, 0, 0, 7); c.stroke();
    c.restore(); return;
  }
  if (M3[id]) { M3_T = o.t || 0; c.save(); c.translate(x, y); model3d(c, ang * Math.PI / 2, M3[id]); c.restore(); return; }
  const d = IT[id], W = Math.ceil(d.w + 80), H = Math.ceil(d.h + 80), ax = W / 2, ay = d.k === 'wall' ? H / 2 : H - 16;
  ROT_A = ROT_A || document.createElement('canvas'); ROT_B = ROT_B || document.createElement('canvas');
  for (const q of [ROT_A, ROT_B]) { q.width = W; q.height = H; }
  const a = ROT_A.getContext('2d'), b = ROT_B.getContext('2d');
  drawItem(a, id, ax, ay, { t: o.t });
  b.drawImage(ROT_A, 0, 0); b.globalCompositeOperation = 'source-atop'; b.fillStyle = 'rgba(16,8,28,.45)'; b.fillRect(0, 0, W, H); b.globalCompositeOperation = 'source-over';
  if (ROT_SYM[id]) {
    const t0 = ang * Math.PI / 2, gx = ax + Math.sin(t0) * d.w * .34, gw = d.w * .26, vis = Math.max(0, Math.cos(t0 - 0)) * .0 + .5 * (1 + Math.cos(t0 * 2));
    b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, W, H); b.drawImage(ROT_A, 0, 0); b.globalCompositeOperation = 'source-atop';
    const g = b.createLinearGradient(gx - gw, 0, gx + gw, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,' + (.28 * (.35 + .65 * Math.abs(Math.cos(t0)))) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
    b.fillStyle = g; b.fillRect(0, 0, W, H);
    const g2 = b.createLinearGradient(ax - d.w * .5, 0, ax + d.w * .5, 0), sh = Math.sin(t0) * .5; g2.addColorStop(0, 'rgba(10,5,20,' + (.14 + .1 * sh) + ')'); g2.addColorStop(1, 'rgba(10,5,20,' + (.14 - .1 * sh) + ')');
    b.fillStyle = g2; b.fillRect(0, 0, W, H); b.globalCompositeOperation = 'source-over';
    c.drawImage(ROT_B, x - ax, y - ay); return;
  }
  const th = ang * Math.PI / 2, cs = Math.cos(th), sn = Math.sin(th), ac = Math.abs(cs);
  const thick = ROT_DEPTH[id] || Math.max(8, d.w * .3), n = Math.max(1, Math.round(thick * Math.abs(sn)));
  const bk = ROT_FRONTAL[id] ? 1 : .3, sl = Math.max(ac, .1);
  c.save(); c.translate(x, y); c.scale(1 / Math.max(1, ac + thick / d.w * Math.abs(sn)), 1); /* el ancho aparente nunca supera el del objeto */
  /* capas de atrás hacia adelante: la cara visible (frente o espalda) se dibuja al final */
  const fr = cs >= 0 ? 1 : -1;
  for (let k = 0; k <= n; k++) {
    const z = (k / n - .5) * thick, last = k === n;
    c.save(); c.translate(z * sn * fr, 0);
    if (!last) { c.scale(sl * fr, 1); c.drawImage(ROT_B, -ax, -ay); }
    else { c.scale(Math.max(ac, .02) * fr, 1); c.drawImage(ROT_A, -ax, -ay); if (fr < 0) { c.globalAlpha = bk * .9; c.drawImage(ROT_B, -ax, -ay); } }
    c.restore();
  }
  c.restore();
}
function rotKs(ang, id) { if (ROT_SYM[id] || M3[id] || id === 'alfombra') return 1; const t = ang * Math.PI / 2; const r = (ROT_DEPTH[id] || IT[id].w * .3) / IT[id].w; return Math.max(.3, Math.min(1, (Math.abs(Math.cos(t)) + r * Math.abs(Math.sin(t))) / Math.max(1, Math.abs(Math.cos(t)) + r * Math.abs(Math.sin(t))))); }
function drawItemRot0(c, id, x, y, o) { drawItem(c, id, x, y, { t: o.t }); }

/* ---------- dibujo de objetos (ancla: centro-abajo; los cuadros, centro) ---------- */
/* ===== Navidad: banderines de tela escocesa, árbol y regalos ===== */
function xmasPlaid(c, red, w, h) {
  c.fillStyle = red ? '#b3202a' : '#1f7a3a'; c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(15,12,12,.42)'; for (let i = 2; i < w; i += 8) c.fillRect(i, 0, 3, h); for (let j = 3; j < h; j += 8) c.fillRect(0, j, w, 3);
  c.fillStyle = red ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.10)'; for (let i = 6; i < w; i += 16) c.fillRect(i, 0, 2, h); for (let j = 7; j < h; j += 16) c.fillRect(0, j, w, 2);
  c.fillStyle = 'rgba(232,192,74,.85)'; for (let i = 0; i < w; i += 16) c.fillRect(i + 5, 0, 1, h); for (let j = 0; j < h; j += 16) c.fillRect(0, j + 6, w, 1);
}
function xmasChar(c, k, s) {
  c.save(); c.scale(s, s); const sk = '#f6d3b0';
  if (k === 'santa') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(0, 4, 9, 9, 0, 0, 7); c.fill(); c.fillStyle = sk; c.beginPath(); c.ellipse(0, -2, 6, 5, 0, 0, 7); c.fill(); c.fillStyle = '#d02a30'; c.beginPath(); c.moveTo(-8, -4); c.quadraticCurveTo(-4, -16, 6, -12); c.lineTo(10, -5); c.lineTo(-8, -4); c.fill(); c.fillStyle = '#fff'; c.fillRect(-9, -6, 19, 3); c.beginPath(); c.arc(9, -11, 2.6, 0, 7); c.fill(); c.fillStyle = '#222'; c.fillRect(-3, -3, 1.6, 1.6); c.fillRect(2, -3, 1.6, 1.6); c.fillStyle = '#f08a8a'; c.fillRect(-1, -1, 2, 1.4); }
  else if (k === 'angel') { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-10, 0, 7, 4, -.5, 0, 7); c.ellipse(10, 0, 7, 4, .5, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-6, 14); c.lineTo(-4, 2); c.lineTo(4, 2); c.lineTo(6, 14); c.fill(); c.fillStyle = '#d02a30'; c.fillRect(-4, 5, 8, 1.6); c.fillStyle = sk; c.beginPath(); c.arc(0, -3, 5, 0, 7); c.fill(); c.fillStyle = '#7a4a2a'; c.beginPath(); c.arc(0, -4.5, 5.2, Math.PI, 0); c.fill(); c.strokeStyle = '#f2c14e'; c.lineWidth = 1.4; c.beginPath(); c.ellipse(0, -10, 5, 1.6, 0, 0, 7); c.stroke(); c.fillStyle = '#222'; c.fillRect(-2.4, -3, 1.4, 1.4); c.fillRect(1.2, -3, 1.4, 1.4); }
  else if (k === 'nut') { c.fillStyle = '#d02a30'; c.fillRect(-6, -2, 12, 16); c.fillStyle = '#f2c14e'; c.fillRect(-6, 4, 12, 1.4); for (const y of [0, 7, 11]) circ(c, 0, y, 1.1, '#f2c14e'); c.fillStyle = '#1a2a5a'; c.fillRect(-5, 14, 4, 5); c.fillRect(1, 14, 4, 5); c.fillStyle = sk; c.fillRect(-4.5, -9, 9, 8); c.fillStyle = '#fff'; c.fillRect(-4, -2.6, 8, 3.2); c.fillStyle = '#16121a'; c.fillRect(-5, -19, 10, 10); c.fillStyle = '#f2c14e'; c.fillRect(-5, -11, 10, 1.6); c.fillStyle = '#d02a30'; c.fillRect(-1, -24, 2, 6); c.fillStyle = '#222'; c.fillRect(-2.6, -7, 1.4, 1.4); c.fillRect(1.2, -7, 1.4, 1.4); }
  else if (k === 'reno') { c.strokeStyle = '#6a4a2a'; c.lineWidth = 1.8; c.lineCap = 'round'; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(sd * 4, -8); c.lineTo(sd * 8, -16); c.moveTo(sd * 6.4, -12); c.lineTo(sd * 11, -13); c.moveTo(sd * 8, -16); c.lineTo(sd * 7, -20); c.stroke(); } c.fillStyle = '#b07a48'; c.beginPath(); c.ellipse(0, 0, 8, 9, 0, 0, 7); c.fill(); c.fillStyle = '#e8c9a0'; c.beginPath(); c.ellipse(0, 4, 5, 4, 0, 0, 7); c.fill(); c.fillStyle = '#d02a30'; c.beginPath(); c.arc(0, 3, 2.6, 0, 7); c.fill(); c.fillStyle = '#222'; c.fillRect(-4.4, -3, 1.8, 1.8); c.fillRect(2.6, -3, 1.8, 1.8); }
  c.restore();
}
function xmasBanner(c) {
  const rows = [{ y0: -56, sag: 12, x0: -120, x1: 120, fl: ['santa', 'M', 'E', 'R', 'R', 'Y', 'nut'], ph: 0 }, { y0: -32, sag: 24, x0: -172, x1: 172, fl: ['angel', 'C', 'H', 'R', 'I', 'S', 'T', 'M', 'A', 'S', 'reno'], ph: 1 }];
  for (const R of rows) {
    const n = R.fl.length, fw = (R.x1 - R.x0) / n - 1, fh = fw * 1.18, ys = u => R.y0 + R.sag * 4 * u * (1 - u);
    c.strokeStyle = '#c9a97a'; c.lineWidth = 1.8; c.beginPath(); for (let i = 0; i <= 24; i++) { const u = i / 24, x = R.x0 + (R.x1 - R.x0) * u; i ? c.lineTo(x, ys(u)) : c.moveTo(x, ys(u)); } c.stroke();
    R.fl.forEach((f, i) => {
      const u = (i + .5) / n, cx = R.x0 + (R.x1 - R.x0) * u, cy = ys(u), sl = Math.atan2(R.sag * 4 * (1 - 2 * u), R.x1 - R.x0), red = (i + R.ph) % 2 === 0;
      c.save(); c.translate(cx, cy); c.rotate(sl * .8); c.translate(-fw / 2, 0);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(fw, 0); c.lineTo(fw, fh); c.lineTo(fw / 2, fh * .8); c.lineTo(0, fh); c.closePath(); c.save(); c.clip(); xmasPlaid(c, red, fw, fh); c.restore();
      c.strokeStyle = 'rgba(20,10,10,.7)'; c.lineWidth = 1.2; c.stroke();
      if (f.length === 1) { c.font = `800 ${fw * .78 | 0}px "Chakra Petch", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = '#17110f'; c.strokeText(f, fw / 2, fh * .43); c.fillStyle = '#f6e9c4'; c.fillText(f, fw / 2, fh * .43); }
      else { c.translate(fw / 2, fh * .42); xmasChar(c, f, fw / 30); }
      c.restore();
    });
  }
}
function campfire(c, t) {
  const fl = (a, b) => 1 + Math.sin(t * a + b) * .12;
  const gl = c.createRadialGradient(0, -22, 4, 0, -22, 64); gl.addColorStop(0, `rgba(255,170,60,${.42 + .1 * Math.sin(t * 9)})`); gl.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = gl; c.fillRect(-70, -90, 140, 110);
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(0, 0, 38, 8, 0, 0, 7); c.fill();
  for (let i = 0; i < 9; i++) { const a = Math.PI + i * Math.PI / 8, x = Math.cos(a) * 33, y = -4 + Math.sin(a) * -6; c.fillStyle = i % 2 ? '#6e6a74' : '#85808c'; c.beginPath(); c.ellipse(x, y, 7, 5, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); c.ellipse(x - 1.5, y - 1.8, 3, 1.6, 0, 0, 7); c.fill(); }
  for (const [r, col] of [[.5, '#5a3a22'], [-.5, '#6e4a2c']]) { c.save(); c.translate(0, -8); c.rotate(r); c.fillStyle = col; c.fillRect(-30, -5, 60, 9); c.fillStyle = '#8a6038'; c.beginPath(); c.ellipse(30, -.5, 3, 4.5, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-30, 1, 60, 3); c.restore(); }
  const flame = (w, h, col, ph) => { const hh = h * fl(7, ph), sw = Math.sin(t * 5 + ph) * 3; c.fillStyle = col; c.beginPath(); c.moveTo(-w, -8); c.bezierCurveTo(-w * 1.1, -hh * .4 - 8, -w * .3 + sw, -hh * .6 - 8, sw, -hh - 8); c.bezierCurveTo(w * .3 + sw, -hh * .6 - 8, w * 1.1, -hh * .4 - 8, w, -8); c.closePath(); c.fill(); };
  c.save(); c.translate(-12, 0); flame(10, 34, '#e8451e', 1); c.restore(); c.save(); c.translate(13, 0); flame(10, 30, '#e8451e', 2.4); c.restore(); flame(14, 46, '#ff8a1e', 0); flame(9, 32, '#ffd24a', 1.7); flame(4.5, 18, '#fff4c0', 3.1);
  for (let i = 0; i < 6; i++) { const q = ((t * .7 + i / 6) % 1), x = Math.sin(i * 2.3 + t) * 10 + (i - 3) * 3, y = -20 - q * 52; c.fillStyle = `rgba(255,${180 - q * 90 | 0},60,${1 - q})`; c.beginPath(); c.arc(x, y, 1.6 * (1 - q * .5), 0, 7); c.fill(); }
}
function xmasTree(c, t) {
  c.fillStyle = '#5a3a22'; c.fillRect(-7, -16, 14, 16); c.fillStyle = '#7a5232'; c.fillRect(-7, -16, 5, 16);
  const L = [[-9, -22, 40, '#1d6a38'], [-30, -56, 34, '#23803f'], [-22, -92, 28, '#2a944a'], [-14, -122, 20, '#32a656']];
  for (const [y0, y1, hw, col] of L) { c.fillStyle = col; c.beginPath(); c.moveTo(-hw, -(-y0)); c.lineTo(0, y1 - 22); c.lineTo(hw, -(-y0)); c.closePath(); c.fill(); c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 1.5; c.stroke(); }
  c.strokeStyle = '#f2e6b0'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(-34, -30); c.quadraticCurveTo(-8, -18, 34, -42); c.moveTo(-24, -66); c.quadraticCurveTo(0, -52, 24, -76); c.moveTo(-15, -100); c.quadraticCurveTo(0, -92, 15, -108); c.stroke();
  const B = [[-24, -28, '#d8283a'], [18, -32, '#f2c14e'], [-6, -44, '#3a7ad8'], [26, -60, '#d8283a'], [-20, -66, '#f2c14e'], [6, -76, '#d8283a'], [-10, -96, '#3a7ad8'], [12, -102, '#f2c14e'], [0, -116, '#d8283a']];
  B.forEach(([x, y, col], i) => { circ(c, x, y, 4.6, col); circ(c, x - 1.4, y - 1.6, 1.4, 'rgba(255,255,255,.7)'); const a = .55 + .45 * Math.sin(t * 3 + i * 1.7); c.save(); c.globalAlpha = a * .5; circ(c, x, y, 8, col); c.restore(); });
  c.fillStyle = '#ffd84a'; c.shadowColor = '#ffd84a'; c.shadowBlur = 10 + 4 * Math.sin(t * 3); c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 4.5 : 11, a = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(Math.cos(a) * r, -138 + Math.sin(a) * r); } c.closePath(); c.fill(); c.shadowBlur = 0;
}
function xmasGifts(c) {
  const G2 = [[-30, 0, 38, 30, '#c42a36', '#f2c14e'], [10, 0, 34, 22, '#2a7a4a', '#d8283a'], [-8, -30, 28, 22, '#3a6ad8', '#fff'], [34, 0, 24, 18, '#f2c14e', '#c42a36']];
  c.fillStyle = 'rgba(0,0,0,.2)'; c.beginPath(); c.ellipse(4, 0, 50, 7, 0, 0, 7); c.fill();
  for (const [x, y, w, h, col, rb] of G2) { rrect(c, x - w / 2, y - h, w, h, 3, col); c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x - w / 2, y - h, w, 5); c.fillStyle = rb; c.fillRect(x - 3, y - h, 6, h); c.fillRect(x - w / 2, y - h / 2 - 2, w, 4); c.beginPath(); c.ellipse(x - 6, y - h - 3, 6, 4, -.5, 0, 7); c.ellipse(x + 6, y - h - 3, 6, 4, .5, 0, 7); c.fill(); circ(c, x, y - h - 1, 2.6, rb); c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1; c.stroke(); }
}
function drawItem(c, id, x, y, o) {
  o = o || {}; const t = o.t || 0; c.save(); c.translate(x, y); if (o.f) c.scale(-1, 1);
  const K = '#4a3220', W = '#7a5232';
  switch (id) {
    case 'silla': model3d(c, 0, M3.silla); break;
    case 'mesa': model3d(c, 0, M3.mesa); break;
    case 'sillon': rrect(c, -44, -64, 88, 44, 14, '#8a4f7d'); rrect(c, -46, -40, 24, 36, 10, '#9a5d8c'); rrect(c, 22, -40, 24, 36, 10, '#9a5d8c'); rrect(c, -26, -38, 52, 22, 8, '#a76a98'); c.fillStyle = K; c.fillRect(-38, -6, 6, 6); c.fillRect(32, -6, 6, 6); break;
    case 'sofa': rrect(c, -78, -68, 156, 46, 16, '#3f6a8a'); rrect(c, -82, -42, 28, 40, 12, '#4a789a'); rrect(c, 54, -42, 28, 40, 12, '#4a789a'); rrect(c, -56, -40, 112, 24, 8, '#5a8aae'); c.strokeStyle = '#3a617d'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -40); c.lineTo(0, -16); c.stroke(); c.fillStyle = K; c.fillRect(-70, -4, 6, 6); c.fillRect(64, -4, 6, 6); break;
    case 'alfombra': c.fillStyle = '#7b2d3b'; c.beginPath(); c.ellipse(0, -20, 84, 22, 0, 0, 7); c.fill(); c.strokeStyle = '#e0b060'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, -20, 70, 17, 0, 0, 7); c.stroke(); c.strokeStyle = '#c88a52'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, -20, 40, 9, 0, 0, 7); c.stroke(); break;
    case 'television': M3_T = t; model3d(c, 0, M3.television); break;
    case 'velador': rrect(c, -26, -46, 52, 46, 5, '#6a4a6a', '#8b6a8b'); c.fillStyle = '#c9a0c9'; c.fillRect(-18, -34, 36, 8); circ(c, 0, -30, 2, '#fff'); rrect(c, -10, -54, 20, 8, 3, '#e8c880'); c.fillStyle = '#ffe9a8'; c.beginPath(); c.moveTo(-9, -54); c.lineTo(9, -54); c.lineTo(5, -70); c.lineTo(-5, -70); c.fill(); break;
    case 'cocina': rrect(c, -60, -62, 120, 62, 4, '#d8d4dc', '#999'); rrect(c, -60, -74, 120, 14, 3, '#444'); for (const bx of [-34, -12, 12, 34]) { circ(c, bx, -67, 6, '#222'); c.strokeStyle = '#f26a2a'; c.lineWidth = 1.5; c.beginPath(); c.arc(bx, -67, 3.5, 0, 7); c.stroke(); } rrect(c, -50, -50, 100, 40, 3, '#222'); c.fillStyle = '#9fd8ff55'; c.fillRect(-46, -46, 92, 14); circ(c, -52, -88 + Math.sin(t * 2) * 1.2, 0.1, '#fff'); rrect(c, -28, -86, 32, 14, 3, '#7a7a88'); c.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 2; k++) { const q = (t * .9 + k * .5) % 1; circ(c, -12 + k * 6, -90 - q * 20, 3 + q * 3, 'rgba(255,255,255,' + .35 * (1 - q) + ')'); } break;
    case 'lampara': c.fillStyle = '#555'; c.fillRect(-2, -100, 4, 100); c.fillStyle = '#333'; c.beginPath(); c.ellipse(0, -2, 16, 5, 0, 0, 7); c.fill(); c.fillStyle = '#ffe9a8'; c.beginPath(); c.moveTo(-18, -92); c.lineTo(18, -92); c.lineTo(11, -124); c.lineTo(-11, -124); c.closePath(); c.fill(); { const g = c.createRadialGradient(0, -100, 4, 0, -100, 90); g.addColorStop(0, 'rgba(255,225,150,.35)'); g.addColorStop(1, 'rgba(255,225,150,0)'); c.fillStyle = g; c.fillRect(-90, -190, 180, 190); } break;
    case 'puffs': c.fillStyle = '#d0702f'; c.beginPath(); c.ellipse(0, -18, 28, 20, 0, 0, 7); c.fill(); c.fillStyle = '#e88a48'; c.beginPath(); c.ellipse(-6, -26, 14, 8, -.3, 0, 7); c.fill(); c.strokeStyle = '#a85420'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, -36, 5, 0, Math.PI); c.stroke(); break;
    case 'almohadas': model3d(c, 0, M3.almohadas); break;
    case 'cuadros': rrect(c, -35, -28, 70, 56, 3, '#6a4a2a', '#a07a48'); { const g = c.createLinearGradient(0, -24, 0, 24); g.addColorStop(0, '#3a2a60'); g.addColorStop(.6, '#e0884a'); g.addColorStop(1, '#2a1a30'); c.fillStyle = g; c.fillRect(-30, -23, 60, 46); } circ(c, 12, -6, 7, '#ffe9a8'); c.fillStyle = '#1b1224'; c.beginPath(); c.moveTo(-30, 23); c.lineTo(-12, 0); c.lineTo(2, 14); c.lineTo(16, -2); c.lineTo(30, 23); c.fill(); break;
    case 'plantas': c.fillStyle = '#a0522d'; c.beginPath(); c.moveTo(-16, -30); c.lineTo(16, -30); c.lineTo(11, 0); c.lineTo(-11, 0); c.closePath(); c.fill(); c.fillStyle = '#c0683a'; c.fillRect(-18, -34, 36, 6); c.fillStyle = '#3f9a4a'; for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * .5; c.save(); c.translate(0, -34); c.rotate(a + Math.PI / 2 + Math.sin(t + k) * .03); c.beginPath(); c.ellipse(0, -22, 7, 22, 0, 0, 7); c.fill(); c.restore(); } break;
    case 'fogata': campfire(c, t); break;
    case 'arbolnav': xmasTree(c, t); break;
    case 'regalos': xmasGifts(c); break;
    case 'pancarta': xmasBanner(c); break;
    case 'pelota': circ(c, 0, -10, 10, '#e0453a'); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -10, 10, -.5, .6); c.lineTo(0, -10); c.fill(); circ(c, -3, -14, 2.4, 'rgba(255,255,255,.55)'); break;
    case 'balon': circ(c, 0, -13, 13, '#f4f4f4'); c.fillStyle = '#222'; for (const [dx, dy] of [[0, 0], [-8, -6], [8, -6], [-5, 6], [5, 6]]) { c.beginPath(); c.arc(dx, -13 + dy, 3.2, 0, 7); c.fill(); } c.strokeStyle = '#999'; c.lineWidth = 1; c.beginPath(); c.arc(0, -13, 13, 0, 7); c.stroke(); break;
    case 'castillo': c.fillStyle = '#b8a0c8'; c.fillRect(-36, -40, 72, 40); for (const tx of [-44, 28]) { c.fillStyle = '#a08ab4'; c.fillRect(tx, -64, 16, 64); c.fillStyle = '#e0453a'; c.beginPath(); c.moveTo(tx - 3, -64); c.lineTo(tx + 8, -80); c.lineTo(tx + 19, -64); c.fill(); } c.fillStyle = '#a08ab4'; for (let k = 0; k < 4; k++) c.fillRect(-32 + k * 19, -48, 11, 8); c.fillStyle = '#3a2250'; c.beginPath(); c.moveTo(-10, 0); c.lineTo(-10, -18); c.arc(0, -18, 10, Math.PI, 0); c.lineTo(10, 0); c.fill(); break;
    case 'carrito': model3d(c, 0, M3.carrito); break;
    case 'oso': model3d(c, 0, M3.oso); break;
    case 'casam': c.fillStyle = '#8a5a34'; c.fillRect(-42, -46, 84, 46); c.fillStyle = '#b4482e'; c.beginPath(); c.moveTo(-52, -44); c.lineTo(0, -84); c.lineTo(52, -44); c.closePath(); c.fill(); c.fillStyle = '#2a1a22'; c.beginPath(); c.moveTo(-14, 0); c.lineTo(-14, -22); c.arc(0, -22, 14, Math.PI, 0); c.lineTo(14, 0); c.fill(); c.fillStyle = '#ffe9a8'; c.fillRect(-34, -38, 12, 10); c.fillRect(22, -38, 12, 10); c.fillStyle = '#fff'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.fillText('ARAÑA', 0, -50); break;
    default: if (M3[id]) model3d(c, 0, M3[id]);
  }
  c.restore();
}

/* ---------- estilo de la página de Mi Casa y transiciones de página ---------- */
(function homeCss() {
  const st = document.createElement('style'); st.id = 'casast'; st.textContent = `
#ui.pgR{animation:pgR .38s cubic-bezier(.2,.8,.2,1)}#ui.pgL{animation:pgL .38s cubic-bezier(.2,.8,.2,1)}
@keyframes pgR{from{transform:translateX(46px);opacity:0}to{transform:none;opacity:1}}@keyframes pgL{from{transform:translateX(-46px);opacity:0}to{transform:none;opacity:1}}
#casa{position:fixed;inset:0;z-index:10001;display:flex;background:#120c1a;color:#f1e8ff;font-family:'Chakra Petch','Nunito',system-ui,sans-serif;transition:transform .42s cubic-bezier(.2,.8,.2,1),opacity .36s;touch-action:none;user-select:none;-webkit-user-select:none}
#casa.pR{transform:translateX(100%);opacity:0}#casa.pL{transform:translateX(-100%);opacity:0}#casa.in{transform:none;opacity:1}#casa.oL{transform:translateX(-35%);opacity:0}#casa.oR{transform:translateX(100%);opacity:0}
#casa .cv{flex:1;min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;background:#0a0710;position:relative}
#casa canvas{max-width:100%;max-height:100%;aspect-ratio:16/9;display:block;touch-action:none}
#casa .cnudge{position:absolute;right:12px;bottom:12px;display:none;grid-template-columns:repeat(3,48px);grid-template-rows:repeat(3,48px) auto;gap:5px;z-index:6;touch-action:none;opacity:.88}#casa .cnudge button{pointer-events:auto;border:1px solid #7a5fa0;background:rgba(30,20,44,.82);color:#ffe9c8;border-radius:12px;font:700 20px sans-serif;cursor:pointer;touch-action:none}#casa .cnudge button:active{background:#ffb060;color:#241a30}#casa .cnudge .cn-m{grid-column:1/4;font-size:12px;height:30px}#casa .cnudge .cn-m.on{background:#ffb060;color:#241a30}#casa .chud{position:absolute;left:10px;top:8px;display:flex;gap:8px;font-weight:700;font-size:13px;pointer-events:none}
#casa .chud span{background:rgba(18,12,26,.78);border:1px solid #4a3a60;border-radius:20px;padding:4px 10px}
#casa .cside{width:clamp(236px,22vw,320px);flex:none;background:#1a1226;border-left:1px solid #3a2a50;display:flex;flex-direction:column;min-height:0}
#casa .cprev{display:flex;justify-content:center;padding:6px;border-radius:14px;background:radial-gradient(circle at 50% 30%,#3a2a5a,#1a1226);border:1px solid #4a3a6a;margin:2px 0 8px}#casa .cprev canvas{background:none;width:100%;max-width:300px;height:auto;border-radius:10px}
#casa .cchips{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:8px}#casa .cchip{background:none;border:0;display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px 0;color:#d8cde8;cursor:pointer;font:600 11px Chakra Petch,sans-serif}#casa .cchip span{width:38px;height:38px;border-radius:50%;background:var(--cc);border:3px solid #2a1c38;box-shadow:0 0 0 2px #5a4a78,inset 0 -6px 10px rgba(0,0,0,.25),inset 0 4px 6px rgba(255,255,255,.25);transition:transform .15s}#casa .cchip:hover span{transform:scale(1.08)}#casa .cchip.sel span{box-shadow:0 0 0 3px #ffb060,0 0 12px rgba(255,176,96,.6),inset 0 -6px 10px rgba(0,0,0,.25)}#casa .cchip.sel small{color:#ffb060}
#casa .cdes canvas{width:100%;height:auto;border-radius:8px;background:#1a1226;margin-bottom:3px}
#casa .rooms{display:flex;gap:6px;padding:2px 12px 6px}#casa .rooms .rm{flex:1;min-height:42px;display:flex;align-items:center;justify-content:center;font-size:12px;padding:4px 6px}#casa .rooms .rm.on{background:#ffb060;color:#241632;border-color:#ffb060;font-weight:700}
#casa .ctit{font-family:'Pirata One','Chakra Petch',serif;font-size:24px;color:#ffb060;padding:10px 14px 4px}
#casa .ctabs{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:6px 10px}#casa .ctabs .cb{font-size:11.5px;line-height:1.2;padding:7px 4px}
#casa .cb{font:inherit;font-weight:700;font-size:13px;color:#f1e8ff;background:#2c2040;border:1px solid #5a4478;border-radius:10px;padding:9px 6px;min-height:44px;cursor:pointer;transition:transform .1s,filter .1s;touch-action:manipulation}
#casa .cb:hover{filter:brightness(1.15)}#casa .cb:active{transform:scale(.97)}#casa .cb.on{background:linear-gradient(#ff9a3c,#ee7a1a);border-color:#ffb060;color:#1b0f05}
#casa .cb.go{background:linear-gradient(#ff9a3c,#ee7a1a);border-color:#ffb060;color:#1b0f05}#casa .cb[disabled]{opacity:.45;cursor:not-allowed}#casa .cb.back{grid-column:1/3}
#casa .cp{flex:1;overflow:auto;padding:8px 12px 14px;font-size:13px;line-height:1.35;touch-action:pan-y;-webkit-overflow-scrolling:touch}
#casa .cp h4{margin:8px 0 4px;color:#ffb060;font-size:14px}#casa .cp p{margin:4px 0;color:#cfc4e0}
#casa .cg{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}
#casa .ci{position:relative;background:linear-gradient(160deg,#2d2143,#1f172e);border:1px solid #54406e;border-radius:12px;padding:8px 6px 7px;text-align:center;cursor:pointer;color:inherit;font:inherit;font-size:12px;box-shadow:0 3px 0 #120c1a;transition:transform .12s,border-color .12s,box-shadow .12s}
#casa .ci canvas{width:100%;height:auto;aspect-ratio:3/2;touch-action:auto}#casa .ci b{display:block;margin-top:3px}#casa .ci small{color:#cfc4e0}
#casa .ci:hover{transform:translateY(-2px);border-color:#ffb060;box-shadow:0 6px 14px #0008}
#casa .ci:active{transform:translateY(1px) scale(.98)}
#casa .ci[data-add]{cursor:grab}#casa .ci[data-add]:active{cursor:grabbing}
#casa .ci .cnt{position:absolute;top:5px;right:5px;background:#ff9a3c;color:#1b0f05;border-radius:10px;padding:1px 6px;font-size:10px;font-weight:800}
#casa .ci .grip{position:absolute;top:4px;left:7px;color:#c3b6d6;font-size:13px;line-height:1}
#casa .ci.sel{border-color:#ffd9a8;box-shadow:0 0 0 2px rgba(255,217,168,.5)}#casa .ci[disabled]{opacity:.45;cursor:not-allowed}
#casa .sw{height:34px;border-radius:7px;border:1px solid #0006;margin-bottom:4px}
#casa .pc{background:#241a34;border:1px solid #4a3a60;border-radius:12px;padding:8px;margin:0 0 8px}#casa .pc.sel{border-color:#ffb060}
#casa .pc .ph{display:flex;gap:8px;align-items:center}#casa .pc canvas{width:64px;height:64px;flex:none;touch-action:auto}
#casa .bar{height:8px;border-radius:5px;background:#0006;overflow:hidden;margin:4px 0}#casa .bar i{display:block;height:100%;background:linear-gradient(90deg,#e0453a,#f0b030,#58c860)}
#casa .pb{display:flex;gap:5px;margin-top:6px;flex-wrap:wrap}#casa .pb .cb{flex:1;min-height:40px;font-size:12px;padding:6px 4px;min-width:70px}
#casa .tag{display:inline-block;border-radius:8px;padding:1px 7px;font-size:11px;font-weight:700}
#casa .tg-h{background:#1f5a2a;color:#9be59f}#casa .tg-s{background:#5a4a1a;color:#ffd77a}#casa .tg-a{background:#5a1f1f;color:#ff9a9a}
#casa button:focus-visible,#casa canvas:focus-visible{outline:3px solid #ffd9a8;outline-offset:2px;box-shadow:0 0 0 5px rgba(255,176,96,.3)}
#casa .hint{background:#241a34;border:1px solid #54406e;border-left:3px solid #ffb060;border-radius:10px;padding:8px 10px;margin:6px 0 10px;color:#e0d6ee;font-size:12px}
#casa .kbd{display:inline-block;min-width:20px;text-align:center;background:#120c1a;border:1px solid #6a5388;border-bottom-width:2px;border-radius:5px;padding:0 5px;color:#ffd9a8;font:700 11px 'Chakra Petch',sans-serif}
#casa .acc{margin:0 0 8px;border:1px solid #54406e;border-radius:12px;background:#221832;overflow:hidden;box-shadow:0 2px 0 #120c1a}
#casa .ah{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;font:inherit;font-weight:700;font-size:13.5px;color:#ffe2b8;background:linear-gradient(#32244a,#271b3b);border:0;padding:9px 12px;min-height:44px;cursor:pointer;text-align:left;touch-action:manipulation}
#casa .ah:hover{filter:brightness(1.18)}#casa .acc.open>.ah{background:linear-gradient(#4a3166,#33244b);border-bottom:1px solid #6a5388}
#casa .ah .at{flex:1;min-width:0}#casa .ah .an{background:#ff9a3c;color:#1b0f05;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:800}#casa .ah .an.z{background:#3a2e50;color:#9a8fb0}
#casa .chev{color:#ffb060;transition:transform .22s}#casa .acc.open .chev{transform:rotate(180deg)}
#casa .ab{display:none;padding:8px}#casa .acc.open>.ab{display:block;animation:accIn .22s ease-out}
@keyframes accIn{from{opacity:0;transform:translateY(-5px)}to{opacity:1;transform:none}}
#casa .acc .pc{margin:0;border:0;padding:0;background:none}#casa .ab .empty{font-size:12px;color:#a99dbd;margin:2px 0}
#casa .sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
#casa .cv.dragging::after{content:attr(data-drop);position:absolute;inset:12px;display:flex;align-items:flex-start;justify-content:center;padding-top:12px;border:2px dashed #ffb060;border-radius:18px;background:rgba(255,176,96,.07);box-shadow:inset 0 0 34px rgba(255,176,96,.16);color:#ffe9c8;font:700 15px 'Chakra Petch',sans-serif;text-shadow:0 2px 6px #000;pointer-events:none;z-index:2}
#cmod{position:fixed;inset:0;z-index:10010;background:rgba(5,3,10,.72);display:flex;align-items:center;justify-content:center;padding:16px;font-family:'Chakra Petch',system-ui,sans-serif}
#cmod .mc{background:linear-gradient(#251b33,#171021);border:1px solid #ff8a2b;border-radius:14px;padding:18px;max-width:360px;width:100%;box-sizing:border-box;text-align:center;color:#f1e8ff;box-shadow:0 12px 44px #000}
#cmod h3{margin:0 0 4px;color:#ffd9a8}#cmod .cb{display:flex;justify-content:space-between;gap:8px;width:100%;margin-top:8px;font:inherit;font-weight:700;padding:11px 14px;border-radius:10px;border:1px solid #ff8a2b;background:linear-gradient(#ff9a3c,#ee7a1a);color:#1b0f05;cursor:pointer;min-height:44px;box-sizing:border-box}
#cmod .cb.d{background:linear-gradient(#5ac8fa,#2f9ad8);border-color:#7fd6ff}#cmod .cb[disabled]{background:#2a2236;border-color:#4a3e5c;color:#8f84a3;cursor:not-allowed}#cmod .cn{margin-top:10px;background:none;border:0;color:#b9b0c8;text-decoration:underline;cursor:pointer;font:inherit;padding:8px}
#ctoast{position:fixed;left:50%;top:14px;transform:translateX(-50%) translateY(-120%);z-index:10020;background:#241a34;border:1px solid #ffb060;color:#ffe9c8;border-radius:12px;padding:9px 16px;font:700 14px 'Chakra Petch',system-ui,sans-serif;max-width:90vw;text-align:center;transition:transform .3s,opacity .2s,visibility .3s;pointer-events:none;opacity:0;visibility:hidden}
#ctoast.on{transform:translateX(-50%) translateY(0);opacity:1;visibility:visible}
@media (max-aspect-ratio:1/1),(max-width:640px) and (min-height:481px){#casa{flex-direction:column}#casa .cside{width:auto;border-left:0;border-top:1px solid #3a2a50;flex:1 1 0}#casa .cv{flex:0 1 auto}#casa .ctit{display:none}#casa .ctabs{padding:6px 8px}#casa .cb.back{grid-column:auto}}
@media (max-height:480px) and (min-aspect-ratio:1/1){#casa .cside{width:210px}#casa .ctit{font-size:18px;padding:4px 10px 0}#casa .ctabs{gap:4px;padding:4px 8px}#casa .cb{min-height:36px;font-size:11px;padding:4px}#casa .cp{padding:4px 8px 10px;font-size:12px}}

#casa .ctabs{display:block!important;flex:1 1 auto;min-height:0;overflow:auto;padding:6px 10px;touch-action:pan-y;-webkit-overflow-scrolling:touch}
#casa .tsec{margin:0 0 8px;border:1px solid #4a3668;border-radius:12px;background:#201530;overflow:hidden}
#casa .tsec.cur{border-color:#ffb060}
#casa .cgs .ci{padding:6px}#casa .cgs .fdc .fe{line-height:40px;font-size:28px}#casa .cgs .ci small{display:none}
#casa .th{font-size:15px!important;display:flex;align-items:center;justify-content:space-between;width:100%;border:0;border-radius:0;font-size:14px;text-align:left;padding:10px 12px}
#casa .th .chev{transition:transform .2s;font-size:12px}
#casa .tsec.cur:not(.shut) .th .chev{transform:rotate(180deg)}
#casa .tbody{display:none}#casa .tsec.cur:not(.shut) .tbody{display:block;animation:accIn .2s ease}
#casa .tbody .cp{flex:none;overflow:visible;padding:8px 10px 12px}
#casa .shopb{display:block;width:100%;margin:0 0 6px}
#casa .ctabs,#casa .cp{scrollbar-width:none;-ms-overflow-style:none}#casa .ctabs::-webkit-scrollbar,#casa .cp::-webkit-scrollbar{display:none;width:0;height:0}
#casa .cp>.bar{display:none}
#casa .cfoot{flex:none;padding:8px 10px calc(8px + env(safe-area-inset-bottom));border-top:1px solid #3a2a50;background:#1a1226}
#casa .cfoot .cb.back{width:100%;grid-column:auto}
#casa .shc.poor{opacity:.6}#casa .shc .sw{width:100%;height:50px;border-radius:8px;border:1px solid #0006;margin-bottom:4px}

#casa .editbtn{margin:6px 10px 0;width:calc(100% - 20px);flex:none;min-height:48px;font-size:14px}
#casa .editbtn.on{box-shadow:0 0 0 3px rgba(255,176,96,.35),0 0 18px rgba(255,150,40,.45)}
#casa .cv.editing::before{content:'✏️ MODO EDICIÓN';position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:3;background:#ff9a3c;color:#1b0f05;font-weight:800;font-size:12px;letter-spacing:.06em;padding:5px 12px;border-radius:999px;pointer-events:none;box-shadow:0 4px 14px #0008}
#casa .cv.editing{outline:none}
@keyframes edGlow{50%{outline-color:#ffe0b0}}
#casa .cv.editing canvas{cursor:grab}
#casa .hint.lock{border-left-color:#8c7aa8}
#casa .a11y{display:flex;gap:6px;margin-bottom:6px}#casa .a11y .sm{flex:1;min-height:40px;font-size:12px;padding:4px}
#casa .a11y .sm[aria-pressed="true"]{background:linear-gradient(#ff9a3c,#ee7a1a);color:#1b0f05;border-color:#ffb060}
#casa .dpad{display:grid;grid-template-columns:repeat(3,56px);gap:6px;justify-content:center;margin:8px 0}#casa .dpad .cb{min-height:48px;font-size:18px;padding:0}
#casa .ci.off{opacity:.55}
#casa button:focus-visible,#casa [tabindex]:focus-visible{outline:3px solid #fff;outline-offset:2px;box-shadow:0 0 0 5px #ff8a2b}
#casa .cb,#casa .ah{min-height:48px}
#casa[data-big="1"] .cp,#casa[data-big="1"] .cp p,#casa[data-big="1"] .hint{font-size:16px;line-height:1.5}
#casa[data-big="1"] .cb,#casa[data-big="1"] .ah,#casa[data-big="1"] .ci b{font-size:17px}#casa[data-big="1"] .ci small{font-size:14px}#casa[data-big="1"] .th{font-size:18px!important}
#casa[data-hc="1"]{--hcb:#fff}
#casa[data-hc="1"] .cside{background:#000;border-color:#fff}
#casa[data-hc="1"] .tsec,#casa[data-hc="1"] .acc,#casa[data-hc="1"] .ci,#casa[data-hc="1"] .hint,#casa[data-hc="1"] .cb{background:#000;border:2px solid #fff;color:#fff}
#casa[data-hc="1"] .cb.on,#casa[data-hc="1"] .cb.go,#casa[data-hc="1"] .tsec.cur>.th,#casa[data-hc="1"] .a11y .sm[aria-pressed="true"]{background:#ffd400;color:#000;border-color:#fff}
#casa[data-hc="1"] .cp p,#casa[data-hc="1"] .cp small,#casa[data-hc="1"] .cp h4,#casa[data-hc="1"] .ctit{color:#fff}
@media (prefers-reduced-motion:reduce){#casa .cv.editing{animation:none}}

#casa .a11y{display:none}
#casa .cfoot{display:flex;gap:6px;align-items:stretch}#casa .cfoot .back{flex:1;width:auto}#casa .cfoot .sm{flex:none;width:48px;min-height:48px;font-size:18px;padding:0}
#casa .cfoot .sm[aria-pressed="true"]{background:linear-gradient(#ff9a3c,#ee7a1a);color:#1b0f05;border-color:#ffb060}
#casa .selbox{background:#2c2040;border:2px solid #ffb060;border-radius:12px;padding:8px;margin:0 0 8px;text-align:center}#casa .selbox>b{color:#ffd9a8}
#casa .dpad{display:flex;justify-content:center;gap:6px;margin:6px 0}#casa .dpad .cb{flex:1;max-width:64px;min-height:48px;font-size:18px;padding:0}
#casa .chips{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;scrollbar-width:none;-webkit-overflow-scrolling:touch}#casa .chips::-webkit-scrollbar{display:none}
#casa .chip{flex:none;font:inherit;font-weight:700;font-size:13px;color:#f1e8ff;background:#2c2040;border:1px solid #5a4478;border-radius:999px;padding:8px 12px;min-height:44px;cursor:pointer}
#casa .chip.on{background:linear-gradient(#ff9a3c,#ee7a1a);border-color:#ffb060;color:#1b0f05}
#casa .wallet{font-size:15px;margin:0 0 6px;color:#ffd9a8}
#casa .cv.editing::before{content:'✏️ DECORANDO'}
#casa[data-hc="1"] .chip,#casa[data-hc="1"] .selbox{background:#000;border:2px solid #fff;color:#fff}#casa[data-hc="1"] .chip.on{background:#ffd400;color:#000}

#pmenu{position:fixed;z-index:100002;min-width:200px;background:#241837;border:2px solid #ffb060;border-radius:14px;box-shadow:0 12px 34px #000b;padding:6px;display:flex;flex-direction:column;gap:4px;animation:accIn .15s ease;font-family:inherit}
#pmenu .pmh{font-weight:800;color:#ffd9a8;padding:6px 10px 4px;font-size:14px}
#pmenu button{font:inherit;font-weight:700;font-size:15px;color:#f4ecff;background:#33244a;border:1px solid #5a4478;border-radius:10px;padding:10px 12px;min-height:48px;text-align:left;cursor:pointer}
#pmenu button:hover,#pmenu button:focus-visible{background:linear-gradient(#ff9a3c,#ee7a1a);color:#1b0f05;outline:3px solid #fff;outline-offset:1px}
#pmenu small{opacity:.7;font-weight:600}
#casa .pc{cursor:pointer}

/* opciones no habilitadas: en blanco y negro */
#casa button:disabled,#casa .ci:disabled,#casa .shc.poor,#casa .ci.off,#casa .cb:disabled,#pmenu button.dis{filter:grayscale(1) contrast(.9);opacity:.6;cursor:not-allowed}
#pmenu button.dis:hover,#pmenu button.dis:focus-visible{background:#33244a;color:#f4ecff}
#casa .shc.poor:hover{transform:none}

#casa{overflow:hidden;overflow:clip;max-width:100vw}#casa .cv{overflow:hidden}#casa .cside{min-width:0;max-width:100vw}#casa .cp,#casa .ctabs{overflow-x:hidden;min-width:0}#casa .rooms .rm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#casa .rooms .rm>*{min-width:0}
#casa .cside{position:relative}
#casa .chandle{position:absolute;z-index:6;left:-30px;top:50%;margin-top:-40px;width:30px;height:80px;min-width:0;padding:0;display:flex;align-items:center;justify-content:center;font:inherit;color:#06222b;background:linear-gradient(#5ff0ff,#1fb8d6);border:2px solid #fff;border-right:0;border-radius:14px 0 0 14px;cursor:pointer;box-shadow:-4px 0 14px #0008,0 0 12px #3ee6ff99;touch-action:manipulation}
#casa .chandle .arw{font-size:26px;font-weight:800;line-height:1;transition:transform .25s}
#casa .chandle:hover{background:linear-gradient(#9ffaff,#3ed0ea)}
#casa .chandle:focus-visible{outline:3px solid #fff;outline-offset:2px}
#casa.nomenu .cside{position:absolute;top:0;bottom:0;right:0;transform:translateX(100%);transition:transform .3s cubic-bezier(.2,.8,.2,1);pointer-events:none}
#casa.nomenu .chandle{pointer-events:auto;animation:chp 1.6s ease-in-out infinite}@keyframes chp{50%{box-shadow:0 0 0 6px #3ee6ff55,0 0 18px #3ee6ff}}@media (prefers-reduced-motion:reduce){#casa.nomenu .chandle{animation:none}}
#casa.nomenu .chandle .arw{transform:rotate(180deg)}
#casa.nomenu .cv{flex:1 1 auto}
@media (max-aspect-ratio:1/1),(max-width:640px) and (min-height:481px){
 #casa .chandle{left:50%;top:-30px;margin:0 0 0 -40px;width:80px;height:30px!important;min-height:0!important;min-width:0!important;border:2px solid #fff;border-bottom:0;border-radius:14px 14px 0 0;box-shadow:0 -4px 14px #0008,0 0 12px #3ee6ff99}
 #casa .chandle .arw{transform:rotate(90deg)}
 #casa.nomenu .cside{top:auto;bottom:0;left:0;right:0;transform:translateY(100%)}
 #casa.nomenu .chandle .arw{transform:rotate(-90deg)}
}
@media (max-height:480px) and (min-aspect-ratio:1/1){#casa .chandle{height:64px;margin-top:-32px}}

#pmenu .chv{float:right;opacity:.7}
#pmenu .pmlist{display:grid;grid-template-columns:1fr 1fr;gap:4px;max-height:calc(100vh - 150px);overflow-y:auto;scrollbar-width:none}#pmenu .pmlist::-webkit-scrollbar{display:none}#pmenu .pmlist button{min-height:44px;padding:8px 10px;font-size:14px}#pmenu:has(.pmlist){min-width:min(360px,94vw)}@media (max-width:420px){#pmenu .pmlist{grid-template-columns:1fr}}
#pmenu .pmlist button{display:flex;justify-content:space-between;gap:12px}
#pmenu .fx{font-weight:600;opacity:.85;white-space:nowrap}
#pmenu .pmback{margin-top:2px;background:#241837;text-align:center}
#casa .fdc .fe{font-size:34px;display:block;line-height:60px}
.fghost{position:fixed;z-index:99999;pointer-events:none;font-size:44px;transform:translate(-50%,-60%);filter:drop-shadow(0 4px 6px #000a)}
@media (prefers-reduced-motion:reduce){#casa .ab,#casa .chev{animation:none!important;transition:none!important}#casa,#casa .ci,#ui.pgR,#ui.pgL{transition:none;animation:none}#casa .ci:hover{transform:none}}`;
  document.head.appendChild(st);
})();
function pgAnim(dir) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const u = $('ui'); if (!u) return; u.classList.remove('pgR', 'pgL'); void u.offsetWidth; u.classList.add(dir > 0 ? 'pgR' : 'pgL'); setTimeout(() => u.classList.remove('pgR', 'pgL'), 460); }
function pgGo(fn, dir) { fn(); pgAnim(dir || 1); }
let casaToastT = 0;
function casaToast(t) { let e = document.getElementById('ctoast'); if (!e) { e = document.createElement('div'); e.id = 'ctoast'; e.setAttribute('role', 'status'); document.body.appendChild(e); } e.textContent = t; e.classList.add('on'); clearTimeout(casaToastT); casaToastT = setTimeout(() => e.classList.remove('on'), 2800); }

/* ---------- compra (monedas o diamantes) ---------- */
function itemPrev(cv, kind, id, extra) {
  const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height); const g = c.createLinearGradient(0, 0, 0, cv.height); g.addColorStop(0, '#2a1d3a'); g.addColorStop(1, '#3a2a28'); c.fillStyle = g; c.fillRect(0, 0, cv.width, cv.height);
  if (kind === 'hat') { drawPet(c, 'roja', cv.width / 2, cv.height - 14, 1.55, 'happy', 1, { hat: 1 }); return; }
  if (kind === 'pet') { drawPet(c, id, cv.width / 2, cv.height - 14, 1.55, extra || 'happy', 1); return; }
  if (kind === 'food') { drawFood(c, id, cv.width / 2, cv.height / 2 + 6, 1.7, 0); return; }
  const it = IT[id], s = Math.min(1.15, (cv.height - 22) / Math.max(it.h, 30), (cv.width - 16) / Math.max(it.w, 30));
  c.save(); c.translate(cv.width / 2, it.k === 'wall' ? cv.height / 2 : cv.height - 12); c.scale(s, s); drawItem(c, id, 0, 0, { t: 0 }); c.restore();
}
/* ---------- Mi Casa ---------- */
let CASA = null;
function openHome(back, dirIn) {
  if (CASA) return; G.mode = 'title';
  if (!HM.room) { HM.room = CAMP.char === 'p2' ? 'p2' : 'p1'; if (HM.room === 'p2') HM.walls = Object.assign({ '#2d3e4f': 1 }, HM.walls); } else if (HM.room !== CAMP.char) hSwapRoom(CAMP.char === 'p2' ? 'p2' : 'p1');
  const el = document.createElement('div'); el.id = 'casa'; el.className = (dirIn < 0 ? 'pL' : 'pR');
  el.innerHTML = `<div class="cv"><canvas id="ccv" width="960" height="540" role="img" tabindex="0" aria-label="Tu casa. Con un objeto seleccionado, usa las flechas para moverlo, R para girarlo y Supr para devolverlo."></canvas><div class="chud"><span id="chc"></span><span id="chf"></span></div></div>
  <div class="cside"><button class="chandle" id="cmin" aria-expanded="true" aria-label="Ocultar el menú" title="Ocultar el menú"><span class="arw" aria-hidden="true">›</span></button><div class="ctit">Mi Casa</div><div class="rooms" role="group" aria-label="Habitaciones"><button class="cb rm" data-room="p1"></button><button class="cb rm" data-room="p2"></button></div><div class="ctabs" role="group" aria-label="Herramientas de Mi Casa"><div class="tsec cur" data-s="place"><button class="cb th on" data-m="place" aria-expanded="true"><span>🪑 Decorar</span><span class="chev" aria-hidden="true">▾</span></button><div class="tbody"><div class="cp" id="cpn" role="region" aria-label="Opciones de Mi Casa"></div></div></div><div class="tsec" data-s="paint"><button class="cb th" data-m="paint" aria-expanded="false"><span>🎨 Paredes</span><span class="chev" aria-hidden="true">▾</span></button><div class="tbody"></div></div><div class="tsec" data-s="curt"><button class="cb th" data-m="curt" aria-expanded="false"><span>🪟 Cortinas</span><span class="chev" aria-hidden="true">▾</span></button><div class="tbody"></div></div><div class="tsec" data-s="pets"><button class="cb th" data-m="pets" aria-expanded="false"><span>🕷️ Mascotas</span><span class="chev" aria-hidden="true">▾</span></button><div class="tbody"></div></div><div class="tsec" data-s="shop"><button class="cb th" data-m="shop" aria-expanded="false"><span>🛒 Tienda</span><span class="chev" aria-hidden="true">▾</span></button><div class="tbody"></div></div></div><div class="cfoot"><button class="cb back" data-m="back">← Volver al inicio</button></div><span class="sr" id="calive" role="status" aria-live="polite"></span></div>`;
  document.body.appendChild(el);
  const cv = el.querySelector('#ccv'), c = cv.getContext('2d'), panel = el.querySelector('#cpn');
  const S = CASA = { el, cv, c, back, mode: 'pets', selItem: null, selPet: null, drag: null, t: 0, raf: 0, last: performance.now(), pets: [], balls: {}, fx: [], off: 0, closing: false, foodSel: 'croquetas', open: {}, edit: false };
  const announce = t => { const a = el.querySelector('#calive'); if (a) a.textContent = t; };
  const sc = el.querySelector('.ctabs');
  const markDrag = txt => { const v = el.querySelector('.cv'); v.classList.add('dragging'); v.setAttribute('data-drop', txt); };
  const clearDrag = () => { const v = el.querySelector('.cv'); v.classList.remove('dragging'); v.removeAttribute('data-drop'); };
  const ownedPets = () => PETS.filter(p => HM.pets[p.id]);
  function syncPets() { for (const p of ownedPets()) if (!S.pets.find(q => q.id === p.id)) S.pets.push({ id: p.id, x: rnd(120, 840), y: rnd(FLOOR_Y0 + 20, FLOOR_Y1), tx: 0, ty: 0, st: 'idle', tt: rnd(.5, 2), f: 1, sitOn: null, z: 0, eat: 0, eatFood: 'croquetas', full: 0, fullPending: false, seed: Math.random() * 9, hop: 0, inside: false, shy: 0 }); }
  const placedOf = id => HM.placed.filter(p => p.id === id).length, stock = id => (HM.own[id] || 0) - placedOf(id);
  function ballRT(it) { let b = S.balls[it.uid]; if (!b) b = S.balls[it.uid] = { x: it.x, y: it.y, vx: 0, vy: 0, z: 0, vz: 0 }; return b; }
  function bump(txt) { S.fx.push({ x: 480, y: 80, t: 1.6, T: 1.6, txt, c: '#ffe9c8', vy: -10 }); }
  /* Decorar = modo edición (como en Club Penguin): solo ahí se colocan y mueven objetos; fuera de ahí la casa queda fija */
  /* minimizar / maximizar el menú para contemplar la casa */
  function setHide(h) {
    S.hide = !!h; el.classList.toggle('nomenu', S.hide);
    const b = el.querySelector('#cmin'); b.setAttribute('aria-expanded', S.hide ? 'false' : 'true'); b.setAttribute('aria-label', S.hide ? 'Mostrar el menú' : 'Ocultar el menú'); b.title = S.hide ? 'Mostrar el menú' : 'Ocultar el menú';
    el.querySelectorAll('.cside > :not(.chandle)').forEach(n => { if (S.hide) n.setAttribute('inert', ''); else n.removeAttribute('inert'); });
    closePetMenu(); syncEdit(); announce(S.hide ? 'Menú oculto' : 'Menú visible');
    window.dispatchEvent(new Event('resize'));
  }
  el.querySelector('#cmin').onclick = () => setHide(!S.hide);
  function syncEdit() {
    const t = el.querySelector('.tsec[data-s="place"]'), on = S.mode === 'place' && !t.classList.contains('shut') && !S.hide; if (on === S.edit) return; S.edit = on;
    el.querySelector('.cv').classList.toggle('editing', on);
    if (!on) { S.drag = null; clearDrag(); S.selItem = null; }
    announce(on ? 'Decorar: toca u arrastra objetos a la habitación.' : 'La habitación quedó fija.');
  }
  /* panel lateral */
  function setMode(m) {
    S.mode = m; syncEdit();
    el.querySelectorAll('.tsec').forEach(t => { const on = t.dataset.s === m; t.classList.toggle('cur', on); const b = t.querySelector('.th'); b.classList.toggle('on', on); b.setAttribute('aria-expanded', on ? 'true' : 'false'); if (on) t.querySelector('.tbody').appendChild(panel); });
    renderPanel(); announce(({ place: 'Decorar', paint: 'Paredes', curt: 'Cortinas', pets: 'Mascotas', shop: 'Tienda' })[m] || m);
  }
  const CAT_ICO = { Muebles: '🪑', 'Decoración': '🌿', Juguetes: '🧸', Cuidado: '🐾' };
  const accH = (key, title, n, body, def) => { const o = S.open[key] === undefined ? !!def : !!S.open[key]; return `<div class="acc ${o ? 'open' : ''}" data-acc="${key}"><button class="ah" data-ak="${key}" aria-expanded="${o}"><span class="at">${title}</span><span class="an ${n === 0 || n === '0' ? 'z' : ''}">${n}</span><span class="chev" aria-hidden="true">▾</span></button><div class="ab">${body}</div></div>`; };
  function renderPanel() {
    const m = S.mode, cn = CAMP.gear.coins || 0; el.querySelector('#chc').textContent = '🪙 ' + cn + ' · ◆ ' + CAMP.dia; el.querySelector('#chf').textContent = '🍽️ ' + foodTotal() + ' · 🍖 ' + HM.food;
    const keepY = sc.scrollTop, af = document.activeElement;
    const fk = af && af.dataset ? (af.dataset.ak ? 'ak:' + af.dataset.ak : af.dataset.add ? 'add:' + af.dataset.add : af.dataset.pc ? 'pc:' + af.dataset.pc : af.dataset.foodsel ? 'food:' + af.dataset.foodsel : af.id ? '#' + af.id : '') : '';
    let h = '';
    const goShop = (cat, txt) => `<div class="pb"><button class="cb go" data-goshop="${cat}">🛒 ${txt}</button></div>`;
    if (m === 'place') {
      const sel = S.selItem && HM.placed.find(p => p.uid === S.selItem), av = ITEMS.filter(i => stock(i.id) > 0);
      if (sel) h += `<div class="selbox"><b>${IT[sel.id].n}</b><div class="pb"><button class="cb go" id="pf" aria-label="Girar el objeto: ahora está ${ROT_N[itRot(sel)]}">⟳ Girar · ${ROT_N[itRot(sel)]}</button></div><small>Arrástralo fuera de la casa para quitarlo</small></div>`;
      else h += `<div class="hint">${av.length ? '👆 Toca o arrastra un objeto a la habitación.' : ''}${HM.placed.length ? ' Para moverlo, arrástralo; para quitarlo, llévalo fuera de la casa.' : ''}</div>`;
      if (av.length) h += `<div class="cg">${av.map(i => `<button class="ci" data-add="${i.id}" aria-label="Colocar ${i.n}, ${stock(i.id)} sin colocar"><span class="cnt" aria-hidden="true">×${stock(i.id)}</span><canvas width="120" height="80" aria-hidden="true"></canvas><b>${i.n}</b></button>`).join('')}</div>`;
      else h += `<p class="empty">No tienes objetos por colocar.</p>` + goShop('Muebles', 'Ir a la Tienda');
    } else if (m === 'paint') {
      const wo = WALLS.filter(w => HM.walls[w[0]]);
      h += `<div class="hint">🎨 Toca un color para pintar.</div><div class="cg">${wo.map(([col, n]) => `<button class="ci ${HM.wall === col ? 'sel' : ''}" data-wl="${col}" aria-label="Pintar de ${n}${HM.wall === col ? ', en uso' : ''}"><div class="sw" style="background:${col}"></div><b>${n}</b>${HM.wall === col ? '<small>✔ En uso</small>' : ''}</button>`).join('')}</div>`;
      if (wo.length < WALLS.length) h += goShop('Paredes', 'Más colores');
    } else if (m === 'curt') {
      h += `<div class="cprev"><canvas id="cpv" width="300" height="262" aria-label="Vista previa de la ventana con tus cortinas" role="img"></canvas></div><div class="hint">🎨 Color</div><div class="cchips">${CURT_COLS.map(([col, n]) => `<button class="cchip ${HM.curt.col === col ? 'sel' : ''}" data-cc="${col}" style="--cc:${col}" aria-label="Color ${n}${HM.curt.col === col ? ', en uso' : ''}" title="${n}"><span></span><small>${n}</small></button>`).join('')}</div><div class="hint">✨ Diseño</div><div class="cg">${CURT_STY.map(([k, n]) => `<button class="ci cdes ${HM.curt.st === k ? 'sel' : ''}" data-cs="${k}" aria-label="Diseño ${n}${HM.curt.st === k ? ', en uso' : ''}"><canvas width="132" height="104" data-cpv="${k}" aria-hidden="true"></canvas><b>${n}</b>${HM.curt.st === k ? '<small>✔ En uso</small>' : ''}</button>`).join('')}</div>`;
    } else if (m === 'pets') {
      const lst = ownedPets(), bestFood = pid => { const fv = FAV[pid] && FD[FAV[pid]]; return fv && foodStock(fv.id) > 0 ? fv : foodStock('croquetas') > 0 ? FD.croquetas : (FOODS.find(f => foodStock(f.id) > 0) || FD.croquetas); };
      if (!lst.length) h += `<p class="empty">Aún no tienes mascotas.</p>` + goShop('Mascotas', 'Adoptar una mascota');
      else h += `<div class="hint">👆 Toca una mascota, o haz clic derecho sobre ella en la casa, para acariciar, dar de comer o llevar.</div>`;
      for (const pt of lst) {
        const sat = Math.round(petSat(pt.id)), mood = petMood(pt.id), tg = mood === 'happy' ? 'tg-h' : mood === 'sad' ? 'tg-s' : 'tg-a';
        h += `<div class="pc ${S.selPet === pt.id ? 'sel' : ''}" data-pc="${pt.id}" role="button" tabindex="0" aria-label="${escH(petName(pt.id))}, ${MOODN[mood]}, saciedad ${sat}%. Abrir acciones"><div class="ph"><canvas width="128" height="128" data-pv="${pt.id}" aria-hidden="true"></canvas><div><b>${escH(petName(pt.id))}</b> <span class="tag ${tg}">${MOODN[mood]}</span><div class="bar" aria-hidden="true"><i style="width:${sat}%"></i></div></div></div></div>`;
      }
    } else if (m === 'shop') {
      const pr = p => p >= ARC_RATE ? `${p} 🪙 · ${Math.ceil(p / ARC_RATE)} ◆` : `${p} 🪙`, gc = CAMP.gear.coins || 0;
      const cardB = (k, id, name, sub, price, dis, prev) => `<button class="ci shc ${!dis && gc < price && !(price >= ARC_RATE && CAMP.dia >= Math.ceil(price / ARC_RATE)) ? 'poor' : ''}" data-bk="${k}" data-bid="${id}" ${dis ? 'disabled' : ''} aria-label="Comprar ${name}, ${dis ? 'ya lo tienes' : pr(price)}">${prev}<b>${name}</b><small>${sub}</small></button>`;
      const cv0 = k => `<canvas width="120" height="80" data-bp="${k}" aria-hidden="true"></canvas>`;
      const CATS = [['Muebles', '🪑'], ['Decoración', '🌿'], ['Juguetes', '🧸'], ['Aracnopeluche', '🕷️'], ['Monigotes', '🔥'], ['Cuidado', '🐾'], ['Accesorios', '🎅'], ['Comida', '🍎'], ['Paredes', '🎨'], ['Mascotas', '🕷️']];
      const catCards = cat => {
        if (cat === 'Comida') return cardB('croq', 'croquetas', FOOD.n, pr(FOOD.price) + ' · tienes ' + foodStock('croquetas'), FOOD.price, false, cv0('food:croquetas')) + FOODS.filter(f => f.id !== 'croquetas').map(f => cardB('fd', f.id, f.n, pr(f.price) + ' · ' + f.qty + ' uds', f.price, false, cv0('food:' + f.id))).join('');
        if (cat === 'Accesorios') return cardB('hat', 'gorro', 'Gorro navideño', pr(HAT_PRICE) + (HM.hatN ? ' · ×' + HM.hatN : ''), HAT_PRICE, false, cv0('hat:gorro'));
        if (cat === 'Paredes') return WALLS.map(([c, n]) => cardB('wl', c, n, HM.walls[c] ? '✔ Tuyo' : pr(WALL_PRICE), WALL_PRICE, !!HM.walls[c], `<div class="sw" style="background:${c}"></div>`)).join('');
        if (cat === 'Mascotas') return PETS.filter(p => !p.av || HM.pets[p.id]).map(p => cardB('pt', p.id, p.n, HM.pets[p.id] ? '✔ En tu casa' : pr(p.price), p.price, !!HM.pets[p.id], cv0('pet:' + p.id))).join('');
        return ITEMS.filter(i => i.cat === cat).map(i => cardB('it', i.id, i.n, pr(i.price) + (HM.own[i.id] ? ' · ×' + HM.own[i.id] : ''), i.price, false, cv0('it:' + i.id))).join('');
      };
      const catN = cat => cat === 'Accesorios' ? 1 : cat === 'Comida' ? FOODS.length : cat === 'Paredes' ? WALLS.length : cat === 'Mascotas' ? PETS.filter(p => !p.av || HM.pets[p.id]).length : ITEMS.filter(i => i.cat === cat).length;
      if (!CATS.some(c => c[0] === S.shopCat)) S.shopCat = '';
      h += `<div class="wallet" aria-label="Tu dinero">🪙 <b>${gc}</b> · ◆ <b>${CAMP.dia}</b></div>`;
      for (const [k, ic] of CATS) {
        const o = S.shopCat === k;
        h += `<div class="acc ${o ? 'open' : ''}"><button class="ah ahs" data-sc="${k}" aria-expanded="${o}"><span class="at">${ic} ${k}</span><span class="an">${catN(k)}</span><span class="chev">▾</span></button><div class="ab">${o ? `<div class="cg">${catCards(k)}</div>` : ''}</div></div>`;
      }
    }
    panel.innerHTML = h; sc.scrollTop = keepY;
    panel.querySelectorAll('canvas[data-pv]').forEach(cc => { const x = cc.getContext('2d'); x.fillStyle = '#2a1d3a'; x.fillRect(0, 0, 128, 128); drawPet(x, cc.dataset.pv, 64, 112, 2.2, petMood(cc.dataset.pv), 1); });
    panel.querySelectorAll('canvas[data-bp]').forEach(cc => { const [k, id] = cc.dataset.bp.split(':'); try { itemPrev(cc, k, id); } catch (e) { } });
    const buyNow = (name, price, ok) => {
      const g = CAMP.gear, coins = g.coins || 0, dia = Math.ceil(price / ARC_RATE), useC = coins >= price;
      if (!useC && !(price >= ARC_RATE && CAMP.dia >= dia)) { casaToast('Te faltan ' + (price - coins) + ' 🪙 para ' + name); return; }
      const m = document.createElement('div'); m.id = 'cmod';
      m.innerHTML = `<div class="mc" role="alertdialog" aria-modal="true" aria-label="Confirmar compra"><h3>¿Seguro que quieres comprar ${name}?</h3><p style="margin:0 0 6px;color:#b9b0c8;font-size:13px">Se pagará con ${useC ? price + ' 🪙 (te quedan ' + (coins - price) + ')' : dia + ' ◆ (te quedan ' + (CAMP.dia - dia) + ')'}</p><button class="cb ${useC ? '' : 'd'}" id="cyes"><span>Sí, comprar</span><span>${useC ? price + ' 🪙' : dia + ' ◆'}</span></button><button class="cn" id="cno">Cancelar</button></div>`;
      document.body.appendChild(m);
      const close = () => { m.remove(); document.removeEventListener('keydown', esc, true); }, esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
      document.addEventListener('keydown', esc, true);
      m.querySelector('#cno').onclick = close; m.onclick = e => { if (e.target === m) close(); };
      m.querySelector('#cyes').onclick = () => {
        close(); const co = g.coins || 0;
        if (useC && co >= price) g.coins = co - price; else if (!useC && CAMP.dia >= dia) CAMP.dia -= dia; else return;
        SFX.buy && SFX.buy(); campSave(); ok(); hSave(); casaToast('Comprado: ' + name); announce('Comprado ' + name); renderPanel();
      };
      m.querySelector('#cyes').focus();
    };
    panel.querySelectorAll('[data-bk]').forEach(b => b.onclick = () => {
      const k = b.dataset.bk, id = b.dataset.bid;
      if (k === 'it') { const i = IT[id]; buyNow(i.n, i.price, () => { HM.own[id] = (HM.own[id] || 0) + 1; }); }
      else if (k === 'hat') buyNow('Gorro navideño', HAT_PRICE, () => { HM.hatN = (HM.hatN | 0) + 1; casaToast('Ponlo desde el menú de tu mascota 🎅'); });
      else if (k === 'croq') buyNow(FOOD.n, FOOD.price, () => foodAdd('croquetas', FOOD.qty));
      else if (k === 'fd') { const f = FD[id]; buyNow(f.n + ' ×' + f.qty, f.price, () => foodAdd(id, f.qty)); }
      else if (k === 'wl') { if (!HM.walls[id]) buyNow('pared ' + (WALLS.find(w => w[0] === id) || [])[1], WALL_PRICE, () => { HM.walls[id] = 1; HM.wall = id; }); }
      else if (k === 'pt') { const p = PT[id]; if (!HM.pets[id]) buyNow(p.n + ' (mascota)', p.price, () => { petSetSat(id, 75); if (!HM.sel) HM.sel = id; }); }
    });
    panel.querySelectorAll('[data-fdrag]').forEach(b => {
      b.style.touchAction = 'none';
      b.onpointerdown = e => {
        if (b.disabled) return; e.preventDefault();
        const fid = b.dataset.fdrag, f = FD[fid], g = document.createElement('div'); g.className = 'fghost'; g.textContent = f.emoji; el.appendChild(g);
        const mv = ev => { g.style.left = ev.clientX + 'px'; g.style.top = ev.clientY + 'px'; }; mv(e);
        const up = ev => {
          window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); g.remove();
          if (ev.type === 'pointercancel' || !inCanvas(ev)) return;
          const p = pos(ev); let best = null, bd = 1e9; for (const rp of S.pets) { if (rp.inside) continue; const d = Math.hypot(rp.x - p.x, (rp.y - rp.z - 28) - p.y); if (d < 70 && d < bd) { bd = d; best = rp; } }
          if (best) feed(best.id, fid); else casaToast('Suelta la comida sobre una mascota');
        };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      };
      b.onclick = e => { if (e.detail !== 0) return; const lst = ownedPets(); if (lst.length) feed(lst[0].id, b.dataset.fdrag); };
    });
    panel.querySelectorAll('.ci canvas').forEach((cc, i) => { const b = cc.closest('.ci'), id = b.dataset.add || null; if (id) itemPrev(cc, 'it', id); else { const nm = b.querySelector('b').textContent, it = ITEMS.find(x => x.n === nm); if (it) itemPrev(cc, 'it', it.id); } });
    const $q = s => panel.querySelector(s);
    const defY = it => it.k === 'wall' ? 140 : rnd(FLOOR_Y0 + 25, FLOOR_Y1 - 10);
    const placeItem = (id, x, y) => {
      const it = IT[id];
      if (stock(id) < 1 || HM.placed.length >= MAXPLACED) { casaToast('Ya hay demasiados objetos colocados'); return null; }
      const o = { uid: HM.uid++, id, x, y, f: 0 };
      HM.placed.push(o); S.selItem = o.uid; hSave(); return o;
    };
    // Arrastrar desde la lista hasta la habitación: el objeto sigue al puntero y se suelta donde quieras
    panel.querySelectorAll('[data-add]').forEach(b => {
      b.style.touchAction = 'none';
      b.onpointerdown = e => {
        e.preventDefault();
        const id = b.dataset.add, it = IT[id];
        const o = placeItem(id, 480 + rnd(-60, 60), defY(it)); if (!o) return;
        S.drag = { uid: o.uid, dx: 0, dy: 0, fresh: true };
        markDrag('Suelta ' + it.n + ' aquí'); announce('Arrastrando ' + it.n + '. Suelta en la habitación.');
      };
      // Activación por teclado: los clics de ratón tienen detail > 0 y se ignoran
      b.onclick = e => {
        if (e.detail !== 0) return;
        const id = b.dataset.add, it = IT[id], o = placeItem(id, 480, defY(it));
        if (o) { renderPanel(); announce(it.n + ' colocado. Usa las flechas para moverlo.'); }
      };
    });
    const sel = HM.placed.find(p => p.uid === S.selItem);
    if ($q('#pf')) $q('#pf').onclick = () => { if (sel) { rotStep(sel); renderPanel(); announce(IT[sel.id].n + ' ' + ROT_N[sel.r]); } };
    if ($q('#ps')) $q('#ps').onclick = () => { if (sel) { HM.placed = HM.placed.filter(p => p !== sel); S.selItem = null; hSave(); renderPanel(); } };
    if ($q('#pd')) $q('#pd').onclick = () => { S.selItem = null; renderPanel(); };
    if ($q('#pa')) $q('#pa').onclick = () => { HM.placed = []; S.selItem = null; hSave(); renderPanel(); };
    panel.querySelectorAll('.ah:not(.ahs)').forEach(b => b.onclick = () => { const a = b.closest('.acc'), o = !a.classList.contains('open'); S.open[b.dataset.ak] = o; a.classList.toggle('open', o); b.setAttribute('aria-expanded', o ? 'true' : 'false'); });
    panel.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => { S.shopCat = S.shopCat === b.dataset.sc ? '' : b.dataset.sc; renderPanel(); const h = panel.querySelector('[data-sc="' + S.shopCat + '"]'); if (h && h.scrollIntoView) h.scrollIntoView({ block: 'nearest' }); });
    panel.querySelectorAll('[data-goshop]').forEach(b => b.onclick = () => { S.shopCat = b.dataset.goshop; el.querySelectorAll('.tsec').forEach(t => t.classList.remove('shut')); setMode('shop'); });
    panel.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => { if (!sel) return; const [dx, dy] = b.dataset.mv.split(',').map(Number); clampItem(sel, sel.x + dx * 24, sel.y + dy * 24); hSave(); announce(IT[sel.id].n + ' en ' + Math.round(sel.x) + ', ' + Math.round(sel.y)); });
    panel.querySelectorAll('[data-pls]').forEach(b => b.onclick = () => { S.selItem = +b.dataset.pls; renderPanel(); });
    panel.querySelectorAll('[data-cc]').forEach(b => b.onclick = () => { HM.curt.col = b.dataset.cc; hSave(); renderPanel(); });
    if (S.mode === 'curt') drawCurtPrev();
    panel.querySelectorAll('[data-cs]').forEach(b => b.onclick = () => { HM.curt.st = b.dataset.cs; hSave(); renderPanel(); });
    panel.querySelectorAll('[data-wl]').forEach(b => b.onclick = () => { if (HM.walls[b.dataset.wl]) { HM.wall = b.dataset.wl; hSave(); renderPanel(); } });
    panel.querySelectorAll('[data-foodsel]').forEach(b => b.onclick = () => { S.foodSel = b.dataset.foodsel; renderPanel(); });
    panel.querySelectorAll('[data-feed]').forEach(b => b.onclick = () => feed(b.dataset.feed, b.dataset.food || S.foodSel));
    panel.querySelectorAll('[data-pet]').forEach(b => b.onclick = () => caress(b.dataset.pet));
    panel.querySelectorAll('[data-take]').forEach(b => b.onclick = () => take(b.dataset.take));
    panel.querySelectorAll('[data-pc]').forEach(b => { const go = e => { S.selPet = b.dataset.pc; const r = b.getBoundingClientRect(); openPetMenu(b.dataset.pc, r.left + r.width / 2, r.top + r.height * .6, !e.detail); }; b.onclick = go; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go({ detail: 0 }); } }; });
    if (fk) {
      const backFocus = fk.startsWith('ak:') ? panel.querySelector('[data-ak="' + fk.slice(3) + '"]') : fk.startsWith('add:') ? panel.querySelector('[data-add="' + fk.slice(4) + '"]') : fk.startsWith('pc:') ? panel.querySelector('[data-pc="' + fk.slice(3) + '"]') : fk.startsWith('food:') ? panel.querySelector('[data-foodsel="' + fk.slice(5) + '"]') : panel.querySelector(fk);
      if (backFocus && backFocus.focus) { try { backFocus.focus({ preventScroll: true }); } catch (e) { backFocus.focus(); } }
    }
  }
  const rtp = id => S.pets.find(p => p.id === id);
  function say(pt, txt, col) { S.fx.push({ x: pt.x, y: pt.y - 80, t: 1.5, T: 1.5, txt, c: col || '#fff', vy: -26 }); }
  function feed(id, foodId) {
    const rp = rtp(id), pt = PT[id]; if (!rp) return;
    const fid = FD[foodId] ? foodId : (S.foodSel || 'croquetas'), f = FD[fid];
    if (!f) return;
    if (foodStock(fid) < 1) { casaToast('No tienes ' + (f.short || f.n) + '. Cómprala en la Tienda.'); return; }
    const before = petSat(id);
    if (before > 88) { say(rp, 'No tengo hambre', '#ffd77a'); casaToast(petName(id) + ' no tiene hambre'); return; }
    const fav = f.like === id, gain = fid === 'croquetas' ? 45 : fav ? 90 : 35, after = clamp(before + gain, 0, 100);
    foodTake(fid); petSetSat(id, after);
    rp.eat = EAT_T; rp.eatFood = fid; rp.full = 0; rp.fullPending = after >= 85; rp.st = 'idle'; rp.tt = EAT_T + .4; rp.sitOn = null; rp.inside = false;
    const r = petReward(); hSave(); say(rp, (fav ? '¡Favorito! ' : '') + r, fav ? '#ffd9a8' : '#9be59f'); casaToast(petName(id) + (fav ? ' adora ' : ' comió ') + (f.short || f.n) + ' · ' + r); SFX.coin && SFX.coin(); renderPanel();
  }
  function caress(id) {
    const rp = rtp(id), pt = PT[id]; if (!rp) return;
    if (petMood(id) === 'angry') { rp.shy = 1.2; say(rp, '¡Grr! Primero la comida', '#ff9a9a'); casaToast(petName(id) + ' se niega: tiene mucha hambre'); return; }
    for (let k = 0; k < 6; k++) S.fx.push({ x: rp.x + rnd(-14, 14), y: rp.y - 60, t: 1.1, T: 1.1, txt: '♥', c: '#ff7aa8', vy: -40 - rnd(0, 20) }); rp.hop = .5; SFX.coin && SFX.coin();
  }
  function take(id) {
    if (HM.sel === id) { HM.sel = null; hSave(); renderPanel(); return; }
    if (!leashOk()) { casaToast('Necesitas la correa: completa un reto del modo Arcade'); return; }
    if (petMood(id) === 'angry') { const rp = rtp(id); if (rp) { rp.shy = 1.2; say(rp, 'No quiero ir…', '#ff9a9a'); } casaToast(petName(id) + ' se resiste: aliméntala primero'); return; }
    HM.sel = id; hSave(); casaToast(petName(id) + ' irá contigo a la próxima misión'); renderPanel();
  }
  /* menú de la mascota: clic derecho o pulsación larga sobre ella (o tocar su tarjeta) */
  const bestFoodFor = pid => { const fv = FAV[pid] && FD[FAV[pid]]; return fv && foodStock(fv.id) > 0 ? fv : foodStock('croquetas') > 0 ? FD.croquetas : (FOODS.find(f => foodStock(f.id) > 0) || FD.croquetas); };
  function closePetMenu() { const m = document.getElementById('pmenu'); if (m) m.remove(); document.removeEventListener('pointerdown', petMenuOut, true); document.removeEventListener('keydown', petMenuKey, true); }
  function petMenuOut(e) { const m = document.getElementById('pmenu'); if (m && !m.contains(e.target)) closePetMenu(); }
  function petMenuKey(e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); closePetMenu(); } }
  function openPetMenu(id, cx, cy, kbd) {
    closePetMenu(); const pt = PT[id]; if (!pt || !HM.pets[id]) return;
    const taken = HM.sel === id, mood = petMood(id), m = document.createElement('div'); m.id = 'pmenu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Acciones de ' + petName(id));
    const place = () => { const w = m.offsetWidth, h = m.offsetHeight; let top = cy + 10; if (top + h > innerHeight - 72) top = cy - h - 10; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)) + 'px'; m.style.top = Math.max(8, Math.min(innerHeight - h - 72, top)) + 'px'; };
    const dis = c => c ? ' class="dis" aria-disabled="true"' : '';
    const mainMenu = () => {
      m.innerHTML = `<div class="pmh">🕷️ ${escH(petName(id))}</div><button role="menuitem" data-a="pet"${dis(mood === 'angry')}>🤚 Acariciar</button><button role="menuitem" data-a="food">🍽️ Alimento <span class="chv">›</span></button>${id === 'periodico' ? '<button role="menuitem" data-a="burnm">🔥 Quemar monigote <span class="chv">›</span></button>' : ''}<button role="menuitem" data-a="hat"${dis(!HM.hats[id] && (HM.hatN | 0) <= Object.keys(HM.hats).length)}>🎅 ${HM.hats[id] ? 'Quitar gorro' : (HM.hatN | 0) > Object.keys(HM.hats).length ? 'Ponerle gorro' : 'Gorro (cómpralo en Tienda)'}</button><button role="menuitem" data-a="name">✏️ Cambiar nombre</button><button role="menuitem" data-a="take"${dis(!taken && (!leashOk() || mood === 'angry'))}>${taken ? '✔ Irá a misión · quitar' : '🎒 Llevar de misión'}</button>`;
      m.querySelectorAll('button').forEach(b => b.onclick = () => { const a = b.dataset.a; if (a === 'food') { foodMenu(); return; } if (a === 'burnm') { burnMenu(); return; } closePetMenu(); S.selPet = id; if (a === 'hat') { if (HM.hats[id]) delete HM.hats[id]; else HM.hats[id] = 1; hSave(); renderPanel(); casaToast(HM.hats[id] ? '¡Qué lindo gorro! 🎅' : 'Gorro guardado'); } else if (a === 'pet') caress(id); else if (a === 'name') renamePet(id); else take(id); });
      place();
    };
    const burnGo = it => { closePetMenu(); S.selPet = id; const r = AV.mon.burn(it, S, HM); casaToast(r.msg); announce(r.msg); };
    const burnMenu = () => {
      const lst = HM.placed.filter(q => IT[q.id].mon);
      if (!lst.length) { closePetMenu(); casaToast('Primero coloca un monigote en tu casa (Tienda → Monigotes)'); announce('No hay monigotes colocados'); return; }
      if (lst.length === 1) { burnGo(lst[0]); return; }
      m.innerHTML = `<div class="pmh">🔥 ¿Cuál quemar?</div><div class="pmlist">${lst.map(q => `<button role="menuitem" data-u="${q.uid}"><span>${escH(IT[q.id].n.replace('Monigote ', ''))}</span></button>`).join('')}</div><button role="menuitem" data-a="back" class="pmback">← Volver</button>`;
      m.querySelectorAll('button').forEach(b => b.onclick = () => { if (b.dataset.a === 'back') { mainMenu(); m.querySelector('button').focus(); return; } const it = HM.placed.find(q => String(q.uid) === b.dataset.u); if (it) burnGo(it); });
      place(); const fb = m.querySelector('[data-u]'); if (fb) fb.focus();
    };
    const foodMenu = () => {
      const lst = FOODS.slice().sort((a, b) => ((b.like === id) - (a.like === id)) || ((foodStock(b.id) > 0) - (foodStock(a.id) > 0)));
      m.innerHTML = `<div class="pmh">🍽️ Alimento · ${escH(petName(id))}</div><div class="pmlist">${lst.map(f => `<button role="menuitem" data-f="${f.id}"${dis(foodStock(f.id) < 1)}><span>${f.emoji || '🍖'} ${f.short || f.n}</span><span class="fx">${f.like === id ? '⭐ ' : ''}×${foodStock(f.id)}</span></button>`).join('')}</div><button role="menuitem" data-a="back" class="pmback">← Volver</button>`;
      m.querySelectorAll('button').forEach(b => b.onclick = () => { if (b.dataset.a === 'back') { mainMenu(); m.querySelector('button').focus(); return; } closePetMenu(); S.selPet = id; feed(id, b.dataset.f); });
      place(); const fb = m.querySelector('[data-f]'); if (fb) fb.focus();
    };
    mainMenu(); document.body.appendChild(m); place();
    document.addEventListener('pointerdown', petMenuOut, true); document.addEventListener('keydown', petMenuKey, true);
    if (kbd) m.querySelector('button').focus();
  }
  function renamePet(id) {
    closePetMenu(); const old = document.getElementById('cmod'); if (old) old.remove();
    const m = document.createElement('div'); m.id = 'cmod';
    m.innerHTML = `<div class="mc" role="dialog" aria-modal="true" aria-label="Cambiar nombre"><h3>Nombre de tu mascota</h3><input id="pnin" class="pnin" maxlength="14" autocomplete="off" spellcheck="false" aria-label="Nombre (máximo 14 letras)" value="${escH(petName(id))}"><p style="margin:2px 0 8px;color:#b9b0c8;font-size:12px">Aparecerá sobre ella en la casa · máx. 14 letras</p><button class="cb" id="pnok">Guardar</button><button class="cn" id="pncn">Cancelar</button></div>`;
    document.body.appendChild(m);
    const inp = m.querySelector('#pnin'), close = () => { m.remove(); document.removeEventListener('keydown', esc, true); }, esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); ok(); } };
    const ok = () => { const v = inp.value.replace(/[<>]/g, '').trim().slice(0, 14); HM.names = HM.names || {}; if (v && v !== PT[id].n) HM.names[id] = v; else delete HM.names[id]; hSave(); close(); renderPanel(); announce('Nombre guardado: ' + petName(id)); casaToast('✔ Ahora se llama ' + petName(id)); };
    document.addEventListener('keydown', esc, true); m.onclick = e => { if (e.target === m) close(); };
    m.querySelector('#pnok').onclick = ok; m.querySelector('#pncn').onclick = close; inp.focus(); inp.select();
  }
  const petAt = p => { let best = null, bd = 1e9; for (const rp of S.pets) { if (rp.inside) continue; const d = Math.hypot(rp.x - p.x, (rp.y - rp.z - 28) - p.y); if (d < 42 && d < bd) { bd = d; best = rp; } } return best; };
  function openItemMenu(it, cx, cy) {
    closePetMenu(); const d = IT[it.id], m = document.createElement('div'); m.id = 'pmenu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Acciones de ' + d.n);
    const place = () => { const w = m.offsetWidth, h = m.offsetHeight; let top = cy + 10; if (top + h > innerHeight - 72) top = cy - h - 10; m.style.left = Math.max(8, Math.min(innerWidth - w - 8, cx - w / 2)) + 'px'; m.style.top = Math.max(8, Math.min(innerHeight - h - 72, top)) + 'px'; };
    m.innerHTML = `<div class="pmh">${d.n}</div>${d.ball ? '' : '<button role="menuitem" data-a="rot">🔄 Girar</button>'}<button role="menuitem" data-a="put">🗑️ Quitar</button>`;
    document.body.appendChild(m); place();
    m.querySelectorAll('button').forEach(b => b.onclick = () => {
      if (b.dataset.a === 'rot') { S.selItem = it.uid; rotStep(it); renderPanel(); announce(d.n + ' ' + ROT_N[it.r]); return; }
      closePetMenu(); HM.placed = HM.placed.filter(q => q !== it); if (S.selItem === it.uid) S.selItem = null; hSave(); renderPanel(); announce(d.n + ' quitado de la casa'); casaToast(d.n + ' quitado ✔');
    });
    document.addEventListener('pointerdown', petMenuOut, true); document.addEventListener('keydown', petMenuKey, true);
  }
  cv.addEventListener('contextmenu', e => {
    if (!petAt(pos(e))) { const p = pos(e); let hit = null; for (const it of order().reverse()) { const q = bbox(it); if (S.edit && p.x >= q.x0 && p.x <= q.x1 && p.y >= q.y0 && p.y <= q.y1) { hit = it; break; } } if (hit) { e.preventDefault(); S.drag = null; openItemMenu(hit, e.clientX, e.clientY); return; } }
    e.preventDefault(); const b = petAt(pos(e)); if (b) { S.selPet = b.id; openPetMenu(b.id, e.clientX, e.clientY, false); } else closePetMenu();
  });
  const noCtx = e => { if (CASA !== S || S.closing) { document.removeEventListener('contextmenu', noCtx, true); return; } if (e.target && e.target.closest && e.target.closest('#casa,#pmenu,#cmod')) e.preventDefault(); };
  document.addEventListener('contextmenu', noCtx, true);
  let lp = null;
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || S.edit) return; const b = petAt(pos(e)); if (!b) return; const x = e.clientX, y = e.clientY; clearTimeout(lp); lp = setTimeout(() => { lp = null; S.selPet = b.id; openPetMenu(b.id, x, y, false); }, 550); });
  const lpOff = () => { if (lp) { clearTimeout(lp); lp = null; } };
  cv.addEventListener('pointerup', lpOff); cv.addEventListener('pointercancel', lpOff); cv.addEventListener('pointermove', e => { if (lp && e.pointerType !== 'mouse' && e.movementX * e.movementX + e.movementY * e.movementY > 36) lpOff(); });
  /* coordenadas del lienzo */
  const rect = () => cv.getBoundingClientRect();
  const pos = e => { const r = rect(); return { x: (e.clientX - r.left) * 960 / r.width, y: (e.clientY - r.top) * 540 / r.height }; };
  const inCanvas = e => { const r = rect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
  /* animación de giro: muelle con un pequeño rebote */
  S.rot = {};
  function rotSt(it) { return S.rot[it.uid] || (S.rot[it.uid] = { d: itRot(it), v: 0, ra: itRot(it), t: S.t }); }
  function rotStep(it) { const a = rotSt(it); a.ra += 1; it.r = ((Math.round(a.ra) % 4) + 4) % 4; it.f = 0; hSave(); }
  function rotTick(it) {
    const a = rotSt(it), dt = Math.min(.05, Math.max(0, S.t - a.t)); a.t = S.t;
    if (a.d !== a.ra || a.v) {
      a.v += ((a.ra - a.d) * 200 - a.v * 28) * dt; a.d += a.v * dt;
      if (Math.abs(a.ra - a.d) < .003 && Math.abs(a.v) < .03) { a.d = a.ra = a.ra % 4; a.v = 0; if (a.ra < 0) a.d = a.ra += 4; }
    }
    return a;
  }
  /* las almohadas se apoyan encima del sofá o sillón cuando se sueltan sobre él */
  const hostOf = it => { if (it.id !== 'almohadas') return null; let best = null; for (const h of HM.placed) { if (h === it || (h.id !== 'sofa' && h.id !== 'sillon')) continue; const d = IT[h.id]; if (Math.abs(it.x - h.x) < d.w / 2 - 4 && it.y > h.y - 50 && it.y < h.y + 14) best = h; } return best; };
  const hdy = it => { const h = hostOf(it); return h ? (h.y - (IT[h.id].seat - 4)) - it.y : 0; };
  const skey = it => { const d = IT[it.id]; if (d.k === 'rug') return -1e4; if (d.k === 'wall') return -2e4; const h = hostOf(it); return h ? h.y + .5 : it.y; };
  const bbox = it => { const d = IT[it.id], o = hdy(it); return it.k === 'wall' || d.k === 'wall' ? { x0: it.x - d.w / 2, x1: it.x + d.w / 2, y0: it.y - d.h / 2, y1: it.y + d.h / 2 } : { x0: it.x - d.w / 2, x1: it.x + d.w / 2, y0: it.y + o - d.h, y1: it.y + o }; };
  const order = () => HM.placed.slice().sort((a, b) => skey(a) - skey(b));
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return; /* clic derecho/central: solo abre su menú, no mueve ni acaricia ni cambia de tema */
    e.preventDefault(); const p = pos(e);
    if (S.edit) {
      const lst = order().reverse(); let hitIt = null; for (const it of lst) { const b = bbox(it); if (p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1) { hitIt = it; break; } }
      if (hitIt) { S.selItem = hitIt.uid; S.drag = { uid: hitIt.uid, dx: hitIt.x - p.x, dy: hitIt.y - p.y, lift: e.pointerType === 'touch' || e.pointerType === 'pen' ? 46 : 0 }; markDrag('Suelta aquí · o fuera de la casa para guardar'); announce('Moviendo ' + IT[hitIt.id].n + ' con el ratón'); try { cv.setPointerCapture(e.pointerId); } catch (x) { } renderPanel(); } else { S.selItem = null; renderPanel(); }
      return;
    }
    let best = null, bd = 1e9; for (const rp of S.pets) { if (rp.inside) continue; const d = Math.hypot(rp.x - p.x, (rp.y - rp.z - 28) - p.y); if (d < 38 && d < bd) { bd = d; best = rp; } }
    if (best) { S.selPet = best.id; if (S.mode !== 'pets') setMode('pets'); else renderPanel(); caress(best.id); const pc = panel.querySelector('.pc.sel'); if (pc) pc.scrollIntoView({ block: 'nearest' }); }
  });
  // Colocación libre: cualquier objeto puede ir a cualquier punto de la habitación
  const clampItem = (it, x, y) => {
    const d = IT[it.id], wall = d.k === 'wall';
    it.x = clamp(x, d.w / 2, 960 - d.w / 2);
    it.y = wall ? clamp(y, d.h / 2, 540 - d.h / 2) : clamp(y, Math.min(d.h, 540), 540);
    if (d.ball) { const b = ballRT(it); b.x = it.x; b.y = it.y; b.vx = b.vy = 0; }
  };
  /* flechas finas para colocar con precisión sin que el dedo tape el objeto (solo pantallas táctiles) */
  const nud = document.createElement('div'); nud.className = 'cnudge'; nud.setAttribute('role', 'group'); nud.setAttribute('aria-label', 'Mover el objeto con precisión');
  nud.innerHTML = '<span></span><button data-n="u" aria-label="Subir">↑</button><span></span><button data-n="l" aria-label="Izquierda">←</button><button data-n="d" aria-label="Bajar">↓</button><button data-n="r" aria-label="Derecha">→</button><span></span><span></span><span></span><button class="cn-m" data-n="m" aria-pressed="false">Movimiento fino: NO</button>';
  el.querySelector('.cv').appendChild(nud);
  const coarse = () => document.body.classList.contains('touch') || (window.matchMedia && matchMedia('(pointer:coarse)').matches);
  let nFine = false, nRep = 0, nTm = 0;
  const nStep = d => { const it = HM.placed.find(q => q.uid === S.selItem); if (!it) return; const s = nFine ? 2 : 12; clampItem(it, it.x + (d === 'l' ? -s : d === 'r' ? s : 0), it.y + (d === 'u' ? -s : d === 'd' ? s : 0)); hSave(); };
  const nStop = () => { clearTimeout(nTm); clearInterval(nRep); nTm = nRep = 0; };
  nud.addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; e.preventDefault(); const d = b.dataset.n;
    if (d === 'm') { nFine = !nFine; b.classList.toggle('on', nFine); b.setAttribute('aria-pressed', nFine); b.textContent = 'Movimiento fino: ' + (nFine ? 'SÍ' : 'NO'); return; }
    nStep(d); nStop(); nTm = setTimeout(() => { nRep = setInterval(() => nStep(d), 70); }, 350); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) nud.addEventListener(ev, nStop);
  const nudgeSync = () => { const on = coarse() && S.edit && S.selItem != null && !S.drag && HM.placed.some(q => q.uid === S.selItem); const v = on ? 'grid' : 'none'; if (nud.style.display !== v) nud.style.display = v; if (!on) nStop(); };
  const onDragMove = e => {
    if (!S.drag) return;
    if (S.drag.fresh && !inCanvas(e)) return;
    const it = HM.placed.find(q => q.uid === S.drag.uid); if (!it) return;
    const p = pos(e); if (inCanvas(e)) S.drag.moved = true; clampItem(it, p.x + S.drag.dx, p.y + S.drag.dy - (S.drag.lift && S.drag.moved ? S.drag.lift : 0));
  };
  const endDrag = e => {
    if (!S.drag) return;
    const d = S.drag, it = HM.placed.find(q => q.uid === d.uid), out = e && e.type === 'pointerup' && typeof e.clientX === 'number' && !inCanvas(e) && (!d.fresh || d.moved);
    S.drag = null; clearDrag();
    if (it && out) { HM.placed = HM.placed.filter(q => q !== it); if (S.selItem === it.uid) S.selItem = null; hSave(); renderPanel(); announce(IT[it.id].n + ' quitado de la casa'); casaToast(IT[it.id].n + ' quitado ✔'); return; }
    hSave(); renderPanel(); if (it) announce(IT[it.id].n + ' colocado en ' + Math.round(it.x) + ', ' + Math.round(it.y));
  };
  window.addEventListener('pointermove', onDragMove); window.addEventListener('pointerup', endDrag); window.addEventListener('pointercancel', endDrag);
  /* comportamiento vivo de las mascotas */
  function pickGoal(rp) {
    const mood = petMood(rp.id), seats = HM.placed.filter(i => IT[i.id].seat && !S.pets.some(q => q !== rp && q.sitOn === i.uid)), balls = HM.placed.filter(i => IT[i.id].ball), homes = HM.placed.filter(i => IT[i.id].home && !S.pets.some(q => q !== rp && q.sitOn === i.uid));
    const r = Math.random();
    if (mood === 'angry') { rp.st = r < .5 ? 'stomp' : 'walk'; rp.tt = rnd(1.2, 2.4); if (rp.st === 'walk') { rp.tx = clamp(rp.x + rnd(-80, 80), 40, 920); rp.ty = clamp(rp.y + rnd(-25, 25), FLOOR_Y0 + 15, FLOOR_Y1); } return; }
    if (homes.length && r < .16) { const h = homes[0]; rp.st = 'tohome'; rp.sitOn = h.uid; rp.tx = h.x; rp.ty = h.y + 2; return; }
    if (seats.length && r < .5) { const s = seats[(Math.random() * seats.length) | 0]; rp.st = 'toseat'; rp.sitOn = s.uid; rp.tx = s.x; rp.ty = s.y + 1; return; }
    if (balls.length && mood === 'happy' && r < .85) { rp.st = 'toball'; rp.ballUid = balls[(Math.random() * balls.length) | 0].uid; return; }
    rp.st = 'walk'; rp.tx = rnd(60, 900); rp.ty = rnd(FLOOR_Y0 + 15, FLOOR_Y1); rp.tt = rnd(3, 6);
  }
  function update(dt) {
    S.t += dt; syncPets(); nudgeSync(); if (typeof AV !== 'undefined' && AV.mon) AV.mon.tick(S, dt, HM);
    { const W = S.wx || (S.wx = { w: 0, tg: 0, next: 25 + Math.random() * 40, fl: 0 }); if (S.t > W.next) { W.tg = W.tg ? 0 : (Math.random() < .3 ? 1 : 0); W.next = S.t + (W.tg ? 40 + Math.random() * 45 : 50 + Math.random() * 100); } W.w += (W.tg - W.w) * Math.min(1, dt * .35); W.fl = Math.max(0, W.fl - dt * 1.6); if (W.w > .7 && Math.random() < dt * .07) W.fl = .55; }
    for (const it of HM.placed) {
      const d = IT[it.id]; if (!d.ball) continue; const b = ballRT(it); if (S.drag) continue; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= Math.pow(.35, dt); b.vy *= Math.pow(.35, dt); b.vz -= 520 * dt; b.z = Math.max(0, b.z + b.vz * dt); if (b.z === 0 && b.vz < 0) b.vz = Math.abs(b.vz) > 60 ? -b.vz * .5 : 0;
      const hw = d.w / 2;
      if (b.x < hw) { b.x = hw; b.vx = Math.abs(b.vx); } if (b.x > 960 - hw) { b.x = 960 - hw; b.vx = -Math.abs(b.vx); }
      if (b.y < FLOOR_Y0 + 10) { b.y = FLOOR_Y0 + 10; b.vy = Math.abs(b.vy); } if (b.y > FLOOR_Y1) { b.y = FLOOR_Y1; b.vy = -Math.abs(b.vy); } if (b.vx * b.vx + b.vy * b.vy < 9 && !b.z) b.vx = b.vy = 0; it.x = b.x; it.y = b.y;
    }
    for (const rp of S.pets) {
      const mood = petMood(rp.id), sp = mood === 'happy' ? 70 : mood === 'sad' ? 38 : 85;
      rp.tt -= dt;
      const eatWas = rp.eat; rp.eat = Math.max(0, rp.eat - dt);
      if (eatWas > 0 && rp.eat === 0 && rp.fullPending) {
        rp.fullPending = false; rp.full = 1.5;
        for (let k = 0; k < 6; k++) S.fx.push({ x: rp.x + rnd(-18, 18), y: rp.y - 64, t: 1.2 + rnd(0, .35), T: 1.55, txt: '♥', c: '#ff7aa8', vy: -34 - rnd(0, 22) });
        say(rp, '¡Saciada! ♥', '#ff7aa8'); casaToast(petName(rp.id) + ' quedó saciada ♥'); SFX.buy && SFX.buy();
      }
      rp.full = Math.max(0, rp.full - dt); rp.hop = Math.max(0, rp.hop - dt); rp.shy = Math.max(0, rp.shy - dt);
      const sit = HM.placed.find(i => i.uid === rp.sitOn), seatH = sit ? IT[sit.id].seat || 0 : 0;
      if (rp.eat > 0) continue;
      if (rp.st === 'idle') { rp.z = 0; if (rp.tt <= 0) pickGoal(rp); continue; }
      if (rp.st === 'stomp') { if (rp.tt <= 0) pickGoal(rp); continue; }
      if (rp.st === 'sit' || rp.st === 'sleep') { if (!sit) { rp.st = 'idle'; rp.sitOn = null; rp.inside = false; rp.z = 0; continue; } rp.x = sit.x; rp.y = sit.y + 1; rp.z = rp.st === 'sit' ? seatH : 0; if (mood === 'angry' || rp.tt <= 0) { rp.st = 'idle'; rp.sitOn = null; rp.inside = false; rp.tt = rnd(1, 2.5); rp.z = 0; } continue; }
      let tx = rp.tx, ty = rp.ty;
      if (rp.st === 'toball') { const it = HM.placed.find(i => i.uid === rp.ballUid); if (!it) { rp.st = 'idle'; continue; } const b = ballRT(it); tx = b.x - (b.x > rp.x ? 22 : -22); ty = b.y; }
      if ((rp.st === 'toseat' || rp.st === 'tohome') && !sit) { rp.st = 'idle'; rp.sitOn = null; continue; }
      const dx = tx - rp.x, dy = ty - rp.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 2) rp.f = dx > 0 ? 1 : -1;
      if (d > 6) { const k = Math.min(1, sp * dt / d); rp.x += dx * k; rp.y += dy * k; }
      if (rp.st === 'toball') { const it = HM.placed.find(i => i.uid === rp.ballUid), b = it && ballRT(it); if (b && Math.hypot(b.x - rp.x, (b.y - rp.y)) < 34) { const dir = b.x >= rp.x ? 1 : -1; b.vx = dir * rnd(150, 260); b.vy = rnd(-70, 70); b.vz = rnd(140, 220); rp.hop = .35; rp.kicks = (rp.kicks || 0) + 1; if (rp.kicks > 5 + rnd(0, 4)) { rp.kicks = 0; rp.st = 'idle'; rp.tt = rnd(1, 3); } } }
      else if (d <= 6) { if (rp.st === 'walk') { rp.st = 'idle'; rp.tt = rnd(.8, 3); } else if (rp.st === 'toseat') { rp.st = 'sit'; rp.tt = rnd(5, 10); } else if (rp.st === 'tohome') { rp.st = 'sleep'; rp.inside = true; rp.tt = rnd(5, 9); } }
      if (rp.st === 'walk' && rp.tt <= 0) { rp.st = 'idle'; rp.tt = rnd(.5, 2); }
    }
    for (let i = S.fx.length - 1; i >= 0; i--) { const f = S.fx[i]; f.t -= dt; f.y += f.vy * dt; if (f.t <= 0) S.fx.splice(i, 1); }
    if (Math.floor(S.t * 2) !== S.sec) { S.sec = Math.floor(S.t * 2); if (S.mode === 'pets' && !S.drag && S.sec % 10 === 0) { const keep = S.selPet; renderPanel(); S.selPet = keep; } }
  }
  /* escena */
  /* ventana: ciclo amanecer → día → tarde → noche (≈7 min por día, empieza a la hora real) y lluvia ocasional con relámpagos */
  const SKY_K = [[0, [12, 18, 50], [40, 30, 80]], [5, [16, 22, 60], [58, 40, 98]], [6.5, [90, 70, 140], [255, 150, 100]], [8, [90, 160, 230], [255, 214, 160]], [10, [70, 160, 240], [190, 230, 255]], [15, [70, 160, 240], [190, 230, 255]], [17.5, [110, 140, 210], [255, 190, 120]], [19, [140, 70, 120], [255, 120, 80]], [20.5, [30, 30, 80], [80, 50, 110]], [24, [12, 18, 50], [40, 30, 80]]];
  const mixC = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], rgbS = (a, al) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al === undefined ? 1 : al})`;
  function skyAt(h) { let i = 0; while (i < SKY_K.length - 2 && h >= SKY_K[i + 1][0]) i++; const A = SKY_K[i], B = SKY_K[i + 1], k = ctC01((h - A[0]) / (B[0] - A[0])); return [mixC(A[1], B[1], k), mixC(A[2], B[2], k)]; }
  function curtain(side, col, st, t, c) {
    const L = side < 0, x0 = L ? -8 : 168, xe = L ? 34 : 126, xb = L ? 30 : 130, W = Math.abs(xe - x0);
    c.save(); c.beginPath(); c.moveTo(x0, -6); c.lineTo(xe, -6); c.quadraticCurveTo(L ? 14 : 146, 70, xb, 150);
    if (st === 'volados') { const n = 4, a0 = xb, a1 = x0, w = (a1 - a0) / n; for (let i = 0; i < n; i++) c.quadraticCurveTo(a0 + w * (i + .5), 164, a0 + w * (i + 1), 150); } else c.lineTo(x0, 150); c.closePath();
    const g = c.createLinearGradient(Math.min(x0, xe), 0, Math.max(x0, xe), 0); g.addColorStop(0, hShade(col, L ? -.1 : .06)); g.addColorStop(1, hShade(col, L ? .06 : -.1)); c.fillStyle = g; c.fill(); c.clip();
    c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 2; for (let i = 1; i < 4; i++) { const fx = x0 + (xe - x0) * i / 4; c.beginPath(); c.moveTo(fx, -6); c.quadraticCurveTo(fx + (L ? -6 : 6), 70, fx + (xb - xe) * i / 4, 160); c.stroke(); }
    const pat = hShade(col, hShade(col, 0) === col && col.toLowerCase() > '#a0a0a0' ? -.3 : .35), mx = (x0 + xe) / 2;
    if (st === 'rayas') { c.strokeStyle = pat; c.lineWidth = 4; for (let y = 6; y < 160; y += 16) { c.beginPath(); c.moveTo(x0 - 4, y); c.lineTo(xe + 8, y + 2); c.stroke(); } }
    else if (st === 'lunares') { c.fillStyle = pat; for (let y = 8, r = 0; y < 160; y += 22, r++) for (let x = Math.min(x0, xe) + 8 + (r % 2) * 9; x < Math.max(x0, xe); x += 18) { c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); } }
    else if (st === 'tela') { c.strokeStyle = pat; c.lineWidth = 1.2; const ox = L ? x0 : x0, oy = -6; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 10 + (L ? 0 : Math.PI * .4); c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(L ? a : Math.PI - a) * 130, oy + Math.sin(a) * 130); c.stroke(); } for (let r = 22; r < 130; r += 22) { c.beginPath(); for (let k = 0; k <= 5; k++) { const a = k * Math.PI / 10 + (L ? 0 : Math.PI * .4), px = ox + Math.cos(L ? a : Math.PI - a) * r, py = oy + Math.sin(a) * r; k ? c.lineTo(px, py) : c.moveTo(px, py); } c.stroke(); } }
    else if (st === 'estrellas') { c.fillStyle = pat; for (const [dx, dy] of [[.3, 20], [.7, 44], [.35, 76], [.65, 104], [.4, 134]]) { const px = x0 + (xe - x0) * dx, tw = 3.2 + Math.sin(t * 2 + dy) * .6; c.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? tw * .45 : tw, a = -Math.PI / 2 + k * Math.PI / 5; c.lineTo(px + Math.cos(a) * r, dy + Math.sin(a) * r); } c.fill(); } }
    c.restore();
  }
  function drawWindow(t) {
    const W = S.wx || { w: 0, fl: 0 }, base = (new Date().getHours() * 60 + new Date().getMinutes()) / 1440, h = ((base + t / 420) % 1) * 24, rw = W.w, ck = HM.curt || { col: '#7a2d4a', st: 'liso' };
    let [top, bot] = skyAt(h); const lt = (top[0] + top[1] + top[2]) / 3, lb = (bot[0] + bot[1] + bot[2]) / 3; top = mixC(top, [lt * .85 + 20, lt * .85 + 24, lt * .85 + 34], .6 * rw); bot = mixC(bot, [lb * .85 + 20, lb * .85 + 24, lb * .85 + 34], .6 * rw);
    c.save(); c.translate(720, 60); rrect(c, -4, -4, 168, 148, 8, '#2a1c38');
    c.save(); c.beginPath(); c.rect(0, 0, 160, 140); c.clip();
    const sg = c.createLinearGradient(0, 0, 0, 140); sg.addColorStop(0, rgbS(top)); sg.addColorStop(1, rgbS(bot)); c.fillStyle = sg; c.fillRect(0, 0, 160, 140);
    const night = h < 5.5 || h > 20.5 ? 1 : h > 19 ? (h - 19) / 1.5 : h < 7 ? 1 - (h - 5.5) / 1.5 : 0;
    if (night > 0) { c.fillStyle = '#fff'; for (let k = 0; k < 11; k++) { c.globalAlpha = night * (1 - rw) * (.35 + .5 * Math.abs(Math.sin(t * .8 + k))); c.fillRect((k * 53) % 150 + 4, (k * 37) % 90 + 6, 2, 2); } c.globalAlpha = 1; }
    if (h >= 6 && h <= 18.7) { const u = (h - 6) / 12.7, sx = 12 + 136 * u, sy = 118 - 92 * Math.sin(Math.PI * u), low = 1 - Math.sin(Math.PI * u), sc = mixC([255, 244, 190], [255, 150, 70], low * .9), gl = c.createRadialGradient(sx, sy, 3, sx, sy, 38); gl.addColorStop(0, rgbS(sc, .7 * (1 - rw * .8))); gl.addColorStop(1, rgbS(sc, 0)); c.fillStyle = gl; c.fillRect(sx - 40, sy - 40, 80, 80); circ(c, sx, sy, 11, rgbS(sc, 1 - rw * .7)); }
    else { const mh = h < 12 ? h + 24 : h, u = ctC01((mh - 18.5) / 12), mx = 12 + 136 * u, my = 118 - 88 * Math.sin(Math.PI * u); c.globalAlpha = 1 - rw * .75; circ(c, mx, my, 14, '#ffeec0'); circ(c, mx + 6, my - 4, 12.5, rgbS(mixC(top, bot, .3))); c.globalAlpha = 1; }
    const cb = mixC(mixC(bot, [255, 255, 255], .55), [96, 102, 116], rw * .85); for (let k = 0; k < 4; k++) { const cx = ((k * 70 + t * (4 + k)) % 230) - 40, cy = 24 + k * 22; c.fillStyle = rgbS(cb, .3 + .55 * rw + (k === 0 ? .1 : 0)); c.beginPath(); c.ellipse(cx, cy, 24, 7 + rw * 3, 0, 0, 7); c.ellipse(cx + 14, cy - 5, 15, 7 + rw * 3, 0, 0, 7); c.fill(); }
    if (rw > .04) {
      c.strokeStyle = `rgba(190,215,255,${.55 * rw})`; c.lineWidth = 1.2; c.beginPath(); for (let k = 0; k < 50; k++) { const y = ((t * 300 + k * 47) % 170) - 15, x = (k * 31.7) % 170 - 8 + y * .1; c.moveTo(x, y); c.lineTo(x - 1.6, y + 9); } c.stroke();
      c.fillStyle = `rgba(210,230,255,${.45 * rw})`; for (let k = 0; k < 9; k++) { const dx = (k * 41 + 12) % 150, dy = ((k * 29 + t * (2 + k % 3) * 1.6) % 150); c.beginPath(); c.ellipse(dx, dy, 1.8, 2.6, 0, 0, 7); c.fill(); }
    }
    if (W.fl > 0) { c.fillStyle = `rgba(235,240,255,${W.fl})`; c.fillRect(0, 0, 160, 140); }
    c.restore();
    c.fillStyle = '#2a1c38'; c.fillRect(78, 0, 4, 140); c.fillRect(0, 68, 160, 4);
    if (rw > .5) { c.fillStyle = 'rgba(60,70,90,.12)'; }
    c.fillStyle = '#4a3a3a'; c.fillRect(-14, -12, 188, 5); circ(c, -14, -9, 4, '#7a5a3a'); circ(c, 174, -9, 4, '#7a5a3a');
    curtain(-1, ck.col, ck.st, t, c); curtain(1, ck.col, ck.st, t, c); c.restore();
  }
  /* vista previa de la ventana con cortinas (menú Cortinas) */
  function curtPreview(cv, col, st, t) {
    const g = cv.getContext('2d'), k = Math.min(cv.width / 188, cv.height / 168); g.clearRect(0, 0, cv.width, cv.height); g.save(); g.translate((cv.width - 188 * k) / 2 + 14 * k, (cv.height - 168 * k) / 2 + 12 * k); g.scale(k, k);
    const sg = g.createLinearGradient(0, 0, 0, 140); sg.addColorStop(0, '#5aa8ea'); sg.addColorStop(1, '#cfeaff'); rrect(g, -4, -4, 168, 148, 8, '#2a1c38'); g.fillStyle = sg; g.fillRect(0, 0, 160, 140); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(40, 40, 22, 7, 0, 0, 7); g.ellipse(112, 30, 18, 6, 0, 0, 7); g.fill(); circ(g, 118, 56, 12, '#fff2b0');
    g.fillStyle = '#2a1c38'; g.fillRect(78, 0, 4, 140); g.fillRect(0, 68, 160, 4); g.fillStyle = '#4a3a3a'; g.fillRect(-14, -12, 188, 5); circ(g, -14, -9, 4, '#7a5a3a'); circ(g, 174, -9, 4, '#7a5a3a');
    curtain(-1, col, st, t, g); curtain(1, col, st, t, g); g.restore();
  }
  function drawCurtPrev() { const m = panel.querySelector('#cpv'); if (m) curtPreview(m, HM.curt.col, HM.curt.st, S.t); panel.querySelectorAll('canvas[data-cpv]').forEach(cv => curtPreview(cv, HM.curt.col, cv.dataset.cpv, 0)); }
  function drawRoom(t) {
    const wc = HM.wall, g = c.createLinearGradient(0, 0, 0, 370); g.addColorStop(0, hShade(wc, -.2)); g.addColorStop(1, wc); c.fillStyle = g; c.fillRect(0, 0, 960, 372);
    c.fillStyle = hShade(wc, -.22); c.fillRect(0, 300, 960, 72); c.fillStyle = hShade(wc, -.35); c.fillRect(0, 298, 960, 4);
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2; for (let x = 60; x < 960; x += 120) { c.beginPath(); c.moveTo(x, 306); c.lineTo(x, 368); c.stroke(); }
    c.fillStyle = hShade(wc, -.5); c.fillRect(0, 366, 960, 10);
    const fg = c.createLinearGradient(0, 376, 0, 540); fg.addColorStop(0, '#5a3d2c'); fg.addColorStop(1, '#3a261d'); c.fillStyle = fg; c.fillRect(0, 376, 960, 164);
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1.5; for (let y = 400; y < 540; y += 26) { c.beginPath(); c.moveTo(0, y); c.lineTo(960, y); c.stroke(); } for (let r = 0; r < 6; r++) for (let x = (r % 2) * 80 + 20; x < 960; x += 160) { c.beginPath(); c.moveTo(x, 376 + r * 26); c.lineTo(x - 10, 402 + r * 26); c.stroke(); }
    drawWindow(t);
    // telaraña de la esquina y arañita colgante
    c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1; for (let k = 0; k < 5; k++) { const a = k * Math.PI / 8; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 130, Math.sin(a) * 130); c.stroke(); } for (let r = 30; r <= 120; r += 30) { c.beginPath(); for (let k = 0; k <= 4; k++) { const a = k * Math.PI / 8; c.lineTo(Math.cos(a) * r, Math.sin(a) * r + (k % 2 ? 4 : 0)); } c.stroke(); }
    const hy = 52 + Math.sin(t * 1.2) * 10; c.strokeStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(210, 0); c.lineTo(210, hy); c.stroke(); circ(c, 210, hy + 5, 6, '#1b1224'); c.strokeStyle = '#1b1224'; c.lineWidth = 1.2; for (const d of [-1, 1]) for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(210, hy + 5); c.lineTo(210 + d * (9 + k * 2), hy + 1 + k * 4); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,.7)'; circ(c, 208, hy + 4, 1.5, '#fff'); circ(c, 212, hy + 4, 1.5, '#fff');
    const v = c.createRadialGradient(480, 280, 200, 480, 280, 640); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = v; c.fillRect(0, 0, 960, 540);
  }
  function drawAll() {
    c.setTransform(cv.width / 960, 0, 0, cv.width / 960, 0, 0);
    drawRoom(S.t); c.save(); c.font = '700 15px Chakra Petch,sans-serif'; c.textAlign = 'left'; c.fillStyle = 'rgba(255,255,255,.75)'; c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 4; c.fillText('🛏️ Habitación de ' + CHARS[HM.room || 'p1'].n, 16, 530); c.restore();
    const items = order().map(it => ({ y: skey(it), it }));
    const dyn = []; for (const rp of S.pets) if (!rp.inside) dyn.push({ y: rp.y + (rp.sitOn ? 2 : 0), pet: rp });
    const all = items.concat(dyn).sort((a, b) => a.y - b.y);
    for (const o of all) {
      if (o.it) {
        const it = o.it, d = IT[it.id]; let x = it.x, y = it.y + hdy(it), z = 0; const ra = rotTick(it), ks = rotKs(ra.d, it.id), bbR = q => { const m = (q.x0 + q.x1) / 2, h = (q.x1 - q.x0) / 2 * ks; return { x0: m - h, x1: m + h, y0: q.y0, y1: q.y1 }; };
        if (d.ball) { const b = ballRT(it); x = b.x; y = b.y; z = b.z; c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(x, y, d.ball, d.ball * .35, 0, 0, 7); c.fill(); }
        if (S.edit && S.selItem !== it.uid) { const bb = bbR(bbox(it)); c.save(); c.strokeStyle = 'rgba(255,176,96,.55)'; c.lineWidth = 1.5; c.setLineDash([4, 5]); c.strokeRect(bb.x0 - 3, bb.y0 - 3, bb.x1 - bb.x0 + 6, bb.y1 - bb.y0 + 6); c.restore(); }
        if (S.edit && S.selItem === it.uid && coarse()) { c.save(); c.strokeStyle = 'rgba(255,176,96,.75)'; c.lineWidth = 1; c.setLineDash([3, 4]); c.beginPath(); c.moveTo(it.x - 70, it.y); c.lineTo(it.x + 70, it.y); c.moveTo(it.x, it.y - 18); c.lineTo(it.x, it.y + 18); c.stroke(); c.restore(); }
        if (S.edit && S.selItem === it.uid) { const bb = bbR(bbox(it)); c.save(); c.strokeStyle = '#ffb060'; c.lineWidth = 2; c.setLineDash([6, 4]); c.lineDashOffset = -S.t * 20; c.strokeRect(bb.x0 - 4, bb.y0 - 4, bb.x1 - bb.x0 + 8, bb.y1 - bb.y0 + 8); c.restore(); }
        if (d.k !== 'wall' && d.k !== 'rug' && !d.ball) { c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(x, y, d.w * .5 * ks, 7, 0, 0, 7); c.fill(); }
        if (typeof AV !== 'undefined' && AV.mon) AV.mon.cur = it.uid;
        { const dist = Math.min(1, Math.abs(ra.ra - ra.d)), hop = dist > .004 && d.k !== 'rug' ? Math.sin(Math.PI * (1 - dist)) * 6 : 0; drawItemRot(c, it.id, x, y - z - hop, { ang: ra.d, t: S.t }); }
        if (typeof AV !== 'undefined' && AV.mon) AV.mon.cur = null;
        if (d.home && S.pets.some(p => p.sitOn === it.uid && p.inside)) { c.fillStyle = '#cfe0ff'; c.font = 'bold 14px sans-serif'; c.fillText('z', x + 20, y - 74 - Math.sin(S.t * 2) * 3); c.font = 'bold 10px sans-serif'; c.fillText('z', x + 32, y - 86 - Math.sin(S.t * 2 + 1) * 3); }
      } else {
        const rp = o.pet, mood = petMood(rp.id), walking = ['walk', 'toseat', 'tohome', 'toball'].includes(rp.st) && !rp.sitOn || (rp.st !== 'sit' && rp.st !== 'idle' && rp.st !== 'stomp' && rp.st !== 'sleep');
        const hop = rp.hop > 0 ? Math.abs(Math.sin(rp.hop * 12)) * 12 : 0, stomp = rp.st === 'stomp' ? Math.abs(Math.sin(S.t * 12)) * 5 : 0;
        const shake = rp.shy > 0 ? Math.sin(S.t * 50) * 3 : 0;
        drawPet(c, rp.id, rp.x + shake, rp.y - rp.z - hop - stomp * 0, 1.0, mood, S.t, { walk: walking, sit: rp.st === 'sit', f: rp.f, eat: rp.eat > 0, seed: rp.seed });
        if (rp.eat > 0) {
          const biteK = 1 - rp.eat / EAT_T, bite = Math.max(.35, 1 - biteK * .55) * (1 + Math.sin(S.t * 12) * .06), fed = FD[rp.eatFood] || FD.croquetas;
          drawFood(c, fed.id, rp.x + rp.f * 22, rp.y - 37 + Math.sin(S.t * 10) * 2, .9 * bite, S.t);
          if (biteK > .35 && Math.sin(S.t * 18) > .72) circ(c, rp.x + rp.f * (18 + rnd(-3, 3)), rp.y - 30, 1.6, fed.col);
        }
        if (rp.full > 0) { const k = 1 - rp.full / 1.5; drawHeart(c, rp.x, rp.y - 86 - k * 18, 1.1 + Math.sin(k * Math.PI) * .35, Math.min(1, rp.full * 1.8)); }
        if (S.selPet === rp.id) { c.strokeStyle = '#ffb060'; c.lineWidth = 2; c.beginPath(); c.ellipse(rp.x, rp.y - rp.z, 28, 8, 0, 0, 7); c.stroke(); }
        if (mood === 'angry' && rp.st === 'stomp') { c.fillStyle = 'rgba(255,255,255,.5)'; c.font = 'bold 12px sans-serif'; c.fillText('¡grr!', rp.x - 14, rp.y - rp.z - 68); }
      }
    }
    for (const rp of S.pets) {
      if (rp.inside) continue;
      const nm = petName(rp.id), x = rp.x, y = rp.y - rp.z - 100; c.save(); c.font = 'bold 13px "Chakra Petch",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const w = Math.max(34, c.measureText(nm).width + 20); rrect(c, x - w / 2, y - 12, w, 24, 12, 'rgba(18,12,26,.86)', S.selPet === rp.id ? '#ffb060' : '#7a5fa0'); c.fillStyle = '#fff'; c.fillText(nm, x, y + 1); c.restore();
    }
    for (const f of S.fx) { c.globalAlpha = Math.min(1, f.t / f.T * 1.5); c.fillStyle = f.c; c.strokeStyle = '#0008'; c.lineWidth = 3; c.font = 'bold 15px "Chakra Petch",sans-serif'; c.textAlign = 'center'; c.strokeText(f.txt, f.x, f.y); c.fillText(f.txt, f.x, f.y); } c.globalAlpha = 1; c.textAlign = 'left';
    if (!S.pets.length) { c.fillStyle = 'rgba(18,12,26,.78)'; rrect(c, 250, 230, 460, 56, 12, 'rgba(18,12,26,.78)'); c.fillStyle = '#ffe9c8'; c.font = 'bold 16px "Chakra Petch",sans-serif'; c.textAlign = 'center'; c.fillText('Tu casa está muy tranquila… compra una mascota en la Tienda', 480, 264); c.textAlign = 'left'; }
  }
  const cvBox = cv.parentNode;
  function fitCv() { const row = getComputedStyle(el).flexDirection === 'row'; let w = '', h = ''; if (row) { const cw = cvBox.clientWidth, ch = cvBox.clientHeight, k = Math.min(cw / 960, ch / 540); if (k > 0) { w = Math.floor(960 * k) + 'px'; h = Math.floor(540 * k) + 'px'; } } if (cv.style.width !== w) { cv.style.width = w; cv.style.height = h; cv.style.maxWidth = row ? 'none' : ''; cv.style.maxHeight = row ? 'none' : ''; } }
  /* lienzo nítido (ppp reales, máx. 1920 px) y la página nunca se desplaza: scrollIntoView podía correr toda la casa y dejarla cortada */
  function crisp() { const w = cv.clientWidth; if (!w) return; const t = Math.max(960, Math.min(1920, Math.round(w * Math.min(window.devicePixelRatio || 1, 2)))); if (Math.abs(t - cv.width) > 48) { cv.width = t; cv.height = Math.round(t * 9 / 16); } }
  function noScroll() { if (el.scrollLeft || el.scrollTop) { el.scrollLeft = 0; el.scrollTop = 0; } const se = document.scrollingElement; if (se && (se.scrollLeft || se.scrollTop)) { se.scrollLeft = 0; se.scrollTop = 0; } const cb = cvBox; if (cb.scrollLeft || cb.scrollTop) { cb.scrollLeft = 0; cb.scrollTop = 0; } }
  function loop(ts) { if (S.closing || CASA !== S) return; fitCv(); crisp(); noScroll(); const dt = Math.min(.05, (ts - S.last) / 1000); S.last = ts; update(dt); drawAll(); S.raf = requestAnimationFrame(loop); }
  /* navegación con animación de página */
  function leave(dirOut, cb) {
    if (S.closing) return; S.closing = true; closePetMenu(); cancelAnimationFrame(S.raf); hSave(); const fast = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.classList.remove('in'); el.classList.add(dirOut > 0 ? 'oR' : 'oL'); window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('pointermove', onDragMove); window.removeEventListener('pointerup', endDrag); window.removeEventListener('pointercancel', endDrag);
    setTimeout(() => { el.remove(); if (CASA === S) CASA = null; cb(); }, fast ? 0 : 420);
  }
  S.leave = leave;
  const onKey = e => {
    const k = e.key, tag = (e.target && e.target.tagName) || '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
    if (k === 'Escape' && (document.getElementById('pmenu') || document.getElementById('cmod'))) return;
    const sel = S.edit && S.selItem && HM.placed.find(p => p.uid === S.selItem);
    if (k === 'Escape') {
      e.stopPropagation();
      if (sel) { e.preventDefault(); S.selItem = null; renderPanel(); announce('Selección cancelada'); return; }
      leave(1, () => back()); return;
    }
    if (!sel || S.drag || (e.target && e.target.closest && e.target.closest('.th'))) return;
    const step = e.shiftKey ? 1 : 12;
    let dx = 0, dy = 0;
    if (k === 'ArrowLeft') dx = -step; else if (k === 'ArrowRight') dx = step; else if (k === 'ArrowUp') dy = -step; else if (k === 'ArrowDown') dy = step;
    if (dx || dy) { e.preventDefault(); e.stopPropagation(); clampItem(sel, sel.x + dx, sel.y + dy); hSave(); announce(IT[sel.id].n + ' en ' + Math.round(sel.x) + ', ' + Math.round(sel.y)); return; }
    if (k === 'r' || k === 'R') { e.preventDefault(); e.stopPropagation(); rotStep(sel); renderPanel(); announce(IT[sel.id].n + ' ' + ROT_N[sel.r]); return; }
    if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); e.stopPropagation(); HM.placed = HM.placed.filter(p => p !== sel); S.selItem = null; hSave(); renderPanel(); announce('Objeto devuelto al inventario'); }
  };
  window.addEventListener('keydown', onKey, true);
  el.querySelector('.ctabs').addEventListener('keydown', e => {
    const tabs = [...el.querySelectorAll('.ctabs .th')], i = tabs.indexOf(document.activeElement); if (i < 0) return;
    let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = tabs.length - 1;
    if (j >= 0) { e.preventDefault(); tabs[j].focus(); }
  });
  el.querySelectorAll('.ctabs .cb, .cfoot .back').forEach(b => b.onclick = () => {
    const m = b.dataset.m; if (m === 'back') { leave(1, () => back()); return; }
    if (m === S.mode) { const t = b.closest('.tsec'), sh = !t.classList.contains('shut'); t.classList.toggle('shut', sh); b.setAttribute('aria-expanded', sh ? 'false' : 'true'); syncEdit(); return; }
    el.querySelectorAll('.tsec').forEach(t => t.classList.remove('shut'));
    setMode(m);
    const t = b.closest('.tsec'); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' });
  });
  const roomBtns = () => el.querySelectorAll('.rm').forEach(b => { const k = b.dataset.room, on = HM.room === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.innerHTML = '<canvas width="72" height="72" aria-hidden="true" style="width:34px;height:34px;background:none;border-radius:50%;margin-right:8px"></canvas>' + ROOM_N[k]; roomIcon(b.firstChild, k); b.title = 'Habitación de ' + CHARS[k].n; });
  el.querySelectorAll('.rm').forEach(b => b.onclick = () => {
    const k = b.dataset.room; if (k === HM.room) return; closePetMenu(); S.pets.length = 0; S.balls = {}; S.selItem = null; S.selPet = null; S.drag = null; S.fx = [];
    hSwapRoom(k); syncPets(); roomBtns(); S.edit = false; setMode(ownedPets().length ? 'pets' : 'place'); announce('Habitación de ' + CHARS[k].n); casaToast('Habitación de ' + CHARS[k].n);
  });
  roomBtns();
  syncPets(); S.mode = ownedPets().length ? 'pets' : 'place'; S.edit = false; setMode(S.mode);
  requestAnimationFrame(() => requestAnimationFrame(() => { el.className = 'in'; el.id = 'casa'; }));
  S.raf = requestAnimationFrame(loop);
}

/* ---------- mascota en misión: compañera + habilidades ---------- */
const PM = { pet: null, kills: 0, hpBonus: 0, used: false, cd: {}, x: 0, y: 0, sh: 0, t: performance.now() };
function petBoard() {
  PM.pet = null; PM.kills = 0; PM.hpBonus = 0; PM.used = false; PM.cd = { c: 4, n: 5 }; PM.sh = 0; PM.rw = false;
  const id = HM.sel; if (!id || !HM.pets[id] || !CAMP.on || !leashOk()) return;
  const pt = PT[id];
  if (petMood(id) === 'angry') { setTimeout(() => showMsg(petName(id) + ' se niega a ir: ¡dale de comer en Mi Casa!', 3.2), 900); return; }
  PM.pet = id; PM.x = P.x - 30; PM.y = P.y + P.h; petSetSat(id, petSat(id) - 12); hSave();
  setTimeout(() => showMsg(petName(id) + ' te acompaña: ' + pt.ab, 3), 900);
}
function petOn() { return !!(PM.pet && CAMP.on && P && G.mode !== 'title'); }
function petReward2() { if (!PM.pet || PM.rw) return; PM.rw = true; const r = petReward(); casaToast(petName(PM.pet) + ' te trae un regalo: ' + r); }
(function petHooks() {
  const _cs = campStart; campStart = function (id) { _cs.apply(this, arguments); petBoard(); };
  const _as = arcStart; arcStart = function (zi) { _as.apply(this, arguments); petBoard(); };
  const _cpe = cProjEffect;
  cProjEffect = function (p) {
    if (petOn()) {
      const id = PM.pet;
      if (id === 'negra' && p.k === 'fire') { floatText(P.x, P.y - 30, 'llama débil', '#ffb060'); _cpe(Object.assign({}, p, { mul: (p.mul || 1) * .3 })); P.burn = Math.min(P.burn || 0, .8); return; }
      if (id === 'verde' && p.k === 'acid') { floatText(P.x, P.y - 30, '¡antídoto!', '#9be59f'); SFX.hit && SFX.hit(); return; }
      if (id === 'plomo' && (p.k === 'stone' || p.k === 'rock')) { floatText(P.x, P.y - 30, 'desviada', '#c0c5d0'); SFX.hit && SFX.hit(); return; }
    }
    _cpe(p);
  };
  const _dr = cDrops; cDrops = function (e) {
    _dr(e);
    if (!petOn()) return;
    if (PM.pet === 'roja') { PM.kills++; P.hp = Math.min(P.maxhp, P.hp + 3); floatText(P.x, P.y - 40, '+3', '#ff93a0'); if (PM.kills % 8 === 0 && PM.hpBonus < 25) { PM.hpBonus += 5; P.maxhp += 5; P.hp += 5; floatText(P.x, P.y - 54, 'vida máx. +5', '#ff93a0'); } }
    else if (PM.pet === 'celeste' && P.armorOn) { P.shield = Math.min(armMax(), P.shield + 4); floatText(P.x, P.y - 40, 'armadura +4', '#8ac4ff'); }
  };
  const _cd = cDie; cDie = function () {
    if (petOn() && PM.pet === 'blanca' && !PM.used && !(C && C.s && C.s.dive)) { PM.used = true; P.hp = Math.max(1, Math.round(P.maxhp / 2)); P.inv = 3; P.stuck = 0; P.stuckWeb = null; G.flash = .6; floatText(P.x, P.y - 50, '¡Nube te revive!', '#fff6c0'); showMsg('¡Nube te dio una segunda oportunidad!', 2.6); SFX.buy && SFX.buy(); return; }
    _cd();
  };
  const _sg = cSaveGear; cSaveGear = function () { if (PM.hpBonus) { P.maxhp -= PM.hpBonus; P.hp = Math.min(P.hp, P.maxhp); PM.hpBonus = 0; } return _sg.apply(this, arguments); };
  const _le = cLevelEnd; cLevelEnd = function () { const was = petOn(); _le.apply(this, arguments); if (was) { petReward2(); } };
  const _ae = arcEnd; arcEnd = function (won) { const had = CAMP.arc && CAMP.arc.clear ? Object.keys(CAMP.arc.clear).length : 0, was = petOn(); _ae.apply(this, arguments); const now = CAMP.arc && CAMP.arc.clear ? Object.keys(CAMP.arc.clear).length : 0; if (won && was) petReward2(); if (!had && now) setTimeout(() => casaToast('¡Conseguiste la correa! Ya puedes llevar una mascota a las misiones'), 900); };
})();
function petWorld() {
  const now = performance.now(), dt = Math.min(.05, (now - PM.t) / 1000); PM.t = now;
  if (!petOn() || G.mode !== 'play' || inTut()) return;
  const id = PM.pet, f = P.face || 1, tx = P.x + 14 - f * 38, ty = P.y + P.h;
  PM.x += (tx - PM.x) * Math.min(1, dt * 5); PM.y += (ty - PM.y) * Math.min(1, dt * 7); const moving = Math.abs(tx - PM.x) > 4;
  if (id === 'rosada') { for (const e of G.enemies) if (e.hp > 0 && e.type !== 'kidnap' && Math.abs(e.x - P.x) < 240) e.slowT = Math.max(e.slowT || 0, .3); }
  if (id === 'cafe') { PM.cd.c -= dt; if (PM.cd.c <= 0) { const lst = G.enemies.filter(e => e.hp > 0 && e.type !== 'kidnap' && Math.abs(e.x - P.x) < 460).sort((a, b) => Math.abs(a.x - P.x) - Math.abs(b.x - P.x)).slice(0, 2); if (lst.length) { for (const e of lst) { e.slowT = Math.max(e.slowT || 0, 2.2); e.cd = (e.cd || 0) + 1.3; floatText(e.x, e.y - 14, '¿?', '#ffd9a8'); } PM.cd.c = 7; } else PM.cd.c = 1; } }
  if (id === 'naranja') { PM.cd.n -= dt; if (PM.cd.n <= 0) { let bi = -1, bd = 520; G.webs.forEach((w, i) => { const d = Math.abs(w.x - P.x); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) { floatText(G.webs[bi].x, G.webs[bi].y - 10, 'telaraña quemada', '#ffb060'); cWebBreak(bi); PM.cd.n = 9; } else PM.cd.n = 1.5; } }
  if (id === 'azul') { if (P.shieldT > 7.6 && !PM.sh) { PM.sh = 1; P.shieldT = 14; floatText(P.x, P.y - 54, 'escudo largo', '#98b4ff'); } if (P.shieldT <= 0) PM.sh = 0; }
  // dibujo de la compañera junto al jugador
  ctx.save(); if (id === 'rosada') { ctx.strokeStyle = 'rgba(255,150,200,.22)'; ctx.lineWidth = 2; ctx.setLineDash([6, 8]); ctx.beginPath(); ctx.arc(sx(P.x + 14), P.y + 26, 150, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  const hop = moving ? 0 : Math.abs(Math.sin(now / 300)) * 1.5;
  drawPet(ctx, id, sx(PM.x), PM.y - hop, .62, petMood(id), now / 1000, { walk: moving, f: f });
  ctx.restore();
}

/* ===== Reintento tras perder las 3 vidas: vuelves a empezar con el equipo con el que entraste al nivel ===== */
function gearClone(g) { try { return JSON.parse(JSON.stringify(g)); } catch (e) { return g; } }
function retryTopUp() { // todo lo básico al máximo: vida, energía, armadura completa y suministros mínimos
  if (!P || !CAMP.on) return;
  P.hp = P.maxhp; P.energy = 500; P.inv = Math.max(P.inv || 0, 1.5); P.poison = P.burn = P.blind = P.petri = P.terror = 0;
  if (P.armorOn) P.shield = Math.max(P.shield || 0, armMax());
  if (!P.stripped) { P.ammo = Math.max(P.ammo, 50); P.torch = Math.max(P.torch, 3); P.rocks = Math.max(P.rocks, 20); }
}
(function retryHooks() {
  const _cs = campStart;
  campStart = function (id) {
    const retry = !!G.retryArmor;
    if (!retry) { const o = lvOwner(id); if (o && CAMP.char !== o) CAMP.char = o; CAMP.snap = { lvl: id, gear: gearClone(CAMP.gear) }; } // foto del equipo al entrar al nivel (ya con el personaje del nivel)
    _cs.apply(this, arguments);
    if (retry) retryTopUp();
  };
  const _cd = cDie;
  cDie = function () {
    const k0 = C && C.k, dive = !!(C && C.s && C.s.dive); _cd.apply(this, arguments);
    if (G.lives <= 0 && CAMP.on && k0 !== 'arcade' && !dive && CAMP.snap && CAMP.snap.lvl === CAMP.lvl) { CAMP.gear = gearClone(CAMP.snap.gear); campSave(); } // sin vidas: se deshace lo guardado en el intento fallido
  };
})();
/* ===== Aviso de habilidad al empezar los niveles de hielo y arena (una vez por personaje) ===== */
(function skillTip() {
  const IDS = { hielo0: 'p1', hielo: 'p1', desierto0: 'p2', desierto: 'p2' };
  const TIP = {
    p1: { ico: '💥', n: 'El Guerrero Ofensivo', t: 'Golpe fuerte', d: 'Pulsa <b>ATACAR dos veces seguidas</b> (J / Z): el Guerrero salta y se estrella contra el suelo con un golpe en área que daña y empuja a los enemigos cercanos.', x: 'No planea: cae rápido y pega fuerte.' },
    p2: { ico: '☂️', n: 'El Explorador Ágil', t: 'Paraguas planeador', d: 'En el aire haz un <b>doble salto</b> y <b>mantén SALTAR</b> (W / Espacio): abres el paraguas, planeas con calma y bloqueas proyectiles ligeros que vengan de frente.', x: 'No tiene golpe fuerte: ataca con el golpe normal.' }
  };
  const _cs = campStart;
  campStart = function (id) {
    _cs.apply(this, arguments);
    try {
      const ch = IDS[id], go = $('go1'); if (!ch || !go || !CAMP.on) return;
      const key = 'skill_' + ch; if (CAMP.seen && CAMP.seen[key]) return;
      const orig = go.onclick, t = TIP[ch];
      go.onclick = function () {
        CAMP.seen = CAMP.seen || {}; CAMP.seen[key] = true; campSave();
        openPanel(`<h2>${t.ico} ${t.t}</h2><p style="color:var(--fire);font-size:12px;letter-spacing:.1em;text-transform:uppercase">${t.n} · habilidad especial</p><p>${t.d}</p><p><small>${t.x}</small></p><div class="row"><button class="btn go" id="skok">¡Entendido!</button></div>`);
        $('skok').onclick = () => { orig.call(go); };
      };
    } catch (e) { }
  };
})();
/* ===== Antesala de la Cueva: nivel previo al nivel 1 (sin jefes, recorrido continuo) ===== */
(function preCave() {
  const _tf = tutFinish;
  tutFinish = function (skip) {
    if (CAMP.done.cueva || CAMP.done.cueva0) return _tf.apply(this, arguments);
    tutMarkDone(); G.tut = null; try { tutSync(); } catch (e) { } $('tutobj').classList.remove('on'); closePanel(); campLaunch('cueva0');
  };
  const _ng = newGame;
  newGame = function () {
    if (!CAMP.done.cueva && !CAMP.done.cueva0 && tutIsDone()) { campLaunch('cueva0'); return; }
    _ng.apply(this, arguments);
  };
  const _le = cLevelEnd;
  cLevelEnd = function () {
    if (CAMP.lvl !== 'cueva0') return _le.apply(this, arguments);
    G.mode = 'result'; hideMsg(); $('bossrow').style.display = 'none'; CAMP.done.cueva0 = true; cSaveGear(true); campSave();
    openPanel(`<h2>Nivel completado</h2><p>Antesala de la Cueva</p>
    <table class="res"><tr><td>Tiempo</td><td>${fmtS(G.time)}</td></tr><tr><td>Daño recibido</td><td>${G.dmg}</td></tr><tr><td>Monedas</td><td>${P.coins}</td></tr><tr><td>Dificultad</td><td>${D.label}</td></tr></table>
    <p>Llegas a la entrada de la guarida de la Reina.</p><div class="row"><button class="btn go" id="lv">Entrar a La Cueva de la Reina</button></div>`);
    $('lv').onclick = () => { closePanel(); campLaunch('cueva'); };
  };
})();
/* ===== Desafío final: versión reforzada de The One Guy, sin marcar la campaña ===== */
(function challengeMode() {
  const _cle = cLevelEnd;
  cLevelEnd = function () {
    if (!CAMP.challenge) return _cle.apply(this, arguments);
    G.mode = 'result'; hideMsg(); $('bossrow').style.display = 'none';
    try { const k = 'cueva_ch_best', b = JSON.parse(Store.get(k) || 'null'); if (!b || G.time < b.t) Store.set(k, JSON.stringify({ t: G.time, d: G.dmg, diff: diffKey })); } catch (e) { }
    openPanel(`<h2>¡Desafío superado!</h2><p>The One Guy ha caído con su armadura reforzada.</p>
      <table class="res"><tr><td>Tiempo</td><td>${fmtS(G.time)}</td></tr><tr><td>Daño recibido</td><td>${Math.round(G.dmg)}</td></tr><tr><td>Dificultad</td><td>${D.label}</td></tr></table>
      <div class="row"><button class="btn go" id="chm">Menú principal</button><button class="btn" id="chr">Repetir desafío</button></div>`);
    $('chm').onclick = () => { closePanel(); CAMP.challenge = false; openTitle(); };
    $('chr').onclick = () => { closePanel(); challengeStart(); };
  };
})();
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('#pad,#top,.k')) e.preventDefault(); });
document.addEventListener('gesturestart', e => e.preventDefault()); // iOS: sin zoom por pellizco
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { try { if (G.mode === 'play') togglePause(); } catch (e) { } try { if (AC && AC.suspend) AC.suspend(); } catch (e) { } try { for (const k in held) held[k] = false; } catch (e) { } }
  else { try { if (AC && AC.resume && !muted) AC.resume(); } catch (e) { } }
});
loadCave(false); openTitle(); requestAnimationFrame(frame);
window.__G = G; window.__dbg = { cHurt, BOSS, cDmgEnemy, openAlbum, die, LVL, cDie, mk(t, x) { __G.enemies.push(cMkEnemy(t, x)); }, get C() { return C; }, CAMP, campStart, cNext, cStage, cMakeBoss, cDmgBoss, cGrant, openTree, cLevelEnd, get P() { return P; }, get Q() { return Q; }, startBoss, spawnQueen, dmgQueen };

(function () {
  const st = document.createElement('style'); st.id = 'uiPolish2'; st.textContent = `
#top{gap:8px}
body.touch #top button{min-height:40px;padding:8px 14px;font-size:12px}
html body .panel .row{gap:10px}
html body .panel .row:last-of-type{padding-top:10px;box-shadow:0 -12px 12px -6px rgba(14,11,22,.96)}
html body.touch .panel .row .btn,html body.touch .mkt .btn,html body .panel .row .btn{min-height:40px}
@media (max-width:480px),(max-height:420px){html body .panel .row{gap:8px}html body .panel .row .btn{min-height:38px;padding:8px 12px}}
html body #padL,html body #padR{gap:8px}
#casa .ctabs button,#casa .cside button{min-height:40px}
#casa .ctabs{gap:8px}
html body .mkt{padding-bottom:64px}
`; document.head.appendChild(st);
})();

/* ===== La cinemática de la trama va al INICIO de la aventura (antes del tutorial / Antesala), no antes de la cueva ===== */
(function introFirst() {
  const _ng = newGame;
  newGame = function () {
    const fresh = !CAMP.done.cueva0 && !CAMP.done.cueva && !G.noIntro;
    if (fresh) {
      CAMP.on = false; document.body.classList.remove('camp', 'board'); D = DIFF[diffKey];
      G.dmg = 0; G.time = 0; G.diamonds = 0; G.armor = false; G.shield0 = 0; G.lives = 3; G.shopIn = false; G.final = null; G.fx = [];
      loadCave(false); closePanel(); G.tut = null; G.mode = 'cine'; G.ct = 0; G.intro = 1; $('bossrow').style.display = 'none'; return;
    }
    G.intro = 0; _ng.apply(this, arguments); G.tut = null;
    if (G.mode === 'cine') startPlay(); /* ya viste la trama al empezar: directo a la cueva */
  };
  const _cl = campLaunch;
  campLaunch = function (id) { if (id !== 'cueva') return _cl.apply(this, arguments); G.noIntro = 1; try { return _cl.apply(this, arguments); } finally { G.noIntro = 0; } };
  const _sp = startPlay;
  startPlay = function () {
    if (G.intro) { G.intro = 0; if (tutIsDone()) { campLaunch('cueva0'); return; } tutBegin(); }
    return _sp.apply(this, arguments);
  };
})();
