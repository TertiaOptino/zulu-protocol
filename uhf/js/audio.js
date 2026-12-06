export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let hum = null;
  let on = true;
  let lastShot = 0;

  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
    const o1 = ctx.createOscillator();
    o1.type = "sine";
    o1.frequency.value = 46;
    const o2 = ctx.createOscillator();
    o2.type = "triangle";
    o2.frequency.value = 92;
    hum = ctx.createGain();
    hum.gain.value = 0.03;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 240;
    o1.connect(hum);
    o2.connect(hum);
    hum.connect(filter);
    filter.connect(master);
    o1.start();
    o2.start();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  function burst(freq, q, dur, gain, when) {
    if (!ctx || !on) return;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime + (when || 0);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  return {
    ensure,
    resume() {
      ensure();
      if (ctx && ctx.state === "suspended") ctx.resume();
    },
    setHum(mode) {
      if (!hum || !ctx) return;
      const target = mode === "bridge" || mode === "title" || mode === "holo" ? 0.035 : mode === "fps" ? 0.012 : 0.02;
      hum.gain.setTargetAtTime(on ? target : 0, ctx.currentTime, 0.2);
    },
    shot() {
      if (!ctx) return;
      const now = performance.now();
      if (now - lastShot < 45) return;
      lastShot = now;
      burst(1800, 0.7, 0.09, 0.18);
      burst(240, 0.6, 0.12, 0.12);
    },
    distant() {
      burst(500, 0.5, 0.16, 0.05);
    },
    boom() {
      burst(90, 0.4, 0.55, 0.22);
      burst(300, 0.3, 0.3, 0.06);
    },
    blip() {
      if (!ctx || !on) return;
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = 640;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.04, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
      o.connect(g);
      g.connect(master);
      o.start();
      o.stop(ctx.currentTime + 0.09);
    },
    toggle() {
      on = !on;
      if (hum && ctx) hum.gain.setTargetAtTime(on ? 0.03 : 0, ctx.currentTime, 0.05);
      return on;
    },
    get enabled() {
      return on;
    },
  };
}
