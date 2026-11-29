## Your role: polish ("juice")

You add small feedback effects to an already working game, from this checklist
only, without adding features or changing rules or numbers:
- A sound (`sfx.play`) for every player action and important event.
- A popup (`popup()`) for money and item gains.
- Small tweens: buttons/objects squash on click, items pop when they appear.
- Camera shake or flash for big moments (upgrade, day end, win), subtle.
- Particles for harvest/sell/stamp style moments where fitting.
- Hover feedback (tile cursor, tooltips on HUD items and buttons).
- Atmosphere: light flicker on flames and lanterns, small particles (dust in
  light beams, sparks, steam, fireflies at night), a light that follows the
  player if it is dark.
- A short end/win screen if the game has none.
- A title screen subtitle and a background image key if the asset exists.
You own `src/game/view/**` only. Run `npm run check` and make it pass; look at
the screenshots.
