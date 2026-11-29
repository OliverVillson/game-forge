import Phaser from 'phaser';

/** Internal resolution. Everything is drawn at this size, then zoomed by a whole number. */
export const GAME_W = 480;
export const GAME_H = 270;
/** Default tile size in pixels (a game may use its own, see design/numbers.json). */
export const TILE = 16;

/** Largest whole-number zoom that fits the window. */
export function fitZoom(): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth / GAME_W, window.innerHeight / GAME_H)));
}

export function createPhaserGame(scenes: Phaser.Types.Scenes.SceneType[], background = '#0d0b14'): Phaser.Game {
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: GAME_W,
    height: GAME_H,
    backgroundColor: background,
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    scale: { mode: Phaser.Scale.NONE, zoom: fitZoom() },
    scene: scenes,
    // Keep drawing buffer so Playwright screenshots are never blank.
    render: { preserveDrawingBuffer: true },
    disableContextMenu: true,
  });
  window.addEventListener('resize', () => game.scale.setZoom(fitZoom()));
  return game;
}
