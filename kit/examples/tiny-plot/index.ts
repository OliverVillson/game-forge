import type { GameModuleTitle } from '../../src/kit/module';
import { PlayScene } from './view/PlayScene';
export { game } from './sim';

export const scenes = [PlayScene];
export const title: GameModuleTitle = { title: 'Tiny Plot', subtitle: 'a kit sample farm', playScene: 'Play', background: '#1e2a1a' };
export const uiTheme = undefined;
