// src/utils/notificationSound.js
let audioContext = null;

const getContext = () => {
  if (!audioContext) {
    try {
      audioContext = new (window.AudioContext || window.webkitAudioContext)();
    } catch (err) {
      console.warn('Web Audio not supported:', err.message);
      return null;
    }
  }
  return audioContext;
};

export const unlockAudio = () => {
  const ctx = getContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().then(() => {
      console.log('🔓 AudioContext unlocked:', ctx.state);
    }).catch((err) => console.warn('resume() failed:', err.message));
  } else {
    console.log('🔓 AudioContext already:', ctx.state);
  }
};

export const playNotificationSound = () => {
  const ctx = getContext();
  if (!ctx) return;

  // Always try to resume — this is the critical line
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }

  // Wait a tick for resume to complete
  setTimeout(() => {
    try {
      const playTone = (frequency, startTime, duration) => {
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        oscillator.frequency.value = frequency;
        oscillator.type = 'sine';
        gainNode.gain.setValueAtTime(0, startTime);
        gainNode.gain.linearRampToValueAtTime(0.5, startTime + 0.01);
        gainNode.gain.linearRampToValueAtTime(0, startTime + duration);
        oscillator.start(startTime);
        oscillator.stop(startTime + duration);
      };

      const now = ctx.currentTime;
      playTone(880, now, 0.15);
      playTone(660, now + 0.15, 0.25);
      console.log('🔔 Chime played at', now);
    } catch (err) {
      console.warn('playTone failed:', err.message);
    }
  }, 50);
};