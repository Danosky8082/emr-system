// src/utils/notificationSound.js

let audioCtx = null;
let initialized = false;

/**
 * Call this ONLY from a real click handler.
 * It creates the AudioContext for the first time.
 * Browsers will accept this because it's inside a user gesture.
 */
export const initAudio = () => {
  if (initialized) return;
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    
    // Play a silent tone to "warm up" the context (this is the trick)
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.001);
    
    initialized = true;
    console.log('🔓 Audio initialized, state:', audioCtx.state);
  } catch (e) {
    console.warn('Audio init failed:', e);
  }
};

export const unlockAudio = initAudio; // Alias for backward compatibility

export const playNotificationSound = () => {
  if (!audioCtx) {
    console.warn('🔕 Audio not initialized yet. Click 🔊 to enable sounds.');
    return;
  }

  try {
    // Try to resume if suspended
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().then(() => playChime());
    } else {
      playChime();
    }
  } catch (e) {
    console.warn('Sound error:', e);
  }
};

function playChime() {
  if (!audioCtx) return;
  try {
    const now = audioCtx.currentTime;

    // Play two tones: high then low
    [{ f: 880, s: 0 }, { f: 660, s: 0.15 }].forEach(({ f, s }) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0, now + s);
      gain.gain.linearRampToValueAtTime(0.5, now + s + 0.01);
      gain.gain.linearRampToValueAtTime(0, now + s + 0.2);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + s);
      osc.stop(now + s + 0.25);
    });
    console.log('🔔 Chime played at', now.toFixed(2));
  } catch (e) {
    console.warn('playChime error:', e);
  }
}