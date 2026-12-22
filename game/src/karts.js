// Sunset Slipstream GP - kart definitions, player physics and rival AI.
// A kart's race progress is its total distance travelled (dist), which may be
// negative on the starting grid behind the line. Lateral position x is in
// road half-widths: -1..1 is asphalt, beyond that is sand, beyond 2.25 is
// the barrier.
(function () {
  'use strict';
  window.SSGP = window.SSGP || {};

  var RIVALS = [
    { name: 'MIRA', color: '#e63b7a', dark: '#8f1d47', pace: 0.995 },
    { name: 'KOBO', color: '#2ea8e0', dark: '#16658c', pace: 0.985 },
    { name: 'ZURI', color: '#f2b705', dark: '#9c7403', pace: 0.975 },
    { name: 'TARO', color: '#37c978', dark: '#1d7a47', pace: 0.965 },
    { name: 'LENA', color: '#9b5de5', dark: '#5d3396', pace: 0.955 },
    { name: 'OMAR', color: '#f97316', dark: '#9a4508', pace: 0.945 },
    { name: 'PIA', color: '#e8e8ec', dark: '#8a8a94', pace: 0.935 }
  ];

  function makeKart(name, color, dark, isPlayer, pace) {
    return {
      name: name,
      color: color,
      dark: dark,
      isPlayer: !!isPlayer,
      pace: pace || 1,
      dist: 0,
      x: 0,
      speed: 0,
      steerVis: 0,
      item: null,
      shield: 0,        // seconds of shield remaining
      boost: 0,         // seconds of boost remaining
      spin: 0,          // seconds of spin-out remaining
      spinAngle: 0,
      driftTime: 0,
      drifting: false,
      driftDir: 0,
      offroad: false,
      finished: false,
      finishTime: null,
      lap: 1,
      lapStart: 0,
      bestLap: null,
      lastLap: null,
      aiPhase: Math.random() * Math.PI * 2,
      aiItemTimer: 2 + Math.random() * 4,
      wobble: Math.random() * 10
    };
  }

  function createField() {
    var player = makeKart('YOU', '#e63b2e', '#8f1d14', true, 1);
    var karts = [player];
    RIVALS.forEach(function (r) { karts.push(makeKart(r.name, r.color, r.dark, false, r.pace)); });
    return { player: player, karts: karts };
  }

  // Grid: two columns behind the line. Player starts 5th, so there is real
  // work to do, but the leaders are close enough to catch with items.
  function placeOnGrid(field) {
    var order = [1, 2, 3, 4, 0, 5, 6, 7]; // indexes into karts, front to back
    order.forEach(function (kartIdx, slot) {
      var kart = field.karts[kartIdx];
      var row = Math.floor(slot / 2);
      kart.dist = -700 - row * 620;
      kart.x = slot % 2 === 0 ? -0.45 : 0.45;
      kart.speed = 0;
      kart.item = null;
      kart.shield = 0;
      kart.boost = 0;
      kart.spin = 0;
      kart.driftTime = 0;
      kart.drifting = false;
      kart.finished = false;
      kart.finishTime = null;
      kart.lap = 1;
      kart.lapStart = 0;
      kart.bestLap = null;
      kart.lastLap = null;
    });
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // Player driving model. input: {left,right,up,down,drift}
  function updatePlayer(state, dt) {
    var track = state.track;
    var p = state.player;
    var input = state.input;
    var maxSpeed = track.maxSpeed;
    var speedPercent = p.speed / maxSpeed;
    var segment = window.SSGP.track.findSegment(track, p.dist);
    var startSegment = segment;

    var steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    p.steerVis += (steerInput - p.steerVis) * Math.min(1, dt * 10);

    if (p.spin > 0) {
      p.spin -= dt;
      p.spinAngle += dt * 14;
      p.speed = Math.max(0, p.speed - maxSpeed * 1.4 * dt);
      p.drifting = false;
      p.driftTime = 0;
    } else {
      // Steering: quick at mid speed, calmer flat out, useless at a crawl.
      var steerPower = 2.35 * (0.25 + 0.75 * Math.min(1, speedPercent * 1.6));
      if (p.drifting) steerPower *= 1.35;
      var dx = steerInput * steerPower * dt;
      p.x += dx;

      // Centrifugal push from the curve.
      var centrifugal = 0.31;
      if (segment.shortcut && p.x > 0.9) centrifugal *= 0.35; // the cut straightens the hairpin
      p.x -= dx * speedPercent * segment.curve * centrifugal * 2.2;

      // Drift: hold drift while steering at speed to charge a mini-turbo.
      var wantDrift = input.drift && steerInput !== 0 && speedPercent > 0.42;
      if (wantDrift) {
        if (!p.drifting) { p.drifting = true; p.driftDir = steerInput; p.driftTime = 0; }
        p.driftTime += dt;
        p.speed -= maxSpeed * 0.06 * dt;
        if (Math.random() < 0.7) state.fx.driftSparks(p);
        if (Math.random() < 0.25) window.SSGP.audio.drift();
      } else if (p.drifting) {
        p.drifting = false;
        if (p.driftTime > 1.15) {
          p.boost = Math.max(p.boost, 0.9);
          state.banner = 'MINI-TURBO!';
          state.bannerTime = 0.9;
          window.SSGP.audio.boost();
        } else if (p.driftTime > 0.55) {
          p.boost = Math.max(p.boost, 0.6);
          window.SSGP.audio.boost();
        }
        p.driftTime = 0;
      }
    }

    // Throttle, brake and reverse.
    var boosting = p.boost > 0;
    if (boosting) p.boost -= dt;
    var topSpeed = maxSpeed * (boosting ? 1.24 : 1);
    var onShortcut = segment.shortcut && p.x > 0.95 && p.x < 2.25;
    p.offroad = Math.abs(p.x) > 1.02 && !onShortcut;
    if (segment.boostPad && Math.abs(p.x) < 0.85 && p.speed > maxSpeed * 0.3) {
      if (p.boost < 0.55) { p.boost = 0.55; window.SSGP.audio.boost(); }
      boosting = true;
      topSpeed = maxSpeed * 1.24;
    }
    if (state.phase === 'racing' || state.phase === 'finished') {
      if (input.up) {
        p.speed += maxSpeed * (boosting ? 0.85 : 0.52) * dt;
      } else if (input.down) {
        if (p.speed > maxSpeed * 0.04) p.speed -= maxSpeed * 1.15 * dt;
        else p.speed = Math.max(-maxSpeed * 0.22, p.speed - maxSpeed * 0.4 * dt);
      } else {
        p.speed -= maxSpeed * 0.22 * dt;
        if (p.speed < 0 && !input.down) p.speed = Math.min(0, p.speed + maxSpeed * 0.5 * dt);
      }
    }
    if (p.offroad && p.speed > maxSpeed * 0.34) {
      p.speed -= maxSpeed * 0.95 * dt; // sand and grass drag hard
      if (Math.random() < 0.5) state.fx.dust(p);
    }
    if (onShortcut && input.up) p.speed += maxSpeed * 0.1 * dt; // clean cut rewards you
    p.speed = clamp(p.speed, -maxSpeed * 0.22, topSpeed);
    if (!boosting && p.speed > maxSpeed) p.speed = Math.max(maxSpeed, p.speed - maxSpeed * 0.8 * dt);

    // Barrier bumps.
    if (p.x < -2.25 || p.x > 2.25) {
      p.x = clamp(p.x, -2.25, 2.25);
      if (Math.abs(p.speed) > maxSpeed * 0.25) {
        p.speed *= 0.55;
        state.shake = Math.max(state.shake, 0.35);
        window.SSGP.audio.bump();
        state.fx.dust(p);
      }
    }

    p.dist += p.speed * dt;
    return { segment: segment, startSegment: startSegment };
  }

  // Rival AI: follow a racing line that leans into curves, vary pace with a
  // slow sine, rubber-band mildly toward the player, slow for tight curves,
  // and occasionally take the shortcut.
  function updateRival(state, kart, dt) {
    var track = state.track;
    var maxSpeed = track.maxSpeed;
    var segment = window.SSGP.track.findSegment(track, kart.dist);
    var ahead = window.SSGP.track.findSegment(track, kart.dist + track.segLen * 14);

    if (kart.spin > 0) {
      kart.spin -= dt;
      kart.spinAngle += dt * 14;
      kart.speed = Math.max(0, kart.speed - maxSpeed * 1.5 * dt);
    } else {
      var curveAhead = Math.max(Math.abs(segment.curve), Math.abs(ahead.curve));
      var target = maxSpeed * kart.pace;
      target *= 1 - Math.min(0.18, curveAhead * 0.04);
      target *= 1 + Math.sin(state.time * 0.35 + kart.aiPhase) * 0.025;
      // Mild rubber-banding keeps the pack honest without teleporting anyone.
      var gap = kart.dist - state.player.dist;
      if (gap > 6000) target *= 0.96;
      else if (gap < -4000) target *= 1.1;
      if (kart.boost > 0) { kart.boost -= dt; target = maxSpeed * 1.28; }
      if (segment.boostPad && Math.abs(kart.x) < 0.85) kart.boost = Math.max(kart.boost, 0.5);
      var accel = kart.speed < target ? maxSpeed * 0.5 : maxSpeed * 0.9;
      kart.speed += clamp(target - kart.speed, -accel * dt, accel * dt);
    }
    if (kart.shield > 0) kart.shield -= dt;

    // Racing line: apex on the inside of the curve ahead, plus personal wobble.
    var lineTarget = clamp(-ahead.curve * 0.22, -0.68, 0.68);
    lineTarget += Math.sin(kart.dist * 0.00012 + kart.aiPhase) * 0.22;
    if (segment.shortcut && kart.pace > 0.93) lineTarget = 1.55; // brave rivals cut the hairpin
    // Avoid the kart directly ahead by shifting sideways.
    state.karts.forEach(function (other) {
      if (other === kart) return;
      var dz = other.dist - kart.dist;
      if (dz > 0 && dz < 900 && Math.abs(other.x - kart.x) < 0.5) {
        lineTarget = clamp(kart.x + (kart.x <= other.x ? -0.75 : 0.75), -0.85, 0.85);
      }
    });
    var steerRate = 1.5 * dt * (0.4 + kart.speed / maxSpeed);
    kart.x += clamp(lineTarget - kart.x, -steerRate, steerRate);
    kart.steerVis = clamp((lineTarget - kart.x) * 2, -1, 1);
    kart.offroad = Math.abs(kart.x) > 1.02 && !(segment.shortcut && kart.x > 0.95);
    if (kart.offroad && kart.speed > maxSpeed * 0.4) kart.speed -= maxSpeed * 0.7 * dt;
    kart.x = clamp(kart.x, -2.2, 2.2);
    kart.dist += kart.speed * dt;
  }

  // Kart-to-kart bumps: overlapping karts shove each other and trade speed.
  function resolveBumps(state) {
    var karts = state.karts;
    for (var i = 0; i < karts.length; i++) {
      for (var j = i + 1; j < karts.length; j++) {
        var a = karts[i];
        var b = karts[j];
        var dz = a.dist - b.dist;
        if (Math.abs(dz) < 330 && Math.abs(a.x - b.x) < 0.42) {
          var push = (a.x <= b.x ? -1 : 1) * 0.035;
          a.x = clamp(a.x + push, -2.25, 2.25);
          b.x = clamp(b.x - push, -2.25, 2.25);
          var faster = a.speed > b.speed ? a : b;
          var slower = faster === a ? b : a;
          if (Math.abs(dz) < 200) {
            faster.speed = Math.max(slower.speed * 0.92, faster.speed * 0.9);
            if (a.isPlayer || b.isPlayer) {
              state.shake = Math.max(state.shake, 0.22);
              window.SSGP.audio.bump();
            }
          }
        }
      }
    }
  }

  function standings(karts) {
    return karts.slice().sort(function (a, b) {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.dist - a.dist;
    });
  }

  window.SSGP.karts = {
    createField: createField,
    placeOnGrid: placeOnGrid,
    updatePlayer: updatePlayer,
    updateRival: updateRival,
    resolveBumps: resolveBumps,
    standings: standings,
    clamp: clamp
  };
})();
