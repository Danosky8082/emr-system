// src/utils/notificationSound.js

// Store the AudioContext globally
let audioCtx = null;

const getAudioContext = () => {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  return audioCtx;
};

export const unlockAudio = () => {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') {
    ctx.resume().then(() => console.log('🔓 Audio unlocked'));
  }
};

  useEffect(() => {
    // Unlock on first click/keypress anywhere
    const unlock = async () => {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        await ctx.resume();
        // Play a silent 1ms sound to fully unlock the context
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.001);
        console.log('🔓 Audio context fully unlocked');
      } catch (e) {
        console.warn('Unlock failed', e);
      }
    };

    document.addEventListener('click', unlock, { once: true });
    document.addEventListener('keydown', unlock, { once: true });
    
    return () => {
      document.removeEventListener('click', unlock);
      document.removeEventListener('keydown', unlock);
    };
  }, []);

export const playNotificationSound = async () => {
  console.log('🎵 ATTEMPTING TO PLAY SOUND');
  try {
    const ctx = getAudioContext();

    // If it's suspended, we MUST wait for it to resume before playing
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const playTone = (freq, start, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      
      // Fade in and out to prevent popping sounds
      gain.gain.setValueAtTime(0, ctx.currentTime + start);
      gain.gain.linearRampToValueAtTime(0.5, ctx.currentTime + start + 0.05);
      gain.gain.linearRampToValueAtTime(0, ctx.currentTime + start + duration);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration);
    };

    // Play a pleasant two-tone "ding-dong"
    playTone(880, 0, 0.2);      // High note
    playTone(660, 0.15, 0.3);   // Low note
    
    console.log('🔔 Sound played!');
  } catch (err) {
    console.error('❌ Sound failed:', err);
  }
};