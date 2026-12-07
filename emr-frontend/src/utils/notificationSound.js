// src/utils/notificationSound.js

let audioCtx = null;

export const initAudio = () => {
  if (audioCtx) {
    console.log('🔓 Audio already initialized, state:', audioCtx.state);
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioContext();
    audioCtx.resume().then(() => {
      console.log('🔓 Audio context created. State:', audioCtx.state);
    }).catch(err => console.warn('Resume failed:', err));
  } catch (e) {
    console.error('❌ AudioContext creation failed:', e);
  }
};

export const playNotificationSound = () => {
  console.log('🔔 playNotificationSound called. audioCtx:', audioCtx ? audioCtx.state : 'null');
  
  if (!audioCtx) {
    console.warn('❌ Cannot play sound: AudioContext is null. Did you call initAudio()?');
    return;
  }

  if (audioCtx.state === 'suspended') {
    audioCtx.resume().then(() => {
      console.log('🔓 Resumed audio context, playing chime now');
      playChime();
    }).catch(err => console.error('❌ Resume failed:', err));
  } else {
    playChime();
  }
};

function playChime() {
  try {
    const ctx = audioCtx;
    const now = ctx.currentTime;
    console.log('🔔 playChime() executing. Sample rate:', ctx.sampleRate);

    // Play a louder, longer chime
    [880, 660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      osc.frequency.value = freq;
      
      // Set volume to maximum (1.0)
      gain.gain.setValueAtTime(0, now + (i * 0.2));
      gain.gain.linearRampToValueAtTime(1.0, now + (i * 0.2) + 0.05);
      gain.gain.linearRampToValueAtTime(0, now + (i * 0.2) + 0.4);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(now + (i * 0.2));
      osc.stop(now + (i * 0.2) + 0.5);
      
      console.log(`  🎵 Playing tone ${freq}Hz at ${(now + (i * 0.2)).toFixed(2)}s`);
    });
  } catch (e) {
    console.error('❌ playChime error:', e);
  }
}