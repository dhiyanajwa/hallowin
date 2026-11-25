// Success_Chime, synthesized with the Web Audio API.
// No top-level browser references, so the module imports under Node.

export const CHIME_VOLUME = 0.15; // soft; the same in Calm Mode
export const CHIME_DURATION_S = 1.2;
// Rising C major triad (C5, E5, G5), original and synthesized in code.
export const CHIME_NOTES = Object.freeze([523.25, 659.25, 783.99]);

// Plays the Success_Chime with the Web Audio API.
// Resolves true if playback started, false if audio is missing or blocked.
// Never rejects, so callers can ignore failures.
export async function playSuccessChime({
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
    CHIME_NOTES.forEach((freq, i) => {
      const t0 = start + i * 0.18;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(CHIME_VOLUME, t0 + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + CHIME_DURATION_S);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + CHIME_DURATION_S + 0.05);
    });
    const total = (CHIME_NOTES.length * 0.18 + CHIME_DURATION_S + 0.2) * 1000;
    setTimeout(() => {
      if (ctx.close) ctx.close().catch(() => {});
    }, total);
    return true;
  } catch {
    return false;
  }
}
