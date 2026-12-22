// Sunset Slipstream GP - procedural WebAudio sound. No audio files, no network.
// Everything is synthesized with oscillators and filtered noise, and the context
// is only created after a user gesture (click or key press).
(function () {
  'use strict';
  var ctx = null;
  var master = null;
  var engineOsc = null;
  var engineOsc2 = null;
  var engineGain = null;
  var muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    // Engine: two detuned sawtooths through a lowpass, pitch tied to speed.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 28;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    filter.Q.value = 2;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol || 0.2, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, slideTo) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 900, t0);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    filter.Q.value = 0.8;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.2, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
  }

  window.SSGP = window.SSGP || {};
  window.SSGP.audio = {
    ensure: ensure,
    setMuted: function (m) {
      muted = !!m;
      if (master) master.gain.value = muted ? 0 : 0.55;
    },
    isMuted: function () { return muted; },
    engine: function (speedPercent, boosting, running) {
      if (!ctx) return;
      var base = 52 + speedPercent * 165 + (boosting ? 38 : 0);
      engineOsc.frequency.setTargetAtTime(base, ctx.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(base * 0.5 + 3, ctx.currentTime, 0.06);
      var vol = running && !muted ? 0.028 + speedPercent * 0.05 : 0;
      engineGain.gain.setTargetAtTime(vol, ctx.currentTime, 0.09);
    },
    beep: function (go) {
      if (go) { tone(880, 0.45, 'square', 0.16); tone(1320, 0.45, 'sine', 0.1); }
      else tone(440, 0.22, 'square', 0.14);
    },
    chime: function () {
      tone(1046, 0.14, 'sine', 0.18);
      tone(1568, 0.2, 'sine', 0.16, null, 0.09);
    },
    boost: function () { noise(0.55, 0.3, 500, 2600); tone(220, 0.5, 'sawtooth', 0.07, 660); },
    drift: function () { noise(0.16, 0.05, 2400, 1800); },
    bump: function () { tone(90, 0.16, 'sine', 0.3, 45); noise(0.1, 0.14, 300); },
    spin: function () { tone(700, 0.6, 'triangle', 0.2, 140); noise(0.4, 0.12, 1200, 300); },
    rocket: function () { noise(0.7, 0.22, 700, 3200); },
    shield: function () { tone(523, 0.3, 'sine', 0.16, 784); },
    oil: function () { tone(300, 0.25, 'sine', 0.14, 120); },
    lap: function () {
      tone(784, 0.16, 'square', 0.12);
      tone(1046, 0.24, 'square', 0.12, null, 0.14);
    },
    fanfare: function () {
      var notes = [523, 659, 784, 1046, 784, 1046];
      for (var i = 0; i < notes.length; i++) tone(notes[i], 0.32, 'square', 0.13, null, i * 0.16);
    }
  };
})();
