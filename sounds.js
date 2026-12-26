// 背景聲音全部用 Web Audio 即時合成，不需要任何音檔，也沒有版權問題。
window.Sounds = (() => {
  "use strict";

  const DEFS = [
    { id: "rain", name: "雨聲", emoji: "🌧️", free: true },
    { id: "white", name: "白噪音", emoji: "⚪", free: true },
    { id: "ocean", name: "海浪", emoji: "🌊" },
    { id: "fire", name: "壁爐", emoji: "🔥" },
    { id: "fan", name: "電風扇", emoji: "🌀" },
    { id: "wind", name: "風聲", emoji: "🍃" },
    { id: "pink", name: "粉紅噪音", emoji: "🌸" },
    { id: "brown", name: "棕噪音", emoji: "🟤" },
  ];

  let ctx = null;
  let master = null;
  const buffers = {};
  const playing = {};

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  const rand = () => Math.random() * 2 - 1;

  function pinkSource() {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    return () => {
      const w = rand();
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      const out = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
      b6 = w * 0.115926;
      return out * 0.11;
    };
  }

  function brownSource() {
    let last = 0;
    return () => {
      last = (last + 0.02 * rand()) / 1.02;
      return last * 3.5;
    };
  }

  // 每個產生器回傳 (t 秒) => 樣本值；週期性的包絡都用整數個週期，循環接縫才不會跳
  const GENERATORS = {
    white: () => () => rand() * 0.3,
    pink: () => { const p = pinkSource(); return () => p() * 0.9; },
    brown: () => { const b = brownSource(); return () => b() * 0.8; },
    rain: (sr) => {
      const p = pinkSource();
      let hp = 0, prev = 0, drop = 0, dropAmp = 0;
      const decay = Math.exp(-1 / (0.006 * sr));
      return () => {
        const x = p();
        hp = 0.97 * (hp + x - prev);
        prev = x;
        if (Math.random() < 60 / sr) dropAmp = 0.15 + Math.random() * 0.45;
        drop = dropAmp * rand();
        dropAmp *= decay;
        return hp * 0.55 + drop * 0.35;
      };
    },
    ocean: () => {
      const b = brownSource();
      const p = pinkSource();
      return (t) => {
        const swell = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 8);
        const env = 0.15 + 0.85 * swell * swell;
        return b() * 0.7 * env + p() * 0.25 * env * env * env;
      };
    },
    fire: (sr) => {
      const b = brownSource();
      let crackle = 0;
      const decay = Math.exp(-1 / (0.0015 * sr));
      return () => {
        if (Math.random() < 9 / sr) crackle = 0.3 + Math.random() * 0.7;
        const c = crackle * rand();
        crackle *= decay;
        return b() * 0.45 + c * 0.5;
      };
    },
    fan: () => {
      const p = pinkSource();
      let lp = 0;
      return (t) => {
        lp += 0.08 * (p() - lp);
        const hum = 0.012 * Math.sin(2 * Math.PI * 100 * t) + 0.006 * Math.sin(2 * Math.PI * 200 * t);
        return lp * 2.2 + hum;
      };
    },
    wind: () => {
      const p = pinkSource();
      const b = brownSource();
      let lp = 0;
      return (t) => {
        const env = 0.55 + 0.3 * Math.sin((2 * Math.PI * t) / 10) + 0.15 * Math.sin((2 * Math.PI * t) / 4);
        lp += 0.05 * (p() - lp);
        return (lp * 1.6 + b() * 0.35) * env;
      };
    },
  };

  const LOOP_SECONDS = { ocean: 16, wind: 20 };

  function build(id) {
    const sr = ctx.sampleRate;
    const n = Math.floor(sr * (LOOP_SECONDS[id] || 10));
    const fade = Math.floor(sr * 0.5);
    const buffer = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const gen = GENERATORS[id](sr);
      const raw = new Float32Array(n + fade);
      for (let i = 0; i < raw.length; i++) raw[i] = gen(i / sr);
      // 尾巴淡入到開頭，讓循環接得起來
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < n; i++) {
        if (i < fade) {
          const a = i / fade;
          data[i] = raw[i] * a + raw[n + i] * (1 - a);
        } else {
          data[i] = raw[i];
        }
      }
    }
    return buffer;
  }

  function play(id, volume) {
    ensure();
    if (playing[id]) return setVolume(id, volume);
    buffers[id] = buffers[id] || build(id);
    const src = ctx.createBufferSource();
    src.buffer = buffers[id];
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.8);
    src.connect(gain).connect(master);
    src.start();
    playing[id] = { src, gain };
  }

  function stop(id) {
    const p = playing[id];
    if (!p) return;
    delete playing[id];
    const now = ctx.currentTime;
    p.gain.gain.cancelScheduledValues(now);
    p.gain.gain.setValueAtTime(p.gain.gain.value, now);
    p.gain.gain.linearRampToValueAtTime(0, now + 0.4);
    p.src.stop(now + 0.45);
  }

  function setVolume(id, volume) {
    const p = playing[id];
    if (p) p.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.05);
  }

  function chime(volume) {
    if (!volume) return;
    ensure();
    const notes = [1046.5, 1318.5, 1568];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.18;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.28 * volume, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      g.connect(master);
      [1, 2.01].forEach((mult, k) => {
        const o = ctx.createOscillator();
        o.frequency.value = freq * mult;
        const og = ctx.createGain();
        og.gain.value = k === 0 ? 1 : 0.18;
        o.connect(og).connect(g);
        o.start(t);
        o.stop(t + 1.5);
      });
    });
  }

  return {
    DEFS,
    unlock: ensure,
    play,
    stop,
    setVolume,
    chime,
    isPlaying: (id) => !!playing[id],
    playingIds: () => Object.keys(playing),
  };
})();
