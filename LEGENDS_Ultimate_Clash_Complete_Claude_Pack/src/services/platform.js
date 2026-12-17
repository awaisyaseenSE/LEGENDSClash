// Platform adapter. The GitHub Pages and CrazyGames Basic builds are both
// SDK-free no-ops; the game only talks to this interface. A future
// CrazyGames Full Launch integration should replace `crazygames` below after
// checking the CURRENT official HTML5 SDK docs (do not guess signatures).

function base(name, opts = {}) {
  let playing = false;
  return {
    name,
    allowFullscreenButton: opts.allowFullscreenButton ?? true,
    async init() {
      return true;
    },
    loadingStart() {},
    loadingStop() {},
    /** Pair with gameplayStop; deduplicated so repeated calls are harmless. */
    gameplayStart() {
      if (playing) return false;
      playing = true;
      opts.onStart && opts.onStart();
      return true;
    },
    gameplayStop() {
      if (!playing) return false;
      playing = false;
      opts.onStop && opts.onStop();
      return true;
    },
    get playing() {
      return playing;
    },
    /** No ads in V1. Resolves immediately; caller must not depend on an ad. */
    async requestAd() {
      return { shown: false, reason: 'ads-disabled' };
    },
  };
}

export function createPlatform(target) {
  if (target === 'crazygames') {
    // Basic Launch: SDK optional and not loaded. CrazyGames provides its own
    // fullscreen control, so the in-game fullscreen button is hidden.
    return base('crazygames', { allowFullscreenButton: false });
  }
  return base('standalone');
}
