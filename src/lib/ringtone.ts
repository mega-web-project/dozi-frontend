export type RingtoneId = "classic" | "digital" | "pulse" | "chime" | "retro";

export const RINGTONE_STORAGE_KEY = "dozi-ringtone";
export const DEFAULT_RINGTONE: RingtoneId = "classic";

export const RINGTONE_OPTIONS: Array<{
  id: RingtoneId;
  label: string;
  description: string;
}> = [
  { id: "classic", label: "Classic Ring", description: "Traditional two-tone phone ring" },
  { id: "digital", label: "Digital Ping", description: "Short bright electronic beeps" },
  { id: "pulse", label: "Pulse Wave", description: "Rhythmic modern pulse pattern" },
  { id: "chime", label: "Soft Chime", description: "Gentle melodic triad chime" },
  { id: "retro", label: "Retro Bell", description: "Vintage-style synthetic bell" },
];

type ToneEvent = {
  start: number;
  duration: number;
  freq: number;
  type: OscillatorType;
  gain?: number;
};

type Preset = {
  loopMs: number;
  cycleMs: number;
  events: ToneEvent[];
};

const PRESETS: Record<RingtoneId, Preset> = {
  classic: {
    loopMs: 2500,
    cycleMs: 900,
    events: [
      { start: 0, duration: 0.38, freq: 440, type: "sine", gain: 0.08 },
      { start: 0, duration: 0.38, freq: 480, type: "sine", gain: 0.06 },
      { start: 0.42, duration: 0.38, freq: 440, type: "sine", gain: 0.08 },
      { start: 0.42, duration: 0.38, freq: 480, type: "sine", gain: 0.06 },
    ],
  },
  digital: {
    loopMs: 1800,
    cycleMs: 520,
    events: [
      { start: 0, duration: 0.11, freq: 784, type: "square", gain: 0.055 },
      { start: 0.14, duration: 0.11, freq: 988, type: "square", gain: 0.055 },
      { start: 0.28, duration: 0.11, freq: 1175, type: "square", gain: 0.05 },
    ],
  },
  pulse: {
    loopMs: 2000,
    cycleMs: 840,
    events: [
      { start: 0, duration: 0.16, freq: 523.25, type: "triangle", gain: 0.06 },
      { start: 0.18, duration: 0.16, freq: 659.25, type: "triangle", gain: 0.06 },
      { start: 0.36, duration: 0.16, freq: 783.99, type: "triangle", gain: 0.055 },
      { start: 0.56, duration: 0.22, freq: 659.25, type: "triangle", gain: 0.05 },
    ],
  },
  chime: {
    loopMs: 2600,
    cycleMs: 1000,
    events: [
      { start: 0, duration: 0.25, freq: 523.25, type: "sine", gain: 0.055 },
      { start: 0.2, duration: 0.25, freq: 659.25, type: "sine", gain: 0.05 },
      { start: 0.4, duration: 0.34, freq: 783.99, type: "sine", gain: 0.05 },
      { start: 0.7, duration: 0.22, freq: 659.25, type: "sine", gain: 0.04 },
    ],
  },
  retro: {
    loopMs: 2200,
    cycleMs: 820,
    events: [
      { start: 0, duration: 0.2, freq: 660, type: "sawtooth", gain: 0.045 },
      { start: 0.23, duration: 0.2, freq: 554.37, type: "sawtooth", gain: 0.045 },
      { start: 0.46, duration: 0.24, freq: 440, type: "sawtooth", gain: 0.04 },
    ],
  },
};

function isRingtoneId(value: string | null): value is RingtoneId {
  return value === "classic" || value === "digital" || value === "pulse" || value === "chime" || value === "retro";
}

export function getRingtonePreference(): RingtoneId {
  if (typeof window === "undefined") return DEFAULT_RINGTONE;
  const stored = window.localStorage.getItem(RINGTONE_STORAGE_KEY);
  return isRingtoneId(stored) ? stored : DEFAULT_RINGTONE;
}

export function setRingtonePreference(ringtone: RingtoneId) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(RINGTONE_STORAGE_KEY, ringtone);
}

function playPresetCycle(ctx: AudioContext, preset: Preset) {
  const now = ctx.currentTime;

  for (const evt of preset.events) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const startAt = now + evt.start;
    const peak = evt.gain ?? 0.05;
    const releaseAt = startAt + evt.duration;

    osc.type = evt.type;
    osc.frequency.setValueAtTime(evt.freq, startAt);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(peak, startAt + Math.min(0.03, evt.duration / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, releaseAt);

    osc.connect(gain).connect(ctx.destination);
    osc.start(startAt);
    osc.stop(releaseAt + 0.01);
  }
}

export function startRingtoneLoop(ctx: AudioContext, ringtone: RingtoneId): () => void {
  const preset = PRESETS[ringtone] ?? PRESETS[DEFAULT_RINGTONE];
  const interval = setInterval(() => playPresetCycle(ctx, preset), preset.loopMs);
  playPresetCycle(ctx, preset);
  return () => clearInterval(interval);
}

export async function playRingtonePreview(ringtone: RingtoneId) {
  const preset = PRESETS[ringtone] ?? PRESETS[DEFAULT_RINGTONE];
  const ctx = new AudioContext();
  playPresetCycle(ctx, preset);
  window.setTimeout(() => {
    ctx.close().catch(() => {});
  }, preset.cycleMs + 160);
}
