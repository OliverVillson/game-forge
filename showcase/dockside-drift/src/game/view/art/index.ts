/** Generate every texture and animation at boot. */
import Phaser from 'phaser';
import { makeCaptainPortraits, makeNpcs, makePlayer } from './characters';
import { makeIcons, makePlanets, makeVignettes } from './icons';
import { makeFloor, makeLots, makePads, makeProps, makeShops, makeSpace, makeWall } from './port';
import { makeMapIcons } from './ships';
import { ensureFont } from '../font';

export function makeAllArt(scene: Phaser.Scene) {
  if (scene.textures.exists('floor')) return;
  ensureFont(scene);
  makeFloor(scene);
  makeWall(scene);
  makeSpace(scene);
  makeShops(scene);
  makeLots(scene);
  makePads(scene);
  makeProps(scene);
  makePlayer(scene);
  makeNpcs(scene);
  makeCaptainPortraits(scene);
  makeIcons(scene);
  makeVignettes(scene);
  makePlanets(scene);
  makeMapIcons(scene);
}
