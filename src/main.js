import { Game } from './game.js';

const canvas = document.getElementById('world');
const game = new Game(canvas);

window.__FOREST_GAME__ = game;
