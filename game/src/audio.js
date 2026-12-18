// Synthesized WebAudio: no assets, works offline. Pentatonic chimes climb
// with your streak, a low thud for a chipped guard, a warm chord on victory.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, at, dur, type = 'sine', gain = 0.16) {
  const ac = ensure();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ac.currentTime + at);
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(ac.currentTime + at);
  osc.stop(ac.currentTime + at + dur + 0.05);
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.7, 1318.5];

export const sfx = {
  play() { tone(392, 0, 0.12, 'triangle', 0.1); },
  lit(streak = 1) {
    const base = PENTA[Math.min(streak, PENTA.length) - 1] || 523.25;
    tone(base, 0, 0.35, 'sine', 0.2);
    tone(base * 1.5, 0.07, 0.4, 'sine', 0.14);
    tone(base * 2, 0.14, 0.5, 'triangle', 0.1);
  },
  captured() { tone(440, 0, 0.2, 'triangle', 0.16); tone(659.25, 0.09, 0.35, 'sine', 0.16); },
  chipped() { tone(146.83, 0, 0.22, 'sawtooth', 0.07); tone(110, 0.03, 0.25, 'sine', 0.12); },
  rival() { tone(311.13, 0, 0.18, 'triangle', 0.1); },
  draw() { tone(783.99, 0, 0.09, 'sine', 0.06); },
  win() { [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.13, 0.7, 'sine', 0.18)); },
  lose() { [392, 329.63, 261.63].forEach((f, i) => tone(f, i * 0.18, 0.6, 'triangle', 0.14)); },
  click() { tone(880, 0, 0.05, 'sine', 0.05); },
};
