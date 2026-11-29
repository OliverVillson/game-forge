import type Phaser from 'phaser';
import type { GameDefinition } from './sim/engine';
import type { UiTheme } from './view/ui';

/** What src/game/index.ts must export. */
export interface GameModuleTitle {
  title: string;
  subtitle?: string;
  /** Scene key of the main play scene. */
  playScene: string;
  /** Texture key for a title background image (optional). */
  backgroundKey?: string;
  /** Canvas background colour, e.g. '#0d0b14'. */
  background?: string;
}
export interface GameModule {
  game: GameDefinition<any>;
  scenes: Phaser.Types.Scenes.SceneType[];
  title: GameModuleTitle;
  uiTheme?: Partial<UiTheme>;
}
