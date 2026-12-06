// src/utils/notificationSound.js

let audioCtx = null;

// 1. Get or create the AudioContext
const getCtx = () => {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) {
      audioCtx = new AudioContext();
    }
  }
  return audioCtx;
};

// 2. Call this when the user clicks "Login" or clicks anywhere on the screen
export const unlockAudio = () => {
  const ctx = getCtx();
  if (!ctx) return;
  
  if (ctx.state === 'suspended') {
    ctx.resume().then(() => {
      console.log('🔓 Audio unlocked');
      // Play a silent sound to prove it works
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.001);
    }).catch((e) => console.warn('Unlock failed:', e));
  }
};

// 3. The actual chime
export const playNotificationSound = () => {
  const ctx = getCtx();
  if (!ctx) return;

  // Force it to resume if the browser put it to sleep
  if (ctx.state === 'suspended') {
    ctx.resume().then(() => {
      playChime(ctx);
    }).catch(() => {});
  } else {
    playChime(ctx);
  }
};

const playChime = (ctx) => {
  try {
    const now = ctx.currentTime;
    
    // Create two oscillators for the two-tone chime
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    // Tone 1 (Higher pitch)
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(880, now);
    
    // Tone 2 (Lower pitch)
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(660, now + 0.15);

    // Volume control (fade in and out to prevent popping)
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.5, now + 0.05);
    gain.gain.linearRampToValueAtTime(0, now + 0.4);

    // Connect and play
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc1.stop(now + 0.15);
    
    osc2.start(now + 0.15);
    osc2.stop(now + 0.4);
    
    console.log('🔔 Sound played successfully');
  } catch (e) {
    console.warn('Audio play error:', e);
  }
};