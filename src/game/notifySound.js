// Message notification sound for the Wallpaper_Scare, synthesized with the
// Web Audio API (no audio file). No top-level browser references.

export const NOTIFY_VOLUME = 0.22;
// Two short tones a semitone apart, falling (A5 then G#5), so it sounds a little off.
export const NOTIFY_NOTES = Object.freeze([880, 830.61]);
export const NOTIFY_GAP_S = 0.16;
export const NOTIFY_NOTE_S = 0.45;

// Plays the notification. Resolves true if playback started, false if audio
// is missing or blocked. Never rejects, so callers can ignore failures.
export async function playNotifySound({
  AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext,
} = {}) {
  try {
    if (!AudioContextCtor) return false;
    const ctx = new AudioContextCtor();
    if (ctx.state === 'suspended' && ctx.resume) await ctx.resume();
    if (ctx.state && ctx.state !== 'running') {
      if (ctx.close) ctx.close().catch(() => {});
      return false;
    }
    const start = ctx.currentTime;
    NOTIFY_NOTES.forEach((freq, i) => {
      const t0 = start + i * NOTIFY_GAP_S;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(NOTIFY_VOLUME, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + NOTIFY_NOTE_S);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + NOTIFY_NOTE_S + 0.05);
    });
    const total = (NOTIFY_NOTES.length * NOTIFY_GAP_S + NOTIFY_NOTE_S + 0.2) * 1000;
    setTimeout(() => {
      if (ctx.close) ctx.close().catch(() => {});
    }, total);
    return true;
  } catch {
    return false;
  }
}
