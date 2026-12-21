// Voice-over using the browser's built-in speech synthesis: no audio files, no downloads.
// Two voices: the narrator (Elder Whiskers, a warm older storyteller) and Roger (a low, grumbly human).
// Local voices are preferred, so the text stays on this device whenever the system has them.

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
export const voiceSupported = !!synth;

let on = true;
try { on = localStorage.getItem('rik-voice') !== '0'; } catch { /* ignore */ }
export const isVoiceOn = () => on;

let voices = [];
function refresh() {
  if (!synth) return;
  const en = synth.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
  const local = en.filter((v) => v.localService);
  voices = local.length ? local : en;
}
if (synth) {
  refresh();
  synth.addEventListener?.('voiceschanged', refresh);
}

// Named voices that suit each role, in order of preference (macOS, Windows and Chrome names)
const WANT = {
  narrator: ['Samantha', 'Karen', 'Moira', 'Tessa', 'Serena', 'Google UK English Female', 'Zira', 'Female'],
  roger: ['Daniel', 'Alex', 'Fred', 'Oliver', 'Arthur', 'Google UK English Male', 'David', 'Mark', 'Male'],
};
const STYLE = {
  narrator: { rate: 0.93, pitch: 1.12 },
  roger: { rate: 1.02, pitch: 0.62 },
};

function pickVoice(kind) {
  if (!voices.length) refresh();
  for (const n of WANT[kind]) {
    const v = voices.find((x) => x.name.includes(n));
    if (v) return v;
  }
  return voices[0] || null;
}

let current = null; // keep a reference: some browsers drop an utterance that gets garbage-collected mid-speech
let currentKind = null;

// Recorded narration (ElevenLabs clips in /voice/*.mp3). Used first; browser speech is the fallback.
let audio = null;
let audioToken = 0;

export function stopVoice() {
  audioToken++; // any pending clip callbacks become no-ops
  if (audio) { audio.onended = null; audio.onerror = null; audio.pause(); audio = null; }
  if (!synth) return;
  current = null;
  currentKind = null;
  synth.cancel();
}

export function setVoiceOn(v) {
  on = !!v;
  try { localStorage.setItem('rik-voice', on ? '1' : '0'); } catch { /* ignore */ }
  if (!on) stopVoice();
}

/** Speech engines read stage directions literally, so turn them into sounds or drop them. */
const spoken = (t) => t.replace(/\*yawn\*/gi, 'Haaaah\u2026').replace(/[*_]/g, '').replace(/\s+/g, ' ').trim();

function say(text, kind, { volume = 1, onend } = {}) {
  if (!synth || !on || !text) return false;
  const u = new SpeechSynthesisUtterance(spoken(text));
  const v = pickVoice(kind);
  if (v) { u.voice = v; u.lang = v.lang; }
  u.rate = STYLE[kind].rate;
  u.pitch = STYLE[kind].pitch;
  u.volume = Math.max(0, Math.min(1, volume));
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    if (current === u) { current = null; currentKind = null; }
    if (onend) onend();
  };
  u.onend = finish;
  u.onerror = finish;
  // some browsers never fire `end` for a cancelled or blocked utterance
  setTimeout(finish, Math.max(2500, text.length * 120 + 2500));
  current = u;
  currentKind = kind;
  synth.speak(u);
  return true;
}

/** Elder Whiskers reads a story line. Interrupts whatever is being said. Returns false if nothing will be spoken. */
export function narrate(text, opts = {}) {
  if (!on) return false;
  const { clip, onend, volume = 1 } = opts;
  if (!clip) {
    if (!synth) return false;
    synth.cancel();
    return say(text, 'narrator', opts);
  }
  stopVoice();
  const token = audioToken;
  const a = new Audio(`/voice/${clip}.mp3`);
  a.volume = Math.max(0, Math.min(1, volume));
  audio = a;
  let settled = false;
  const finish = () => { if (settled) return; settled = true; if (token === audioToken && onend) onend(); };
  const fallback = () => {
    if (settled || token !== audioToken) return;
    settled = true;
    audio = null;
    if (!synth) { if (onend) onend(); return; }
    if (!say(text, 'narrator', { volume, onend })) { if (onend) onend(); }
  };
  a.onended = finish;
  a.onerror = fallback; // missing file or a blocked format
  a.play().catch(fallback); // autoplay blocked or not decodable
  return true;
}

/** Roger shouts something. Skipped while a narration or another bark is still playing. */
export function bark(text, volume = 1) {
  if (!synth || !on || synth.speaking || synth.pending || (audio && !audio.paused)) return false;
  return say(text, 'roger', { volume });
}

export function isNarrating() {
  return (!!audio && !audio.paused) || (!!synth && synth.speaking && currentKind === 'narrator');
}
