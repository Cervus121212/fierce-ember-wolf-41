// Synthesised sound effects via WebAudio — no audio files, no network.
// The context is created lazily on the first user gesture; headless or
// muted runs simply stay silent.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    const c = ensure();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  function tone(freq, dur, type, gain, slideTo) {
    if (muted) return;
    const c = ensure();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), c.currentTime + dur);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
      osc.connect(g).connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + dur);
    } catch {
      // Sound is garnish; a failure here must never break the fight.
    }
  }

  return {
    unlock,
    toggleMute() { muted = !muted; return muted; },
    get muted() { return muted; },
    jab() { tone(190, 0.07, 'square', 0.10, 90); },
    kick() { tone(140, 0.10, 'square', 0.14, 60); },
    uppercut() { tone(120, 0.18, 'sawtooth', 0.16, 420); },
    bolt() { tone(520, 0.16, 'sine', 0.10, 180); },
    block() { tone(900, 0.06, 'triangle', 0.08, 700); },
    jump() { tone(260, 0.12, 'sine', 0.06, 520); },
    ko() { tone(70, 0.7, 'sawtooth', 0.22, 30); tone(55, 0.8, 'square', 0.14, 28); },
    round() { tone(440, 0.09, 'square', 0.10); setTimeout(() => tone(660, 0.14, 'square', 0.10), 90); },
    select() { tone(740, 0.06, 'triangle', 0.08, 980); },
  };
}
