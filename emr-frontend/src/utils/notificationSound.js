// src/utils/notificationSound.js
// ✅ Follows Chrome's autoplay policy: create/resume AudioContext ONLY inside a user gesture.

let audioCtx = null;

// Create (or get) the AudioContext. Do NOT call this outside a user gesture.
const createCtx = () => {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      audioCtx = new AudioContext();
    }
  }
  return audioCtx;
};

/**
 * Call this from a click/tap/keydown handler (e.g., login button, "Enable Alerts" button).
 * Creates the AudioContext and resumes it — the only place this is allowed.
 */
export const unlockAudio = () => {
  const ctx = createCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume()
      .then(() => console.log('🔓 Audio unlocked, state:', ctx.state))
      .catch((e) => console.warn('Unlock failed:', e));
  } else {
    console.log('🔓 Audio already unlocked, state:', ctx.state);
  }
};

/**
 * Plays the chime. Safe to call from a timer, because by now the context
 * was already unlocked by a user gesture earlier.
 */
export const playNotificationSound = () => {
  const ctx = createCtx();
  if (!ctx) return;

  // Chrome may put an unlocked context back into suspended after inactivity.
  // resume() here is fine — if the user has already interacted with the page,
  // it will succeed.
  if (ctx.state === 'suspended') {
    ctx.resume()
      .then(() => playChime(ctx))
      .catch((e) => console.warn('Could not resume to play chime:', e));
  } else {
    playChime(ctx);
  }
};

function playChime(ctx) {
  try {
    const now = ctx.currentTime;

    // Two-tone chime: high → low
    const tones = [
      { freq: 880, start: 0, dur: 0.15 },
      { freq: 660, start: 0.15, dur: 0.25 },
    ];

    tones.forEach(({ freq, start, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(0.5, now + start + 0.01);
      gain.gain.linearRampToValueAtTime(0, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur);
    });

    console.log('🔔 Chime played');
  } catch (e) {
    console.warn('playChime failed:', e);
  }
}