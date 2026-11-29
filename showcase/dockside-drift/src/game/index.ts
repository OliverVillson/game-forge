/** Dockside Drift: game module (scenes, title info). */
import { BootScene } from './view/boot';
import { MenuScene } from './view/menu';
import { PortScene } from './view/port';
export { game } from './sim';
export const scenes = [BootScene, MenuScene, PortScene];
export const title = { title: 'Dockside Drift', subtitle: 'A cozy space-logistics game', playScene: 'Port', background: '#0E1224' };
export const uiTheme = {};
