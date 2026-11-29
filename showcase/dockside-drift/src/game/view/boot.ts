/**
 * The kit's main.ts always starts its simple title scene first. Dockside Drift has its own
 * animated menu (Continue / New Game / Settings), so this scene starts alongside it, stops
 * the kit title in the same frame and opens ours. Test mode keeps the kit flow (straight into Port).
 */
import Phaser from 'phaser';
import { isTestMode } from '../../kit/view/testhook';

export class BootScene extends Phaser.Scene {
  constructor() { super({ key: 'DockBoot', active: true }); }
  create() {
    document.title = 'Dockside Drift';
    if (!isTestMode()) {
      this.scene.stop('Title');
      this.scene.start('Menu');
    }
    this.scene.remove();
  }
}
