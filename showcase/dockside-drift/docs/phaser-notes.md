# Phaser 3.90 notes (the pinned version)

This project uses **Phaser 3.90.0**, not Phaser 4. Use Phaser 3 APIs only.

## Mistakes models often make here
- **Importing Phaser in sim code.** Never. `src/game/sim/**` must run in Node.
- **Calling `new Phaser.Game`.** The kit does it in `src/main.ts`. Just export scenes.
- **Overriding `create()` / `update()` in a SimScene subclass** without calling `super`. Use `build()` and `draw()`.
- **Using `this.add.text` directly.** Use the kit's `text()`; Phaser text is blurry at 480x270.
- **Non-integer positions.** Round x/y (`Math.round`) for sprites and text, or pixel art shimmers.
- **Scaling sprites by non-integers.** Only `setScale(1|2|3)`.
- **Using `scene.time` or `setTimeout` for game rules.** Game rules use the sim clock. Tweens are fine for visuals.
- **Creating objects in `draw()` every frame.** Create in `build()`, update in `draw()`. Use `TileLayer.sync` for grids.
- **Forgetting depth.** World below 4000 (entities by y: `setDepth(y)` or `ySort`), lighting 4000-4001 (from SimScene), UI 5000+, HUD 6000, drawers 7000, toasts 10000. Anything at 4000+ is not darkened by the lighting; anything below is.
- **Missing `setScrollFactor(0)` on HUD** when the camera moves.
- **Pointer coordinates with a moving camera.** Use `pointer.worldX/worldY` for the world, `pointer.x/y` for UI.
- **Input on Containers** needs `setSize(w,h)` and a hit area: `setInteractive(new Phaser.Geom.Rectangle(w/2, h/2, w, h), Phaser.Geom.Rectangle.Contains)` (Containers are centred).
- **Keyboard keys**: `this.input.keyboard!.on('keydown-E', fn)`; the kit already uses Space and 1/2/3.

## Useful snippets
```ts
// Sprite from the manifest or a placeholder, 16x24
const p = this.add.sprite(x, y, tex(this, 'npc_baker', 16, 24)).setOrigin(0.5, 1);
playAnim(p, 'npc_baker', 'walk_down');

// Click on a sprite
p.setInteractive({ useHandCursor: true }).on('pointerup', () => this.sim.send({ type: 'talk', id: 'baker' }));

// Smoothly move a view sprite toward its sim position (visual only)
p.x += (targetX - p.x) * Math.min(1, dt * 10);

// Tween for juice
this.tweens.add({ targets: p, scaleY: 1.15, yoyo: true, duration: 80 });

// Camera shake / flash
this.cameras.main.shake(100, 0.005);
this.cameras.main.flash(120, 255, 255, 255);

// Particles (Phaser 3.60+ API)
const em = this.add.particles(0, 0, tex(this, 'fx_spark', 4, 4), { speed: { min: 20, max: 60 }, lifespan: 400, quantity: 6, emitting: false });
em.explode(8, x, y);

// Extra scene (shop, ledger) on top of play
this.scene.launch('Shop'); this.scene.pause();   // from Play
this.scene.stop(); this.scene.resume('Play');    // from Shop
```
Extra scenes must be listed in `scenes` exported from `src/game/index.ts`.
