// ============================================================
//  SERPENT POMODORO — Motor de síntesis de audio ambiental
//  Web Audio API — sin archivos externos, sin permisos extra
//  Se carga en el background script (página persistente Firefox)
//  Ramon Perez · UOC PEC 3
// ============================================================
'use strict';

const ambientEngine = (() => {

  let audioCtx    = null;
  let masterGain  = null;
  let activeNodes = [];
  let _current    = null;
  let _volume     = 0.5;
  let _crackleId  = null;
  let _birdId     = null;

  // ── Contexto (creado lazy) ────────────────────────────────
  function getCtx() {
    if (!audioCtx) {
      audioCtx   = new AudioContext();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = _volume;
      masterGain.connect(audioCtx.destination);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  // ── Buffer de ruido blanco ────────────────────────────────
  function whiteBuf(ctx, seconds = 3) {
    const size = ctx.sampleRate * seconds;
    const buf  = ctx.createBuffer(1, size, ctx.sampleRate);
    const d    = buf.getChannelData(0);
    for (let i = 0; i < size; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Registrar nodos para poder detenerlos todos
  function reg(...nodes) { activeNodes.push(...nodes); }

  // ══════════════════════════════════════════════════════════
  //  🌧️  LLUVIA
  // ══════════════════════════════════════════════════════════
  function buildRain(ctx) {
    const src = ctx.createBufferSource();
    src.buffer = whiteBuf(ctx, 3);
    src.loop   = true;

    const lpf         = ctx.createBiquadFilter();
    lpf.type          = 'lowpass';
    lpf.frequency.value = 1100;
    lpf.Q.value       = 0.4;

    // LFO para variación natural de intensidad
    const lfo     = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type               = 'sine';
    lfo.frequency.value    = 0.09;
    lfoGain.gain.value     = 320;
    lfo.connect(lfoGain);
    lfoGain.connect(lpf.frequency);
    lfo.start();

    const g = ctx.createGain();
    g.gain.value = 1.1;

    src.connect(lpf);
    lpf.connect(g);
    g.connect(masterGain);
    src.start();

    reg(src, lpf, lfo, lfoGain, g);
  }

  // ══════════════════════════════════════════════════════════
  //  🔥  CHIMENEA  (ruido base + crepiteos aleatorios)
  // ══════════════════════════════════════════════════════════
  function buildFire(ctx) {
    const src = ctx.createBufferSource();
    src.buffer = whiteBuf(ctx, 4);
    src.loop   = true;

    const lpf           = ctx.createBiquadFilter();
    lpf.type            = 'lowpass';
    lpf.frequency.value = 310;
    lpf.Q.value         = 2.5;

    const baseGain       = ctx.createGain();
    baseGain.gain.value  = 0.55;

    src.connect(lpf);
    lpf.connect(baseGain);
    baseGain.connect(masterGain);
    src.start();

    // Tono suave de brasas
    const osc      = ctx.createOscillator();
    const oscGain  = ctx.createGain();
    osc.type            = 'sine';
    osc.frequency.value = 58;
    oscGain.gain.value  = 0.07;
    osc.connect(oscGain);
    oscGain.connect(masterGain);
    osc.start();

    reg(src, lpf, baseGain, osc, oscGain);
    scheduleCrackle(ctx);
  }

  function scheduleCrackle(ctx) {
    if (_current !== 'fire') return;
    const wait = 500 + Math.random() * 3000;
    _crackleId = setTimeout(() => {
      if (_current !== 'fire' || !audioCtx) return;

      const size = Math.floor(ctx.sampleRate * 0.06);
      const buf  = ctx.createBuffer(1, size, ctx.sampleRate);
      const d    = buf.getChannelData(0);
      for (let i = 0; i < size; i++) {
        const env = Math.pow(1 - i / size, 2.5);
        d[i] = (Math.random() * 2 - 1) * env;
      }
      const cs = ctx.createBufferSource();
      cs.buffer = buf;

      const cf           = ctx.createBiquadFilter();
      cf.type            = 'bandpass';
      cf.frequency.value = 2600 + Math.random() * 4000;
      cf.Q.value         = 0.55;

      const cg       = ctx.createGain();
      cg.gain.value  = 0.3 + Math.random() * 0.6;

      cs.connect(cf);
      cf.connect(cg);
      cg.connect(masterGain);
      cs.start();
      cs.stop(ctx.currentTime + 0.1);

      scheduleCrackle(ctx);
    }, wait);
  }

  // ══════════════════════════════════════════════════════════
  //  🌿  BOSQUE  (viento suave + pájaros periódicos)
  // ══════════════════════════════════════════════════════════
  function buildForest(ctx) {
    const src  = ctx.createBufferSource();
    src.buffer = whiteBuf(ctx, 4);
    src.loop   = true;

    const bpf           = ctx.createBiquadFilter();
    bpf.type            = 'bandpass';
    bpf.frequency.value = 500;
    bpf.Q.value         = 0.18;

    const g       = ctx.createGain();
    g.gain.value  = 0.22;

    src.connect(bpf);
    bpf.connect(g);
    g.connect(masterGain);
    src.start();

    reg(src, bpf, g);
    scheduleBird(ctx);
  }

  function scheduleBird(ctx) {
    if (_current !== 'forest') return;
    const wait = 2000 + Math.random() * 6000;
    _birdId = setTimeout(() => {
      if (_current !== 'forest' || !audioCtx) return;
      const now  = ctx.currentTime;
      const base = 2200 + Math.random() * 1800;
      const chirps = Math.random() > 0.45 ? [0, 0.28] : [0];

      chirps.forEach(offset => {
        const osc = ctx.createOscillator();
        const bg  = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, now + offset);
        osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + offset + 0.07);
        osc.frequency.exponentialRampToValueAtTime(base * 0.82, now + offset + 0.16);
        bg.gain.setValueAtTime(0,    now + offset);
        bg.gain.linearRampToValueAtTime(0.13, now + offset + 0.025);
        bg.gain.linearRampToValueAtTime(0.08, now + offset + 0.1);
        bg.gain.linearRampToValueAtTime(0,    now + offset + 0.22);
        osc.connect(bg);
        bg.connect(masterGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.25);
      });

      scheduleBird(ctx);
    }, wait);
  }

  // ══════════════════════════════════════════════════════════
  //  ☕  CAFETERÍA  (ruido marrón, ambiente de sala)
  // ══════════════════════════════════════════════════════════
  function buildCafe(ctx) {
    // Ruido marrón = integración de ruido blanco
    const size = ctx.sampleRate * 4;
    const buf  = ctx.createBuffer(1, size, ctx.sampleRate);
    const d    = buf.getChannelData(0);
    let last   = 0;
    for (let i = 0; i < size; i++) {
      const w = Math.random() * 2 - 1;
      last    = (last + 0.02 * w) / 1.02;
      d[i]    = last * 3.5;
    }

    const src  = ctx.createBufferSource();
    src.buffer = buf;
    src.loop   = true;

    const hpf           = ctx.createBiquadFilter();
    hpf.type            = 'highpass';
    hpf.frequency.value = 90;

    const lpf           = ctx.createBiquadFilter();
    lpf.type            = 'lowpass';
    lpf.frequency.value = 680;
    lpf.Q.value         = 0.65;

    const g       = ctx.createGain();
    g.gain.value  = 0.85;

    src.connect(hpf);
    hpf.connect(lpf);
    lpf.connect(g);
    g.connect(masterGain);
    src.start();

    reg(src, hpf, lpf, g);
  }

  // ══════════════════════════════════════════════════════════
  //  API pública
  // ══════════════════════════════════════════════════════════
  return {
    get current() { return _current;         },
    get volume()  { return _volume;          },
    get playing() { return _current !== null; },

    play(type) {
      this.stop();
      const ctx = getCtx();
      _current = type;
      switch (type) {
        case 'rain':   buildRain(ctx);   break;
        case 'fire':   buildFire(ctx);   break;
        case 'forest': buildForest(ctx); break;
        case 'cafe':   buildCafe(ctx);   break;
        default:       _current = null;
      }
    },

    stop() {
      _current = null;
      clearTimeout(_crackleId);
      clearTimeout(_birdId);
      _crackleId = null;
      _birdId    = null;
      activeNodes.forEach(n => {
        try { if (n.stop) n.stop(0); } catch (e) {}
        try { n.disconnect();        } catch (e) {}
      });
      activeNodes = [];
    },

    setVolume(v) {
      _volume = Math.max(0, Math.min(1, v));
      if (masterGain) {
        masterGain.gain.setTargetAtTime(_volume, audioCtx.currentTime, 0.08);
      }
    },

    getState() {
      return { playing: _current !== null, current: _current, volume: _volume };
    }
  };

})();
