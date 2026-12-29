
'use strict';
/* =====================================================================
   LA LLEGADA DEL AÑO VIEJO · Aracnopedia: arañas periódico y jefes del evento
   Se añaden al Almanaque con los datos reales del juego (vida, daño, habilidades y debilidades salen de BOSS/BINFO/ETYPE).
   Se desbloquean al verlas por primera vez en el evento (albTrack las marca solas).
   ===================================================================== */
(function () {
  const W = 'Evento Año Viejo (Arcade)', fire = 'Solo el fuego le hace daño de verdad (pistola de fuego, lava o Espada de Fuego).';
  const add = a => { if (!ALB.some(x => x.id === a.id)) ALB.push(a); };
  add({ id: 'paper', n: 'Araña Periódico', sub: 'Araña de titulares y cola', where: W, hp: ETYPE.paper.hp, dmg: ETYPE.paper.dmg, spd: 'Veloz', col: '#e9dfc0', col2: '#2a2418',
    ab: ['Muerde y salta sobre ti', 'Cae del techo por un hilo de seda', 'Llega en manada por el frente', 'Raptan arañas para engrosar el séquito del Año Viejo'], wk: fire + ' Arde muy bien: es de papel.' });
  add({ id: 'paperw', n: 'Araña Látigo', sub: 'Periódico enrollado en látigo', where: W, hp: ETYPE.paperw.hp, dmg: ETYPE.paperw.dmg, spd: 'Media', col: '#d8cc9e', col2: '#2a2418',
    ab: ['Su látigo de papel enrollado se levanta y brilla antes de golpear', 'El látigo rompe-escudos desactiva tu escudo y tus runas', 'Marca la zona del golpe en el suelo'], wk: 'Salta el látigo cuando se levante y quémala con fuego antes de que golpee.' });
  const names = { a: 'Malos Deseos', b: 'Promesas Incumplidas', c: 'Deseos' }, rom = { 1: '', 2: ' II', 3: ' III' }, subs = { a: 'Jefe 1 · invoca arañas', b: 'Jefe 2 · se regenera', c: 'Jefe 3 · escudo y rayos' };
  const cols = { a: ['#d8d0b8', '#4a3a2c'], b: ['#bfe0a8', '#2c4a2c'], c: ['#ecc860', '#5a2a7a'] };
  for (let L = 1; L <= 3; L++) for (const k of ['a', 'b', 'c']) { const key = 'av' + L + k;
    add({ id: key, key, n: names[k] + rom[L], sub: subs[k] + ' · Nivel ' + ['I', 'II', 'III'][L - 1], where: W, spd: 'Media', col: cols[k][0], col2: cols[k][1], big: 1, boss: 1 }); }
  add({ id: 'avviejo', key: 'avviejo', n: 'El Año Viejo', sub: 'Jefe final del evento', where: W + ' · tras los 3 niveles', spd: 'Media', col: '#d6c9a2', col2: '#3a1c10', big: 1, boss: 1 });
})();

