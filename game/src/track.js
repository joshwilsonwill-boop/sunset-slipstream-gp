// Sunset Slipstream GP - circuit definition and road building.
// The coastal circuit is a loop of fixed-length segments. Each segment knows
// its curve, its start and end heights, the scenery standing beside it, any
// item boxes floating over it, and whether it is a boost pad, the shortcut
// sand spit, or part of the start/finish area.
(function () {
  'use strict';
  window.SSGP = window.SSGP || {};

  var SEG_LEN = 200;          // world units per segment
  var RUMBLE = 3;             // segments per red/white kerb stripe
  var ROAD_WIDTH = 2000;      // half-width of the asphalt in world units
  var CAMERA_HEIGHT = 1050;
  var CAMERA_DEPTH = 0.84;
  var DRAW_DISTANCE = 140;    // segments drawn ahead of the camera
  var PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
  var MAX_SPEED = SEG_LEN * 62;

  // Deterministic pseudo-random generator so scenery is identical every run.
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function lastY(segments) {
    if (segments.length === 0) return 0;
    return segments[segments.length - 1].p2.world.y;
  }

  function easeIn(a, b, t) { return a + (b - a) * t * t; }
  function easeInOut(a, b, t) { return a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5); }

  function addSegment(segments, curve, y) {
    var n = segments.length;
    segments.push({
      index: n,
      curve: curve,
      p1: { world: { x: 0, y: lastY(segments), z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      alt: Math.floor(n / RUMBLE) % 2 === 0,
      sprites: [],
      boxes: [],
      boostPad: false,
      shortcut: false,
      coastal: true,
      fog: 0,
      clip: 0,
      looped: false
    });
  }

  function addRoad(segments, enter, hold, leave, curve, dy) {
    var startY = lastY(segments);
    var endY = startY + dy * SEG_LEN;
    var total = enter + hold + leave;
    var n;
    for (n = 0; n < enter; n++) {
      addSegment(segments, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    }
    for (n = 0; n < hold; n++) {
      addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
    }
    for (n = 0; n < leave; n++) {
      addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
    }
  }

  function addStraight(segments, num, dy) { addRoad(segments, num, num, num, 0, dy || 0); }
  function addHill(segments, num, dy) { addRoad(segments, num, num, num, 0, dy); }
  function addCurve(segments, num, curve, dy) { addRoad(segments, num, num, num, curve, dy || 0); }
  function addSCurves(segments) {
    addRoad(segments, 14, 14, 14, -2.2, 6);
    addRoad(segments, 14, 14, 14, 2.6, -4);
    addRoad(segments, 14, 14, 14, -1.8, 2);
    addRoad(segments, 14, 14, 14, 2.0, -4);
  }

  // The lap: start straight past the grandstand, a sweeping right along the
  // sea, S-curves through the palms, a climb to the lighthouse hairpin (with
  // the sand-spit shortcut cutting across it), a fast downhill, a rock-arch
  // chicane, and a final banked left back to the gantry.
  function buildTrack() {
    var segments = [];
    addStraight(segments, 16, 0);            // start/finish straight
    addCurve(segments, 22, 1.6, 4);          // gentle right, sea on the left
    addStraight(segments, 10, 2);
    addCurve(segments, 20, -2.4, 6);         // left sweeper climbing
    addSCurves(segments);                    // palm S-curves
    addHill(segments, 16, 14);               // climb toward the lighthouse
    addCurve(segments, 18, 3.4, 4);          // tight right hairpin (shortcut inside)
    addCurve(segments, 14, 2.2, -6);         // hairpin exit, dropping
    addStraight(segments, 12, -10);          // downhill blast
    addCurve(segments, 20, -2.8, -6);        // fast left downhill
    addHill(segments, 14, -8);
    addCurve(segments, 16, 2.4, 0);          // rock arch chicane, right
    addCurve(segments, 16, -2.4, 2);         // chicane, left
    addStraight(segments, 12, 4);
    addCurve(segments, 24, -3.0, 6);         // final banked left
    addCurve(segments, 16, 1.2, -4);         // unwind onto the straight
    // Close the loop smoothly back to height zero.
    var dy = -lastY(segments) / SEG_LEN;
    addRoad(segments, 12, 12, 12, 0, dy);

    var total = segments.length;
    var rng = makeRng(20261222);
    var i, seg;

    // Item box rows: three boxes across the road, roughly every 80 segments.
    var boxRows = [];
    for (i = 40; i < total - 10; i += 80) {
      boxRows.push(i);
      [-0.62, 0, 0.62].forEach(function (offset) {
        segments[i].boxes.push({ offset: offset, active: true, respawn: 0, row: i });
      });
    }

    // Boost pads: two strips, on the downhill blast and the final left exit.
    var boostStarts = [Math.floor(total * 0.52), Math.floor(total * 0.89)];
    boostStarts.forEach(function (start) {
      for (var k = 0; k < 5; k++) segments[(start + k) % total].boostPad = true;
    });

    // Shortcut: the inside of the lighthouse hairpin. The hairpin is the
    // tight right curve; find its strongest-curve stretch and mark the sand
    // spit on its inside (right side, positive offset) as shortcut ground.
    var hairpinStart = -1;
    for (i = 0; i < total; i++) {
      if (segments[i].curve > 3.1) { hairpinStart = i; break; }
    }
    var shortcutStart = hairpinStart;
    if (hairpinStart >= 0) {
      for (i = hairpinStart - 4; i < hairpinStart + 34 && i < total; i++) {
        if (i >= 0) segments[i].shortcut = true;
      }
      // A rock arch and a hand-painted sign mark the cut.
      segments[hairpinStart + 2].sprites.push({ type: 'arch', offset: 1.9, scale: 1.5 });
      segments[hairpinStart - 6].sprites.push({ type: 'sign', offset: 1.45, scale: 1, text: 'SHORT CUT' });
      segments[hairpinStart + 30].sprites.push({ type: 'sign', offset: 1.45, scale: 1, text: 'MERGE' });
    }

    // Start/finish dressing: gantry over segment 2, chequered line at 0-2,
    // grandstand and banners along the straight.
    segments[2].sprites.push({ type: 'gantry', offset: 0, scale: 1 });
    segments[6].sprites.push({ type: 'grandstand', offset: -2.6, scale: 1.6 });
    segments[14].sprites.push({ type: 'grandstand', offset: 2.6, scale: 1.6 });
    segments[10].sprites.push({ type: 'banner', offset: -1.7, scale: 1, text: 'SLIPSTREAM GP' });
    segments[22].sprites.push({ type: 'banner', offset: 1.7, scale: 1, text: 'SUNSET BAY' });
    segments[total - 14].sprites.push({ type: 'banner', offset: -1.7, scale: 1, text: 'FINAL TURN' });

    // Lighthouse on the climb, visible for a long stretch.
    var lighthouseAt = Math.max(30, hairpinStart - 46);
    segments[lighthouseAt].sprites.push({ type: 'lighthouse', offset: -2.9, scale: 2.2 });
    segments[lighthouseAt + 40].sprites.push({ type: 'lighthouse', offset: 3.1, scale: 1.7 });

    // Rock arches over the chicane.
    var archAt = Math.floor(total * 0.68);
    segments[archAt].sprites.push({ type: 'arch', offset: 0, scale: 1.9 });
    segments[archAt + 26].sprites.push({ type: 'arch', offset: 0, scale: 1.7 });

    // Procedural roadside dressing: palms, rocks, signs, banners, lamps.
    var types = ['palm', 'palm', 'palm', 'rock', 'sign', 'lamp', 'palm', 'banner'];
    var signWords = ['SUNSET BAY', 'DRIFT!', 'BOOST', 'TURBO', 'COAST RD', 'GO GO GO', 'SLIPSTREAM', 'BAY GP'];
    for (i = 8; i < total; i += 2) {
      seg = segments[i];
      if (rng() < 0.72) {
        var type = types[Math.floor(rng() * types.length)];
        var side = rng() < 0.5 ? -1 : 1;
        var sprite = {
          type: type,
          offset: side * (1.35 + rng() * 1.5),
          scale: 0.8 + rng() * 0.7
        };
        if (type === 'sign' || type === 'banner') {
          sprite.text = signWords[Math.floor(rng() * signWords.length)];
        }
        seg.sprites.push(sprite);
      }
      if (rng() < 0.3) {
        seg.sprites.push({
          type: 'palm',
          offset: (rng() < 0.5 ? -1 : 1) * (2.2 + rng() * 1.6),
          scale: 0.9 + rng() * 0.9
        });
      }
    }

    return {
      segments: segments,
      segLen: SEG_LEN,
      roadWidth: ROAD_WIDTH,
      rumble: RUMBLE,
      cameraHeight: CAMERA_HEIGHT,
      cameraDepth: CAMERA_DEPTH,
      drawDistance: DRAW_DISTANCE,
      playerZ: PLAYER_Z,
      maxSpeed: MAX_SPEED,
      trackLength: total * SEG_LEN,
      boxRows: boxRows,
      boostStarts: boostStarts,
      shortcutStart: shortcutStart
    };
  }

  function findSegment(track, z) {
    var n = track.segments.length;
    var idx = Math.floor(z / track.segLen) % n;
    if (idx < 0) idx += n;
    return track.segments[idx];
  }

  window.SSGP.track = {
    build: buildTrack,
    findSegment: findSegment,
    SEG_LEN: SEG_LEN,
    MAX_SPEED: MAX_SPEED
  };
})();
