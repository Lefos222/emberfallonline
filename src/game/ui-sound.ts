import { readAudioSettings } from "./audio";

/**
 * EmberFall's small interface and combat sounds, synthesised in the browser so they need no
 * files: forged, low and warm, to sit under the music. They follow the music's mute switch and
 * are best-effort — a browser that refuses audio simply stays silent.
 */
export type UiSound = "open" | "close" | "tick" | "hit" | "crit" | "cast" | "heal";

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    ctx ??= new Ctx();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * 0.4), c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noise = buf;
  return buf;
}

/** One enveloped tone: starts at `from` Hz, glides to `to`, fades over `dur` seconds. */
function tone(c: AudioContext, type: OscillatorType, from: number, to: number, dur: number, gain: number, delay = 0) {
  const o = c.createOscillator();
  const g = c.createGain();
  const t0 = c.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(from, t0);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

/** A filtered burst of noise: the air of a swing, a page or a door. */
function hiss(c: AudioContext, freq: number, dur: number, gain: number, delay = 0) {
  const src = c.createBufferSource();
  const f = c.createBiquadFilter();
  const g = c.createGain();
  const t0 = c.currentTime + delay;
  src.buffer = noiseBuffer(c);
  f.type = "bandpass";
  f.frequency.setValueAtTime(freq, t0);
  f.Q.value = 0.8;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export function uiSound(kind: UiSound) {
  if (typeof window === "undefined") return;
  try {
    if (readAudioSettings().muted) return;
    const c = audio();
    if (!c) return;
    switch (kind) {
      case "open": hiss(c, 900, 0.22, 0.05); tone(c, "sine", 150, 90, 0.26, 0.11, 0.03); break;
      case "close": hiss(c, 600, 0.14, 0.035); tone(c, "sine", 110, 70, 0.16, 0.07); break;
      case "tick": tone(c, "triangle", 880, 620, 0.06, 0.035); break;
      case "hit": hiss(c, 1800, 0.09, 0.09); tone(c, "sine", 170, 60, 0.16, 0.16); break;
      case "crit": hiss(c, 2600, 0.14, 0.12); tone(c, "sine", 220, 45, 0.3, 0.2); tone(c, "triangle", 1320, 660, 0.22, 0.05, 0.02); break;
      case "cast": tone(c, "sine", 420, 980, 0.3, 0.06); hiss(c, 3200, 0.3, 0.03); break;
      case "heal": tone(c, "sine", 523, 523, 0.3, 0.06); tone(c, "sine", 784, 784, 0.35, 0.05, 0.09); break;
    }
  } catch {
    /* Sound never breaks the game. */
  }
}
