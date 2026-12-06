// src/utils/notificationSound.js

let audioCtx = null;
let userHasInteracted = false; // ✅ Gate — only true after a real click

const createCtx = () => {
  if (typeof window === 'undefined') return null;
  if (!userHasInteracted) return null; // ✅ Refuse to create without gesture
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      audioCtx = new AudioContext();
    }
  }
  return audioCtx;
};

// ✅ Call this from a click/tap/keydown handler
export const unlockAudio = () => {
  userHasInteracted = true; // ✅ Mark that the user has interacted
  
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

// ✅ Safe to call from a timer AFTER unlockAudio has been called
export const playNotificationSound = () => {
  if (!userHasInteracted) {
    console.warn('🔕 Sound skipped: user has not interacted with the page yet');
    return;
  }
  
  const ctx = createCtx();
  if (!ctx) return;

  if (ctx.state === 'suspended') {
    ctx.resume()
      .then(() => playChime(ctx))
      .catch(() => {});
  } else {
    playChime(ctx);
  }
};

function playChime(ctx) {
  try {
    const now = ctx.currentTime;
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