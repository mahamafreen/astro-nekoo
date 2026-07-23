// @ts-check

import { initializeGame } from './src/game/engine.js';

function boot() {
  initializeGame().catch((error) => {
    console.error('AstroNeko could not start.', error);
    const loadingText = document.getElementById('loadingText');
    if (loadingText) loadingText.textContent = `Startup error: ${error.message}`;
  });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

export { initializeGame };
