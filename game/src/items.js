// Sunset Slipstream GP - item boxes and item effects.
// Four items, each with a real effect: BOOST (burst of speed), SHIELD (bubble
// that blocks one hit), ROCKET (homes to the kart ahead and spins it exactly
// once), OIL (slick dropped behind that spins karts crossing it). Rivals pick
// up and use items on the same rules as the player.
(function () {
  'use strict';
  window.SSGP = window.SSGP || {};

  var ITEMS = ['BOOST', 'SHIELD', 'ROCKET', 'OIL'];
  var LABELS = { BOOST: 'TURBO', SHIELD: 'SHIELD', ROCKET: 'ROCKET', OIL: 'OIL SLICK' };

  function randomItem(state, kart) {
    // Catch-up weighting: karts at the back draw stronger items more often.
    var order = window.SSGP.karts.standings(state.karts);
    var pos = order.indexOf(kart); // 0 = leading
    var weights = pos <= 1 ? [3, 3, 1.2, 2.4] : pos <= 4 ? [2.4, 2, 2.4, 2] : [2.6, 1.4, 3.2, 1.2];
    var total = weights.reduce(function (a, b) { return a + b; }, 0);
    var roll = Math.random() * total;
    for (var i = 0; i < ITEMS.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return ITEMS[i];
    }
    return 'BOOST';
  }

  // Check every kart against the item boxes on the segment it just crossed.
  function checkPickups(state, kart, prevDist) {
    if (kart.item || kart.spin > 0) return;
    var track = state.track;
    var segIdx = Math.floor(kart.dist / track.segLen);
    var prevIdx = Math.floor(prevDist / track.segLen);
    if (segIdx === prevIdx) return;
    var segment = window.SSGP.track.findSegment(track, kart.dist);
    for (var i = 0; i < segment.boxes.length; i++) {
      var box = segment.boxes[i];
      if (box.active && Math.abs(kart.x - box.offset) < 0.42) {
        box.active = false;
        box.respawn = 6;
        kart.item = randomItem(state, kart);
        if (kart.isPlayer) {
          state.banner = LABELS[kart.item] + '!';
          state.bannerTime = 1.1;
          window.SSGP.audio.chime();
        }
        return;
      }
    }
  }

  function updateBoxes(state, dt) {
    state.track.segments.forEach(function (segment) {
      segment.boxes.forEach(function (box) {
        if (!box.active) {
          box.respawn -= dt;
          if (box.respawn <= 0) box.active = true;
        }
      });
    });
  }

  function kartAhead(state, kart) {
    var best = null;
    var bestGap = Infinity;
    state.karts.forEach(function (other) {
      if (other === kart || other.finished) return;
      var gap = other.dist - kart.dist;
      if (gap > 200 && gap < bestGap) { bestGap = gap; best = other; }
    });
    return best;
  }

  function spinKart(state, kart, source) {
    if (kart.shield > 0) {
      kart.shield = 0;
      if (kart.isPlayer) {
        state.banner = 'SHIELD BLOCKED IT!';
        state.bannerTime = 1.2;
        window.SSGP.audio.shield();
      }
      return false;
    }
    if (kart.spin > 0) return false; // one hit, one spin, never a chain
    kart.spin = 1.35;
    kart.spinAngle = 0;
    kart.drifting = false;
    kart.driftTime = 0;
    if (kart.isPlayer) {
      state.banner = 'SPUN OUT!';
      state.bannerTime = 1.3;
      state.shake = Math.max(state.shake, 0.5);
      window.SSGP.audio.spin();
    } else if (source && source.isPlayer) {
      state.banner = kart.name + ' SPUN!';
      state.bannerTime = 1.2;
      window.SSGP.audio.spin();
    }
    state.fx.spinStars(kart);
    return true;
  }

  function useItem(state, kart) {
    if (!kart.item || kart.spin > 0) return;
    var item = kart.item;
    kart.item = null;
    if (item === 'BOOST') {
      kart.boost = Math.max(kart.boost, 1.5);
      if (kart.isPlayer) window.SSGP.audio.boost();
    } else if (item === 'SHIELD') {
      kart.shield = 9;
      if (kart.isPlayer) window.SSGP.audio.shield();
    } else if (item === 'ROCKET') {
      var target = kartAhead(state, kart);
      state.projectiles.push({
        dist: kart.dist + 420,
        x: kart.x,
        speed: kart.speed + state.track.maxSpeed * 0.85,
        owner: kart,
        target: target,
        life: 6
      });
      if (kart.isPlayer || (target && target.isPlayer)) window.SSGP.audio.rocket();
    } else if (item === 'OIL') {
      state.slicks.push({ dist: kart.dist - 520, x: kart.x, owner: kart, age: 0, life: 25 });
      if (kart.isPlayer) window.SSGP.audio.oil();
    }
  }

  function updateProjectiles(state, dt) {
    var maxSpeed = state.track.maxSpeed;
    state.projectiles = state.projectiles.filter(function (proj) {
      proj.life -= dt;
      if (proj.life <= 0) return false;
      // Home sideways toward the target, keep a floor speed so it always arrives.
      if (proj.target && !proj.target.finished) {
        var dx = proj.target.x - proj.x;
        proj.x += Math.max(-2.2 * dt, Math.min(2.2 * dt, dx * 3 * dt));
        proj.speed = Math.max(proj.speed, proj.target.speed + maxSpeed * 0.38);
      }
      proj.dist += proj.speed * dt;
      if (Math.random() < 0.8) state.fx.rocketTrail(proj);
      var hit = null;
      state.karts.forEach(function (kart) {
        if (kart === proj.owner || kart.finished) return;
        if (Math.abs(kart.dist - proj.dist) < 340 && Math.abs(kart.x - proj.x) < 0.5) hit = kart;
      });
      if (hit) {
        spinKart(state, hit, proj.owner);
        state.fx.burst(hit);
        return false;
      }
      return true;
    });
  }

  function updateSlicks(state, dt) {
    state.slicks = state.slicks.filter(function (slick) {
      slick.age += dt;
      slick.life -= dt;
      if (slick.life <= 0) return false;
      var consumed = false;
      state.karts.forEach(function (kart) {
        if (consumed || kart.finished || kart.spin > 0) return;
        if (kart === slick.owner && slick.age < 2.5) return;
        if (Math.abs(kart.dist - slick.dist) < 300 && Math.abs(kart.x - slick.x) < 0.4) {
          if (spinKart(state, kart, slick.owner)) consumed = true;
          else if (kart.shield === 0) consumed = true;
        }
      });
      return !consumed;
    });
  }

  // Rival item brains: fire rockets when someone is in range ahead, drop oil
  // when chased, boost on straights, shield when leading.
  function updateRivalItems(state, kart, dt) {
    if (!kart.item || kart.spin > 0) return;
    kart.aiItemTimer -= dt;
    if (kart.aiItemTimer > 0) return;
    kart.aiItemTimer = 1.2 + Math.random() * 2.4;
    var ahead = kartAhead(state, kart);
    var gapAhead = ahead ? ahead.dist - kart.dist : Infinity;
    var chaser = null;
    state.karts.forEach(function (other) {
      var gap = kart.dist - other.dist;
      if (other !== kart && gap > 0 && gap < 2600) chaser = other;
    });
    var segment = window.SSGP.track.findSegment(state.track, kart.dist);
    if (kart.item === 'ROCKET' && gapAhead < 15000) useItem(state, kart);
    else if (kart.item === 'OIL' && chaser) useItem(state, kart);
    else if (kart.item === 'BOOST' && Math.abs(segment.curve) < 1.6) useItem(state, kart);
    else if (kart.item === 'SHIELD' && Math.random() < 0.7) useItem(state, kart);
    else if (Math.random() < 0.12) useItem(state, kart);
  }

  window.SSGP.items = {
    ITEMS: ITEMS,
    LABELS: LABELS,
    checkPickups: checkPickups,
    updateBoxes: updateBoxes,
    useItem: useItem,
    updateProjectiles: updateProjectiles,
    updateSlicks: updateSlicks,
    updateRivalItems: updateRivalItems,
    spinKart: spinKart,
    kartAhead: kartAhead
  };
})();
