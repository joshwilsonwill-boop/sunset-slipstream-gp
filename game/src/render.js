// Sunset Slipstream GP - all drawing. Pseudo-3D segment road projection,
// procedural coastal scenery (palms, lighthouse, rock arches, grandstand,
// banners), procedurally drawn karts, particles and weather of the moment
// (drift sparks, boost speed lines, confetti). No images anywhere.
(function () {
  'use strict';
  window.SSGP = window.SSGP || {};

  var W = 1280;
  var H = 720;

  function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  function project(p, cameraX, cameraY, cameraZ, cameraDepth, roadWidth) {
    p.camera.x = (p.world.x || 0) - cameraX;
    p.camera.y = p.world.y - cameraY;
    p.camera.z = p.world.z - cameraZ;
    p.screen.scale = cameraDepth / Math.max(1, p.camera.z);
    p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
    p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
    p.screen.w = Math.round(p.screen.scale * roadWidth * W / 2);
  }

  function overlap(x1, w1, x2, w2, percent) {
    var half = percent || 1;
    var min1 = x1 - w1 * half;
    var max1 = x1 + w1 * half;
    var min2 = x2 - w2 * half;
    var max2 = x2 + w2 * half;
    return !(max1 < min2 || min1 > max2);
  }

  // ---- Sky, sea and distant coast -------------------------------------------
  function drawSky(ctx, state) {
    var sky = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    sky.addColorStop(0, '#2b1b4d');
    sky.addColorStop(0.35, '#7a2a5e');
    sky.addColorStop(0.62, '#e85d4a');
    sky.addColorStop(0.85, '#ff9a3d');
    sky.addColorStop(1, '#ffc46b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Sun with a warm halo, drifting slowly against steering.
    var sunX = W * 0.68 - state.skyOffset * 0.4;
    var sunY = H * 0.4;
    var halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
    halo.addColorStop(0, 'rgba(255,214,140,0.85)');
    halo.addColorStop(0.35, 'rgba(255,160,80,0.35)');
    halo.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
    ctx.fillStyle = '#ffe3a3';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 40, 0, Math.PI * 2);
    ctx.fill();

    // Clouds: flat sunset bands.
    ctx.fillStyle = 'rgba(90,35,80,0.55)';
    var clouds = [[0.08, 0.12, 260], [0.3, 0.2, 180], [0.55, 0.1, 320], [0.82, 0.22, 200], [0.18, 0.3, 150], [0.9, 0.08, 240]];
    clouds.forEach(function (c, i) {
      var cx = ((c[0] * W - state.skyOffset * (0.15 + i * 0.03)) % (W + 400) + W + 400) % (W + 400) - 200;
      var cy = c[1] * H;
      ctx.beginPath();
      ctx.ellipse(cx, cy, c[2] / 2, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + c[2] * 0.22, cy + 12, c[2] / 3, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Distant headland silhouettes.
    ctx.fillStyle = '#4a2350';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.52);
    for (var x = 0; x <= W; x += 64) {
      var y = H * 0.52 - 26 - 34 * Math.abs(Math.sin((x + state.hillOffset) * 0.004));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * 0.56);
    ctx.lineTo(0, H * 0.56);
    ctx.closePath();
    ctx.fill();

    // Sea band with sun glitter.
    var sea = ctx.createLinearGradient(0, H * 0.52, 0, H * 0.66);
    sea.addColorStop(0, '#b34a6b');
    sea.addColorStop(0.4, '#7a3a6e');
    sea.addColorStop(1, '#3d2a5e');
    ctx.fillStyle = sea;
    ctx.fillRect(0, H * 0.525, W, H * 0.14);
    ctx.fillStyle = 'rgba(255,190,110,0.5)';
    for (var i = 0; i < 42; i++) {
      var gx = sunX + Math.sin(i * 37.7) * (30 + i * 3.2);
      var gy = H * 0.535 + (i % 9) * 9;
      var gw = 14 + (i * 13) % 40;
      ctx.fillRect(gx - gw / 2, gy, gw, 2.5);
    }
  }

  // ---- Road segments ---------------------------------------------------------
  function renderSegment(ctx, segment, x1, y1, w1, x2, y2, w2) {
    var alt = segment.alt;
    // Ground: warm sand alternating with dry grass, darker toward the sea side.
    ctx.fillStyle = alt ? '#d9a05b' : '#c98f4a';
    ctx.fillRect(0, y2, W, y1 - y2);
    // Sea strip on the left beyond the beach, where the segment is coastal.
    var seaEdge1 = x1 - w1 * 3.4;
    var seaEdge2 = x2 - w2 * 3.4;
    if (seaEdge1 > -50) {
      polygon(ctx, 0, y1, Math.max(0, seaEdge1), y1, Math.max(0, seaEdge2), y2, 0, y2,
        alt ? '#5e3a72' : '#54336a');
    }
    // Shortcut sand spit: pale packed sand on the inside of the hairpin.
    if (segment.shortcut) {
      polygon(ctx, x1 + w1 * 1.02, y1, x1 + w1 * 2.3, y1, x2 + w2 * 2.3, y2, x2 + w2 * 1.02, y2,
        alt ? '#ecd29a' : '#e2c384');
      // Tyre tracks through the cut.
      polygon(ctx, x1 + w1 * 1.42, y1, x1 + w1 * 1.62, y1, x2 + w2 * 1.62, y2, x2 + w2 * 1.42, y2, 'rgba(120,85,45,0.55)');
      polygon(ctx, x1 + w1 * 1.78, y1, x1 + w1 * 1.98, y1, x2 + w2 * 1.98, y2, x2 + w2 * 1.78, y2, 'rgba(120,85,45,0.55)');
    }
    // Kerbs.
    var r1 = w1 * 1.14;
    var r2 = w2 * 1.14;
    polygon(ctx, x1 - r1, y1, x1 + r1, y1, x2 + r2, y2, x2 - r2, y2, alt ? '#d93a2e' : '#f4ede2');
    // Asphalt.
    polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, alt ? '#4b4250' : '#443c49');
    // Edge lines.
    var e1 = w1 * 0.035;
    var e2 = w2 * 0.035;
    polygon(ctx, x1 - w1, y1, x1 - w1 + e1, y1, x2 - w2 + e2, y2, x2 - w2, y2, '#f7f2e6');
    polygon(ctx, x1 + w1 - e1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 - e2, y2, '#f7f2e6');
    // Lane dashes.
    if (alt) {
      var l1 = w1 * 0.022;
      var l2 = w2 * 0.022;
      [-0.34, 0.34].forEach(function (lane) {
        polygon(ctx, x1 + w1 * lane - l1, y1, x1 + w1 * lane + l1, y1,
          x2 + w2 * lane + l2, y2, x2 + w2 * lane - l2, y2, 'rgba(255,220,150,0.85)');
      });
    }
    // Boost pad: glowing chevrons.
    if (segment.boostPad) {
      var pulse = 0.75 + 0.25 * Math.sin(performance.now() * 0.012);
      ctx.fillStyle = 'rgba(64,224,255,' + (0.5 * pulse).toFixed(3) + ')';
      polygon(ctx, x1 - w1 * 0.8, y1, x1 + w1 * 0.8, y1, x2 + w2 * 0.8, y2, x2 - w2 * 0.8, y2, ctx.fillStyle);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * pulse).toFixed(3) + ')';
      polygon(ctx, x1 - w1 * 0.45, y1, x1, y1 - (y1 - y2) * 0.9, x1 + w1 * 0.45, y1,
        x1, y1 - (y1 - y2) * 0.35, ctx.fillStyle);
    }
    // Start/finish chequered line.
    if (segment.index >= 0 && segment.index < 3) {
      var cols = 10;
      for (var c = 0; c < cols; c++) {
        var fx1 = x1 - w1 + (2 * w1 * c) / cols;
        var fx2 = x1 - w1 + (2 * w1 * (c + 1)) / cols;
        var gx1 = x2 - w2 + (2 * w2 * c) / cols;
        var gx2 = x2 - w2 + (2 * w2 * (c + 1)) / cols;
        var dark = (c + segment.index) % 2 === 0;
        polygon(ctx, fx1, y1, fx2, y1, gx2, y2, gx1, y2, dark ? '#191419' : '#f7f2e6');
      }
    }
  }

  // ---- Scenery sprites (all procedural) --------------------------------------
  function drawPalm(ctx, x, y, s, lean) {
    var h = 210 * s;
    ctx.strokeStyle = '#6b4630';
    ctx.lineWidth = Math.max(2, 13 * s);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 30 * s, y - h * 0.6, x + lean * 62 * s, y - h);
    ctx.stroke();
    var tx = x + lean * 62 * s;
    var ty = y - h;
    ctx.strokeStyle = '#2e7d4f';
    ctx.lineWidth = Math.max(2, 9 * s);
    for (var i = 0; i < 7; i++) {
      var ang = Math.PI * (0.08 + i * 0.14);
      var len = 95 * s;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(ang) * len * 0.6, ty - Math.sin(ang) * len * 0.75,
        tx + Math.cos(ang) * len, ty - Math.sin(ang) * len * 0.35 + 26 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath();
    ctx.arc(tx - 8 * s, ty + 8 * s, 9 * s, 0, Math.PI * 2);
    ctx.arc(tx + 10 * s, ty + 10 * s, 8 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawLighthouse(ctx, x, y, s) {
    var h = 330 * s;
    var w = 62 * s;
    // Light beam sweeping the dusk.
    var beam = ctx.createLinearGradient(x, y - h, x + 420 * s, y - h + 60 * s);
    beam.addColorStop(0, 'rgba(255,236,170,0.5)');
    beam.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(x, y - h + 8 * s);
    ctx.lineTo(x + 430 * s, y - h - 34 * s);
    ctx.lineTo(x + 430 * s, y - h + 96 * s);
    ctx.closePath();
    ctx.fill();
    // Striped tower.
    for (var i = 0; i < 5; i++) {
      var ty1 = y - (h * i) / 5;
      var ty2 = y - (h * (i + 1)) / 5;
      var tw1 = w * (1 - i * 0.09);
      var tw2 = w * (1 - (i + 1) * 0.09);
      polygon(ctx, x - tw1 / 2, ty1, x + tw1 / 2, ty1, x + tw2 / 2, ty2, x - tw2 / 2, ty2,
        i % 2 === 0 ? '#f2ead8' : '#d93a2e');
    }
    ctx.fillStyle = '#2b2430';
    ctx.fillRect(x - w * 0.34, y - h - 30 * s, w * 0.68, 34 * s);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillRect(x - w * 0.22, y - h - 24 * s, w * 0.44, 22 * s);
    ctx.fillStyle = '#8f1d14';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.45, y - h - 30 * s);
    ctx.lineTo(x, y - h - 62 * s);
    ctx.lineTo(x + w * 0.45, y - h - 30 * s);
    ctx.closePath();
    ctx.fill();
  }

  function drawArch(ctx, x, y, s, roadHalfW) {
    var w = Math.max(roadHalfW * 2.5, 340 * s);
    var h = w * 0.52;
    ctx.fillStyle = '#7a5a4a';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x - w / 2, y - h * 0.55);
    ctx.quadraticCurveTo(x - w / 2, y - h, x, y - h);
    ctx.quadraticCurveTo(x + w / 2, y - h, x + w / 2, y - h * 0.55);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + w * 0.36, y);
    ctx.lineTo(x + w * 0.36, y - h * 0.5);
    ctx.quadraticCurveTo(x + w * 0.36, y - h * 0.8, x, y - h * 0.8);
    ctx.quadraticCurveTo(x - w * 0.36, y - h * 0.8, x - w * 0.36, y - h * 0.5);
    ctx.lineTo(x - w * 0.36, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,170,100,0.35)';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.28, y - h * 0.82, w * 0.16, h * 0.09, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(40,25,30,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.42, y - h * 0.3, w * 0.06, h * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSign(ctx, x, y, s, text, banner) {
    var w = (banner ? 300 : 190) * s;
    var h = (banner ? 74 : 96) * s;
    ctx.fillStyle = '#4a3428';
    ctx.fillRect(x - 5 * s, y - 90 * s, 10 * s, 90 * s);
    if (banner) ctx.fillRect(x + w / 2 - 16 * s, y - 90 * s, 10 * s, 90 * s);
    var top = y - 90 * s - h;
    ctx.fillStyle = banner ? '#7a2a5e' : '#173f5e';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = Math.max(2, 5 * s);
    ctx.beginPath();
    ctx.rect(x - w / 2, top, w, h);
    ctx.fill();
    ctx.stroke();
    if (text && s > 0.16) {
      ctx.fillStyle = '#ffe9a8';
      ctx.font = 'bold ' + Math.max(9, Math.round((banner ? 34 : 30) * s)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, top + h / 2, w - 14 * s);
    }
  }

  function drawGrandstand(ctx, x, y, s) {
    var w = 420 * s;
    var h = 190 * s;
    ctx.fillStyle = '#5e4a63';
    ctx.fillRect(x - w / 2, y - h, w, h);
    // Crowd dots.
    var colors = ['#ffd166', '#ef476f', '#06d6a0', '#f4ede2', '#4cc9f0'];
    for (var row = 0; row < 6; row++) {
      for (var col = 0; col < 26; col++) {
        ctx.fillStyle = colors[(row * 7 + col * 3) % colors.length];
        var cx = x - w / 2 + 14 * s + col * (w - 28 * s) / 25;
        var cy = y - h + 34 * s + row * (h - 60 * s) / 6;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.5, 6 * s), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#d93a2e';
    polygon(ctx, x - w / 2 - 16 * s, y - h, x + w / 2 + 16 * s, y - h,
      x + w / 2 - 30 * s, y - h - 42 * s, x - w / 2 + 30 * s, y - h - 42 * s, '#d93a2e');
    ctx.fillStyle = '#ffe9a8';
    if (s > 0.2) {
      ctx.font = 'bold ' + Math.round(30 * s) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SUNSET BAY GP', x, y - h - 14 * s);
    }
  }

  function drawGantry(ctx, x, y, roadHalfW) {
    var w = roadHalfW * 2.35;
    var h = roadHalfW * 1.05;
    ctx.fillStyle = '#2b2430';
    ctx.fillRect(x - w / 2, y - h, Math.max(4, roadHalfW * 0.07), h);
    ctx.fillRect(x + w / 2 - Math.max(4, roadHalfW * 0.07), y - h, Math.max(4, roadHalfW * 0.07), h);
    var beamH = Math.max(16, roadHalfW * 0.34);
    ctx.fillStyle = '#173f5e';
    ctx.fillRect(x - w / 2, y - h, w, beamH);
    // Chequered trim.
    var cols = 16;
    var sq = w / cols;
    for (var i = 0; i < cols; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#191419' : '#f7f2e6';
      ctx.fillRect(x - w / 2 + i * sq, y - h + beamH - sq * 0.5, sq, sq * 0.5);
    }
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold ' + Math.round(beamH * 0.52) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SUNSET SLIPSTREAM GP', x, y - h + beamH * 0.36);
    // Start lights.
    for (var l = 0; l < 3; l++) {
      ctx.fillStyle = '#191419';
      ctx.beginPath();
      ctx.arc(x - beamH * 0.55 + l * beamH * 0.55, y - h - beamH * 0.28, beamH * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRock(ctx, x, y, s) {
    ctx.fillStyle = '#6e5648';
    ctx.beginPath();
    ctx.moveTo(x - 70 * s, y);
    ctx.lineTo(x - 46 * s, y - 62 * s);
    ctx.lineTo(x - 8 * s, y - 92 * s);
    ctx.lineTo(x + 38 * s, y - 70 * s);
    ctx.lineTo(x + 72 * s, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,170,100,0.3)';
    ctx.beginPath();
    ctx.moveTo(x - 46 * s, y - 62 * s);
    ctx.lineTo(x - 8 * s, y - 92 * s);
    ctx.lineTo(x + 10 * s, y - 40 * s);
    ctx.lineTo(x - 24 * s, y - 26 * s);
    ctx.closePath();
    ctx.fill();
  }

  function drawLamp(ctx, x, y, s) {
    ctx.strokeStyle = '#33262e';
    ctx.lineWidth = Math.max(2, 7 * s);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 190 * s);
    ctx.lineTo(x + 44 * s, y - 190 * s);
    ctx.stroke();
    var glow = ctx.createRadialGradient(x + 48 * s, y - 184 * s, 2, x + 48 * s, y - 184 * s, 52 * s);
    glow.addColorStop(0, 'rgba(255,230,160,0.9)');
    glow.addColorStop(1, 'rgba(255,230,160,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x + 48 * s - 54 * s, y - 184 * s - 54 * s, 108 * s, 108 * s);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(x + 48 * s, y - 184 * s, Math.max(2, 9 * s), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSprite(ctx, sprite, x, y, scale, roadHalfW) {
    var s = scale * (sprite.scale || 1);
    if (s < 0.02) return;
    switch (sprite.type) {
      case 'palm': drawPalm(ctx, x, y, s, sprite.offset < 0 ? 1 : -1); break;
      case 'lighthouse': drawLighthouse(ctx, x, y, s); break;
      case 'arch': drawArch(ctx, x, y, s, roadHalfW); break;
      case 'sign': drawSign(ctx, x, y, s, sprite.text, false); break;
      case 'banner': drawSign(ctx, x, y, s, sprite.text, true); break;
      case 'grandstand': drawGrandstand(ctx, x, y, s); break;
      case 'gantry': drawGantry(ctx, x, y, roadHalfW); break;
      case 'rock': drawRock(ctx, x, y, s); break;
      case 'lamp': drawLamp(ctx, x, y, s); break;
    }
  }

  // ---- Karts -----------------------------------------------------------------
  function drawKart(ctx, kart, x, y, w, time) {
    if (w < 6) return;
    var h = w * 0.66;
    ctx.save();
    ctx.translate(x, y);
    if (kart.spin > 0) ctx.rotate(Math.sin(kart.spinAngle) * 0.55);
    else ctx.rotate((kart.steerVis || 0) * 0.045 + (kart.drifting ? kart.driftDir * 0.16 : 0));

    // Shadow.
    ctx.fillStyle = 'rgba(30,12,20,0.4)';
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rear wheels with hubs.
    [-1, 1].forEach(function (side) {
      var wx = side * w * 0.4;
      var wy = -h * 0.2;
      ctx.fillStyle = '#17121a';
      ctx.beginPath();
      ctx.ellipse(wx, wy, w * 0.13, h * 0.21, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9c2b8';
      ctx.beginPath();
      ctx.ellipse(wx, wy, w * 0.055, h * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    // Front wheels peeking out.
    [-1, 1].forEach(function (side) {
      ctx.fillStyle = '#17121a';
      ctx.beginPath();
      ctx.ellipse(side * w * 0.34, -h * 0.34, w * 0.085, h * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Body: nose cone, side pods, rear deck.
    polygon(ctx, -w * 0.3, -h * 0.34, w * 0.3, -h * 0.34, w * 0.42, -h * 0.12, -w * 0.42, -h * 0.12, kart.color);
    polygon(ctx, -w * 0.42, -h * 0.12, w * 0.42, -h * 0.12, w * 0.46, -h * 0.02, -w * 0.46, -h * 0.02, kart.dark);
    ctx.fillStyle = kart.dark;
    ctx.fillRect(-w * 0.46, -h * 0.3, w * 0.14, h * 0.2);
    ctx.fillRect(w * 0.32, -h * 0.3, w * 0.14, h * 0.2);
    // Racing stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-w * 0.05, -h * 0.36, w * 0.1, h * 0.26);
    // Exhausts.
    ctx.fillStyle = '#8a8a94';
    ctx.fillRect(-w * 0.2, -h * 0.1, w * 0.09, h * 0.07);
    ctx.fillRect(w * 0.11, -h * 0.1, w * 0.09, h * 0.07);
    if (kart.boost > 0) {
      [-0.155, 0.155].forEach(function (ex) {
        var flame = h * (0.22 + 0.1 * Math.sin(time * 40 + ex * 20));
        var grad = ctx.createLinearGradient(0, -h * 0.05, 0, flame);
        grad.addColorStop(0, 'rgba(140,240,255,0.95)');
        grad.addColorStop(0.5, 'rgba(64,180,255,0.7)');
        grad.addColorStop(1, 'rgba(64,120,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(w * ex - w * 0.045, -h * 0.04);
        ctx.lineTo(w * ex + w * 0.045, -h * 0.04);
        ctx.lineTo(w * ex, flame);
        ctx.closePath();
        ctx.fill();
      });
    }
    // Spoiler.
    ctx.fillStyle = kart.dark;
    ctx.fillRect(-w * 0.34, -h * 0.52, w * 0.07, h * 0.2);
    ctx.fillRect(w * 0.27, -h * 0.52, w * 0.07, h * 0.2);
    ctx.fillStyle = kart.color;
    ctx.fillRect(-w * 0.44, -h * 0.6, w * 0.88, h * 0.11);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(-w * 0.44, -h * 0.6, w * 0.88, h * 0.035);

    // Driver: suit, arms to the wheel, helmet with visor stripe.
    ctx.fillStyle = kart.dark;
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.52, w * 0.17, h * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = kart.dark;
    ctx.lineWidth = Math.max(2, w * 0.055);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.13, -h * 0.55);
    ctx.lineTo(-w * 0.2, -h * 0.42);
    ctx.moveTo(w * 0.13, -h * 0.55);
    ctx.lineTo(w * 0.2, -h * 0.42);
    ctx.stroke();
    ctx.strokeStyle = '#241a26';
    ctx.lineWidth = Math.max(2, w * 0.035);
    ctx.beginPath();
    ctx.ellipse(0, -h * 0.42, w * 0.13, h * 0.09, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Helmet.
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(0, -h * 0.78, w * 0.155, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(0, -h * 0.78, w * 0.155, Math.PI * 1.15, Math.PI * 1.55);
    ctx.lineTo(0, -h * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#241a26';
    ctx.fillRect(-w * 0.13, -h * 0.82, w * 0.26, h * 0.07);

    // Shield bubble.
    if (kart.shield > 0) {
      var pulse = 0.75 + 0.25 * Math.sin(time * 6);
      ctx.strokeStyle = 'rgba(110,230,255,' + (0.85 * pulse).toFixed(3) + ')';
      ctx.lineWidth = Math.max(2, w * 0.02);
      ctx.fillStyle = 'rgba(110,230,255,0.13)';
      ctx.beginPath();
      ctx.ellipse(0, -h * 0.45, w * 0.58, h * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(-w * 0.28, -h * 0.78, w * 0.12, h * 0.08, -0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Name tag for rivals close enough to read.
    if (!kart.isPlayer && w > 70) {
      ctx.font = 'bold ' + Math.max(12, Math.round(w * 0.11)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,10,24,0.55)';
      var label = kart.name;
      var tw = ctx.measureText(label).width + 16;
      ctx.beginPath();
      ctx.rect(x - tw / 2, y - h - Math.max(20, w * 0.17), tw, Math.max(18, w * 0.15));
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y - h - Math.max(20, w * 0.17) + Math.max(18, w * 0.15) / 2);
    }
  }

  function drawItemBox(ctx, x, y, w, time, index) {
    if (w < 8) return;
    var bob = Math.sin(time * 3 + index) * w * 0.06;
    var cy = y - w * 0.55 + bob;
    var spin = Math.abs(Math.cos(time * 2.2 + index * 1.3));
    var bw = w * (0.35 + 0.65 * spin);
    var grad = ctx.createLinearGradient(x - bw / 2, cy - w / 2, x + bw / 2, cy + w / 2);
    grad.addColorStop(0, '#7ef0ff');
    grad.addColorStop(0.5, '#2ea8e0');
    grad.addColorStop(1, '#9b5de5');
    ctx.save();
    ctx.shadowColor = 'rgba(110,230,255,0.9)';
    ctx.shadowBlur = w * 0.35;
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1.5, w * 0.045);
    ctx.beginPath();
    ctx.rect(x - bw / 2, cy - w / 2, bw, w);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (w > 34 && spin > 0.45) {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + Math.round(w * 0.62) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', x, cy + w * 0.03);
    }
    ctx.fillStyle = 'rgba(30,12,20,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.4, w * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRocket(ctx, x, y, w, time) {
    if (w < 8) return;
    var cy = y - w * 0.5;
    ctx.save();
    ctx.translate(x, cy);
    // Flame.
    var flame = w * (0.7 + 0.25 * Math.sin(time * 36));
    var grad = ctx.createLinearGradient(0, 0, 0, flame);
    grad.addColorStop(0, 'rgba(255,220,140,0.95)');
    grad.addColorStop(0.5, 'rgba(255,130,50,0.8)');
    grad.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-w * 0.16, w * 0.3);
    ctx.lineTo(w * 0.16, w * 0.3);
    ctx.lineTo(0, flame);
    ctx.closePath();
    ctx.fill();
    // Body, nose, fins.
    ctx.fillStyle = '#f4ede2';
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.2, w * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d93a2e';
    ctx.beginPath();
    ctx.moveTo(-w * 0.2, -w * 0.18);
    ctx.quadraticCurveTo(0, -w * 0.72, w * 0.2, -w * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-w * 0.18, w * 0.12);
    ctx.lineTo(-w * 0.42, w * 0.44);
    ctx.lineTo(-w * 0.14, w * 0.4);
    ctx.closePath();
    ctx.moveTo(w * 0.18, w * 0.12);
    ctx.lineTo(w * 0.42, w * 0.44);
    ctx.lineTo(w * 0.14, w * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2ea8e0';
    ctx.beginPath();
    ctx.arc(0, -w * 0.05, w * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSlick(ctx, x, y, w) {
    if (w < 8) return;
    ctx.fillStyle = 'rgba(18,14,26,0.88)';
    ctx.beginPath();
    ctx.ellipse(x, y - w * 0.04, w * 0.55, w * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,90,200,0.5)';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.16, y - w * 0.07, w * 0.2, w * 0.045, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,180,110,0.45)';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.2, y - w * 0.05, w * 0.14, w * 0.035, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- Particles ---------------------------------------------------------------
  function drawParticles(ctx, state) {
    state.particles.forEach(function (pt) {
      var alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      if (pt.shape === 'rect') {
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot || 0);
        ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
        ctx.restore();
      } else if (pt.shape === 'star') {
        ctx.font = 'bold ' + Math.round(pt.size) + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('*', pt.x, pt.y);
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (pt.grow ? (1.6 - alpha) : 1), 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  function drawSpeedLines(ctx, state) {
    var p = state.player;
    if (p.boost <= 0 && p.speed < state.track.maxSpeed * 1.02) return;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (var i = 0; i < 26; i++) {
      var ang = (i / 26) * Math.PI * 2 + Math.sin(state.time * 9 + i) * 0.06;
      var r1 = 300 + ((i * 97 + Math.floor(state.time * 900)) % 190);
      var r2 = r1 + 70;
      var cx = W / 2;
      var cy = H / 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r1 * 1.35, cy + Math.sin(ang) * r1 * 0.72);
      ctx.lineTo(cx + Math.cos(ang) * r2 * 1.35, cy + Math.sin(ang) * r2 * 0.72);
      ctx.stroke();
    }
  }

  // ---- Main scene ----------------------------------------------------------------
  // Screen position for a world distance + lateral offset, using the segment
  // projections computed this frame. Returns null when off the drawn road.
  function screenPos(state, dist, offsetX) {
    var track = state.track;
    var segment = window.SSGP.track.findSegment(track, dist);
    if (!segment.screenData) return null;
    var frac = ((dist % track.segLen) + track.segLen) % track.segLen / track.segLen;
    var a = segment.screenData;
    var b = segment.nextScreen || a;
    var x = a.x + (b.x - a.x) * frac;
    var y = a.y + (b.y - a.y) * frac;
    var w = a.w + (b.w - a.w) * frac;
    var scale = a.scale + (b.scale - a.scale) * frac;
    return { x: x + offsetX * w, y: y, w: w, scale: scale, segment: segment };
  }

  function render(ctx, state) {
    var track = state.track;
    var segments = track.segments;
    var player = state.player;
    var rawPosition = player.dist - track.playerZ;
    var position = ((rawPosition % track.trackLength) + track.trackLength) % track.trackLength;
    var baseSegment = window.SSGP.track.findSegment(track, position);
    var basePercent = (((position % track.segLen) + track.segLen) % track.segLen) / track.segLen;
    var playerSegment = window.SSGP.track.findSegment(track, player.dist);
    var playerPercent = (((player.dist % track.segLen) + track.segLen) % track.segLen) / track.segLen;
    var playerY = playerSegment.p1.world.y +
      (playerSegment.p2.world.y - playerSegment.p1.world.y) * playerPercent;

    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake * 26, (Math.random() - 0.5) * state.shake * 18);
    }

    drawSky(ctx, state);

    // Project and draw the road far-to-near bookkeeping, near-to-far paint
    // with maxy clipping (classic segment renderer shape).
    segments.forEach(function (s) { s.screenData = null; s.nextScreen = null; });
    var maxy = H;
    var x = 0;
    var dx = -(baseSegment.curve * basePercent);
    var drawn = [];
    for (var n = 0; n < track.drawDistance; n++) {
      var segment = segments[(baseSegment.index + n) % segments.length];
      segment.looped = segment.index < baseSegment.index;
      segment.fog = Math.pow(n / track.drawDistance, 1.6);
      segment.clip = maxy;
      var camZ = position - (segment.looped ? track.trackLength : 0);
      project(segment.p1, player.x * track.roadWidth - x, playerY + track.cameraHeight, camZ,
        track.cameraDepth, track.roadWidth);
      project(segment.p2, player.x * track.roadWidth - x - dx, playerY + track.cameraHeight, camZ,
        track.cameraDepth, track.roadWidth);
      x += dx;
      dx += segment.curve;
      if (segment.p1.camera.z <= track.cameraDepth ||
          segment.p2.screen.y >= segment.p1.screen.y ||
          segment.p2.screen.y >= maxy) {
        continue;
      }
      renderSegment(ctx, segment,
        segment.p1.screen.x, segment.p1.screen.y, segment.p1.screen.w,
        segment.p2.screen.x, segment.p2.screen.y, segment.p2.screen.w);
      segment.screenData = {
        x: segment.p1.screen.x, y: segment.p1.screen.y,
        w: segment.p1.screen.w, scale: segment.p1.screen.scale
      };
      segment.nextScreen = {
        x: segment.p2.screen.x, y: segment.p2.screen.y,
        w: segment.p2.screen.w, scale: segment.p2.screen.scale
      };
      drawn.push(segment);
      maxy = segment.p1.screen.y;
    }

    // Collect everything that stands on the road, paint far to near.
    var drawables = [];
    drawn.forEach(function (segment) {
      var sd = segment.screenData;
      var segRel = ((segment.index - baseSegment.index + segments.length) % segments.length) * track.segLen;
      segment.sprites.forEach(function (sprite) {
        var sx = sd.x + sprite.offset * sd.w;
        var scale = sd.scale * 1700; // sprite units tuned so palms tower at the roadside
        drawables.push({
          depth: segRel,
          draw: function () {
            ctx.save();
            if (segment.clip < H) {
              ctx.beginPath();
              ctx.rect(0, 0, W, segment.clip);
              ctx.clip();
            }
            drawSprite(ctx, sprite, sx, sd.y, scale, sd.w);
            ctx.restore();
          }
        });
      });
      segment.boxes.forEach(function (box, bi) {
        if (!box.active) return;
        var bx = sd.x + box.offset * sd.w;
        var bw = sd.w * 0.26;
        drawables.push({
          depth: segRel,
          draw: function () { drawItemBox(ctx, bx, sd.y, bw, state.time, segment.index + bi); }
        });
      });
    });

    function addWorldDrawable(dist, offsetX, drawFn) {
      var rel = dist - player.dist;
      if (rel < -track.segLen * 2 || rel > track.drawDistance * track.segLen * 0.92) return;
      var pos = screenPos(state, dist, offsetX);
      if (!pos) return;
      drawables.push({ depth: rel, draw: function () { drawFn(pos); } });
    }

    state.slicks.forEach(function (slick) {
      addWorldDrawable(slick.dist, slick.x, function (pos) { drawSlick(ctx, pos.x, pos.y, pos.w * 0.6); });
    });
    state.karts.forEach(function (kart) {
      if (kart.isPlayer) return;
      addWorldDrawable(kart.dist, kart.x, function (pos) {
        drawKart(ctx, kart, pos.x, pos.y, pos.w * 0.56, state.time);
      });
    });
    state.projectiles.forEach(function (proj) {
      addWorldDrawable(proj.dist, proj.x, function (pos) {
        drawRocket(ctx, pos.x, pos.y, pos.w * 0.42, state.time);
      });
    });

    drawables.sort(function (a, b) { return b.depth - a.depth; });
    drawables.forEach(function (d) { d.draw(); });

    // Fog wash toward the horizon.
    var fog = ctx.createLinearGradient(0, H * 0.34, 0, H * 0.62);
    fog.addColorStop(0, 'rgba(255,150,90,0.34)');
    fog.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, H * 0.34, W, H * 0.28);

    drawSpeedLines(ctx, state);

    // Player kart, big at the bottom, leaning with steering and bouncing
    // with speed and off-road rumble.
    var speedPercent = Math.abs(player.speed) / track.maxSpeed;
    var bounce = Math.sin(state.time * (6 + speedPercent * 22)) * (player.offroad ? 5 : 1.6) * speedPercent;
    var playerScreenX = W / 2 + player.steerVis * 26 + (player.drifting ? player.driftDir * 18 : 0);
    var playerScreenY = H - 34 + bounce;
    drawKart(ctx, player, playerScreenX, playerScreenY, 355, state.time);
    drawParticles(ctx, state);

    ctx.restore();
  }

  window.SSGP.render = {
    render: render,
    drawKart: drawKart,
    W: W,
    H: H
  };
})();
