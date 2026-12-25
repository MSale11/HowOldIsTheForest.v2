import { Game } from './game.js';
import { AssetManager } from './systems/assets.js';

async function boot() {
  const canvas = document.getElementById('world');
  const startButton = document.getElementById('start-button');
  const startNote = document.querySelector('.start-note');
  startButton.disabled = true;
  startButton.textContent = 'Assets werden geladen …';
  const assets = new AssetManager();
  const result = await assets.loadAll((completed, total) => {
    startButton.textContent = `Assets ${completed} / ${total} …`;
  });
  const game = new Game(canvas, assets);
  window.__FOREST_GAME__ = game;
  startButton.disabled = false;
  startButton.innerHTML = 'Wald betreten <span>→</span>';
  if (result.failures.length > 0) {
    startNote.textContent = `${result.failures.length} Assets konnten nicht geladen werden. Für sie bleibt die Standardgrafik aktiv.`;
  }
}

boot().catch((error) => {
  const startButton = document.getElementById('start-button');
  startButton.disabled = false;
  startButton.textContent = 'Start nicht möglich';
  document.querySelector('.start-note').textContent = `Fehler beim Laden: ${error.message}`;
  console.error(error);
});
