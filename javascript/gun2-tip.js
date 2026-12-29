
/* ===== Aviso al obtener la segunda pistola (hielo o piedra): cómo cambiar de arma. Solo la primera vez ===== */
(function gun2Tip() {
  const is2 = w => w === 'ice' || w === 'stone';
  let had = true;                                    // ya tenía la segunda pistola al empezar el nivel → no se avisa
  const _cs = campStart;
  campStart = function (id) {
    try { had = !!(CAMP.gear && CAMP.gear.weapons.some(is2)); if (had) { CAMP.seen = CAMP.seen || {}; CAMP.seen.gun2 = true; } } catch (e) { }
    return _cs.apply(this, arguments);
  };
  const INFO = {
    ice: { ico: '❄️', n: 'Pistola de hielo', d: 'Gasta 2 balas por disparo y es más lenta que la de fuego, pero congela y frena a las arañas.' },
    stone: { ico: '🪨', n: 'Pistola de piedra', d: 'Es algo más lenta que la de fuego, pero cada disparo pega más fuerte.' }
  };
  function show(w) {
    const t = INFO[w], prev = G.mode; G.mode = 'intro'; try { releaseKeys(); } catch (e) { }
    openPanel(`<h2>${t.ico} ¡Nueva arma: ${t.n}!</h2><p>Ahora llevas <b>dos pistolas</b>: la de fuego y la de ${w === 'ice' ? 'hielo' : 'piedra'}. ${t.d}</p>
      <p style="text-align:left"><b>Cómo cambiar de pistola:</b></p>
      <p style="text-align:left;margin:2px 0">⌨️ Teclado: pulsa <b>R</b></p>
      <p style="text-align:left;margin:2px 0">🖱️ Ratón: gira la <b>rueda</b></p>
      <p style="text-align:left;margin:2px 0">📱 Pantalla táctil: botón <b>Cambiar arma</b></p>
      <p><small>El arma activa aparece arriba, en el recuadro «Arma». También puedes elegir con cuál empiezas cada nivel en <b>Equipamiento</b>.</small></p>
      <div class="row"><button class="btn go" id="g2ok">¡Entendido!</button></div>`);
    $('g2ok').onclick = () => { closePanel(); G.mode = prev === 'intro' ? 'play' : (prev || 'play'); try { releaseKeys(); } catch (e) { } };
  }
  const _us = cUpdStage;
  cUpdStage = function (dt) {
    _us.apply(this, arguments);
    try {
      if (!CAMP.on || G.mode !== 'play' || !P || P.stripped || had) return;
      CAMP.seen = CAMP.seen || {}; if (CAMP.seen.gun2) return;
      const w = (P.weapons || []).find(is2); if (!w) return;
      CAMP.seen.gun2 = true; had = true; campSave(); show(w);
    } catch (e) { }
  };
})();
