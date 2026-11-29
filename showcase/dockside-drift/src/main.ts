/** Kit entry point (do not edit). The game itself lives in src/game/. */
import { createPhaserGame } from './kit/view/config';
import { makeTitleScene } from './kit/view/menu';
import { setTheme } from './kit/view/ui';
import { game, scenes, title, uiTheme } from './game';

if (uiTheme) setTheme(uiTheme);
const Title = makeTitleScene({ ...title, gameName: game.name });
createPhaserGame([Title, ...scenes], title.background);
