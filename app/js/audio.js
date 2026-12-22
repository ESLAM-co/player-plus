/**
 * Player Plus Studio Audio Engine (Web Audio API)
 * - 10-band graphic equalizer
 * - Presets tuned for movies, dialogue clarity, night listening & bass
 * - Volume boost up to 200% with DynamicsCompressor soft limiter
 */
window.PlayerPlusAudio = (() => {
  const BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const PRESETS = {
    flat:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    cinema: [4, 3, 2, 0, -1, 0, 1.5, 3, 3.5, 2.5],
    vocal:  [-2, -2, -1, 1, 3.5, 5, 4.5, 2, 0, -1],
    bass:   [6, 5.5, 4, 2, 0, 0, 0, 1, 1.5, 1],
    night:  [-3, -2, 0, 2, 3, 3, 2, 0, -2, -4],
    action: [5, 4.5, 2, -1, 0, 2, 3, 4, 4, 3]
  };

  let ctx = null;
  let source = null;
  let filters = [];
  let gainNode = null;
  let compressor = null;
  let attachedEl = null;
  let currentBoost = 1.0;
  let currentGains = [...PRESETS.flat];

  function ensureAttached(videoEl) {
    if (!videoEl || attachedEl === videoEl) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!ctx) ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      source = ctx.createMediaElementSource(videoEl);
      filters = BANDS.map((freq, idx) => {
        const f = ctx.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : (idx === BANDS.length - 1 ? 'highshelf' : 'peaking');
        f.frequency.value = freq;
        f.Q.value = 1.1;
        f.gain.value = currentGains[idx];
        return f;
      });

      gainNode = ctx.createGain();
      gainNode.gain.value = currentBoost;

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -8;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      let prev = source;
      for (const f of filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(gainNode);
      gainNode.connect(compressor);
      compressor.connect(ctx.destination);
      attachedEl = videoEl;
    } catch (_) {
      // Cross-origin streams without CORS may block Web Audio — gracefully skip without breaking playback
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function setBand(index, gainDb) {
    currentGains[index] = gainDb;
    if (filters[index]) filters[index].gain.value = gainDb;
  }

  function applyPreset(name) {
    const gains = PRESETS[name] || PRESETS.flat;
    currentGains = [...gains];
    filters.forEach((f, i) => { f.gain.value = gains[i]; });
    return currentGains;
  }

  function setBoost(multiplier) {
    currentBoost = Math.max(0, Math.min(2.0, multiplier));
    if (gainNode) gainNode.gain.value = currentBoost;
  }

  function getGains() { return [...currentGains]; }
  function getBands() { return [...BANDS]; }
  function getPresets() { return PRESETS; }

  return { ensureAttached, resume, setBand, applyPreset, setBoost, getGains, getBands, getPresets };
})();
