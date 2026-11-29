/**
 * Travel events, data-driven. Each event has a weight function (0 = cannot
 * happen on this trip), an art vignette id, text and 1-3 choices. Choices
 * can have odds (shown to the player) and a requirement.
 */
import { CARGO, LOCS } from './data';
import type { NpcId } from './npcs';
import { bribeCost, dangerLevel, runOdds, shipStats, has, type ShipStats } from './rules';
import type { Ship, State, Trip } from './state';

export interface Outcome {
  text: string;
  credits?: number;
  data?: number;
  hull?: number;
  heat?: number;
  rep?: number; // with the trip's client / destination faction
  repF?: [string, number];
  delay?: number; // minutes (+ slower, - faster)
  cargoLoss?: number;
  relic?: number;
  flag?: string;
  npc?: [NpcId, number];
  stock?: [string, number];
  confiscate?: boolean;
}
export interface EvCtx { s: State; ship: Ship; trip: Trip; st: ShipStats }
export interface Choice {
  label: string;
  odds?: (c: EvCtx) => number;
  req?: (c: EvCtx) => string | null;
  ok: Outcome | ((c: EvCtx) => Outcome);
  fail?: Outcome | ((c: EvCtx) => Outcome);
}
export type Art = 'beacon' | 'pirates' | 'asteroids' | 'kid' | 'whale' | 'slugs' | 'race' | 'derelict' | 'patrol' | 'engine' | 'anomaly' | 'storm' | 'trader' | 'comet' | 'nebula' | 'relic' | 'robot' | 'cargo';
export interface TravelEvent {
  id: string;
  title: string;
  art: Art;
  tense?: boolean;
  text: string | ((c: EvCtx) => string);
  weight: (c: EvCtx) => number;
  choices: Choice[];
}

const danger = (c: EvCtx) => dangerLevel(c.trip.dest, c.trip.route);
const cargoIs = (c: EvCtx, ...ids: string[]) => ids.includes(c.trip.cargo);
const contraband = (c: EvCtx) => !!CARGO[c.trip.cargo].contraband;
const speedOdds = (c: EvCtx, base: number) => Math.min(0.92, base + (c.st.speed - 1) * 0.35);

export const EVENTS: TravelEvent[] = [
  {
    id: 'tut_anomaly', title: 'A Shimmer Off the Bow', art: 'anomaly',
    text: 'Krrsh on the radio: "Boss! Little anomaly off your nose. Pretty harmless. Scan it, Data is what the scientists love."',
    weight: () => 0,
    choices: [{ label: 'Scan it', ok: { text: 'The scanner chirps happily. +3 Data!', data: 3 } }],
  },
  {
    id: 'distress', title: 'Distress Beacon', art: 'beacon',
    text: 'A weak beacon pulses ahead: a family skiff with a cracked coolant line.',
    weight: () => 3,
    choices: [
      { label: 'Help them (delay)', ok: { text: 'You patch their line with tape and kindness. They insist on paying what they can.', delay: 60, credits: 60, rep: 3, data: 1 } },
      { label: 'Radio the patrol and fly on', ok: { text: 'The patrol thanks you, eventually. You feel a little hollow.' } },
    ],
  },
  {
    id: 'pirates', title: 'Pirate Ambush', art: 'pirates', tense: true,
    text: (c) => `A scrappy pirate cutter drops out of the dark. "Nice cargo, ${c.ship.name}. Pay the toll."`,
    weight: (c) => (danger(c) >= 1 ? 2 + danger(c) * 1.5 : 0.3),
    choices: [
      { label: 'Pay the toll', ok: (c) => ({ text: 'They take the credits, wave politely and vanish.', credits: -Math.round(80 + c.trip.payout * 0.15) }) },
      { label: 'Fight', odds: (c) => Math.min(0.9, 0.25 + c.st.shield * 0.6 + c.st.maxHull / 400), ok: { text: 'Your crew rattles their hull with flares. They flee, dropping a crate!', credits: 160, data: 1 }, fail: { text: 'They land a few hits before retreating.', hull: 25 } },
      { label: 'Flee', odds: (c) => speedOdds(c, 0.5), ok: { text: 'You punch the throttle and leave them in a cloud of exhaust.' }, fail: { text: 'They clip your engines and grab some cargo as you escape.', hull: 15, cargoLoss: 0.2 } },
    ],
  },
  {
    id: 'asteroids', title: 'Asteroid Shortcut', art: 'asteroids',
    text: 'Your nav plots a gap through a slow-tumbling asteroid field. It would save time... if you thread it.',
    weight: () => 3,
    choices: [
      { label: 'Take the shortcut', odds: (c) => Math.min(0.92, 0.55 + c.st.nav * 1.5), ok: { text: 'Smooth as butter. You shave real time off the trip.', delay: -80 }, fail: { text: 'Scrape. Bonk. Crunch. You make it, dented.', hull: 15 } },
      { label: 'Go around', ok: { text: 'The long way is the calm way.', delay: 30 } },
    ],
  },
  {
    id: 'stowaway', title: 'A Stowaway!', art: 'kid',
    text: 'A tiny cyan alien kid tumbles out of a cargo crate, blinking all four eyes. "...Hi. Is this a good ship?"',
    weight: (c) => ((c.s.flags.zix ?? 0) === 0 && c.s.stats.deliveries >= 2 ? 6 : 0),
    choices: [
      { label: 'Bring them home to the port', ok: { text: 'The kid, Zix, cheers. Nonna at the cantina will know what to do.', flag: 'zix', npc: ['zix', 10] } },
      { label: 'Drop them at the next colony shelter', ok: { text: 'The shelter promises to find their family. Zix waves. (They will turn up at Rustwater anyway.)', flag: 'zix', rep: 2 } },
    ],
  },
  {
    id: 'whales', title: 'Space Whale Migration', art: 'whale',
    text: 'A pod of space whales glides across the lane, singing in radio waves. They are in no hurry.',
    weight: () => 2,
    choices: [
      { label: 'Stop and listen', ok: { text: 'The crew goes quiet. Someone cries a little. The recordings fascinate the lab.', delay: 90, data: 2, npc: ['nonna', 2] } },
      { label: 'Ease around them', ok: { text: 'You slide past carefully. One whale winks. Probably.', delay: 20 } },
    ],
  },
  {
    id: 'slugs', title: 'The Slugs Escaped', art: 'slugs',
    text: 'The livestock bay door slid open. Space slugs are everywhere. On the ceiling. In the coffee.',
    weight: (c) => (cargoIs(c, 'livestock') ? 8 : 0),
    choices: [
      { label: 'Chase them down', odds: () => 0.6, ok: { text: 'Slimy, but every slug is back in its pen.' }, fail: { text: 'Some slugs are now living in the vents. Forever.', cargoLoss: 0.2 } },
      { label: 'Lure them with snacks', ok: { text: 'A trail of lettuce works wonders. Pricey lettuce.', credits: -30 } },
    ],
  },
  {
    id: 'race', title: 'Rival Hauler Race', art: 'race',
    text: '"The Crimson Sloth" pulls alongside. Its captain grins: "Race you to the next beacon. Loser buys drinks."',
    weight: () => 2,
    choices: [
      { label: 'Race!', odds: (c) => speedOdds(c, 0.45), ok: { text: 'You win by a nose cone! Their captain pays up, laughing.', credits: 200, delay: -30 }, fail: { text: 'They win. You buy drinks. Your engine sulks.', credits: -50, hull: 5 } },
      { label: 'Wave them on', ok: { text: '"Coward!" they shout, cheerfully.' } },
    ],
  },
  {
    id: 'derelict', title: 'Drifting Derelict', art: 'derelict',
    text: 'A dead freighter tumbles nearby, its hull peeled open. Salvage gleams inside.',
    weight: (c) => (c.trip.dest === 'relay' ? 6 : 2),
    choices: [
      { label: 'Salvage it', odds: () => 0.65, ok: { text: 'You pull out scrap and an intact data core.', credits: 150, data: 2 }, fail: { text: 'A loose beam swings into your hull.', hull: 20, data: 1 } },
      { label: 'Log its position', ok: { text: 'The coordinates are worth something to the right owl.', data: 1 } },
    ],
  },
  {
    id: 'patrol', title: 'Customs Patrol', art: 'patrol',
    text: 'A Helix patrol cutter hails you for a routine scan. Your cargo is boringly legal.',
    weight: (c) => (!contraband(c) && c.trip.route !== 'shady' ? 2 : 0),
    choices: [
      { label: 'Let them scan', ok: { text: 'Beep. Clean. The officer gives you a thumbs-up.', delay: 30, repF: ['helix', 1] } },
      { label: 'Ask them to hurry', ok: { text: 'They do not hurry. They never hurry.', delay: 45 } },
    ],
  },
  {
    id: 'sputter', title: 'Engine Sputter', art: 'engine',
    text: 'The engine coughs, then hiccups, then makes a noise like a sad goose.',
    weight: (c) => 2 + c.ship.wear / 25,
    choices: [
      { label: 'Patch it now', odds: (c) => Math.min(0.9, 0.55 + (c.s.managers.includes('grumble') ? 0.25 : 0)), ok: { text: 'A good whack and a better wrench. Purring again.' }, fail: { text: 'You make it worse, then better, then slightly worse.', delay: 60, hull: 5 } },
      { label: 'Limp along slowly', ok: { text: 'Slow and steady. Very slow.', delay: 90 } },
    ],
  },
  {
    id: 'anomaly', title: 'Spatial Anomaly', art: 'anomaly',
    text: 'A ripple of folded light hangs in space. Instruments go wild.',
    weight: () => 2.5,
    choices: [
      { label: 'Scan it closely', odds: () => 0.75, ok: { text: 'Incredible readings! Dr. Quillix will hoot with joy.', data: 3 }, fail: { text: 'The ripple snaps back and jolts the ship.', hull: 10, data: 1 } },
      { label: 'Keep a safe distance', ok: { text: 'You take a quick reading from afar.', data: 1 } },
    ],
  },
  {
    id: 'storm', title: 'Ion Storm', art: 'storm', tense: true,
    text: 'A crackling violet ion storm rolls across the lane.',
    weight: (c) => 1.5 + danger(c) * 0.5,
    choices: [
      { label: 'Ride through it', odds: (c) => Math.min(0.92, 0.4 + c.st.shield), ok: { text: 'Your shields fizz but hold. Through in no time.' }, fail: (c) => ({ text: 'Sparks everywhere. Systems fried, cargo jostled.', hull: 20, cargoLoss: cargoIs(c, 'tech', 'aicores') ? 0.2 : 0 }) },
      { label: 'Wait it out', ok: { text: 'You play cards until the storm passes.', delay: 120 } },
    ],
  },
  {
    id: 'trader', title: 'Wandering Trader', art: 'trader',
    text: 'A cheerful little trade pod blinks its lights: "Snacks! Gossip! Gadgets!"',
    weight: () => 2,
    choices: [
      { label: 'Buy a glowberry tart (gift)', ok: { text: 'Still warm. You save it for a friend at the port.', credits: -25, stock: ['tart', 1] } },
      { label: 'Swap gossip', ok: { text: 'You learn which captains are cheating at cards. Valuable.', data: 1 } },
      { label: 'No thanks', ok: { text: 'The pod blinks sadly and drifts away.' } },
    ],
  },
  {
    id: 'comet', title: 'Comet Tail', art: 'comet',
    text: 'You cross a comet tail full of glittering ice.',
    weight: () => 1.5,
    choices: [
      { label: 'Skim some ice', odds: () => 0.8, ok: { text: 'Fresh water ice sells well at the next stop.', credits: 90 }, fail: { text: 'A chunk bounces off the bow. Clonk.', hull: 8 } },
      { label: 'Admire it', ok: { text: 'Pretty. Truly pretty.' } },
    ],
  },
  {
    id: 'nebula', title: 'Nebula Shimmer', art: 'nebula',
    text: 'The lane passes through a nebula painted every colour of a sunset.',
    weight: () => 1.5,
    choices: [
      { label: 'Take photos for the lab', ok: { text: 'Dr. Quillix will love these.', data: 1, npc: ['quillix', 3] } },
      { label: 'Enjoy the view', ok: { text: 'The crew lounges by the window. Morale up.', npc: ['krrsh', 1] } },
    ],
  },
  {
    id: 'robot', title: 'Hitchhiking Robot', art: 'robot',
    text: 'A battered service robot floats by with a sign: "GOING YOUR WAY? WILL PAY."',
    weight: () => 1.5,
    choices: [
      { label: 'Give it a ride', ok: { text: 'It hums show tunes the whole way and pays in exact change.', delay: 30, credits: 120 } },
      { label: 'Decline politely', ok: { text: '"UNDERSTANDABLE. HAVE A NICE CYCLE."' } },
    ],
  },
  {
    id: 'lostpod', title: 'Lost Cargo Pod', art: 'cargo',
    text: 'An unmarked cargo pod drifts lazily, blinking a dead tracker.',
    weight: () => 2,
    choices: [
      { label: 'Grab it', odds: () => 0.7, ok: { text: 'Finders keepers: it is full of spare parts.', credits: 180 }, fail: { text: 'It was rigged with a prank charge. Pop.', hull: 10 } },
      { label: 'Report it to Helix', ok: { text: 'Helix logs your honesty with a cold, appreciative ping.', repF: ['helix', 3] } },
    ],
  },
  {
    id: 'meteors', title: 'Micrometeor Shower', art: 'asteroids', tense: true,
    text: 'Tiny meteors pepper the hull like hail on a tin roof.',
    weight: (c) => 1 + danger(c) * 0.6,
    choices: [
      { label: 'Shields and armor up', odds: (c) => Math.min(0.95, 0.4 + c.st.shield + (c.st.maxHull - 50) / 300), ok: { text: 'Plink plink plink. No harm done.' }, fail: { text: 'A few pings get through.', hull: 15 } },
      { label: 'Dodge and weave', odds: (c) => speedOdds(c, 0.5), ok: { text: 'You dance between them!' }, fail: { text: 'You weave right into a big one.', hull: 18 } },
    ],
  },
  {
    id: 'sealedbox', title: 'A Sealed Box', art: 'trader',
    text: 'A Syndicate skiff drifts up. "Three hundred credits to carry one small sealed box. Do not open it."',
    weight: (c) => (!contraband(c) && c.s.stats.daysPlayed >= 2 ? 1.5 : 0),
    choices: [
      { label: 'Take the box', ok: { text: 'The box ticks quietly all trip. Easy money... warm money.', credits: 300, heat: 10, repF: ['syndicate', 3] } },
      { label: 'Decline', ok: { text: '"Your loss, sweetie." The skiff zips away.', repF: ['helix', 1] } },
    ],
  },
  {
    id: 'mercy', title: 'Medical Emergency', art: 'beacon',
    text: 'A small outpost begs for medical supplies after an accident. You have some aboard.',
    weight: (c) => (cargoIs(c, 'medical') ? 6 : 0),
    choices: [
      { label: 'Share some supplies', ok: { text: 'Lives saved. The client grumbles but the whole sector hears about it.', cargoLoss: 0.15, repF: ['verdant', 4], data: 1, npc: ['miravel', 2] } },
      { label: 'Stay on course', ok: { text: 'You promise to send help. It weighs on you.' } },
    ],
  },
  {
    id: 'bored', title: 'Bored Passengers', art: 'robot',
    text: 'The passengers are restless. Someone is trying to teach a fern to sing.',
    weight: (c) => (cargoIs(c, 'passengers') ? 7 : 0),
    choices: [
      { label: 'Host a talent show', ok: { text: 'A hit! The fern got a standing ovation. Tips all round.', credits: 90, delay: 15 } },
      { label: 'Hand out snacks', ok: { text: 'Snacks soothe all beings.', credits: -20 } },
    ],
  },
  {
    id: 'sprouts', title: 'The Food Is Sprouting', art: 'cargo',
    text: 'The hydroponic crates have... sprouted. Little green shoots poke out of every seam.',
    weight: (c) => (cargoIs(c, 'food') && !c.st.cold ? 5 : 0),
    choices: [
      { label: 'Vent the warm air', ok: { text: 'Shoots wilt. A few crates spoil.', cargoLoss: 0.1 } },
      { label: 'Sell them as microgreens', odds: () => 0.5, ok: { text: 'Gourmet microgreens! A passing yacht pays a fortune.', credits: 120 }, fail: { text: 'Nobody wants your weird greens. More spoil.', cargoLoss: 0.3 } },
    ],
  },
  {
    id: 'humming', title: 'Humming Crates', art: 'cargo', tense: true,
    text: 'The crates are humming in harmony. The hum is getting louder.',
    weight: (c) => (cargoIs(c, 'tech', 'aicores') ? 5 : 0),
    choices: [
      { label: 'Pad them with blankets', ok: { text: 'The humming fades to a contented purr.', credits: -40 } },
      { label: 'Let them sing', odds: () => 0.6, ok: { text: 'They finish their song and fall quiet.' }, fail: { text: 'One crate cracks on the high note.', cargoLoss: 0.25 } },
    ],
  },
  {
    id: 'mime', title: 'The Space Mime', art: 'robot',
    text: 'A lone mime in a spacesuit is performing "trapped in an invisible ship" outside your window.',
    weight: () => 1,
    choices: [
      { label: 'Watch the show', ok: { text: 'Strangely moving. You toss a coin out the airlock.', delay: 20, credits: -10, npc: ['ozzle', 2] } },
      { label: 'Close the shutters', ok: { text: 'You can feel the mime\'s disappointment through the hull.' } },
    ],
  },
  {
    id: 'oldfriend', title: 'An Old Friend', art: 'beacon',
    text: 'An old cargo captain you met at the cantina hails you. "Coffee and stories? I am going your way."',
    weight: () => 1.5,
    choices: [
      { label: 'Dock up for coffee', ok: { text: 'They share secret lane tips and a recipe Nonna will want.', delay: 30, data: 1, npc: ['nonna', 3] } },
      { label: 'Wave hello', ok: { text: 'They flash their lights twice: friendly.' } },
    ],
  },
  {
    id: 'slingshot', title: 'Gravity Slingshot', art: 'nebula',
    text: 'A dense star could fling you forward... if your nav math is right.',
    weight: () => 1.5,
    choices: [
      { label: 'Slingshot!', odds: (c) => Math.min(0.92, 0.45 + c.st.nav * 2), ok: { text: 'WHEEEE. You arrive way ahead of schedule.', delay: -120 }, fail: { text: 'Slightly wrong math. You spin out.', hull: 10, delay: 30 } },
      { label: 'Stick to the lane', ok: { text: 'Boring is fine. Boring is safe.' } },
    ],
  },
  {
    id: 'coin', title: 'Lucky Find', art: 'cargo',
    text: 'While checking the hold, the crew finds a stash of old credit chips under a floor plate.',
    weight: () => 1,
    choices: [{ label: 'Pocket it', ok: { text: 'Finders keepers.', credits: 60 } }],
  },
  {
    id: 'bounty', title: 'Bounty Hunters', art: 'pirates', tense: true,
    text: 'Bounty hunters board for a chat. "Seen a lanky moth? Long coat? Smells of spice?"',
    weight: (c) => (c.s.heat >= 20 ? 1.5 : 0),
    choices: [
      { label: 'Never heard of them', odds: () => 0.65, ok: { text: 'They buy it. Silk will owe you one.', npc: ['silk', 5] }, fail: { text: 'They do not buy it. They file a report.', heat: 10 } },
      { label: 'Tell the truth', ok: { text: 'You point them at the cantina. Customs likes you a bit more. Silk... less.', heat: -10, npc: ['silk', -4] } },
    ],
  },
  {
    id: 'drone', title: 'Helix Survey Drone', art: 'robot',
    text: 'A Helix survey drone offers to buy your route logs. "For mapping purposes. Purely."',
    weight: () => 1.2,
    choices: [
      { label: 'Sell the logs', ok: { text: 'A small, corporate payment arrives.', credits: 100, repF: ['helix', 2] } },
      { label: 'Jam its sensors', ok: { text: 'You study its jamming signature instead. Useful Data!', data: 1, repF: ['helix', -1] } },
    ],
  },
  {
    id: 'trawler', title: 'Stuck Ice Trawler', art: 'comet',
    text: 'An ice trawler is stuck in a comet\'s gravity eddy. Its crew waves frantically.',
    weight: (c) => (c.trip.dest === 'rimefall' || c.trip.dest === 'cinder' ? 4 : 0.5),
    choices: [
      { label: 'Tow them free', ok: { text: 'With a groan of cables, they pop free. The Miners\' Union will hear of this.', delay: 90, credits: 100, repF: ['miners', 5] } },
      { label: 'Call for help', ok: { text: 'A tug is on the way. Probably.' } },
    ],
  },
  {
    id: 'pollinators', title: 'Pollinator Swarm', art: 'nebula',
    text: 'A cloud of tiny Verdant pollinator drones asks to ride in your wake to the next garden.',
    weight: (c) => (c.trip.dest === 'verdance' || c.trip.dest === 'shoal' ? 4 : 0.5),
    choices: [
      { label: 'Let them hitch a ride', ok: { text: 'They buzz happily all the way. Verdance thanks you.', delay: 30, repF: ['verdant', 3] } },
      { label: 'Speed off', ok: { text: 'They scatter, buzzing indignantly.' } },
    ],
  },
  {
    id: 'relicfind', title: 'Glowing Debris', art: 'relic',
    text: 'Among ancient wreckage, something glows with a slow violet pulse. It does not look human. Or crab. Or anything.',
    weight: (c) => (danger(c) >= 1.5 || c.trip.dest === 'relay' ? 1.5 : 0.25),
    choices: [
      { label: 'Retrieve it', odds: (c) => Math.min(0.9, 0.5 + c.st.shield * 0.5), ok: { text: 'A Xeno-Relic! It hums in prime numbers.', relic: 1, data: 2 }, fail: { text: 'The wreck shifts and crushes a hull plate. The glow fades away.', hull: 25 } },
      { label: 'Leave it be', ok: { text: 'Some mysteries can wait.' } },
    ],
  },
  {
    id: 'ghost', title: 'Ghost Signal', art: 'derelict',
    text: 'Static forms words on the comms: "...still... here... cargo... for... you..."',
    weight: (c) => (c.trip.dest === 'relay' ? 5 : 0.4),
    choices: [
      { label: 'Follow the signal', odds: () => 0.55, ok: { text: 'An old automated depot opens its doors. Free cargo and Data!', credits: 220, data: 2 }, fail: { text: 'An old defence turret wakes up grumpy.', hull: 20 } },
      { label: 'Turn it off', ok: { text: 'Silence. Blessed silence.' } },
    ],
  },
  {
    id: 'smugglercontact', title: 'Shady Contact', art: 'pirates',
    text: 'A moth-winged courier signals from the dark. "Silk says hi. Want to buy some route intel?"',
    weight: (c) => (c.trip.route === 'shady' ? 2 : 0),
    choices: [
      { label: 'Buy the intel', ok: { text: 'Patrol timetables! Handy. Your Heat drops a little.', credits: -80, heat: -6 } },
      { label: 'Not today', ok: { text: '"Suit yourself, sugar."' } },
    ],
  },
];

/** Customs inspection: built in code because its choices depend on Heat and buildings. */
export const INSPECTION: TravelEvent = {
  id: 'inspection', title: 'Customs Inspection', art: 'patrol', tense: true,
  text: (c) => `A customs cutter locks on as you approach ${LOCS[c.trip.dest].name}. "Prepare for cargo inspection." Your ${CARGO[c.trip.cargo].name} is very much not on the manifest.`,
  weight: () => 0,
  choices: [
    { label: 'Comply', ok: (c) => ({ text: 'They seize the cargo and issue a fine. The officer looks almost sorry.', confiscate: true, credits: -Math.round(100 + c.trip.payout * 0.25), heat: 6, repF: ['syndicate', -3] }) },
    {
      label: 'Offer a bribe',
      req: (c) => (c.s.buildings.bribedesk ? null : 'needs the Bribe Desk'),
      ok: (c) => ({ text: 'A discreet transfer. The officer suddenly finds your manifest fascinatingly correct.', credits: -bribeCost(c.s), heat: 2 }),
    },
    {
      label: 'Run for it',
      odds: (c) => runOdds(c.s, c.ship),
      ok: { text: 'You kill the lights and burn hard. They lose you in the debris!', heat: 4 },
      fail: (c) => ({ text: 'They chase you down and tag your hull before you slip away.', hull: has(c.s, 'sha4') ? 15 : 30, heat: 20, delay: 120 }),
    },
  ],
};

export const EVENT_BY_ID: Record<string, TravelEvent> = Object.fromEntries([...EVENTS, INSPECTION].map((e) => [e.id, e]));

export function evCtx(s: State, ship: Ship): EvCtx {
  return { s, ship, trip: ship.trip!, st: shipStats(s, ship) };
}
export function eventText(e: TravelEvent, c: EvCtx) {
  return typeof e.text === 'function' ? e.text(c) : e.text;
}
