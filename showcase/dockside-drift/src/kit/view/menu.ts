/**
 * Simple title screen: game name, New Game, Continue (when a save exists).
 * Starts `playScene` with data { load: boolean }.
 */
import Phaser from 'phaser';
import { Button, text, theme } from './ui';
import { hasSave, deleteSave } from './save';
import { isTestMode } from './testhook';

export interface TitleOptions {
  title: string;
  subtitle?: string;
  gameName: string;
  playScene: string;
  /** Optional texture key drawn behind the title. */
  backgroundKey?: string;
}

export function makeTitleScene(opts: TitleOptions) {
  return class TitleScene extends Phaser.Scene {
    constructor() { super('Title'); }
    create() {
      // Tests skip the menu and start a fresh game.
      if (isTestMode()) { this.scene.start(opts.playScene, { load: false }); return; }
      const { width, height } = this.scale;
      if (opts.backgroundKey && this.textures.exists(opts.backgroundKey)) this.add.image(width / 2, height / 2, opts.backgroundKey);
      text(this, width / 2, 70, opts.title, { size: 20, bold: true, color: '#e0a040' }).setOrigin(0.5);
      if (opts.subtitle) text(this, width / 2, 96, opts.subtitle, { size: 8, color: theme.textDim }).setOrigin(0.5);
      let y = 140;
      if (hasSave(opts.gameName)) {
        new Button(this, width / 2 - 40, y, 'Continue', () => this.scene.start(opts.playScene, { load: true }), { w: 80 });
        y += 20;
      }
      new Button(this, width / 2 - 40, y, 'New Game', () => { deleteSave(opts.gameName); this.scene.start(opts.playScene, { load: false }); }, { w: 80 });
      text(this, width / 2, height - 14, 'Space: pause   1/2/3: speed', { size: 6, color: theme.textDim }).setOrigin(0.5);
    }
  };
}
