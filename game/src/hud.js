// Sunset Slipstream GP - heads-up display, title screen, countdown,
// pause and results. Everything is canvas text and shapes in system fonts,
// sized to stay readable at thumbnail scale.
(function () {
  'use strict';
  window.SSGP = window.SSGP || {};
  var W = 1280;
  var H = 720;

  function fmtTime(t) {
    if (t === null || t === undefined || !isFinite(t)) return '--:--.-';
    var m = Math.floor(t / 60);
    var s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  function ordinal(n) {
    return n + (n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  }

  function panel(ctx, x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(24,12,32,' + (alpha || 0.62) + ')';
    ctx.strokeStyle = 'rgba(255,209,102,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.stroke();
  }

  function drawItemIcon(ctx, item, cx, cy, size) {
    ctx.save();
    ctx.translate(cx, cy);
    if (item === 'BOOST') {
      ctx.fillStyle = '#40e0ff';
      ctx.beginPath();
      ctx.moveTo(-size * 0.34, size * 0.42);
      ctx.lineTo(size * 0.06, -size * 0.08);
      ctx.lineTo(-size * 0.12, -size * 0.08);
      ctx.lineTo(size * 0.34, -size * 0.46);
      ctx.lineTo(-size * 0.06, size * 0.04);
      ctx.lineTo(size * 0.12, size * 0.04);
      ctx.closePath();
      ctx.fill();
    } else if (item === 'SHIELD') {
      ctx.strokeStyle = '#6ee6ff';
      ctx.lineWidth = size * 0.09;
      ctx.fillStyle = 'rgba(110,230,255,0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(-size * 0.16, -size * 0.18, size * 0.11, size * 0.06, -0.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (item === 'ROCKET') {
      ctx.fillStyle = '#f4ede2';
      ctx.beginPath();
      ctx.ellipse(0, size * 0.05, size * 0.17, size * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d93a2e';
      ctx.beginPath();
      ctx.moveTo(-size * 0.17, -size * 0.14);
      ctx.quadraticCurveTo(0, -size * 0.58, size * 0.17, -size * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-size * 0.15, size * 0.18);
      ctx.lineTo(-size * 0.36, size * 0.44);
      ctx.lineTo(-size * 0.1, size * 0.4);
      ctx.closePath();
      ctx.moveTo(size * 0.15, size * 0.18);
      ctx.lineTo(size * 0.36, size * 0.44);
      ctx.lineTo(size * 0.1, size * 0.4);
      ctx.closePath();
      ctx.fill();
    } else if (item === 'OIL') {
      ctx.fillStyle = '#17121f';
      ctx.strokeStyle = 'rgba(155,93,229,0.9)';
      ctx.lineWidth = size * 0.05;
      ctx.beginPath();
      ctx.ellipse(0, size * 0.14, size * 0.42, size * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#17121f';
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.44);
      ctx.quadraticCurveTo(size * 0.22, -size * 0.05, size * 0.13, size * 0.08);
      ctx.quadraticCurveTo(0, size * 0.2, -size * 0.13, size * 0.08);
      ctx.quadraticCurveTo(-size * 0.22, -size * 0.05, 0, -size * 0.44);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawProgressStrip(ctx, state) {
    var x = 340;
    var y = 26;
    var w = 600;
    panel(ctx, x - 14, y - 12, w + 28, 52, 0.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y + 14);
    ctx.lineTo(x + w, y + 14);
    ctx.stroke();
    // Lap ticks and chequered finish.
    for (var lap = 1; lap < 3; lap++) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(x + (w * lap) / 3 - 1, y + 4, 2, 20);
    }
    for (var r = 0; r < 2; r++) {
      for (var c = 0; c < 2; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#191419' : '#f7f2e6';
        ctx.fillRect(x + w + 2 + c * 7, y + 3 + r * 7, 7, 7);
      }
    }
    var totalRace = state.track.trackLength * 3;
    state.karts.forEach(function (kart) {
      var frac = Math.max(0, Math.min(1, kart.dist / totalRace));
      var kx = x + frac * w;
      ctx.fillStyle = kart.color;
      ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(20,10,24,0.8)';
      ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
      ctx.beginPath();
      ctx.arc(kx, y + 14, kart.isPlayer ? 10 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('RACE PROGRESS', x, y + 2);
  }

  function drawHud(ctx, state) {
    var player = state.player;
    var order = window.SSGP.karts.standings(state.karts);
    var pos = order.indexOf(player) + 1;

    // Position, huge, top left.
    panel(ctx, 22, 20, 168, 104, 0.58);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText(ordinal(pos), 106, 92);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillText('OF 8', 106, 116);

    // Lap and times, top right.
    ctx.textAlign = 'center';
    panel(ctx, W - 252, 20, 230, 104, 0.58);
    ctx.fillStyle = '#fff';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText('LAP ' + Math.min(3, player.lap) + '/3', W - 137, 70);
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(fmtTime(state.raceTime), W - 137, 98);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('BEST ' + fmtTime(player.bestLap), W - 137, 118);

    drawProgressStrip(ctx, state);

    // Item slot, bottom left.
    ctx.textAlign = 'center';
    panel(ctx, 24, H - 132, 108, 108, 0.62);
    if (player.item) {
      drawItemIcon(ctx, player.item, 78, H - 84, 76);
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText(window.SSGP.items.LABELS[player.item], 78, H - 34);
      if (Math.sin(state.time * 6) > 0) {
        ctx.strokeStyle = '#ffd166';
        ctx.lineWidth = 3;
        ctx.strokeRect(24, H - 132, 108, 108);
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.fillText('?', 78, H - 62);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText('NO ITEM', 78, H - 34);
    }
    if (player.shield > 0) {
      ctx.fillStyle = '#6ee6ff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.fillText('SHIELD UP', 78, H - 142);
    }

    // Speed, bottom right.
    var kmh = Math.round(Math.abs(player.speed) / state.track.maxSpeed * 148);
    ctx.textAlign = 'center';
    panel(ctx, W - 196, H - 118, 172, 94, 0.58);
    ctx.fillStyle = player.boost > 0 ? '#40e0ff' : '#fff';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillText(String(kmh), W - 110, H - 62);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('KM/H', W - 110, H - 36);

    // Drift charge meter.
    if (player.drifting || player.driftTime > 0) {
      var charge = Math.min(1, player.driftTime / 1.15);
      panel(ctx, W / 2 - 130, 94, 260, 40, 0.55);
      ctx.fillStyle = charge >= 1 ? '#40e0ff' : charge > 0.48 ? '#ffd166' : '#f4ede2';
      ctx.fillRect(W / 2 - 120, 116, 240 * charge, 12);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.fillText(charge >= 1 ? 'MINI-TURBO READY - RELEASE!' : 'DRIFT CHARGING', W / 2, 110);
    }

    // Centre banner (item pickups, final lap, spins).
    if (state.bannerTime > 0 && state.banner) {
      var scale = 1 + Math.max(0, state.bannerTime - 0.85) * 1.4;
      ctx.save();
      ctx.translate(W / 2, 168);
      ctx.scale(scale, scale);
      ctx.font = '900 46px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(24,12,32,0.85)';
      ctx.strokeText(state.banner, 0, 0);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(state.banner, 0, 0);
      ctx.restore();
    }
    if (state.wrongWay) {
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(24,12,32,0.85)';
      ctx.strokeText('WRONG WAY!', W / 2, 230);
      ctx.fillStyle = '#ff5a4a';
      ctx.fillText('WRONG WAY!', W / 2, 230);
    }
    if (window.SSGP.audio.isMuted()) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('MUTED (M)', W - 26, H - 140);
    }
  }

  function drawCountdown(ctx, state) {
    var n = Math.ceil(state.countdown - 0.6);
    var label = n >= 1 ? String(Math.min(3, n)) : 'GO!';
    ctx.save();
    ctx.translate(W / 2, H * 0.36);
    var frac = state.countdown - Math.floor(state.countdown);
    var scale = 1.25 - frac * 0.25;
    ctx.scale(scale, scale);
    ctx.font = '900 150px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 16;
    ctx.strokeStyle = 'rgba(24,12,32,0.9)';
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = label === 'GO!' ? '#5be37d' : '#ffd166';
    ctx.fillText(label, 0, 0);
    ctx.restore();
    // Start lights row.
    for (var i = 0; i < 3; i++) {
      var lit = i < 4 - Math.max(0, Math.min(3, Math.ceil(state.countdown - 0.6)));
      ctx.fillStyle = 'rgba(24,12,32,0.8)';
      ctx.beginPath();
      ctx.arc(W / 2 - 70 + i * 70, H * 0.36 - 130, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? (state.countdown <= 0.15 ? '#5be37d' : '#ff5a4a') : 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(W / 2 - 70 + i * 70, H * 0.36 - 130, 22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTitle(ctx, state) {
    ctx.fillStyle = 'rgba(20,8,28,0.42)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = '900 92px system-ui, sans-serif';
    ctx.lineWidth = 14;
    ctx.strokeStyle = 'rgba(24,12,32,0.9)';
    ctx.strokeText('SUNSET SLIPSTREAM', W / 2, 150);
    var grad = ctx.createLinearGradient(0, 70, 0, 170);
    grad.addColorStop(0, '#ffe9a8');
    grad.addColorStop(0.55, '#ff9a3d');
    grad.addColorStop(1, '#e85d4a');
    ctx.fillStyle = grad;
    ctx.fillText('SUNSET SLIPSTREAM', W / 2, 150);
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.strokeText('G R A N D   P R I X', W / 2, 228);
    ctx.fillStyle = '#7ef0ff';
    ctx.fillText('G R A N D   P R I X', W / 2, 228);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('8 karts. 3 laps. One coastal sunset. Drift, boost and rocket your way to first.', W / 2, 282);

    panel(ctx, W / 2 - 330, 322, 660, 218, 0.66);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 23px system-ui, sans-serif';
    var lines = [
      'Arrows or WASD - drive        Shift / Space + steer - drift',
      'E, Ctrl or click - use item    P / Esc - pause     M - mute',
      'Item boxes grant TURBO, SHIELD, ROCKET and OIL SLICK.',
      'Cut the lighthouse hairpin over the sand spit if you dare.'
    ];
    lines.forEach(function (line, i) {
      ctx.fillText(line, W / 2, 368 + i * 42);
    });

    if (Math.sin(state.time * 4) > -0.25) {
      ctx.font = '900 40px system-ui, sans-serif';
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(24,12,32,0.9)';
      ctx.strokeText('CLICK OR PRESS ENTER TO RACE', W / 2, 618);
      ctx.fillStyle = '#5be37d';
      ctx.fillText('CLICK OR PRESS ENTER TO RACE', W / 2, 618);
    }
  }

  function drawPause(ctx) {
    ctx.fillStyle = 'rgba(20,8,28,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 72px system-ui, sans-serif';
    ctx.fillText('PAUSED', W / 2, H / 2 - 20);
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('P or Esc to resume - R to restart the race', W / 2, H / 2 + 36);
  }

  function drawResults(ctx, state, compact) {
    var order = window.SSGP.karts.standings(state.karts);
    var w = compact ? 430 : 620;
    var x = compact ? W - w - 30 : W / 2 - w / 2;
    var y = compact ? 138 : 96;
    var rowH = compact ? 40 : 52;
    var h = 92 + order.length * rowH + 56;
    if (!compact) {
      ctx.fillStyle = 'rgba(20,8,28,0.45)';
      ctx.fillRect(0, 0, W, H);
    }
    panel(ctx, x, y, w, h, 0.82);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 ' + (compact ? 36 : 48) + 'px system-ui, sans-serif';
    var playerPos = order.indexOf(state.player) + 1;
    ctx.fillText(playerPos === 1 ? 'YOU WIN!' : 'FINISHED ' + ordinal(playerPos).toUpperCase(), x + w / 2, y + 54);
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('SUNSET BAY - FINAL STANDINGS', x + w / 2, y + 80);
    order.forEach(function (kart, i) {
      var ry = y + 104 + i * rowH;
      if (kart.isPlayer) {
        ctx.fillStyle = 'rgba(255,209,102,0.2)';
        ctx.fillRect(x + 12, ry - rowH / 2 + 4, w - 24, rowH - 6);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff';
      ctx.font = '900 ' + (compact ? 24 : 28) + 'px system-ui, sans-serif';
      ctx.fillText(ordinal(i + 1), x + 30, ry + 8);
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(x + 118, ry, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = kart.isPlayer ? '#ffd166' : '#fff';
      ctx.font = 'bold ' + (compact ? 23 : 27) + 'px system-ui, sans-serif';
      ctx.fillText(kart.name, x + 146, ry + 8);
      ctx.textAlign = 'right';
      ctx.font = 'bold ' + (compact ? 21 : 25) + 'px system-ui, sans-serif';
      var label;
      if (kart.finishTime !== null && kart.finishTime !== undefined) label = fmtTime(kart.finishTime);
      else if (kart.finished) label = fmtTime(state.raceTime);
      else {
        var gap = (state.player.dist - kart.dist) / Math.max(1, kart.speed || state.track.maxSpeed * 0.8);
        label = gap > 0 ? '+' + gap.toFixed(1) + 's' : 'racing';
      }
      ctx.fillText(label, x + w - 30, ry + 8);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5be37d';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText(compact ? 'ENTER TO RACE AGAIN' : 'CLICK OR PRESS ENTER TO RACE AGAIN', x + w / 2, y + h - 24);
  }

  window.SSGP.hud = {
    drawHud: drawHud,
    drawCountdown: drawCountdown,
    drawTitle: drawTitle,
    drawPause: drawPause,
    drawResults: drawResults,
    fmtTime: fmtTime,
    ordinal: ordinal
  };
})();
