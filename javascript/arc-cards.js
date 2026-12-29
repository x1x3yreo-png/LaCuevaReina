
/* ===== Arcade estilo YouTube: miniatura del nivel + título + descripción ===== */
(function arcCards() {
  const st = document.createElement('style'); st.textContent = `
.ytg{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px 14px;margin:8px 0 6px;text-align:left}
.ytc{all:unset;box-sizing:border-box;display:block;cursor:pointer;border-radius:12px;transition:transform .15s ease}
.ytc:hover:not([disabled]),.ytc:focus-visible{transform:translateY(-3px)}
.ytc:focus-visible .ytt{outline:2px solid #ffb060;outline-offset:2px}
.ytt{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#1a1426;box-shadow:0 2px 10px rgba(0,0,0,.5)}
.ytt canvas{width:100%;height:100%;display:block}
.ytc:hover:not([disabled]) .ytt{box-shadow:0 6px 18px rgba(0,0,0,.65),0 0 0 1px rgba(255,176,96,.55)}
.ytb{position:absolute;right:6px;bottom:6px;background:rgba(0,0,0,.78);color:#fff;font:700 12px 'Chakra Petch',sans-serif;padding:2px 7px;border-radius:5px}
.ytk{position:absolute;left:6px;top:6px;background:#2f8f4a;color:#fff;font:700 11px 'Chakra Petch',sans-serif;padding:2px 7px;border-radius:5px}
.ytn{position:absolute;left:6px;top:6px;background:#d8283a;color:#fff;font:700 11px 'Chakra Petch',sans-serif;padding:2px 7px;border-radius:5px;letter-spacing:.05em}
.ytp{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:30px;background:rgba(5,3,10,.55);opacity:0;transition:opacity .15s}
.ytc:hover:not([disabled]) .ytp{opacity:1}
.ytm{padding:8px 2px 0}.ytm b{display:block;color:#f3ecdc;font-size:15px;line-height:1.25;font-weight:700}
.ytm span{display:block;color:#a9a1bd;font-size:12.5px;line-height:1.4;margin-top:3px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ytm i{display:block;color:#7f7794;font-size:11.5px;font-style:normal;margin-top:3px}
.ytc[disabled]{cursor:not-allowed;opacity:.62}.ytc[disabled] canvas{filter:grayscale(1) brightness(.55)}.ytc[disabled] .ytp{opacity:1;background:rgba(5,3,10,.35)}
.yth{text-align:left;margin:16px 0 0;color:#ffb060;font-size:15px}.yth small{color:#9a93ab;font-weight:400}`;
  document.head.appendChild(st);

  const rr = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const EYE = { ice: '#9fe0ff', tundra: '#bfe8ff', sand: '#ffb04a', forest: '#9aff6a', lava: '#ff6a2a', city: '#ff3a5a', cave: '#ff5a5a' };
  const poly = (c, p) => { c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](q[0], q[1])); c.closePath(); };
  function spiderAt(c, x, y, s, d, o) { try { c.save(); c.translate(x, y); c.scale(s, s); AV.gfx.spider(c, Object.assign({ d, t: x * .05, mv: .3, pal: 'a', paper: false, col: { a1: '#6a5a66', a2: '#241a22' }, seed: Math.round(x) % 7 }, o || {})); c.restore(); } catch (e) { c.restore(); } }

  /* miniatura de una zona del Arcade, dibujada con los colores de su tema */
  function zoneThumb(cv, spec) {
    const c = cv.getContext('2d'), W_ = 320, H_ = 180, th = TH[spec.theme] || TH.ice, gy = 128;
    let g = c.createLinearGradient(0, 0, 0, H_); g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W_, H_);
    if (th.aurora) for (let i = 0; i < 3; i++) { const ag = c.createLinearGradient(0, 10, 0, 90); ag.addColorStop(0, 'rgba(90,255,190,0)'); ag.addColorStop(.5, 'rgba(90,255,190,.28)'); ag.addColorStop(1, 'rgba(90,255,190,0)'); c.fillStyle = ag; c.beginPath(); c.moveTo(0, 30 + i * 14); for (let x = 0; x <= W_; x += 20) c.lineTo(x, 30 + i * 14 + Math.sin(x * .03 + i * 2) * 16); c.lineTo(W_, 100); c.lineTo(0, 100); c.closePath(); c.fill(); }
    if (['cave', 'city', 'tundra', 'forest', 'lava'].includes(spec.theme)) for (let i = 0; i < 26; i++) { c.globalAlpha = .3 + rr(i) * .6; c.fillStyle = '#fff6d8'; c.fillRect(rr(i * 3) * W_, rr(i * 7) * 80, 1.6, 1.6); } c.globalAlpha = 1;
    const layer = (col, base, hmin, hmax, step, seed) => { c.fillStyle = col;
      for (let x = -20, i = 0; x < W_ + 40; x += step, i++) { const h = hmin + rr(seed + i) * (hmax - hmin);
        if (th.shape === 'mount') { poly(c, [[x, base], [x + step / 2, base - h], [x + step, base]]); c.fill(); if (base < gy) { c.fillStyle = 'rgba(255,255,255,.7)'; poly(c, [[x + step / 2 - h * .22, base - h * .78], [x + step / 2, base - h], [x + step / 2 + h * .22, base - h * .78]]); c.fill(); c.fillStyle = col; } }
        else if (th.shape === 'cols') { poly(c, [[x, base], [x, base - h], [x + step * .4, base - h - 8], [x + step * .8, base - h], [x + step * .8, base]]); c.fill(); }
        else if (th.shape === 'trees') { for (let k = 0; k < 3; k++) { poly(c, [[x + step * .1 - k * 3, base - k * h * .3], [x + step / 2, base - h * (.5 + k * .25)], [x + step * .9 + k * 3, base - k * h * .3]]); c.fill(); } }
        else if (th.shape === 'domes') { c.beginPath(); c.moveTo(x, base); for (let a = 0; a <= 8; a++) { const an = Math.PI - a / 8 * Math.PI; c.lineTo(x + step / 2 + Math.cos(an) * step * .5, base - Math.sin(an) * h * .7); } c.closePath(); c.fill(); }
        else { poly(c, [[x, base], [x, base - h], [x + step * .8, base - h], [x + step * .8, base]]); c.fill(); c.fillStyle = 'rgba(255,200,120,.55)'; for (let k = 0; k < 3; k++) c.fillRect(x + 4 + (k % 2) * 12, base - h + 8 + k * 14, 5, 6); c.fillStyle = col; } } };
    layer(th.far, gy - 6, 34, 70, 38, 1); layer(th.near, gy + 2, 22, 48, 30, 40);
    g = c.createLinearGradient(0, gy, 0, H_); g.addColorStop(0, th.gnd); g.addColorStop(1, th.gnd2); c.fillStyle = g; c.fillRect(0, gy, W_, H_ - gy);
    if (th.lava) { c.fillStyle = 'rgba(255,110,30,.85)'; c.shadowColor = '#ff6a14'; c.shadowBlur = 14; poly(c, [[0, gy + 22], [90, gy + 16], [200, gy + 26], [320, gy + 18], [320, gy + 30], [200, gy + 40], [90, gy + 32], [0, gy + 38]]); c.fill(); c.shadowBlur = 0; }
    if (th.snow) for (let i = 0; i < 40; i++) { c.globalAlpha = .55; c.fillStyle = '#fff'; poly(c, [[rr(i * 5) * W_, rr(i * 9) * H_], [rr(i * 5) * W_ + 2, rr(i * 9) * H_ + 1], [rr(i * 5) * W_ + 1, rr(i * 9) * H_ + 3]]); c.fill(); } c.globalAlpha = 1;
    const eye = EYE[spec.theme] || '#ff5a5a', n = spec.swarm ? 8 : 2;
    for (let i = 0; i < n; i++) { const x = spec.swarm ? 40 + i * 36 : (i ? 98 : 214), s = spec.swarm ? .15 + (i % 3) * .02 : (i ? .22 : .34); spiderAt(c, x, gy + 38 + (i % 3) * 6, s, i % 2 ? 1 : -1, { eye }); }
    if (spec.extreme) { c.fillStyle = 'rgba(255,40,60,.16)'; c.fillRect(0, 0, W_, H_); }
    g = c.createLinearGradient(0, H_ - 50, 0, H_); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = g; c.fillRect(0, H_ - 50, W_, 50);
  }
  function diveThumb(cv, i) {
    const c = cv.getContext('2d'), W_ = 320, H_ = 180, g = c.createLinearGradient(0, 0, 0, H_); g.addColorStop(0, i === 4 ? '#021018' : '#0a5a8a'); g.addColorStop(1, '#021a2c'); c.fillStyle = g; c.fillRect(0, 0, W_, H_);
    for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(160,230,255,' + (.06 + k * .02) + ')'; poly(c, [[60 + k * 70, 0], [95 + k * 70, 0], [150 + k * 40, H_], [90 + k * 40, H_]]); c.fill(); }
    c.fillStyle = '#06222e'; for (let x = 0; x < W_; x += 30) poly(c, [[x, H_], [x + 15, H_ - 22 - rr(x) * 20], [x + 30, H_]]), c.fill();
    spiderAt(c, 200, 140, .3, -1, { eye: '#8afcff' }); if (i === 1) { c.fillStyle = '#f2f6ff'; poly(c, [[70, 150], [82, 144], [94, 150], [86, 160], [76, 160]]); c.fill(); }
    for (let k = 0; k < 22; k++) { const bx = rr(k * 3 + i) * W_, by = rr(k * 7 + i) * H_, r = 2 + rr(k) * 5; c.strokeStyle = 'rgba(200,245,255,.7)'; c.lineWidth = 1.4; c.beginPath(); c.arc(bx, by, r, 0, 7); c.stroke(); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(bx - r * .4, by - r * .5, 1.6, 1.6); }
    c.fillStyle = 'rgba(0,50,90,.25)'; c.fillRect(0, 0, W_, H_);
  }
  function eventThumb(cv) {
    const c = cv.getContext('2d'), W_ = 320, H_ = 180, g = c.createLinearGradient(0, 0, 0, H_); g.addColorStop(0, '#05030c'); g.addColorStop(1, '#3a1810'); c.fillStyle = g; c.fillRect(0, 0, W_, H_);
    for (let i = 0; i < 30; i++) { c.globalAlpha = .3 + rr(i) * .6; c.fillStyle = '#fff6d8'; c.fillRect(rr(i * 3) * W_, rr(i * 7) * 90, 1.6, 1.6); } c.globalAlpha = 1;
    c.fillStyle = '#140c18'; for (let i = 0; i < 6; i++) { const h = 50 + rr(i) * 40; poly(c, [[i * 56, 140], [i * 56, 140 - h], [i * 56 + 26, 130 - h], [i * 56 + 50, 140 - h], [i * 56 + 50, 140]]); c.fill(); }
    c.fillStyle = '#1c1018'; c.fillRect(0, 140, W_, 40);
    try { c.save(); c.translate(165, 168); c.scale(.62, .62); AV.gfx.spider(c, { d: -1, t: 1, mv: .1, pal: 'f', eye: '#ff8a2a', seed: 3 }); AV.gfx.bossDeco(c, { avm: { final: true, arch: 'f' }, form: 2 }, -1); c.restore(); } catch (e) { c.restore(); }
    for (let i = 0; i < 12; i++) { c.globalAlpha = .8; AV.gfx.spark(c, 60 + rr(i) * 200, 150 - rr(i + 9) * 120, 2.2, i, i % 2 ? '#ff9a3a' : '#ffd86a'); } c.globalAlpha = 1;
  }

  const ZINFO = {
    cueva: ['Atraviesa la cueva helada hasta la META. Los vientos te frenan y las arañas no dejan de aparecer.', '🏁 META'],
    desierto: ['Reúne 1000 monedas que sueltan las arañas de arena y los soldados del imperio.', '🪙 1000'],
    hielo: ['Junta 50 corazones en plena ventisca. Cuidado con las arañas grises y las verdes.', '❤ 50'],
    reinanieve: ['Recoge 40 antorchas bajo la aurora. Aquí hasta las arañas voladoras te atacan.', '🔥 40'],
    bosque: ['Consigue 50 escudos entre arañas camufladas que se esconden en la espesura.', '🛡 50'],
    reino: ['Reúne 25 diamantes en un mundo de lava, roca y veneno.', '◆ 25'],
    ciudad: ['El reto se sortea y las oleadas son extremas: arañas de todas las zonas a la vez.', '🎲 Sorteo'],
    purga: ['Derrota a 150 enemigos. Sin más meta que aguantar. ¿Hasta dónde llegas?', '☠ 150']
  };
  const DBADGE = { meta: '🏁 META', pearl: '🫧 Perlas', kill: '☠ 25', survive: '⏱ 75 s' };

  openArcade = function (back) {
    G.mode = 'title'; const g = CAMP.gear, av = typeof AV !== 'undefined' && AV.st && AV.st.unlocked();
    const zc = ARC_ZONES.map((z, i) => { const ok = arcUnlocked(i), best = CAMP.arc.best[z.id] || 0, clr = !!CAMP.arc.clear[z.id], inf = ZINFO[z.id] || ['', ''];
      return `<button class="ytc" data-z="${i}" ${ok ? '' : 'disabled'} aria-label="${ok ? z.n : 'Zona bloqueada'}"><div class="ytt"><canvas data-zt="${i}" width="320" height="180"></canvas>${ok ? '<div class="ytp">▶</div>' : '<div class="ytp">🔒</div>'}${ok ? `<span class="ytb">${inf[1]}</span>` : ''}${clr ? '<span class="ytk">✔ Superada</span>' : ''}</div>
        <div class="ytm"><b>${ok ? z.n : 'Zona bloqueada'}</b><span>${ok ? inf[0] : 'Supera la zona anterior para desbloquearla.'}</span>${ok ? `<i>Mejor oleada: ${best} · ${z.waves === 99 ? 'sin fin' : z.waves + ' oleadas'}</i>` : ''}</div></button>`; }).join('');
    const dc = DIVES.map((d, i) => `<button class="ytc" data-dv="${i}"><div class="ytt"><canvas data-dt="${i}" width="320" height="180"></canvas><div class="ytp">▶</div><span class="ytb">${DBADGE[d.mode] || '🫧'}</span></div><div class="ytm"><b>${d.t.replace(/^Buceo · /, '')}</b><span>${d.d}. Luchas bajo el agua y las arañas sueltan burbujas de aire.</span></div></button>`).join('');
    const ev = av ? `<p class="yth">🎆 <b>La Llegada del Año Viejo</b> <small>(evento · solo el fuego daña)</small></p><div class="ytg"><button class="ytc" id="arav"><div class="ytt"><canvas data-et="1" width="320" height="180"></canvas><div class="ytp">▶</div><span class="ytn">EVENTO</span><span class="ytb">1.000 ◆</span></div><div class="ytm"><b>La Llegada del Año Viejo</b><span>3 calles con 3 jefes cada una y, al final, el Año Viejo en persona. Cada jugador gana sus propios premios.</span></div></button></div>` : '';
    openPanel(`<h2>Arcade</h2><p style="margin:2px 0 6px">¡Elige un nivel! Tienes 3 vidas y cada zona tiene un reto distinto. Las oleadas superadas dan diamantes que vendes en el Mercado.</p>
      <div class="chars">${['p1', 'p2'].map(k => `<button class="btn chc ${CAMP.char === k ? 'sel' : ''}" data-who="${k}"><b>${CHARS[k].n}</b>${charSkillBox(k)}</button>`).join('')}</div>
      <div class="albst"><div><small>DIAMANTES</small><b>◆ ${CAMP.dia}</b></div><div><small>MONEDAS</small><b>${g.coins || 0}</b></div></div>
      <p class="yth">⚔️ <b>Zonas</b> <small>(elige una miniatura)</small></p><div class="ytg">${zc}</div>
      <p class="yth">🫧 <b>Buceo</b> <small>(luchas bajo el agua)</small></p><div class="ytg">${dc}</div>${ev}
      <div class="row"><button class="btn" id="arx">Volver</button></div>`);
    const pn = document.querySelector('#ui .panel'); if (pn) pn.style.maxWidth = 'min(1000px,96%)';
    document.querySelectorAll('canvas[data-zt]').forEach(cv => { const z = ARC_ZONES[+cv.dataset.zt]; zoneThumb(cv, { theme: z.theme, swarm: z.id === 'purga', extreme: z.extreme }); });
    document.querySelectorAll('canvas[data-dt]').forEach(cv => diveThumb(cv, +cv.dataset.dt));
    document.querySelectorAll('canvas[data-et]').forEach(eventThumb);
    document.querySelectorAll('.ytc[data-dv]').forEach(b => b.onclick = () => diveStart(+b.dataset.dv));
    document.querySelectorAll('.chc[data-who]').forEach(b => b.onclick = () => { CAMP.char = b.dataset.who; campSave(); openArcade(back); });
    document.querySelectorAll('.ytc[data-z]').forEach(b => b.onclick = () => { if (!b.disabled) arcStart(+b.dataset.z); });
    const eb = $('arav'); if (eb) eb.onclick = () => AV.ui.openMenu(() => openArcade(back));
    $('arx').onclick = () => { closePanel(); back(); };
  };
})();
