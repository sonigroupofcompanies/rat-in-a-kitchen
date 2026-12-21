// Tiny synth sound effects — no audio files needed.
let ac = null;
let muted = false;
try { muted = localStorage.getItem('rik-muted') === '1'; } catch { /* ignore */ }

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('rik-muted', m ? '1' : '0'); } catch { /* ignore */ }
}

function ctx() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function tone(freq, dur, { type = 'square', vol = 0.06, slide = 0, delay = 0 } = {}) {
  const a = ctx();
  if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.08, delay = 0) {
  const a = ctx();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = a.createBufferSource();
  const g = a.createGain();
  g.gain.value = vol;
  s.buffer = buf;
  s.connect(g).connect(a.destination);
  s.start(a.currentTime + delay);
}

const SFX = {
  steal: () => tone(520, 0.08, { slide: 300 }),
  pickup: () => tone(600, 0.06, { slide: 200 }),
  fridge: () => { tone(90, 0.25, { type: 'sine', vol: 0.12 }); tone(440, 0.1, { delay: 0.1 }); },
  beep: () => { tone(1200, 0.12, { vol: 0.05 }); tone(1200, 0.12, { vol: 0.05, delay: 0.18 }); tone(1200, 0.2, { vol: 0.05, delay: 0.36 }); },
  deliver: () => { tone(660, 0.08); tone(880, 0.08, { delay: 0.08 }); tone(1320, 0.12, { delay: 0.16 }); },
  caught: () => tone(300, 0.4, { type: 'sawtooth', slide: -250, vol: 0.08 }),
  snap: () => { noise(0.12, 0.2); tone(180, 0.2, { type: 'triangle', slide: -120, vol: 0.1 }); },
  glue: () => tone(200, 0.3, { type: 'sine', slide: -100, vol: 0.1 }),
  dig: () => noise(0.05, 0.05),
  dug: () => { noise(0.2, 0.1); tone(330, 0.15, { type: 'triangle', delay: 0.1 }); },
  tunnel: () => tone(260, 0.18, { type: 'sine', slide: -150, vol: 0.08 }),
  help: () => { tone(500, 0.06); tone(750, 0.08, { delay: 0.06 }); },
  scratch: () => noise(0.04, 0.04),
  unlock: () => { tone(800, 0.06); tone(1000, 0.06, { delay: 0.07 }); tone(1300, 0.1, { delay: 0.14 }); },
  footsteps: () => { [0, 0.35, 0.7, 1.05].forEach((d) => tone(70, 0.08, { type: 'sine', vol: 0.18, delay: d })); },
  lights: () => tone(1000, 0.04, { vol: 0.04 }),
  spotted: () => { tone(880, 0.1, { type: 'sawtooth', vol: 0.06 }); tone(660, 0.15, { type: 'sawtooth', vol: 0.06, delay: 0.1 }); },
  meow: () => tone(700, 0.35, { type: 'triangle', slide: -350, vol: 0.08 }),
  alarm: () => { tone(900, 0.12, { vol: 0.05 }); tone(700, 0.12, { vol: 0.05, delay: 0.13 }); },
  hammer: () => noise(0.04, 0.08),
  aim: () => { tone(1500, 0.05, { type: 'square', vol: 0.04 }); tone(1100, 0.05, { type: 'square', vol: 0.04, delay: 0.09 }); },
  aimlock: () => tone(1900, 0.07, { type: 'square', vol: 0.06 }),
  shot: () => { noise(0.1, 0.22); tone(220, 0.16, { type: 'sawtooth', slide: -170, vol: 0.12 }); },
  bite: () => { noise(0.035, 0.07); tone(520, 0.03, { type: 'square', vol: 0.025 }); },
  vacuum: () => { tone(160, 0.3, { type: 'sawtooth', vol: 0.04, slide: 120 }); noise(0.25, 0.05); },
  paper: () => noise(0.18, 0.06),
  stamp: () => { tone(90, 0.15, { type: 'sine', vol: 0.18 }); noise(0.06, 0.12); },
  switch: () => tone(700, 0.05, { vol: 0.04 }),
  crash: () => { noise(0.28, 0.28); tone(1800, 0.12, { type: 'triangle', vol: 0.07 }); tone(1250, 0.2, { type: 'triangle', vol: 0.06, delay: 0.05 }); tone(140, 0.25, { type: 'sine', slide: -60, vol: 0.12 }); noise(0.12, 0.14, 0.14); },
  gnaw: () => { noise(0.03, 0.06); tone(700 + Math.random() * 500, 0.03, { type: 'square', vol: 0.025 }); tone(260, 0.04, { type: 'sawtooth', vol: 0.02, delay: 0.03 }); },
  thud: () => { noise(0.07, 0.1); tone(95, 0.16, { type: 'sine', slide: -40, vol: 0.12 }); },
  swat: () => { noise(0.1, 0.2); tone(300, 0.12, { type: 'sawtooth', slide: -220, vol: 0.06 }); },
  drip: () => tone(1500, 0.06, { type: 'sine', slide: -700, vol: 0.025 }),
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, { delay: i * 0.12, vol: 0.07 })),
  lose: () => [400, 330, 260, 200].forEach((f, i) => tone(f, 0.22, { delay: i * 0.15, type: 'triangle', vol: 0.08 })),
};

export function play(name) {
  if (muted) return;
  try { SFX[name]?.(); } catch { /* audio not available */ }
}
