// Sunset Slipstream GP - boot, input, game loop, race flow and the
// deterministic screenshot staging used for the entry dossier.
// Phases: title -> countdown -> racing -> finished (results), plus paused.
(function () {
  'use strict';
  var SSGP = window.SSGP;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var track = SSGP.track.build();
  var field = SSGP.karts.createField();

  var state = {
    track: track,
    player: field.player,
    karts: field.karts,
    phase: 'title',
    paused: false,
    time: 0,
    raceTime: 0,
    countdown: 3.6,
    countdownBeep: 4,
    banner: '',
    bannerTime: 0,
    wrongWay: false,
    shake: 0,
    skyOffset: 0,
    hillOffset: 0,
    particles: [],
    projectiles: [],
    slicks: [],
    input: { left: false, right: false, up: false, down: false, drift: false },
    fx: null
  };

  // ---- Particles -------------------------------------------------------------
  function addParticle(pt) {
    pt.maxLife = pt.life;
    state.particles.push(pt);
    if (state.particles.length > 420) state.particles.splice(0, state.particles.length - 420);
  }
  state.fx = {
    driftSparks: function (kart) {
      var charged = kart.driftTime > 1.15;
      var colors = charged ? ['#40e0ff', '#bdf3ff', '#fff'] : kart.driftTime > 0.55 ? ['#ffd166', '#ff9a3d'] : ['#fff3cf', '#ffd166'];
      for (var i = 0; i < 3; i++) {
        addParticle({
          x: 640 + kart.steerVis * 26 + (Math.random() - 0.5) * 300,
          y: 692 + Math.random() * 10,
          vx: -kart.driftDir * (60 + Math.random() * 160),
          vy: -(40 + Math.random() * 130),
          gravity: 420,
          life: 0.32 + Math.random() * 0.25,
          size: 2.5 + Math.random() * 3.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          shape: 'circle'
        });
      }
      if (Math.random() < 0.5) {
        addParticle({
          x: 640 + (Math.random() - 0.5) * 280, y: 688,
          vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 40,
          gravity: -60, life: 0.7, size: 9 + Math.random() * 10,
          color: 'rgba(240,230,220,0.5)', shape: 'circle', grow: true
        });
      }
    },
    dust: function () {
      addParticle({
        x: 640 + (Math.random() - 0.5) * 300, y: 694,
        vx: (Math.random() - 0.5) * 120, vy: -50 - Math.random() * 70,
        gravity: 160, life: 0.55, size: 6 + Math.random() * 9,
        color: 'rgba(217,160,91,0.65)', shape: 'circle', grow: true
      });
    },
    spinStars: function (kart) {
      var baseX = kart.isPlayer ? 640 : 640 + (kart.x - state.player.x) * 260;
      for (var i = 0; i < 8; i++) {
        addParticle({
          x: baseX + (Math.random() - 0.5) * 170, y: 560 + Math.random() * 60,
          vx: (Math.random() - 0.5) * 90, vy: -70 - Math.random() * 60,
          gravity: 60, life: 0.8, size: 22 + Math.random() * 16,
          color: '#ffd166', shape: 'star'
        });
      }
    },
    burst: function (kart) {
      var baseX = kart.isPlayer ? 640 : 640 + (kart.x - state.player.x) * 260;
      for (var i = 0; i < 22; i++) {
        var ang = Math.random() * Math.PI * 2;
        var spd = 90 + Math.random() * 260;
        addParticle({
          x: baseX, y: 600, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 80,
          gravity: 300, life: 0.55, size: 3 + Math.random() * 5,
          color: ['#ffd166', '#ff9a3d', '#ff5a4a', '#fff'][i % 4], shape: 'circle'
        });
      }
    },
    rocketTrail: function () {},
    confetti: function (count) {
      var colors = ['#ffd166', '#ef476f', '#06d6a0', '#4cc9f0', '#f4ede2', '#ff9a3d'];
      for (var i = 0; i < count; i++) {
        addParticle({
          x: Math.random() * 1280, y: -20 - Math.random() * 260,
          vx: (Math.random() - 0.5) * 90, vy: 90 + Math.random() * 150,
          gravity: 60, life: 2.6 + Math.random() * 1.6,
          size: 9 + Math.random() * 10,
          color: colors[i % colors.length], shape: 'rect', rot: Math.random() * Math.PI
        });
      }
    }
  };

  function updateParticles(dt) {
    state.particles = state.particles.filter(function (pt) {
      pt.life -= dt;
      if (pt.life <= 0) return false;
      pt.vy += (pt.gravity || 0) * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.rot !== undefined) pt.rot += dt * 5;
      return true;
    });
  }

  // ---- Race flow ---------------------------------------------------------------
  function resetRace() {
    SSGP.karts.placeOnGrid(field);
    track.segments.forEach(function (segment) {
      segment.boxes.forEach(function (box) { box.active = true; box.respawn = 0; });
    });
    state.projectiles = [];
    state.slicks = [];
    state.particles = [];
    state.raceTime = 0;
    state.banner = '';
    state.bannerTime = 0;
    state.wrongWay = false;
    state.shake = 0;
  }

  function startCountdown() {
    resetRace();
    state.phase = 'countdown';
    state.countdown = 3.6;
    state.countdownBeep = 4;
    state.paused = false;
  }

  function lapOf(kart) {
    return Math.max(1, Math.floor(kart.dist / track.trackLength) + 1);
  }

  function updateLapAndFinish(kart, prevDist) {
    var prevLap = Math.floor(prevDist / track.trackLength);
    var nowLap = Math.floor(kart.dist / track.trackLength);
    if (nowLap > prevLap && kart.dist > 0) {
      if (kart.lapStart > 0 || prevLap >= 0) {
        var lapTime = state.raceTime - kart.lapStart;
        if (prevLap >= 0 && lapTime > 5) {
          kart.lastLap = lapTime;
          if (kart.bestLap === null || lapTime < kart.bestLap) kart.bestLap = lapTime;
        }
      }
      kart.lapStart = state.raceTime;
      kart.lap = nowLap + 1;
      if (kart.isPlayer && state.phase === 'racing') {
        if (kart.lap === 3) {
          state.banner = 'FINAL LAP!';
          state.bannerTime = 1.8;
          SSGP.audio.lap();
        } else if (kart.lap === 2) {
          state.banner = 'LAP 2';
          state.bannerTime = 1.4;
          SSGP.audio.lap();
        }
      }
    }
    if (!kart.finished && kart.dist >= track.trackLength * 3) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      if (kart.isPlayer) {
        state.phase = 'finished';
        state.banner = '';
        state.bannerTime = 0;
        state.fx.confetti(150);
        SSGP.audio.fanfare();
      }
    }
  }

  function update(dt) {
    state.time += dt;
    if (state.bannerTime > 0) state.bannerTime -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 1.6);
    updateParticles(dt);

    var player = state.player;
    var speedPercent = Math.abs(player.speed) / track.maxSpeed;
    var segment = SSGP.track.findSegment(track, player.dist);
    state.skyOffset += segment.curve * speedPercent * dt * 90;
    state.hillOffset += segment.curve * speedPercent * dt * 160;

    if (state.phase === 'title') {
      // Attract mode: cruise the circuit behind the title.
      player.speed = track.maxSpeed * 0.55;
      player.dist += player.speed * dt;
      player.x = Math.sin(state.time * 0.4) * 0.35;
      state.karts.forEach(function (kart, i) {
        if (kart.isPlayer) return;
        kart.dist = player.dist + 1400 + i * 1500;
        kart.x = Math.sin(state.time * 0.5 + i * 1.7) * 0.55;
        kart.speed = track.maxSpeed * 0.55;
      });
      SSGP.audio.engine(0, false, false);
      return;
    }

    if (state.phase === 'countdown') {
      state.countdown -= dt;
      var beepAt = Math.ceil(state.countdown - 0.6);
      if (beepAt < state.countdownBeep && beepAt >= 0) {
        state.countdownBeep = beepAt;
        SSGP.audio.beep(state.countdown <= 0.6);
      }
      // Revving on the grid.
      player.steerVis = (state.input.right ? 1 : 0) - (state.input.left ? 1 : 0);
      SSGP.audio.engine(state.input.up ? 0.45 : 0.12, false, true);
      if (state.countdown <= 0) {
        state.phase = 'racing';
        state.raceTime = 0;
        state.karts.forEach(function (kart) { kart.lapStart = 0; });
        state.banner = 'GO!';
        state.bannerTime = 0.9;
      }
      return;
    }

    if (state.phase === 'racing' || state.phase === 'finished') {
      if (state.phase === 'racing') state.raceTime += dt;
      else state.raceTime += dt;

      var prevPlayerDist = player.dist;
      SSGP.karts.updatePlayer(state, dt);
      SSGP.items.checkPickups(state, player, prevPlayerDist);
      updateLapAndFinish(player, prevPlayerDist);
      state.wrongWay = player.speed < -track.maxSpeed * 0.05 && state.phase === 'racing';

      state.karts.forEach(function (kart) {
        if (kart.isPlayer) return;
        var prev = kart.dist;
        SSGP.karts.updateRival(state, kart, dt);
        SSGP.items.checkPickups(state, kart, prev);
        SSGP.items.updateRivalItems(state, kart, dt);
        updateLapAndFinish(kart, prev);
      });

      SSGP.karts.resolveBumps(state);
      SSGP.items.updateBoxes(state, dt);
      SSGP.items.updateProjectiles(state, dt);
      SSGP.items.updateSlicks(state, dt);

      if (player.shield > 0) player.shield -= dt;
      if (player.boost > 0 && Math.random() < 0.6) {
        addParticle({
          x: 640 + (Math.random() - 0.5) * 260, y: 690,
          vx: (Math.random() - 0.5) * 40, vy: 60,
          gravity: 0, life: 0.3, size: 5 + Math.random() * 6,
          color: 'rgba(140,240,255,0.8)', shape: 'circle'
        });
      }
      SSGP.audio.engine(speedPercent, player.boost > 0, true);
      if (state.phase === 'finished' && Math.random() < dt * 2.2) state.fx.confetti(14);
    }
  }

  function draw() {
    SSGP.render.render(ctx, state);
    if (state.phase === 'title') {
      SSGP.hud.drawTitle(ctx, state);
    } else {
      SSGP.hud.drawHud(ctx, state);
      if (state.phase === 'countdown') SSGP.hud.drawCountdown(ctx, state);
      if (state.phase === 'finished') SSGP.hud.drawResults(ctx, state, state.shotMode === 'finish');
      if (state.paused) SSGP.hud.drawPause(ctx);
    }
  }

  // ---- Input ---------------------------------------------------------------------
  var KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'drift'
  };

  function primaryAction() {
    SSGP.audio.ensure();
    if (state.phase === 'title') startCountdown();
    else if (state.phase === 'finished') startCountdown();
    else if (state.phase === 'racing' && !state.paused) SSGP.items.useItem(state, state.player);
  }

  window.addEventListener('keydown', function (ev) {
    if (KEYMAP[ev.code]) {
      state.input[KEYMAP[ev.code]] = true;
      ev.preventDefault();
    }
    SSGP.audio.ensure();
    if (ev.code === 'Enter') {
      if (state.phase === 'title' || state.phase === 'finished') startCountdown();
    } else if (ev.code === 'KeyE' || ev.code === 'ControlLeft' || ev.code === 'ControlRight') {
      if (state.phase === 'racing' && !state.paused) SSGP.items.useItem(state, state.player);
    } else if (ev.code === 'KeyP' || ev.code === 'Escape') {
      if (state.phase === 'racing' || state.phase === 'countdown') state.paused = !state.paused;
    } else if (ev.code === 'KeyM') {
      SSGP.audio.setMuted(!SSGP.audio.isMuted());
    } else if (ev.code === 'KeyR') {
      if (state.paused || state.phase === 'finished') startCountdown();
    }
  });
  window.addEventListener('keyup', function (ev) {
    if (KEYMAP[ev.code]) state.input[KEYMAP[ev.code]] = false;
  });
  canvas.addEventListener('mousedown', function () { primaryAction(); });
  canvas.addEventListener('touchstart', function (ev) {
    ev.preventDefault();
    primaryAction();
  }, { passive: false });

  // ---- Deterministic screenshot staging -------------------------------------------
  // Each ?shot= scene is built from the real race state and renderer, seeded
  // by fixed placements, painted synchronously, then flagged ready.
  function stageShot(name) {
    state.shotMode = name;
    resetRace();
    var player = state.player;
    var rivals = state.karts.slice(1);
    function setKart(kart, dist, x, speedFrac) {
      kart.dist = dist;
      kart.x = x;
      kart.speed = track.maxSpeed * (speedFrac === undefined ? 0.85 : speedFrac);
      kart.steerVis = 0;
    }

    if (name === 'grid') {
      // Player at the back of the grid so all eight karts are in frame,
      // gantry ahead, countdown showing 2.
      state.phase = 'countdown';
      state.countdown = 2.35;
      state.raceTime = 0;
      var slots = [
        [-0.5, 3100], [0.5, 3100], [-0.5, 2480], [0.5, 2480],
        [-0.5, 1860], [0.5, 1860], [-0.5, 1240]
      ];
      rivals.forEach(function (kart, i) {
        setKart(kart, -3600 + slots[i][1], slots[i][0], 0);
      });
      setKart(player, -3600, 0.12, 0);
      player.lap = 1;
    } else if (name === 'cover') {
      // Mid-race drift on lap 2: rivals alongside and ahead, item row and a
      // boost pad in view, rocket in hand.
      state.phase = 'racing';
      var rowSeg = track.boostStarts[1]; // boost pad strip shares this stretch with an item row
      var base = track.trackLength + (rowSeg - 10) * track.segLen;
      state.raceTime = 38.4;
      setKart(player, base, -0.18, 0.94);
      player.lap = 2;
      player.bestLap = 16.9;
      player.item = 'ROCKET';
      player.drifting = true;
      player.driftDir = 1;
      player.driftTime = 0.9;
      player.steerVis = 0.85;
      setKart(rivals[0], base + 1350, 0.6, 0.95);
      setKart(rivals[1], base + 2150, -0.5, 0.94);
      setKart(rivals[2], base + 3300, 0.18, 0.96);
      setKart(rivals[3], base - 950, 0.55, 0.93);
      setKart(rivals[4], base - 2100, -0.4, 0.92);
      setKart(rivals[5], base - 3400, 0.3, 0.9);
      setKart(rivals[6], base - 4800, -0.2, 0.88);
      rivals.forEach(function (k) { k.lap = 2; });
      // Light the boost pad ahead and seed drift sparks and smoke.
      for (var i = 0; i < 90; i++) state.fx.driftSparks(player);
      state.banner = '';
      state.bannerTime = 0;
    } else if (name === 'items') {
      // Shield up, rocket mid-flight, a rival spinning, item row ahead.
      state.phase = 'racing';
      var rowSeg2 = track.boxRows[5];
      var base2 = track.trackLength * 1 + (rowSeg2 - 20) * track.segLen;
      state.raceTime = 47.7;
      setKart(player, base2, 0.12, 0.9);
      player.lap = 2;
      player.bestLap = 16.4;
      player.item = 'OIL';
      player.shield = 6;
      setKart(rivals[0], base2 + 2600, -0.35, 0.55);
      rivals[0].spin = 1.2;
      rivals[0].spinAngle = 2.4;
      setKart(rivals[1], base2 + 4400, 0.45, 0.95);
      setKart(rivals[2], base2 + 1500, 0.62, 0.92);
      setKart(rivals[3], base2 - 1200, -0.5, 0.91);
      setKart(rivals[4], base2 - 2600, 0.25, 0.9);
      setKart(rivals[5], base2 - 4100, -0.3, 0.88);
      setKart(rivals[6], base2 - 5600, 0.4, 0.86);
      rivals.forEach(function (k) { k.lap = 2; });
      state.projectiles.push({
        dist: base2 + 1750, x: 0.05, speed: track.maxSpeed * 1.5,
        owner: player, target: rivals[1], life: 5
      });
      state.slicks.push({ dist: base2 + 2050, x: -0.72, owner: rivals[3], age: 3, life: 20 });
      state.fx.spinStars(rivals[0]);
      state.banner = 'MIRA SPUN!';
      state.bannerTime = 1.1;
    } else if (name === 'finish') {
      // Crossing the line first on lap 3: gantry, confetti, standings panel.
      state.phase = 'finished';
      var base3 = track.trackLength * 3 - 1650;
      state.raceTime = 52.3;
      setKart(player, base3, -0.1, 0.97);
      player.lap = 3;
      player.bestLap = 15.8;
      player.finished = true;
      player.finishTime = 52.3;
      player.boost = 0.8;
      var gaps = [1500, 2900, 4300, 6100, 8200, 10500, 13200];
      rivals.forEach(function (kart, i) {
        setKart(kart, base3 - gaps[i], (i % 2 === 0 ? 0.45 : -0.45), 0.9);
        kart.lap = 3;
        kart.finished = i < 2;
        kart.finishTime = i < 2 ? 52.3 + gaps[i] / (track.maxSpeed * 0.9) : null;
      });
      state.fx.confetti(170);
      for (var j = 0; j < 40; j++) updateParticles(1 / 30);
      state.banner = '';
      state.bannerTime = 0;
    }
    state.time = 12.5;
    draw();
    window.__shotReady = true;
  }

  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  if (shot) {
    stageShot(shot);
  } else {
    resetRace();
    state.phase = 'title';
    player_title_setup();
    var last = performance.now();
    function frame(now) {
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!state.paused) update(dt);
      draw();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function player_title_setup() {
    state.player.dist = 4000;
    state.player.x = 0;
    state.player.speed = track.maxSpeed * 0.55;
  }

  // Exposed for debugging in the console; not used by gameplay.
  window.__ssgp = state;
})();
